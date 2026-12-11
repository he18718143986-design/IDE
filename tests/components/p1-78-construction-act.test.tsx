// @vitest-environment jsdom
/**
 * TASK-P1.78：施工幕任务图收口（Q1 选 A′ / Q2 保留旧 Tab / Q3 本地「查看方案」切换）。
 * 覆盖：施工幕中栏呈 graph 插槽、非施工幕不变、缺省 / 非法 stage 降级、
 * 未传 graph 回退、dispute 优先、本地切换行为与离幕复位、testid / 无 Tab 断言、
 * 四幕顶栏仍渲染。只测壳层组件；不测 Daemon、不改 TaskGraphPane 内部。
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StudioViewportShell } from "../../src/components/studio/StudioViewportShell";
import { STUDIO_VIEWPORT_IDS } from "../../src/components/studio/viewport-routing";

const graph = <div data-testid="graph-slot">任务图</div>;
const scheme = <div data-testid="scheme-slot">方案</div>;

describe("TASK-P1.78 施工幕收口", () => {
  it("P178-A：journeyStage=construction 且传 graph 时中栏呈任务图", () => {
    render(
      <StudioViewportShell
        journeyStage="construction"
        scheme={scheme}
        graph={graph}
      />,
    );
    const panel = screen.getByTestId("studio-viewport-panel-construction");
    expect(panel).toHaveAttribute("aria-label", "施工");
    expect(panel).toContainElement(screen.getByTestId("graph-slot"));
    expect(screen.queryByTestId("scheme-slot")).toBeNull();
    expect(screen.queryByTestId("studio-viewport-panel-scheme")).toBeNull();
    expect(screen.getByTestId("studio-construction-hint").textContent).toMatch(
      /项目地图与系统地图在方案页，规范与资产在左栏/,
    );
  });

  it("P178-B：非施工幕呈现不变（scheme / demo / merged 仍呈方案页）", () => {
    for (const stage of ["scheme", "demo", "merged"]) {
      const { unmount } = render(
        <StudioViewportShell
          journeyStage={stage}
          scheme={scheme}
          graph={graph}
        />,
      );
      expect(
        screen.getByTestId("studio-viewport-panel-scheme"),
      ).toHaveAttribute("aria-label", "方案审阅");
      expect(screen.getByTestId("scheme-slot")).toBeInTheDocument();
      expect(screen.queryByTestId("graph-slot")).toBeNull();
      expect(screen.queryByTestId("studio-construction-entry")).toBeNull();
      unmount();
    }
  });

  it("P178-B：缺省 / 非法 / 大小写不符的 journeyStage 降级回方案页、不崩", () => {
    for (const stage of [
      undefined,
      null,
      "",
      "CONSTRUCTION",
      "EXECUTING",
      "bogus",
    ]) {
      const { unmount } = render(
        <StudioViewportShell
          journeyStage={stage}
          scheme={scheme}
          graph={graph}
        />,
      );
      expect(
        screen.getByTestId("studio-viewport-panel-scheme"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("scheme-slot")).toBeInTheDocument();
      expect(screen.queryByTestId("graph-slot")).toBeNull();
      expect(screen.queryByTestId("studio-construction-entry")).toBeNull();
      unmount();
    }
  });

  it("P178-B：施工幕但未传 graph（null / undefined）时回现行方案页", () => {
    for (const g of [undefined, null]) {
      const { unmount } = render(
        <StudioViewportShell
          journeyStage="construction"
          scheme={scheme}
          graph={g}
        />,
      );
      expect(
        screen.getByTestId("studio-viewport-panel-scheme"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("scheme-slot")).toBeInTheDocument();
      expect(screen.queryByTestId("studio-construction-entry")).toBeNull();
      unmount();
    }
  });

  it("优先级：dispute 视口优先于施工幕", () => {
    render(
      <StudioViewportShell
        journeyStage="construction"
        activeViewport="dispute"
        dispute={<div data-testid="dispute-slot">质疑</div>}
        scheme={scheme}
        graph={graph}
      />,
    );
    expect(
      screen.getByTestId("studio-viewport-panel-dispute"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("dispute-slot")).toBeInTheDocument();
    expect(screen.queryByTestId("graph-slot")).toBeNull();
    expect(screen.queryByTestId("studio-construction-entry")).toBeNull();
  });

  it("Q3：本地「查看方案」切换——默认任务图，可切到方案再切回，不动 activeViewport", () => {
    const viewportCalls: string[] = [];
    render(
      <StudioViewportShell
        journeyStage="construction"
        scheme={scheme}
        graph={graph}
        onViewportChange={(vp) => viewportCalls.push(vp)}
      />,
    );
    const toggle = screen.getByTestId("studio-construction-toggle");
    expect(toggle).toHaveAttribute("type", "button");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle.textContent).toBe("查看方案");

    fireEvent.click(toggle);
    expect(
      screen.getByTestId("studio-viewport-panel-scheme"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("scheme-slot")).toBeInTheDocument();
    expect(screen.queryByTestId("graph-slot")).toBeNull();
    // 入口行在施工幕内常驻，可切回
    expect(screen.getByTestId("studio-construction-toggle").textContent).toBe(
      "回到任务图",
    );
    expect(screen.getByTestId("studio-construction-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByTestId("studio-construction-toggle"));
    expect(
      screen.getByTestId("studio-viewport-panel-construction"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("graph-slot")).toBeInTheDocument();
    expect(viewportCalls).toEqual([]);
  });

  it("Q3：离开施工幕后本地切换复位，回到施工幕默认任务图", () => {
    const { rerender } = render(
      <StudioViewportShell
        journeyStage="construction"
        scheme={scheme}
        graph={graph}
      />,
    );
    fireEvent.click(screen.getByTestId("studio-construction-toggle"));
    expect(screen.getByTestId("scheme-slot")).toBeInTheDocument();

    rerender(
      <StudioViewportShell journeyStage="demo" scheme={scheme} graph={graph} />,
    );
    expect(screen.queryByTestId("studio-construction-entry")).toBeNull();

    rerender(
      <StudioViewportShell
        journeyStage="construction"
        scheme={scheme}
        graph={graph}
      />,
    );
    expect(screen.getByTestId("graph-slot")).toBeInTheDocument();
    expect(screen.getByTestId("studio-construction-toggle").textContent).toBe(
      "查看方案",
    );
  });

  it("P178-C：不新增视口 ID / Tab；四幕顶栏仍渲染并标施工幕", () => {
    render(
      <StudioViewportShell
        journeyStage="construction"
        contractRail={<div data-testid="requirement-list">需求</div>}
        scheme={scheme}
        graph={graph}
      />,
    );
    expect([...STUDIO_VIEWPORT_IDS]).toEqual(["scheme"]);
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.queryByTestId("studio-viewport-tabs")).toBeNull();
    expect(screen.queryByTestId("studio-viewport-tab-graph")).toBeNull();
    expect(screen.getByTestId("journey-four-act-progress")).toHaveAttribute(
      "data-journey-stage",
      "construction",
    );
    expect(screen.getByTestId("journey-act-construction")).toHaveAttribute(
      "data-current",
      "true",
    );
    // 已知体验瑕疵（拍板挂账）：顶栏标签与 data-active-viewport 在 readonly 行段，保持原样
    expect(screen.getByTestId("studio-viewport-shell")).toHaveAttribute(
      "data-active-viewport",
      "scheme",
    );
    expect(screen.getByTestId("studio-viewport-shell")).toHaveAttribute(
      "data-single-pane",
      "true",
    );
    expect(screen.getByTestId("studio-contract-rail")).toContainElement(
      screen.getByTestId("requirement-list"),
    );
  });
});
