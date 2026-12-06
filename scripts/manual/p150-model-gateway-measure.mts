/**
 * TASK-P1.50：MODEL_GATEWAY 最小切片隔离测量（Q3 默认 mock）。
 *
 * - 不调用真实供应商；不读 /Users/tina/IDE/.tmp/deepseek.env；
 * - 不启现场 Daemon；不动 playtest 目录；
 * - box 无 Docker 时跳过真容器探针，只跑宿主网关 mock + docker argv 断言。
 *
 * 用法：
 *   npx tsx scripts/manual/p150-model-gateway-measure.mts [evidenceDir]
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
  ModelGatewayProxy,
  STAGENT_UPSTREAM_HOST_HEADER,
} from "../../daemon/worker/cli-host/model-gateway-proxy.ts";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host.ts";
import { containerSecretFile } from "../../daemon/worker/sandbox/container-host.ts";
import { splitContainerEnvAndSecrets } from "../../daemon/worker/sandbox/container-cli-executor.ts";
import { enrichSandboxWitnessWithModelGateway } from "../../daemon/pipeline/orchestrator.ts";
import { sandboxWitnessSchema } from "../../src/lib/evidence.schema.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const tip = (() => {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).trim();
  } catch {
    return "unknown";
  }
})();

function hktNow(): string {
  return new Date().toLocaleString("zh-CN", { timeZone: "Asia/Hong_Kong" });
}

async function main(): Promise<void> {
  const outDir =
    process.argv[2] ??
    path.join(repoRoot, "docs/ledger/p1-50-evidence");
  fs.mkdirSync(outDir, { recursive: true });

  const started = hktNow();
  const secret = "sk-measure-host-only-mock";
  const dockerAvailable = await (async () => {
    try {
      const { spawnSync } = await import("node:child_process");
      const r = spawnSync("docker", ["info"], {
        encoding: "utf8",
        timeout: 5000,
      });
      return r.status === 0;
    } catch {
      return false;
    }
  })();

  // --- mock upstream ---
  const upstreamRequests: Array<{ auth?: string; host?: string }> = [];
  const upstream = http.createServer((req, res) => {
    upstreamRequests.push({
      auth:
        typeof req.headers.authorization === "string"
          ? req.headers.authorization
          : undefined,
      host: typeof req.headers.host === "string" ? req.headers.host : undefined,
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, mock: true }));
  });
  await new Promise<void>((r) => upstream.listen(0, "127.0.0.1", () => r()));
  const uaddr = upstream.address();
  if (!uaddr || typeof uaddr === "string") throw new Error("upstream bind failed");
  const upstreamPort = uaddr.port;

  const gateway = new ModelGatewayProxy({
    apiKey: secret,
    allowlist: ["127.0.0.1", "api.openai.com"],
    defaultUpstreamHost: "127.0.0.1",
    upstreamProtocol: "http",
    listen: { kind: "tcp", host: "127.0.0.1", port: 0 },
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
  const [gwHost, gwPort] = gwAddr.split(":");

  async function hit(hostHeader: string): Promise<{ status: number; body: string }> {
    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: gwHost,
          port: Number(gwPort),
          path: "/v1/models",
          method: "GET",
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

  const allow = await hit("127.0.0.1");
  const deny = await hit("evil.example.com");
  const snap = gateway.getWitnessSnapshot();

  const omit = splitContainerEnvAndSecrets(
    {
      PATH: "/usr/bin",
      LLM_API_KEY: secret,
      LLM_BASE_URL: `http://${gwAddr}/`,
      STAGENT_MODEL_GATEWAY_SOCKET: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    },
    { omitVendorSecrets: true },
  );

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "p150-measure-"));
  const sock = path.join(tmp, "gw.sock");
  fs.writeFileSync(sock, "");
  const work = path.join(tmp, "wt");
  fs.mkdirSync(work);
  const host = new DockerContainerHost({
    forceAvailable: true,
    modelGateway: {
      hostSocketPath: sock,
      llmBaseUrl: `http://${gwAddr}/`,
      stripVendorSecrets: true,
    },
  });
  const dockerArgs = host.buildArgs(
    {
      worktreeRoot: work,
      argv: ["true"],
      networkPolicy: "DENY",
      secretFiles: [containerSecretFile("LLM_API_KEY", secret)],
    },
    "stagent-p150-measure",
    [],
  );

  let explicitTargetsRejected = false;
  try {
    host.buildArgs(
      {
        worktreeRoot: work,
        argv: ["true"],
        networkPolicy: "EXPLICIT_TARGETS",
        allowedTargets: ["api.openai.com"],
      },
      "stagent-p150-xt",
    );
  } catch (err) {
    explicitTargetsRejected =
      err instanceof Error && err.message.includes("NETWORK_TARGET_NOT_ALLOWED");
  }

  const enriched = enrichSandboxWitnessWithModelGateway(
    {
      host_kind: "docker/measure-stub",
      via: "exit" as const,
      exit_code: 0,
      duration_ms: 1,
      worktree_root: work,
    },
    snap,
  );
  const witnessParsed = sandboxWitnessSchema.parse(enriched);

  const finished = hktNow();
  const summary = {
    tip_hint: tip,
    repo_root: repoRoot,
    started_at_hkt: started,
    finished_at_hkt: finished,
    q3_mode: "mock",
    real_vendor_call: false,
    docker_available_on_box: dockerAvailable,
    live_container_probe_skipped: !dockerAvailable,
    gateway_allow_status: allow.status,
    gateway_deny_status: deny.status,
    gateway_allow_body_has_secret: allow.body.includes(secret),
    gateway_deny_body_has_secret: deny.body.includes(secret),
    witness_allow_count: snap.egress_allow_count,
    witness_deny_count: snap.egress_deny_count,
    omit_vendor_secrets_empty: omit.secretFiles.length === 0,
    docker_argv_network_none: dockerArgs.includes("none"),
    docker_argv_has_socket_mount: dockerArgs.some((a) =>
      a.includes(MODEL_GATEWAY_CONTAINER_SOCKET_PATH),
    ),
    docker_argv_has_secret: dockerArgs.join("\0").includes(secret),
    explicit_targets_still_rejected: explicitTargetsRejected,
    witness_egress_via: witnessParsed.egress_via,
    overall_ok: false as boolean,
  };

  summary.overall_ok =
    allow.status === 200 &&
    deny.status === 403 &&
    !summary.gateway_allow_body_has_secret &&
    !summary.gateway_deny_body_has_secret &&
    snap.egress_allow_count === 1 &&
    snap.egress_deny_count === 1 &&
    omit.secretFiles.length === 0 &&
    dockerArgs.includes("none") &&
    summary.docker_argv_has_socket_mount &&
    !summary.docker_argv_has_secret &&
    explicitTargetsRejected &&
    witnessParsed.egress_via === "model_gateway";

  fs.writeFileSync(
    path.join(outDir, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  const upstream0 = upstreamRequests[0];
  fs.writeFileSync(
    path.join(outDir, "gateway-allow-result.json"),
    `${JSON.stringify(
      {
        status: allow.status,
        body: allow.body,
        upstream: upstream0
          ? {
              host: upstream0.host,
              auth_present: Boolean(upstream0.auth),
              auth_scheme:
                typeof upstream0.auth === "string" &&
                upstream0.auth.startsWith("Bearer ")
                  ? "Bearer"
                  : null,
            }
          : null,
      },
      null,
      2,
    )}\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "gateway-deny-result.json"),
    `${JSON.stringify({ status: deny.status, body: deny.body }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "witness-snapshot.json"),
    `${JSON.stringify(snap, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "docker-run-argv-gateway.json"),
    `${JSON.stringify({ args: dockerArgs }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "omit-vendor-secrets.json"),
    `${JSON.stringify({
      secretFiles: omit.secretFiles,
      plainEnv: omit.plainEnv,
      sensitive_count: omit.sensitiveValues.length,
      note: "sensitiveValues omitted from evidence file (C1)",
    }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "meta.json"),
    `${JSON.stringify(
      {
        card: "TASK-P1.50",
        slice: "G2+C1+W1+E1",
        baseline_main: "b032cd4b694c1fbdda34eeaa7143febd7dc00696",
        measure_script: "scripts/manual/p150-model-gateway-measure.mts",
        box_docker: dockerAvailable,
        note:
          dockerAvailable
            ? "Docker available; this script still uses mock upstream (Q3). Live Mac container probe is optional follow-up."
            : "Docker unavailable on box; live container NetworkMode/exec probes not run here. Host-gateway mock + docker argv assertions only.",
        independent_evidence_unchanged: {
          seventh: "contract_1796382160293_2ujcu",
          project_main: "f82781c47c6b78ee171b1db70f9ff6f7c806f04a",
          tip: "94882522aad9549af5d120c1767000c056e13230",
          sixth: "P-427",
        },
      },
      null,
      2,
    )}\n`,
  );

  await gateway.stop();
  await new Promise<void>((r) => upstream.close(() => r()));
  fs.rmSync(tmp, { recursive: true, force: true });

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.overall_ok) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
