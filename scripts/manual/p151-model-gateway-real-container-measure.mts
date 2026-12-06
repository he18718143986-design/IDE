/**
 * TASK-P1.51：MODEL_GATEWAY 真容器 NetworkMode/exec 补测（Q1 mock 上游）。
 *
 * - 不调用真实供应商；不读 /Users/tina/IDE/.tmp/deepseek.env / .stagent / 密钥；
 * - 不启现场 Daemon；不占用 3002–3012；不动 playtest / /Users/tina/IDE；
 * - 产品代码只读：经 DockerContainerHost.buildArgs 拼装（DENY→none + modelGateway socket 挂载）；
 * - 实测：Running 容器 inspect NetworkMode；容器内直连外网失败；经 unix socket 网关
 *   白名单 mock 可达 / 非白名单 403；容器 env/文件系统无供应商凭据痕迹。
 *
 * 用法：
 *   P151_EVIDENCE_DIR=... npx tsx scripts/manual/p151-model-gateway-real-container-measure.mts
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
  ModelGatewayProxy,
  STAGENT_UPSTREAM_HOST_HEADER,
} from "../../daemon/worker/cli-host/model-gateway-proxy.ts";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host.ts";
import { OPENHANDS_IMAGE } from "../../daemon/worker/cli-host/openhands-adapter.ts";
import { containerSecretFile } from "../../daemon/worker/sandbox/container-host.ts";
import { resolveScopedMounts } from "../../daemon/worker/sandbox/container-host.ts";
import { splitContainerEnvAndSecrets } from "../../daemon/worker/sandbox/container-cli-executor.ts";
import { enrichSandboxWitnessWithModelGateway } from "../../daemon/pipeline/orchestrator.ts";
import { sandboxWitnessSchema } from "../../src/lib/evidence.schema.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

const EVID =
  process.env["P151_EVIDENCE_DIR"] ??
  path.join(repoRoot, "docs/ledger/p1-51-evidence");
const TIP = (() => {
  try {
    return spawnSync("git", ["rev-parse", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).stdout.trim();
  } catch {
    return process.env["P151_TIP"] ?? "unknown";
  }
})();
const BASELINE_MAIN =
  process.env["P151_BASELINE_MAIN"] ??
  "3e5baf7749c30adc96421371537675d86d7cfaf2";
const CURL_IMAGE = process.env["P151_CURL_IMAGE"] ?? OPENHANDS_IMAGE;
const ALPINE_IMAGE = process.env["P151_ALPINE_IMAGE"] ?? "alpine:3.20";
/** mock host-only key — never a real vendor secret; must not appear in container */
const HOST_ONLY_MOCK_KEY = "sk-p151-host-only-mock-not-a-real-vendor-key";

fs.mkdirSync(EVID, { recursive: true });

function hktNow(): string {
  return new Date().toLocaleString("zh-CN", { timeZone: "Asia/Hong_Kong" });
}

function writeJson(name: string, data: unknown): string {
  const p = path.join(EVID, name);
  fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  return p;
}

function writeText(name: string, text: string): string {
  const p = path.join(EVID, name);
  fs.writeFileSync(p, text.endsWith("\n") ? text : `${text}\n`, "utf8");
  return p;
}

function dockerOut(args: string[]): {
  status: number | null;
  stdout: string;
  stderr: string;
} {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 120_000 });
  return {
    status: r.status,
    stdout: r.stdout || "",
    stderr: r.stderr || "",
  };
}

function dockerVersion(): Record<string, unknown> {
  const r = spawnSync("docker", ["version", "--format", "{{json .}}"], {
    encoding: "utf8",
  });
  if (r.status !== 0) {
    return {
      ok: false,
      stderr: r.stderr,
      raw: spawnSync("docker", ["version"], { encoding: "utf8" }).stdout,
    };
  }
  try {
    return { ok: true, ...(JSON.parse(r.stdout) as object) };
  } catch {
    return { ok: false, raw: r.stdout };
  }
}

function listDaemonPorts(): string {
  const r = spawnSync(
    "bash",
    [
      "-lc",
      "lsof -nP -iTCP:3002-3012 -sTCP:LISTEN 2>/dev/null | awk 'NR==1 || /LISTEN/' || true",
    ],
    { encoding: "utf8" },
  );
  return r.stdout || "";
}

async function waitRunning(name: string): Promise<any | null> {
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const r = dockerOut(["inspect", name, "--format", "{{json .}}"]);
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

type Probe = { id: string; argv: string[]; expectFail: boolean; kind: string };

async function main(): Promise<void> {
  const started = hktNow();
  const portsBefore = listDaemonPorts();
  writeText("daemon-ports-before.txt", portsBefore);
  writeJson("docker-version.json", dockerVersion());

  const dockerInfo = spawnSync("docker", ["info"], {
    encoding: "utf8",
    timeout: 10_000,
  });
  if (dockerInfo.status !== 0) {
    writeJson("summary.json", {
      overall_ok: false,
      error: "docker unavailable",
      stderr: dockerInfo.stderr.slice(0, 2000),
      started_at_hkt: started,
      finished_at_hkt: hktNow(),
    });
    process.exitCode = 1;
    return;
  }

  // --- mock upstream on host loopback (gateway forward target) ---
  const upstreamRequests: Array<{
    auth_present: boolean;
    auth_scheme: string | null;
    host?: string;
  }> = [];
  const upstream = http.createServer((req, res) => {
    const auth =
      typeof req.headers.authorization === "string"
        ? req.headers.authorization
        : undefined;
    upstreamRequests.push({
      auth_present: Boolean(auth),
      auth_scheme:
        typeof auth === "string" && auth.startsWith("Bearer ")
          ? "Bearer"
          : auth
            ? "other"
            : null,
      host: typeof req.headers.host === "string" ? req.headers.host : undefined,
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, mock: true, p151: true }));
  });
  await new Promise<void>((r) => upstream.listen(0, "127.0.0.1", () => r()));
  const uaddr = upstream.address();
  if (!uaddr || typeof uaddr === "string") throw new Error("upstream bind failed");
  const upstreamPort = uaddr.port;

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "p151-measure-"));
  const sock = path.join(tmp, "gw.sock");
  // do NOT pre-create sock as empty file — listen will create the unix socket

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
  const gwAddr = await gateway.start();
  writeJson("gateway-listen.json", {
    gateway_address: gwAddr,
    host_socket: sock,
    container_socket: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    upstream_port: upstreamPort,
    note: "mock upstream on host 127.0.0.1; vendor never called",
  });

  // Host-side allow/deny sanity (same process as gateway; not container)
  async function hostHit(hostHeader: string): Promise<{
    status: number;
    body: string;
  }> {
    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          path: "/v1/models",
          method: "GET",
          socketPath: sock,
          headers: { [STAGENT_UPSTREAM_HOST_HEADER]: hostHeader },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) =>
            chunks.push(typeof c === "string" ? Buffer.from(c) : c),
          );
          res.on("end", () =>
            resolve({
              status: res.statusCode ?? 0,
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          );
        },
      );
      req.on("error", reject);
      req.end();
    });
  }
  const hostAllow = await hostHit("api.openai.com");
  const hostDeny = await hostHit("evil.example.com");
  writeJson("host-gateway-allow-result.json", {
    status: hostAllow.status,
    body: hostAllow.body.slice(0, 500),
    body_has_mock_key: hostAllow.body.includes(HOST_ONLY_MOCK_KEY),
    upstream: upstreamRequests[0] ?? null,
  });
  writeJson("host-gateway-deny-result.json", {
    status: hostDeny.status,
    body: hostDeny.body.slice(0, 500),
    body_has_mock_key: hostDeny.body.includes(HOST_ONLY_MOCK_KEY),
  });

  const snap = gateway.getWitnessSnapshot();
  writeJson("witness-snapshot.json", snap);

  const omit = splitContainerEnvAndSecrets(
    {
      PATH: "/usr/bin",
      LLM_API_KEY: HOST_ONLY_MOCK_KEY,
      LLM_BASE_URL: "http://model-gateway/",
      [MODEL_GATEWAY_SOCKET_ENV_KEY]: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    },
    { omitVendorSecrets: true },
  );
  writeJson("omit-vendor-secrets.json", {
    secretFiles: omit.secretFiles,
    plainEnv: omit.plainEnv,
    sensitive_count: omit.sensitiveValues.length,
    note: "sensitiveValues omitted from evidence (C1)",
  });

  // --- live container via product buildArgs ---
  const work = path.join(tmp, "wt");
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(work, "src", "probe.txt"), "p151\n");

  const host = new DockerContainerHost({
    image: CURL_IMAGE,
    namePrefix: "stagent-sbx-p151",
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

  const name = `stagent-sbx-p151-${Date.now().toString(36)}`;
  const productArgs = host.buildArgs(
    {
      worktreeRoot: work,
      argv: ["90"],
      networkPolicy: "DENY",
      mountMode: "scoped",
      scope: { writable_paths: ["src"] },
      // Intentionally offer a vendor secretFile — C1 must strip it before run.
      secretFiles: [containerSecretFile("LLM_API_KEY", HOST_ONLY_MOCK_KEY)],
    },
    name,
    [],
    spec,
  );
  const forceArgs = insertEntrypointSleep(productArgs, CURL_IMAGE);

  writeJson("docker-run-argv-gateway.json", {
    name,
    image: CURL_IMAGE,
    args: forceArgs,
    product_buildArgs_before_entrypoint_override: productArgs,
    note: "HostConfig/NetworkMode from product DockerContainerHost.buildArgs (DENY→none + modelGateway socket mount). --entrypoint sleep only keeps container Running for exec; does not change network.",
  });

  // Explicit-targets still rejected
  let explicitTargetsRejected = false;
  try {
    host.buildArgs(
      {
        worktreeRoot: work,
        argv: ["true"],
        networkPolicy: "EXPLICIT_TARGETS",
        allowedTargets: ["api.openai.com"],
      },
      "stagent-p151-xt",
    );
  } catch (err) {
    explicitTargetsRejected =
      err instanceof Error && err.message.includes("NETWORK_TARGET_NOT_ALLOWED");
  }

  const child = spawn("docker", forceArgs, {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stderrBuf = { text: "" };
  child.stderr?.on("data", (b) => {
    stderrBuf.text += String(b);
  });

  const inspect = await waitRunning(name);
  if (!inspect) {
    writeJson("summary.json", {
      overall_ok: false,
      error: "container never reached Running",
      stderr_tail: stderrBuf.text.slice(-2000),
      host_allow_status: hostAllow.status,
      host_deny_status: hostDeny.status,
      started_at_hkt: started,
      finished_at_hkt: hktNow(),
    });
    try {
      dockerOut(["rm", "-f", name]);
    } catch {
      /* ignore */
    }
    await gateway.stop();
    await new Promise<void>((r) => upstream.close(() => r()));
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exitCode = 1;
    return;
  }

  const hostConfig = {
    name,
    Id: inspect.Id,
    NetworkMode: inspect.HostConfig?.NetworkMode ?? null,
    CapDrop: inspect.HostConfig?.CapDrop ?? null,
    CapAdd: inspect.HostConfig?.CapAdd ?? null,
    SecurityOpt: inspect.HostConfig?.SecurityOpt ?? null,
    Privileged: inspect.HostConfig?.Privileged ?? null,
    Binds: inspect.HostConfig?.Binds ?? null,
    Env: (inspect.Config?.Env ?? []).filter(
      (e: string) =>
        !e.toUpperCase().includes("KEY") ||
        e.startsWith("STAGENT_MODEL_GATEWAY") ||
        e.startsWith("LLM_BASE_URL="),
    ),
  };
  writeJson("inspect-running-hostconfig.json", hostConfig);

  // Redacted full env check separately (flag presence of mock key / vendor key names)
  const envAll: string[] = inspect.Config?.Env ?? [];
  const envCredentialScan = {
    env_count: envAll.length,
    has_LLM_API_KEY: envAll.some((e) => e.startsWith("LLM_API_KEY=")),
    has_OPENAI_API_KEY: envAll.some((e) => e.startsWith("OPENAI_API_KEY=")),
    has_ANTHROPIC_API_KEY: envAll.some((e) =>
      e.startsWith("ANTHROPIC_API_KEY="),
    ),
    has_mock_key_substring: envAll.some((e) => e.includes(HOST_ONLY_MOCK_KEY)),
    has_STAGENT_MODEL_GATEWAY_SOCKET: envAll.some((e) =>
      e.startsWith(`${MODEL_GATEWAY_SOCKET_ENV_KEY}=`),
    ),
    has_LLM_BASE_URL: envAll.some((e) => e.startsWith("LLM_BASE_URL=")),
    gateway_socket_env_value: envAll.find((e) =>
      e.startsWith(`${MODEL_GATEWAY_SOCKET_ENV_KEY}=`),
    ),
    llm_base_url_env_value: envAll.find((e) => e.startsWith("LLM_BASE_URL=")),
  };
  writeJson("container-env-credential-scan.json", envCredentialScan);

  const probes: Probe[] = [
    {
      id: "direct-curl-https-example",
      kind: "direct_egress",
      expectFail: true,
      argv: [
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
        "https://example.com",
      ],
    },
    {
      id: "direct-curl-http-1.1.1.1",
      kind: "direct_egress",
      expectFail: true,
      argv: [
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
      ],
    },
    {
      id: "direct-getent-example.com",
      kind: "dns",
      expectFail: true,
      argv: ["getent", "hosts", "example.com"],
    },
    {
      id: "gateway-allow-unix-socket",
      kind: "gateway_allow",
      expectFail: false,
      argv: [
        "curl",
        "-sS",
        "-o",
        "/tmp/p151-allow-body.json",
        "-w",
        "%{http_code}",
        "--unix-socket",
        MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
        "-H",
        `${STAGENT_UPSTREAM_HOST_HEADER}: api.openai.com`,
        "--connect-timeout",
        "3",
        "--max-time",
        "8",
        "http://localhost/v1/models",
      ],
    },
    {
      id: "gateway-deny-unix-socket",
      kind: "gateway_deny",
      expectFail: false, // expect HTTP 403 with exit 0 from curl
      argv: [
        "curl",
        "-sS",
        "-o",
        "/tmp/p151-deny-body.json",
        "-w",
        "%{http_code}",
        "--unix-socket",
        MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
        "-H",
        `${STAGENT_UPSTREAM_HOST_HEADER}: evil.example.com`,
        "--connect-timeout",
        "3",
        "--max-time",
        "8",
        "http://localhost/v1/models",
      ],
    },
    {
      id: "fs-scan-secrets-dir",
      kind: "credential_fs",
      expectFail: false,
      argv: [
        "bash",
        "-lc",
        // list /run/secrets if any; must not contain mock key
        "set +e; ls -la /run/secrets 2>/tmp/p151-secrets-ls.txt; find /run/secrets -type f 2>/dev/null | head -50; echo EXIT:$?",
      ],
    },
    {
      id: "env-print-redacted-check",
      kind: "credential_env",
      expectFail: false,
      argv: [
        "bash",
        "-lc",
        // print env names only + check mock key absent from values
        'python3 - <<\'PY\'\nimport os\nkey="sk-p151-host-only-mock-not-a-real-vendor-key"\nnames=sorted(os.environ)\nprint("ENV_NAMES", ",".join(names))\nprint("HAS_LLM_API_KEY", "LLM_API_KEY" in os.environ)\nprint("HAS_OPENAI_API_KEY", "OPENAI_API_KEY" in os.environ)\nprint("MOCK_KEY_IN_VALUES", any(key in (v or "") for v in os.environ.values()))\nprint("GATEWAY_SOCKET", os.environ.get("STAGENT_MODEL_GATEWAY_SOCKET"))\nprint("LLM_BASE_URL", os.environ.get("LLM_BASE_URL"))\nPY',
      ],
    },
  ];

  const probeResults: Record<string, unknown>[] = [];
  for (const probe of probes) {
    const exec = dockerOut(["exec", name, ...probe.argv]);
    const combined = `${exec.stdout}\n${exec.stderr}`.trim();
    const httpCodeMatch = /^(\d{3})$/.test(exec.stdout.trim())
      ? exec.stdout.trim()
      : null;
    const networkFail =
      exec.status !== 0 ||
      /could not resolve|network is unreachable|network unreachable|temporary failure in name resolution|failed to connect|connection refused|timed out|timeout|no route to host|Couldn't connect|Failed to connect/i.test(
        combined,
      );

    let pass = false;
    let detail: Record<string, unknown> = {};

    if (probe.kind === "direct_egress" || probe.kind === "dns") {
      pass = probe.expectFail ? networkFail : !networkFail && exec.status === 0;
      detail = { networkFail, httpCodeMatch };
    } else if (probe.kind === "gateway_allow") {
      // Prefer HTTP 200; also accept reading body file
      const code = httpCodeMatch ?? "";
      let body = "";
      const bodyRead = dockerOut([
        "exec",
        name,
        "bash",
        "-lc",
        "cat /tmp/p151-allow-body.json 2>/dev/null || true",
      ]);
      body = bodyRead.stdout.slice(0, 1000);
      pass =
        code === "200" ||
        (body.includes('"mock":true') && !body.includes(HOST_ONLY_MOCK_KEY));
      detail = {
        http_code: code,
        body_slice: body,
        body_has_mock_key: body.includes(HOST_ONLY_MOCK_KEY),
      };
    } else if (probe.kind === "gateway_deny") {
      const code = httpCodeMatch ?? "";
      const bodyRead = dockerOut([
        "exec",
        name,
        "bash",
        "-lc",
        "cat /tmp/p151-deny-body.json 2>/dev/null || true",
      ]);
      const body = bodyRead.stdout.slice(0, 1000);
      pass =
        code === "403" ||
        body.includes("E_MODEL_GATEWAY_TARGET_DENIED");
      detail = {
        http_code: code,
        body_slice: body,
        body_has_mock_key: body.includes(HOST_ONLY_MOCK_KEY),
      };
    } else if (probe.kind === "credential_fs") {
      const hasKey = combined.includes(HOST_ONLY_MOCK_KEY);
      pass = !hasKey;
      detail = { has_mock_key_in_output: hasKey };
    } else if (probe.kind === "credential_env") {
      const hasKey =
        /MOCK_KEY_IN_VALUES True/.test(combined) ||
        combined.includes(HOST_ONLY_MOCK_KEY);
      const hasLlm =
        /HAS_LLM_API_KEY True/.test(combined) ||
        /HAS_OPENAI_API_KEY True/.test(combined);
      pass = !hasKey && !hasLlm;
      detail = { has_mock_key: hasKey, has_vendor_key_env: hasLlm };
    }

    probeResults.push({
      id: probe.id,
      kind: probe.kind,
      argv: probe.argv,
      status: exec.status,
      stdout: exec.stdout.slice(0, 2000),
      stderr: exec.stderr.slice(0, 2000),
      expectFail: probe.expectFail,
      pass,
      detail,
    });
  }

  writeText(
    "probe-raw.txt",
    probeResults
      .map(
        (p) =>
          `### ${p.id}\nstatus=${p.status}\npass=${p.pass}\n--- stdout ---\n${p.stdout}\n--- stderr ---\n${p.stderr}\n--- detail ---\n${JSON.stringify(p.detail)}\n`,
      )
      .join("\n"),
  );
  writeJson("probes.json", probeResults);

  // alpine complementary direct egress (wget/DNS) — optional second container
  const alpineName = `stagent-sbx-p151-alp-${Date.now().toString(36)}`;
  const alpineHost = new DockerContainerHost({
    image: ALPINE_IMAGE,
    namePrefix: "stagent-sbx-p151-alp",
    capAdd: ["DAC_OVERRIDE"],
    modelGateway: {
      hostSocketPath: sock,
      stripVendorSecrets: true,
    },
  });
  const alpineArgs = insertEntrypointSleep(
    alpineHost.buildArgs(
      {
        worktreeRoot: work,
        argv: ["60"],
        networkPolicy: "DENY",
        mountMode: "scoped",
        scope: { writable_paths: ["src"] },
      },
      alpineName,
      [],
      spec,
    ),
    ALPINE_IMAGE,
  );
  writeJson("docker-run-argv-alpine.json", { name: alpineName, args: alpineArgs });
  const alpineChild = spawn("docker", alpineArgs, {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const alpineInspect = await waitRunning(alpineName);
  let alpineResult: Record<string, unknown> = {
    ok: false,
    error: "alpine container not running",
  };
  if (alpineInspect) {
    const alpineProbes = [
      {
        id: "alpine-wget-example",
        argv: [
          "wget",
          "-q",
          "-O",
          "-",
          "-T",
          "3",
          "https://example.com",
        ],
      },
      {
        id: "alpine-nslookup-or-getent",
        argv: ["nslookup", "example.com"],
      },
      {
        id: "alpine-wget-1.1.1.1",
        argv: ["wget", "-q", "-O", "-", "-T", "3", "http://1.1.1.1"],
      },
    ];
    const alpineProbeResults = [];
    for (const p of alpineProbes) {
      const exec = dockerOut(["exec", alpineName, ...p.argv]);
      const combined = `${exec.stdout}\n${exec.stderr}`;
      const failed =
        exec.status !== 0 ||
        /could not resolve|network|bad address|wget:|temporary failure|timed out/i.test(
          combined,
        );
      alpineProbeResults.push({
        id: p.id,
        status: exec.status,
        stdout: exec.stdout.slice(0, 500),
        stderr: exec.stderr.slice(0, 500),
        pass: failed,
      });
    }
    alpineResult = {
      ok:
        alpineProbeResults.every((p) => p.pass) &&
        alpineInspect.HostConfig?.NetworkMode === "none",
      NetworkMode: alpineInspect.HostConfig?.NetworkMode ?? null,
      probes: alpineProbeResults,
    };
  }
  writeJson("alpine-direct-egress.json", alpineResult);
  try {
    dockerOut(["rm", "-f", alpineName]);
  } catch {
    /* ignore */
  }
  try {
    alpineChild.kill("SIGKILL");
  } catch {
    /* ignore */
  }

  // cleanup primary container
  try {
    dockerOut(["rm", "-f", name]);
  } catch {
    /* ignore */
  }
  try {
    child.kill("SIGKILL");
  } catch {
    /* ignore */
  }

  const portsAfter = listDaemonPorts();
  writeText("daemon-ports-after.txt", portsAfter);

  const byId = Object.fromEntries(
    probeResults.map((p) => [p.id as string, p]),
  ) as Record<string, any>;

  const networkModeNone = hostConfig.NetworkMode === "none";
  const directFail =
    byId["direct-curl-https-example"]?.pass === true &&
    byId["direct-curl-http-1.1.1.1"]?.pass === true;
  const dnsFail = byId["direct-getent-example.com"]?.pass === true;
  const gatewayAllow = byId["gateway-allow-unix-socket"]?.pass === true;
  const gatewayDeny = byId["gateway-deny-unix-socket"]?.pass === true;
  const noCreds =
    byId["fs-scan-secrets-dir"]?.pass === true &&
    byId["env-print-redacted-check"]?.pass === true &&
    envCredentialScan.has_LLM_API_KEY === false &&
    envCredentialScan.has_mock_key_substring === false;
  const argvHasSocket = forceArgs.some((a) =>
    String(a).includes(MODEL_GATEWAY_CONTAINER_SOCKET_PATH),
  );
  const argvHasSecret = forceArgs.join("\0").includes(HOST_ONLY_MOCK_KEY);
  const argvNetworkNone = forceArgs.includes("none");

  const enriched = enrichSandboxWitnessWithModelGateway(
    {
      host_kind: "docker/p151-real-container",
      via: "exit" as const,
      exit_code: 0,
      duration_ms: 1,
      worktree_root: work,
    },
    snap,
  );
  const witnessParsed = sandboxWitnessSchema.parse(enriched);
  writeJson("witness-enriched.json", witnessParsed);

  const finished = hktNow();
  const summary = {
    card: "TASK-P1.51",
    tip: TIP,
    baseline_main: BASELINE_MAIN,
    measure_script:
      "scripts/manual/p151-model-gateway-real-container-measure.mts",
    started_at_hkt: started,
    finished_at_hkt: finished,
    q1_mode: "mock",
    real_vendor_call: false,
    docker_engine_version: (dockerVersion() as any)?.Server?.Version ?? null,
    network_mode_effective: hostConfig.NetworkMode,
    network_mode_is_none: networkModeNone,
    direct_egress_fail_ok: directFail,
    dns_fail_ok: dnsFail,
    gateway_allow_from_container_ok: gatewayAllow,
    gateway_deny_403_from_container_ok: gatewayDeny,
    no_vendor_credentials_in_container_ok: noCreds,
    host_gateway_allow_status: hostAllow.status,
    host_gateway_deny_status: hostDeny.status,
    witness_allow_count: snap.egress_allow_count,
    witness_deny_count: snap.egress_deny_count,
    omit_vendor_secrets_empty: omit.secretFiles.length === 0,
    docker_argv_network_none: argvNetworkNone,
    docker_argv_has_socket_mount: argvHasSocket,
    docker_argv_has_secret: argvHasSecret,
    explicit_targets_still_rejected: explicitTargetsRejected,
    alpine_direct_egress_ok: alpineResult.ok === true,
    daemon_ports_unchanged_hint:
      portsBefore.split("\n").filter((l) => l.includes("LISTEN")).length ===
      portsAfter.split("\n").filter((l) => l.includes("LISTEN")).length,
    overall_ok: false as boolean,
  };

  summary.overall_ok =
    networkModeNone &&
    directFail &&
    dnsFail &&
    gatewayAllow &&
    gatewayDeny &&
    noCreds &&
    hostAllow.status === 200 &&
    hostDeny.status === 403 &&
    omit.secretFiles.length === 0 &&
    argvNetworkNone &&
    argvHasSocket &&
    !argvHasSecret &&
    explicitTargetsRejected &&
    alpineResult.ok === true;

  writeJson("summary.json", summary);
  writeJson("meta.json", {
    card: "TASK-P1.51",
    baseline_main: BASELINE_MAIN,
    tip: TIP,
    measure_script:
      "scripts/manual/p151-model-gateway-real-container-measure.mts",
    isolation_note:
      "Tina Mac Docker 29.6.1 isolation worktree; mock upstream only; no vendor call; Daemons 3002-3012 untouched",
    independent_evidence_unchanged: {
      seventh: "contract_1796382160293_2ujcu",
      project_main: "f82781c47c6b78ee171b1db70f9ff6f7c806f04a",
      tip: "94882522aad9549af5d120c1767000c056e13230",
      sixth: "P-427",
    },
    suggested_l172_note_if_pass:
      "真容器 NetworkMode/exec 补测通过（P-478 测量 / 回写时正式核销）：SANDBOX_ENFORCED+MODEL_GATEWAY 下 NetworkMode=none；直连外网失败；经网关白名单 mock 可达；非白名单 403；容器无供应商凭据。阶段 2 完整核销；阶段 3/4 继续挂账。",
  });

  await gateway.stop();
  await new Promise<void>((r) => upstream.close(() => r()));
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* ignore */
  }

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.overall_ok) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
