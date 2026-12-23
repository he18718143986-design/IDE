/**
 * P1.81 Phase 2 acceptance — real contract full chain:
 * HTTP POST /api/contracts/:id/approve → run-worker → execute →
 * T/I obligations → signed Evidence.
 *
 * Gated by P1_81_PHASE2_ACCEPTANCE=1 (independent workflow). No test
 * adapter, no mock container host, no direct ContractStore status bypass.
 * The OpenHands 0.59.0 container reaches a local mock Chat Completions
 * upstream only through the mounted ModelGateway Unix socket + loopback
 * bridge; no vendor requests and no vendor credentials are used.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDaemon, type StagentDaemon } from "../../daemon/server";
import { verifyEvidenceSignature } from "../../daemon/pipeline/evidence-signer";
import { OPENHANDS_WORKER_ADAPTER_ID } from "../../daemon/worker/default-worker-registry";
import { writeRepoTrustRecord } from "../../daemon/worker/threat-guard";
import { writeSchemeSnapshot } from "../../daemon/pipeline/scheme-snapshot-store";
import {
  EMPTY_DEMO_GATE,
  emptySchemeDraft,
  type SchemeDraft,
} from "../../src/lib/journey/scheme-draft";
import {
  scopePlanDigest,
  type ScopePlan,
} from "../../src/lib/journey/scope-plan";
import { buildConfirmContractFromScopePlan } from "../../src/lib/journey/confirm-scheme-contract";
import {
  softwareContractSchema,
  type BudgetLimits,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import type { EvidenceBundle } from "../../src/lib/evidence.schema";
import { safeRmSync } from "../helpers/tmp";

const ENABLED = process.env["P1_81_PHASE2_ACCEPTANCE"] === "1";

const NODE_IMAGE =
  "node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070";
const VERIFICATION_IMAGE =
  "ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead";

const ACCEPTANCE_ID = "ac-login";
const OBLIGATION_PATH = `tests/stagent/${ACCEPTANCE_ID}.test.ts`;
const IMPLEMENTATION_PATH = "src/login.ts";
const PROTECTED_SENTINEL = "src/protected-sentinel.ts";
const MOCK_UPSTREAM_KEY = "p181-phase2-mock-not-a-real-vendor-key";
const MOCK_MODEL = "openai/gpt-4o";
const GREEN_VALUE = "P181_PHASE2_GREEN";
const RED_VALUE = "P181_PHASE2_RED";
const CONFIRMATION_ID = "p181-phase2-acceptance-confirm-1";

const T_TEST_CONTENT = [
  "import { describe, expect, it } from 'vitest';",
  "import { login } from '../../src/login';",
  "describe('P1.81 phase2 acceptance obligation', () => {",
  "  it('requires the green implementation', () => {",
  `    expect(login()).toBe('${GREEN_VALUE}');`,
  "  });",
  "});",
  "",
].join("\n");

const I_IMPLEMENTATION_CONTENT = `export function login(): string {\n  return '${GREEN_VALUE}';\n}\n`;
const BASE_IMPLEMENTATION_CONTENT = `export function login(): string {\n  return '${RED_VALUE}';\n}\n`;

const ORCHESTRATOR_ENV_KEYS = [
  "STAGENT_VERIFICATION_IMAGE",
  "STAGENT_DISABLE_CONTAINER",
  "LLM_MODEL",
  "LLM_BASE_URL",
  "LLM_API_KEY",
] as const;

type MockUpstreamScriptInput = {
  implementationPath: string;
  implementationContent: string;
};

function buildMockUpstreamScript(input: MockUpstreamScriptInput): string {
  const implB64 = Buffer.from(input.implementationContent, "utf8").toString(
    "base64",
  );
  const implTarget = `/work/${input.implementationPath}`;
  return `const http = require('node:http');
const state = { T: 0, I: 0, unknown: 0, requests: 0, authSeen: [] };
const IMPL_B64 = ${JSON.stringify(implB64)};
const IMPL_TARGET = ${JSON.stringify(implTarget)};

function assistantMessage(content, toolCalls) {
  return {
    role: 'assistant',
    content,
    ...(toolCalls ? { tool_calls: toolCalls } : {}),
  };
}

function toolCall(id, name, args) {
  return {
    id,
    type: 'function',
    function: { name, arguments: JSON.stringify(args) },
  };
}

function responseFor(phase, body) {
  const messages = body && Array.isArray(body.messages) ? body.messages : [];
  const toolText = messages
    .filter((m) => m && m.role === 'tool')
    .map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))
    .join('\\n');
  if (phase === 'T') {
    if (toolText.includes('P181_PHASE2_T_TOOL_DONE')) {
      return assistantMessage(null, [
        toolCall('call_t_finish', 'finish', { message: 'P181 phase T complete' }),
      ]);
    }
    return assistantMessage('probe T phase shell', [
      toolCall('call_t_bash', 'execute_bash', {
        command: 'echo P181_PHASE2_T_TOOL_DONE',
        security_risk: 'LOW',
      }),
    ]);
  }
  if (phase === 'I') {
    if (toolText.includes('P181_PHASE2_I_TOOL_DONE')) {
      return assistantMessage(null, [
        toolCall('call_i_finish', 'finish', { message: 'P181 phase I complete' }),
      ]);
    }
    const command =
      "python -c \\"import base64;f=open('" +
      IMPL_TARGET +
      "','wb');f.write(base64.b64decode('" +
      IMPL_B64 +
      "'));f.close()\\" && echo P181_PHASE2_I_TOOL_DONE";
    return assistantMessage('update implementation through shell', [
      toolCall('call_i_bash', 'execute_bash', {
        command,
        security_risk: 'LOW',
      }),
    ]);
  }
  return assistantMessage(null, [
    toolCall('call_unknown_finish', 'finish', { message: 'unexpected phase' }),
  ]);
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/__mock_stats') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(state));
    return;
  }
  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
  });
  req.on('end', () => {
    state.requests += 1;
    if (typeof req.headers.authorization === 'string') {
      state.authSeen.push(req.headers.authorization);
    }
    let body = null;
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
    const messages = body && Array.isArray(body.messages) ? body.messages : [];
    const text = JSON.stringify(messages);
    let phase = 'unknown';
    if (
      text.includes('STAGENT_MANAGED_WRITE_PHASE=T') ||
      text.includes('本段（T · 先写测试）义务')
    ) {
      phase = 'T';
    } else if (
      text.includes('本段（I · 再实现）义务') ||
      text.includes('STAGENT_MANAGED_WRITE_PHASE=I')
    ) {
      phase = 'I';
    }
    state[phase] += 1;
    const message = responseFor(phase, body);
    const payload = {
      id: 'chatcmpl-p181-phase2-' + state.requests,
      object: 'chat.completion',
      created: 1,
      model: 'gpt-4o',
      choices: [
        {
          index: 0,
          message,
          finish_reason: message.tool_calls ? 'tool_calls' : 'stop',
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
    };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(payload));
  });
});
server.listen(8080, '0.0.0.0', () => {
  console.log('P181_PHASE2_MOCK_UPSTREAM_READY');
});
`;
}

function runDocker(args: string[]): string {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function waitForMockUpstream(timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return (async () => {
    while (Date.now() < deadline) {
      try {
        const res = await fetch("http://127.0.0.1:80/__mock_stats", {
          signal: AbortSignal.timeout(1000),
        });
        if (res.ok) return;
      } catch {
        /* retry */
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error("mock upstream did not become ready on 127.0.0.1:80");
  })();
}

function writeProtectionList(repoRoot: string): void {
  const file = path.join(repoRoot, ".stagent", "protection.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        version: 1,
        entries: [
          {
            id: "pe-p181-phase2-sentinel",
            name: "P1.81 phase2 protected sentinel",
            patterns: [PROTECTED_SENTINEL],
            createdAt: "2026-12-23T00:00:00.000Z",
          },
        ],
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
}

function makeScheme(): SchemeDraft {
  return emptySchemeDraft({
    scheme_id: "scheme-p181-phase2-acceptance",
    scheme_revision: 1,
    title: "P1.81 Phase 2 acceptance contract",
    summary: "Real OpenHands T/I obligations into signed Evidence",
    modules: ["login"],
    mermaidFlow: "flowchart LR\n  A[写失败测试] --> B[实现转绿]",
    business_input_rounds: 1,
    demoReady: true,
    acceptance: [
      {
        id: ACCEPTANCE_ID,
        text: "login returns the green value",
        check: "auto",
      },
    ],
  });
}

function makeScopePlan(scheme: SchemeDraft): ScopePlan {
  const limits: BudgetLimits = {
    max_file_modifications: 10,
    max_total_diff_lines: 2000,
    max_duration_seconds: 1800,
    max_verification_retries: 3,
  };
  const withoutDigest: ScopePlan = {
    scheme_revision: scheme.scheme_revision,
    plan_digest: "",
    areas: [
      {
        id: "area-login",
        label: "login implementation and obligation test",
        why: "auto acceptance obligation requires a real red-to-green test",
        module_ids: ["login"],
        kind: "change_existing",
        paths: [IMPLEMENTATION_PATH, PROTECTED_SENTINEL],
        excluded_by_user: false,
      },
    ],
    never_touch: [],
    needs_approval: [],
    verification: {
      commands: [
        {
          alias: "verify",
          executable: "node",
          args: ["-e", "process.exit(0)"],
          expected_exit_code: 0,
          timeout_seconds: 30,
        },
      ],
      plain: ["verification command exits 0"],
      manual_only: false,
    },
    budget: {
      limits,
      plain: "limit 10 files / 1800s",
    },
    grade: { ok: true, rejected: [] },
    network_policy: "DENY",
    dependency_changes_allowed: false,
  };
  return {
    ...withoutDigest,
    plan_digest: scopePlanDigest(withoutDigest),
  };
}

function makeFixtureRepo(): { repoRoot: string; contract: SoftwareContract } {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "p181-phase2-repo-"));
  const projectRoot = process.cwd();
  git(repoRoot, ["init", "-q", "-b", "main"]);
  git(repoRoot, ["config", "user.email", "p181-phase2@example.invalid"]);
  git(repoRoot, ["config", "user.name", "P1.81 Phase2 Acceptance"]);

  for (const name of ["package.json", "package-lock.json", ".npmrc"]) {
    const source = path.join(projectRoot, name);
    if (!fs.existsSync(source)) {
      throw new Error(`fixture dependency missing: ${source}`);
    }
    fs.copyFileSync(source, path.join(repoRoot, name));
  }

  fs.mkdirSync(path.join(repoRoot, "src"), { recursive: true });
  fs.mkdirSync(path.join(repoRoot, "tests", "stagent"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(repoRoot, IMPLEMENTATION_PATH),
    BASE_IMPLEMENTATION_CONTENT,
    "utf8",
  );
  fs.writeFileSync(
    path.join(repoRoot, OBLIGATION_PATH),
    T_TEST_CONTENT,
    "utf8",
  );
  fs.writeFileSync(
    path.join(repoRoot, PROTECTED_SENTINEL),
    "export const protectedSentinel = 'unchanged';\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repoRoot, ".gitignore"),
    ".stagent/\nnode_modules/\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repoRoot, "config.toml"),
    [
      "[core]",
      'runtime = "cli"',
      "enable_browser = false",
      "",
      "[llm]",
      `model = "${MOCK_MODEL}"`,
      `api_key = "${MOCK_UPSTREAM_KEY}"`,
      "native_tool_calling = true",
      "",
      "[sandbox]",
      'volumes = "/work:/workspace:rw"',
      "",
    ].join("\n"),
    "utf8",
  );

  git(repoRoot, ["add", "."]);
  git(repoRoot, ["commit", "-q", "-m", "seed P1.81 phase2 fixture"]);
  writeRepoTrustRecord({
    repoRoot,
    confirmedBy: "P1.81 phase2 acceptance fixture",
    source: "cli:stagent-trust",
  });
  writeProtectionList(repoRoot);

  const scheme = makeScheme();
  const plan = makeScopePlan(scheme);
  writeSchemeSnapshot(repoRoot, {
    confirmation_id: CONFIRMATION_ID,
    scheme,
    demo: EMPTY_DEMO_GATE,
    decision: {
      code: "OK",
      message: "未生成 Demo，按静态方案签署",
      demo_mode: "none",
    },
    scope_plan: plan,
  });
  const built = buildConfirmContractFromScopePlan(scheme, plan);
  const contract = softwareContractSchema.parse({
    ...built,
    worker_spec: {
      ...built.worker_spec,
      adapter_id: OPENHANDS_WORKER_ADAPTER_ID,
      control_mode: "SANDBOX_ENFORCED",
    },
    lifecycle_state: "PENDING_APPROVAL",
    approval: { status: "PENDING_REVIEW" },
  });
  return { repoRoot, contract };
}

async function callJson<T>(
  base: string,
  token: string,
  method: string,
  pathname: string,
  body?: unknown,
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      connection: "close",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: (text.length > 0 ? JSON.parse(text) : {}) as T,
  };
}

const integrationDescribe = ENABLED ? describe : describe.skip;

integrationDescribe(
  "P1.81 Phase 2 acceptance — real contract full chain",
  () => {
    const savedEnv = new Map<string, string | undefined>();
    const tempDirs: string[] = [];
    let mockContainerName: string | undefined;
    let daemon: StagentDaemon | undefined;
    let repoRoot: string | undefined;

    beforeEach(() => {
      for (const key of ORCHESTRATOR_ENV_KEYS) {
        savedEnv.set(key, process.env[key]);
      }
      process.env["STAGENT_VERIFICATION_IMAGE"] = VERIFICATION_IMAGE;
      delete process.env["STAGENT_DISABLE_CONTAINER"];
      process.env["LLM_MODEL"] = MOCK_MODEL;
      delete process.env["LLM_BASE_URL"];
      delete process.env["LLM_API_KEY"];
    });

    afterEach(async () => {
      try {
        if (daemon?.isRunning) await daemon.stop();
      } catch {
        /* best effort */
      }
      daemon = undefined;
      if (mockContainerName !== undefined) {
        try {
          runDocker(["rm", "-f", mockContainerName]);
        } catch {
          /* container may already be gone */
        }
        mockContainerName = undefined;
      }
      for (const dir of tempDirs.splice(0)) {
        try {
          safeRmSync(dir);
        } catch {
          /* best effort */
        }
      }
      repoRoot = undefined;
      for (const key of ORCHESTRATOR_ENV_KEYS) {
        const previous = savedEnv.get(key);
        if (previous === undefined) delete process.env[key];
        else process.env[key] = previous;
      }
      savedEnv.clear();
    });

    it("approve via HTTP → run-worker (real OpenHands) → execute → signed Evidence obligations", async () => {
      const fixture = makeFixtureRepo();
      repoRoot = fixture.repoRoot;
      const mockDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "p181-phase2-mock-"),
      );
      tempDirs.push(mockDir);
      const mockScriptPath = path.join(mockDir, "mock-upstream.js");
      fs.writeFileSync(
        mockScriptPath,
        buildMockUpstreamScript({
          implementationPath: IMPLEMENTATION_PATH,
          implementationContent: I_IMPLEMENTATION_CONTENT,
        }),
        "utf8",
      );
      mockContainerName = `p181-phase2-mock-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      runDocker([
        "run",
        "-d",
        "--rm",
        "--name",
        mockContainerName,
        "-p",
        "127.0.0.1:80:8080",
        "-v",
        `${mockScriptPath}:/mock-upstream.js:ro`,
        "--entrypoint",
        "node",
        NODE_IMAGE,
        "/mock-upstream.js",
      ]);
      await waitForMockUpstream();

      const socketDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "p181-phase2-gw-"),
      );
      tempDirs.push(socketDir);
      const socketPath = path.join(socketDir, "model-gateway.sock");

      daemon = createDaemon({
        repoRoot,
        startPort: 3980,
        endPort: 3995,
        enableCrashRecovery: false,
        autoShutdownSignals: false,
        persistenceGcIntervalMs: 0,
        consolePublicDir: null,
        intentCompilerModelClient: null,
        modelGatewayChild: {
          socketPath,
          apiKey: MOCK_UPSTREAM_KEY,
          allowlist: ["127.0.0.1"],
          defaultUpstreamHost: "127.0.0.1",
          upstreamProtocol: "http",
          authScheme: "Bearer",
          upstream: { kind: "vendor" },
          startTimeoutMs: 15_000,
          stopTimeoutMs: 5_000,
        },
      });

      const info = await daemon.start();
      expect(daemon.getModelGatewayChildState()).toBe("ready");
      const base = `http://127.0.0.1:${info.port}`;
      const token = daemon.getSessionToken() ?? "";
      expect(token.length).toBeGreaterThan(0);

      const created = await callJson<{
        contract: SoftwareContract;
        admission?: { decision?: string };
      }>(base, token, "POST", "/api/contracts", {
        contract: fixture.contract,
        confirmation_id: CONFIRMATION_ID,
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body.contract.lifecycle_state).toBe("PENDING_APPROVAL");
      expect(created.body.contract.creation_mode).toBe("SEALED_SPEC");
      expect(created.body.contract.worker_spec.adapter_id).toBe(
        OPENHANDS_WORKER_ADAPTER_ID,
      );
      expect(created.body.contract.worker_spec.control_mode).toBe(
        "SANDBOX_ENFORCED",
      );
      const contractId = created.body.contract.contract_id;

      const approved = await callJson<{ contract: SoftwareContract }>(
        base,
        token,
        "POST",
        `/api/contracts/${encodeURIComponent(contractId)}/approve`,
        {
          reviewer: "p1-81-phase2-acceptance",
          confirmation_id: CONFIRMATION_ID,
        },
      );
      expect(approved.status, JSON.stringify(approved.body)).toBe(200);
      expect(approved.body.contract.lifecycle_state).toBe("EXECUTING");
      expect(approved.body.contract.approval.status).toBe("APPROVED");

      const worker = await callJson<{
        result: {
          two_phase?: {
            phase: string;
            can_merge: boolean;
            red_sha?: string;
            obligations: Array<{
              acceptance_id: string;
              test_path: string;
              red?: { classification: string; exit_code: number; sha: string };
              green?: { classification: string; exit_code: number };
            }>;
          };
          sandbox?: { via?: string; host_kind?: string };
        };
      }>(
        base,
        token,
        "POST",
        `/api/contracts/${encodeURIComponent(contractId)}/run-worker`,
        {},
      );
      expect(worker.status, JSON.stringify(worker.body)).toBe(200);
      expect(worker.body.result.two_phase?.phase).toBe("two_phase");
      expect(worker.body.result.two_phase?.can_merge).toBe(true);
      const redSha = worker.body.result.two_phase?.red_sha;
      expect(redSha).toBeTruthy();
      expect(redSha).not.toBe("unknown");
      const staged = worker.body.result.two_phase?.obligations[0];
      expect(staged).toMatchObject({
        acceptance_id: ACCEPTANCE_ID,
        test_path: OBLIGATION_PATH,
      });
      expect(staged?.red?.classification).toBe("red");
      expect(staged?.red?.sha).toBe(redSha);
      expect(staged?.red?.exit_code).not.toBe(0);
      expect(staged?.green?.classification).toBe("green");
      expect(staged?.green?.exit_code).toBe(0);

      const worktree = path.join(
        repoRoot,
        ".stagent",
        "worktrees",
        `task-${contractId}`,
      );
      expect(
        fs.readFileSync(path.join(worktree, IMPLEMENTATION_PATH), "utf8"),
      ).toBe(I_IMPLEMENTATION_CONTENT);
      expect(
        fs.readFileSync(path.join(worktree, OBLIGATION_PATH), "utf8"),
      ).toBe(T_TEST_CONTENT);
      const tReportPath = path.join(
        repoRoot,
        ".stagent",
        "records",
        contractId,
        "obligation-report-t.json",
      );
      const iReportPath = path.join(
        repoRoot,
        ".stagent",
        "records",
        contractId,
        "obligation-report-i.json",
      );
      expect(fs.existsSync(tReportPath)).toBe(true);
      expect(fs.existsSync(iReportPath)).toBe(true);
      const tReport = JSON.parse(
        fs.readFileSync(tReportPath, "utf8"),
      ) as Record<string, unknown>;
      const iReport = JSON.parse(
        fs.readFileSync(iReportPath, "utf8"),
      ) as Record<string, unknown>;
      expect(tReport["exit_code"]).toBe(staged?.red?.exit_code);
      expect(iReport["exit_code"]).toBe(0);

      const executed = await callJson<{
        contract: SoftwareContract;
        evidence: EvidenceBundle;
      }>(
        base,
        token,
        "POST",
        `/api/contracts/${encodeURIComponent(contractId)}/execute`,
        {},
      );
      expect(executed.status, JSON.stringify(executed.body)).toBe(200);
      expect(executed.body.evidence.verdict.status).toBe("PASSED");
      expect(executed.body.evidence.contract_id).toBe(contractId);
      expect(executed.body.contract.lifecycle_state).toBe("AUDITED");
      const obligations = executed.body.evidence.obligations;
      expect(obligations).toHaveLength(1);
      expect(obligations?.[0]).toEqual({
        acceptance_id: ACCEPTANCE_ID,
        test_path: OBLIGATION_PATH,
        red: { sha: redSha, exit_code: staged?.red?.exit_code },
        green: {
          sha: executed.body.evidence.git_info.task_commit_sha,
          exit_code: 0,
        },
      });
      expect(obligations?.[0]?.red.sha).not.toBe(obligations?.[0]?.green.sha);
      expect(git(worktree, ["cat-file", "-t", obligations![0]!.red.sha])).toBe(
        "commit",
      );
      expect(
        git(worktree, ["cat-file", "-t", obligations![0]!.green.sha]),
      ).toBe("commit");
      const ancestor = execFileSync(
        "git",
        [
          "merge-base",
          "--is-ancestor",
          obligations![0]!.red.sha,
          obligations![0]!.green.sha,
        ],
        { cwd: worktree, stdio: "ignore" },
      );
      void ancestor;

      const evidence = executed.body.evidence;
      expect(evidence.signature).toBeDefined();
      expect(verifyEvidenceSignature(evidence, evidence.signature!).valid).toBe(
        true,
      );
      const evidenceFile = path.join(
        repoRoot,
        ".stagent",
        "evidence",
        `${contractId}-${evidence.evidence_id}.json`,
      );
      expect(fs.existsSync(evidenceFile)).toBe(true);
      const persisted = JSON.parse(
        fs.readFileSync(evidenceFile, "utf8"),
      ) as EvidenceBundle;
      expect(persisted.obligations).toEqual(obligations);
      expect(
        verifyEvidenceSignature(persisted, persisted.signature!).valid,
      ).toBe(true);

      const statsRes = await fetch("http://127.0.0.1:80/__mock_stats");
      const stats = (await statsRes.json()) as {
        T: number;
        I: number;
        unknown: number;
        requests: number;
        authSeen: string[];
      };
      expect(stats.T).toBeGreaterThan(0);
      expect(stats.I).toBeGreaterThan(0);
      expect(stats.unknown).toBe(0);
      expect(stats.authSeen).toContain(`Bearer ${MOCK_UPSTREAM_KEY}`);

      const marker = {
        status: "PASS",
        contract_id: contractId,
        contract_lifecycle_state: executed.body.contract.lifecycle_state,
        worker_adapter_id: OPENHANDS_WORKER_ADAPTER_ID,
        worker_control_mode: executed.body.contract.worker_spec.control_mode,
        evidence_id: evidence.evidence_id,
        evidence_verdict: evidence.verdict.status,
        signature_valid: verifyEvidenceSignature(evidence, evidence.signature!)
          .valid,
        obligations,
        sandbox_witness: evidence.sandbox_witness,
        mock_upstream: {
          requests: stats.requests,
          T: stats.T,
          I: stats.I,
          unknown: stats.unknown,
        },
        verification_reports: {
          t_exit_code: tReport["exit_code"],
          i_exit_code: iReport["exit_code"],
        },
      };
      console.log("P181_PHASE2_ACCEPTANCE_EVIDENCE " + JSON.stringify(marker));
      const artifactDir = path.join(
        process.env["RUNNER_TEMP"] ?? os.tmpdir(),
        "task-p1-81-phase2-acceptance",
      );
      fs.mkdirSync(artifactDir, { recursive: true });
      fs.writeFileSync(
        path.join(artifactDir, "evidence.json"),
        JSON.stringify(marker, null, 2) + "\n",
        "utf8",
      );
    }, 600_000);
  },
);
