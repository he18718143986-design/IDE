/**
 * TASK-P1.22 负向测试：空差分指纹、schema 失败分类、派工指令日常 jsonl。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import { collectGitRangeFacts } from "../../daemon/supervisor/dispute/evidence-triad";
import {
  classifyThrownCompilerModelError,
  type IntentCompilerModelRequest,
} from "../../daemon/supervisor/intent-compiler/compile-loop";
import { createOpenAiCompilerClient } from "../../daemon/supervisor/intent-compiler/openai-compiler-client";
import { clearRuntimeKey, setRuntimeKey } from "../../daemon/worker/key-store";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import type { EvidenceBundle } from "../../src/lib/evidence.schema";
import {
  AiWorker,
  type WorkerModelClient,
} from "../../daemon/worker/ai-worker";
import { ScopedWorktreeGateway } from "../../daemon/mcp/gateway";
import { CostMonitor } from "../../daemon/guard/cost-monitor";
import { summarizeWorkerTaskInstruction } from "../../daemon/worker/session-task-injector";
import { daemonLogPath } from "../../daemon/core/debug-log";

const EMPTY_PATCH_FINGERPRINT =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

const h = vi.hoisted(() => ({
  generateObject: vi.fn(),
  createOpenAI: vi.fn(),
}));

vi.mock("ai", () => ({
  generateObject: h.generateObject,
}));

vi.mock("@ai-sdk/openai", () => ({
  createOpenAI: h.createOpenAI,
}));

const request = (): IntentCompilerModelRequest => ({
  system: "sys",
  prompt: "我要一个登录页",
  enums: { ua: ["U1"], ub: ["U1"], ids: [], rej: [] },
  temperature: 0,
});

function approvedContract(
  title: string,
  writablePaths = ["src/**"],
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "TASK-P1.22 test",
    acceptanceCriteria: ["command passes"],
    writablePaths,
    commands: [
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ],
  });
  return softwareContractSchema.parse({
    ...draft,
    lifecycle_state: "EXECUTING",
    approval: {
      status: "APPROVED",
      approved_by: "tester",
      approved_at: new Date().toISOString(),
    },
  });
}

describe("TASK-P1.22 证据与可观测性", () => {
  describe("P122-P1 空差分指纹与 files_changed", () => {
    let repo: string;
    let worktree: string;

    beforeEach(() => {
      repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p122-git-"));
      git(repo, ["init", "-q", "-b", "main"]);
      git(repo, ["config", "user.email", "t@example.com"]);
      git(repo, ["config", "user.name", "T"]);
      fs.mkdirSync(path.join(repo, "src"), { recursive: true });
      fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
      git(repo, ["add", "."]);
      git(repo, ["commit", "-q", "-m", "base"]);
      worktree = path.join(repo, ".stagent", "worktrees", "task-p122");
      fs.mkdirSync(path.dirname(worktree), { recursive: true });
      git(repo, ["worktree", "add", "-q", "-b", "task-p122", worktree]);
      fs.writeFileSync(
        path.join(worktree, "src", "b.ts"),
        "export const b = 2;\n",
      );
      git(worktree, ["add", "-A"]);
      git(worktree, [
        "commit",
        "-q",
        "-m",
        "chore(stagent): contract test changes",
      ]);
    });

    afterEach(() => {
      safeRmSync(repo);
    });

    it("commit 后工作树已干净，仍按 base..task 写出非空指纹与 files_changed", async () => {
      expect(git(worktree, ["status", "--porcelain"]).trim()).toBe("");
      expect(git(worktree, ["diff", "HEAD"]).trim()).toBe("");

      const contract = approvedContract("p122 fingerprint");
      const store = new ContractStore(repo);
      store.save(contract);
      const orchestrator = new ContractOrchestrator({ repoRoot: repo });
      const evidence = await (
        orchestrator as unknown as {
          writeEvidence: (
            contract: SoftwareContract,
            input: unknown,
            costMonitor?: unknown,
            worktreePath?: string,
          ) => Promise<EvidenceBundle>;
        }
      ).writeEvidence(
        contract,
        {
          status: "PASSED",
          summary: "ok",
          verificationResults: [
            {
              alias: "verify",
              exitCode: 0,
              stdout: "ok",
              stderr: "",
              durationMs: 1,
              passed: true,
            },
          ],
          scopePassed: true,
          forbiddenViolations: [],
          modifiedFiles: [],
          workerControlMode: "GATEWAY_ENFORCED",
        },
        undefined,
        worktree,
      );

      const baseSha = git(repo, ["rev-parse", "main"]).trim();
      const taskSha = git(worktree, ["rev-parse", "HEAD"]).trim();
      expect(evidence.git_info.base_commit_sha).toBe(baseSha);
      expect(evidence.git_info.task_commit_sha).toBe(taskSha);
      expect(taskSha).not.toBe(baseSha);

      const facts = await collectGitRangeFacts(repo, baseSha, taskSha);
      expect(facts).not.toBeNull();
      const expectedFingerprint = createHash("sha256")
        .update(facts!.patch)
        .digest("hex");
      expect(evidence.git_info.diff_stat).toBe(facts!.diff_stat);
      expect(evidence.git_info.patch_fingerprint).toBe(expectedFingerprint);
      expect(evidence.git_info.patch_fingerprint).not.toBe(
        EMPTY_PATCH_FINGERPRINT,
      );
      expect(evidence.git_info.diff_stat.trim().length).toBeGreaterThan(0);
      expect(facts!.changed_files).toContain("src/b.ts");
      expect(evidence.scope_audit.files_changed.length).toBeGreaterThan(0);
      expect(
        evidence.scope_audit.files_changed.some((f) => f.path === "src/b.ts"),
      ).toBe(true);
      const added = evidence.scope_audit.files_changed.find(
        (f) => f.path === "src/b.ts",
      );
      expect(added?.additions).toBeGreaterThan(0);
    });
  });

  describe("P122-P2 schema / network 分类", () => {
    const ENV_KEYS = [
      "OPENAI_API_KEY",
      "OPENAI_BASE_URL",
      "STAGENT_MODEL",
      "STAGENT_PROVIDER",
    ] as const;
    const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

    beforeEach(() => {
      for (const key of ENV_KEYS) {
        const value = process.env[key];
        if (value !== undefined) saved[key] = value;
        else delete saved[key];
        delete process.env[key];
      }
      clearRuntimeKey();
      h.generateObject.mockReset();
      h.createOpenAI.mockReset();
      h.createOpenAI.mockImplementation(
        (opts: { apiKey: string; baseURL?: string }) => (modelId: string) => ({
          modelId,
          apiKey: opts.apiKey,
          baseURL: opts.baseURL,
        }),
      );
    });

    afterEach(() => {
      clearRuntimeKey();
      for (const key of ENV_KEYS) {
        const value = saved[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });

    it("schema 不匹配不得标 network，真网络失败不得标 schema", async () => {
      expect(
        classifyThrownCompilerModelError(
          "No object generated: response did not match schema.",
        ),
      ).toBe("schema");
      expect(classifyThrownCompilerModelError("socket hang up")).toBe(
        "network",
      );

      setRuntimeKey("sk-p122", "model-p122", { provider: "openai" });
      const client = createOpenAiCompilerClient();

      h.generateObject.mockRejectedValueOnce(
        new Error("No object generated: response did not match schema."),
      );
      const schemaFail = await client.generate(request());
      expect(schemaFail).toMatchObject({ ok: false, reason: "schema" });
      expect(schemaFail).not.toMatchObject({ reason: "network" });

      h.generateObject.mockRejectedValueOnce(new Error("socket hang up"));
      const netFail = await client.generate(request());
      expect(netFail).toMatchObject({ ok: false, reason: "network" });
      expect(netFail).not.toMatchObject({ reason: "schema" });
    });
  });

  describe("P122-P3 / P122-P4 派工指令日常 jsonl", () => {
    let repo: string;
    let worktree: string;

    beforeEach(() => {
      repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p122-instr-"));
      worktree = path.join(repo, ".stagent", "worktrees", "task-p122-instr");
      fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(worktree, "src", "a.ts"),
        "export const a = 1;\n",
      );
    });

    afterEach(() => {
      safeRmSync(repo);
    });

    it("装配后 daemon.jsonl 可查哈希与章节清单，且无完整 system_prompt", () => {
      const contract = approvedContract("p122 instruction trace");
      const costMonitor = new CostMonitor();
      const gateway = new ScopedWorktreeGateway(worktree, contract, {
        costMonitor,
      });
      const modelClient: WorkerModelClient = {
        generateChanges: async () => ({
          changes: [],
          log: [],
          usage: { inputTokens: 0, outputTokens: 0 },
        }),
      };
      const worker = new AiWorker({
        gateway,
        costMonitor,
        modelClient,
        repoRoot: repo,
      });
      const task = worker.prepare();
      const summary = summarizeWorkerTaskInstruction(task);
      expect(summary.system_prompt_sha256).toBe(
        createHash("sha256").update(task.system_prompt).digest("hex"),
      );
      expect(summary.system_prompt_length).toBe(task.system_prompt.length);
      expect(summary.section_titles.length).toBeGreaterThan(0);

      const logFile = daemonLogPath(repo);
      expect(fs.existsSync(logFile)).toBe(true);
      const raw = fs.readFileSync(logFile, "utf8");
      const lines = raw
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
        .map((l) => JSON.parse(l) as Record<string, unknown>);
      const entry = lines.find((row) => row["kind"] === "worker_instruction");
      expect(entry).toBeDefined();
      expect(entry?.["contractId"]).toBe(contract.contract_id);
      const detail = entry?.["detail"] as Record<string, unknown>;
      expect(detail["system_prompt_sha256"]).toBe(summary.system_prompt_sha256);
      expect(detail["system_prompt_length"]).toBe(summary.system_prompt_length);
      expect(detail["section_titles"]).toEqual(summary.section_titles);
      expect(raw).not.toContain(task.system_prompt);
      expect(raw).not.toContain("# Stagent Coding Worker 任务指令");
      expect(detail).not.toHaveProperty("system_prompt");
      expect(entry).not.toHaveProperty("system_prompt");
    });
  });
});
