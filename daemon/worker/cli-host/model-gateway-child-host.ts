/**
 * TASK-P1.66 · G2 IPC 修复（V2）——网关独立子进程宿主模块。
 *
 * 背景（P-511 / TASK-P1.65 O0a）：同进程 `ModelGatewayProxy` 在 Daemon 调用
 * `spawnSync` 期间事件循环被阻塞，unix socket 无法 accept，容器探针超时；把网关
 * 放进独立 Node 子进程（V2）后 10/10 通过。本模块负责：
 * - 拉起：`spawn`（异步，不阻塞）`node --import <tsx loader> model-gateway-child-entry.ts`；
 * - 传参：socket 路径、allowlist / 默认上游、上游档（vendor | inline-mock）、apiKey——
 *   **配置整体经 stdin 一行 JSON 传入，密钥不进 argv、不进子进程 env**；
 * - 健康检查：等待 stdout `READY` 握手 + 对 socket 做一次连接探测；
 * - 回收：stdin `SHUTDOWN` 握手 → 超时 SIGKILL；子进程退出后清理残留 socket 文件；
 *   子进程异常退出时宿主感知（状态变 `exited` 并回调 `onExit`），失败关闭。
 *
 * 诚实边界：
 * - 本模块**未接线**：`daemon/server.ts` 等 Daemon 运行时代码不引用本模块，
 *   合入后 Daemon 运行时行为零变化；接线与 Docker 复测另立卡；
 * - 不读取任何环境变量中的密钥、不读 `.stagent/`；真实密钥来源留给接线卡；
 * - 不改 `model-gateway-proxy.ts`（子进程内复用）。
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { ModelGatewayWitnessSnapshot } from "./model-gateway-proxy.ts";

/** stdout 行协议标签（子进程入口与宿主共用）。 */
export const MODEL_GATEWAY_CHILD_LINE = {
  ready: "READY",
  snapshot: "SNAPSHOT",
  snapshotAck: "SNAPSHOT_ACK",
  shutdown: "SHUTDOWN",
  error: "ERROR",
} as const;

export const E_MODEL_GATEWAY_CHILD_START_TIMEOUT =
  "E_MODEL_GATEWAY_CHILD_START_TIMEOUT";
export const E_MODEL_GATEWAY_CHILD_START_FAILED =
  "E_MODEL_GATEWAY_CHILD_START_FAILED";
export const E_MODEL_GATEWAY_CHILD_EXITED = "E_MODEL_GATEWAY_CHILD_EXITED";
export const E_MODEL_GATEWAY_CHILD_HEALTH_FAILED =
  "E_MODEL_GATEWAY_CHILD_HEALTH_FAILED";
export const E_MODEL_GATEWAY_CHILD_STATE = "E_MODEL_GATEWAY_CHILD_STATE";
export const E_MODEL_GATEWAY_CHILD_SNAPSHOT_MISSING =
  "E_MODEL_GATEWAY_CHILD_SNAPSHOT_MISSING";

export type ModelGatewayChildUpstream =
  | { kind: "vendor" }
  | { kind: "inline-mock"; statusCode?: number; marker?: string };

/** 经 stdin 传给子进程的配置（唯一含密钥的通道）。 */
export interface ModelGatewayChildConfig {
  v: 1;
  socketPath: string;
  apiKey: string;
  allowlist: string[];
  defaultUpstreamHost?: string;
  upstreamProtocol?: "https" | "http";
  authScheme?: "Bearer" | "Raw";
  upstream: ModelGatewayChildUpstream;
}

export class ModelGatewayChildHostError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(`[${code}] ${message}`);
    this.name = "ModelGatewayChildHostError";
    this.code = code;
  }
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

/** 子进程入口用：解析并校验 stdin 配置行；失败抛错（不回显配置值）。 */
export function parseModelGatewayChildConfig(
  line: string,
): ModelGatewayChildConfig {
  const raw: unknown = JSON.parse(line);
  if (!raw || typeof raw !== "object") throw new Error("config not object");
  const o = raw as Record<string, unknown>;
  const upstream = o["upstream"] as Record<string, unknown> | undefined;
  if (
    o["v"] !== 1 ||
    typeof o["socketPath"] !== "string" ||
    o["socketPath"].length === 0 ||
    typeof o["apiKey"] !== "string" ||
    !isStringArray(o["allowlist"]) ||
    !upstream ||
    (upstream["kind"] !== "vendor" && upstream["kind"] !== "inline-mock")
  ) {
    throw new Error("config shape invalid");
  }
  const cfg: ModelGatewayChildConfig = {
    v: 1,
    socketPath: o["socketPath"],
    apiKey: o["apiKey"],
    allowlist: o["allowlist"],
    upstream:
      upstream["kind"] === "vendor"
        ? { kind: "vendor" }
        : {
            kind: "inline-mock",
            ...(typeof upstream["statusCode"] === "number"
              ? { statusCode: upstream["statusCode"] }
              : {}),
            ...(typeof upstream["marker"] === "string"
              ? { marker: upstream["marker"] }
              : {}),
          },
  };
  if (typeof o["defaultUpstreamHost"] === "string") {
    cfg.defaultUpstreamHost = o["defaultUpstreamHost"];
  }
  if (o["upstreamProtocol"] === "https" || o["upstreamProtocol"] === "http") {
    cfg.upstreamProtocol = o["upstreamProtocol"];
  }
  if (o["authScheme"] === "Bearer" || o["authScheme"] === "Raw") {
    cfg.authScheme = o["authScheme"];
  }
  return cfg;
}

export interface ModelGatewayChildExitInfo {
  code: number | null;
  signal: NodeJS.Signals | null;
  /** true = 不是宿主 stop() 发起的退出（异常退出）。 */
  unexpected: boolean;
}

export interface ModelGatewayChildHostOptions {
  /** 网关监听的 unix socket 路径（Windows 下为 `\\.\pipe\...` 命名管道）。 */
  socketPath: string;
  /** 供应商 Key：只经 stdin 传入子进程。测试只用显式 mock 常量。 */
  apiKey: string;
  allowlist: readonly string[];
  defaultUpstreamHost?: string;
  upstreamProtocol?: "https" | "http";
  authScheme?: "Bearer" | "Raw";
  /** 上游档：默认 `vendor`（ModelGatewayProxy 默认转发）；测试用 `inline-mock`。 */
  upstream?: ModelGatewayChildUpstream;
  /** 就绪握手超时（毫秒），默认 10_000。 */
  startTimeoutMs?: number;
  /** SIGTERM 后等待退出的时间（毫秒），超时 SIGKILL，默认 3_000。 */
  stopTimeoutMs?: number;
  /** 包根（定位 tsx loader 与入口）；默认由本模块位置推导。 */
  packageRoot?: string;
  /** 覆盖子进程入口（测试注入异常入口用）；默认 `model-gateway-child-entry.ts`。 */
  entryPath?: string;
  /** Node 可执行文件；默认 `process.execPath`。 */
  execPath?: string;
  /** 子进程 env；默认只透传最小运行变量（不透传宿主密钥类变量）。 */
  env?: NodeJS.ProcessEnv;
  /** 子进程退出回调（含异常退出）。 */
  onExit?: (info: ModelGatewayChildExitInfo) => void;
}

export type ModelGatewayChildState =
  "idle" | "starting" | "ready" | "stopping" | "exited";

/** 默认只透传的 env 键（路径/临时目录/系统根，均非凭据）。 */
const MINIMAL_ENV_KEYS = [
  "PATH",
  "Path",
  "SystemRoot",
  "TEMP",
  "TMP",
  "TMPDIR",
] as const;

export function minimalChildEnv(
  source: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const key of MINIMAL_ENV_KEYS) {
    const v = source[key];
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

/** dirname(import.meta.url)/../../.. = 仓库根（daemon/worker/cli-host 上三级）。 */
export function modelGatewayChildPackageRoot(
  moduleUrl: string = import.meta.url,
): string {
  return path.resolve(path.dirname(fileURLToPath(moduleUrl)), "../../..");
}

export function defaultModelGatewayChildEntry(
  moduleUrl: string = import.meta.url,
): string {
  return path.join(
    path.dirname(fileURLToPath(moduleUrl)),
    "model-gateway-child-entry.ts",
  );
}

/** 一次 socket 连接探测（不发 HTTP 请求，不影响网关 allow/deny 计数）。 */
export function probeModelGatewaySocket(
  socketPath: string,
  timeoutMs = 2_000,
): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.connect(socketPath);
    const timer = setTimeout(() => {
      sock.destroy();
      resolve(false);
    }, timeoutMs);
    sock.once("connect", () => {
      clearTimeout(timer);
      sock.end();
      resolve(true);
    });
    sock.once("error", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

function isWindowsPipe(p: string): boolean {
  return p.startsWith("\\\\.\\pipe\\") || p.startsWith("\\\\?\\pipe\\");
}

function isModelGatewayWitnessSnapshot(
  value: unknown,
): value is ModelGatewayWitnessSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<ModelGatewayWitnessSnapshot>;
  return (
    snapshot.egress_via === "model_gateway" &&
    snapshot.network_policy === "DENY" &&
    snapshot.network_mode_effective === "none" &&
    typeof snapshot.gateway_address === "string" &&
    Array.isArray(snapshot.allowed_targets) &&
    snapshot.allowed_targets.every((target) => typeof target === "string") &&
    Number.isSafeInteger(snapshot.egress_allow_count) &&
    Number.isSafeInteger(snapshot.egress_deny_count)
  );
}

export class ModelGatewayChildHost {
  private readonly options: ModelGatewayChildHostOptions;
  private child: ChildProcess | undefined;
  private stateValue: ModelGatewayChildState = "idle";
  private stopRequested = false;
  private exitInfo: ModelGatewayChildExitInfo | undefined;
  private exitPromise: Promise<ModelGatewayChildExitInfo> | undefined;
  /** 子进程 exit 先于 stdout/stderr close；等待 close 才能保证 SNAPSHOT 已消费。 */
  private closePromise: Promise<void> | undefined;
  private snapshot: ModelGatewayWitnessSnapshot | undefined;
  private readyReceived = false;
  private address = "";
  private stderrTail = "";

  constructor(options: ModelGatewayChildHostOptions) {
    if (typeof options.socketPath !== "string" || options.socketPath === "") {
      throw new ModelGatewayChildHostError(
        E_MODEL_GATEWAY_CHILD_START_FAILED,
        "socketPath is required",
      );
    }
    this.options = options;
  }

  get state(): ModelGatewayChildState {
    return this.stateValue;
  }

  get pid(): number | undefined {
    return this.child?.pid;
  }

  getAddress(): string {
    return this.address;
  }

  /** SIGTERM 正常退出时子进程回报的无凭据见证快照（Windows 硬终止时为空）。 */
  getLastSnapshot(): ModelGatewayWitnessSnapshot | undefined {
    return this.snapshot;
  }

  getExitInfo(): ModelGatewayChildExitInfo | undefined {
    return this.exitInfo;
  }

  /** 审计用：拉起命令（可执行文件 + argv），不含任何密钥。 */
  describeSpawn(): { executable: string; args: string[] } {
    const packageRoot =
      this.options.packageRoot ?? modelGatewayChildPackageRoot();
    const loader = path.join(
      packageRoot,
      "node_modules",
      "tsx",
      "dist",
      "loader.mjs",
    );
    const entry = this.options.entryPath ?? defaultModelGatewayChildEntry();
    return {
      executable: this.options.execPath ?? process.execPath,
      args: ["--import", pathToFileURL(loader).href, entry],
    };
  }

  private buildConfig(): ModelGatewayChildConfig {
    const o = this.options;
    return {
      v: 1,
      socketPath: o.socketPath,
      apiKey: o.apiKey,
      allowlist: [...o.allowlist],
      upstream: o.upstream ?? { kind: "vendor" },
      ...(o.defaultUpstreamHost === undefined
        ? {}
        : { defaultUpstreamHost: o.defaultUpstreamHost }),
      ...(o.upstreamProtocol === undefined
        ? {}
        : { upstreamProtocol: o.upstreamProtocol }),
      ...(o.authScheme === undefined ? {} : { authScheme: o.authScheme }),
    };
  }

  private cleanupSocket(): void {
    const p = this.options.socketPath;
    if (isWindowsPipe(p)) return;
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // best-effort
    }
  }

  /** 拉起子进程并等待就绪握手 + socket 探测。失败时子进程已回收。 */
  async start(): Promise<{ pid: number; address: string }> {
    if (this.stateValue !== "idle") {
      throw new ModelGatewayChildHostError(
        E_MODEL_GATEWAY_CHILD_STATE,
        `start() not allowed in state ${this.stateValue}`,
      );
    }
    this.stateValue = "starting";
    const { executable, args } = this.describeSpawn();
    const child = spawn(executable, args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: this.options.env ?? minimalChildEnv(),
      windowsHide: true,
    });
    this.child = child;
    // Node 的 child_process 'exit' 早于 stdio 完全关闭；快照协议在 stdout 上，
    // 因此 stop() 不能只等 exit，否则可能在 SNAPSHOT data 事件前销毁 stdout。
    this.closePromise = new Promise((resolve) => {
      child.once("close", () => resolve());
    });

    this.exitPromise = new Promise((resolve) => {
      child.once("exit", (code, signal) => {
        const info: ModelGatewayChildExitInfo = {
          code,
          signal,
          unexpected: !this.stopRequested,
        };
        this.exitInfo = info;
        this.stateValue = "exited";
        this.cleanupSocket();
        try {
          this.options.onExit?.(info);
        } catch {
          // 回调异常不影响回收
        }
        resolve(info);
      });
    });

    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (d: string) => {
      this.stderrTail = (this.stderrTail + d).slice(-2_000);
    });
    child.stdin?.on("error", () => {
      // 子进程提前退出导致 EPIPE：由 exit 处理
    });

    let stdoutBuf = "";
    let resolveReady:
      ((v: { pid: number; address: string }) => void) | undefined;
    let rejectReady: ((e: Error) => void) | undefined;
    const ready = new Promise<{ pid: number; address: string }>((res, rej) => {
      resolveReady = res;
      rejectReady = rej;
    });
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (d: string) => {
      stdoutBuf += d;
      let nl = stdoutBuf.indexOf("\n");
      while (nl !== -1) {
        const line = stdoutBuf.slice(0, nl);
        stdoutBuf = stdoutBuf.slice(nl + 1);
        this.handleLine(line, resolveReady, rejectReady);
        nl = stdoutBuf.indexOf("\n");
      }
    });
    child.once("error", (err) => {
      rejectReady?.(
        new ModelGatewayChildHostError(
          E_MODEL_GATEWAY_CHILD_START_FAILED,
          `spawn failed: ${err.message}`,
        ),
      );
    });
    void this.exitPromise.then((info) => {
      rejectReady?.(
        new ModelGatewayChildHostError(
          E_MODEL_GATEWAY_CHILD_EXITED,
          `gateway child exited before ready (code=${String(info.code)}, signal=${String(info.signal)})`,
        ),
      );
    });

    child.stdin?.write(`${JSON.stringify(this.buildConfig())}\n`);

    const timeoutMs = this.options.startTimeoutMs ?? 10_000;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, rej) => {
      timer = setTimeout(
        () =>
          rej(
            new ModelGatewayChildHostError(
              E_MODEL_GATEWAY_CHILD_START_TIMEOUT,
              `gateway child not ready within ${timeoutMs}ms`,
            ),
          ),
        timeoutMs,
      );
    });

    try {
      const r = await Promise.race([ready, timeout]);
      const healthy = await probeModelGatewaySocket(this.options.socketPath);
      if (!healthy) {
        throw new ModelGatewayChildHostError(
          E_MODEL_GATEWAY_CHILD_HEALTH_FAILED,
          "gateway socket not reachable after READY",
        );
      }
      this.address = r.address;
      this.stateValue = "ready";
      return r;
    } catch (err) {
      await this.stop();
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
      resolveReady = undefined;
      rejectReady = undefined;
    }
  }

  private handleLine(
    line: string,
    resolveReady: ((v: { pid: number; address: string }) => void) | undefined,
    rejectReady: ((e: Error) => void) | undefined,
  ): void {
    const sp = line.indexOf(" ");
    const tag = sp === -1 ? line : line.slice(0, sp);
    const rest = sp === -1 ? "" : line.slice(sp + 1);
    let payload: unknown;
    try {
      payload = rest.length > 0 ? JSON.parse(rest) : undefined;
    } catch {
      return;
    }
    if (tag === MODEL_GATEWAY_CHILD_LINE.ready) {
      const p = payload as { pid?: unknown; address?: unknown } | undefined;
      if (typeof p?.pid === "number" && typeof p.address === "string") {
        this.readyReceived = true;
        resolveReady?.({ pid: p.pid, address: p.address });
      }
    } else if (tag === MODEL_GATEWAY_CHILD_LINE.error) {
      const p = payload as { code?: unknown } | undefined;
      const code =
        typeof p?.code === "string"
          ? p.code
          : E_MODEL_GATEWAY_CHILD_START_FAILED;
      rejectReady?.(
        new ModelGatewayChildHostError(
          code,
          "gateway child reported start error",
        ),
      );
    } else if (tag === MODEL_GATEWAY_CHILD_LINE.snapshot) {
      if (!isModelGatewayWitnessSnapshot(payload)) return;
      // Store first, then ACK. The child can exit successfully only after this
      // parent-side handler has consumed and validated the complete snapshot.
      this.snapshot = payload;
      try {
        this.child?.stdin?.write(MODEL_GATEWAY_CHILD_LINE.snapshotAck + "\n");
      } catch {
        // No ACK: the child times out, cleans up, and exits non-zero.
      }
    }
  }

  /** 健康检查：子进程存活且 socket 可连。 */
  async healthCheck(): Promise<boolean> {
    if (this.stateValue !== "ready") return false;
    return probeModelGatewaySocket(this.options.socketPath);
  }

  /** 回收：stdin SHUTDOWN → 超时 SIGKILL；幂等；返回退出信息。 */
  async stop(): Promise<ModelGatewayChildExitInfo | undefined> {
    const child = this.child;
    if (!child || !this.exitPromise) {
      this.stateValue = this.stateValue === "idle" ? "idle" : "exited";
      return undefined;
    }
    if (this.exitInfo) {
      await this.closePromise;
      return this.exitInfo;
    }
    this.stopRequested = true;
    this.stateValue = "stopping";
    try {
      // Use an stdin control message for graceful shutdown. Windows treats
      // SIGTERM as a hard process termination rather than a catchable signal.
      child.stdin?.write(MODEL_GATEWAY_CHILD_LINE.shutdown + "\n");
    } catch {
      // 已退出或 stdin 已关闭；超时后执行强制回收
    }
    const stopTimeoutMs = this.options.stopTimeoutMs ?? 3_000;
    let timer: NodeJS.Timeout | undefined;
    const killed = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // 已退出
        }
        resolve();
      }, stopTimeoutMs);
    });
    await Promise.race([this.exitPromise, killed]);
    const info = await this.exitPromise;
    // 'exit' 表示进程已退出；'close' 才表示 stdout/stderr 已排空。
    // 等到 close，确保 SNAPSHOT 行已由父进程消费并处理 ACK。
    await this.closePromise;
    if (timer) clearTimeout(timer);
    child.stdin?.destroy();
    child.stdout?.destroy();
    child.stderr?.destroy();
    if (this.readyReceived && (!this.snapshot || info.code !== 0)) {
      throw new ModelGatewayChildHostError(
        E_MODEL_GATEWAY_CHILD_SNAPSHOT_MISSING,
        "gateway child did not complete the SNAPSHOT_ACK shutdown handshake",
      );
    }
    return info;
  }

  /** 诊断用：子进程 stderr 尾部（子进程不打印密钥）。 */
  getStderrTail(): string {
    return this.stderrTail;
  }
}
