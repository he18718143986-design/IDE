/**
 * TASK-P1.51b: Linux ARM64 real-container MODEL_GATEWAY Unix-socket IPC probe.
 *
 * Real host Node ModelGatewayProxy + real DockerContainerHost + network=none.
 * Python and bare Node HTTP-over-AF_UNIX controls characterize socket mounting
 * separately from the ModelGatewayProxy handler. Upstream is local mock traffic.
 */
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "vitest";

import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  ModelGatewayProxy,
} from "../../daemon/worker/cli-host/model-gateway-proxy";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";
import { containerSecretFile } from "../../daemon/worker/sandbox/container-host";
import {
  spawnManaged,
  type ManagedProcess,
  type ManagedProcessOptions,
} from "../../daemon/worker/cli-host/process-host";

const ENABLED = process.env["P1_51B_ENABLE_IPC_TEST"] === "1";
const NODE_IMAGE =
  "node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070";
const VENDOR_KEY = "p151b-host-only-mock-vendor-key";
const RESULT_PREFIX = "P151B_IPC_RESULT=";

const PYTHON_HTTP_SERVER = [
  "import http.server",
  "import os",
  "import socketserver",
  "import sys",
  "socket_path = sys.argv[1]",
  "try:",
  "    os.unlink(socket_path)",
  "except FileNotFoundError:",
  "    pass",
  "class Handler(http.server.BaseHTTPRequestHandler):",
  "    def do_GET(self):",
  "        body = b'python-af-unix'",
  "        self.send_response(200)",
  "        self.send_header('Content-Type', 'text/plain')",
  "        self.send_header('Content-Length', str(len(body)))",
  "        self.end_headers()",
  "        self.wfile.write(body)",
  "    def log_message(self, _format, *_args):",
  "        pass",
  "class UnixHTTPServer(socketserver.UnixStreamServer):",
  "    allow_reuse_address = True",
  "server = UnixHTTPServer(socket_path, Handler)",
  "os.chmod(socket_path, 0o777)",
  "print('PYTHON_AF_UNIX_READY', flush=True)",
  "server.serve_forever()",
].join("\n");

const CONTAINER_PROBE_SCRIPT = [
  "const fs = require('node:fs');",
  "const http = require('node:http');",
  "function request(socketPath, requestPath, headers) {",
  "  return new Promise((resolve, reject) => {",
  "    const req = http.request({ socketPath, path: requestPath, method: 'GET', headers: headers || {} }, (res) => {",
  "      const chunks = [];",
  "      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));",
  "      res.on('end', () => resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') }));",
  "    });",
  "    req.setTimeout(4000, () => req.destroy(new Error('SOCKET_TIMEOUT')));",
  "    req.on('error', reject);",
  "    req.end();",
  "  });",
  "}",
  "async function safeRequest(socketPath, requestPath, headers) {",
  "  try { return await request(socketPath, requestPath, headers); }",
  "  catch (error) { return { error: String(error && (error.code || error.message) || error) }; }",
  "}",
  "(async () => {",
  "  const result = {",
  "    gateway_allow: await safeRequest('/run/model-gateway/sock', '/v1/models', { 'x-stagent-upstream-host': 'api.openai.com' }),",
  "    gateway_deny: await safeRequest('/run/model-gateway/sock', '/v1/models', { 'x-stagent-upstream-host': 'not-allowlisted.example' }),",
  "    python_echo: await safeRequest('/work/.p151b-ipc/python.sock', '/echo'),",
  "    node_echo: await safeRequest('/work/.p151b-ipc/node.sock', '/echo'),",
  "    container_env: {",
  "      llm_api_key_present: Object.prototype.hasOwnProperty.call(process.env, 'LLM_API_KEY'),",
  "      llm_api_key_file_present: Object.prototype.hasOwnProperty.call(process.env, 'LLM_API_KEY_FILE'),",
  "      secret_file_exists: fs.existsSync('/run/secrets/LLM_API_KEY'),",
  "      socket_env: process.env.STAGENT_MODEL_GATEWAY_SOCKET || null,",
  "      llm_base_url: process.env.LLM_BASE_URL || null",
  "    }",
  "  };",
  "  console.log('P151B_IPC_RESULT=' + JSON.stringify(result));",
  "})().catch((error) => {",
  "  console.log('P151B_IPC_RESULT=' + JSON.stringify({ fatal: String(error && error.message || error) }));",
  "  process.exitCode = 1;",
  "});",
].join("\n");

type ProbeResponse = {
  status?: number;
  body?: string;
  error?: string;
};

type ContainerProbeResult = {
  gateway_allow?: ProbeResponse;
  gateway_deny?: ProbeResponse;
  python_echo?: ProbeResponse;
  node_echo?: ProbeResponse;
  container_env?: {
    llm_api_key_present?: boolean;
    llm_api_key_file_present?: boolean;
    secret_file_exists?: boolean;
    socket_env?: string | null;
    llm_base_url?: string | null;
  };
  fatal?: string;
};

type DockerInspect = {
  HostConfig?: { NetworkMode?: string };
  Config?: { Env?: string[] };
  State?: { Status?: string; ExitCode?: number | null };
  Mounts?: Array<{
    Type?: string;
    Source?: string;
    Destination?: string;
    RW?: boolean;
  }>;
};

type UpstreamRequest = {
  authorization_present: boolean;
  host?: string | undefined;
};

type DockerMountEvidence = {
  type?: string | undefined;
  source?: string | undefined;
  destination?: string | undefined;
};

type DockerRunEvidence = {
  argv_has_vendor_key: boolean;
  inspection?: {
    network_mode?: string | undefined;
    state?: string | undefined;
    exit_code?: number | null | undefined;
    env_keys: string[];
    vendor_secret_env_present: boolean;
    gateway_socket_mount_present: boolean;
    mounts: DockerMountEvidence[];
  };
  inspect_error?: string;
  cleanup_error?: string;
};

function evidenceDirectory(): string {
  return path.join(
    process.env["RUNNER_TEMP"] ?? os.tmpdir(),
    "task-p1-51b-gateway-ipc",
  );
}

function publishEvidence(evidence: Record<string, unknown>): void {
  console.log("GATEWAY_IPC_EVIDENCE " + JSON.stringify(evidence));
  try {
    const dir = evidenceDirectory();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "gateway-ipc-evidence.json"),
      JSON.stringify(evidence, null, 2) + "\n",
      "utf8",
    );
  } catch (error) {
    console.error(
      "GATEWAY_IPC_EVIDENCE_ARTIFACT_WRITE_FAILED " +
        (error instanceof Error ? error.message : String(error)),
    );
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForSocket(
  socketPath: string,
  child?: ReturnType<typeof spawn>,
): Promise<void> {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    if (fs.existsSync(socketPath)) return;
    if (child && (child.exitCode !== null || child.signalCode !== null)) {
      throw new Error(
        "Python AF_UNIX server exited before creating its socket: " +
          String(child.exitCode) +
          "/" +
          String(child.signalCode),
      );
    }
    await wait(40);
  }
  throw new Error("Timed out waiting for AF_UNIX socket: " + socketPath);
}

async function startMockUpstream(): Promise<{
  server: http.Server;
  port: number;
  requests: UpstreamRequest[];
}> {
  const requests: UpstreamRequest[] = [];
  const server = http.createServer((req, res) => {
    requests.push({
      authorization_present:
        typeof req.headers.authorization === "string" &&
        req.headers.authorization.length > 0,
      host: typeof req.headers.host === "string" ? req.headers.host : undefined,
    });
    const body = Buffer.from(JSON.stringify({ ok: true, mock: true }));
    res.writeHead(200, {
      "content-type": "application/json",
      "content-length": String(body.length),
    });
    res.end(body);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Mock upstream did not bind a TCP port");
  }
  return { server, port: address.port, requests };
}

async function closeHttpServer(server: http.Server | undefined): Promise<void> {
  if (!server || !server.listening) return;
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

async function stopPythonServer(
  child: ReturnType<typeof spawn> | undefined,
): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Process may already have exited.
      }
      resolve();
    }, 2_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill("SIGTERM");
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

if (!ENABLED) {
  publishEvidence({
    status: "SKIPPED_NO_ENV",
    required_environment_variable: "P1_51B_ENABLE_IPC_TEST=1",
    platform: process.platform,
    architecture: process.arch,
    docker_version: null,
  });
}

const gatedDescribe = ENABLED ? describe : describe.skip;

gatedDescribe("TASK-P1.51b Linux ARM64 MODEL_GATEWAY AF_UNIX IPC", () => {
  it("uses real Docker sockets for gateway allow/deny and Python/Node AF_UNIX controls", async (context) => {
    if (process.platform !== "linux" || process.arch !== "arm64") {
      const evidence = {
        status: "FAIL_UNSUPPORTED_PLATFORM",
        platform: process.platform,
        architecture: process.arch,
        required_platform: "linux/arm64",
        docker_version: null,
      };
      publishEvidence(evidence);
      throw new Error("P1.51b must run on native Linux ARM64");
    }

    const dockerRecord: DockerRunEvidence = {
      argv_has_vendor_key: false,
    };
    const dockerProbe = new DockerContainerHost({
      image: NODE_IMAGE,
      imagePullPolicy: "never",
      namePrefix: "p151b-probe",
    });
    if (!dockerProbe.isAvailable()) {
      publishEvidence({
        status: "SKIPPED_NO_DOCKER",
        platform: process.platform,
        architecture: process.arch,
        docker_version: null,
        docker_probe_detail: dockerProbe.probeDetail().detail,
      });
      context.skip();
      return;
    }

    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p151b-gateway-ipc-"));
    const worktreeRoot = path.join(root, "work");
    const controlDir = path.join(worktreeRoot, ".p151b-ipc");
    fs.mkdirSync(controlDir, { recursive: true });
    const gatewaySocket = path.join(root, "gateway.sock");
    const pythonSocket = path.join(controlDir, "python.sock");
    const nodeSocket = path.join(controlDir, "node.sock");

    let upstream: Awaited<ReturnType<typeof startMockUpstream>> | undefined;
    let gateway: ModelGatewayProxy | undefined;
    let pythonServer: ReturnType<typeof spawn> | undefined;
    let nodeEchoServer: http.Server | undefined;
    const evidence: Record<string, unknown> = {
      status: "RUNNING",
      platform: process.platform,
      architecture: process.arch,
      docker_version: dockerProbe.probeDetail().server_version,
      container_image: NODE_IMAGE,
      network_policy: "DENY",
      expected_network_mode: "none",
      gateway_socket_type: "Unix domain socket",
      vendor_key_recorded_in_evidence: false,
    };

    try {
      upstream = await startMockUpstream();

      gateway = new ModelGatewayProxy({
        apiKey: VENDOR_KEY,
        allowlist: ["api.openai.com"],
        defaultUpstreamHost: "api.openai.com",
        listen: { kind: "unix", socketPath: gatewaySocket },
        forward: async (options, body) =>
          new Promise((resolve, reject) => {
            const req = http.request(
              {
                host: "127.0.0.1",
                port: upstream!.port,
                path: options.path,
                method: options.method,
                headers: options.headers,
              },
              (res) => {
                const chunks: Buffer[] = [];
                res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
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
      await gateway.start();
      fs.chmodSync(gatewaySocket, 0o777);

      pythonServer = spawn(
        "python3",
        ["-u", "-c", PYTHON_HTTP_SERVER, pythonSocket],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
      let pythonStderr = "";
      pythonServer.stderr?.setEncoding("utf8");
      pythonServer.stderr?.on("data", (chunk: string) => {
        pythonStderr = (pythonStderr + chunk).slice(-4_000);
      });
      try {
        await waitForSocket(pythonSocket, pythonServer);
      } catch (error) {
        throw new Error(
          (error instanceof Error ? error.message : String(error)) +
            (pythonStderr.length > 0 ? "; stderr=" + pythonStderr : ""),
        );
      }

      nodeEchoServer = http.createServer((_req, res) => {
        const body = Buffer.from("node-af-unix");
        res.writeHead(200, {
          "content-type": "text/plain",
          "content-length": String(body.length),
        });
        res.end(body);
      });
      await new Promise<void>((resolve, reject) => {
        nodeEchoServer!.once("error", reject);
        nodeEchoServer!.listen(nodeSocket, () => resolve());
      });
      fs.chmodSync(nodeSocket, 0o777);

      const gatewayHost = new DockerContainerHost({
        image: NODE_IMAGE,
        imagePullPolicy: "never",
        namePrefix: "p151b-ipc",
        modelGateway: {
          hostSocketPath: gatewaySocket,
          llmBaseUrl: "http://model-gateway/",
          stripVendorSecrets: true,
        },
        spawn: (options: ManagedProcessOptions): ManagedProcess => {
          if (
            path.basename(options.command) !== "docker" ||
            options.args[0] !== "run"
          ) {
            return spawnManaged(options);
          }
          const args = [...options.args];
          const nameIndex = args.indexOf("--name");
          const containerName =
            nameIndex >= 0 ? args[nameIndex + 1] : undefined;
          if (typeof containerName !== "string" || containerName.length === 0) {
            throw new Error("Docker run did not include a container name");
          }
          dockerRecord.argv_has_vendor_key = args
            .join("\0")
            .includes(VENDOR_KEY);

          // Remove only --rm so the exited container can be inspected.
          const rmIndex = args.indexOf("--rm");
          if (rmIndex >= 0) args.splice(rmIndex, 1);
          const managed = spawnManaged({ ...options, args });
          const inspectedExit = managed.exited.then((result) => {
            try {
              const raw = execFileSync("docker", ["inspect", containerName], {
                encoding: "utf8",
                timeout: 8_000,
                stdio: ["ignore", "pipe", "pipe"],
              });
              const parsed = JSON.parse(raw) as DockerInspect[];
              const item = parsed[0];
              if (!item)
                throw new Error("docker inspect returned an empty array");
              const env = item.Config?.Env ?? [];
              const mounts = (item.Mounts ?? []).map((mount) => ({
                type: mount.Type,
                source: mount.Source,
                destination: mount.Destination,
              }));
              dockerRecord.inspection = {
                network_mode: item.HostConfig?.NetworkMode,
                state: item.State?.Status,
                exit_code: item.State?.ExitCode,
                env_keys: env.map((entry) => entry.split("=", 1)[0] ?? ""),
                vendor_secret_env_present: env.some((entry) =>
                  /^(LLM_API_KEY|LLM_API_KEY_FILE|OPENAI_API_KEY|ANTHROPIC_API_KEY|CURSOR_API_KEY)=/.test(
                    entry,
                  ),
                ),
                gateway_socket_mount_present: mounts.some(
                  (mount) =>
                    mount.destination === MODEL_GATEWAY_CONTAINER_SOCKET_PATH &&
                    mount.type === "bind",
                ),
                mounts,
              };
            } catch (error) {
              dockerRecord.inspect_error =
                error instanceof Error ? error.message : String(error);
            }
            try {
              execFileSync("docker", ["rm", "-f", containerName], {
                encoding: "utf8",
                timeout: 8_000,
                stdio: ["ignore", "pipe", "pipe"],
              });
            } catch (error) {
              dockerRecord.cleanup_error =
                error instanceof Error ? error.message : String(error);
            }
            return result;
          });
          return { ...managed, exited: inspectedExit } as ManagedProcess;
        },
        cleanup: (containerName) => {
          try {
            execFileSync("docker", ["rm", "-f", containerName], {
              encoding: "utf8",
              timeout: 5_000,
              stdio: ["ignore", "pipe", "pipe"],
            });
          } catch {
            // Normal completion is inspected and cleaned up by the wrapper.
          }
        },
      });

      const dockerOutcome = await gatewayHost.run({
        worktreeRoot,
        argv: ["node", "-e", CONTAINER_PROBE_SCRIPT],
        networkPolicy: "DENY",
        timeoutMs: 45_000,
        maxOutputChars: 100_000,
        secretFiles: [containerSecretFile("LLM_API_KEY", VENDOR_KEY)],
        env: { LLM_MODEL: "p151b-ipc-probe" },
      });

      const resultLine = dockerOutcome.stdout
        .split(/\r?\n/)
        .find((line) => line.includes(RESULT_PREFIX));
      let containerResult: ContainerProbeResult | undefined;
      if (resultLine) {
        const offset = resultLine.indexOf(RESULT_PREFIX);
        containerResult = JSON.parse(
          resultLine.slice(offset + RESULT_PREFIX.length),
        ) as ContainerProbeResult;
      }

      const inspect = dockerRecord.inspection;
      const mockSnapshot = gateway.getWitnessSnapshot();
      const pythonOk = containerResult?.python_echo?.status === 200;
      const nodeOk = containerResult?.node_echo?.status === 200;
      const gatewayAllowOk = containerResult?.gateway_allow?.status === 200;
      const gatewayDenyOk =
        containerResult?.gateway_deny?.status === 403 &&
        containerResult.gateway_deny.body?.includes(
          "E_MODEL_GATEWAY_TARGET_DENIED",
        ) === true;

      let comparison = "MIXED_OR_UNCLASSIFIED";
      if (pythonOk && !nodeOk && !gatewayAllowOk) {
        comparison = "PYTHON_AF_UNIX_OK_NODE_HTTP_UNIX_UNAVAILABLE";
      } else if (!pythonOk && !nodeOk && !gatewayAllowOk) {
        comparison = "UNIX_SOCKET_MOUNT_OR_PERMISSION_FAILURE";
      } else if (pythonOk && nodeOk && !gatewayAllowOk) {
        comparison = "NODE_UNIX_HTTP_OK_MODEL_GATEWAY_PATH_FAILED";
      } else if (pythonOk && nodeOk && gatewayAllowOk && gatewayDenyOk) {
        comparison = "PYTHON_NODE_AND_MODEL_GATEWAY_UNIX_OK";
      }

      evidence["docker"] = {
        run_exit_code: dockerOutcome.exitCode,
        run_via: dockerOutcome.via,
        network_mode: inspect?.network_mode ?? null,
        container_state: inspect?.state ?? null,
        container_exit_code: inspect?.exit_code ?? null,
        gateway_socket_mount_present:
          inspect?.gateway_socket_mount_present ?? false,
        mounts: inspect?.mounts ?? [],
        docker_run_argv_contains_vendor_key: dockerRecord.argv_has_vendor_key,
        inspect_error: dockerRecord.inspect_error ?? null,
        cleanup_error: dockerRecord.cleanup_error ?? null,
      };
      evidence["results"] = {
        gateway_allow: containerResult?.gateway_allow ?? null,
        gateway_deny: containerResult?.gateway_deny ?? null,
        python_af_unix_http: containerResult?.python_echo ?? null,
        node_af_unix_http: containerResult?.node_echo ?? null,
        comparison,
        container_env: {
          keys: inspect?.env_keys ?? [],
          vendor_secret_present_in_config:
            inspect?.vendor_secret_env_present ?? null,
          llm_api_key_present_in_process:
            containerResult?.container_env?.llm_api_key_present ?? null,
          llm_api_key_file_present_in_process:
            containerResult?.container_env?.llm_api_key_file_present ?? null,
          secret_file_exists_in_container:
            containerResult?.container_env?.secret_file_exists ?? null,
          socket_env: containerResult?.container_env?.socket_env ?? null,
          llm_base_url: containerResult?.container_env?.llm_base_url ?? null,
        },
        mock_upstream: {
          request_count: upstream.requests.length,
          authorization_header_seen: upstream.requests.some(
            (request) => request.authorization_present,
          ),
          secret_value_recorded: false,
        },
        model_gateway_witness: mockSnapshot,
      };

      const checks = {
        docker_exit_ok:
          dockerOutcome.via === "exit" && dockerOutcome.exitCode === 0,
        network_mode_none: inspect?.network_mode === "none",
        gateway_unix_bind_mount_present:
          inspect?.gateway_socket_mount_present === true,
        no_vendor_secret_in_container_env:
          inspect?.vendor_secret_env_present === false &&
          containerResult?.container_env?.llm_api_key_present === false &&
          containerResult?.container_env?.llm_api_key_file_present === false &&
          containerResult?.container_env?.secret_file_exists === false,
        no_vendor_secret_in_docker_argv:
          dockerRecord.argv_has_vendor_key === false,
        socket_env_injected:
          containerResult?.container_env?.socket_env ===
          MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
        llm_base_url_injected:
          containerResult?.container_env?.llm_base_url ===
          "http://model-gateway/",
        gateway_allow_200: gatewayAllowOk,
        gateway_deny_403: gatewayDenyOk,
        python_af_unix_200: pythonOk,
        node_af_unix_200: nodeOk,
        mock_upstream_called_once:
          upstream.requests.length === 1 &&
          upstream.requests[0]?.authorization_present === true,
        witness_allow_deny_counts:
          mockSnapshot.egress_allow_count === 1 &&
          mockSnapshot.egress_deny_count === 1 &&
          mockSnapshot.network_mode_effective === "none",
      };
      evidence["checks"] = checks;
      const passed = Object.values(checks).every((value) => value === true);
      evidence["status"] = passed ? "PASS" : "FAIL";
      publishEvidence(evidence);

      if (!passed) {
        throw new Error(
          "P1.51b IPC assertions failed; comparison=" + comparison,
        );
      }
    } catch (error) {
      evidence["status"] = "FAIL";
      evidence["failure"] =
        error instanceof Error ? error.message : String(error);
      evidence["docker_run"] = dockerRecord;
      publishEvidence(evidence);
      throw error;
    } finally {
      if (gateway) await gateway.stop().catch(() => undefined);
      await closeHttpServer(nodeEchoServer);
      await stopPythonServer(pythonServer);
      if (upstream) await closeHttpServer(upstream.server);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
