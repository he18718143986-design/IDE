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
import { STAGENT_UPSTREAM_HOST_HEADER } from "../../daemon/worker/cli-host/model-gateway-proxy";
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
