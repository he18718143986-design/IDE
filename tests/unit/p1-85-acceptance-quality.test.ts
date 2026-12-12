import { describe, expect, it } from "vitest";
import { gradeAcceptanceQuality, isPlaceholderCommand } from "../../src/lib/verification/test-quality";
import { EMPTY_DEMO_GATE, emptySchemeDraft, evaluateSchemeConfirmation } from "../../src/lib/journey/scheme-draft";
import { formatBudgetPlain, scopePlanDigest, type ScopePlan } from "../../src/lib/journey/scope-plan";

const limits = {
  max_file_modifications: 10, max_total_diff_lines: 1000,
  max_duration_seconds: 1800, max_verification_retries: 3,
  max_command_executions: 40, max_tool_calls: 200,
};

function makePlan(commands: ScopePlan["verification"]["commands"], manualOnly = false): ScopePlan {
  const plan: ScopePlan = {
    scheme_revision: 1, plan_digest: "", areas: [], never_touch: [], needs_approval: [],
    verification: { commands, plain: [], manual_only: manualOnly },
    budget: { limits, plain: formatBudgetPlain(limits) },
    grade: { ok: true, rejected: [], acceptance: { ok: true, weak: [] } },
  };
  plan.plan_digest = scopePlanDigest(plan);
  return plan;
}

describe("P1.85 acceptance quality pre-seal", () => {
  it("rejects placeholder commands and no-op npm scripts", () => {
    expect(isPlaceholderCommand({ executable: "echo", args: ["ok"] })).toBe(true);
    expect(isPlaceholderCommand({ executable: "node", args: ["-e", "process.exit(0)"] })).toBe(true);
    expect(isPlaceholderCommand({ executable: "npm", args: ["test"] }, { test: 'echo "Error: no test specified" && exit 1' })).toBe(true);
    expect(isPlaceholderCommand({ executable: "npm", args: ["run", "test"] }, { test: "vitest run" })).toBe(false);
    expect(isPlaceholderCommand({ executable: "npm", args: ["run", "test"] }, { test: "echo preparing && vitest run" })).toBe(false);
    expect(isPlaceholderCommand({ executable: "npm", args: ["run", "test"] }, { test: 'echo "Error: no test specified" && exit 1' })).toBe(true);
  });
  it("marks each acceptance weak if only placeholder commands exist", () => {
    const grade = gradeAcceptanceQuality([{ id: "a1" }, { id: "a2" }], [{ executable: "echo", args: ["todo"] }], false);
    expect(grade.ok).toBe(false);
    expect(grade.weak.map((x) => x.id)).toEqual(["a1", "a2"]);
  });
  it("does not let Daemon-only checks satisfy product acceptance", () => {
    const quality = gradeAcceptanceQuality(
      [{ id: "a1" }],
      [{ executable: "stagent", args: ["check", "baseline-gate", "--all"] }],
      false,
    );
    expect(quality.ok).toBe(false);
  });

  it("keeps path grade independent from acceptance grade", () => {
    const plan = makePlan([{ alias: "noop", executable: "echo", args: ["ok"], expected_exit_code: 0, timeout_seconds: 5 }]);
    const quality = gradeAcceptanceQuality([{ id: "a1" }], plan.verification.commands, false);
    plan.grade.acceptance = quality;
    expect(plan.grade.acceptance.ok).toBe(false);
    expect(plan.grade.ok).toBe(true);
  });

  it("permits explicit manual confirmation", () => {
    expect(gradeAcceptanceQuality([{ id: "a1" }], [], true).ok).toBe(true);
  });
  it("recomputes rather than trusting the supplied grade", () => {
    const draft = emptySchemeDraft({
      title: "订单看板", summary: "显示订单状态与总量", modules: ["订单看板"],
      business_input_rounds: 1,
      acceptance: [{ id: "a1", text: "显示订单总量", check: "auto" }],
    });
    const result = evaluateSchemeConfirmation(draft, EMPTY_DEMO_GATE, makePlan([{
      alias: "noop", executable: "node", args: ["-e", "process.exit(0)"],
      expected_exit_code: 0, timeout_seconds: 5,
    }]));
    expect(result.code).toBe("E_WEAK_ACCEPTANCE");
  });
  it("preserves empty-acceptance error priority", () => {
    const draft = emptySchemeDraft({
      title: "空验收", summary: "没有验收条目", modules: ["模块"],
      business_input_rounds: 1, acceptance: [],
    });
    expect(evaluateSchemeConfirmation(draft, EMPTY_DEMO_GATE, makePlan([])).code)
      .toBe("E_SCHEME_ACCEPTANCE_EMPTY");
  });
});
