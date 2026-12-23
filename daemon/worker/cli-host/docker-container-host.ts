import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { appendDaemonLog } from "../../core/debug-log";
import {
  CONTAINER_SECRET_ENV_KEYS,
  GIT_TMPFS_SKIP_LOG_KIND,
  SandboxRejectedError,
  emitGitTmpfsSkipLog,
  inferDaemonRepoRootFromWorktree,
  prepareHostPlaceholders,
  resolveScopedMounts,
  validateSandboxInput,
  type ContainerHostPort,
  type GitTmpfsSkipLogDetail,
  type SandboxMount,
  type SandboxMountMode,
  type SandboxRunCallbacks,
  type SandboxRunInput,
  type SandboxRunOutcome,
  type SandboxSecretFile,
  type ScopedMountSpec,
} from "../sandbox/container-host";
import { spawnManaged, type ManagedProcess } from "./process-host";
import { OPENHANDS_IMAGE } from "./openhands-adapter";
import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
} from "./model-gateway-proxy";

/**
 * TASK-W.5c-iii：`ContainerHostPort` 的真实实现——Docker 容器宿主。
 *
 * 为什么落在这里：`cli-host` 是全仓**唯一**允许启动外部进程的目录
 * （`tests/unit/spawn-whitelist.test.ts` 静态闸门）。docker 客户端也是外部进程，
 * 因此实现必须留在本目录，且执行统一走 `spawnManaged`（结构化 argv、`shell:false`、
 * 整树回收），不新开启动入口。
 *
 * 隔离纪律（§4.2.3 P-17）：本文件的 `docker run` 是**真容器**；绝不使用
 * 「本地子进程 + 假装沙箱」的降级路径。宿主不可用 → 执行面返回 `rejected`
 * （`HOST_UNAVAILABLE`），绝不回落本地。
 *
 * 能兑现 / 不能兑现（失败关闭，不糊弄）：
 * - 兑现：唯一宿主挂载点＝任务 Worktree（`/work`）、`--cap-drop ALL` +
 *   `no-new-privileges`（提权负例）、`--network none`（`DENY`）、
 *   `--pids-limit` / `--memory` / `--cpus`（资源围栏）。
 * - **不能兑现**：`EXPLICIT_TARGETS` / `USER_APPROVED` 无法在 `docker run` 层逐目标
 *   限制出站 → **直接拒绝**（`NETWORK_TARGET_NOT_ALLOWED`），不假装放行。
 * - TASK-P1.50：可选 `modelGateway` 在 **仍 DENY/`--network none`** 的前提下，把宿主
 *   Unix socket 挂进容器，使「仅网关 IPC 可达」；**不等于**兑现 EXPLICIT_TARGETS。
 */

export interface DockerProbe {
  ok: boolean;
  /** 探测到的 Docker Engine 版本；失败为空串 */
  server_version: string;
  /** 探测细节（成功/失败原因），用于错误消息与证据 */
  detail: string;
}

export interface DockerContainerHostOptions {
  /** docker 可执行文件，默认 `docker` */
  dockerPath?: string;
  /** 镜像（默认 OpenHands 实测镜像），可传 `repo@sha256:...` 固定摘要 */
  image?: string;
  /** Optional Docker image pull policy; verification uses never to prevent implicit daemon-side pulls. */
  imagePullPolicy?: "always" | "missing" | "never";
  /** Overlay ephemeral /work/node_modules and /work/.tmp tmpfs mounts for verification. */
  verificationRuntimeNodeModulesOverlay?: boolean;
  /** 容器内 Worktree 挂载点，默认 `/work` */
  containerWorkRoot?: string;
  /** 容器名前缀，默认 `stagent-sbx` */
  namePrefix?: string;
  /** `--memory`，默认 `2g` */
  memoryLimit?: string;
  /** `--cpus`，默认 `2` */
  cpus?: string;
  /** `--pids-limit`，默认 `512` */
  pidsLimit?: number;
  /**
   * 保留的能力（`--cap-add`）。恒先 `--cap-drop ALL`，只回补最小必要集。
   *
   * 默认 `["DAC_OVERRIDE"]` 是**实测约束**，不是偷懒：OpenHands 镜像的 `/app` 属
   * uid 42420、`entrypoint.sh` 为 `0770`，全量 cap-drop 后 root 连 stat 自己的
   * entrypoint 都会被拒（`permission denied`），容器根本起不来。回补这一项后
   * 容器内 `CapEff = 0x2`（只剩 DAC_OVERRIDE），NET_ADMIN / SYS_ADMIN /
   * SYS_PTRACE 等仍然全无。
   */
  capAdd?: string[];
  /** 可用性探测超时毫秒，默认 5000 */
  probeTimeoutMs?: number;
  /**
   * 强制覆盖可用性判定（**仅测试用**）。生产不传：真实判定必须来自 daemon 探测，
   * 否则等于「自报可用」，与本卡 FAIL 红线相悖。
   */
  forceAvailable?: boolean;
  /** 测试可替换探测（默认 `docker info`） */
  probe?: () => DockerProbe;
  /** 测试可替换 spawn（默认 `spawnManaged`） */
  spawn?: typeof spawnManaged;
  /**
   * 测试可替换容器清理（默认 `docker rm -f`）。
   * 容器客户端被 SIGKILL 时容器本身不会随之消失，必须显式清理，避免孤儿容器。
   */
  cleanup?: (name: string) => void;
  /**
   * TASK-P1.40：daemon 仓库根（写入 `.stagent/logs/daemon.jsonl`）。
   * 缺省时从 worktree 路径反推 `<repo>/.stagent/worktrees/...`；
   * 仍无法判定则回退 `emitGitTmpfsSkipLog`（stderr 结构化一行）。
   */
  repoRoot?: string;
  /**
   * TASK-P1.40：测试可替换 daemon 日志写入（默认 `appendDaemonLog`）。
   */
  appendDaemonLog?: typeof appendDaemonLog;
  /**
   * TASK-P1.50：MODEL_GATEWAY（G2+C1）宿主侧接线。
   * - 保持 `DENY→NetworkMode=none`（不兑现 EXPLICIT_TARGETS）；
   * - 经 Unix socket 挂载让容器只达宿主网关（无通用 IP 出站）；
   * - 默认剥离供应商 secretFiles，Key 不进容器（C1）。
   */
  modelGateway?: DockerModelGatewayOptions;
}

/**
 * TASK-P1.50：Docker 宿主上的 MODEL_GATEWAY 挂载/Env 指针（不含任何密钥明文）。
 */
export interface DockerModelGatewayOptions {
  /** 宿主侧 Unix socket 路径（由 ModelGatewayProxy listen.unix 提供） */
  hostSocketPath: string;
  /** 容器内挂载点，默认 `/run/model-gateway/sock` */
  containerSocketPath?: string;
  /** 写入容器的 socket 路径 Env 键，默认 `STAGENT_MODEL_GATEWAY_SOCKET` */
  socketEnvKey?: string;
  /**
   * 可选：写入容器的 `LLM_BASE_URL`（只含网关地址指针，不是供应商 URL、不是 Key）。
   * 典型值如 `http://model-gateway/`（由容器内客户端经 socket 自定义 agent 解释）——
   * 本切片不改 openhands-adapter；指针供可写执行面/测试使用。
   */
  llmBaseUrl?: string;
  /** 默认 true：剥离 `CONTAINER_SECRET_ENV_KEYS` 对应 secretFiles（C1） */
  stripVendorSecrets?: boolean;
}

/** 允许透传给 **docker 客户端** 的宿主环境变量（不含任何模型/服务凭据） */
interface BoundedOutputCapture {
  head: string;
  tail: string;
  chars: number;
  bytes: number;
  hasLine: boolean;
  headLimit: number;
  tailLimit: number;
}

function createBoundedOutputCapture(maxChars: number): BoundedOutputCapture {
  const headLimit = Math.max(1, Math.floor(maxChars * 0.6));
  return {
    head: "",
    tail: "",
    chars: 0,
    bytes: 0,
    hasLine: false,
    headLimit,
    tailLimit: Math.max(1, maxChars - headLimit),
  };
}

function appendBoundedOutput(
  capture: BoundedOutputCapture,
  line: string,
): void {
  const chunk = `${capture.hasLine ? "\n" : ""}${line}`;
  capture.hasLine = true;
  capture.chars += chunk.length;
  capture.bytes += Buffer.byteLength(chunk, "utf8");
  if (capture.head.length < capture.headLimit) {
    const needed = capture.headLimit - capture.head.length;
    capture.head += chunk.slice(0, needed);
    capture.tail += chunk.slice(needed);
  } else {
    capture.tail += chunk;
  }
  if (capture.tail.length > capture.tailLimit) {
    capture.tail = capture.tail.slice(-capture.tailLimit);
  }
}

function finishBoundedOutput(capture: BoundedOutputCapture): string {
  if (capture.chars <= capture.headLimit + capture.tailLimit) {
    return capture.head + capture.tail;
  }
  return `${capture.head}\n...[truncated]...\n${capture.tail}`;
}

const DOCKER_CLIENT_ENV = [
  "PATH",
  "HOME",
  "TMPDIR",
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_CONFIG",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
] as const;

function clientEnv(): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const name of DOCKER_CLIENT_ENV) {
    const value = process.env[name];
    if (value !== undefined) out[name] = value;
  }
  return out;
}

/** 宿主侧物化后的 secret 挂载（临时文件 → 容器只读） */
export interface MaterializedSecretMount {
  hostPath: string;
  containerPath: string;
  pathEnvKey?: string;
  /** 临时目录；执行结束后整目录删除 */
  tempDir: string;
}

/**
 * 把 `secretFiles` 写成宿主临时文件（mode 0600）。
 * 调用方必须在 finally 里 `cleanupMaterializedSecrets`。
 */
export function materializeSecretFiles(
  files: readonly SandboxSecretFile[] | undefined,
  containerWorkRoot: string,
): MaterializedSecretMount[] {
  const out: MaterializedSecretMount[] = [];
  for (const file of files ?? []) {
    const containerPath = assertMountTarget(
      file.containerPath,
      containerWorkRoot,
    );
    if (file.content.length === 0) continue;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-sec-"));
    const hostPath = path.join(tempDir, "value");
    fs.writeFileSync(hostPath, file.content, { encoding: "utf8", mode: 0o600 });
    try {
      fs.chmodSync(hostPath, 0o600);
    } catch {
      // best-effort on platforms that ignore mode in writeFileSync
    }
    out.push({
      hostPath,
      containerPath,
      tempDir,
      ...(file.pathEnvKey === undefined ? {} : { pathEnvKey: file.pathEnvKey }),
    });
  }
  return out;
}

export function cleanupMaterializedSecrets(
  mounts: readonly MaterializedSecretMount[],
): void {
  for (const mount of mounts) {
    try {
      fs.rmSync(mount.tempDir, { recursive: true, force: true });
    } catch {
      // 清理失败不覆盖真实终止态
    }
  }
}

/** 容器内挂载目标必须是绝对路径，且不得覆盖 Worktree 挂载点（否则等于换根） */
function assertMountTarget(target: string, containerWorkRoot: string): string {
  if (!target.startsWith("/")) {
    throw new SandboxRejectedError(
      "MOUNT_OUTSIDE_WORKTREE",
      `container mount target must be absolute: ${target}`,
    );
  }
  const normalized = path.posix.normalize(target);
  if (normalized === containerWorkRoot || normalized === "/") {
    throw new SandboxRejectedError(
      "MOUNT_OUTSIDE_WORKTREE",
      `container mount target must not shadow the worktree root (${containerWorkRoot}): ${target}`,
    );
  }
  return normalized;
}

export class DockerContainerHost implements ContainerHostPort {
  readonly kind: string;
  private readonly probeResult: DockerProbe;
  private readonly image: string;
  private readonly containerWorkRoot: string;

  constructor(private readonly opts: DockerContainerHostOptions = {}) {
    // TASK-P1.36（P136-P2）：缺省镜像钉死为实测摘要引用，避免 `:latest` 漂移
    this.image = opts.image ?? OPENHANDS_IMAGE;
    this.containerWorkRoot = path.posix.normalize(
      opts.containerWorkRoot ?? "/work",
    );
    this.probeResult = this.probe();
    this.kind = this.probeResult.ok
      ? `docker/${this.probeResult.server_version}`
      : "docker/unavailable";
  }

  /** 探测细节（写进证据 / PR，不含凭据） */
  probeDetail(): DockerProbe {
    return this.probeResult;
  }

  isAvailable(): boolean {
    return this.probeResult.ok;
  }

  private probe(): DockerProbe {
    if (this.opts.probe !== undefined) return this.opts.probe();
    if (this.opts.forceAvailable !== undefined) {
      return this.opts.forceAvailable
        ? { ok: true, server_version: "forced", detail: "forced by option" }
        : { ok: false, server_version: "", detail: "forced unavailable" };
    }
    const r = spawnSync(
      this.docker(),
      ["info", "--format", "{{.ServerVersion}}"],
      { encoding: "utf8", timeout: this.opts.probeTimeoutMs ?? 5_000 },
    );
    if (r.error) {
      return { ok: false, server_version: "", detail: r.error.message };
    }
    if (r.status !== 0) {
      const raw = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
      return {
        ok: false,
        server_version: "",
        detail: (raw || `docker info exited with ${r.status}`).slice(-400),
      };
    }
    const version = (r.stdout ?? "").trim();
    // 只认「服务端」版本：客户端在但 daemon 不在时，本行会是空串或报错
    return version.length === 0
      ? {
          ok: false,
          server_version: "",
          detail:
            "docker info returned empty server version (daemon unreachable)",
        }
      : {
          ok: true,
          server_version: version,
          detail: `docker server ${version}`,
        };
  }

  private docker(): string {
    return this.opts.dockerPath ?? "docker";
  }

  /**
   * 构造 `docker run` argv（纯构建，便于逐字断言）。
   * `secrets` 为已物化的只读挂载；测试可不传。不得把 secret 明文塞进 `-e`。
   */
  buildArgs(
    input: SandboxRunInput,
    name: string,
    secrets: readonly MaterializedSecretMount[] = [],
    mountSpec?: ScopedMountSpec,
  ): string[] {
    const hostRoot = path.resolve(input.worktreeRoot);
    const cwd = input.cwd;
    let containerCwd = this.containerWorkRoot;
    if (cwd !== undefined) {
      const rel = path.isAbsolute(cwd)
        ? path.relative(hostRoot, path.resolve(cwd))
        : cwd;
      if (path.isAbsolute(rel) || rel.startsWith("..")) {
        // 兜底：围栏已在 validateSandboxInput 拦过，这里防「宿主实现被单独调用」
        throw new SandboxRejectedError(
          "CWD_OUTSIDE_WORKTREE",
          `cwd must stay inside task worktree (${hostRoot}): ${cwd}`,
        );
      }
      containerCwd =
        rel === ""
          ? this.containerWorkRoot
          : path.posix.join(
              this.containerWorkRoot,
              rel.split(path.sep).join("/"),
            );
    }

    const args: string[] = [
      "run",
      "--rm",
      "--name",
      name,
      ...(this.opts.imagePullPolicy === undefined
        ? []
        : [`--pull=${this.opts.imagePullPolicy}`]),
      "--label",
      "stagent.sandbox=1",
      "--network",
      this.networkMode(input),
      "--cap-drop",
      "ALL",
      ...(this.opts.capAdd ?? ["DAC_OVERRIDE"]).flatMap((cap) => [
        "--cap-add",
        cap,
      ]),
      "--security-opt",
      "no-new-privileges",
      "--pids-limit",
      String(this.opts.pidsLimit ?? 512),
      "--memory",
      this.opts.memoryLimit ?? "2g",
      "--cpus",
      this.opts.cpus ?? "2",
    ];

    // TASK-P0.3b-2: 挂载配置接入
    const spec =
      mountSpec ??
      (input.mountMode !== undefined || input.scope !== undefined
        ? resolveScopedMounts(hostRoot, input.scope?.writable_paths ?? [], {
            containerWorkRoot: this.containerWorkRoot,
            mode:
              input.mountMode === "readonly_enforced"
                ? "readonly_enforced"
                : "scoped",
            readonlyPaths: [
              ...(input.scope?.readonly_paths ?? []),
              ...(input.scope?.strictly_forbidden_paths ?? []),
            ],
            rejectPatternPaths: input.scope?.strict_pattern_paths === true,
          })
        : undefined);

    if (spec) {
      args.push(...spec.dockerArgs);
    } else {
      // 既有全量读写单挂载（向后兼容未指定 scope/mountMode 的测试）
      args.push("-v", `${hostRoot}:${this.containerWorkRoot}`);
    }
    if (this.opts.verificationRuntimeNodeModulesOverlay === true) {
      args.push(
        "--tmpfs",
        `${path.posix.join(this.containerWorkRoot, "node_modules")}:rw,noexec,nosuid,nodev`,
        "--tmpfs",
        `${path.posix.join(this.containerWorkRoot, ".tmp")}:rw,noexec,nosuid,nodev`,
      );
    }

    args.push("-w", containerCwd);

    for (const mount of input.mounts ?? []) {
      args.push("-v", this.mountArg(mount));
    }
    for (const secret of secrets) {
      args.push("-v", `${secret.hostPath}:${secret.containerPath}:ro`);
      if (secret.pathEnvKey !== undefined && secret.pathEnvKey.length > 0) {
        args.push("-e", `${secret.pathEnvKey}=${secret.containerPath}`);
      }
    }
    for (const [key, value] of Object.entries(input.env ?? {})) {
      if (CONTAINER_SECRET_ENV_KEYS.has(key)) {
        throw new SandboxRejectedError(
          "SECRET_IN_PLAIN_ENV",
          `refusing to pass ${key} as plain docker -e; use secretFiles (TASK-W.9f)`,
        );
      }
      args.push("-e", `${key}=${value}`);
    }

    // TASK-P1.50：MODEL_GATEWAY Unix socket 挂载（网络仍为 none；不等于 EXPLICIT_TARGETS）
    const gw = this.opts.modelGateway;
    if (gw !== undefined) {
      const hostSocket = path.resolve(gw.hostSocketPath);
      const containerSocket =
        gw.containerSocketPath ?? MODEL_GATEWAY_CONTAINER_SOCKET_PATH;
      if (!containerSocket.startsWith("/")) {
        throw new SandboxRejectedError(
          "MOUNT_OUTSIDE_WORKTREE",
          `model gateway container socket path must be absolute: ${containerSocket}`,
        );
      }
      args.push("-v", `${hostSocket}:${containerSocket}`);
      const socketEnvKey = gw.socketEnvKey ?? MODEL_GATEWAY_SOCKET_ENV_KEY;
      // 若 withModelGatewayEnv 已写入则可能重复 -e；docker 后者覆盖，可接受。
      // 这里再确保 buildArgs 单独调用时也带上指针。
      if (input.env?.[socketEnvKey] === undefined) {
        args.push("-e", `${socketEnvKey}=${containerSocket}`);
      }
      if (
        gw.llmBaseUrl !== undefined &&
        gw.llmBaseUrl.length > 0 &&
        input.env?.["LLM_BASE_URL"] === undefined
      ) {
        args.push("-e", `LLM_BASE_URL=${gw.llmBaseUrl}`);
      }
    }

    args.push(this.image, ...input.argv);
    return args;
  }

  private mountArg(mount: SandboxMount): string {
    const target = assertMountTarget(mount.target, this.containerWorkRoot);
    const source = path.resolve(mount.source);
    return `${source}:${target}${mount.readonly === true ? ":ro" : ""}`;
  }

  /**
   * TASK-P1.50 / C1：MODEL_GATEWAY 模式下剥离供应商 secretFiles。
   * Key 只应由宿主网关持有；即使调用方（如未改的 openhands-adapter）仍传入，
   * 本宿主在 gateway 模式下也不把它们物化进容器。
   */
  private applyModelGatewaySecrets(input: SandboxRunInput): SandboxRunInput {
    const gw = this.opts.modelGateway;
    if (gw === undefined) return input;
    const strip = gw.stripVendorSecrets !== false;
    if (!strip) return input;
    const secrets = input.secretFiles ?? [];
    if (secrets.length === 0) return input;
    const kept = secrets.filter((secret) => {
      const base = path.posix.basename(secret.containerPath);
      return !CONTAINER_SECRET_ENV_KEYS.has(base);
    });
    if (kept.length === secrets.length) return input;
    const next: SandboxRunInput = { ...input };
    if (kept.length === 0) {
      delete next.secretFiles;
    } else {
      next.secretFiles = kept;
    }
    return next;
  }

  /** TASK-P1.50：把网关 socket 指针写入容器 Env（不含密钥）。 */
  private withModelGatewayEnv(input: SandboxRunInput): SandboxRunInput {
    const gw = this.opts.modelGateway;
    if (gw === undefined) return input;
    const containerSocket =
      gw.containerSocketPath ?? MODEL_GATEWAY_CONTAINER_SOCKET_PATH;
    const socketEnvKey = gw.socketEnvKey ?? MODEL_GATEWAY_SOCKET_ENV_KEY;
    const env: Record<string, string> = { ...(input.env ?? {}) };
    env[socketEnvKey] = containerSocket;
    if (
      gw.llmBaseUrl !== undefined &&
      gw.llmBaseUrl.length > 0 &&
      env["LLM_BASE_URL"] === undefined
    ) {
      env["LLM_BASE_URL"] = gw.llmBaseUrl;
    }
    return { ...input, env };
  }

  /**
   * 网络模式映射。只兑现 `DENY`；其余策略一律**拒绝**而不是降级为 `none`
   * （降级会让「已授权出站」静默失败，比拒绝更误导）。
   *
   * TASK-P1.50：即使配置了 `modelGateway`，仍只兑现 DENY→none；
   * 网关可达性靠 Unix socket 挂载，不把策略改成 EXPLICIT_TARGETS。
   */
  private networkMode(input: SandboxRunInput): string {
    const policy = input.networkPolicy ?? "DENY";
    if (policy === "DENY") return "none";
    throw new SandboxRejectedError(
      "NETWORK_TARGET_NOT_ALLOWED",
      `docker host cannot enforce per-target egress (policy: ${policy}); refusing instead of silently allowing or silently denying egress`,
    );
  }

  async run(
    input: SandboxRunInput,
    signal?: AbortSignal,
    callbacks?: SandboxRunCallbacks,
  ): Promise<SandboxRunOutcome> {
    const started = Date.now();
    const rejected = (
      rejection: SandboxRejectionCodeAlias,
      message: string,
    ): SandboxRunOutcome => ({
      exitCode: null,
      stdout: "",
      stderr: message,
      via: "rejected",
      rejection,
      durationMs: Date.now() - started,
    });

    if (!this.isAvailable()) {
      return rejected(
        "HOST_UNAVAILABLE",
        `container host unavailable: ${this.probeResult.detail}`,
      );
    }

    const name = `${this.opts.namePrefix ?? "stagent-sbx"}-${randomUUID().slice(0, 12)}`;
    let safe: SandboxRunInput;
    let args: string[];
    let materialized: MaterializedSecretMount[] = [];
    let mountSpec: ScopedMountSpec | undefined;
    const createdRuntimeNodeModulesMountpoints: string[] = [];
    const cleanupRuntimeNodeModulesMountpoint = (): void => {
      for (const mountpoint of createdRuntimeNodeModulesMountpoints
        .splice(0)
        .reverse()) {
        try {
          fs.rmdirSync(mountpoint);
        } catch {
          // The mountpoint is removed only when this call created it and it is empty.
        }
      }
    };
    try {
      // 宿主侧再校验一次（纵深防御）：即便有人绕过 `runInSandbox()` 直接调本类，
      // 也拿不到「挂载宿主根 / cwd 越界」的容器。
      // TASK-P1.50：先按 C1 剥离供应商 secret，再校验/物化。
      const gatewayReady = this.withModelGatewayEnv(
        this.applyModelGatewaySecrets(input),
      );
      safe = validateSandboxInput(gatewayReady);
      materialized = materializeSecretFiles(
        safe.secretFiles,
        this.containerWorkRoot,
      );

      const hostRoot = path.resolve(safe.worktreeRoot);
      if (this.opts.verificationRuntimeNodeModulesOverlay === true) {
        for (const relativePath of ["node_modules", ".tmp"]) {
          const runtimeMountpoint = path.join(hostRoot, relativePath);
          try {
            const stat = fs.lstatSync(runtimeMountpoint);
            if (!stat.isDirectory() || stat.isSymbolicLink()) {
              throw new SandboxRejectedError(
                "MOUNT_SCOPE_INVALID",
                `verification runtime ${relativePath} overlay requires a real directory mountpoint`,
              );
            }
          } catch (err) {
            if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
            fs.mkdirSync(runtimeMountpoint);
            createdRuntimeNodeModulesMountpoints.push(runtimeMountpoint);
          }
        }
      }
      const isScopedOrReadonly =
        safe.mountMode !== undefined || safe.scope !== undefined;

      if (isScopedOrReadonly) {
        const mode =
          safe.mountMode === "readonly_enforced"
            ? "readonly_enforced"
            : "scoped";
        mountSpec = resolveScopedMounts(
          hostRoot,
          safe.scope?.writable_paths ?? [],
          {
            containerWorkRoot: this.containerWorkRoot,
            mode,
            readonlyPaths: [
              ...(safe.scope?.readonly_paths ?? []),
              ...(safe.scope?.strictly_forbidden_paths ?? []),
            ],
            rejectPatternPaths: safe.scope?.strict_pattern_paths === true,
            // TASK-P1.40：降级日志走 appendDaemonLog（同 daemon.jsonl 通道）
            gitTmpfsSkipLogSink: (detail) => {
              this.logGitTmpfsSkip(hostRoot, detail);
            },
          },
        );

        if (mountSpec.placeholderPaths.length > 0) {
          prepareHostPlaceholders(hostRoot, mountSpec.placeholderPaths);
        }
      }

      args = this.buildArgs(safe, name, materialized, mountSpec);
    } catch (err) {
      cleanupMaterializedSecrets(materialized);
      cleanupRuntimeNodeModulesMountpoint();
      if (err instanceof SandboxRejectedError) {
        return rejected(err.code, err.message);
      }
      throw err;
    }

    let proc: ManagedProcess;
    let via: SandboxRunOutcome["via"] = "exit";
    try {
      // TASK-P1.11: Docker client 仅注入 clientEnv() 白名单环境变量
      proc = (this.opts.spawn ?? spawnManaged)({
        command: this.docker(),
        args,
        cwd: path.resolve(safe.worktreeRoot),
        env: clientEnv(),
        ...(signal === undefined ? {} : { signal }),
      });
      if (typeof proc.pid === "number") {
        try {
          callbacks?.onProcessStart?.(proc.pid);
        } catch {
          via = "SIGKILL";
          void proc.stop();
        }
      } else if (callbacks?.onProcessStart !== undefined) {
        via = "rejected";
      }
    } catch (err) {
      cleanupMaterializedSecrets(materialized);
      cleanupRuntimeNodeModulesMountpoint();
      return rejected(
        "HOST_UNAVAILABLE",
        `failed to launch docker client: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    try {
      const maxOutputChars =
        input.maxOutputChars === undefined
          ? Number.MAX_SAFE_INTEGER
          : Math.max(1_000, Math.min(input.maxOutputChars, 1_000_000));
      const stdout = createBoundedOutputCapture(maxOutputChars);
      const stderr = createBoundedOutputCapture(maxOutputChars);
      const drainStdout = (async () => {
        for await (const line of proc.lines) {
          appendBoundedOutput(stdout, line);
          try {
            callbacks?.onOutput?.("stdout", line);
          } catch {
            // Output observers must not rewrite the actual process outcome.
          }
        }
      })();
      const drainStderr = (async () => {
        for await (const line of proc.stderrLines ??
          (async function* () {})()) {
          appendBoundedOutput(stderr, line);
          try {
            callbacks?.onOutput?.("stderr", line);
          } catch {
            // Output observers must not rewrite the actual process outcome.
          }
        }
      })();

      const timeoutMs = input.timeoutMs ?? 60_000;
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<"timeout">((resolve) => {
        timeoutHandle = setTimeout(() => resolve("timeout"), timeoutMs);
      });
      const first = await Promise.race([
        proc.exited.then(() => "exit" as const),
        timeoutPromise,
      ]);
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
      if (first === "timeout") {
        via = "timeout";
        await proc.stop();
      }
      const { code, signal: processSignal } = await proc.exited;
      await Promise.all([drainStdout, drainStderr]).catch(() => undefined);

      // A watchdog may terminate the Docker client by PID rather than through
      // this host's AbortSignal. Any signalled client exit must still trigger
      // docker rm -f so the container cannot be orphaned.
      if (proc.pid === undefined || code === -1) {
        // Node spawn errors (for example docker ENOENT/EACCES) arrive through
        // ManagedProcess.exited rather than throwing from spawnManaged.
        via = "rejected";
      } else if (
        via === "exit" &&
        (signal?.aborted === true ||
          (callbacks?.onProcessStart !== undefined && processSignal !== null))
      ) {
        via = "SIGKILL";
      }

      if (via !== "exit") {
        // docker 客户端被杀不会带走容器：显式清理，避免孤儿容器
        this.cleanupContainer(name);
      }

      const outcomeMountMode: SandboxMountMode = mountSpec
        ? mountSpec.mode
        : "legacy_full_rw";
      const outcomeMountCount = mountSpec ? mountSpec.entries.length : 1;
      const skippedDueToGitFile =
        mountSpec?.gitTmpfsSkippedDueToGitFile === true;

      return {
        exitCode: code,
        stdout: finishBoundedOutput(stdout),
        stderr: finishBoundedOutput(stderr) || proc.stderr(),
        stdoutBytes: proc.stdoutBytes ?? stdout.bytes,
        stderrBytes:
          proc.stderrBytes ??
          (stderr.bytes || Buffer.byteLength(proc.stderr(), "utf8")),
        truncated:
          stdout.chars > maxOutputChars || stderr.chars > maxOutputChars,
        via,
        ...(via === "rejected"
          ? { rejection: "HOST_UNAVAILABLE" as const }
          : {}),
        durationMs: Date.now() - started,
        mountMode: outcomeMountMode,
        mountCount: outcomeMountCount,
        ...(skippedDueToGitFile
          ? {
              gitTmpfsSkippedDueToGitFile: true as const,
              ...(typeof mountSpec?.gitTmpfsSkipReason === "string" &&
              mountSpec.gitTmpfsSkipReason.trim() !== ""
                ? { gitTmpfsSkipReason: mountSpec.gitTmpfsSkipReason }
                : {}),
            }
          : {}),
      };
    } finally {
      cleanupMaterializedSecrets(materialized);
      cleanupRuntimeNodeModulesMountpoint();
    }
  }

  /**
   * TASK-P1.40：把 gitTmpfsSkipped* 降级写入 daemon.jsonl（appendDaemonLog）。
   * repoRoot：opts.repoRoot → 从 worktree 反推 → 仍无则回退 emitGitTmpfsSkipLog。
   */
  private logGitTmpfsSkip(
    worktreeRoot: string,
    detail: GitTmpfsSkipLogDetail,
  ): void {
    const repoRoot =
      (typeof this.opts.repoRoot === "string" &&
      this.opts.repoRoot.trim() !== ""
        ? path.resolve(this.opts.repoRoot)
        : undefined) ?? inferDaemonRepoRootFromWorktree(worktreeRoot);
    if (repoRoot !== undefined) {
      try {
        const writeLog = this.opts.appendDaemonLog ?? appendDaemonLog;
        writeLog(repoRoot, {
          level: "info",
          kind: GIT_TMPFS_SKIP_LOG_KIND,
          detail: {
            gitTmpfsSkippedDueToGitFile: detail.gitTmpfsSkippedDueToGitFile,
            gitTmpfsSkipReason: detail.gitTmpfsSkipReason,
            worktreeRoot: detail.worktreeRoot,
            containerWorkRoot: detail.containerWorkRoot,
          },
        });
        return;
      } catch {
        // 可观测性失败不得阻断容器启动
      }
    }
    emitGitTmpfsSkipLog(detail);
  }

  private cleanupContainer(name: string): void {
    if (this.opts.cleanup !== undefined) {
      this.opts.cleanup(name);
      return;
    }
    try {
      spawnSync(this.docker(), ["rm", "-f", name], {
        encoding: "utf8",
        timeout: 5_000,
      });
    } catch {
      // 清理失败不覆盖真实终止态；容器残留由运维侧 docker ps 可见
    }
  }
}

/** 局部别名：避免在返回构造处重复导入类型名 */
type SandboxRejectionCodeAlias = NonNullable<SandboxRunOutcome["rejection"]>;
