/**
 * TASK-P1.85：验收条件质量密封前预审——共享检测模块 + grade.acceptance + E_WEAK_ACCEPTANCE。
 *
 * 映射口径（拍板）：stagent check 系列不算验收映射；obligation-tests 与项目自有命令按占位规则判定；
 * 「已声明手动确认」取 withSystemScope 注入前的 manual_only 原值。确认谓词只重算能独立判定的部分，
 * 传入的 grade.acceptance 只信「拒」方向。判定顺序：E_SCHEME_ACCEPTANCE_EMPTY → E_WEAK_ACCEPTANCE。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import {
  countAssertions,
  evaluateAcceptanceQuality,
  isEmptyCommandSet,
  isPlaceholderCommand,
  isStagentCheckCommand,
  type CommandShape,
} from "../../src/lib/verification/test-quality";
import { detectTestWeakening } from "../../daemon/guard/test-integrity";
import {
  emptySchemeDraft,
  evaluateSchemeConfirmation,
  WEAK_ACCEPTANCE_MESSAGE,
  type SchemeDraft,
} from "../../src/lib/journey/scheme-draft";
import {
  applyScopeDecisions,
  scopePlanDigest,
  type ScopePlan,
} from "../../src/lib/journey/scope-plan";
import {
  buildScopePlan,
  type ScopePlanSchemeInput,
} from "../../daemon/supervisor/scope-plan-builder";

const tmpDirs: string[] = [];
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) safeRmSync(dir);
});

function repoWithScripts(
  scripts: Record<string, string> | null,
  devDependencies?: Record<string, string>,
): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p185-"));
  tmpDirs.push(dir);
  fs.mkdirSync(path.join(dir, "src", "pages"), { recursive: true });
  if (scripts) {
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "p185", scripts, devDependencies }),
    );
  }
  return dir;
}

function scheme(
  check: "auto" | "playtest" | "both" = "playtest",
): ScopePlanSchemeInput {
  return {
    scheme_revision: 1,
    title: "首页看板",
    summary: "显示本月逾期项目数",
    modules: ["首页看板"],
    notes: "pages",
    acceptance: [{ id: "ac-1", text: "看板显示逾期数", check }],
  };
}

const cmd = (executable: string, ...args: string[]): CommandShape => ({
  executable,
  args,
});

function npmTest(): ScopePlan["verification"]["commands"][number] {
  return {
    alias: "test",
    executable: "npm",
    args: ["test"],
    expected_exit_code: 0,
    timeout_seconds: 300,
  };
}

function legacyPlan(): ScopePlan {
  return {
    scheme_revision: 1,
    plan_digest: "",
    areas: [
      {
        id: "area-0",
        label: "页面",
        why: "因为要做页面",
        module_ids: [],
        kind: "change_existing",
        paths: ["src/pages/**"],
        excluded_by_user: false,
      },
    ],
    never_touch: [],
    needs_approval: [],
    verification: {
      commands: [npmTest()],
      plain: ["自动测试全部通过"],
      manual_only: false,
    },
    budget: {
      limits: {
        max_file_modifications: 10,
        max_total_diff_lines: 2000,
        max_duration_seconds: 1800,
        max_verification_retries: 3,
      },
      plain: "",
    },
    grade: { ok: true, rejected: [] },
  };
}

function draft(partial: Partial<SchemeDraft> = {}): SchemeDraft {
  return emptySchemeDraft({
    title: "工程项目进度管控台",
    summary: "按项目维度汇总进度与预算，并对超期节点发出预警。",
    modules: ["工程进度管控"],
    business_input_rounds: 1,
    acceptance: [
      { id: "ac-1", text: "页面能打开并看到进度数字", check: "auto" },
    ],
    ...partial,
  });
}

function plan(partial: Partial<ScopePlan> = {}): ScopePlan {
  const p: ScopePlan = { ...legacyPlan(), ...partial };
  p.plan_digest = scopePlanDigest(p);
  return p;
}

const placeholderEcho = {
  alias: "test",
  executable: "echo",
  args: ["ok"],
  expected_exit_code: 0,
  timeout_seconds: 60,
};

describe("TASK-P1.85 共享检测模块", () => {
  it("P185-A：断言计数与 detectTestWeakening 同口径；空命令集判定", () => {
    const base = "it('a', () => { expect(1).toBe(1); assert.ok(true); });";
    const cand = "it.skip('a', () => { expect(1).toBe(1); });";
    const r = detectTestWeakening(base, cand, "ts");
    expect(r.base_assertion_count).toBe(countAssertions(base, "ts"));
    expect(r.candidate_assertion_count).toBe(countAssertions(cand, "ts"));
    expect(r.weakened).toBe(true);
    expect(isEmptyCommandSet([])).toBe(true);
    expect(isEmptyCommandSet([cmd("npm", "test")])).toBe(false);
  });

  it("P185-B：识别 echo / true / exit 0 / node -e process.exit(0) 与 npm 默认 test 脚本", () => {
    expect(isPlaceholderCommand(cmd("echo", "done"))).toBe(true);
    expect(isPlaceholderCommand(cmd("true"))).toBe(true);
    expect(isPlaceholderCommand(cmd("exit", "0"))).toBe(true);
    expect(isPlaceholderCommand(cmd("node", "-e", "process.exit(0)"))).toBe(
      true,
    );
    expect(
      isPlaceholderCommand(cmd("node", "-e", "console.log('tests passed')")),
    ).toBe(true);
    expect(
      isPlaceholderCommand(
        cmd("node", "-e", "console.info('ok'); console.warn('done')"),
      ),
    ).toBe(true);

    // 分号位于日志字符串内部时，仍应按纯打印占位命令处理。
    expect(
      isPlaceholderCommand(
        cmd("node", "-e", "console.log('tests; passed')"),
      ),
    ).toBe(true);
    expect(
      isPlaceholderCommand(
        cmd("npm", "test"),
        { test: "node -e \"console.log('tests; passed')\"" },
      ),
    ).toBe(true);
    // 日志调用中的真实函数表达式不能被误判成无副作用打印。
    expect(
      isPlaceholderCommand(
        cmd("node", "-e", "console.log(runChecks())"),
      ),
    ).toBe(false);
    expect(
      isPlaceholderCommand(
        cmd("node", "-e", "console.log('ok'); process.exit(0)"),
      ),
    ).toBe(true);
    expect(
      isPlaceholderCommand(
        cmd("node", "-e", "console.log('ok'); assert.equal(1, 1)"),
      ),
    ).toBe(false);
    expect(
      isPlaceholderCommand(
        cmd("npm", "test"),
        { test: "node -e \"console.log('tests passed')\"" },
      ),
    ).toBe(true);
    expect(
      isPlaceholderCommand(
        cmd("npm", "test"),
        { test: "node -e \"console.log('tests passed'); assert.ok(true)\"" },
      ),
    ).toBe(false);
    expect(isPlaceholderCommand(cmd("sh", "-c", "echo hi && true"))).toBe(true);
    const npmDefault = { test: 'echo "Error: no test specified" && exit 1' };
    expect(isPlaceholderCommand(cmd("npm", "test"), npmDefault)).toBe(true);
    expect(
      isPlaceholderCommand(cmd("npm", "run", "check"), {
        check: "npm run noop",
        noop: 'node -e "process.exit(0)"',
      }),
    ).toBe(true);
  });

  it("P185-B：真实测试命令不误判；拿不到脚本正文时 npm 脚本按非占位处理", () => {
    expect(isPlaceholderCommand(cmd("npx", "vitest", "run"))).toBe(false);
    expect(
      isPlaceholderCommand(cmd("npm", "test"), { test: "vitest run" }),
    ).toBe(false);
    expect(
      isPlaceholderCommand(
        cmd("node", "-e", "require('assert').strictEqual(1 + 1, 2)"),
      ),
    ).toBe(false);
    expect(isPlaceholderCommand(cmd("npm", "run", "typecheck"))).toBe(false);
    expect(
      isStagentCheckCommand(cmd("stagent", "check", "baseline-gate")),
    ).toBe(true);
  });
});

describe("TASK-P1.85 映射规则 v0.1", () => {
  it("stagent check 系列不算映射；manual_only 原值 true 放行；manual_only 未知且无映射不判 weak", () => {
    const acceptance = [{ id: "ac-1", text: "能看到数字" }];
    const stagentOnly = [cmd("stagent", "check", "obligations")];
    expect(
      evaluateAcceptanceQuality({
        acceptance,
        commands: stagentOnly,
        manualOnly: false,
      }).ok,
    ).toBe(false);
    expect(
      evaluateAcceptanceQuality({
        acceptance,
        commands: stagentOnly,
        manualOnly: true,
      }).ok,
    ).toBe(true);
    expect(
      evaluateAcceptanceQuality({
        acceptance,
        commands: stagentOnly,
        manualOnly: null,
      }).ok,
    ).toBe(true);
  });
});

describe("TASK-P1.85 Daemon 端 grade.acceptance", () => {
  it("占位 test 脚本 + 试玩验收 → weak；grade.ok 不受影响", () => {
    const repo = repoWithScripts({
      test: 'echo "Error: no test specified" && exit 1',
    });
    const p = buildScopePlan({ repoRoot: repo, scheme: scheme("playtest") });
    expect(p.grade.acceptance?.ok).toBe(false);
    expect(p.grade.acceptance?.weak.map((w) => w.id)).toEqual(["ac-1"]);
    expect(p.grade.ok).toBe(true);
  });

  it("真实 test 脚本或无 package.json（manual_only 原值 true）→ ok；表态后仍保留", () => {
    const real = buildScopePlan({
      repoRoot: repoWithScripts({ test: "vitest run" }),
      scheme: scheme("playtest"),
    });
    expect(real.grade.acceptance).toEqual({ ok: true, weak: [] });
    const manual = buildScopePlan({
      repoRoot: repoWithScripts(null),
      scheme: scheme("playtest"),
    });
    expect(manual.verification.manual_only).toBe(false);
    expect(manual.grade.acceptance).toEqual({ ok: true, weak: [] });
    const decided = applyScopeDecisions(real, {});
    expect(decided.grade.acceptance).toEqual({ ok: true, weak: [] });
  });
});

describe("TASK-P1.85 obligation-tests 参与映射", () => {
  it("占位 test 脚本 + auto 验收 + vitest → obligation-tests 非占位，判 ok", () => {
    const p = buildScopePlan({
      repoRoot: repoWithScripts({ test: "echo skip" }, { vitest: "^3.0.0" }),
      scheme: scheme("auto"),
    });
    expect(p.verification.commands.map((c) => c.alias)).toContain(
      "obligation-tests",
    );
    expect(p.grade.acceptance).toEqual({ ok: true, weak: [] });
  });
});

describe("TASK-P1.85 确认谓词 E_WEAK_ACCEPTANCE", () => {
  it("P185-C：验收只映射到占位命令 → E_WEAK_ACCEPTANCE，拒签并白话列出条目", () => {
    const d = evaluateSchemeConfirmation(
      draft(),
      undefined,
      plan({
        verification: {
          commands: [placeholderEcho],
          plain: [],
          manual_only: false,
        },
      }),
    );
    expect(d.ok).toBe(false);
    expect(d.code).toBe("E_WEAK_ACCEPTANCE");
    expect(d.message).toBe(WEAK_ACCEPTANCE_MESSAGE);
    expect(d.reasons.join("")).toContain("页面能打开并看到进度数字");
  });

  it("P185-C：传入 grade.acceptance 只信拒方向——ok:true 洗不白重算出的 weak，ok:false 照拒", () => {
    const laundered = evaluateSchemeConfirmation(
      draft(),
      undefined,
      plan({
        verification: {
          commands: [placeholderEcho],
          plain: [],
          manual_only: false,
        },
        grade: { ok: true, rejected: [], acceptance: { ok: true, weak: [] } },
      }),
    );
    expect(laundered.code).toBe("E_WEAK_ACCEPTANCE");
    const daemonSaysWeak = evaluateSchemeConfirmation(
      draft(),
      undefined,
      plan({
        grade: {
          ok: true,
          rejected: [],
          acceptance: { ok: false, weak: [{ id: "ac-1", reason: "占位" }] },
        },
      }),
    );
    expect(daemonSaysWeak.code).toBe("E_WEAK_ACCEPTANCE");
  });

  it("P185-D：空验收先报 E_SCHEME_ACCEPTANCE_EMPTY；路径不合规仍报 E_SCOPE_POLICY", () => {
    const weakPlan = {
      verification: {
        commands: [placeholderEcho],
        plain: [],
        manual_only: false,
      },
    };
    expect(
      evaluateSchemeConfirmation(
        draft({ acceptance: [] }),
        undefined,
        plan(weakPlan),
      ).code,
    ).toBe("E_SCHEME_ACCEPTANCE_EMPTY");
    expect(
      evaluateSchemeConfirmation(
        draft(),
        undefined,
        plan({
          ...weakPlan,
          grade: {
            ok: false,
            rejected: [{ path: "**", kind: "bare_top_glob" }],
          },
        }),
      ).code,
    ).toBe("E_SCOPE_POLICY");
  });

  it("P185-E：含非占位命令或无映射（manual 可能）照常放行；无该字段的旧方案 digest 不变", () => {
    expect(evaluateSchemeConfirmation(draft(), undefined, plan()).code).toBe(
      "OK",
    );
    expect(
      evaluateSchemeConfirmation(
        draft(),
        undefined,
        plan({ verification: { commands: [], plain: [], manual_only: true } }),
      ).code,
    ).toBe("OK");
    // 基线 main 53887748 上对同一字面量算出的 digest（施工前实测）。
    expect(scopePlanDigest(legacyPlan())).toBe(
      "f368066f9924dea2aa07335d5c39bfe52e48a81b0b34c1eb9b41f72c43da260b",
    );
    const withField = {
      ...legacyPlan(),
      grade: { ok: true, rejected: [], acceptance: { ok: true, weak: [] } },
    };
    expect(scopePlanDigest(withField)).not.toBe(scopePlanDigest(legacyPlan()));
  });
});
