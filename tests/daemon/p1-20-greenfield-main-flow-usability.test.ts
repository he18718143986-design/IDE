/**
 * TASK-P1.20 负向测试：绿场从零主流程可用性四类场景。
 * 1) 基线本无的测试配置新增不得判 E_TEST_CONFIG_MUTATED
 * 2) 既有测试配置变异仍拦截
 * 3) 冻结验收（含 ITEM-6 / ITEM-11）进入 Worker 派工指令
 * 4) E_PATCH_POST_INVARIANT 被拒补丁落可查询 journal
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  classifyTouchedTestPaths,
  executeBaselineRerun,
} from "../../daemon/guard/test-integrity";
import {
  attachRejectedPatchJournalFields,
  IntentCompileLoop,
  readRejectedPatchJournalFields,
  type IntentCompilerModelClient,
} from "../../daemon/supervisor/intent-compiler/compile-loop";
import { casWriteSchemeLedger } from "../../daemon/supervisor/intent-compiler/scheme-ledger-store";
import {
  buildWorkerTaskInstruction,
  resolveWorkerAcceptanceCriteria,
} from "../../daemon/worker/session-task-injector";
import { MANAGED_AI_CAPABILITY } from "../../daemon/worker/worker-adapter.interface";
import {
  softwareContractSchema,
  createContractDraft,
} from "../../src/lib/contract.schema";
import { buildConfirmContractFromScopePlan } from "../../src/lib/journey/confirm-scheme-contract";
import { emptySchemeDraft } from "../../src/lib/journey/scheme-draft";
import { mergeSchemePatch } from "../../src/lib/journey/scheme-patch-engine";
import type {
  LedgerState,
  SchemePatch,
} from "../../src/lib/journey/scheme-patch-types";
import {
  scopePlanDigest,
  type ScopePlan,
} from "../../src/lib/journey/scope-plan";
import {
  aiModule,
  ctxCounter,
  makeTranscript,
  state,
} from "../helpers/scheme-patch-fixtures";

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf-8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
}

const testGitRunner = async (args: string[], cwd: string) => {
  try {
    const stdout = git(cwd, args);
    return { stdout, stderr: "", exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; status?: number };
    return {
      stdout: e.stdout ? String(e.stdout) : "",
      stderr: e.stderr ? String(e.stderr) : String(err),
      exitCode: typeof e.status === "number" ? e.status : 1,
    };
  }
};

const testCommandRunner = async (cmd: {
  executable: string;
  args: string[];
  timeoutSeconds?: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}) => {
  try {
    const stdout = execFileSync(cmd.executable, cmd.args, {
      encoding: "utf-8",
      timeout: (cmd.timeoutSeconds ?? 30) * 1000,
      cwd: cmd.cwd,
      env: cmd.env ?? { ...process.env },
    });
    return { exitCode: 0, stdout, stderr: "", timedOut: false };
  } catch (err: unknown) {
    const errorObj = err as {
      status?: number;
      stdout?: string;
      stderr?: string;
      message?: string;
      code?: string | number;
    };
    return {
      exitCode:
        typeof errorObj.status === "number"
          ? errorObj.status
          : errorObj.code === "ENOENT"
            ? 127
            : 1,
      stdout: errorObj.stdout ? String(errorObj.stdout) : "",
      stderr: errorObj.stderr
        ? String(errorObj.stderr)
        : errorObj.message || "",
      timedOut: false,
    };
  }
};

function initTempGitRepo(): { dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "stagent-p120-greenfield-"),
  );
  git(dir, ["init", "-q", "-b", "main"]);
  git(dir, ["config", "user.name", "Test Runner"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "index.ts"), "export const x = 1;\n");
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "init without test configs"]);
  const cleanup = () => {
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { dir, cleanup };
}

function minimalPlan(plain: string[]): ScopePlan {
  const plan: ScopePlan = {
    scheme_revision: 1,
    plan_digest: "",
    areas: [
      {
        id: "area-pages",
        label: "页面",
        why: "改页面",
        module_ids: [],
        kind: "change_existing",
        paths: ["src/pages/**"],
        excluded_by_user: false,
      },
    ],
    never_touch: [],
    needs_approval: [],
    verification: {
      commands: [],
      plain,
      manual_only: true,
    },
    budget: {
      limits: {
        max_file_modifications: 40,
        max_total_diff_lines: 2000,
        max_duration_seconds: 1800,
        max_verification_retries: 2,
      },
      plain: "预算占位",
    },
    grade: { ok: true, rejected: [] },
  };
  plan.plan_digest = scopePlanDigest(plan);
  return plan;
}

const ITEM6 = "写死三项：登录、列表、详情，不得改成别的验收口径";
const ITEM11 = "不得新增或删除验收条目";

const TR = makeTranscript([
  { seq: 1, role: "user", text: "我要做一个报表工具" },
]);

function postInvariantPatch(): { st: LedgerState; patch: SchemePatch } {
  const st = state({ modules: [aiModule("M0", "旧模块", "旧用途")] });
  const patch = {
    base_revision: st.draft.scheme_revision,
    compiled_from_turns: ["T1"],
    ops: [
      { op: "remove_item", id: "M0", evidence: [{ turn_id: "T1" }] },
      {
        op: "upsert_flow",
        item: {
          id: "F1",
          name: "流程",
          steps: [{ actor: "用户", action: "点", module_id: "M0" }],
        },
        evidence: [{ turn_id: "T1" }],
      },
    ],
  } as unknown as SchemePatch;
  return { st, patch };
}

describe("TASK-P1.20 绿场从零主流程可用性", () => {
  it("绿场：基线没有的测试配置新增不判 E_TEST_CONFIG_MUTATED", async () => {
    const { dir, cleanup } = initTempGitRepo();
    try {
      fs.writeFileSync(
        path.join(dir, "vitest.config.ts"),
        "export default {};",
      );
      fs.writeFileSync(
        path.join(dir, "tsconfig.json"),
        '{ "compilerOptions": { "strict": true } }',
      );

      const classification = await classifyTouchedTestPaths({
        worktreePath: dir,
        baseRef: "main",
        gitRunner: testGitRunner,
      });

      expect(classification.modifiedTestConfigs).toEqual([]);
      expect(classification.unregisteredAssets).toEqual(
        expect.arrayContaining(["vitest.config.ts", "tsconfig.json"]),
      );

      const res = await executeBaselineRerun({
        worktreePath: dir,
        baseRef: "main",
        classification,
        verificationCommands: [
          {
            alias: "test",
            executable: "npx",
            args: ["vitest"],
            timeout_seconds: 30,
            expected_exit_code: 0,
          },
        ],
        gitRunner: testGitRunner,
        runCommand: testCommandRunner,
        allowTestConfigMutation: false,
      });
      expect(res.failure_code).not.toBe("E_TEST_CONFIG_MUTATED");
    } finally {
      cleanup();
    }
  });

  it("负向：既有测试配置被改内容仍拦截 E_TEST_CONFIG_MUTATED", async () => {
    const { dir, cleanup } = initTempGitRepo();
    try {
      fs.writeFileSync(
        path.join(dir, "vitest.config.ts"),
        "export default {};",
      );
      git(dir, ["add", "."]);
      git(dir, ["commit", "-q", "-m", "baseline test config"]);
      fs.writeFileSync(
        path.join(dir, "vitest.config.ts"),
        "export default { test: { passWithNoTests: true } };",
      );

      const classification = await classifyTouchedTestPaths({
        worktreePath: dir,
        baseRef: "main",
        gitRunner: testGitRunner,
      });
      expect(classification.modifiedTestConfigs).toContain("vitest.config.ts");

      const res = await executeBaselineRerun({
        worktreePath: dir,
        baseRef: "main",
        classification,
        verificationCommands: [
          {
            alias: "test",
            executable: "npx",
            args: ["vitest"],
            timeout_seconds: 30,
            expected_exit_code: 0,
          },
        ],
        gitRunner: testGitRunner,
        runCommand: testCommandRunner,
        allowTestConfigMutation: false,
      });
      expect(res.passed).toBe(false);
      expect(res.failure_code).toBe("E_TEST_CONFIG_MUTATED");
      expect(res.failure_reason).toContain("vitest.config.ts");
    } finally {
      cleanup();
    }
  });

  it("冻结验收进入确认合同 intent，并注入 Worker 派工指令", () => {
    const scheme = emptySchemeDraft({
      scheme_id: "sch_p120",
      title: "绿场主流程",
      summary: "从零项目",
      modules: ["core"],
      acceptance: [
        { id: "ITEM-6", text: ITEM6, check: "playtest" },
        { id: "ITEM-11", text: ITEM11, check: "both" },
      ],
    });
    const plan = minimalPlan(["跑通类型检查", "手工确认主路径"]);
    const confirm = buildConfirmContractFromScopePlan(scheme, plan);

    expect(confirm.intent.acceptance_criteria[0]).toBe(ITEM6);
    expect(confirm.intent.acceptance_criteria).toContain(ITEM11);
    expect(confirm.intent.acceptance_criteria).toContain("跑通类型检查");
    expect(confirm.supervisor_metadata?.acceptance_refs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "ITEM-6", text: ITEM6 }),
        expect.objectContaining({ id: "ITEM-11", text: ITEM11 }),
      ]),
    );

    const worktree = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p120-wt-"));
    try {
      const approved = softwareContractSchema.parse({
        ...confirm,
        lifecycle_state: "EXECUTING",
        approval: {
          status: "APPROVED",
          approved_by: "tina",
          approved_at: new Date().toISOString(),
        },
      });
      const instruction = buildWorkerTaskInstruction({
        contract: approved,
        worktreeRoot: worktree,
        declaration: MANAGED_AI_CAPABILITY,
      });
      expect(instruction.acceptance_criteria).toContain(ITEM6);
      expect(instruction.acceptance_criteria).toContain(ITEM11);
      expect(instruction.system_prompt).toContain(ITEM6);
      expect(instruction.system_prompt).toContain(ITEM11);
      expect(instruction.system_prompt.indexOf(ITEM6)).toBeLessThan(
        instruction.system_prompt.indexOf("跑通类型检查"),
      );
    } finally {
      fs.rmSync(worktree, { recursive: true, force: true });
    }
  });

  it("仅有 acceptance_refs、intent 只有泛化白话时，Worker 指令仍含冻结原文", () => {
    const draft = createContractDraft({
      title: "只靠 refs 接线",
      description: "模拟历史确认链未投影冻结验收",
      acceptanceCriteria: ["跑通类型检查"],
      writablePaths: ["src/**"],
    });
    const contract = softwareContractSchema.parse({
      ...draft,
      lifecycle_state: "EXECUTING",
      approval: {
        status: "APPROVED",
        approved_by: "tina",
        approved_at: new Date().toISOString(),
      },
      supervisor_metadata: {
        suggestion_id: "scheme:sch_p120_refs",
        stub_id: null,
        acceptance_refs: [
          { id: "ITEM-6", text: ITEM6, check: "playtest" },
          { id: "ITEM-11", text: ITEM11, check: "both" },
        ],
      },
    });
    expect(contract.intent.acceptance_criteria).toEqual(["跑通类型检查"]);
    expect(resolveWorkerAcceptanceCriteria(contract)[0]).toBe(ITEM6);

    const worktree = fs.mkdtempSync(
      path.join(os.tmpdir(), "stagent-p120-wt2-"),
    );
    try {
      const instruction = buildWorkerTaskInstruction({
        contract,
        worktreeRoot: worktree,
        declaration: MANAGED_AI_CAPABILITY,
      });
      expect(instruction.acceptance_criteria).toEqual(
        expect.arrayContaining([ITEM6, ITEM11, "跑通类型检查"]),
      );
      expect(instruction.system_prompt).toContain(ITEM6);
      expect(instruction.system_prompt).toContain(ITEM11);
    } finally {
      fs.rmSync(worktree, { recursive: true, force: true });
    }
  });

  it("E_PATCH_POST_INVARIANT 被拒时 journal.verdicts 非空，且可查询 invariant_issues", () => {
    const { st, patch } = postInvariantPatch();
    const before = JSON.stringify(st);
    const result = mergeSchemePatch({
      state: st,
      patch,
      transcript: TR.view,
      ctx: ctxCounter(0),
    });
    expect(result.status).toBe("rejected");
    if (result.status !== "rejected") return;
    expect(result.code).toBe("E_PATCH_POST_INVARIANT");
    expect(JSON.stringify(st)).toBe(before);
    expect(result.journal.verdicts.length).toBeGreaterThan(0);
    const extras = readRejectedPatchJournalFields(result.journal);
    expect(extras.invariant_issues?.length).toBeGreaterThan(0);
    const once = JSON.stringify(result);
    const twice = JSON.stringify(
      mergeSchemePatch({
        state: state({ modules: [aiModule("M0", "旧模块", "旧用途")] }),
        patch,
        transcript: TR.view,
        ctx: ctxCounter(0),
      }),
    );
    expect(once).toBe(twice);
  });

  it("handleMerge 对被拒补丁 casWrite last_journal（内容 / 原因 / 时点）", async () => {
    const { st, patch } = postInvariantPatch();
    const merge = mergeSchemePatch({
      state: st,
      patch,
      transcript: TR.view,
      ctx: ctxCounter(0),
    });
    expect(merge.status).toBe("rejected");

    const writes: Array<{
      expectedPrevRevision: number;
      nextRevision: number;
      journal: ReturnType<typeof attachRejectedPatchJournalFields> | null;
    }> = [];
    const client: IntentCompilerModelClient = {
      async generate() {
        return {
          ok: true,
          raw: { quotes: [], ops: [] },
          input_tokens: 1,
          output_tokens: 1,
          model_id: "stub",
        };
      },
    };
    const loop = new IntentCompileLoop({
      getState: () => st,
      getTranscript: () => [
        { turn_id: "T1", role: "user", text: "我要做一个报表工具" },
      ],
      getTranscriptView: () => TR.view,
      modelClient: client,
      casWrite: async (input) => {
        writes.push({
          expectedPrevRevision: input.expectedPrevRevision,
          nextRevision: input.next.draft.scheme_revision,
          journal: input.journal ?? null,
        });
        return { ok: true, revision: input.next.draft.scheme_revision };
      },
      now: () => Date.UTC(2026, 11, 1, 1, 20, 0),
      newId: () => "ITEM-1",
      randomNonce: () => "aabbccdd",
    });

    const rendered = {
      prompt: "",
      aliasMap: {},
      ua: ["U1"],
      ub: ["U1"],
      ids: ["M0"],
      rej: [],
    };
    type HandleMergeFn = (
      mergeResult: unknown,
      schemePatch: SchemePatch,
      attempt: 0 | 1,
      modelId: string,
      elapsed: number,
      renderedInput: typeof rendered,
    ) => Promise<void>;
    await (loop as unknown as { handleMerge: HandleMergeFn }).handleMerge(
      merge,
      patch,
      0,
      "stub",
      4,
      rendered,
    );

    expect(writes).toHaveLength(1);
    const write = writes[0]!;
    expect(write.expectedPrevRevision).toBe(st.draft.scheme_revision);
    expect(write.nextRevision).toBe(st.draft.scheme_revision);
    const extras = readRejectedPatchJournalFields(write.journal!);
    expect(extras.rejection_code).toBe("E_PATCH_POST_INVARIANT");
    expect(extras.rejected_at).toBe("2026-12-01T01:20:00.000Z");
    expect(extras.rejected_patch).toEqual(patch);
    expect(extras.invariant_issues?.length).toBeGreaterThan(0);
    expect(loop.getStats().lastStatus).toBe("rejected");
  });

  it("被拒 journal 经 casWriteSchemeLedger 落 last_journal，内容 / 原因 / 时点可查", () => {
    const { st, patch } = postInvariantPatch();
    const merge = mergeSchemePatch({
      state: st,
      patch,
      transcript: TR.view,
      ctx: ctxCounter(0),
    });
    expect(merge.status).toBe("rejected");
    if (merge.status !== "rejected") return;

    const rejectedAt = "2026-12-01T01:20:00.000Z";
    const journal = attachRejectedPatchJournalFields(merge.journal, {
      rejection_code: merge.code,
      rejected_at: rejectedAt,
      rejected_patch: patch,
      ...(() => {
        const extras = readRejectedPatchJournalFields(merge.journal);
        return extras.invariant_issues
          ? { invariant_issues: extras.invariant_issues }
          : {};
      })(),
    });

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p120-ledger-"));
    try {
      const first = casWriteSchemeLedger(dir, {
        expectedPrevRevision: 0,
        next: st,
        journal,
        modelId: "stub",
        offline: false,
      });
      expect(first.ok).toBe(true);

      const raw = fs.readFileSync(
        path.join(dir, ".stagent", "drafts", "scheme-ledger", "active.json"),
        "utf-8",
      );
      const record = JSON.parse(raw) as {
        last_journal: {
          rejection_code: string;
          rejected_at: string;
          rejected_patch: SchemePatch;
          invariant_issues?: unknown[];
          verdicts: unknown[];
        };
      };
      expect(record.last_journal.rejection_code).toBe("E_PATCH_POST_INVARIANT");
      expect(record.last_journal.rejected_at).toBe(rejectedAt);
      expect(record.last_journal.rejected_patch).toEqual(patch);
      expect(record.last_journal.verdicts.length).toBeGreaterThan(0);
      expect(record.last_journal.invariant_issues?.length).toBeGreaterThan(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
