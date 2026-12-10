// @vitest-environment jsdom
/**
 * TASK-P1.76：MermaidCard 源码→图形渲染与失败降级。
 * 桩 mermaid 模块；不改 Daemon / 门禁；不算独立验收。
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MermaidCard } from "../../src/components/studio/SchemeReviewPane";

const renderMock = vi.fn();
const initializeMock = vi.fn();

vi.mock("mermaid", () => ({
  default: {
    initialize: (...args: unknown[]) => initializeMock(...args),
    render: (...args: unknown[]) => renderMock(...args),
  },
}));

beforeEach(() => {
  renderMock.mockReset();
  initializeMock.mockReset();
});

describe("TASK-P1.76 MermaidCard 图形渲染与失败降级", () => {
  it("P176-A：成功渲染时展示图形，不再以源码为主视图", async () => {
    renderMock.mockResolvedValue({
      svg: '<svg data-testid="fake-mermaid-svg"><text>ok</text></svg>',
    });

    render(
      <MermaidCard
        title="主流程"
        source={"flowchart LR\n  A --> B"}
        testId="scheme-mermaid-flow"
      />,
    );

    expect(screen.getByTestId("scheme-mermaid-flow-loading")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId("scheme-mermaid-flow-diagram")).toBeTruthy();
    });

    expect(screen.getByTestId("scheme-mermaid-flow-diagram").innerHTML).toContain(
      "fake-mermaid-svg",
    );
    expect(screen.queryByTestId("scheme-mermaid-flow-source")).toBeNull();
    expect(screen.queryByTestId("scheme-mermaid-flow-fallback")).toBeNull();
    expect(renderMock).toHaveBeenCalled();
    expect(initializeMock).toHaveBeenCalled();
  });

  it("P176-B：渲染失败时回退源码并明示失败，不得空白静默", async () => {
    renderMock.mockRejectedValue(new Error("parse boom"));

    render(
      <MermaidCard
        title="架构示意"
        source={"flowchart TB\n  X[坏]"}
        testId="scheme-mermaid-architecture"
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId("scheme-mermaid-architecture-fallback"),
      ).toBeTruthy();
    });

    const fallback = screen.getByTestId("scheme-mermaid-architecture-fallback");
    expect(fallback.textContent).toContain("图表渲染失败，已回退源码展示");
    expect(fallback.textContent).toContain("parse boom");

    const source = screen.getByTestId("scheme-mermaid-architecture-source");
    expect(source.textContent).toContain("flowchart TB");
    expect(screen.queryByTestId("scheme-mermaid-architecture-diagram")).toBeNull();
  });

  it("P176-B2：渲染返回空 SVG 时同样降级到源码", async () => {
    renderMock.mockResolvedValue({ svg: "   " });

    render(
      <MermaidCard
        title="功能业务模块脑图"
        source={"mindmap\n  root((模块))"}
        testId="scheme-mermaid-mindmap"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("scheme-mermaid-mindmap-fallback")).toBeTruthy();
    });

    expect(screen.getByTestId("scheme-mermaid-mindmap-source").textContent).toContain(
      "mindmap",
    );
    expect(screen.queryByTestId("scheme-mermaid-mindmap-diagram")).toBeNull();
  });

  it("空源码不渲染卡片", () => {
    const { container } = render(
      <MermaidCard
        title="主流程"
        source={"  \n  "}
        testId="scheme-mermaid-empty"
      />,
    );
    expect(container.querySelector('[data-testid="scheme-mermaid-empty"]')).toBeNull();
    expect(renderMock).not.toHaveBeenCalled();
  });
});
