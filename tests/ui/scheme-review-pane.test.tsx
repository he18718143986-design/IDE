// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SchemeReviewPane } from "../../src/components/studio/SchemeReviewPane";
import {
  emptySchemeDraft,
  type SchemeDraft,
} from "../../src/lib/journey/scheme-draft";
import { stubOfflineFetch } from "../../src/tests/setup";

beforeEach(() => {
  stubOfflineFetch(["/api/knowledge/modules"]);
});

function makeTestScheme(partial: Partial<SchemeDraft> = {}): SchemeDraft {
  return emptySchemeDraft({
    title: "周末徒步清单方案",
    summary: "为徒步活动提供装备检查与路线规划的一体化工作流方案。",
    modules: ["路线规划", "装备清单", "费用分摊"],
    acceptance: [
      {
        id: "ac-1",
        text: "用户可以查看并勾选徒步必备装备",
        check: "playtest",
      },
    ],
    ...partial,
  });
}

describe("TASK-P1.25 SchemeReviewPane summary presentation fallback", () => {
  it("P125-P2: 方案包含显式 summary 时，直接渲染原摘要内容", () => {
    const scheme = makeTestScheme({
      summary: "这是业务意图编译器完整生成的官方方案摘要。",
    });
    render(<SchemeReviewPane scheme={scheme} />);
    const summaryEl = screen.getByTestId("scheme-summary");
    expect(summaryEl).toBeInTheDocument();
    expect(summaryEl.textContent).toBe(
      "这是业务意图编译器完整生成的官方方案摘要。",
    );
  });

  it("P125-P2: 当方案 summary 为空时（P-403/P-406 实证形态），自动基于模块回填概述，消除空白段落空洞", () => {
    const scheme = makeTestScheme({
      summary: "   ",
      modules: ["路线规划", "装备清单", "费用分摊"],
    });
    render(<SchemeReviewPane scheme={scheme} />);
    const summaryEl = screen.getByTestId("scheme-summary");
    expect(summaryEl).toBeInTheDocument();
    expect(summaryEl.textContent).toBe(
      "包含「路线规划、装备清单、费用分摊」等 3 个核心模块的实施方案。",
    );
    expect(summaryEl.textContent?.trim().length).toBeGreaterThanOrEqual(8);
  });

  it("P125-P2: 当方案 summary 与模块均为空但存在验收时，以首条验收自动回填概述", () => {
    const scheme = makeTestScheme({
      summary: "",
      modules: [],
      acceptance: [
        {
          id: "ac-1",
          text: "打开页面后可以点击导出按钮下载徒步清单",
          check: "auto",
        },
      ],
    });
    render(<SchemeReviewPane scheme={scheme} />);
    const summaryEl = screen.getByTestId("scheme-summary");
    expect(summaryEl).toBeInTheDocument();
    expect(summaryEl.textContent).toBe(
      "以「打开页面后可以点击导出按钮下载徒步清单」为核心验收目标的实施方案。",
    );
  });

  it("P125-P2: 当 summary/模块/验收均为空但有标题时，以标题回填概述", () => {
    const scheme = makeTestScheme({
      title: "极简备忘录",
      summary: "",
      modules: [],
      acceptance: [],
    });
    render(<SchemeReviewPane scheme={scheme} />);
    const summaryEl = screen.getByTestId("scheme-summary");
    expect(summaryEl).toBeInTheDocument();
    expect(summaryEl.textContent).toBe("围绕「极简备忘录」展开的实施方案。");
  });

  it("P125-P2: 当 scheme 为 null 时展示空态提示，保持对外交互契约不破裂", () => {
    render(<SchemeReviewPane scheme={null} />);
    expect(screen.getByTestId("scheme-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("scheme-summary")).toBeNull();
  });
});
