#!/usr/bin/env python3
"""
TASK-P1.65 · 对照 C1：Python AF_UNIX HTTP 服务（独立进程）。

【未实测】本文件尚未在 Docker 环境运行验证，首次运行可能需修。

- 只听一个 Unix socket（argv[1]），模拟 W1 白名单语义：
  X-Stagent-Upstream-Host 命中 {api.openai.com, 127.0.0.1} → 200 mock 体；
  其它 → 403 E_MODEL_GATEWAY_TARGET_DENIED。
- 不转发、不联网、不读任何环境变量或凭据文件；上游一律 mock。
- 就绪后向 stdout 打印一行 `READY <socket>`（父进程把 stdout/stderr 重定向到日志文件后轮询该行）。

用法：python3 py_unix_server.py /path/to/c1.sock
"""
import json
import os
import signal
import socketserver
import sys
from http.server import BaseHTTPRequestHandler

ALLOWLIST = {"api.openai.com", "127.0.0.1"}
HEADER = "x-stagent-upstream-host"


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def address_string(self):  # AF_UNIX 的 client_address 为空串，避免 IndexError
        return "unix"

    def _reply(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.send_header("connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        host = (self.headers.get(HEADER) or "").strip().lower().rstrip(".")
        if host in ALLOWLIST:
            self._reply(200, {"ok": True, "mock": True, "p165": "C1-python-af-unix"})
        else:
            self._reply(
                403,
                {
                    "error": "E_MODEL_GATEWAY_TARGET_DENIED",
                    "message": "control C1: host not on allowlist",
                    "host": host,
                },
            )


class Server(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True


def main():
    if len(sys.argv) < 2:
        print("usage: py_unix_server.py <socket-path>", file=sys.stderr)
        sys.exit(2)
    sock = sys.argv[1]
    if os.path.exists(sock):
        os.unlink(sock)
    srv = Server(sock, Handler)

    def _stop(*_):
        try:
            os.unlink(sock)
        except OSError:
            pass
        os._exit(0)

    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    print(f"READY {sock}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
