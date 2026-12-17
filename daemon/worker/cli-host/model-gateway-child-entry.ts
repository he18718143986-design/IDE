/**
 * TASK-P1.66 · G2 IPC 修复（V2）——网关独立子进程入口。
 *
 * 由 `model-gateway-child-host.ts` 以 `node --import <tsx loader> <本文件>` 拉起，
 * 本进程就是网关进程本体（不经 tsx cli 包装层，避免多一层进程导致 SIGKILL 漏杀）。
 *
 * 协议（行文本）：
 * - stdin 第一行：JSON 配置 `ModelGatewayChildConfig`（含 apiKey）。**密钥只走 stdin
 *   管道，不走 argv / env**；本进程不读任何环境变量取 Key、不读 `.stagent/`。
 * - stdout：就绪后打印 `READY <json>`（pid / 网关地址，无凭据）；收到 stdin `SHUTDOWN`
 *   命令、SIGTERM / SIGINT 或 stdin 关闭（父进程消失）时打印 `SNAPSHOT <json>`，并等待父进程回写
 *   `SNAPSHOT_ACK` 后再清理网关并退出；ACK 超时或父进程断开则清理后以非零状态退出。
 *
 * 子进程内复用既有 `ModelGatewayProxy`（readonly，不改其实现）。上游 `inline-mock`
 * 档把 mock 上游放在本子进程内（与 P1.65 V2 实测形态一致），上游 `vendor` 档使用
 * `ModelGatewayProxy` 自身的默认转发。
 */
import http from "node:http";
import { ModelGatewayProxy } from "./model-gateway-proxy.ts";
import {
  MODEL_GATEWAY_CHILD_LINE,
  parseModelGatewayChildConfig,
  type ModelGatewayChildConfig,
} from "./model-gateway-child-host.ts";

function emit(tag: string, payload: unknown): void {
  process.stdout.write(`${tag} ${JSON.stringify(payload)}\n`);
}

/** Wait for the host to parse SNAPSHOT and explicitly acknowledge it. */
const SNAPSHOT_ACK_TIMEOUT_MS = 1_500;

function waitForSnapshotAck(): Promise<boolean> {
  return new Promise((resolve) => {
    let buf = "";
    let settled = false;
    const finish = (acknowledged: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdin.off("data", onData);
      process.stdin.off("end", onEnd);
      process.stdin.off("close", onClose);
      resolve(acknowledged);
    };
    const onData = (chunk: Buffer | string): void => {
      buf += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      let nl = buf.indexOf("\n");
      while (nl !== -1) {
        const line = buf.slice(0, nl).replace(/\r$/, "");
        buf = buf.slice(nl + 1);
        if (line === MODEL_GATEWAY_CHILD_LINE.snapshotAck) {
          finish(true);
          return;
        }
        nl = buf.indexOf("\n");
      }
    };
    const onEnd = (): void => finish(false);
    const onClose = (): void => finish(false);

    const timer = setTimeout(() => finish(false), SNAPSHOT_ACK_TIMEOUT_MS);
    process.stdin.on("data", onData);
    process.stdin.once("end", onEnd);
    process.stdin.once("close", onClose);
    process.stdin.resume();
  });
}

function readConfigLine(): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const onData = (chunk: Buffer | string): void => {
      buf += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      const nl = buf.indexOf("\n");
      if (nl !== -1) {
        process.stdin.off("data", onData);
        process.stdin.off("end", onEnd);
        resolve(buf.slice(0, nl));
      }
    };
    const onEnd = (): void => reject(new Error("stdin closed before config"));
    process.stdin.on("data", onData);
    process.stdin.on("end", onEnd);
  });
}

async function startInlineMock(
  config: Extract<ModelGatewayChildConfig["upstream"], { kind: "inline-mock" }>,
): Promise<{ port: number; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(config.statusCode ?? 200, {
        "content-type": "application/json",
      });
      res.end(
        JSON.stringify({ ok: true, mock: true, marker: config.marker ?? "" }),
      );
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("inline mock upstream bind failed");
  }
  return {
    port: addr.port,
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

function loopbackForward(port: number) {
  return (
    options: {
      path: string;
      method: string;
      headers: http.OutgoingHttpHeaders;
    },
    body: Buffer,
  ): Promise<{
    statusCode: number;
    headers: http.IncomingHttpHeaders;
    body: Buffer;
  }> =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          path: options.path,
          method: options.method,
          headers: options.headers,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer | string) =>
            chunks.push(typeof c === "string" ? Buffer.from(c) : c),
          );
          res.on("end", () =>
            resolve({
              statusCode: res.statusCode ?? 502,
              headers: res.headers,
              body: Buffer.concat(chunks),
            }),
          );
        },
      );
      req.on("error", reject);
      if (body.length > 0) req.write(body);
      req.end();
    });
}

async function main(): Promise<void> {
  let config: ModelGatewayChildConfig;
  try {
    config = parseModelGatewayChildConfig(await readConfigLine());
  } catch {
    emit(MODEL_GATEWAY_CHILD_LINE.error, {
      code: "E_MODEL_GATEWAY_CHILD_CONFIG_INVALID",
    });
    process.exit(1);
  }

  let mock: { port: number; close: () => Promise<void> } | undefined;
  let gateway: ModelGatewayProxy;
  let address: string;
  try {
    if (config.upstream.kind === "inline-mock") {
      mock = await startInlineMock(config.upstream);
    }
    gateway = new ModelGatewayProxy({
      apiKey: config.apiKey,
      allowlist: config.allowlist,
      listen: { kind: "unix", socketPath: config.socketPath },
      ...(config.defaultUpstreamHost === undefined
        ? {}
        : { defaultUpstreamHost: config.defaultUpstreamHost }),
      ...(config.authScheme === undefined
        ? {}
        : { authScheme: config.authScheme }),
      upstreamProtocol:
        mock === undefined ? (config.upstreamProtocol ?? "https") : "http",
      ...(mock === undefined ? {} : { forward: loopbackForward(mock.port) }),
    });
    address = await gateway.start();
  } catch (err) {
    const code =
      err &&
      typeof err === "object" &&
      "code" in err &&
      typeof (err as { code: unknown }).code === "string"
        ? (err as { code: string }).code
        : "E_MODEL_GATEWAY_CHILD_START_FAILED";
    emit(MODEL_GATEWAY_CHILD_LINE.error, { code });
    if (mock) await mock.close();
    process.exit(1);
  }

  let stopping = false;
  const stop = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;

    // The host ACKs only after parsing and storing a valid witness snapshot.
    // A stdout write callback alone does not prove that the parent consumed it.
    let exitCode = 1;
    try {
      const snapshot = gateway.getWitnessSnapshot();
      const acknowledged = waitForSnapshotAck();
      emit(MODEL_GATEWAY_CHILD_LINE.snapshot, snapshot);
      exitCode = (await acknowledged) ? 0 : 1;
    } catch {
      // Continue cleanup even if snapshot generation or transmission fails.
      exitCode = 1;
    }

    try {
      await gateway.stop();
    } catch {
      exitCode = 1;
    }
    if (mock) {
      try {
        await mock.close();
      } catch {
        exitCode = 1;
      }
    }
    process.stdin.pause();
    process.stdin.destroy();
    process.exitCode = exitCode;
  };
  let commandBuf = "";
  process.stdin.on("data", (chunk: Buffer | string) => {
    commandBuf += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    let nl = commandBuf.indexOf("\n");
    while (nl !== -1) {
      const command = commandBuf.slice(0, nl).replace(/\r$/, "");
      commandBuf = commandBuf.slice(nl + 1);
      if (command === MODEL_GATEWAY_CHILD_LINE.shutdown) {
        void stop();
        return;
      }
      nl = commandBuf.indexOf("\n");
    }
  });
  process.on("SIGTERM", () => void stop());
  process.on("SIGINT", () => void stop());
  // 父进程消失（stdin 管道关闭）时自行回收，避免孤儿网关进程。
  process.stdin.on("end", () => void stop());
  process.stdin.on("close", () => void stop());
  process.stdin.resume();

  // READY is the parent's permission to begin normal host operations. Emit it
  // only after all shutdown handlers are installed so an immediate SIGTERM or
  // parent disconnect cannot race the SNAPSHOT handshake setup.
  emit(MODEL_GATEWAY_CHILD_LINE.ready, { pid: process.pid, address });
}

void main();
