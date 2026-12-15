import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildOpenHandsCliPlan,
  parseOpenHandsCliCapabilities,
  P190_IMAGE,
  P190_MODEL,
} from "../../scripts/manual/p190-openhands-gateway-preflight.mts";
import {
  createP190MockForward,
  P190_CONTAINER_SENTINEL,
  P190_EXPECTED_TEXT,
  P190_HOST_GATEWAY_KEY,
} from "../../scripts/manual/p190-openhands-gateway-child.mts";

const TEMP_DIRS: string[] = [];
afterEach(() => {
  while (TEMP_DIRS.length > 0) {
    const item = TEMP_DIRS.pop();
    if (item) fs.rmSync(item, { recursive: true, force: true });
  }
});

function tempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p190-unit-"));
  TEMP_DIRS.push(dir);
  return path.join(dir, "observation.json");
}

const PINNED_HELP = `
Usage: python -m openhands.core.main [OPTIONS]
  -t, --task TEXT
  -d, --directory PATH
  -i, --max-iterations INTEGER
  -b, --max-budget-per-task FLOAT
  -c, --config-file PATH
  --headless
  --override-with-envs
  --json
`;

describe("TASK-P1.90 mock-only preflight", () => {
  it("pins the exact OpenHands image digest rather than a mutable tag", () => {
    expect(P190_IMAGE).toMatch(
      /^ghcr\.io\/all-hands-ai\/openhands@sha256:[0-9a-f]{64}$/,
    );
  });

  it("detects the exact CLI flags from the pinned image help output", () => {
    expect(parseOpenHandsCliCapabilities(PINNED_HELP)).toEqual({
      hasTask: true,
      hasHeadless: true,
      hasOverrideWithEnvs: true,
      configFileFlag: "--config-file",
      hasDirectory: true,
      hasIterations: true,
      hasBudget: true,
      hasJson: true,
    });
  });

  it("does not infer env override support from newer CLI documentation", () => {
    const legacyHelp = [
      "Usage: python -m openhands.core.main",
      "  -t TEXT",
      "  -d PATH",
      "  -c PATH (config file)",
    ].join("\n");
    const capabilities = parseOpenHandsCliCapabilities(legacyHelp);
    expect(capabilities.hasOverrideWithEnvs).toBe(false);
    const plan = buildOpenHandsCliPlan(legacyHelp, "/work/config.toml");
    expect(plan.envMode).toBe("config-file");
    expect(plan.args).not.toContain("--override-with-envs");
    expect(plan.args).toContain("/work/config.toml");
  });

  it("builds the env-override invocation only when the exact image help advertises it", () => {
    const plan = buildOpenHandsCliPlan(PINNED_HELP, "/work/config.toml");
    expect(plan.envMode).toBe("override-with-envs");
    expect(plan.args).toContain("--override-with-envs");
    expect(plan.args).toContain("-t");
    expect(plan.args).toContain("-d");
    expect(plan.args).toContain("/work/config.toml");
    expect(plan.args).not.toContain(P190_MODEL); // Model selection is supplied via the selected env/config channel.
  });

  it("mocks a valid OpenAI-compatible chat completion and records only booleans", async () => {
    const observationPath = tempFile();
    const forward = createP190MockForward({ observationPath });
    const result = await forward(
      {
        protocol: "http",
        hostname: "api.openai.com",
        path: "/v1/chat/completions",
        method: "POST",
        headers: {
          authorization: `Bearer ${P190_HOST_GATEWAY_KEY}`,
          "content-type": "application/json",
        },
      },
      Buffer.from(
        JSON.stringify({
          model: P190_MODEL,
          messages: [
            { role: "user", content: "Say P190_GATEWAY_PREFLIGHT_OK" },
          ],
          stream: false,
        }),
      ),
    );
    expect(result.statusCode).toBe(200);
    expect(result.headers["content-type"]).toBe("application/json");
    const completion = JSON.parse(result.body.toString("utf8"));
    expect(completion.object).toBe("chat.completion");
    expect(completion.choices[0].message.content).toBe(P190_EXPECTED_TEXT);

    const observation = JSON.parse(fs.readFileSync(observationPath, "utf8"));
    expect(observation).toMatchObject({
      request_count: 1,
      method: "POST",
      path: "/v1/chat/completions",
      hostname: "api.openai.com",
      model: P190_MODEL,
      messages_count: 1,
      host_key_forwarded: true,
      container_sentinel_forwarded: false,
      authorization_scheme: "Bearer",
    });
    expect(fs.readFileSync(observationPath, "utf8")).not.toContain(
      P190_HOST_GATEWAY_KEY,
    );
    expect(fs.readFileSync(observationPath, "utf8")).not.toContain(
      P190_CONTAINER_SENTINEL,
    );
  });

  it("supports the LiteLLM streaming response shape without leaking credentials", async () => {
    const observationPath = tempFile();
    const forward = createP190MockForward({ observationPath });
    const result = await forward(
      {
        protocol: "http",
        hostname: "api.openai.com",
        path: "/v1/chat/completions",
        method: "POST",
        headers: { authorization: `Bearer ${P190_HOST_GATEWAY_KEY}` },
      },
      Buffer.from(
        JSON.stringify({
          model: P190_MODEL,
          messages: [{ role: "user", content: "hello" }],
          stream: true,
        }),
      ),
    );
    const payload = result.body.toString("utf8");
    expect(result.headers["content-type"]).toBe("text/event-stream");
    expect(payload).toContain("data: ");
    expect(payload).toContain(P190_EXPECTED_TEXT);
    expect(payload).toContain("data: [DONE]");
  });

  it("detects a forwarded container sentinel in non-Authorization headers", async () => {
    const observationPath = tempFile();
    const forward = createP190MockForward({ observationPath });
    await forward(
      {
        protocol: "http",
        hostname: "api.openai.com",
        path: "/v1/chat/completions",
        method: "POST",
        headers: {
          authorization: `Bearer ${P190_HOST_GATEWAY_KEY}`,
          "x-api-key": P190_CONTAINER_SENTINEL,
        },
      },
      Buffer.from(JSON.stringify({ model: P190_MODEL, messages: [] })),
    );
    const observation = JSON.parse(fs.readFileSync(observationPath, "utf8"));
    expect(observation.container_sentinel_forwarded).toBe(true);
  });

  it("does not embed the host mock key in the OpenHands CLI argument plan", () => {
    const plan = buildOpenHandsCliPlan(PINNED_HELP, "/work/config.toml");
    expect(JSON.stringify(plan.args)).not.toContain(P190_HOST_GATEWAY_KEY);
    expect(JSON.stringify(plan.args)).not.toContain(P190_CONTAINER_SENTINEL);
  });
  it("keeps the preflight report open until fixed-image evidence is recorded", () => {
    const reportPath = path.resolve(
      process.cwd(),
      "docs/ledger/p1-90-openhands-model-gateway-preflight.md",
    );
    const report = fs.readFileSync(reportPath, "utf8");

    expect(report).toContain("`IN_PROGRESS`");
    for (const acceptanceId of [
      "P190-A",
      "P190-B",
      "P190-C",
      "P190-D",
      "P190-E",
    ]) {
      expect(report).toContain(`**${acceptanceId} — OPEN**`);
    }
    expect(report).toContain("本轮不创建或授权 P1.91");
    expect(report).toContain("文件范围尚未冻结");
    for (const candidatePath of [
      "daemon/worker/default-worker-registry.ts",
      "daemon/worker/cli-host/openhands-adapter.ts",
      "daemon/worker/cli-host/docker-container-host.ts",
      "daemon/worker/cli-host/model-gateway-child-host.ts",
      "daemon/worker/cli-host/model-gateway-child-entry.ts",
      "daemon/worker/cli-host/model-gateway-proxy.ts",
      "daemon/worker/worker-dispatch.ts",
      "daemon/server.ts",
      "daemon/worker/sandbox/container-host.ts",
      "tests/integration/p1-91-openhands-model-gateway.test.ts",
    ]) {
      expect(report).toContain(candidatePath);
    }
  });

});
