// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SchemeReviewPane } from "../../src/components/studio/SchemeReviewPane";
import { stubOfflineFetch } from "../../src/tests/setup";
import {
  emptySchemeDraft,
  type SchemeConfirmationDecision,
} from "../../src/lib/journey/scheme-draft";

beforeEach(() => {
  stubOfflineFetch(["/api/knowledge/modules", "/api/supervisor/surface-log"]);
});

function confirmation(
  code: SchemeConfirmationDecision["code"],
  reasons: string[],
): SchemeConfirmationDecision {
  return {
    ok: false,
    code,
    message: "当前方案暂不能确认",
    reasons,
    demo_mode: "none",
  };
}

describe("TASK-P1.86 WeakAcceptanceCard", () => {
  it("逐条展示白话原因，不向用户暴露技术错误码", () => {
    render(
      <SchemeReviewPane
        scheme={emptySchemeDraft({ title: "验收方案" })}
        confirmation={confirmation("E_WEAK_ACCEPTANCE", [
          "登录后应能进入首页",
          "报表应能按月份筛选",
        ])}
        supplementAvailable
        onRequestSupplement={vi.fn()}
      />,
    );

    expect(screen.getByTestId("weak-acceptance-card")).toBeInTheDocument();
    expect(screen.getByText("登录后应能进入首页")).toBeInTheDocument();
    expect(screen.getByText("报表应能按月份筛选")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("E_WEAK_ACCEPTANCE");
    expect(screen.queryByTestId("scheme-confirm-blocked")).toBeNull();
  });

  it("入口经 props 回调发送补充提示", () => {
    const onRequestSupplement = vi.fn();
    render(
      <SchemeReviewPane
        scheme={emptySchemeDraft({ title: "验收方案" })}
        confirmation={confirmation("E_WEAK_ACCEPTANCE", ["缺少可核对的检查"])}
        supplementAvailable
        onRequestSupplement={onRequestSupplement}
      />,
    );

    fireEvent.click(screen.getByTestId("weak-acceptance-request-supplement"));
    expect(onRequestSupplement).toHaveBeenCalledTimes(1);
  });

  it("无现有对话时禁用发送入口", () => {
    render(
      <SchemeReviewPane
        scheme={emptySchemeDraft({ title: "验收方案" })}
        confirmation={confirmation("E_WEAK_ACCEPTANCE", ["缺少可核对的检查"])}
      />,
    );

    expect(
      screen.getByTestId("weak-acceptance-request-supplement"),
    ).toBeDisabled();
  });

  it("E_SCOPE_POLICY 仍保留原有确认阻断提示", () => {
    render(
      <SchemeReviewPane
        scheme={emptySchemeDraft({ title: "验收方案" })}
        confirmation={confirmation("E_SCOPE_POLICY", ["范围不符合策略"])}
      />,
    );

    expect(screen.queryByTestId("weak-acceptance-card")).toBeNull();
    expect(screen.getByTestId("scheme-confirm-blocked")).toHaveTextContent(
      "当前方案暂不能确认",
    );
  });

  it("E_SCOPE_APPROVAL_REQUIRED 仍保留原有授权与确认路径", () => {
    render(
      <SchemeReviewPane
        scheme={emptySchemeDraft({ title: "验收方案" })}
        confirmation={confirmation("E_SCOPE_APPROVAL_REQUIRED", [
          "需要先授权敏感改动",
        ])}
      />,
    );

    expect(screen.queryByTestId("weak-acceptance-card")).toBeNull();
    expect(screen.getByTestId("scope-acceptance-block")).toBeInTheDocument();
    expect(screen.getByTestId("scheme-confirm-blocked")).toHaveTextContent(
      "当前方案暂不能确认",
    );
    expect(screen.getByTestId("scheme-confirm")).toBeEnabled();
  });
});
