// @vitest-environment jsdom
/**
 * TASK-P1.76：方案页三图两层——数据接线（中栏投影 → 三图字段）+ MermaidCard 图形渲染与失败降级。
 * 桩 mermaid 模块；不改 Daemon / 门禁；不算独立验收。
 */
import {
  describe,
  expect,
  it,
  vi,
  beforeEach,
  beforeAll,
  afterAll,
} from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { stubOfflineFetch } from "../../src/tests/setup";
import {
  MermaidCard,
  SchemeReviewPane,
} from "../../src/components/studio/SchemeReviewPane";
import {
  schemeDraftFromMidpane,
  type SchemeMidpaneView,
} from "../../src/lib/journey/scheme-draft";
import * as schemeDraftMod from "../../src/lib/journey/scheme-draft";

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

// jsdom 无 SVG getBBox；MermaidCard 环境检测缺它即不加载 mermaid。
// 本文件补桩以覆盖渲染路径；「不支持环境」用例临时撤桩。
type BBoxProto = { getBBox?: () => DOMRect };
const svgProto = SVGElement.prototype as unknown as BBoxProto;
const getBBoxStub = () =>
  ({ x: 0, y: 0, width: 100, height: 20 }) as unknown as DOMRect;

beforeAll(() => {
  svgProto.getBBox = getBBoxStub;
});

afterAll(() => {
  delete svgProto.getBBox;
});

function midpane(over: Partial<SchemeMidpaneView> = {}): SchemeMidpaneView {
  return {
    available: true,
    scheme_id: "scheme-p176",
    scheme_revision: 1,
    frozen: false,
    title: "回款看板",
    summary: "财务看回款",
    goals: [{ id: "G1", text: "看清回款" }],
    modules: [
      { id: "M1", name: "回款总览" },
      { id: "M2", name: "逾期提醒" },
    ],
    decisions: [],
    conflicts: [],
    acceptance: [{ id: "AC-1", text: "首页显示回款额" }],
    ...over,
  };
}

describe("TASK-P1.76 数据接线：中栏投影 → 三图字段", () => {
  it("P176-A1：三图由中栏投影 title / modules 生成，非空且与三卡一一对应", () => {
    const spy = vi.spyOn(schemeDraftMod, "rebuildSchemeFromCorpus");
    const draft = schemeDraftFromMidpane(midpane(), null);
    expect(draft).not.toBeNull();
    expect(draft!.mermaidArchitecture.startsWith("flowchart TB")).toBe(true);
    expect(draft!.mermaidArchitecture).toContain("回款看板");
    expect(draft!.mermaidArchitecture).toContain("回款总览");
    expect(draft!.mermaidArchitecture).toContain("逾期提醒");
    expect(draft!.mermaidFlow.startsWith("flowchart LR")).toBe(true);
    expect(draft!.mermaidFlow).toContain("回款总览");
    expect(draft!.mermaidFlow).toContain("S0 --> S1");
    expect(draft!.mermaidMindmap.startsWith("mindmap")).toBe(true);
    expect(draft!.mermaidMindmap).toContain("回款看板");
    expect(draft!.mermaidMindmap).toContain("逾期提醒");
    // 不走语料路径
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("P176-A2：中栏投影无模块时三图为空串（空态合法，不编造默认流程）", () => {
    const draft = schemeDraftFromMidpane(midpane({ modules: [] }), null);
    expect(draft).not.toBeNull();
    expect(draft!.mermaidArchitecture).toBe("");
    expect(draft!.mermaidFlow).toBe("");
    expect(draft!.mermaidMindmap).toBe("");
    // 不出现 buildMermaidFlow 的空模块默认流程文案
    expect(draft!.mermaidFlow).not.toContain("说出需求");
  });

  it("P176-A3：三图内容只含中栏投影内容，不含其他来源文本", () => {
    const draft = schemeDraftFromMidpane(
      midpane({ modules: [{ id: "M1", name: "唯一模块" }] }),
      null,
    );
    const all = [
      draft!.mermaidArchitecture,
      draft!.mermaidFlow,
      draft!.mermaidMindmap,
    ].join("\n");
    expect(all).toContain("唯一模块");
    expect(all).not.toContain("回款总览");
    expect(all).not.toContain("方案审阅");
  });
});

describe("TASK-P1.76 方案页主路径三图卡可见", () => {
  it("P176-B0：中栏投影映射的方案在方案页出三张图卡并渲染为图形", async () => {
    stubOfflineFetch(["/api/knowledge/modules"]);
    renderMock.mockImplementation(async (id: string) => ({
      svg: `<svg data-testid="fake-${id}"><text>ok</text></svg>`,
    }));
    const draft = schemeDraftFromMidpane(midpane(), null);
    render(<SchemeReviewPane scheme={draft} ledgerAbsent={false} />);
    for (const id of [
      "scheme-mermaid-architecture",
      "scheme-mermaid-flow",
      "scheme-mermaid-mindmap",
    ]) {
      expect(screen.getByTestId(id)).toBeTruthy();
      await waitFor(() => {
        expect(screen.getByTestId(`${id}-diagram`)).toBeTruthy();
      });
      expect(screen.queryByTestId(`${id}-source`)).toBeNull();
    }
    expect(renderMock).toHaveBeenCalledTimes(3);
    // 本文件首个渲染用例：mermaid 以 strict 安全级别初始化一次
    expect(initializeMock).toHaveBeenCalledTimes(1);
    expect(initializeMock.mock.calls[0][0]).toMatchObject({
      startOnLoad: false,
      securityLevel: "strict",
    });
    const sources = renderMock.mock.calls.map((c) => String(c[1]));
    expect(sources.some((s) => s.startsWith("flowchart TB"))).toBe(true);
    expect(sources.some((s) => s.startsWith("flowchart LR"))).toBe(true);
    expect(sources.some((s) => s.startsWith("mindmap"))).toBe(true);
  });
});

describe("TASK-P1.76 MermaidCard 图形渲染与失败降级", () => {
  it("P176-B1：成功渲染时展示图形，不再以源码为主视图", async () => {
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

    expect(
      screen.getByTestId("scheme-mermaid-flow-diagram").innerHTML,
    ).toContain("fake-mermaid-svg");
    expect(screen.queryByTestId("scheme-mermaid-flow-source")).toBeNull();
    expect(screen.queryByTestId("scheme-mermaid-flow-fallback")).toBeNull();
    expect(renderMock).toHaveBeenCalled();
  });

  it("P176-C1：渲染失败时回退源码并明示失败，不得空白静默", async () => {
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
    expect(
      screen.queryByTestId("scheme-mermaid-architecture-diagram"),
    ).toBeNull();
  });

  it("P176-C2：渲染返回空 SVG 时同样降级到源码", async () => {
    renderMock.mockResolvedValue({ svg: "   " });

    render(
      <MermaidCard
        title="功能业务模块脑图"
        source={"mindmap\n  root((模块))"}
        testId="scheme-mermaid-mindmap"
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId("scheme-mermaid-mindmap-fallback"),
      ).toBeTruthy();
    });

    expect(
      screen.getByTestId("scheme-mermaid-mindmap-source").textContent,
    ).toContain("mindmap");
    expect(screen.queryByTestId("scheme-mermaid-mindmap-diagram")).toBeNull();
  });

  it("P176-C3：环境缺 getBBox 时不加载 mermaid，直接回退源码并写明不支持", async () => {
    delete svgProto.getBBox;
    try {
      render(
        <MermaidCard
          title="主流程"
          source={"flowchart LR\n  A --> B"}
          testId="scheme-mermaid-nobbox"
        />,
      );
      await waitFor(() => {
        expect(
          screen.getByTestId("scheme-mermaid-nobbox-fallback"),
        ).toBeTruthy();
      });
      expect(
        screen.getByTestId("scheme-mermaid-nobbox-fallback").textContent,
      ).toContain("当前环境不支持图形渲染");
      expect(
        screen.getByTestId("scheme-mermaid-nobbox-source").textContent,
      ).toContain("flowchart LR");
      expect(screen.queryByTestId("scheme-mermaid-nobbox-diagram")).toBeNull();
      expect(renderMock).not.toHaveBeenCalled();
      expect(initializeMock).not.toHaveBeenCalled();
    } finally {
      svgProto.getBBox = getBBoxStub;
    }
  });

  it("空源码不渲染卡片", () => {
    const { container } = render(
      <MermaidCard
        title="主流程"
        source={"  \n  "}
        testId="scheme-mermaid-empty"
      />,
    );
    expect(
      container.querySelector('[data-testid="scheme-mermaid-empty"]'),
    ).toBeNull();
    expect(renderMock).not.toHaveBeenCalled();
  });
});
