/**
 * TASK-P1.67 · G2 IPC 接线——`server.ts` 接入 `ModelGatewayChildHost`。
 *
 * - 启停：Daemon start 拉起子进程、stop 回收（SIGTERM→超时 SIGKILL）；
 * - 异常回收：外部 SIGKILL 子进程 → Daemon 登记 fail-closed 故障态，
 *   `assertModelGatewayChildReady` / `getModelGatewayChildSocketPath` 报错，不静默降级；
 * - 传参：socket / allowlist 经宿主生效（allow=200 / deny=403）；密钥不进 argv / 子进程 env；
 * - 上游一律 inline-mock；测试只用显式 mock 常量。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDaemon,
  E_MODEL_GATEWAY_CHILD_UNAVAILABLE,
  type StagentDaemon,
} from "../../daemon/server";
import {
  minimalChildEnv,
  probeModelGatewaySocket,
} from "../../daemon/worker/cli-host/model-gateway-child-host";
import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
  STAGENT_UPSTREAM_HOST_HEADER,
} from "../../daemon/worker/cli-host/model-gateway-proxy";
import {
  createDefaultWorkerRegistry,
  OPENHANDS_WORKER_ADAPTER_ID,
  openhandsSandboxDispatchFactory,
  WORKER_MODEL_GATEWAY_LLM_BASE_URL,
} from "../../daemon/worker/default-worker-registry";
import type { AdapterRegistry } from "../../daemon/worker/adapter-registry";
import {
  E_ADAPTER_SANDBOX_LOCKED,
  requireControlledDispatch,
  type WorkerDispatchContext,
  type WorkerDispatchFactory,
} from "../../daemon/worker/worker-dispatch";
import type {
  ContainerHostPort,
  SandboxRunInput,
} from "../../daemon/worker/sandbox/container-host";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import { safeRmSync } from "../helpers/tmp";

/** 显式 mock 常量——不是任何真实供应商密钥。 */
const MOCK_KEY = "sk-p167-mock-not-a-real-vendor-key";
const IS_WIN = process.platform === "win32";

const DAEMONS: StagentDaemon[] = [];
const TMP_DIRS: string[] = [];

afterEach(async () => {
  while (DAEMONS.length > 0) {
    const d = DAEMONS.pop();
    if (d?.isRunning) await d.stop();
  }
  while (TMP_DIRS.length > 0) {
    const dir = TMP_DIRS.pop();
    if (dir) {
      try {
        safeRmSync(dir);
      } catch {
        /* ignore */
      }
    }
  }
});

function tmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p167-"));
  TMP_DIRS.push(dir);
  return dir;
}

function socketPath(): string {
  if (IS_WIN) {
    return `\\\\.\\pipe\\stagent-p167-${process.pid}-${Math.random().toString(36).slice(2)}`;
  }
  return path.join(tmpDir(), "gw.sock");
}

function waitFor(
  pred: () => boolean,
  timeoutMs = 10_000,
  stepMs = 50,
): Promise<boolean> {
  const start = Date.now();
  return new Promise((resolve) => {
    const tick = (): void => {
      if (pred()) {
        resolve(true);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(tick, stepMs);
    };
    tick();
  });
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

type WorkerHostInspection = {
  isAvailable: () => boolean;
  run: (input: unknown) => Promise<{
    via: string;
    rejection?: string;
    stderr: string;
  }>;
  buildArgs: (input: unknown, name: string) => string[];
  opts?: {
    modelGateway?: {
      hostSocketPath?: string;
      containerSocketPath?: string;
      socketEnvKey?: string;
      llmBaseUrl?: string;
      stripVendorSecrets?: boolean;
    };
    verificationRuntimeNodeModulesOverlay?: boolean;
  };
};

function workerWiringInternals(daemon: StagentDaemon): {
  containerHost?: WorkerHostInspection;
  workerRegistry?: AdapterRegistry;
} {
  const orchestrator = (
    daemon as unknown as {
      orchestrator: {
        containerHost?: unknown;
        workerRegistry?: unknown;
      };
    }
  ).orchestrator;
  return {
    ...(orchestrator.containerHost === undefined
      ? {}
      : {
          containerHost:
            orchestrator.containerHost as unknown as WorkerHostInspection,
        }),
    ...(orchestrator.workerRegistry === undefined
      ? {}
      : {
          workerRegistry: orchestrator.workerRegistry as AdapterRegistry,
        }),
  };
}

function makeOpenHandsWorkerContract(): SoftwareContract {
  const draft = createContractDraft({
    title: "P1.67 Worker model gateway wiring",
    description: "explicit MODEL_GATEWAY config must reach OpenHands adapter",
    acceptanceCriteria: ["gateway socket config is shared"],
    writablePaths: ["src/**"],
    workerSpec: {
      adapter_id: OPENHANDS_WORKER_ADAPTER_ID,
      control_mode: "SANDBOX_ENFORCED",
    },
    commands: [
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ],
  });
  return softwareContractSchema.parse({
    ...draft,
    creation_mode: "SEALED_SPEC",
    lifecycle_state: "EXECUTING",
    approval: {
      status: "APPROVED",
      approved_by: "p167-test",
      approved_at: new Date().toISOString(),
    },
  });
}

async function invokeOpenHandsFactoryWithStubHost(
  factory: WorkerDispatchFactory,
  repoRoot: string,
  worktreeRoot: string,
): Promise<SandboxRunInput[]> {
  const calls: SandboxRunInput[] = [];
  const host: ContainerHostPort = {
    kind: "docker/p167-stub",
    isAvailable: () => true,
    run: async (input) => {
      calls.push(input);
      return {
        exitCode: 0,
        stdout: "stub-ok",
        stderr: "",
        via: "exit",
        durationMs: 1,
      };
    },
  };
  const contract = makeOpenHandsWorkerContract();
  const context: WorkerDispatchContext = {
    contract,
    gateway: {} as never,
    costMonitor: {} as never,
    modelClient: {} as never,
    repoRoot,
    worktreeRoot,
    containerHost: host,
  };
  await factory(context).run();
  return calls;
}

function prepareWorkerPaths(): { repoRoot: string; worktreeRoot: string } {
  const repoRoot = tmpDir();
  const worktreeRoot = path.join(repoRoot, "worktree");
  fs.mkdirSync(path.join(worktreeRoot, "src"), { recursive: true });
  return { repoRoot, worktreeRoot };
}

function httpOverUnix(
  sock: string,
  hostHeader: string,
): Promise<{ status: number }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath: sock,
        path: "/v1/models",
        method: "GET",
        headers: {
          host: "model-gateway",
          [STAGENT_UPSTREAM_HOST_HEADER]: hostHeader,
        },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve({ status: res.statusCode ?? 0 }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}

describe("TASK-P1.67 ModelGatewayChild wiring via server.ts", () => {
  it("starts the gateway child with Daemon.start and stops it on Daemon.stop", async () => {
    const sock = socketPath();
    const daemon = createDaemon({
      repoRoot: tmpDir(),
      startPort: 5301,
      endPort: 5310,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: sock,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        defaultUpstreamHost: "api.openai.com",
        upstream: { kind: "inline-mock", marker: "p167" },
        startTimeoutMs: 15_000,
      },
    });
    DAEMONS.push(daemon);

    await daemon.start();
    expect(daemon.getModelGatewayChildState()).toBe("ready");
    const pid = daemon.getModelGatewayChildPid();
    expect(pid).toBeDefined();
    expect(pid).not.toBe(process.pid);
    expect(daemon.getModelGatewayChildFault()).toBeNull();
    expect(daemon.getModelGatewayChildSocketPath()).toBe(sock);
    expect(await probeModelGatewaySocket(sock)).toBe(true);

    await daemon.stop();
    expect(daemon.getModelGatewayChildState()).toBeNull();
    expect(
      await waitFor(() => (pid !== undefined ? !isAlive(pid) : true)),
    ).toBe(true);
    if (!IS_WIN) {
      expect(fs.existsSync(sock)).toBe(false);
    }
    expect(await probeModelGatewaySocket(sock, 500)).toBe(false);
  });

  it("serves allow=200 / deny=403 on the wired socket (stdin allowlist takes effect)", async () => {
    if (IS_WIN) return; // unix socket HTTP path
    const sock = socketPath();
    const daemon = createDaemon({
      repoRoot: tmpDir(),
      startPort: 5311,
      endPort: 5320,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: sock,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        defaultUpstreamHost: "api.openai.com",
        upstream: { kind: "inline-mock", marker: "p167" },
        startTimeoutMs: 15_000,
      },
    });
    DAEMONS.push(daemon);
    await daemon.start();

    const allow = await httpOverUnix(sock, "api.openai.com");
    const deny = await httpOverUnix(sock, "evil.example.com");
    expect(allow.status).toBe(200);
    expect(deny.status).toBe(403);

    await daemon.stop();
  });

  it("fail-closes when the child exits unexpectedly (no silent degrade)", async () => {
    const sock = socketPath();
    const exits: Array<{ unexpected: boolean }> = [];
    const daemon = createDaemon({
      repoRoot: tmpDir(),
      startPort: 5321,
      endPort: 5330,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: sock,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        defaultUpstreamHost: "api.openai.com",
        upstream: { kind: "inline-mock", marker: "p167" },
        startTimeoutMs: 15_000,
        onExit: (info) => exits.push(info),
      },
    });
    DAEMONS.push(daemon);
    await daemon.start();
    const pid = daemon.getModelGatewayChildPid();
    expect(pid).toBeDefined();

    process.kill(pid!, "SIGKILL");
    expect(
      await waitFor(
        () => daemon.getModelGatewayChildFault()?.unexpected === true,
      ),
    ).toBe(true);
    expect(exits.some((e) => e.unexpected)).toBe(true);

    expect(() => daemon.assertModelGatewayChildReady()).toThrowError(
      expect.objectContaining({ code: E_MODEL_GATEWAY_CHILD_UNAVAILABLE }),
    );
    expect(() => daemon.getModelGatewayChildSocketPath()).toThrowError(
      expect.objectContaining({ code: E_MODEL_GATEWAY_CHILD_UNAVAILABLE }),
    );

    const workerHost = workerWiringInternals(daemon).containerHost;
    expect(workerHost).toBeDefined();
    expect(workerHost?.isAvailable()).toBe(false);
    const rejected = await workerHost!.run({
      worktreeRoot: tmpDir(),
      argv: ["true"],
      networkPolicy: "DENY",
    });
    expect(rejected.via).toBe("rejected");
    expect(rejected.rejection).toBe("HOST_UNAVAILABLE");
    expect(rejected.stderr).toContain("model gateway child");

    // Daemon HTTP 仍可停；故障态不静默清掉「曾异常」的事实直到 stop 回收。
    expect(daemon.isRunning).toBe(true);
    await daemon.stop();
  });

  it("never puts the API key into argv (describeSpawn) or minimal child env", () => {
    const sock = socketPath();
    const daemon = createDaemon({
      repoRoot: tmpDir(),
      startPort: 5331,
      endPort: 5340,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: sock,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        upstream: { kind: "inline-mock", marker: "p167" },
      },
    });
    DAEMONS.push(daemon);
    // describeSpawn 在 host 构造后才有；先 start 再查，或仅查 minimalChildEnv。
    // 密钥通道纪律：minimalChildEnv 不透传密钥类变量；spawn argv 不含 key。
    const env = minimalChildEnv({
      PATH: "/bin",
      OPENAI_API_KEY: MOCK_KEY,
      SOME_VENDOR_API_KEY: MOCK_KEY,
    });
    expect(env).toEqual({ PATH: "/bin" });
    expect(JSON.stringify(env)).not.toContain(MOCK_KEY);
  });

  it("after start, describeSpawn argv does not contain the mock key", async () => {
    const sock = socketPath();
    const daemon = createDaemon({
      repoRoot: tmpDir(),
      startPort: 5341,
      endPort: 5350,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: sock,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        defaultUpstreamHost: "api.openai.com",
        upstream: { kind: "inline-mock", marker: "p167" },
        startTimeoutMs: 15_000,
      },
    });
    DAEMONS.push(daemon);
    await daemon.start();
    const desc = daemon.describeModelGatewayChildSpawn();
    expect(desc).not.toBeNull();
    expect(JSON.stringify(desc)).not.toContain(MOCK_KEY);
    // 额外：子进程 cmdline 不含密钥（posix）
    const pid = daemon.getModelGatewayChildPid();
    if (!IS_WIN && pid !== undefined) {
      const r = spawnSync("ps", ["-p", String(pid), "-o", "args="], {
        encoding: "utf8",
      });
      if (r.status === 0) {
        expect(r.stdout).not.toContain(MOCK_KEY);
      }
    }
    await daemon.stop();
  });

  it("leaves default Daemon start/stop unchanged when modelGatewayChild is omitted", async () => {
    const daemon = createDaemon({
      repoRoot: tmpDir(),
      startPort: 5351,
      endPort: 5360,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
    });
    DAEMONS.push(daemon);
    await daemon.start();
    expect(daemon.getModelGatewayChildState()).toBeNull();
    expect(daemon.getModelGatewayChildFault()).toBeNull();
    expect(daemon.describeModelGatewayChildSpawn()).toBeNull();
    expect(() => daemon.getModelGatewayChildSocketPath()).toThrowError(
      expect.objectContaining({ code: E_MODEL_GATEWAY_CHILD_UNAVAILABLE }),
    );
    await daemon.stop();
  });
});

describe("TASK-P1.67 Worker container MODEL_GATEWAY default wiring", () => {
  const previousLlmApiKey = process.env["LLM_API_KEY"];
  const previousLlmBaseUrl = process.env["LLM_BASE_URL"];

  afterEach(() => {
    if (previousLlmApiKey === undefined) {
      delete process.env["LLM_API_KEY"];
    } else {
      process.env["LLM_API_KEY"] = previousLlmApiKey;
    }
    if (previousLlmBaseUrl === undefined) {
      delete process.env["LLM_BASE_URL"];
    } else {
      process.env["LLM_BASE_URL"] = previousLlmBaseUrl;
    }
  });

  it("omitted modelGatewayChild keeps default registry factory and Docker host unchanged", async () => {
    delete process.env["LLM_API_KEY"];
    delete process.env["LLM_BASE_URL"];
    const { repoRoot, worktreeRoot } = prepareWorkerPaths();
    const daemon = createDaemon({
      repoRoot,
      startPort: 5361,
      endPort: 5364,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
    });
    DAEMONS.push(daemon);
    const { containerHost, workerRegistry } = workerWiringInternals(daemon);
    expect(workerRegistry).toBeDefined();
    expect(containerHost).toBeDefined();
    expect(
      workerRegistry!.getDispatchFactory(OPENHANDS_WORKER_ADAPTER_ID),
    ).toBe(openhandsSandboxDispatchFactory);
    expect(containerHost!.opts?.modelGateway).toBeUndefined();
    const args = containerHost!.buildArgs(
      {
        worktreeRoot,
        argv: ["true"],
        networkPolicy: "DENY",
      },
      "p167-default-worker",
    );
    expect(args.join("\0")).toContain("--network\0none");
    expect(args.join("\0")).not.toContain(MODEL_GATEWAY_CONTAINER_SOCKET_PATH);
    expect(args.join("\0")).not.toContain(MODEL_GATEWAY_SOCKET_ENV_KEY);

    const calls = await invokeOpenHandsFactoryWithStubHost(
      openhandsSandboxDispatchFactory,
      repoRoot,
      worktreeRoot,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]!.env?.[MODEL_GATEWAY_SOCKET_ENV_KEY]).toBeUndefined();
    expect(calls[0]!.env?.["LLM_BASE_URL"]).toBeUndefined();
  });

  it("explicit modelGatewayChild shares the same socket config between registry factory and Worker Docker host", async () => {
    process.env["LLM_API_KEY"] = MOCK_KEY;
    delete process.env["LLM_BASE_URL"];
    const { repoRoot, worktreeRoot } = prepareWorkerPaths();
    const socket = socketPath();
    const daemon = createDaemon({
      repoRoot,
      startPort: 5365,
      endPort: 5368,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: socket,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        defaultUpstreamHost: "api.openai.com",
        upstream: { kind: "inline-mock", marker: "p167-worker-wiring" },
        startTimeoutMs: 15_000,
      },
    });
    DAEMONS.push(daemon);
    const { containerHost, workerRegistry } = workerWiringInternals(daemon);
    expect(workerRegistry).toBeDefined();
    expect(containerHost).toBeDefined();
    const factory = workerRegistry!.getDispatchFactory(
      OPENHANDS_WORKER_ADAPTER_ID,
    );
    expect(factory).toBeDefined();
    expect(factory).not.toBe(openhandsSandboxDispatchFactory);

    expect(containerHost!.opts?.modelGateway).toEqual({
      hostSocketPath: socket,
      containerSocketPath: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
      socketEnvKey: MODEL_GATEWAY_SOCKET_ENV_KEY,
      llmBaseUrl: WORKER_MODEL_GATEWAY_LLM_BASE_URL,
      stripVendorSecrets: true,
    });
    const calls = await invokeOpenHandsFactoryWithStubHost(
      factory!,
      repoRoot,
      worktreeRoot,
    );
    expect(calls).toHaveLength(1);
    const input = calls[0]!;
    const bridgeUrl = input.env?.["LLM_BASE_URL"];
    expect(bridgeUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

    // The Docker host must preserve an adapter-provided loopback endpoint;
    // when no adapter URL is present, the generic gateway URL remains fallback.
    const applyGatewayEnv = (
      containerHost as unknown as {
        withModelGatewayEnv: (value: SandboxRunInput) => SandboxRunInput;
      }
    ).withModelGatewayEnv.bind(containerHost);
    const preserved = applyGatewayEnv({
      worktreeRoot,
      argv: ["true"],
      networkPolicy: "DENY",
      ...(input.env === undefined ? {} : { env: input.env }),
    });
    expect(preserved.env?.["LLM_BASE_URL"]).toBe(bridgeUrl);
    const fallback = applyGatewayEnv({
      worktreeRoot,
      argv: ["true"],
      networkPolicy: "DENY",
      env: {},
    });
    expect(fallback.env?.["LLM_BASE_URL"]).toBe(
      WORKER_MODEL_GATEWAY_LLM_BASE_URL,
    );

    const args = containerHost!.buildArgs(
      {
        worktreeRoot,
        argv: ["true"],
        networkPolicy: "DENY",
        ...(input.env === undefined ? {} : { env: input.env }),
      },
      "p167-wired-worker",
    );
    const joined = args.join("\0");
    expect(joined).toContain("--network\0none");
    expect(joined).toContain(
      `${socket}:${MODEL_GATEWAY_CONTAINER_SOCKET_PATH}`,
    );
    expect(joined).toContain(
      `${MODEL_GATEWAY_SOCKET_ENV_KEY}=${MODEL_GATEWAY_CONTAINER_SOCKET_PATH}`,
    );
    expect(joined).toContain(`LLM_BASE_URL=${bridgeUrl}`);
    expect(joined).not.toContain(MOCK_KEY);
    expect(JSON.stringify(containerHost!.opts?.modelGateway)).not.toContain(
      MOCK_KEY,
    );
    expect(input.env?.[MODEL_GATEWAY_SOCKET_ENV_KEY]).toBe(
      MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    );
    expect(input.env?.["LLM_BASE_URL"]).toBe(bridgeUrl);
    expect(input.secretFiles ?? []).toEqual([]);
    expect(JSON.stringify(input)).not.toContain(MOCK_KEY);
    expect(input.networkPolicy ?? "DENY").toBe("DENY");
  });

  it("fails closed on Worker container path while gateway child is not ready or faulted", async () => {
    const { repoRoot, worktreeRoot } = prepareWorkerPaths();
    const socket = socketPath();
    const daemon = createDaemon({
      repoRoot,
      startPort: 5369,
      endPort: 5372,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: socket,
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        upstream: { kind: "inline-mock", marker: "p167-worker-not-ready" },
      },
    });
    DAEMONS.push(daemon);
    const { containerHost, workerRegistry } = workerWiringInternals(daemon);
    expect(containerHost).toBeDefined();
    expect(workerRegistry).toBeDefined();
    expect(containerHost!.isAvailable()).toBe(false);
    expect(() =>
      requireControlledDispatch(workerRegistry!, OPENHANDS_WORKER_ADAPTER_ID, {
        containerHost: containerHost as unknown as ContainerHostPort,
      }),
    ).toThrow(E_ADAPTER_SANDBOX_LOCKED);
    const rejected = await containerHost!.run({
      worktreeRoot,
      argv: ["true"],
      networkPolicy: "DENY",
    });
    expect(rejected.via).toBe("rejected");
    expect(rejected.rejection).toBe("HOST_UNAVAILABLE");
    expect(rejected.stderr).toContain("model gateway child");
  });
});
