/**
 * TASK-P1.65 · 变体 V2（O0a-β）：产品 `ModelGatewayProxy` 放在独立 Node 子进程。
 *
 * 【未实测】本文件尚未在 Docker 环境运行验证，首次运行可能需修。
 *
 * - 网关配置与 P1.51 相同（allowlist ["api.openai.com","127.0.0.1"]、默认上游
 *   api.openai.com、upstreamProtocol http、listen unix）；
 * - **mock 上游也放在本子进程内**：若 mock 上游留在父进程，父进程 `spawnSync`
 *   阻塞时转发同样会卡住，V2 就测不出「网关独立进程」的效果；
 * - Key 为 mock 常量，不读任何环境变量 / `.stagent` / 凭据文件；不真调供应商；
 * - 就绪后向 stdout 打印一行 `READY <socket>`；收到 SIGTERM 时把见证快照
 *   （无凭据）写到 argv[3]，然后停网关退出。
 *
 * 用法（由 p165-g2-ipc-o0a-rerun.mts 拉起）：
 *   node node_modules/tsx/dist/cli.mjs scripts/manual/p165-g2-ipc-o0a-controls/gateway-child.mts <socket> <snapshot.json>
 */
import fs from "node:fs";
import http from "node:http";
import { ModelGatewayProxy } from "../../../daemon/worker/cli-host/model-gateway-proxy.ts";

/** mock host-only key — never a real vendor secret; must not appear in container */
const HOST_ONLY_MOCK_KEY = "sk-p165-host-only-mock-not-a-real-vendor-key";

async function main(): Promise<void> {
  const sock = process.argv[2];
  const snapshotPath = process.argv[3];
  if (!sock || !snapshotPath) {
    console.error("usage: gateway-child.mts <socket-path> <snapshot.json>");
    process.exit(2);
  }

  const upstream = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, mock: true, p165: "V2-gateway-child" }));
  });
  await new Promise<void>((r) => upstream.listen(0, "127.0.0.1", () => r()));
  const uaddr = upstream.address();
  if (!uaddr || typeof uaddr === "string")
    throw new Error("upstream bind failed");
  const upstreamPort = uaddr.port;

  const gateway = new ModelGatewayProxy({
    apiKey: HOST_ONLY_MOCK_KEY,
    allowlist: ["api.openai.com", "127.0.0.1"],
    defaultUpstreamHost: "api.openai.com",
    upstreamProtocol: "http",
    listen: { kind: "unix", socketPath: sock },
    forward: async (options, body) =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            host: "127.0.0.1",
            port: upstreamPort,
            path: options.path,
            method: options.method,
            headers: options.headers,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (c) =>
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
      }),
  });
  const addr = await gateway.start();
  process.stdout.write(`READY ${sock} ${addr} upstream_port=${upstreamPort}\n`);

  let stopping = false;
  const stop = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    try {
      fs.writeFileSync(
        snapshotPath,
        `${JSON.stringify(gateway.getWitnessSnapshot(), null, 2)}\n`,
        "utf8",
      );
    } catch {
      // best-effort
    }
    await gateway.stop();
    await new Promise<void>((r) => upstream.close(() => r()));
    process.exit(0);
  };
  process.on("SIGTERM", () => void stop());
  process.on("SIGINT", () => void stop());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
