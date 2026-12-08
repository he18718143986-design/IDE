/**
 * TASK-P1.65 · 对照 C2：裸 Node `http.createServer().listen(unix)`（独立进程）。
 *
 * 【未实测】本文件尚未在 Docker 环境运行验证，首次运行可能需修。
 *
 * - 只用 Node 内置 `http` / `fs`；不 import 产品代码、不转发、不联网；
 * - 模拟 W1 白名单语义：X-Stagent-Upstream-Host 命中 {api.openai.com, 127.0.0.1}
 *   → 200 mock 体；其它 → 403 E_MODEL_GATEWAY_TARGET_DENIED；
 * - 不读任何环境变量或凭据文件；上游一律 mock；
 * - 就绪后向 stdout 打印一行 `READY <socket>`。
 *
 * 用法：node bare-node-unix-server.mjs /path/to/c2.sock
 */
import fs from "node:fs";
import http from "node:http";

const ALLOWLIST = new Set(["api.openai.com", "127.0.0.1"]);
const HEADER = "x-stagent-upstream-host";

const sock = process.argv[2];
if (!sock) {
  console.error("usage: node bare-node-unix-server.mjs <socket-path>");
  process.exit(2);
}

const server = http.createServer((req, res) => {
  const raw = req.headers[HEADER];
  const host = (typeof raw === "string" ? raw : "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  const allowed = ALLOWLIST.has(host);
  const body = JSON.stringify(
    allowed
      ? { ok: true, mock: true, p165: "C2-bare-node-own-process" }
      : {
          error: "E_MODEL_GATEWAY_TARGET_DENIED",
          message: "control C2: host not on allowlist",
          host,
        },
  );
  res.writeHead(allowed ? 200 : 403, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
});

try {
  if (fs.existsSync(sock)) fs.unlinkSync(sock);
} catch {
  // listen error 会呈现
}

server.listen(sock, () => {
  process.stdout.write(`READY ${sock}\n`);
});

function stop() {
  server.close(() => {
    try {
      if (fs.existsSync(sock)) fs.unlinkSync(sock);
    } catch {
      // best-effort
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
