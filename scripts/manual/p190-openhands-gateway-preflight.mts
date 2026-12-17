/**
 * TASK-P1.90 fixed-image mock-only preflight.
 *
 * Runs only the pinned OpenHands image with Docker NetworkMode=none. The only
 * upstream is a test-only ModelGatewayProxy child which returns a synthetic
 * OpenAI-compatible completion. No provider endpoint or credential is used.
 *
 * Run: npx tsx scripts/manual/p190-openhands-gateway-preflight.mts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ModelGatewayChildHost,
  probeModelGatewaySocket,
} from "../../daemon/worker/cli-host/model-gateway-child-host";
import {
  P190_CONTAINER_SENTINEL,
  P190_EXPECTED_TEXT,
  P190_HOST_GATEWAY_KEY,
} from "./p190-openhands-gateway-child.mts";

export const P190_IMAGE =
  "ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6";
export const P190_ALLOWLIST = ["api.openai.com"] as const;
export const P190_BRIDGE_PORT = 43123;
export const P190_MODEL = "openai/p190-mock-model";
const P190_TASK =
  "Reply with exactly P190_GATEWAY_PREFLIGHT_OK. Do not call tools, inspect files, or make changes.";
const MAX_BUFFER = 8 * 1024 * 1024;

export interface OpenHandsCliCapabilities {
  hasTask: boolean;
  hasHeadless: boolean;
  hasOverrideWithEnvs: boolean;
  configFileFlag: "--config-file" | "-c" | null;
  hasDirectory: boolean;
  hasIterations: boolean;
  hasBudget: boolean;
  hasJson: boolean;
}

export interface OpenHandsCliPlan {
  args: string[];
  envMode: "override-with-envs" | "config-file";
  capabilities: OpenHandsCliCapabilities;
}

export function parseOpenHandsCliCapabilities(helpText: string): OpenHandsCliCapabilities {
  const hasTask = /(?:^|\n)\s*-t(?:,|\s)/m.test(helpText) || /--task\b/.test(helpText);
  const configFileFlag: OpenHandsCliCapabilities["configFileFlag"] =
    /--config-file\b/.test(helpText)
      ? "--config-file"
      : /(?:^|\n)\s*-c(?:,|\s).*?(?:config|file)/im.test(helpText)
        ? "-c"
        : null;
  return {
    hasTask,
    hasHeadless: /--headless\b/.test(helpText),
    hasOverrideWithEnvs: /--override-with-envs\b/.test(helpText),
    configFileFlag,
    hasDirectory: /(?:^|\n)\s*-d(?:,|\s)/m.test(helpText) || /--(?:directory|workdir)\b/.test(helpText),
    hasIterations: /(?:^|\n)\s*-i(?:,|\s)/m.test(helpText) || /--max-iterations\b/.test(helpText),
    hasBudget: /(?:^|\n)\s*-b(?:,|\s)/m.test(helpText) || /--max-budget-per-task\b/.test(helpText),
    hasJson: /--json\b/.test(helpText),
  };
}

export function buildOpenHandsCliPlan(helpText: string, configPath: string): OpenHandsCliPlan {
  const capabilities = parseOpenHandsCliCapabilities(helpText);
  if (!capabilities.hasTask) {
    throw new Error("Pinned OpenHands CLI help does not expose the required -t/--task option");
  }
  const args = ["-m", "openhands.core.main"];
  if (capabilities.hasHeadless) args.push("--headless");
  if (capabilities.configFileFlag) args.push(capabilities.configFileFlag, configPath);
  if (capabilities.hasOverrideWithEnvs) args.push("--override-with-envs");
  args.push("-t", P190_TASK);
  if (capabilities.hasDirectory) args.push("-d", "/work");
  if (capabilities.hasIterations) args.push("-i", "1");
  if (capabilities.hasBudget) args.push("-b", "0.05");
  if (capabilities.hasJson) args.push("--json");
  return {
    args,
    envMode: capabilities.hasOverrideWithEnvs ? "override-with-envs" : "config-file",
    capabilities,
  };
}

function run(
  executable: string,
  args: string[],
  options: { timeout?: number; cwd?: string } = {},
): { status: number; stdout: string; stderr: string } {
  const result = spawnSync(executable, args, {
    encoding: "utf8",
    timeout: options.timeout ?? 60_000,
    maxBuffer: MAX_BUFFER,
    cwd: options.cwd,
    windowsHide: true,
  });
  if (result.error) {
    throw new Error(`${executable} failed to start: ${result.error.message}`);
  }
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function requiredDocker(): void {
  const version = run("docker", ["version", "--format", "{{.Client.Version}}"]);
  if (version.status !== 0 || version.stdout.trim().length === 0) {
    throw new Error("Docker CLI is unavailable");
  }
  const info = run("docker", ["info", "--format", "{{.ServerVersion}}"], { timeout: 20_000 });
  if (info.status !== 0 || info.stdout.trim().length === 0) {
    throw new Error("Docker Engine/Desktop is not reachable; preflight must stop");
  }
}

function ensurePinnedImage(): string {
  let inspect = run("docker", ["image", "inspect", "--format", "{{.Os}}/{{.Architecture}}", P190_IMAGE], { timeout: 30_000 });
  if (inspect.status !== 0) {
    const pulled = run("docker", ["pull", "--platform", "linux/arm64", P190_IMAGE], { timeout: 600_000 });
    if (pulled.status !== 0) throw new Error("Pinned OpenHands image pull failed");
    inspect = run("docker", ["image", "inspect", "--format", "{{.Os}}/{{.Architecture}}", P190_IMAGE]);
  }
  if (inspect.status !== 0 || inspect.stdout.trim() !== "linux/arm64") {
    throw new Error(`Pinned image is not linux/arm64: ${inspect.stdout.trim() || "inspect failed"}`);
  }
  return inspect.stdout.trim();
}

function shellQuote(value: string): string {
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

function makeTcpToUdsBridge(): string {
  return String.raw`#!/usr/bin/env python3
import select
import socket
import sys
import threading

uds_path = sys.argv[1]
port = int(sys.argv[2])

def relay(client):
    upstream = None
    try:
        upstream = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        upstream.settimeout(5)
        upstream.connect(uds_path)
        upstream.settimeout(None)
        peers = [client, upstream]
        while True:
            readable, _, _ = select.select(peers, [], [], 30)
            if not readable:
                continue
            for source in readable:
                data = source.recv(65536)
                if not data:
                    return
                destination = upstream if source is client else client
                destination.sendall(data)
    except OSError:
        return
    finally:
        try: client.close()
        except OSError: pass
        if upstream is not None:
            try: upstream.close()
            except OSError: pass

server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("127.0.0.1", port))
server.listen(16)
while True:
    client, _ = server.accept()
    threading.Thread(target=relay, args=(client,), daemon=True).start()
`;
}

function makeOpenHandsConfig(baseUrl: string, model: string, apiKey: string): string {
  return [
    "[core]",
    'runtime = "local"',
    'workspace_base = "/work"',
    "",
    "[llm]",
    `model = "${model}"`,
    `api_key = "${apiKey}"`,
    `base_url = "${baseUrl}"`,
    "temperature = 0",
    "num_retries = 0",
    "timeout = 20",
    "",
  ].join("\n");
}

function makeRunnerScript(plan: OpenHandsCliPlan): string {
  const command = [
    "python",
    ...plan.args.map(shellQuote),
  ].join(" ");
  return [
    "#!/bin/sh",
    "set -eu",
    "python /run/p190/tcp-uds-bridge.py /run/model-gateway/sock " + String(P190_BRIDGE_PORT) + " >/tmp/p190-bridge.log 2>&1 &",
    "bridge_pid=$!",
    `trap 'kill "$bridge_pid" 2>/dev/null || true' EXIT HUP INT TERM`,
    "python -c " + shellQuote(
      "import socket,time,sys; p=" + P190_BRIDGE_PORT +
      "; end=time.time()+5; s=None\nwhile time.time()<end:\n try: s=socket.create_connection(('127.0.0.1',p),.2); break\n except OSError: time.sleep(.05)\nif s is None: sys.exit('P190 TCP bridge did not start')\ns.close()"
    ),
    command,
    "",
  ].join("\n");
}

interface DockerInspect {
  HostConfig?: { NetworkMode?: string };
  Config?: { Env?: string[]; Cmd?: unknown; Entrypoint?: unknown };
  Mounts?: Array<{ Destination?: string; RW?: boolean }>;
}

interface ContainerRun {
  name: string;
  result: { status: number; stdout: string; stderr: string };
  inspect: DockerInspect | null;
}

function inspectContainer(name: string): DockerInspect | null {
  const result = run("docker", ["inspect", name], { timeout: 20_000 });
  if (result.status !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout) as DockerInspect[];
    return parsed[0] ?? null;
  } catch {
    return null;
  }
}

function runContainer(options: {
  name: string;
  image: string;
  workDir: string;
  bridgePath: string;
  runnerPath: string;
  socketPath?: string;
  env: string[];
}): ContainerRun {
  const args = [
    "run",
    "--name", options.name,
    "--platform", "linux/arm64",
    "--network", "none",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--pids-limit", "256",
    "--workdir", "/work",
    "-v", `${options.workDir}:/work`,
    "-v", `${options.bridgePath}:/run/p190/tcp-uds-bridge.py:ro`,
    "-v", `${options.runnerPath}:/run/p190/run.sh:ro`,
    ...options.env.flatMap((value) => ["-e", value]),
  ];
  if (options.socketPath) {
    args.push("-v", `${options.socketPath}:/run/model-gateway/sock`);
  }
  args.push("--entrypoint", "/bin/sh", options.image, "/run/p190/run.sh");
  const result = run("docker", args, { timeout: 240_000 });
  const inspect = inspectContainer(options.name);
  return { name: options.name, result, inspect };
}

function containerFacts(inspect: DockerInspect | null): {
  networkModeNone: boolean;
  hostGatewayKeyAbsent: boolean;
  secretMountAbsent: boolean;
  socketMountPresent: boolean;
  containerSentinelEnvPresent: boolean;
} {
  if (!inspect) {
    return {
      networkModeNone: false,
      hostGatewayKeyAbsent: false,
      secretMountAbsent: false,
      socketMountPresent: false,
      containerSentinelEnvPresent: false,
    };
  }
  const env = (inspect.Config?.Env ?? []) as string[];
  const mounts = (inspect.Mounts ?? []) as Array<{ Destination?: string; RW?: boolean }>;
  const allConfig = JSON.stringify({
    cmd: inspect.Config?.Cmd,
    entrypoint: inspect.Config?.Entrypoint,
    env,
    mounts,
  });
  return {
    networkModeNone: inspect.HostConfig?.NetworkMode === "none",
    hostGatewayKeyAbsent: !allConfig.includes(P190_HOST_GATEWAY_KEY),
    secretMountAbsent: !mounts.some((mount) => (mount.Destination ?? "").startsWith("/run/secrets")),
    socketMountPresent: mounts.some((mount) => mount.Destination === "/run/model-gateway/sock"),
    containerSentinelEnvPresent: env.some((entry) => entry.includes(P190_CONTAINER_SENTINEL)),
  };
}

function readObservation(filePath: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function requestOverUnixSocket(socketPath: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        socketPath,
        path: "/v1/models",
        method: "GET",
        headers: {
          host: "model-gateway",
          "x-stagent-upstream-host": host,
        },
      },
      (response) => {
        response.resume();
        response.once("end", () => resolve(response.statusCode ?? 0));
      },
    );
    request.once("error", reject);
    request.end();
  });
}

async function waitForChildExit(host: ModelGatewayChildHost, timeoutMs = 5_000): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (host.state === "exited") return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return host.state === "exited";
}

function scrub(value: string): string {
  return value
    .split(P190_HOST_GATEWAY_KEY).join("[HOST_MOCK_KEY]")
    .split(P190_CONTAINER_SENTINEL).join("[CONTAINER_SENTINEL]");
}

function removeContainer(name: string): void {
  run("docker", ["rm", "-f", name], { timeout: 20_000 });
}

async function main(): Promise<void> {
  requiredDocker();
  const imagePlatform = ensurePinnedImage();
  const versionProbe = run("docker", [
    "run", "--rm", "--platform", "linux/arm64", "--network", "none",
    "--entrypoint", "python", P190_IMAGE, "-c",
    "import openhands,sys; print('openhands=' + str(getattr(openhands,'__version__','unknown'))); print('python=' + sys.version.split()[0])",
  ]);
  if (versionProbe.status !== 0 || !versionProbe.stdout.includes("0.59.0")) {
    throw new Error("Pinned image did not report the expected OpenHands 0.59.0 runtime");
  }
  const helpProbe = run("docker", [
    "run", "--rm", "--platform", "linux/arm64", "--network", "none",
    "--entrypoint", "python", P190_IMAGE, "-m", "openhands.core.main", "--help",
  ]);
  if (helpProbe.status !== 0) throw new Error("Pinned OpenHands headless CLI --help failed");
  const tempRoot = fs.mkdtempSync(path.join("/tmp", "p190-"));
  const names: string[] = [];
  let gateway: ModelGatewayChildHost | undefined;
  try {
    const socketPath = path.join(tempRoot, "gw.sock");
    const observationPath = path.join(tempRoot, "gateway-observation.json");
    const bridgePath = path.join(tempRoot, "tcp-uds-bridge.py");
    const runnerPath = path.join(tempRoot, "run-openhands.sh");
    const workDir = path.join(tempRoot, "work");
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(bridgePath, makeTcpToUdsBridge(), { mode: 0o600 });

    const plan = buildOpenHandsCliPlan(helpProbe.stdout, "/work/config.toml");
    const gatewayBaseUrl = `http://127.0.0.1:${P190_BRIDGE_PORT}/v1`;
    const configBaseUrl = plan.envMode === "override-with-envs"
      ? "http://127.0.0.1:1/v1"
      : gatewayBaseUrl;
    const configModel = "openai/p190-config-model";
    fs.writeFileSync(
      path.join(workDir, "config.toml"),
      makeOpenHandsConfig(configBaseUrl, configModel, P190_CONTAINER_SENTINEL),
      { mode: 0o600 },
    );
    fs.writeFileSync(runnerPath, makeRunnerScript(plan), { mode: 0o700 });

    gateway = new ModelGatewayChildHost({
      socketPath,
      apiKey: P190_HOST_GATEWAY_KEY,
      allowlist: [...P190_ALLOWLIST],
      defaultUpstreamHost: "api.openai.com",
      upstream: { kind: "inline-mock", marker: "p190" },
      entryPath: path.join(path.dirname(fileURLToPath(import.meta.url)), "p190-openhands-gateway-child.mts"),
      packageRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
      env: {
        PATH: process.env["PATH"] ?? "/usr/bin:/bin",
        TMPDIR: tempRoot,
        P190_OBSERVATION_FILE: observationPath,
      },
      startTimeoutMs: 15_000,
    });
    await gateway.start();
    fs.chmodSync(socketPath, 0o666);

    const containerName = `p190-openhands-${process.pid}`;
    names.push(containerName);
    const env = plan.envMode === "override-with-envs"
      ? [
          `LLM_MODEL=${P190_MODEL}`,
          `LLM_BASE_URL=${gatewayBaseUrl}`,
          `LLM_API_KEY=${P190_CONTAINER_SENTINEL}`,
        ]
      : [];
    const actual = runContainer({
      name: containerName,
      image: P190_IMAGE,
      workDir,
      bridgePath,
      runnerPath,
      socketPath,
      env,
    });
    const facts = containerFacts(actual.inspect);
    const observation = readObservation(observationPath);
    const clientRequestPassed =
      observation !== null &&
      Number(observation["request_count"]) >= 1 &&
      String(observation["path"]).endsWith("/chat/completions") &&
      observation["host_key_forwarded"] === true &&
      observation["container_sentinel_forwarded"] === false &&
      observation["model"] === (plan.envMode === "override-with-envs" ? P190_MODEL : configModel);
    const logsContainSentinel =
      actual.result.stdout.includes(P190_CONTAINER_SENTINEL) ||
      actual.result.stderr.includes(P190_CONTAINER_SENTINEL);

    let denyStatus = 0;
    if (gateway.state === "ready") {
      denyStatus = await requestOverUnixSocket(socketPath, "evil.example.com");
    }
    const pid = gateway.pid;
    if (pid !== undefined) process.kill(pid, "SIGKILL");
    const childExitedUnexpectedly = await waitForChildExit(gateway);
    const socketClosed = !(await probeModelGatewaySocket(socketPath, 300));

    const noGatewayName = `p190-no-gateway-${process.pid}`;
    names.push(noGatewayName);
    const noGateway = runContainer({
      name: noGatewayName,
      image: P190_IMAGE,
      workDir,
      bridgePath,
      runnerPath,
      env,
    });
    const noGatewayBlocked = noGateway.result.status !== 0;
    const noGatewayFacts = containerFacts(noGateway.inspect);

    const networkProbe = run("docker", [
      "run", "--rm", "--platform", "linux/arm64", "--network", "none",
      "--entrypoint", "python", P190_IMAGE, "-c",
      "import socket,sys\ntry:\n socket.create_connection(('1.1.1.1',443),2)\nexcept OSError:\n print('NETWORK_BLOCKED'); sys.exit(0)\nprint('NETWORK_ALLOWED'); sys.exit(9)",
    ]);
    const networkDenied = networkProbe.status === 0 && networkProbe.stdout.includes("NETWORK_BLOCKED");

    const result = {
      image: P190_IMAGE,
      image_platform: imagePlatform,
      runtime: versionProbe.stdout.trim().split("\n"),
      cli: {
        override_with_envs_supported: plan.capabilities.hasOverrideWithEnvs,
        config_file_flag: plan.capabilities.configFileFlag,
        headless_flag: plan.capabilities.hasHeadless,
        environment_mode_used: plan.envMode,
      },
      actual_openhands_client_request: {
        passed: clientRequestPassed,
        path: observation?.["path"] ?? null,
        model: observation?.["model"] ?? null,
        host_gateway_key_forwarded: observation?.["host_key_forwarded"] === true,
        container_sentinel_forwarded: observation?.["container_sentinel_forwarded"] === true,
        response_marker_seen_in_output: actual.result.stdout.includes(P190_EXPECTED_TEXT),
        container_sentinel_in_logs: logsContainSentinel,
        exit_code: actual.result.status,
      },
      isolation: {
        docker_network_mode_none: facts.networkModeNone,
        host_gateway_key_absent_from_container_config: facts.hostGatewayKeyAbsent,
        secret_mount_absent: facts.secretMountAbsent,
        gateway_socket_mount_present: facts.socketMountPresent,
        container_sentinel_present_as_test_input: facts.containerSentinelEnvPresent,
        allowlist_deny_status: denyStatus,
        gateway_child_unexpected_exit: childExitedUnexpectedly && gateway.getExitInfo()?.unexpected === true,
        socket_unreachable_after_child_exit: socketClosed,
        no_gateway_client_blocked: noGatewayBlocked,
        no_gateway_network_mode_none: noGatewayFacts.networkModeNone,
        no_gateway_socket_mount_absent: !noGatewayFacts.socketMountPresent,
        no_egress_probe_blocked: networkDenied,
      },
      evidence_class: "agent-run script output; requires human review and Mac Docker reproduction",
    };
    const finalPass =
      clientRequestPassed &&
      facts.networkModeNone &&
      facts.hostGatewayKeyAbsent &&
      facts.secretMountAbsent &&
      facts.socketMountPresent &&
      !logsContainSentinel &&
      denyStatus === 403 &&
      childExitedUnexpectedly &&
      socketClosed &&
      noGatewayBlocked &&
      noGatewayFacts.networkModeNone &&
      !noGatewayFacts.socketMountPresent &&
      networkDenied;
    process.stdout.write(`${JSON.stringify({ ...result, overall_pass: finalPass }, null, 2)}\n`);
    if (!finalPass) process.exitCode = 1;
  } finally {
    for (const name of names) removeContainer(name);
    if (gateway && gateway.state !== "exited") await gateway.stop();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === path.resolve(fileURLToPath(import.meta.url))) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "unknown preflight failure";
    process.stderr.write(`P190_PREFLIGHT_BLOCKED: ${scrub(message)}\n`);
    process.exitCode = 1;
  });
}
