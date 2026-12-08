/**
 * TASK-P1.67 · 本机 Docker 复测（接线后 O0a）——核销前置验证。
 *
 * 复用 P1.65 测量拓扑（容器 --network none + unix socket 挂载 + spawnSync docker exec），
 * 但网关由 **Daemon `modelGatewayChild` opt-in 接线** 拉起（非 p165 V2 手搓子进程）。
 *
 * - 不修改仓库任何文件（本脚本在 worktree 外）
 * - 上游一律 inline-mock；密钥仅 mock 常量；不读 .stagent/ / 真实凭据
 * - 不启停现场 Daemon 3002–3012；只用 lsof 读 Listen 作前后对照
 *
 * 用法：
 *   REPO_ROOT=/private/tmp/p167-g2-wiring-retest-20261208 \
 *   npx --prefix "$REPO_ROOT" tsx /private/tmp/p167-g2-wiring-retest-runner/p167-wiring-docker-retest.mts
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const REPO_ROOT =
  process.env["REPO_ROOT"] ??
  "/private/tmp/p167-g2-wiring-retest-20261208";

// Dynamic import from isolated worktree
const serverMod = await import(
  pathToFileURL(path.join(REPO_ROOT, "daemon/server.ts")).href
);
const proxyMod = await import(
  pathToFileURL(
    path.join(REPO_ROOT, "daemon/worker/cli-host/model-gateway-proxy.ts"),
  ).href
);
const dockerMod = await import(
  pathToFileURL(
    path.join(REPO_ROOT, "daemon/worker/cli-host/docker-container-host.ts"),
  ).href
);
const openhandsMod = await import(
  pathToFileURL(
    path.join(REPO_ROOT, "daemon/worker/cli-host/openhands-adapter.ts"),
  ).href
);
const containerHostMod = await import(
  pathToFileURL(
    path.join(REPO_ROOT, "daemon/worker/sandbox/container-host.ts"),
  ).href
);

const { createDaemon, E_MODEL_GATEWAY_CHILD_UNAVAILABLE } = serverMod as any;
const {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
  STAGENT_UPSTREAM_HOST_HEADER,
} = proxyMod as any;
const { DockerContainerHost } = dockerMod as any;
const { OPENHANDS_IMAGE } = openhandsMod as any;
const { resolveScopedMounts } = containerHostMod as any;

const CARD = "TASK-P1.67";
const RUN_ID = new Date().toISOString().replace(/[:.]/g, "-");
const OUT =
  process.env["P167_OUT_DIR"] ??
  path.join(os.tmpdir(), `p167-wiring-retest-out-${RUN_ID}`);
const N = (() => {
  const n = Number(process.env["P167_N"] ?? "5");
  return Number.isInteger(n) && n > 0 ? n : 5;
})();
const CURL_IMAGE = process.env["P167_CURL_IMAGE"] ?? OPENHANDS_IMAGE;
const CURL_MAX_TIME_S = "8";
const CURL_CONNECT_TIMEOUT_S = "3";
const DOCKER_EXEC_TIMEOUT_MS = 120_000;
/** 显式 mock——不是任何真实供应商密钥 */
const MOCK_KEY = "sk-p167-wiring-retest-mock-not-a-real-vendor-key";
const ALLOW_HOST = "api.openai.com";
const DENY_HOST = "evil.example.com";
const W_MARK = "__P167_W__";

const MIN_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "LANG"] as const;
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

function isoNow(): string {
  return new Date().toISOString();
}
function log(msg: string): void {
  const line = `[p167 ${isoNow()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(path.join(OUT, "progress.log"), `${line}\n`, "utf8");
}
function writeJson(name: string, data: unknown): string {
  const p = path.join(OUT, name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  return p;
}
function appendJsonl(name: string, row: unknown): void {
  fs.appendFileSync(path.join(OUT, name), `${JSON.stringify(row)}\n`, "utf8");
}
function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
function redact(s: string): string {
  return s.split(MOCK_KEY).join("<MOCK_KEY_REDACTED>");
}

type ExecResult = {
  status: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  error?: string;
};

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

function listGatewayChildren(): string {
  const r = spawnSync(
    "bash",
    [
      "-lc",
      "ps -axo pid,ppid,command 2>/dev/null | grep -E 'model-gateway-child-entry|p167-wiring' | grep -v grep || true",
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

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(
  pred: () => boolean,
  timeoutMs = 10_000,
  stepMs = 50,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (pred()) return true;
    await sleep(stepMs);
  }
  return pred();
}

// ───────────────────────── main ─────────────────────────

async function main(): Promise<void> {
  log(`${CARD} wiring Docker retest start`);
  log(`REPO_ROOT=${REPO_ROOT}`);
  log(`OUT=${OUT}`);
  log(`N=${N} CURL_IMAGE=${CURL_IMAGE}`);

  const dockerVersion = cmdOut("docker", ["version"]);
  writeJson("docker-version.txt.json", { text: dockerVersion });
  writeJson("env.json", {
    card: CARD,
    repo_root: REPO_ROOT,
    baseline_hint: "b93d650e (P-515 tip, includes #689 wiring)",
    script: "/private/tmp/p167-g2-wiring-retest-runner/p167-wiring-docker-retest.mts",
    reused_from:
      "P1.65 topology (container DENY/none + unix socket mount + spawnSync docker exec); gateway via Daemon modelGatewayChild opt-in instead of p165 V2 hand-spawned child",
    p165_script_unmodified: true,
    mock_key_constant: "sk-p167-wiring-retest-mock-not-a-real-vendor-key",
    n: N,
    curl_max_time_s: CURL_MAX_TIME_S,
  });

  const portsBefore = listDaemonPorts();
  const childrenBefore = listGatewayChildren();
  writeJson("residue-before.json", {
    ports_3002_3012: portsBefore,
    gateway_children: childrenBefore,
  });
  log(`ports before:\n${portsBefore || "(none)"}`);

  // 与 P1.65 相同：worktree 需含 .git 目录，否则 scoped + /work/.git tmpfs 会在 RO 根上 mkdir 失败（exit 125）
  const workTmp = fs.mkdtempSync(path.join(os.tmpdir(), "p167-wt-"));
  const work = path.join(workTmp, "wt");
  const daemonRepo = fs.mkdtempSync(path.join(os.tmpdir(), "p167-daemon-repo-"));
  const sockDir = fs.mkdtempSync(path.join(os.tmpdir(), "p167-gw-"));
  const sock = path.join(sockDir, "gw.sock");
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(work, "src", "placeholder.txt"), "p167\n");

  // init a minimal git repo for daemon (pid lock / status may touch git)
  spawnSync("git", ["init"], { cwd: daemonRepo, encoding: "utf8" });
  spawnSync("git", ["config", "user.email", "p167@example.invalid"], {
    cwd: daemonRepo,
    encoding: "utf8",
  });
  spawnSync("git", ["config", "user.name", "p167"], {
    cwd: daemonRepo,
    encoding: "utf8",
  });

  const daemon = createDaemon({
    repoRoot: daemonRepo,
    startPort: 5411,
    endPort: 5420,
    enableCrashRecovery: false,
    consolePublicDir: null,
    intentCompilerModelClient: null,
    modelGatewayChild: {
      socketPath: sock,
      apiKey: MOCK_KEY,
      allowlist: [ALLOW_HOST],
      defaultUpstreamHost: ALLOW_HOST,
      upstream: { kind: "inline-mock", marker: "p167-wiring-retest" },
      startTimeoutMs: 20_000,
    },
  });

  let containerName: string | null = null;
  let runChild: ReturnType<typeof spawn> | null = null;
  const summary: Record<string, unknown> = {
    card: CARD,
    started_at: isoNow(),
  };

  try {
    log("starting Daemon with modelGatewayChild opt-in…");
    const info = await daemon.start();
    summary["daemon_start"] = {
      port: info.port,
      pid: info.pid,
      gateway_state: daemon.getModelGatewayChildState(),
      gateway_pid: daemon.getModelGatewayChildPid(),
      gateway_socket: daemon.getModelGatewayChildSocketPath(),
      fault: daemon.getModelGatewayChildFault(),
      spawn_desc: daemon.describeModelGatewayChildSpawn(),
    };
    log(
      `Daemon up port=${info.port} gwState=${daemon.getModelGatewayChildState()} gwPid=${daemon.getModelGatewayChildPid()}`,
    );
    if (daemon.getModelGatewayChildState() !== "ready") {
      throw new Error("gateway child not ready after daemon.start()");
    }
    const gwPid = daemon.getModelGatewayChildPid();
    if (gwPid === undefined || !isAlive(gwPid)) {
      throw new Error("gateway child pid missing/dead after start");
    }

    // host-side sanity
    const hostAllow = await hostHit(sock, ALLOW_HOST);
    const hostDeny = await hostHit(sock, DENY_HOST);
    summary["host_side"] = { allow: hostAllow, deny: hostDeny };
    log(`host-side allow=${hostAllow.status} deny=${hostDeny.status}`);

    // container via product DockerContainerHost
    const host = new DockerContainerHost({
      image: CURL_IMAGE,
      namePrefix: "stagent-sbx-p167",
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
    containerName = `stagent-sbx-p167-${Date.now().toString(36)}`;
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
    summary["docker_run"] = {
      name: containerName,
      image: CURL_IMAGE,
      args: forceArgs.map((a: string) => redact(a)),
      argv_network_none: forceArgs.includes("none"),
      argv_has_socket_mount: argvJoined.includes(
        MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
      ),
      argv_has_mock_key: argvJoined.includes(MOCK_KEY),
    };

    writeJson("docker-run-args.json", {
      forceArgs: forceArgs.map((a: string) => redact(a)),
      containerName,
      sock,
      sock_exists_before_run: fs.existsSync(sock),
      sock_is_socket: (() => {
        try {
          return fs.statSync(sock).isSocket();
        } catch {
          return false;
        }
      })(),
    });
    log(`docker run argv written; sock_exists=${fs.existsSync(sock)}`);

    runChild = spawn("docker", forceArgs, {
      stdio: ["ignore", "pipe", "pipe"],
      env: DOCKER_ENV,
    });
    let runStderr = "";
    let runStdout = "";
    let runClosed: { code: number | null; signal: string | null } | null =
      null;
    runChild.stderr?.on("data", (b) => {
      runStderr += String(b);
    });
    runChild.stdout?.on("data", (b) => {
      runStdout += String(b);
    });
    runChild.on("close", (code, signal) => {
      runClosed = { code, signal: signal ?? null };
      log(
        `docker run closed code=${code} signal=${signal} stderr_tail=${redact(runStderr).slice(-500)}`,
      );
    });
    runChild.on("error", (err) => {
      log(`docker run spawn error: ${err.message}`);
    });

    const inspect = await waitRunning(containerName);
    if (!inspect) {
      // sync repro for stderr
      const repro = dockerSync(forceArgs);
      summary["error"] = "container never reached Running";
      summary["docker_run_stderr_tail"] = redact(runStderr.slice(-4000));
      summary["docker_run_stdout_tail"] = redact(runStdout.slice(-1000));
      summary["docker_run_closed"] = runClosed;
      summary["docker_run_sync_repro"] = {
        status: repro.status,
        signal: repro.signal,
        stdout: redact(repro.stdout).slice(0, 2000),
        stderr: redact(repro.stderr).slice(0, 4000),
        error: repro.error ?? null,
      };
      writeJson("summary-partial.json", summary);
      writeJson("docker-run-failure.json", summary["docker_run_sync_repro"]);
      throw new Error(
        `container never reached Running; sync_status=${repro.status} stderr=${redact(repro.stderr).slice(0, 500)}`,
      );
    }
    summary["inspect"] = {
      Id: inspect.Id,
      NetworkMode: inspect.HostConfig?.NetworkMode ?? null,
      Binds: inspect.HostConfig?.Binds ?? null,
      Mounts: (inspect.Mounts ?? []).map((m: any) => ({
        Type: m.Type,
        Source: m.Source,
        Destination: m.Destination,
        RW: m.RW,
      })),
    };
    const envAll: string[] = inspect.Config?.Env ?? [];
    summary["container_env_scan"] = {
      env_count: envAll.length,
      has_mock_key_substring: envAll.some((e) => e.includes(MOCK_KEY)),
      gateway_socket_env_value:
        envAll.find((e) => e.startsWith(`${MODEL_GATEWAY_SOCKET_ENV_KEY}=`)) ??
        null,
    };
    log(
      `container running NetworkMode=${String(inspect.HostConfig?.NetworkMode)}`,
    );

    const lsSock = dockerSync([
      "exec",
      containerName,
      "sh",
      "-c",
      `ls -l ${MODEL_GATEWAY_CONTAINER_SOCKET_PATH}; [ -S ${MODEL_GATEWAY_CONTAINER_SOCKET_PATH} ] && echo IS_SOCKET=yes || echo IS_SOCKET=no`,
    ]);
    summary["container_socket_visibility"] = {
      status: lsSock.status,
      stdout: redact(lsSock.stdout).slice(0, 1000),
      stderr: redact(lsSock.stderr).slice(0, 1000),
    };

    const direct = dockerSync([
      "exec",
      containerName,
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
    summary["direct_egress_sanity"] = {
      target: "http://1.1.1.1",
      status: direct.status,
      stdout: direct.stdout.slice(0, 200),
      stderr: direct.stderr.slice(0, 500),
      failed_as_expected: direct.status !== 0,
    };

    // allow / deny × N via spawnSync (same as P1.65 V0/V2 probe)
    const samples: Array<Record<string, unknown>> = [];
    for (const direction of ["allow", "deny"] as const) {
      for (let i = 1; i <= N; i++) {
        const hostHeader = direction === "allow" ? ALLOW_HOST : DENY_HOST;
        const t0 = Date.now();
        const s0 = isoNow();
        const r = dockerSync(["exec", containerName, ...curlArgv(hostHeader)]);
        const s1 = isoNow();
        const parsed = parseCurl(r.stdout);
        const body = redact(parsed.body).slice(0, 800);
        const pass =
          direction === "allow"
            ? parsed.http_code === "200" && /"mock":\s*true/.test(body)
            : parsed.http_code === "403" &&
              body.includes("E_MODEL_GATEWAY_TARGET_DENIED");
        const sample = {
          direction,
          index: i,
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
          `${direction} #${i}: exit=${String(r.status)} http=${String(parsed.http_code)} bytes=${String(parsed.size_download)} t=${String(parsed.time_total_ms)}ms pass=${pass}`,
        );
      }
    }
    writeJson("samples.json", samples);

    const count = (d: "allow" | "deny", f: (s: any) => boolean): number =>
      samples.filter((s) => s.direction === d && f(s)).length;
    const counts = {
      allow_total: N,
      deny_total: N,
      allow_pass: count("allow", (s) => s.pass === true),
      deny_pass: count("deny", (s) => s.pass === true),
      allow_http_200: count("allow", (s) => s.http_code === "200"),
      deny_http_403: count("deny", (s) => s.http_code === "403"),
      allow_curl28: count(
        "allow",
        (s) => s.curl_exit_code === 28 || s.docker_exec_status === 28,
      ),
      deny_curl28: count(
        "deny",
        (s) => s.curl_exit_code === 28 || s.docker_exec_status === 28,
      ),
    };
    summary["counts"] = counts;
    summary["o0a_pass"] =
      counts.allow_pass === N &&
      counts.deny_pass === N &&
      counts.allow_curl28 === 0 &&
      counts.deny_curl28 === 0;
    log(
      `counts allow_pass=${counts.allow_pass}/${N} deny_pass=${counts.deny_pass}/${N} curl28 allow=${counts.allow_curl28} deny=${counts.deny_curl28} o0a_pass=${summary["o0a_pass"]}`,
    );

    // stop container first
    if (containerName) {
      dockerSync(["rm", "-f", containerName]);
      containerName = null;
    }
    if (runChild && runChild.exitCode === null) {
      try {
        runChild.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }

    // stop daemon → expect child recycled
    const gwPidBeforeStop = daemon.getModelGatewayChildPid();
    log(`stopping Daemon (expect gateway child ${gwPidBeforeStop} recycled)…`);
    await daemon.stop();
    const childDead =
      gwPidBeforeStop === undefined
        ? true
        : await waitFor(() => !isAlive(gwPidBeforeStop));
    const sockExists = fs.existsSync(sock);
    summary["daemon_stop"] = {
      gateway_pid_before: gwPidBeforeStop,
      gateway_pid_alive_after: gwPidBeforeStop
        ? isAlive(gwPidBeforeStop)
        : null,
      child_dead: childDead,
      socket_exists_after: sockExists,
      gateway_state_after: daemon.getModelGatewayChildState(),
    };
    log(
      `after stop: child_dead=${childDead} sock_exists=${sockExists} state=${daemon.getModelGatewayChildState()}`,
    );

    // fail-closed check: restart, SIGKILL child, assert unavailable
    log("fail-closed check: restart daemon, SIGKILL gateway child…");
    // recreate sock path dir (stop may have unlinked)
    try {
      if (fs.existsSync(sock)) fs.unlinkSync(sock);
    } catch {
      /* ignore */
    }
    const daemon2 = createDaemon({
      repoRoot: daemonRepo,
      startPort: 5421,
      endPort: 5430,
      enableCrashRecovery: false,
      consolePublicDir: null,
      intentCompilerModelClient: null,
      modelGatewayChild: {
        socketPath: sock,
        apiKey: MOCK_KEY,
        allowlist: [ALLOW_HOST],
        defaultUpstreamHost: ALLOW_HOST,
        upstream: { kind: "inline-mock", marker: "p167-wiring-retest" },
        startTimeoutMs: 20_000,
      },
    });
    await daemon2.start();
    const killPid = daemon2.getModelGatewayChildPid();
    if (killPid === undefined) throw new Error("no gateway pid for fail-closed");
    process.kill(killPid, "SIGKILL");
    const faultSeen = await waitFor(
      () => daemon2.getModelGatewayChildFault()?.unexpected === true,
    );
    let assertThrew = false;
    let assertCode: string | null = null;
    try {
      daemon2.assertModelGatewayChildReady();
    } catch (err: any) {
      assertThrew = true;
      assertCode = err?.code ?? null;
    }
    let sockPathThrew = false;
    try {
      daemon2.getModelGatewayChildSocketPath();
    } catch {
      sockPathThrew = true;
    }
    summary["fail_closed"] = {
      kill_pid: killPid,
      fault_seen: faultSeen,
      fault: daemon2.getModelGatewayChildFault(),
      assert_threw: assertThrew,
      assert_code: assertCode,
      expected_code: E_MODEL_GATEWAY_CHILD_UNAVAILABLE,
      sock_path_threw: sockPathThrew,
      pass:
        faultSeen &&
        assertThrew &&
        assertCode === E_MODEL_GATEWAY_CHILD_UNAVAILABLE &&
        sockPathThrew,
    };
    log(
      `fail-closed: fault=${faultSeen} assertThrew=${assertThrew} code=${assertCode} pass=${summary["fail_closed"].pass}`,
    );
    await daemon2.stop();
  } finally {
    if (containerName) {
      dockerSync(["rm", "-f", containerName]);
    }
    if (daemon.isRunning) {
      try {
        await daemon.stop();
      } catch {
        /* ignore */
      }
    }
  }

  const portsAfter = listDaemonPorts();
  const childrenAfter = listGatewayChildren();
  const residue = {
    ports_3002_3012_before: portsBefore,
    ports_3002_3012_after: portsAfter,
    ports_unchanged: portsBefore === portsAfter,
    gateway_children_before: childrenBefore,
    gateway_children_after: childrenAfter,
    sock_exists: fs.existsSync(sock),
    docker_ps_p167: cmdOut("bash", [
      "-lc",
      "docker ps -a --filter name=stagent-sbx-p167 --format '{{.ID}} {{.Names}} {{.Status}}' || true",
    ]),
  };
  writeJson("residue-after.json", residue);
  summary["residue"] = residue;
  summary["finished_at"] = isoNow();
  summary["overall_ok"] =
    summary["o0a_pass"] === true &&
    (summary["daemon_stop"] as any)?.child_dead === true &&
    (summary["fail_closed"] as any)?.pass === true &&
    residue.ports_unchanged === true;

  writeJson("summary.json", summary);
  log(`OVERALL_OK=${summary["overall_ok"]}`);
  log(`artifacts in ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  writeJson("fatal-error.json", {
    message: String(err?.message ?? err),
    stack: String(err?.stack ?? ""),
  });
  process.exit(1);
});
