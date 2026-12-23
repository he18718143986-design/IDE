import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NetworkPolicy } from "../../../src/lib/contract.schema";
import {
  containerSecretFile,
  runInSandbox,
  sandboxWitness,
  type ContainerHostPort,
  type SandboxMountMode,
  type SandboxRunInput,
  type SandboxRunOutcome,
} from "../sandbox/container-host";
import type {
  AdapterCapabilityDeclaration,
  AdapterRunOutcome,
  AdapterTaskInput,
  CodingWorkerAdapter,
} from "../worker-adapter.interface";

/**
 * TASK-W.5c-iii：OpenHands 容器 Worker 适配器。
 *
 * 定位：OpenHands headless CLI（`python -m openhands.core.main`）**只**在容器内运行。
 * 本适配器**没有任何本地执行路径**——`host` 是构造必填项，缺宿主直接失败，不做
 * 「本地照常跑」的降级（§4.2.3 P-17：普通本地子进程严禁自称沙箱）。
 *
 * 能力声明按**事实**写，不按愿望写：
 * - `filesystem_permissions: "DIRECT_UNCONTROLLED"` —— 容器内文件读写不经过
 *   `ScopedWorktreeGateway`；边界是**容器挂载**（只有任务 Worktree 挂进 `/work`）。
 * - `command_permissions: "UNRESTRICTED_SHELL"` —— 容器内可跑任意命令；
 *   边界是容器本身（`--cap-drop ALL` / `no-new-privileges` / 无宿主挂载）。
 * - `tool_interception_supported: false` —— 容器内工具调用不经 Gateway，本进程
 *   无法逐次拦截审计，因此**不能**记为 `GATEWAY_ENFORCED`。
 *
 * 这三条若硬写成 `GATEWAY_ONLY` / `WHITELIST_ONLY` / `true`，才是真正的风险：
 * 声明与实现脱节。隔离由运行时围栏负责（见 `sandbox/container-host.ts` 与
 * `worker-dispatch.ts::requireControlledDispatch`），见 W.5c-iii ruling A。
 */

/**
 * OpenHands MODEL_GATEWAY bridge bootstrap.
 *
 * The container image already ships Python. This stdlib-only relay accepts HTTP
 * on container loopback and forwards the byte stream to the mounted gateway
 * Unix socket. No general-purpose network egress is enabled.
 */
export const OPENHANDS_GATEWAY_BRIDGE_PYTHON = String.raw`import os
import runpy
import select
import socket
import socketserver
import sys
import threading

class _UnixSocketRelay(socketserver.BaseRequestHandler):
    def handle(self):
        upstream = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        try:
            upstream.connect(os.environ["STAGENT_MODEL_GATEWAY_SOCKET"])
            peers = (self.request, upstream)
            while True:
                readable, _, exceptional = select.select(peers, (), peers)
                if exceptional:
                    return
                for source in readable:
                    payload = source.recv(65536)
                    if not payload:
                        return
                    target = upstream if source is self.request else self.request
                    target.sendall(payload)
        finally:
            upstream.close()

class _LoopbackBridge(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64

port = int(sys.argv[1])
server = _LoopbackBridge(("127.0.0.1", port), _UnixSocketRelay)
threading.Thread(target=server.serve_forever, daemon=True).start()
os.environ["LLM_BASE_URL"] = "http://127.0.0.1:%d" % port

if len(sys.argv) > 2 and sys.argv[2] == "--bridge-only":
    threading.Event().wait()
else:
    sys.argv = ["openhands.core.main"] + sys.argv[2:]
    runpy.run_module("openhands.core.main", run_name="__main__", alter_sys=True)
`;

export const OPENHANDS_ADAPTER_ID = "stagent.openhands.sandbox.v0" as const;

/** 实测镜像（摘要固定，避免 `:latest` 漂移导致「实测过的东西」变成未知） */
export const OPENHANDS_IMAGE =
  "ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6";

/**
 * TASK-P1.36（P136-P3）：OpenHands 单次执行超时缺省值（15 分钟：Agent 循环较慢，避免假超时）。
 * 由官方工厂 `openhandsSandboxDispatchFactory` 显式传入；适配器本身不内置缺省，
 * 未传时由容器宿主自身缺省值决定。
 */
export const OPENHANDS_DEFAULT_TIMEOUT_MS = 900_000;

/** 同上的可读标签（`docker pull` 用；登记/证据用上面的摘要式引用） */
export const OPENHANDS_IMAGE_TAG = "ghcr.io/all-hands-ai/openhands:latest";

/**
 * 实测记录（2026-11-02 · 本机 Docker Desktop 29.6.1 / linux-arm64）。
 *
 * 值来自真实容器内探测，**不是占位**：
 * `docker run --rm --network none --cap-drop ALL --cap-add DAC_OVERRIDE --entrypoint python <image> -c "import openhands; print(openhands.__version__)"`
 * → `openhands 0.59.0`；`sys.version` → `3.13.7`；
 * `python -m openhands.core.main --help` 正常输出（`-t/-d/-c/-i/-b/-l` 等参数可用）。
 *
 * **覆盖范围（不虚报）**：容器内 CLI 可启动 + 隔离负例（越界挂载 / 逃逸 / 提权 /
 * 出站）全部失败关闭。「模型驱动的端到端改动」**未**实测——容器 DENY 出站，
 * 模型 API 不可达，故本记录不声称端到端闭环。
 */
export const OPENHANDS_VERIFIED_ON = {
  cli_version: "OpenHands 0.59.0 (python 3.13.7, headless CLI)",
  verified_at: "2026-11-02",
} as const;

/**
 * 计费模型：OpenHands headless 通过 LiteLLM 直连模型 API，按 token 计量（非订阅、
 * 非配额）。与 W.5a 的「仅 API Key」纪律一致。
 */
export const OPENHANDS_BILLING_MODEL = "PER_TOKEN" as const;

/** 实测平台矩阵：只写**真跑过**的平台。未实测的平台不写（宁缺不虚报）。 */
export const OPENHANDS_PLATFORM_SUPPORT = ["darwin-arm64"] as const;

export const OPENHANDS_CAPABILITY: AdapterCapabilityDeclaration = {
  adapter_id: OPENHANDS_ADAPTER_ID,
  protocol_version: "1.0.0",
  // 容器内 headless CLI 不回传 provider 计量；usage 由字符数粗估（见下）
  model_metering_source: "LOCAL_ESTIMATE",
  tool_interception_supported: false,
  filesystem_permissions: "DIRECT_UNCONTROLLED",
  command_permissions: "UNRESTRICTED_SHELL",
  cancellation_supported: true,
  session_recovery_supported: false,
  network_requirements: "EXPLICIT_ONLY",
  platform_support: [...OPENHANDS_PLATFORM_SUPPORT],
  known_limitations: [
    "容器内文件操作不逐次经过 ScopedWorktreeGateway：I 阶段遵守既有 scoped 挂载；T 阶段 readonly_enforced 不允许容器写入，模型只返回 changes JSON，由 Daemon 经 Gateway 落盘。只有任务 Worktree 挂进 /work，宿主根与主仓 .git / .stagent 不挂载",
    "容器内工具调用不经 Gateway，本进程无法逐次拦截审计，故不得记为 GATEWAY_ENFORCED",
    "仅兑现网络策略 DENY（--network none）；EXPLICIT_TARGETS / USER_APPROVED 无法在 docker run 层逐目标限制出站，一律拒绝而非降级放行",
    "容器始终使用 --network none，不能直连外网；只有显式启用 MODEL_GATEWAY 时，才可经挂载 Unix socket 与容器 loopback bridge 访问宿主代理。verified_on 尚不覆盖模型驱动端到端改动",
    "T 阶段 OpenHands 不直接写入只读 Worktree：适配器解析最终 changes JSON 并回传逐文件内容，由 Daemon 经 ScopedWorktreeGateway 写入；I 阶段不接入本批次 changes 应用链路",
    "usage 按字符数粗估（LOCAL_ESTIMATE），非 provider 回传计量，不能用于账单对账",
    "模型 API Key 经只读 secret 文件挂载注入（约定路径 /run/secrets/LLM_API_KEY，并以 LLM_API_KEY_FILE 指向该路径；不以普通 Env 明文直通）；打开该文件的容器进程仍可读明文，docker inspect Env 不再承载该键值——不宣称绝对不可读",
    "TASK-P1.50 MODEL_GATEWAY（C1）启用时：供应商 Key 不进容器（secretFiles 为空）；容器只见 LLM_BASE_URL / STAGENT_MODEL_GATEWAY_SOCKET 等网关指针",
    "镜像 /app 属 uid 42420 且 entrypoint.sh 为 0770，全量 cap-drop 会让容器起不来；故保留 DAC_OVERRIDE 一项（容器内 CapEff=0x2），NET_ADMIN / SYS_ADMIN / SYS_PTRACE 等仍全无",
    "任务 Worktree 的 .git 指针文件按挂载模式区分：合同有 writable_paths（scoped）或 readonly_enforced 时 /work/.git 以 tmpfs 遮蔽，不可读；未指定范围的兼容全量挂载下随根目录进入容器（内含宿主主仓路径字符串，容器内该路径不可达，但路径信息可读）",
    "仅在 darwin-arm64 + Docker Desktop 实测；其他平台未实测，不写入平台矩阵",
    "会话级恢复未实现：中断后需以新任务重跑，不复用容器内会话状态",
  ],
};

/** 沙箱执行失败（非零退出 / 被围栏拒绝 / 超时）。附原始 outcome 便于归因。 */
export class OpenHandsSandboxError extends Error {
  readonly outcome: SandboxRunOutcome;
  constructor(message: string, outcome: SandboxRunOutcome) {
    super(`[${outcome.rejection ?? outcome.via}] ${message}`);
    this.name = "OpenHandsSandboxError";
    this.outcome = outcome;
  }
}

export interface OpenHandsAdapterOptions {
  /**
   * 容器宿主。**必填**：没有宿主就没有执行路径。设为可选会让误配置退化成
   * 「静默本地执行」，这正是 W.5c-iii 要封的绕过口。
   */
  host: ContainerHostPort;
  /** 容器内 Worktree 工作目录，须与宿主的 `containerWorkRoot` 一致（默认 /work） */
  containerWorkDir?: string;
  /**
   * 单次执行超时毫秒。适配器不内置缺省：官方工厂显式传入
   * `OPENHANDS_DEFAULT_TIMEOUT_MS`（900_000）；未传时由容器宿主缺省值决定。
   */
  timeoutMs?: number;
  /** 网络策略，默认 DENY */
  networkPolicy?: NetworkPolicy;
  /** `EXPLICIT_TARGETS` 时的允许目标（当前 DOCKER 宿主不兑现，会拒绝） */
  allowedTargets?: string[];
  /** 模型 API Key 解析器；只注入容器环境，不写日志 */
  apiKey?: () => string | undefined;
  /** 额外注入容器的环境变量（已白名单；不得含宿主凭据） */
  env?: Record<string, string>;
  /** headless CLI 参数：`-i/--max-iterations` */
  maxIterations?: number;
  /** headless CLI 参数：`-b/--max-budget-per-task`（美元） */
  maxBudgetPerTask?: number;
  /** 实测记录；缺省不填（未实测不得假装实测） */
  verifiedOn?: { cli_version: string; verified_at: string } | undefined;
  /** 测试可替换 runInSandbox（默认真实围栏 + 宿主） */
  runSandbox?: typeof runInSandbox;
  /** TASK-P0.3b-2: 挂载模式覆盖（如验收期 readonly_enforced） */
  mountMode?: SandboxMountMode | undefined;
  /**
   * TASK-P1.50：MODEL_GATEWAY（C1）模式。
   * 启用后供应商 Key 不进容器；容器只拿网关地址/socket 指针。
   */
  modelGateway?: OpenHandsModelGatewayOptions | undefined;
}

/** TASK-P1.50：OpenHands 适配器侧的 MODEL_GATEWAY 指针（不含密钥明文）。 */
export interface OpenHandsModelGatewayOptions {
  /** 为 true 时启用 C1：不调用 secretFilesForKey 注入供应商 Key */
  enabled: boolean;
  /**
   * 容器启动时使用的通用网关地址指针。
   * OpenHands 桥接进程启动后会把运行时 LLM_BASE_URL 改为容器 loopback。
   */
  llmBaseUrl?: string;
  /** 可选：写入 STAGENT_MODEL_GATEWAY_SOCKET */
  socketPath?: string;
}

/** 允许从 Daemon 环境透传进容器的模型侧变量（不含其他密钥） */
const FORWARD_ENV = ["LLM_MODEL", "LLM_BASE_URL"] as const;

function redact(text: string, secret: string | undefined): string {
  return secret === undefined || secret.length === 0
    ? text
    : text.split(secret).join("[REDACTED]");
}

/** 粗估 token（1 token ≈ 4 字符），与 `ai-worker` 同口径 */
const estimateTokens = (text: string | undefined): number =>
  Math.ceil((text ?? "").length / 4);

export type OpenHandsManagedWriteStatus =
  "accepted" | "missing" | "invalid-json" | "invalid-shape" | "invalid-path";

export interface OpenHandsManagedWriteParseResult {
  status: OpenHandsManagedWriteStatus;
  changes: Array<{ path: string; content: string }>;
  log: string[];
  reason?: string;
}

function extractJsonObjects(output: string): string[] {
  const objects: string[] = [];
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < output.length; index += 1) {
    const character = output[index]!;
    if (depth === 0) {
      if (character === "{") {
        start = index;
        depth = 1;
        inString = false;
        escaped = false;
      }
      continue;
    }

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        objects.push(output.slice(start, index + 1));
        start = -1;
      }
    }
  }

  return objects;
}

function validateManagedWritePath(
  worktreeRoot: string,
  rawPath: string,
): { ok: true; path: string } | { ok: false; reason: string } {
  if (rawPath.length === 0 || rawPath.includes("\0")) {
    return { ok: false, reason: "empty-or-nul-path" };
  }
  if (
    rawPath.includes("\\") ||
    path.isAbsolute(rawPath) ||
    path.win32.isAbsolute(rawPath) ||
    /^[a-zA-Z]:/.test(rawPath) ||
    rawPath.startsWith("/")
  ) {
    return { ok: false, reason: "absolute-or-platform-path" };
  }

  const segments = rawPath.split("/");
  if (
    segments.length === 0 ||
    segments.some(
      (segment) =>
        segment.length === 0 || segment === "." || segment === "..",
    )
  ) {
    return { ok: false, reason: "traversal-or-noncanonical-segment" };
  }

  let root: string;
  try {
    root = fs.realpathSync(worktreeRoot);
  } catch {
    return { ok: false, reason: "worktree-root-unavailable" };
  }

  const absolutePath = path.resolve(root, ...segments);
  const relativePath = path.relative(root, absolutePath);
  if (
    relativePath.length === 0 ||
    relativePath === ".." ||
    relativePath.startsWith(".." + path.sep) ||
    path.isAbsolute(relativePath)
  ) {
    return { ok: false, reason: "path-escapes-worktree" };
  }

  let cursor = root;
  for (let index = 0; index < segments.length; index += 1) {
    cursor = path.join(cursor, segments[index]!);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        break;
      }
      return { ok: false, reason: "path-component-unreadable" };
    }

    if (stat.isSymbolicLink()) {
      return { ok: false, reason: "symlink-component" };
    }
    const isLeaf = index === segments.length - 1;
    if (!isLeaf && !stat.isDirectory()) {
      return { ok: false, reason: "non-directory-parent" };
    }
    if (isLeaf && !stat.isFile()) {
      return { ok: false, reason: "target-not-regular-file" };
    }
  }

  return { ok: true, path: segments.join("/") };
}

/**
 * Parse the Worker-managed write envelope from OpenHands' final stdout.
 * The entire batch is rejected when any item is malformed or unsafe.
 */
export function parseOpenHandsManagedWriteOutput(
  stdout: string,
  worktreeRoot: string,
): OpenHandsManagedWriteParseResult {
  const escape = String.fromCharCode(27);
  const ansiPattern = new RegExp(`${escape}\\[[0-?]*[ -/]*[@-~]`, "g");
  const cleanOutput = stdout.replace(ansiPattern, "");
  const candidates = extractJsonObjects(cleanOutput);
  const candidate = candidates
    .filter((value) => /"changes"\s*:/.test(value))
    .at(-1);

  if (candidate === undefined) {
    return {
      status: /"changes"\s*:/.test(cleanOutput) ? "invalid-json" : "missing",
      changes: [],
      log: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate) as unknown;
  } catch {
    return {
      status: "invalid-json",
      changes: [],
      log: [],
    };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      status: "invalid-shape",
      changes: [],
      log: [],
    };
  }

  const envelope = parsed as Record<string, unknown>;
  const keys = Object.keys(envelope).sort();
  if (
    keys.length !== 2 ||
    keys[0] !== "changes" ||
    keys[1] !== "log" ||
    !Array.isArray(envelope["changes"]) ||
    !Array.isArray(envelope["log"]) ||
    !envelope["log"].every((line) => typeof line === "string")
  ) {
    return {
      status: "invalid-shape",
      changes: [],
      log: [],
    };
  }

  const changes: Array<{ path: string; content: string }> = [];
  const seen = new Set<string>();
  for (const item of envelope["changes"]) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      return {
        status: "invalid-shape",
        changes: [],
        log: [],
      };
    }
    const change = item as Record<string, unknown>;
    const changeKeys = Object.keys(change).sort();
    if (
      changeKeys.length !== 2 ||
      changeKeys[0] !== "content" ||
      changeKeys[1] !== "path" ||
      typeof change["path"] !== "string" ||
      typeof change["content"] !== "string"
    ) {
      return {
        status: "invalid-shape",
        changes: [],
        log: [],
      };
    }

    const checked = validateManagedWritePath(worktreeRoot, change["path"]);
    if (!checked.ok) {
      return {
        status: "invalid-path",
        changes: [],
        log: [],
        reason: checked.reason,
      };
    }
    if (seen.has(checked.path)) {
      return {
        status: "invalid-shape",
        changes: [],
        log: [],
        reason: "duplicate-path",
      };
    }
    seen.add(checked.path);
    changes.push({ path: checked.path, content: change["content"] });
  }

  return {
    status: "accepted",
    changes,
    log: envelope["log"] as string[],
  };
}

export class OpenHandsSandboxAdapter implements CodingWorkerAdapter {
  readonly declaration = OPENHANDS_CAPABILITY;
  readonly kind = "CLI" as const;

  private readonly modelGatewayBridgePort: number | undefined;

  constructor(private readonly opts: OpenHandsAdapterOptions) {
    if (opts.host === undefined || opts.host === null) {
      throw new Error(
        "OpenHandsSandboxAdapter requires a ContainerHostPort; there is no local fallback (TASK-W.5c-iii)",
      );
    }
    if (opts.modelGateway?.enabled === true) {
      if (
        opts.modelGateway.socketPath === undefined ||
        opts.modelGateway.socketPath.trim().length === 0
      ) {
        throw new Error(
          "OpenHands MODEL_GATEWAY bridge requires a mounted Unix socket path",
        );
      }
      // Chosen once per adapter so argv, container Env, and the listener agree.
      // The bridge binds only inside the isolated container namespace.
      this.modelGatewayBridgePort = randomInt(49_152, 65_536);
    } else {
      this.modelGatewayBridgePort = undefined;
    }
  }

  /** 实测记录（未实测返回 undefined，调用方据此决定是否登记为受控档） */
  verifiedOn(): { cli_version: string; verified_at: string } | undefined {
    return this.opts.verifiedOn;
  }

  /** 构造 headless CLI argv（纯构建，便于逐字断言） */
  buildArgv(input: AdapterTaskInput): string[] {
    const workdir = this.opts.containerWorkDir ?? "/work";
    const argv = [
      "python",
      "-m",
      "openhands.core.main",
      "-t",
      input.system_prompt,
      "-d",
      workdir,
    ];
    if (this.opts.maxIterations !== undefined) {
      argv.push("-i", String(this.opts.maxIterations));
    }
    if (this.opts.maxBudgetPerTask !== undefined) {
      argv.push("-b", String(this.opts.maxBudgetPerTask));
    }
    if (this.opts.modelGateway?.enabled === true) {
      const bridgePort = this.modelGatewayBridgePort;
      if (bridgePort === undefined) {
        throw new Error(
          "OpenHands MODEL_GATEWAY bridge port was not initialized",
        );
      }
      // python -c starts the relay in the container, then runs the upstream CLI
      // in the same Python process so normal container signals/termination apply.
      return [
        "python",
        "-c",
        OPENHANDS_GATEWAY_BRIDGE_PYTHON,
        String(bridgePort),
        ...argv.slice(3),
      ];
    }
    return argv;
  }

  /**
   * 容器内普通环境：只注入模型侧非密钥白名单变量。
   * 默认：LLM_API_KEY 改走 secret 文件挂载（见 `secretFilesForKey`），不进普通 Env。
   * MODEL_GATEWAY（C1）：可覆写 LLM_BASE_URL / socket 指针；仍不写任何 Key。
   */
  containerEnv(): Record<string, string> {
    const env: Record<string, string> = { ...(this.opts.env ?? {}) };
    for (const name of FORWARD_ENV) {
      const value = process.env[name];
      if (value !== undefined && value.length > 0) env[name] = value;
    }
    const gw = this.opts.modelGateway;
    if (gw?.enabled === true) {
      const configuredUrl = gw.llmBaseUrl?.trim();
      // Preserve the configured gateway pointer in the container. The Python
      // bootstrap replaces it with its loopback relay URL immediately before
      // starting OpenHands, so LiteLLM does not connect to the placeholder.
      env["LLM_BASE_URL"] =
        configuredUrl && configuredUrl.length > 0
          ? configuredUrl
          : "http://model-gateway/";
      env["STAGENT_MODEL_GATEWAY_SOCKET"] = gw.socketPath!;
    }
    // W.9f / C1：故意不写 LLM_API_KEY / 其它 CONTAINER_SECRET_ENV_KEYS
    return env;
  }

  /**
   * API key → 只读 secret 文件描述（无 key 则空）。
   * TASK-P1.50 / C1：MODEL_GATEWAY 启用时恒返回 []（Key 只留宿主网关）。
   */
  secretFilesForKey(key: string | undefined) {
    if (this.opts.modelGateway?.enabled === true) return [];
    if (key === undefined || key.length === 0) return [];
    return [containerSecretFile("LLM_API_KEY", key)];
  }

  /** 是否启用 MODEL_GATEWAY（C1） */
  isModelGatewayEnabled(): boolean {
    return this.opts.modelGateway?.enabled === true;
  }

  async run(
    input: AdapterTaskInput,
    signal?: AbortSignal,
  ): Promise<AdapterRunOutcome> {
    const key = this.opts.apiKey?.();
    const argv = this.buildArgv(input);
    const runSandbox = this.opts.runSandbox ?? runInSandbox;
    // C1：gateway 模式下 secretFilesForKey 已返回 []；仍传入 key 仅供日志 redact。
    const secretFiles = this.secretFilesForKey(key);
    const writablePaths =
      input.contract?.authorization?.file_system_scope?.writable_paths;
    const mountMode: SandboxMountMode | undefined =
      this.opts.mountMode ??
      (writablePaths !== undefined && writablePaths.length > 0
        ? "scoped"
        : undefined);
    const sandboxInput: SandboxRunInput = {
      worktreeRoot: input.worktree_root,
      argv,
      networkPolicy: this.opts.networkPolicy ?? "DENY",
      ...(this.opts.allowedTargets === undefined
        ? {}
        : { allowedTargets: this.opts.allowedTargets }),
      ...(this.opts.timeoutMs === undefined
        ? {}
        : { timeoutMs: this.opts.timeoutMs }),
      env: this.containerEnv(),
      ...(secretFiles.length === 0 ? {} : { secretFiles }),
      ...(writablePaths !== undefined && writablePaths.length > 0
        ? { scope: { writable_paths: writablePaths } }
        : {}),
      ...(mountMode !== undefined ? { mountMode } : {}),
    };

    // 唯一执行路径：进入容器围栏。此处没有 if/else 的本地分支。
    const outcome = await runSandbox(this.opts.host, sandboxInput, signal);

    const isTPhaseManagedWrite =
      mountMode === "readonly_enforced" &&
      input.system_prompt.includes("STAGENT_MANAGED_WRITE_PHASE=T");
    const managedWrite = isTPhaseManagedWrite
      ? parseOpenHandsManagedWriteOutput(outcome.stdout, input.worktree_root)
      : undefined;
    const log = [
      `openhands: adapter=${OPENHANDS_ADAPTER_ID} kind=${this.kind}`,
      `sandbox: host=${this.opts.host.kind ?? "unknown"} via=${outcome.via} exit=${String(outcome.exitCode)} duration_ms=${outcome.durationMs}`,
      ...outcome.stdout
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .slice(-40)
        .map((line) => `stdout: ${redact(line, key)}`),
      ...(outcome.stderr.trim().length === 0
        ? []
        : [`stderr: ${redact(outcome.stderr.slice(-2000), key)}`]),
      ...(managedWrite === undefined
        ? []
        : managedWrite.log.map((line) => `worker-log: ${redact(line, key)}`)),
      ...(managedWrite === undefined
        ? []
        : [
            "openhands: managed_write_output status=" +
              managedWrite.status +
              " count=" +
              String(managedWrite.changes.length) +
              (managedWrite.reason === undefined
                ? ""
                : " reason=" + managedWrite.reason),
          ]),
    ];

    if (outcome.via === "rejected") {
      throw new OpenHandsSandboxError(
        `sandbox rejected execution (${outcome.rejection ?? "UNKNOWN"}); nothing was run`,
        outcome,
      );
    }
    if (outcome.via !== "exit" || outcome.exitCode !== 0) {
      throw new OpenHandsSandboxError(
        `openhands terminated abnormally (via=${outcome.via}, exit=${String(outcome.exitCode)})`,
        outcome,
      );
    }

    return {
      // 仅 T-phase readonly_enforced 输出受管 JSON；非 T 阶段保持既有空 changes 行为。
      changes: managedWrite?.changes ?? [],
      log,
      usage: {
        inputTokens: estimateTokens(input.system_prompt),
        outputTokens: estimateTokens(outcome.stdout),
      },
      // 见证只能由「宿主实际返回的 outcome」产出：未真正入容器则无此字段
      sandbox: sandboxWitness(this.opts.host, sandboxInput, outcome),
    };
  }
}
