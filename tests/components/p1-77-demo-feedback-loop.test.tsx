// @vitest-environment jsdom
/**
 * TASK-P1.77：方案页 Demo「修改原型」回流（Q1 = A：增强 scheme-demo-embed；Q2 = 不自动聚焦）。
 *
 * - 回流入口只在「未冻结 + 有 Demo 地址」时出现；展开后给白话引导并回调 onReviseDemo。
 * - 回流本身不触发生成 / 重试 / 确认（不调 Daemon、不新增接口）。
 * - 既有闭环（内嵌 / 失败重试 / 显式降级 / 确认 / 过期 / 已确认 / 生成）与 data-testid 不变。
 * - 方案页只有一套 Demo 预览，DemoPreviewPane 不挂载。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { stubOfflineFetch } from "../../src/tests/setup";
import { fireEvent, render, screen } from "@testing-library/react";
import { SchemeReviewPane } from "../../src/components/studio/SchemeReviewPane";
import {
  confirmSchemeDecision,
  rebuildSchemeFromCorpus,
  resolveSchemeConflict,
  type DemoGate,
  type SchemeDraft,
} from "../../src/lib/journey/scheme-draft";

const DEMO_URL = "http://127.0.0.1:4101/";

beforeEach(() => {
  stubOfflineFetch(["/api/knowledge/modules"]);
});

function readyScheme(): SchemeDraft {
  let scheme = rebuildSchemeFromCorpus(
    null,
    "工程进度管控，财务数据匹配，进度预警，财务预算预警，月度报表。先跑通也要界面一次到位。",
  );
  for (const c of scheme.conflicts) {
    scheme = resolveSchemeConflict(scheme, c.id, c.options[0]!.id);
  }
  for (const d of scheme.decisions) {
    scheme = confirmSchemeDecision(scheme, d.id);
  }
  return {
    ...scheme,
    acceptance: [
      { id: "ac-1", text: "页面能打开并看到进度数字", check: "playtest" },
    ],
  };
}

function gate(scheme: SchemeDraft, over: Partial<DemoGate> = {}): DemoGate {
  return {
    status: "ready",
    scheme_revision: scheme.scheme_revision,
    decision_revision: null,
    ...over,
  };
}

describe("TASK-P1.77 修改原型回流入口", () => {
  it("前置：夹具方案已达 demoReady", () => {
    expect(readyScheme().demoReady).toBe(true);
  });

  it("没有 Demo 地址时不出现回流入口", () => {
    const scheme = readyScheme();
    render(<SchemeReviewPane scheme={scheme} />);
    expect(screen.queryByTestId("scheme-demo-revise")).toBeNull();
    expect(screen.getByTestId("scheme-generate-demo")).toHaveTextContent(
      "生成 Demo",
    );
  });

  it("方案已冻结时不出现回流入口", () => {
    const scheme = { ...readyScheme(), frozen: true };
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
      />,
    );
    expect(screen.queryByTestId("scheme-demo-revise")).toBeNull();
  });

  it("有 Demo 地址时出现「修改原型」，默认收起引导", () => {
    const scheme = readyScheme();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
      />,
    );
    const revise = screen.getByTestId("scheme-demo-revise");
    expect(revise.tagName).toBe("DETAILS");
    expect(revise).not.toHaveAttribute("open");
    expect(screen.getByTestId("scheme-demo-revise-toggle")).toHaveTextContent(
      "修改原型",
    );
    expect(screen.getByTestId("scheme-demo-revise-guide")).not.toBeVisible();
  });

  it("点击「修改原型」展开白话引导并回调 onReviseDemo，不触发生成/重试/确认", () => {
    const scheme = readyScheme();
    const onReviseDemo = vi.fn();
    const onGenerateDemo = vi.fn();
    const onRetryDemo = vi.fn();
    const onConfirmDemo = vi.fn();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
        onReviseDemo={onReviseDemo}
        onGenerateDemo={onGenerateDemo}
        onRetryDemo={onRetryDemo}
        onConfirmDemo={onConfirmDemo}
      />,
    );
    fireEvent.click(screen.getByTestId("scheme-demo-revise-toggle"));
    const revise = screen.getByTestId("scheme-demo-revise");
    expect(revise).toHaveAttribute("open");
    fireEvent(revise, new Event("toggle"));
    expect(onReviseDemo).toHaveBeenCalledTimes(1);
    const guide = screen.getByTestId("scheme-demo-revise-guide");
    expect(guide).toBeVisible();
    expect(guide).toHaveTextContent("在右栏说想怎么改");
    expect(guide).toHaveTextContent("重新生成 Demo");
    expect(onGenerateDemo).not.toHaveBeenCalled();
    expect(onRetryDemo).not.toHaveBeenCalled();
    expect(onConfirmDemo).not.toHaveBeenCalled();
  });

  it("收起时不回调；未传 onReviseDemo 时展开不抛错", () => {
    const scheme = readyScheme();
    const onReviseDemo = vi.fn();
    const { unmount } = render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
        onReviseDemo={onReviseDemo}
      />,
    );
    const revise = screen.getByTestId("scheme-demo-revise");
    revise.removeAttribute("open");
    fireEvent(revise, new Event("toggle"));
    expect(onReviseDemo).not.toHaveBeenCalled();
    unmount();

    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
      />,
    );
    const bare = screen.getByTestId("scheme-demo-revise");
    expect(() => {
      bare.setAttribute("open", "");
      fireEvent(bare, new Event("toggle"));
    }).not.toThrow();
  });
});

describe("TASK-P1.77 既有 Demo 闭环不回退 · 单一 Demo 面", () => {
  it("内嵌 iframe 写法与 testid 不变；只有一套 Demo 预览，DemoPreviewPane 不挂载", () => {
    const scheme = readyScheme();
    const { container } = render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoStatus="RUNNING"
        demoGate={gate(scheme)}
      />,
    );
    const embed = screen.getByTestId("scheme-demo-embed");
    const iframe = embed.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute("src", DEMO_URL);
    expect(iframe).toHaveAttribute("sandbox", "allow-scripts");
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(screen.queryByTestId("demo-preview-pane")).toBeNull();
    expect(screen.queryByTestId("demo-revise")).toBeNull();
  });

  it("就绪未确认：确认按钮可用并回调", () => {
    const scheme = readyScheme();
    const onConfirmDemo = vi.fn();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
        onConfirmDemo={onConfirmDemo}
      />,
    );
    expect(
      screen.getByText("请先试玩，并显式确认用于当前方案。"),
    ).toBeInTheDocument();
    const confirm = screen.getByTestId("scheme-demo-confirm");
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirmDemo).toHaveBeenCalledTimes(1);
  });

  it("过期：提示重新生成、确认禁用，回流入口仍在", () => {
    const scheme = readyScheme();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme, { scheme_revision: scheme.scheme_revision - 1 })}
      />,
    );
    expect(
      screen.getByText(
        "方案已改过，这个 Demo 与当前版本不对应。请重新生成后再确认。",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("scheme-demo-confirm")).toBeDisabled();
    expect(screen.getByTestId("scheme-demo-revise")).toBeInTheDocument();
    expect(screen.getByTestId("scheme-generate-demo")).toHaveTextContent(
      "重新生成 Demo",
    );
  });

  it("失败：重试与显式降级按钮不变", () => {
    const scheme = readyScheme();
    const onRetryDemo = vi.fn();
    const onAcceptDegradedDemo = vi.fn();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoGate={gate(scheme, { status: "failed" })}
        onRetryDemo={onRetryDemo}
        onAcceptDegradedDemo={onAcceptDegradedDemo}
      />,
    );
    expect(screen.getByTestId("scheme-demo-failed")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("scheme-demo-retry"));
    fireEvent.click(screen.getByTestId("scheme-demo-accept-degraded"));
    expect(onRetryDemo).toHaveBeenCalledTimes(1);
    expect(onAcceptDegradedDemo).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("scheme-demo-revise")).toBeNull();
  });

  it("已确认：提示不变", () => {
    const scheme = readyScheme();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme, { decision_revision: scheme.scheme_revision })}
      />,
    );
    expect(screen.getByTestId("scheme-demo-confirmed")).toHaveTextContent(
      "Demo 已对当前方案确认。",
    );
    expect(screen.queryByTestId("scheme-demo-confirm")).toBeNull();
  });

  it("生成中：生成按钮禁用并显示生成中", () => {
    const scheme = readyScheme();
    render(
      <SchemeReviewPane
        scheme={scheme}
        demoUrl={DEMO_URL}
        demoGate={gate(scheme)}
        demoBusy
      />,
    );
    const btn = screen.getByTestId("scheme-generate-demo");
    expect(btn).toBeDisabled();
    expect(btn).toHaveTextContent("生成中…");
  });
});
