/**
 * TASK-P1.90 test-only Model Gateway child entry.
 *
 * This file is intentionally NOT the production child entry. It uses only a
 * fixed local mock completion and writes a secret-free observation record.
 * The host API key is supplied by ModelGatewayChildHost over stdin; it is
 * never written to argv, environment, logs, or the observation file.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ModelGatewayChildHost,
  MODEL_GATEWAY_CHILD_LINE,
  parseModelGatewayChildConfig,
} from "../../daemon/worker/cli-host/model-gateway-child-host";
import {
  ModelGatewayProxy,
  type ModelGatewayProxyOptions,
} from "../../daemon/worker/cli-host/model-gateway-proxy";

export const P190_HOST_GATEWAY_KEY = "P190_HOST_MOCK_GATEWAY_KEY_ONLY";
export const P190_CONTAINER_SENTINEL = "P190_CONTAINER_SENTINEL_NOT_A_PROVIDER_KEY";
export const P190_EXPECTED_TEXT = "P190_GATEWAY_PREFLIGHT_OK";

export interface P190GatewayObservation {
  request_count: number;
  method: string;
  path: string;
  hostname: string;
  model: string | null;
  messages_count: number;
  stream: boolean;
  host_key_forwarded: boolean;
  container_sentinel_forwarded: boolean;
  authorization_scheme: string | null;
}

function decodeBody(body: Buffer): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(body.toString("utf8"));
    return parsed !== null && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function headerValues(headers: ModelGatewayProxyOptions extends never ? never : Record<string, unknown>): string[] {
  const values: string[] = [];
  for (const value of Object.values(headers)) {
    if (Array.isArray(value)) values.push(...value.map(String));
    else if (value !== undefined && value !== null) values.push(String(value));
  }
  return values;
}

function writeObservation(filePath: string, observation: P190GatewayObservation): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, `${JSON.stringify(observation, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, filePath);
}

export function createP190MockForward(options: {
  observationPath: string;
  hostGatewayKey?: string;
  containerSentinel?: string;
}): NonNullable<ModelGatewayProxyOptions["forward"]> {
  const hostKey = options.hostGatewayKey ?? P190_HOST_GATEWAY_KEY;
  const containerSentinel = options.containerSentinel ?? P190_CONTAINER_SENTINEL;
  return async (request, body) => {
    const input = decodeBody(body);
    const headers = request.headers as Record<string, unknown>;
    const authorization = String(headers["authorization"] ?? "");
    const allValues = headerValues(headers);
    const prior: P190GatewayObservation | undefined = fs.existsSync(options.observationPath)
      ? JSON.parse(fs.readFileSync(options.observationPath, "utf8")) as P190GatewayObservation
      : undefined;
    const observation: P190GatewayObservation = {
      request_count: (prior?.request_count ?? 0) + 1,
      method: request.method,
      path: request.path,
      hostname: request.hostname,
      model: typeof input["model"] === "string" ? input["model"] : null,
      messages_count: Array.isArray(input["messages"]) ? input["messages"].length : 0,
      stream: input["stream"] === true,
      host_key_forwarded: authorization === `Bearer ${hostKey}`,
      container_sentinel_forwarded: allValues.some((value) => value.includes(containerSentinel)),
      authorization_scheme: authorization.startsWith("Bearer ") ? "Bearer" : authorization.length > 0 ? "other" : null,
    };
    writeObservation(options.observationPath, observation);

    const completion = {
      id: "chatcmpl-p190-mock",
      object: "chat.completion",
      created: 1_797_000_000,
      model: observation.model ?? "openai/p190-mock-model",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: P190_EXPECTED_TEXT },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 12, completion_tokens: 1, total_tokens: 13 },
    };
    if (observation.stream) {
      const chunk = {
        id: completion.id,
        object: "chat.completion.chunk",
        created: completion.created,
        model: completion.model,
        choices: [{ index: 0, delta: { role: "assistant", content: P190_EXPECTED_TEXT }, finish_reason: null }],
      };
      const finalChunk = {
        id: completion.id,
        object: "chat.completion.chunk",
        created: completion.created,
        model: completion.model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      };
      const payload = [
        `data: ${JSON.stringify(chunk)}\n\n`,
        `data: ${JSON.stringify(finalChunk)}\n\n`,
        "data: [DONE]\n\n",
      ].join("");
      return {
        statusCode: 200,
        headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
        body: Buffer.from(payload),
      };
    }
    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: Buffer.from(JSON.stringify(completion)),
    };
  };
}

async function readConfigLine(): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk: Buffer | string): void => {
      buffer += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      const newline = buffer.indexOf("\n");
      if (newline >= 0) {
        process.stdin.off("data", onData);
        resolve(buffer.slice(0, newline));
      }
    };
    const onEnd = (): void => reject(new Error("stdin closed before Gateway config"));
    process.stdin.on("data", onData);
    process.stdin.once("end", onEnd);
    process.stdin.resume();
  });
}

async function main(): Promise<void> {
  let config;
  try {
    config = parseModelGatewayChildConfig(await readConfigLine());
  } catch {
    process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.error} {"code":"E_P190_MOCK_CONFIG_INVALID"}\n`);
    process.exit(1);
  }

  if (config.upstream.kind !== "inline-mock") {
    process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.error} {"code":"E_P190_MOCK_UPSTREAM_REQUIRED"}\n`);
    process.exit(1);
  }
  const observationPath = process.env["P190_OBSERVATION_FILE"];
  if (!observationPath) {
    process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.error} {"code":"E_P190_OBSERVATION_PATH_REQUIRED"}\n`);
    process.exit(1);
  }

  const gateway = new ModelGatewayProxy({
    apiKey: config.apiKey,
    allowlist: config.allowlist,
    defaultUpstreamHost: config.defaultUpstreamHost ?? "api.openai.com",
    listen: { kind: "unix", socketPath: config.socketPath },
    upstreamProtocol: "http",
    authScheme: "Bearer",
    forward: createP190MockForward({ observationPath }),
  });

  try {
    const address = await gateway.start();
    process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.ready} ${JSON.stringify({ pid: process.pid, address })}\n`);
  } catch {
    process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.error} {"code":"E_P190_MOCK_GATEWAY_START_FAILED"}\n`);
    process.exit(1);
  }

  let stopping = false;
  const stop = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    try {
      process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.snapshot} ${JSON.stringify(gateway.getWitnessSnapshot())}\n`);
    } catch {
      // Do not emit error details or any credential material.
    }
    await gateway.stop();
    process.exit(0);
  };
  process.on("SIGTERM", () => void stop());
  process.on("SIGINT", () => void stop());
  process.stdin.on("end", () => void stop());
  process.stdin.on("close", () => void stop());
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === path.resolve(fileURLToPath(import.meta.url))) {
  void main().catch(() => {
    process.stdout.write(`${MODEL_GATEWAY_CHILD_LINE.error} {"code":"E_P190_MOCK_CHILD_FAILED"}\n`);
    process.exit(1);
  });
}
