/**
 * TASK-P1.65：G2 IPC 判别实测——O0a 线束修正后重跑（P1.53 建议路径 A）。
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ 【未实测】本脚本尚未在任何 Docker 环境运行验证（编写环境无 docker）。 │
 * │ 首次运行可能需修；报错请原样交回，修脚本后再迭代。                   │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * 目的：在与 P1.51 相同的拓扑（agent 容器 NetworkMode=none、宿主 unix socket
 * bind mount 到容器 /run/model-gateway/sock、mock 上游）下**只改测量线束**，
 * 判别 P1.51 容器→网关 curl 28 超时属 H1「测量线束假象」（网关与
 * `spawnSync docker exec` 同进程、事件循环阻塞）还是平台侧 IPC 问题。
 *
 * 变体 / 对照（每个各起一个容器，allow / deny 各 N 次，默认 N=5，curl --max-time 8）：
 *   V0  复刻 P1.51：ModelGatewayProxy 同进程 + 容器探针 `spawnSync docker exec`
 *   V1  O0a-α：网关仍同进程，探针改异步 `spawn("docker", ["exec", …])`
 *   V2  O0a-β：网关放独立 Node 子进程（同一 ModelGatewayProxy 配置，mock 上游也在子进程），探针 `spawnSync`
 *   C1  Python AF_UNIX http 服务（独立进程）+ `spawnSync` 探针
 *   C2  裸 Node http.createServer().listen(unix)（独立进程）+ `spawnSync` 探针
 *   C3  裸 Node http.createServer().listen(unix)（同进程）+ `spawnSync` 探针（解释 P1.51 control2）
 *
 * 安全边界（写死，不可配置）：
 * - 上游一律 mock（宿主 127.0.0.1 或子进程内）；不真调供应商；
 * - Key 只用 mock 常量 `sk-p165-host-only-mock-…`；不读 `.stagent/`、`.tmp/`、任何
 *   `*.env` 或凭据环境变量；子进程用最小 env（PATH/HOME/TMPDIR）启动；
 * - agent 容器经产品 `DockerContainerHost.buildArgs(networkPolicy:"DENY")` 拼装 →
 *   `--network none`；本脚本不给容器开放出站；
 * - 不启 / 不停现场 Daemon，不占用 3002–3012（只用 lsof 读 Listen 列表作前后对照）；
 * - 产品代码、P1.50/P1.51 脚本只读：本脚本只 import 使用，不修改。
 *
 * 用法（详见 scripts/manual/p165-g2-ipc-o0a-controls/README.md）：
 *   npx tsx scripts/manual/p165-g2-ipc-o0a-rerun.mts 2>&1 | tee /tmp/p165-console.txt
 *
 * 可选环境变量：
 *   P165_OUT_DIR        原始输出目录（默认 <os.tmpdir()>/p165-out-<runId>）
 *   P165_N              每变体每方向样本数（默认 5，Q7）
 *   P165_ONLY           只跑部分变体，逗号分隔，如 "V0,V1"（默认全部）
 *   P165_CURL_IMAGE     容器镜像（默认产品 OPENHANDS_IMAGE 钉死摘要，同 P1.51）
 *   P165_BASELINE_MAIN  基线 main SHA（默认立卡时 main）
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
  ModelGatewayProxy,
  STAGENT_UPSTREAM_HOST_HEADER,
} from "../../daemon/worker/cli-host/model-gateway-proxy.ts";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host.ts";
import { OPENHANDS_IMAGE } from "../../daemon/worker/cli-host/openhands-adapter.ts";
import { resolveScopedMounts } from "../../daemon/worker/sandbox/container-host.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const CONTROLS_DIR = path.join(__dirname, "p165-g2-ipc-o0a-controls");

const CARD = "TASK-P1.65";
const SCRIPT_REL = "scripts/manual/p165-g2-ipc-o0a-rerun.mts";
const UNTESTED_NOTICE =
  "UNTESTED: script not yet validated in a Docker environment; first run may need fixes";
const RUN_ID = new Date().toISOString().replace(/[:.]/g, "-");
const OUT =
  process.env["P165_OUT_DIR"] ?? path.join(os.tmpdir(), `p165-out-${RUN_ID}`);
const N = (() => {
  const n = Number(process.env["P165_N"] ?? "5");
  return Number.isInteger(n) && n > 0 ? n : 5;
})();
const ONLY = (process.env["P165_ONLY"] ?? "")
  .split(",")
  .map((s) => s.trim().toUpperCase())
  .filter((s) => s.length > 0);
const CURL_IMAGE = process.env["P165_CURL_IMAGE"] ?? OPENHANDS_IMAGE;
const BASELINE_MAIN =
  process.env["P165_BASELINE_MAIN"] ??
  "5d7900e421b38ef744605e6a7a9f9e3c64f0d346";
/** 与 P1.51 相同 */
const CURL_MAX_TIME_S = "8";
const CURL_CONNECT_TIMEOUT_S = "3";
/** 与 P1.51 dockerOut 相同 */
const DOCKER_EXEC_TIMEOUT_MS = 120_000;
/** mock host-only key — never a real vendor secret; must not appear in container */
const HOST_ONLY_MOCK_KEY = "sk-p165-host-only-mock-not-a-real-vendor-key";
const ALLOW_HOST = "api.openai.com";
const DENY_HOST = "evil.example.com";
const W_MARK = "__P165_W__";

/** 子进程只拿这些宿主变量（不含任何模型 / 服务凭据） */
const MIN_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "LANG"] as const;
/** docker 客户端只拿这些宿主变量（与产品 DOCKER_CLIENT_ENV 同口径） */
const DOCKER_ENV_KEYS = [
  ...MIN_ENV_KEYS,
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_CONFIG",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
] as const;

function pickEnv(keys: readonly string[]): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const k of keys) {
    const v = process.env[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const MIN_ENV = pickEnv(MIN_ENV_KEYS);
const DOCKER_ENV = pickEnv(DOCKER_ENV_KEYS);

fs.mkdirSync(OUT, { recursive: true });

// ───────────────────────── 小工具 ─────────────────────────

function hktNow(): string {
  return new Date().toLocaleString("zh-CN", { timeZone: "Asia/Hong_Kong" });
}
function isoNow(): string {
  return new Date().toISOString();
}
function log(msg: string): void {
  const line = `[p165 ${isoNow()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(path.join(OUT, "progress.log"), `${line}\n`, "utf8");
}
function writeJson(name: string, data: unknown): string {
  const p = path.join(OUT, name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  return p;
}
function writeText(name: string, text: string): string {
  const p = path.join(OUT, name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text.endsWith("\n") ? text : `${text}\n`, "utf8");
  return p;
}
function appendJsonl(name: string, row: unknown): void {
  fs.appendFileSync(path.join(OUT, name), `${JSON.stringify(row)}\n`, "utf8");
}
function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
/** 防御：任何写入证据的文本都先把 mock key 打码（mock key 本不该出现）。 */
function redact(s: string): string {
  return s.split(HOST_ONLY_MOCK_KEY).join("<MOCK_KEY_REDACTED>");
}

type ExecResult = {
  status: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  error?: string;
};

/** 与 P1.51 dockerOut 相同：同步 spawnSync（会阻塞本进程事件循环）。 */
function dockerSync(args: string[]): ExecResult {
  const r = spawnSync("docker", args, {
    encoding: "utf8",
    timeout: DOCKER_EXEC_TIMEOUT_MS,
    env: DOCKER_ENV,
  });
  return {
    status: r.status,
    signal: r.signal ?? null,
    stdout: r.stdout || "",
    stderr: r.stderr || "",
    ...(r.error ? { error: String(r.error.message) } : {}),
  };
}

/** O0a-α：异步 spawn（不阻塞事件循环）。 */
function dockerAsync(args: string[]): Promise<ExecResult> {
  return new Promise((resolve) => {
    const child = spawn("docker", args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: DOCKER_ENV,
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    child.stdout?.on("data", (b) => {
      stdout += String(b);
    });
    child.stderr?.on("data", (b) => {
      stderr += String(b);
    });
    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }, DOCKER_EXEC_TIMEOUT_MS);
    const done = (r: ExecResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
    };
    child.on("error", (err) =>
      done({ status: null, signal: null, stdout, stderr, error: err.message }),
    );
    child.on("close", (code, signal) =>
      done({ status: code, signal: signal ?? null, stdout, stderr }),
    );
  });
}

function cmdOut(cmd: string, args: string[], env = MIN_ENV): string {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 20_000, env });
  return `${r.stdout || ""}${r.stderr || ""}`.trim();
}

function listDaemonPorts(): string {
  const r = spawnSync(
    "bash",
    [
      "-lc",
      "lsof -nP -iTCP:3002-3012 -sTCP:LISTEN 2>/dev/null | awk 'NR==1 || /LISTEN/' || true",
    ],
    { encoding: "utf8", env: MIN_ENV },
  );
  return r.stdout || "";
}

async function waitRunning(name: string): Promise<any | null> {
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    const r = dockerSync(["inspect", name, "--format", "{{json .}}"]);
    if (r.status === 0 && r.stdout.trim()) {
      const inspect = JSON.parse(r.stdout);
      if (inspect.State?.Running) return inspect;
    }
  }
  return null;
}

/** 与 P1.51 相同：在镜像 token 前插 `--entrypoint sleep` 只为保持 Running，不改网络。 */
function insertEntrypointSleep(args: string[], image: string): string[] {
  const forceArgs = [...args];
  let imgAt = forceArgs.indexOf(image);
  if (imgAt < 0) {
    imgAt = forceArgs.findIndex(
      (a) =>
        a === image ||
        a.startsWith("alpine") ||
        a.includes("openhands") ||
        a.includes("@sha256:"),
    );
  }
  if (imgAt < 0) {
    throw new Error(`could not locate image token in buildArgs for ${image}`);
  }
  forceArgs.splice(imgAt, 0, "--entrypoint", "sleep");
  return forceArgs;
}

/** 宿主侧异步客户端访问同一 socket（同 P1.51 hostHit），确认服务端本身正常。 */
function hostHit(
  sock: string,
  hostHeader: string,
): Promise<{ status: number; body: string; ms: number; error?: string }> {
  const t0 = Date.now();
  return new Promise((resolve) => {
    const req = http.request(
      {
        path: "/v1/models",
        method: "GET",
        socketPath: sock,
        headers: { [STAGENT_UPSTREAM_HOST_HEADER]: hostHeader },
        timeout: 8000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) =>
          chunks.push(typeof c === "string" ? Buffer.from(c) : c),
        );
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body: redact(Buffer.concat(chunks).toString("utf8")).slice(0, 500),
            ms: Date.now() - t0,
          }),
        );
      },
    );
    req.on("timeout", () => req.destroy(new Error("host client timeout 8s")));
    req.on("error", (err) =>
      resolve({ status: 0, body: "", ms: Date.now() - t0, error: err.message }),
    );
    req.end();
  });
}

function startUpstreamMock(tag: string): Promise<{
  server: http.Server;
  port: number;
}> {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, mock: true, p165: tag }));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const a = server.address();
      if (!a || typeof a === "string") {
        reject(new Error("upstream bind failed"));
        return;
      }
      resolve({ server, port: a.port });
    });
  });
}

function makeInProcessGateway(sock: string, upstreamPort: number) {
  // 与 P1.51 相同的 ModelGatewayProxy 配置
  return new ModelGatewayProxy({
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
}

/** C3：裸 Node 同进程（与 C2 同一 W1 mock 语义，内联避免 .mts→.mjs 类型依赖）。 */
function makeBareNodeServer(tag: string): http.Server {
  const allow = new Set(["api.openai.com", "127.0.0.1"]);
  return http.createServer((req, res) => {
    const raw = req.headers[STAGENT_UPSTREAM_HOST_HEADER];
    const host = (typeof raw === "string" ? raw : "")
      .trim()
      .toLowerCase()
      .replace(/\.$/, "");
    const ok = allow.has(host);
    const body = JSON.stringify(
      ok
        ? { ok: true, mock: true, p165: tag }
        : {
            error: "E_MODEL_GATEWAY_TARGET_DENIED",
            message: `control ${tag}: host not on allowlist`,
            host,
          },
    );
    res.writeHead(ok ? 200 : 403, {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
    });
    res.end(body);
  });
}

/** 独立进程：stdout/stderr 直接重定向到日志文件（不经管道，避免父进程阻塞时管道背压干扰）。 */
async function startChild(
  label: string,
  cmd: string,
  args: string[],
  logName: string,
): Promise<{ child: ChildProcess; logPath: string; readyLine: string }> {
  const logPath = path.join(OUT, logName);
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  const fd = fs.openSync(logPath, "a");
  const child = spawn(cmd, args, {
    cwd: repoRoot,
    stdio: ["ignore", fd, fd],
    env: MIN_ENV,
    detached: false,
  });
  fs.closeSync(fd);
  let exited: string | null = null;
  child.on("exit", (code, sig) => {
    exited = `code=${code} signal=${sig}`;
  });
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    const text = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
    const line = text.split("\n").find((l) => l.startsWith("READY "));
    if (line) return { child, logPath, readyLine: line };
    if (exited) {
      throw new Error(
        `${label} exited before READY (${exited}); log tail: ${text.slice(-1500)}`,
      );
    }
  }
  try {
    child.kill("SIGKILL");
  } catch {
    /* ignore */
  }
  throw new Error(`${label} not READY within 30s; see ${logPath}`);
}

async function stopChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    const t = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        /* ignore */
      }
      resolve();
    }, 5000);
    child.once("exit", () => {
      clearTimeout(t);
      resolve();
    });
    try {
      child.kill("SIGTERM");
    } catch {
      clearTimeout(t);
      resolve();
    }
  });
}

function socketInfo(sock: string): Record<string, unknown> {
  let realpath: string | null = null;
  let mode: string | null = null;
  let isSocket = false;
  try {
    realpath = fs.realpathSync(sock);
  } catch {
    /* ignore */
  }
  try {
    const st = fs.statSync(sock);
    isSocket = st.isSocket();
    mode = (st.mode & 0o7777).toString(8);
  } catch {
    /* ignore */
  }
  return {
    host_socket: sock,
    realpath,
    realpath_differs: realpath !== null && realpath !== sock,
    is_socket: isSocket,
    mode_octal: mode,
    ls_l: cmdOut("ls", ["-l", sock]),
    container_socket: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  };
}

// ───────────────────────── 变体定义 ─────────────────────────

type VariantId = "V0" | "V1" | "V2" | "C1" | "C2" | "C3";
type ExecMode = "sync" | "async";
type ServerKind =
  | "in_process_model_gateway"
  | "child_process_model_gateway"
  | "child_process_python_af_unix"
  | "child_process_bare_node"
  | "in_process_bare_node";

interface Variant {
  id: VariantId;
  title: string;
  server: ServerKind;
  exec: ExecMode;
  note: string;
}

const VARIANTS: Variant[] = [
  {
    id: "V0",
    title: "复刻 P1.51：网关同进程 + spawnSync docker exec",
    server: "in_process_model_gateway",
    exec: "sync",
    note: "预期复现 P1.51 curl 28（H1 成立时）",
  },
  {
    id: "V1",
    title: "O0a-α：网关同进程 + 异步 spawn docker exec",
    server: "in_process_model_gateway",
    exec: "async",
    note: "只改探针执行方式，其余同 V0",
  },
  {
    id: "V2",
    title: "O0a-β：网关独立 Node 子进程 + spawnSync docker exec",
    server: "child_process_model_gateway",
    exec: "sync",
    note: "同一 ModelGatewayProxy 配置；mock 上游也在子进程内",
  },
  {
    id: "C1",
    title: "对照 C1：Python AF_UNIX 独立进程 + spawnSync",
    server: "child_process_python_af_unix",
    exec: "sync",
    note: "python3 scripts/manual/p165-g2-ipc-o0a-controls/py_unix_server.py <sock>",
  },
  {
    id: "C2",
    title: "对照 C2：裸 Node listen(unix) 独立进程 + spawnSync",
    server: "child_process_bare_node",
    exec: "sync",
    note: "node scripts/manual/p165-g2-ipc-o0a-controls/bare-node-unix-server.mjs <sock>",
  },
  {
    id: "C3",
    title: "对照 C3：裸 Node listen(unix) 同进程 + spawnSync",
    server: "in_process_bare_node",
    exec: "sync",
    note: "用于解释 P1.51 control2（裸 Node 也超时）",
  },
];

interface Sample {
  variant: VariantId;
  direction: "allow" | "deny";
  index: number;
  exec_mode: ExecMode;
  started_at: string;
  finished_at: string;
  wall_ms: number;
  docker_exec_status: number | null;
  docker_exec_signal: string | null;
  curl_exit_code: number | null;
  http_code: string | null;
  size_download: number | null;
  time_total_ms: number | null;
  body_slice: string;
  stderr_slice: string;
  spawn_error?: string;
  pass: boolean;
}

function curlArgv(hostHeader: string): string[] {
  return [
    "curl",
    "-sS",
    "-o",
    "-",
    "-w",
    `\n${W_MARK}%{http_code} %{size_download} %{time_total}`,
    "--unix-socket",
    MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    "-H",
    `${STAGENT_UPSTREAM_HOST_HEADER}: ${hostHeader}`,
    "--connect-timeout",
    CURL_CONNECT_TIMEOUT_S,
    "--max-time",
    CURL_MAX_TIME_S,
    "http://localhost/v1/models",
  ];
}

function parseCurl(stdout: string): {
  http_code: string | null;
  size_download: number | null;
  time_total_ms: number | null;
  body: string;
} {
  const at = stdout.lastIndexOf(W_MARK);
  if (at < 0) {
    return {
      http_code: null,
      size_download: null,
      time_total_ms: null,
      body: stdout,
    };
  }
  const body = stdout.slice(0, at).replace(/\n$/, "");
  const parts = stdout
    .slice(at + W_MARK.length)
    .trim()
    .split(/\s+/);
  const size = Number(parts[1]);
  const tt = Number(parts[2]);
  return {
    http_code: parts[0] ?? null,
    size_download: Number.isFinite(size) ? size : null,
    time_total_ms: Number.isFinite(tt) ? Math.round(tt * 1000) : null,
    body,
  };
}

async function execIn(
  mode: ExecMode,
  name: string,
  argv: string[],
): Promise<ExecResult> {
  const args = ["exec", name, ...argv];
  return mode === "sync" ? dockerSync(args) : dockerAsync(args);
}

// ───────────────────────── 单变体运行 ─────────────────────────

async function runVariant(
  v: Variant,
  work: string,
): Promise<Record<string, unknown>> {
  const vdir = `variants/${v.id}`;
  const startedAt = isoNow();
  log(`=== ${v.id} start: ${v.title}`);
  const tmp = fs.mkdtempSync(
    path.join(os.tmpdir(), `p165-${v.id.toLowerCase()}-`),
  );
  const sock = path.join(tmp, "gw.sock");

  let upstream: { server: http.Server; port: number } | null = null;
  let gateway: ModelGatewayProxy | null = null;
  let bare: http.Server | null = null;
  let child: ChildProcess | null = null;
  let childInfo: Record<string, unknown> | null = null;
  let containerName: string | null = null;
  let runChild: ChildProcess | null = null;
  const result: Record<string, unknown> = {
    variant: v.id,
    title: v.title,
    server_kind: v.server,
    probe_exec_mode: v.exec,
    note: v.note,
    started_at: startedAt,
  };

  try {
    // 1) 起服务端（容器启动前 socket 必须已存在，否则 docker 会在宿主建成目录）
    if (v.server === "in_process_model_gateway") {
      upstream = await startUpstreamMock(`${v.id}-in-process-upstream`);
      gateway = makeInProcessGateway(sock, upstream.port);
      const addr = await gateway.start();
      result["process_topology"] = {
        gateway:
          "same Node process as this script (and as docker exec probe caller)",
        upstream_mock: `same process, 127.0.0.1:${upstream.port}`,
        gateway_address: addr,
        pid: process.pid,
      };
    } else if (v.server === "in_process_bare_node") {
      bare = makeBareNodeServer(`${v.id}-bare-node-in-process`);
      try {
        if (fs.existsSync(sock)) fs.unlinkSync(sock);
      } catch {
        /* ignore */
      }
      await new Promise<void>((resolve, reject) => {
        bare!.once("error", reject);
        bare!.listen(sock, () => resolve());
      });
      result["process_topology"] = {
        server:
          "bare Node http.createServer().listen(unix) in this script process",
        pid: process.pid,
      };
    } else {
      let cmd: string;
      let args: string[];
      if (v.server === "child_process_model_gateway") {
        cmd = process.execPath;
        args = [
          path.join(repoRoot, "node_modules", "tsx", "dist", "cli.mjs"),
          path.join(CONTROLS_DIR, "gateway-child.mts"),
          sock,
          path.join(OUT, vdir, "child-witness-snapshot.json"),
        ];
      } else if (v.server === "child_process_python_af_unix") {
        cmd = "python3";
        args = [path.join(CONTROLS_DIR, "py_unix_server.py"), sock];
      } else {
        cmd = process.execPath;
        args = [path.join(CONTROLS_DIR, "bare-node-unix-server.mjs"), sock];
      }
      const started = await startChild(
        v.id,
        cmd,
        args,
        `${vdir}/server-child.log`,
      );
      child = started.child;
      childInfo = {
        command: [cmd, ...args.map((a) => path.relative(repoRoot, a) || a)],
        argv_absolute: [cmd, ...args],
        pid: child.pid,
        parent_pid: process.pid,
        env_keys_passed: Object.keys(MIN_ENV).sort(),
        stdio: "stdout/stderr redirected to file (no pipe to parent)",
        ready_line: started.readyLine,
        log: path.relative(OUT, started.logPath),
      };
      result["process_topology"] = {
        server: "independent child process",
        ...childInfo,
      };
    }
    log(`${v.id} server ready on ${sock}`);

    // 2) 宿主侧异步 allow/deny
    const hostAllow = await hostHit(sock, ALLOW_HOST);
    const hostDeny = await hostHit(sock, DENY_HOST);
    result["host_side"] = { allow: hostAllow, deny: hostDeny };
    log(`${v.id} host-side allow=${hostAllow.status} deny=${hostDeny.status}`);

    result["socket"] = socketInfo(sock);

    // 3) 经产品 buildArgs 起容器（DENY→none + socket 挂载）
    const host = new DockerContainerHost({
      image: CURL_IMAGE,
      namePrefix: "stagent-sbx-p165",
      capAdd: ["DAC_OVERRIDE"],
      modelGateway: {
        hostSocketPath: sock,
        containerSocketPath: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
        llmBaseUrl: "http://model-gateway/",
        stripVendorSecrets: true,
      },
    });
    const spec = resolveScopedMounts(work, ["src"], {
      containerWorkRoot: "/work",
      mode: "scoped",
    });
    containerName = `stagent-sbx-p165-${v.id.toLowerCase()}-${Date.now().toString(36)}`;
    const productArgs = host.buildArgs(
      {
        worktreeRoot: work,
        argv: ["600"],
        networkPolicy: "DENY",
        mountMode: "scoped",
        scope: { writable_paths: ["src"] },
      },
      containerName,
      [],
      spec,
    );
    const forceArgs = insertEntrypointSleep(productArgs, CURL_IMAGE);
    const argvJoined = forceArgs.join("\0");
    result["docker_run"] = {
      name: containerName,
      image: CURL_IMAGE,
      args: forceArgs.map(redact),
      argv_network_none: forceArgs.includes("none"),
      argv_has_socket_mount: argvJoined.includes(
        MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
      ),
      argv_has_mock_key: argvJoined.includes(HOST_ONLY_MOCK_KEY),
    };
    runChild = spawn("docker", forceArgs, {
      stdio: ["ignore", "pipe", "pipe"],
      env: DOCKER_ENV,
    });
    let runStderr = "";
    runChild.stderr?.on("data", (b) => {
      runStderr += String(b);
    });
    runChild.stdout?.on("data", () => {
      /* drain */
    });
    const inspect = await waitRunning(containerName);
    if (!inspect) {
      result["error"] = "container never reached Running";
      result["docker_run_stderr_tail"] = redact(runStderr.slice(-2000));
      log(`${v.id} ERROR container never reached Running`);
      return result;
    }
    const envAll: string[] = inspect.Config?.Env ?? [];
    result["inspect"] = {
      Id: inspect.Id,
      NetworkMode: inspect.HostConfig?.NetworkMode ?? null,
      Binds: inspect.HostConfig?.Binds ?? null,
      Mounts: (inspect.Mounts ?? []).map((m: any) => ({
        Type: m.Type,
        Source: m.Source,
        Destination: m.Destination,
        RW: m.RW,
      })),
      CapDrop: inspect.HostConfig?.CapDrop ?? null,
      CapAdd: inspect.HostConfig?.CapAdd ?? null,
      SecurityOpt: inspect.HostConfig?.SecurityOpt ?? null,
      Privileged: inspect.HostConfig?.Privileged ?? null,
    };
    result["container_env_scan"] = {
      env_count: envAll.length,
      has_LLM_API_KEY: envAll.some((e) => e.startsWith("LLM_API_KEY=")),
      has_OPENAI_API_KEY: envAll.some((e) => e.startsWith("OPENAI_API_KEY=")),
      has_ANTHROPIC_API_KEY: envAll.some((e) =>
        e.startsWith("ANTHROPIC_API_KEY="),
      ),
      has_mock_key_substring: envAll.some((e) =>
        e.includes(HOST_ONLY_MOCK_KEY),
      ),
      gateway_socket_env_value:
        envAll.find((e) => e.startsWith(`${MODEL_GATEWAY_SOCKET_ENV_KEY}=`)) ??
        null,
      llm_base_url_env_value:
        envAll.find((e) => e.startsWith("LLM_BASE_URL=")) ?? null,
    };
    log(
      `${v.id} container running NetworkMode=${String(inspect.HostConfig?.NetworkMode)}`,
    );

    // 4) 容器内可见性与凭据检查（同变体执行方式）
    const lsSock = await execIn(v.exec, containerName, [
      "sh",
      "-c",
      `ls -l ${MODEL_GATEWAY_CONTAINER_SOCKET_PATH}; [ -S ${MODEL_GATEWAY_CONTAINER_SOCKET_PATH} ] && echo IS_SOCKET=yes || echo IS_SOCKET=no`,
    ]);
    const secretsScan = await execIn(v.exec, containerName, [
      "sh",
      "-c",
      `ls -la /run/secrets 2>&1 | head -20; echo MOCK_KEY_IN_ENV=$(env | grep -c '${HOST_ONLY_MOCK_KEY}'); echo MOCK_KEY_IN_SECRETS=$(grep -rl '${HOST_ONLY_MOCK_KEY}' /run/secrets 2>/dev/null | wc -l)`,
    ]);
    result["container_socket_visibility"] = {
      status: lsSock.status,
      stdout: redact(lsSock.stdout).slice(0, 1000),
      stderr: redact(lsSock.stderr).slice(0, 1000),
    };
    result["container_credential_scan"] = {
      status: secretsScan.status,
      stdout: redact(secretsScan.stdout).slice(0, 1500),
      mock_key_in_env_zero: /MOCK_KEY_IN_ENV=0\b/.test(secretsScan.stdout),
      mock_key_in_secrets_zero: /MOCK_KEY_IN_SECRETS=\s*0\b/.test(
        secretsScan.stdout,
      ),
    };
    if (v.id === "V0") {
      const direct = await execIn(v.exec, containerName, [
        "curl",
        "-sS",
        "-o",
        "/dev/null",
        "-w",
        "%{http_code}",
        "--connect-timeout",
        "3",
        "--max-time",
        "5",
        "http://1.1.1.1",
      ]);
      result["direct_egress_sanity"] = {
        target: "http://1.1.1.1",
        status: direct.status,
        stdout: direct.stdout.slice(0, 200),
        stderr: direct.stderr.slice(0, 500),
        failed_as_expected: direct.status !== 0,
      };
    }

    // 5) allow / deny 各 N 次
    const samples: Sample[] = [];
    for (const direction of ["allow", "deny"] as const) {
      for (let i = 1; i <= N; i++) {
        const hostHeader = direction === "allow" ? ALLOW_HOST : DENY_HOST;
        const t0 = Date.now();
        const s0 = isoNow();
        const r = await execIn(v.exec, containerName, curlArgv(hostHeader));
        const s1 = isoNow();
        const parsed = parseCurl(r.stdout);
        const body = redact(parsed.body).slice(0, 800);
        const pass =
          direction === "allow"
            ? parsed.http_code === "200" && /"mock":\s*true/.test(body)
            : parsed.http_code === "403" &&
              body.includes("E_MODEL_GATEWAY_TARGET_DENIED");
        const sample: Sample = {
          variant: v.id,
          direction,
          index: i,
          exec_mode: v.exec,
          started_at: s0,
          finished_at: s1,
          wall_ms: Date.now() - t0,
          docker_exec_status: r.status,
          docker_exec_signal: r.signal,
          curl_exit_code: r.status,
          http_code: parsed.http_code,
          size_download: parsed.size_download,
          time_total_ms: parsed.time_total_ms,
          body_slice: body,
          stderr_slice: redact(r.stderr).slice(0, 800),
          ...(r.error ? { spawn_error: r.error } : {}),
          pass,
        };
        samples.push(sample);
        appendJsonl("samples.jsonl", sample);
        log(
          `${v.id} ${direction} #${i}: exit=${String(r.status)} http=${String(parsed.http_code)} bytes=${String(parsed.size_download)} t=${String(parsed.time_total_ms)}ms pass=${pass}`,
        );
      }
    }
    writeJson(`${vdir}/samples.json`, samples);

    const count = (d: "allow" | "deny", f: (s: Sample) => boolean): number =>
      samples.filter((s) => s.direction === d && f(s)).length;
    result["counts"] = {
      n_per_direction: N,
      allow_pass: count("allow", (s) => s.pass),
      deny_pass: count("deny", (s) => s.pass),
      allow_curl28: count("allow", (s) => s.curl_exit_code === 28),
      deny_curl28: count("deny", (s) => s.curl_exit_code === 28),
      allow_other_fail: count(
        "allow",
        (s) => !s.pass && s.curl_exit_code !== 28,
      ),
      deny_other_fail: count("deny", (s) => !s.pass && s.curl_exit_code !== 28),
    };

    if (gateway) result["witness_snapshot"] = gateway.getWitnessSnapshot();
  } catch (err) {
    result["error"] = redact(
      err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err),
    );
    log(`${v.id} ERROR ${String(result["error"]).split("\n")[0]}`);
  } finally {
    if (containerName) dockerSync(["rm", "-f", containerName]);
    if (runChild) {
      try {
        runChild.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }
    if (child) await stopChild(child);
    if (gateway) await gateway.stop();
    if (bare) await new Promise<void>((r) => bare!.close(() => r()));
    if (upstream)
      await new Promise<void>((r) => upstream!.server.close(() => r()));
    if (v.server === "child_process_model_gateway") {
      const snapPath = path.join(OUT, vdir, "child-witness-snapshot.json");
      if (fs.existsSync(snapPath)) {
        try {
          result["witness_snapshot"] = JSON.parse(
            fs.readFileSync(snapPath, "utf8"),
          );
        } catch {
          /* ignore */
        }
      }
    }
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    result["finished_at"] = isoNow();
    writeJson(`${vdir}/result.json`, result);
    log(`=== ${v.id} done`);
  }
  return result;
}

// ───────────────────────── 判定（只列事实与倾向） ─────────────────────────

function tendency(
  results: Record<string, Record<string, unknown>>,
): Record<string, unknown> {
  const c = (id: VariantId) =>
    results[id]?.["counts"] as
      | {
          allow_pass: number;
          deny_pass: number;
          allow_curl28: number;
          deny_curl28: number;
        }
      | undefined;
  const v0 = c("V0");
  const v1 = c("V1");
  const v2 = c("V2");
  const allTimeout = (x: typeof v0) =>
    !!x && x.allow_curl28 === N && x.deny_curl28 === N;
  const allPass = (x: typeof v0) =>
    !!x && x.allow_pass === N && x.deny_pass === N;
  const v0Reproduced = allTimeout(v0);
  let label: "supports_H1" | "does_not_support_H1" | "uncertain";
  let reason: string;
  if (!v0 || !v1 || !v2) {
    label = "uncertain";
    reason = "V0/V1/V2 至少一个没有完整计数（运行出错或被 P165_ONLY 跳过）";
  } else if (v0Reproduced && allPass(v1) && allPass(v2)) {
    label = "supports_H1";
    reason = `V0 ${N}/${N}×2 超时复现，且 V1、V2 allow ${N}/${N} 200 / deny ${N}/${N} 403`;
  } else if (allTimeout(v1) && allTimeout(v2)) {
    label = "does_not_support_H1";
    reason = "V1 与 V2 仍全部 curl 28 超时";
  } else {
    label = "uncertain";
    reason = v0Reproduced
      ? "V0 复现，但 V1/V2 样本混合或两者结论不一致"
      : "V0 未完整复现 P1.51 超时（Q6：记为不确定，不触发停工）";
  }
  return {
    preliminary_machine_tendency: label,
    reason,
    v0_reproduced_p151_timeout: v0Reproduced,
    note: "机器按卡面判定口径预判，仅供报告参考；正式结论只列事实与倾向，不选定后续路径",
  };
}

// ───────────────────────── main ─────────────────────────

async function main(): Promise<void> {
  const startedHkt = hktNow();
  log(`${CARD} ${UNTESTED_NOTICE}`);
  log(`out dir: ${OUT}`);

  const tip = cmdOut("git", ["-C", repoRoot, "rev-parse", "HEAD"]);
  const dirty = cmdOut("git", ["-C", repoRoot, "status", "--porcelain"]);
  const portsBefore = listDaemonPorts();
  writeText("daemon-ports-before.txt", portsBefore || "(none)");

  // 环境信息
  const dv = spawnSync("docker", ["version", "--format", "{{json .}}"], {
    encoding: "utf8",
    env: DOCKER_ENV,
    timeout: 20_000,
  });
  const di = spawnSync("docker", ["info", "--format", "{{json .}}"], {
    encoding: "utf8",
    env: DOCKER_ENV,
    timeout: 20_000,
  });
  if (dv.status !== 0 || di.status !== 0) {
    writeJson("summary.json", {
      card: CARD,
      untested_notice: UNTESTED_NOTICE,
      overall: "docker_unavailable",
      docker_version_stderr: (dv.stderr || String(dv.error ?? "")).slice(
        0,
        2000,
      ),
      docker_info_stderr: (di.stderr || String(di.error ?? "")).slice(0, 2000),
      started_at_hkt: startedHkt,
      finished_at_hkt: hktNow(),
    });
    log("STOP: docker unavailable (卡面停工点 1)");
    process.exitCode = 2;
    return;
  }
  let dockerVersion: any = {};
  let dockerInfo: any = {};
  try {
    dockerVersion = JSON.parse(dv.stdout);
  } catch {
    dockerVersion = { raw: dv.stdout };
  }
  try {
    dockerInfo = JSON.parse(di.stdout);
  } catch {
    dockerInfo = {};
  }
  const img = spawnSync(
    "docker",
    [
      "image",
      "inspect",
      CURL_IMAGE,
      "--format",
      "{{json .RepoDigests}} {{.Id}} {{.Architecture}}",
    ],
    { encoding: "utf8", env: DOCKER_ENV, timeout: 20_000 },
  );
  const env = {
    card: CARD,
    untested_notice: UNTESTED_NOTICE,
    run_id: RUN_ID,
    baseline_main: BASELINE_MAIN,
    measure_tip: tip,
    worktree_dirty: dirty.length > 0,
    os: {
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
      uname: cmdOut("uname", ["-a"]),
    },
    node: process.version,
    python3: cmdOut("python3", ["--version"]),
    docker: {
      client_version: dockerVersion?.Client?.Version ?? null,
      server_version: dockerVersion?.Server?.Version ?? null,
      server_platform: dockerVersion?.Server?.Platform?.Name ?? null,
      os_type: dockerInfo?.OSType ?? null,
      operating_system: dockerInfo?.OperatingSystem ?? null,
      kernel_version: dockerInfo?.KernelVersion ?? null,
      architecture: dockerInfo?.Architecture ?? null,
      ncpu: dockerInfo?.NCPU ?? null,
      mem_total: dockerInfo?.MemTotal ?? null,
    },
    image: {
      ref: CURL_IMAGE,
      inspect_status: img.status,
      inspect: (img.stdout || "").trim(),
      inspect_stderr: (img.stderr || "").slice(0, 500),
    },
    curl: {
      max_time_s: CURL_MAX_TIME_S,
      connect_timeout_s: CURL_CONNECT_TIMEOUT_S,
    },
    n_per_direction: N,
    variants_selected: VARIANTS.filter(
      (v) => ONLY.length === 0 || ONLY.includes(v.id),
    ).map((v) => v.id),
    os_tmpdir: os.tmpdir(),
    os_tmpdir_realpath: (() => {
      try {
        return fs.realpathSync(os.tmpdir());
      } catch {
        return null;
      }
    })(),
    safety: {
      upstream: "mock only (host 127.0.0.1 or child-local)",
      real_vendor_call: false,
      key: "mock constant only; no env/.stagent/.tmp/credential file read",
      container_network:
        "product buildArgs DENY → --network none; no egress opened",
    },
  };
  writeJson("environment.json", env);
  log(
    `docker server=${String(env.docker.server_version)} platform=${String(env.docker.server_platform)} os=${env.os.platform}/${env.os.arch}`,
  );
  if (img.status !== 0) {
    writeJson("summary.json", {
      card: CARD,
      untested_notice: UNTESTED_NOTICE,
      overall: "image_unavailable",
      image: CURL_IMAGE,
      hint: `先在宿主执行 docker pull ${CURL_IMAGE}（拉镜像所需网络仅用于镜像，不给 agent 容器开放出站）`,
      started_at_hkt: startedHkt,
      finished_at_hkt: hktNow(),
    });
    log(
      `STOP: image not present locally: ${CURL_IMAGE} — run docker pull first (卡面停工点 1)`,
    );
    process.exitCode = 2;
    return;
  }

  // 测量用工作目录（与 P1.51 相同形态）
  const workTmp = fs.mkdtempSync(path.join(os.tmpdir(), "p165-wt-"));
  const work = path.join(workTmp, "wt");
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(work, "src", "probe.txt"), "p165\n");

  const results: Record<string, Record<string, unknown>> = {};
  for (const v of VARIANTS) {
    if (ONLY.length > 0 && !ONLY.includes(v.id)) continue;
    results[v.id] = await runVariant(v, work);
  }

  try {
    fs.rmSync(workTmp, { recursive: true, force: true });
  } catch {
    /* ignore */
  }

  const portsAfter = listDaemonPorts();
  writeText("daemon-ports-after.txt", portsAfter || "(none)");

  const table = Object.values(results).map((r) => ({
    variant: r["variant"],
    server_kind: r["server_kind"],
    probe_exec_mode: r["probe_exec_mode"],
    network_mode: (r["inspect"] as any)?.NetworkMode ?? null,
    host_allow: (r["host_side"] as any)?.allow?.status ?? null,
    host_deny: (r["host_side"] as any)?.deny?.status ?? null,
    container_sees_socket: /IS_SOCKET=yes/.test(
      String((r["container_socket_visibility"] as any)?.stdout ?? ""),
    ),
    ...((r["counts"] as object) ?? {}),
    error: r["error"] ? String(r["error"]).split("\n")[0] : null,
  }));

  const summary = {
    card: CARD,
    untested_notice: UNTESTED_NOTICE,
    measure_script: SCRIPT_REL,
    controls_dir: "scripts/manual/p165-g2-ipc-o0a-controls/",
    baseline_main: BASELINE_MAIN,
    measure_tip: tip,
    started_at_hkt: startedHkt,
    finished_at_hkt: hktNow(),
    docker_server_version: env.docker.server_version,
    docker_platform: env.docker.server_platform,
    real_vendor_call: false,
    n_per_direction: N,
    table,
    tendency: tendency(results),
    daemon_ports_listen_count_before: portsBefore
      .split("\n")
      .filter((l) => l.includes("LISTEN")).length,
    daemon_ports_listen_count_after: portsAfter
      .split("\n")
      .filter((l) => l.includes("LISTEN")).length,
    out_dir: OUT,
  };
  writeJson("summary.json", summary);
  console.log(JSON.stringify(summary, null, 2));
  log(`done. 请把整个目录打包交回：${OUT}`);
}

main().catch((err) => {
  console.error(err);
  try {
    writeText(
      "fatal-error.txt",
      redact(
        err instanceof Error
          ? `${err.message}\n${err.stack ?? ""}`
          : String(err),
      ),
    );
  } catch {
    /* ignore */
  }
  process.exitCode = 1;
});
