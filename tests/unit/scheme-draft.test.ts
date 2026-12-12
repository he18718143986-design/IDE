import { describe, expect, it } from "vitest";
import {
  emptySchemeDraft,
  evaluateSchemeAcceptanceQuality,
  formatSchemeAsIntent,
  isReviewableScheme,
  resolveSchemeSummaryFallback,
} from "../../src/lib/journey/scheme-draft";
import { INTENT_COMPILER_SYSTEM_PROMPT } from "../../daemon/supervisor/intent-compiler/system-prompt";
import type { ScopePlan } from "../../src/lib/journey/scope-plan";

describe("TASK-P1.25 scheme-draft summary gate and fallback remediation", () => {
  it("P125-P1: 意图编译器系统提示词明确要求生成 set_summary 业务概述并避免空摘要", () => {
    expect(INTENT_COMPILER_SYSTEM_PROMPT).toContain("set_summary");
    expect(INTENT_COMPILER_SYSTEM_PROMPT).toContain(
      "禁止生成空字符串或纯无意义标点",
    );
    expect(INTENT_COMPILER_SYSTEM_PROMPT).toContain(
      "严禁在输出结构化模块的同时留空 summary",
    );
  });

  describe("P125-P2: resolveSchemeSummaryFallback 兜底回填保护", () => {
    it("当 summary 存在有效内容时直接使用原摘要", () => {
      const summary = resolveSchemeSummaryFallback({
        title: "工程看板",
        summary: "这是官方真实填写的完整业务方案概述。",
        modules: ["看板模块"],
      });
      expect(summary).toBe("这是官方真实填写的完整业务方案概述。");
    });

    it("当 summary 为空但包含结构化模块时，自动基于模块名派生摘要", () => {
      const summary = resolveSchemeSummaryFallback({
        title: "周末徒步清单",
        summary: "   ",
        modules: ["路线规划", "装备清单", "费用分摊"],
      });
      expect(summary).toBe(
        "包含「路线规划、装备清单、费用分摊」等 3 个核心模块的实施方案。",
      );
    });

    it("当模块超过 3 个时，派生摘要截取前 3 个并追加等字", () => {
      const summary = resolveSchemeSummaryFallback({
        title: "综合协作平台",
        summary: "",
        modules: ["用户中心", "权限管控", "日志审计", "通知中心"],
      });
      expect(summary).toBe(
        "包含「用户中心、权限管控、日志审计等」等 4 个核心模块的实施方案。",
      );
    });

    it("当 summary 为空、模块为空，但有验收标准时，以首条验收派生摘要", () => {
      const summary = resolveSchemeSummaryFallback({
        title: "极简任务单",
        summary: "",
        modules: [],
        acceptance: [{ text: "点击按钮后可以成功导出表格数据" }],
      });
      expect(summary).toBe(
        "以「点击按钮后可以成功导出表格数据」为核心验收目标的实施方案。",
      );
    });

    it("当 summary、模块、验收均为空时，以标题派生摘要", () => {
      const summary = resolveSchemeSummaryFallback({
        title: "快速实验工具",
        summary: "",
        modules: [],
        acceptance: [],
      });
      expect(summary).toBe("围绕「快速实验工具」展开的实施方案。");
    });

    it("当所有内容均为空时返回空字符串", () => {
      const summary = resolveSchemeSummaryFallback({
        title: "",
        summary: "",
        modules: [],
        acceptance: [],
      });
      expect(summary).toBe("");
    });
  });

  describe("P125-P2 / P125-P3: isReviewableScheme 门禁判定与宽容条件保护", () => {
    it("标题不足 2 字符的草案直接拒绝", () => {
      const draft = emptySchemeDraft({
        title: "a",
        summary: "有效业务方案详细概述文本",
        modules: ["核心模块"],
      });
      expect(isReviewableScheme(draft)).toBe(false);
    });

    it("标题合格且 summary >= 8 字符时允许审阅", () => {
      const draft = emptySchemeDraft({
        title: "日程规划",
        summary: "有效业务方案详细概述文本",
        modules: [],
      });
      expect(isReviewableScheme(draft)).toBe(true);
    });

    it("标题合格、summary 为空，但有至少 1 个结构化模块时保持宽容放行（不破坏既有用途）", () => {
      const draft = emptySchemeDraft({
        title: "日程规划",
        summary: "",
        modules: ["日程日历视图"],
      });
      expect(isReviewableScheme(draft)).toBe(true);
    });

    it("标题合格但 summary 与模块均为空时拒绝审阅", () => {
      const draft = emptySchemeDraft({
        title: "日程规划",
        summary: "",
        modules: [],
      });
      expect(isReviewableScheme(draft)).toBe(false);
    });
  });

  describe("P125-P2 / P125-P3: formatSchemeAsIntent 白话意图整合", () => {
    it("空 summary 方案在格式化为意图时自动应用回填摘要，不丢失核心描述", () => {
      const draft = emptySchemeDraft({
        title: "工程协同平台",
        summary: "",
        modules: ["项目管理", "任务派发"],
      });
      const intent = formatSchemeAsIntent(draft);
      expect(intent).toContain("工程协同平台");
      expect(intent).toContain(
        "包含「项目管理、任务派发」等 2 个核心模块的实施方案。",
      );
      expect(intent).toContain("模块：项目管理、任务派发");
    });
  });
});

describe("TASK-P1.85 / L-11 shared acceptance quality preflight", () => {
  const makeDraft = () => {
    const draft = emptySchemeDraft({
      title: "项目验收方案",
      summary: "用于验证方案冻结验收质量的测试方案",
      modules: ["核心模块"],
    });
    draft.acceptance = [
      { id: "a1", text: "验收条件需要有可执行验证", check: "auto" },
    ];
    // HTTP freeze may receive an already-frozen draft; quality preflight must not
    // depend on the full confirmation predicate's frozen-state rejection.
    draft.frozen = true;
    return draft;
  };

  const makePlan = (acceptance?: ScopePlan["grade"]["acceptance"]) =>
    ({
      scheme_revision: 1,
      plan_digest: "digest",
      areas: [],
      never_touch: [],
      needs_approval: [],
      verification: { commands: [], plain: [], manual_only: false },
      budget: { limits: {}, plain: "" },
      grade: {
        ok: true,
        rejected: [],
        ...(acceptance === undefined ? {} : { acceptance }),
      },
    }) as unknown as ScopePlan;

  it("rejects a fresh ScopePlan that already records weak acceptance", () => {
    const result = evaluateSchemeAcceptanceQuality(
      makeDraft(),
      makePlan({
        ok: false,
        weak: [{ id: "a1", reason: "只有占位命令" }],
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.reasons).toContain(
      "验收「验收条件需要有可执行验证」：只有占位命令",
    );
  });

  it("allows explicitly declared manual-only verification", () => {
    const plan = makePlan();
    plan.verification.manual_only = true;
    const result = evaluateSchemeAcceptanceQuality(makeDraft(), plan);
    expect(result).toEqual({ ok: true, reasons: [] });
  });

  it("rejects empty automatic verification when manual-only is not declared", () => {
    const result = evaluateSchemeAcceptanceQuality(makeDraft(), makePlan());
    expect(result.ok).toBe(false);
    expect(result.reasons[0]).toContain("没有声明手动确认");
  });

  it("does not allow a supplied rejection to be washed away by a fresh recomputation", () => {
    const result = evaluateSchemeAcceptanceQuality(
      makeDraft(),
      makePlan({
        ok: false,
        weak: [{ id: "a1", reason: "预计算发现弱验收" }],
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.reasons[0]).toContain("预计算发现弱验收");
  });
});
