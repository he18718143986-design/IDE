/**
 * OpenHands MODEL_GATEWAY loopback-to-Unix bridge tests.
 *
 * The relay is exercised as the exact Python bootstrap embedded in the
 * container argv, with a mock HTTP upstream listening on a Unix socket.
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ContainerHostPort } from "../../daemon/worker/sandbox/container-host";
import type { AdapterTaskInput } from "../../daemon/worker/worker-adapter.interface";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import { OPENHANDS_WORKER_ADAPTER_ID } from "../../daemon/worker/default-worker-registry";
import {
  OPENHANDS_GATEWAY_BRIDGE_PYTHON,
  OpenHandsSandboxAdapter,
} from "../../daemon/worker/cli-host/openhands-adapter";

const SOCKET_ENV = "STAGENT_MODEL_GATEWAY_SOCKET";
const MOCK_SECRET = "mock-vendor-secret-never-forward";

function makeHost(): ContainerHostPort {
  return {
    kind: "mock/docker",
    isAvailable: () => true,
    run: async () => ({
      exitCode: 0,
      stdout: "",
      stderr: "",
      via: "exit" as const,
      durationMs: 1,
    }),
  };
}

function makeTask(): AdapterTaskInput {
  const draft = createContractDraft({
    title: "OpenHands gateway bridge test",
    description: "Validate the model gateway Unix socket bridge",
    acceptanceCriteria: ["The bridge preserves adapter gateway configuration"],
    writablePaths: ["src/**"],
    workerSpec: {
      adapter_id: OPENHANDS_WORKER_ADAPTER_ID,
      control_mode: "SANDBOX_ENFORCED",
    },
  });
  const contract: SoftwareContract = softwareContractSchema.parse({
    ...draft,
    lifecycle_state: "EXECUTING",
    approval: {
      status: "APPROVED",
      approved_by: "gateway-bridge-test",
      approved_at: new Date().toISOString(),
    },
  });
  return {
    contract,
    contract_revision: contract.contract_revision,
    worktree_root: os.tmpdir(),
    system_prompt: "bridge test prompt",
    exposed_tools: [],
  };
}

async function reserveLoopbackPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("failed to reserve loopback test port");
  }
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

async function waitForLoopback(
  port: number,
  child: ChildProcess,
): Promise<void> {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        "bridge process exited early with code " + child.exitCode,
      );
    }
    const connected = await new Promise<boolean>((resolve) => {
      const socket = net.connect({ host: "127.0.0.1", port });
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
    });
    if (connected) return;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error("bridge did not open its loopback listener");
}

describe("OpenHands MODEL_GATEWAY bridge wiring", () => {
  const previousBaseUrl = process.env["LLM_BASE_URL"];
  const previousSocket = process.env[SOCKET_ENV];

  afterEach(() => {
    if (previousBaseUrl === undefined) delete process.env["LLM_BASE_URL"];
    else process.env["LLM_BASE_URL"] = previousBaseUrl;
    if (previousSocket === undefined) delete process.env[SOCKET_ENV];
    else process.env[SOCKET_ENV] = previousSocket;
  });

  it("injects the gateway URL and Python bridge command only when gateway is enabled", () => {
    process.env["LLM_BASE_URL"] = "http://vendor-endpoint.invalid/v1";
    const adapter = new OpenHandsSandboxAdapter({
      host: makeHost(),
      apiKey: () => MOCK_SECRET,
      modelGateway: {
        enabled: true,
        socketPath: "/run/model-gateway/sock",
        llmBaseUrl: "http://model-gateway/",
      },
    });
    const env = adapter.containerEnv();
    const argv = adapter.buildArgv(makeTask());

    expect(env["LLM_BASE_URL"]).toBe("http://model-gateway/");
    expect(env[SOCKET_ENV]).toBe("/run/model-gateway/sock");
    expect(argv.slice(0, 3)).toEqual([
      "python",
      "-c",
      OPENHANDS_GATEWAY_BRIDGE_PYTHON,
    ]);
    expect(argv[3]).toMatch(/^\d+$/);
    expect(argv.slice(4)).toEqual(["-t", "bridge test prompt", "-d", "/work"]);
    expect(adapter.secretFilesForKey(MOCK_SECRET)).toEqual([]);
    expect(
      JSON.stringify({
        env,
        argv,
        secretFiles: adapter.secretFilesForKey(MOCK_SECRET),
      }),
    ).not.toContain(MOCK_SECRET);
  });

  it("leaves the default OpenHands command and environment unchanged without gateway", () => {
    delete process.env["LLM_BASE_URL"];
    delete process.env[SOCKET_ENV];
    const adapter = new OpenHandsSandboxAdapter({ host: makeHost() });
    expect(adapter.buildArgv(makeTask())).toEqual([
      "python",
      "-m",
      "openhands.core.main",
      "-t",
      "bridge test prompt",
      "-d",
      "/work",
    ]);
    const env = adapter.containerEnv();
    expect(env["LLM_BASE_URL"]).toBeUndefined();
    expect(env[SOCKET_ENV]).toBeUndefined();
  });

  // Unix-domain socket filesystem paths are unavailable on the Windows runner;
  // the actual relay integration test runs on POSIX.
  it.skipIf(process.platform === "win32")(
    "relays an HTTP request over loopback TCP to the mounted Unix socket",
    async () => {
      const directory = fs.mkdtempSync(
        path.join(os.tmpdir(), "openhands-gw-bridge-"),
      );
      const socketPath = path.join(directory, "upstream.sock");
      const port = await reserveLoopbackPort();
      let child: ChildProcess | undefined;
      const upstream = http.createServer((request, response) => {
        const chunks: Buffer[] = [];
        request.on("data", (chunk: Buffer) => chunks.push(chunk));
        request.on("end", () => {
          response.writeHead(202, { "content-type": "application/json" });
          response.end(
            JSON.stringify({
              method: request.method,
              url: request.url,
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          );
        });
      });

      try {
        await new Promise<void>((resolve, reject) => {
          upstream.once("error", reject);
          upstream.listen(socketPath, () => resolve());
        });

        child = spawn(
          process.env["PYTHON"] ?? "python3",
          [
            "-c",
            OPENHANDS_GATEWAY_BRIDGE_PYTHON,
            String(port),
            "--bridge-only",
          ],
          {
            env: { ...process.env, [SOCKET_ENV]: socketPath },
            stdio: ["ignore", "ignore", "pipe"],
          },
        );
        let stderr = "";
        child.stderr?.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
        });
        const spawned = new Promise<void>((resolve, reject) => {
          child!.once("spawn", resolve);
          child!.once("error", reject);
        });
        await Promise.all([spawned, waitForLoopback(port, child)]).catch(
          (error) => {
            throw new Error(String(error) + "; bridge stderr: " + stderr);
          },
        );

        const sentBody = JSON.stringify({
          model: "mock-model",
          input: "hello",
        });
        const result = await new Promise<{ statusCode: number; body: string }>(
          (resolve, reject) => {
            const request = http.request(
              {
                host: "127.0.0.1",
                port,
                path: "/v1/chat/completions?bridge-test=1",
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  connection: "close",
                },
              },
              (response) => {
                const chunks: Buffer[] = [];
                response.on("data", (chunk: Buffer) => chunks.push(chunk));
                response.on("end", () =>
                  resolve({
                    statusCode: response.statusCode ?? 0,
                    body: Buffer.concat(chunks).toString("utf8"),
                  }),
                );
              },
            );
            request.once("error", reject);
            request.end(sentBody);
          },
        );

        expect(result.statusCode).toBe(202);
        expect(JSON.parse(result.body)).toEqual({
          method: "POST",
          url: "/v1/chat/completions?bridge-test=1",
          body: sentBody,
        });
      } finally {
        if (
          child &&
          child.pid !== undefined &&
          child.exitCode === null &&
          child.signalCode === null
        ) {
          child.kill("SIGTERM");
          await new Promise<void>((resolve) =>
            child!.once("exit", () => resolve()),
          );
        }
        await new Promise<void>((resolve) => upstream.close(() => resolve()));
        try {
          fs.unlinkSync(socketPath);
        } catch {
          // The mock HTTP server may already have removed its Unix socket.
        }
        fs.rmSync(directory, { recursive: true, force: true });
      }
    },
  );
});
