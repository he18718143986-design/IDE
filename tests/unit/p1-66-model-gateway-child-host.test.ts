/**
 * TASK-P1.66 · G2 IPC 修复（V2）——网关独立子进程宿主模块测试。
 *
 * - 起停：start → READY 握手 + socket 探测 → stop 后子进程退出、socket 文件清理；
 * - 异常回收：外部 SIGKILL 子进程 → 宿主感知 unexpected 退出、清理 socket、stop 幂等；
 *   启动失败（默认上游不在白名单 / 入口不握手超时）→ start 拒绝且无残留进程；
 * - allow/deny：参照 P1.65 V2，父进程 `spawnSync` 同步阻塞期间，独立探针进程经同一
 *   socket 请求，allow=200 / deny=403，10/10；
 * - 凭据：只用显式 mock 常量；密钥不进 argv / 子进程 env；上游一律子进程内 inline mock，
 *   不出站、不真调供应商。
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  E_MODEL_GATEWAY_CHILD_START_TIMEOUT,
  MODEL_GATEWAY_CHILD_LINE,
  ModelGatewayChildHost,
  minimalChildEnv,
  parseModelGatewayChildConfig,
  probeModelGatewaySocket,
  type ModelGatewayChildExitInfo,
} from "../../daemon/worker/cli-host/model-gateway-child-host";
import { STAGENT_UPSTREAM_HOST_HEADER } from "../../daemon/worker/cli-host/model-gateway-proxy";

/** 显式 mock 常量——不是任何真实供应商密钥。 */
const MOCK_KEY = "sk-p166-mock-not-a-real-vendor-key";
const IS_WIN = process.platform === "win32";
const ROUNDS = 10;

const HOSTS: ModelGatewayChildHost[] = [];
const RAW_CHILDREN: ChildProcess[] = [];
const TMP_DIRS: string[] = [];

afterEach(async () => {
  while (RAW_CHILDREN.length > 0) {
    const child = RAW_CHILDREN.pop();
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      await new Promise<void>((resolve) => {
        child.once("close", () => resolve());
        child.kill("SIGKILL");
      });
    }
  }
  while (HOSTS.length > 0) {
    await HOSTS.pop()?.stop();
  }
  while (TMP_DIRS.length > 0) {
    const dir = TMP_DIRS.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

function tmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p166-"));
  TMP_DIRS.push(dir);
  return dir;
}

function socketPath(): string {
  if (IS_WIN) {
    return `\\\\.\\pipe\\stagent-p166-${process.pid}-${Math.random().toString(36).slice(2)}`;
  }
  // unix socket 路径长度上限约 104 字节：用短 tmp 目录
  return path.join(tmpDir(), "gw.sock");
}

function makeHost(
  overrides: Partial<
    ConstructorParameters<typeof ModelGatewayChildHost>[0]
  > = {},
): ModelGatewayChildHost {
  const host = new ModelGatewayChildHost({
    socketPath: socketPath(),
    apiKey: MOCK_KEY,
    allowlist: ["api.openai.com"],
    defaultUpstreamHost: "api.openai.com",
    upstream: { kind: "inline-mock", marker: "p166" },
    startTimeoutMs: 15_000,
    ...overrides,
  });
  HOSTS.push(host);
  return host;
}

interface RawGatewayChild {
  process: ChildProcess;
  waitForLine: (tag: string, timeoutMs?: number) => Promise<string>;
  exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
}

/** Start the real child entry directly so tests can control parent ACK timing. */
function spawnRawGatewayChild(sock: string): RawGatewayChild {
  const host = makeHost({ socketPath: sock });
  const { executable, args } = host.describeSpawn();
  const child = spawn(executable, args, {
    stdio: ["pipe", "pipe", "pipe"],
    env: minimalChildEnv(),
    windowsHide: true,
  });
  RAW_CHILDREN.push(child);
  child.stderr?.resume();

  const queued: string[] = [];
  const waiters: Array<{
    tag: string;
    resolve: (line: string) => void;
    reject: (error: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];
  let stdoutBuf = "";
  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string | Buffer) => {
    stdoutBuf += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    let nl = stdoutBuf.indexOf("\n");
    while (nl !== -1) {
      const line = stdoutBuf.slice(0, nl);
      stdoutBuf = stdoutBuf.slice(nl + 1);
      const index = waiters.findIndex(
        (waiter) => line === waiter.tag || line.startsWith(waiter.tag + " "),
      );
      if (index === -1) {
        queued.push(line);
      } else {
        const waiter = waiters[index];
        if (waiter) {
          waiters.splice(index, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(line);
        } else {
          queued.push(line);
        }
      }
      nl = stdoutBuf.indexOf("\n");
    }
  });

  const waitForLine = (tag: string, timeoutMs = 5_000): Promise<string> => {
    const index = queued.findIndex(
      (line) => line === tag || line.startsWith(tag + " "),
    );
    if (index !== -1) return Promise.resolve(queued.splice(index, 1)[0] ?? "");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const pending = waiters.findIndex(
          (waiter) => waiter.resolve === resolve,
        );
        if (pending !== -1) waiters.splice(pending, 1);
        reject(new Error("timed out waiting for " + tag));
      }, timeoutMs);
      waiters.push({ tag, resolve, reject, timer });
    });
  };

  const exited = new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolve) => {
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });

  child.stdin?.write(
    JSON.stringify({
      v: 1,
      socketPath: sock,
      apiKey: MOCK_KEY,
      allowlist: ["api.openai.com"],
      defaultUpstreamHost: "api.openai.com",
      upstream: { kind: "inline-mock", marker: "p166-ack-test" },
    }) + "\n",
  );

  return { process: child, waitForLine, exited };
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(cond: () => boolean, ms = 5_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return cond();
}

/**
 * 在独立进程里经 socket 发 allow + deny 两个请求；本进程用 spawnSync 等待（事件循环阻塞），
 * 与 P1.65 V2 实测形态一致：阻塞的是宿主父进程，网关在另一个子进程里照常 accept。
 */
function probeWhileParentBlocked(sock: string): {
  allow: number;
  deny: number;
} {
  const script = `
const http = require("node:http");
function req(host) {
  return new Promise((resolve) => {
    const headers = host ? { ${JSON.stringify(STAGENT_UPSTREAM_HOST_HEADER)}: host } : {};
    const r = http.request({ socketPath: process.argv[1], path: "/v1/models", method: "GET", headers }, (res) => {
      res.resume(); res.on("end", () => resolve(res.statusCode));
    });
    r.on("error", () => resolve(-1));
    r.setTimeout(5000, () => { r.destroy(); resolve(-2); });
    r.end();
  });
}
(async () => {
  const allow = await req("");
  const deny = await req("evil.example.com");
  process.stdout.write(JSON.stringify({ allow, deny }));
})();
`;
  const r = spawnSync(process.execPath, ["-e", script, sock], {
    encoding: "utf8",
    timeout: 20_000,
  });
  return JSON.parse(r.stdout) as { allow: number; deny: number };
}

describe("TASK-P1.66 ModelGatewayChildHost", () => {
  it("starts the gateway child, passes READY handshake + socket probe, and stops cleanly", async () => {
    const host = makeHost();
    const { pid, address } = await host.start();
    expect(host.state).toBe("ready");
    expect(pid).toBe(host.pid);
    expect(pid).not.toBe(process.pid);
    expect(address.startsWith("unix:")).toBe(true);
    expect(await host.healthCheck()).toBe(true);

    const info = await host.stop();
    expect(info?.unexpected).toBe(false);
    expect(host.state).toBe("exited");
    expect(await waitFor(() => !isAlive(pid))).toBe(true);
    expect(
      await probeModelGatewaySocket(
        host.getAddress().slice("unix:".length),
        500,
      ),
    ).toBe(false);
    if (!IS_WIN) {
      expect(fs.existsSync(host.getAddress().slice("unix:".length))).toBe(
        false,
      );
    }
    expect(host.getLastSnapshot()?.egress_via).toBe("model_gateway");
    // 幂等
    expect(await host.stop()).toEqual(info);
  });

  it("waits for the parent SNAPSHOT_ACK before stopping the gateway child", async () => {
    const raw = spawnRawGatewayChild(socketPath());
    await raw.waitForLine(MODEL_GATEWAY_CHILD_LINE.ready);
    raw.process.stdin?.write(MODEL_GATEWAY_CHILD_LINE.shutdown + "\n");

    const snapshotLine = await raw.waitForLine(
      MODEL_GATEWAY_CHILD_LINE.snapshot,
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(raw.process.exitCode).toBeNull();

    raw.process.stdin?.write(MODEL_GATEWAY_CHILD_LINE.snapshotAck + "\n");
    const exit = await raw.exited;
    expect(exit.code).toBe(0);
    const snapshot = JSON.parse(
      snapshotLine.slice(MODEL_GATEWAY_CHILD_LINE.snapshot.length + 1),
    ) as { egress_via?: string };
    expect(snapshot.egress_via).toBe("model_gateway");
  }, 10_000);

  it("cleans up and exits non-zero when the parent never acknowledges SNAPSHOT", async () => {
    const sock = socketPath();
    const raw = spawnRawGatewayChild(sock);
    await raw.waitForLine(MODEL_GATEWAY_CHILD_LINE.ready);
    raw.process.stdin?.write(MODEL_GATEWAY_CHILD_LINE.shutdown + "\n");
    await raw.waitForLine(MODEL_GATEWAY_CHILD_LINE.snapshot);

    const exit = await raw.exited;
    expect(exit.code).toBe(1);
    if (!IS_WIN) expect(fs.existsSync(sock)).toBe(false);
  }, 10_000);

  it("cleans up and exits non-zero when the parent disconnects during shutdown", async () => {
    const sock = socketPath();
    const raw = spawnRawGatewayChild(sock);
    await raw.waitForLine(MODEL_GATEWAY_CHILD_LINE.ready);
    raw.process.stdin?.end();
    await raw.waitForLine(MODEL_GATEWAY_CHILD_LINE.snapshot);

    const exit = await raw.exited;
    expect(exit.code).toBe(1);
    if (!IS_WIN) expect(fs.existsSync(sock)).toBe(false);
  }, 10_000);

  it(`keeps allow=200 / deny=403 on the same socket while the parent is blocked in spawnSync (${ROUNDS}/${ROUNDS})`, async () => {
    const host = makeHost();
    await host.start();
    const sock = host.getAddress().slice("unix:".length);
    const results: Array<{ allow: number; deny: number }> = [];
    for (let i = 0; i < ROUNDS; i += 1) {
      results.push(probeWhileParentBlocked(sock));
    }
    expect(results.filter((r) => r.allow === 200).length).toBe(ROUNDS);
    expect(results.filter((r) => r.deny === 403).length).toBe(ROUNDS);

    await host.stop();
    if (!IS_WIN) {
      const snap = host.getLastSnapshot();
      expect(snap?.egress_allow_count).toBe(ROUNDS);
      expect(snap?.egress_deny_count).toBe(ROUNDS);
      expect(JSON.stringify(snap)).not.toContain(MOCK_KEY);
    }
  });

  it("detects an unexpected child exit (external SIGKILL), cleans the socket, and stop() stays idempotent", async () => {
    const exits: ModelGatewayChildExitInfo[] = [];
    const host = makeHost({ onExit: (i) => exits.push(i) });
    const { pid } = await host.start();
    const sock = host.getAddress().slice("unix:".length);

    process.kill(pid, "SIGKILL");
    expect(await waitFor(() => host.state === "exited")).toBe(true);
    expect(exits).toHaveLength(1);
    expect(exits[0]?.unexpected).toBe(true);
    expect(isAlive(pid)).toBe(false);
    if (!IS_WIN) expect(fs.existsSync(sock)).toBe(false);
    expect(await host.healthCheck()).toBe(false);
    expect((await host.stop())?.unexpected).toBe(true);
  });

  it("rejects start when the child reports a config error (default upstream not allowlisted) and leaves no process", async () => {
    const host = makeHost({
      allowlist: ["api.openai.com"],
      defaultUpstreamHost: "evil.example.com",
    });
    await expect(host.start()).rejects.toMatchObject({
      code: "E_MODEL_GATEWAY_DEFAULT_NOT_ALLOWLISTED",
    });
    expect(host.state).toBe("exited");
    const pid = host.pid;
    expect(pid).toBeDefined();
    if (pid !== undefined)
      expect(await waitFor(() => !isAlive(pid))).toBe(true);
  });

  it("times out a child that never handshakes, kills it, and leaves no process", async () => {
    const dir = tmpDir();
    const hang = path.join(dir, "hang.mjs");
    fs.writeFileSync(
      hang,
      "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);\n",
    );
    const host = makeHost({
      entryPath: hang,
      startTimeoutMs: 1_000,
      stopTimeoutMs: 500,
    });
    await expect(host.start()).rejects.toMatchObject({
      code: E_MODEL_GATEWAY_CHILD_START_TIMEOUT,
    });
    expect(host.state).toBe("exited");
    const pid = host.pid;
    if (pid !== undefined)
      expect(await waitFor(() => !isAlive(pid))).toBe(true);
  });

  it("never puts the API key into argv or the child env", () => {
    const host = makeHost();
    const spawnDesc = host.describeSpawn();
    expect(JSON.stringify(spawnDesc)).not.toContain(MOCK_KEY);
    const env = minimalChildEnv({
      PATH: "/bin",
      SOME_VENDOR_API_KEY: MOCK_KEY,
    });
    expect(env).toEqual({ PATH: "/bin" });
  });

  it("validates the stdin config line shape", () => {
    const ok = parseModelGatewayChildConfig(
      JSON.stringify({
        v: 1,
        socketPath: "/tmp/x.sock",
        apiKey: MOCK_KEY,
        allowlist: ["api.openai.com"],
        upstream: { kind: "inline-mock", marker: "m" },
      }),
    );
    expect(ok.upstream).toEqual({ kind: "inline-mock", marker: "m" });
    expect(() =>
      parseModelGatewayChildConfig(
        JSON.stringify({
          v: 1,
          socketPath: "",
          apiKey: "",
          allowlist: [],
          upstream: { kind: "vendor" },
        }),
      ),
    ).toThrow();
    expect(() => parseModelGatewayChildConfig("not json")).toThrow();
  });
});
