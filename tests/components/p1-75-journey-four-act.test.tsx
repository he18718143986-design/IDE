// @vitest-environment jsdom
/**
 * TASK-P1.75：四幕旅程进度条组件测试。
 * 覆盖幕次高亮 / 缺省投影 / 非法态降级 / aborted / archived。
 * 不改 journey-stage 投影算法；不测 Daemon。
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  JourneyFourActProgress,
  JOURNEY_FOUR_ACTS,
  resolveJourneyActPresentation,
} from "../../src/components/studio/JourneyFourActProgress";
import { StudioViewportShell } from "../../src/components/studio/StudioViewportShell";

describe("TASK-P1.75 resolveJourneyActPresentation", () => {
  it("P175-A：四幕合法 stage 映射到对应步进下标", () => {
    expect(resolveJourneyActPresentation("scheme").currentActIndex).toBe(0);
    expect(resolveJourneyActPresentation("construction").currentActIndex).toBe(
      1,
    );
    expect(resolveJourneyActPresentation("playtest").currentActIndex).toBe(2);
    expect(resolveJourneyActPresentation("merged").currentActIndex).toBe(3);
  });

  it("P175-B：缺省投影降级 missing，不高亮", () => {
    for (const v of [undefined, null, ""] as const) {
      const r = resolveJourneyActPresentation(v);
      expect(r.degrade).toBe("missing");
      expect(r.currentActIndex).toBe(-1);
      expect(r.stage).toBeNull();
    }
  });

  it("P175-C：非法 stage 降级 invalid，不高亮", () => {
    const r = resolveJourneyActPresentation("not_a_real_stage");
    expect(r.degrade).toBe("invalid");
    expect(r.currentActIndex).toBe(-1);
    expect(r.stage).toBeNull();
  });

  it("P175-D：aborted 不占四幕步进，currentActIndex=-1", () => {
    const r = resolveJourneyActPresentation("aborted");
    expect(r.degrade).toBeNull();
    expect(r.stage).toBe("aborted");
    expect(r.currentActIndex).toBe(-1);
  });
});

describe("TASK-P1.75 JourneyFourActProgress 幕次高亮", () => {
  it.each(JOURNEY_FOUR_ACTS.map((a) => a.id))(
    "当前幕 %s 高亮，其余按 past/future",
    (stage) => {
      render(<JourneyFourActProgress journeyStage={stage} />);
      const root = screen.getByTestId("journey-four-act-progress");
      expect(root).toHaveAttribute("data-journey-stage", stage);
      expect(root).toHaveAttribute("data-degrade", "");

      const currentIndex = JOURNEY_FOUR_ACTS.findIndex((a) => a.id === stage);
      for (const [i, act] of JOURNEY_FOUR_ACTS.entries()) {
        const el = screen.getByTestId(`journey-act-${act.id}`);
        if (i === currentIndex) {
          expect(el).toHaveAttribute("data-current", "true");
          expect(el).toHaveAttribute("data-state", "current");
        } else if (i < currentIndex) {
          expect(el).toHaveAttribute("data-current", "false");
          expect(el).toHaveAttribute("data-state", "past");
        } else {
          expect(el).toHaveAttribute("data-current", "false");
          expect(el).toHaveAttribute("data-state", "future");
        }
      }
    },
  );

  it("子态合法时展示白话标签", () => {
    render(
      <JourneyFourActProgress
        journeyStage="scheme"
        journeySubstate="plan_demo"
      />,
    );
    expect(screen.getByTestId("journey-substate-label")).toHaveTextContent(
      "Demo 试看",
    );
  });

  it("merged + journey_archived 显示已归档标记", () => {
    render(
      <JourneyFourActProgress journeyStage="merged" journeyArchived={true} />,
    );
    expect(screen.getByTestId("journey-archived-badge")).toHaveTextContent(
      "已归档",
    );
  });
});

describe("TASK-P1.75 缺省 / 非法 / aborted 降级呈现", () => {
  it("缺省投影：四幕均非 current，显示「旅程投影未就绪」", () => {
    render(<JourneyFourActProgress />);
    const root = screen.getByTestId("journey-four-act-progress");
    expect(root).toHaveAttribute("data-degrade", "missing");
    for (const act of JOURNEY_FOUR_ACTS) {
      expect(screen.getByTestId(`journey-act-${act.id}`)).toHaveAttribute(
        "data-current",
        "false",
      );
      expect(screen.getByTestId(`journey-act-${act.id}`)).toHaveAttribute(
        "data-state",
        "future",
      );
    }
    expect(screen.getByTestId("journey-degrade-missing")).toHaveTextContent(
      "旅程投影未就绪",
    );
  });

  it("非法投影：显示「旅程投影异常」，不高亮", () => {
    render(<JourneyFourActProgress journeyStage="EXECUTING" />);
    expect(screen.getByTestId("journey-four-act-progress")).toHaveAttribute(
      "data-degrade",
      "invalid",
    );
    expect(screen.getByTestId("journey-degrade-invalid")).toHaveTextContent(
      "旅程投影异常",
    );
    expect(screen.queryByTestId("journey-degrade-missing")).toBeNull();
  });

  it("aborted：四幕不高亮，旁挂「已放弃」", () => {
    render(
      <JourneyFourActProgress
        journeyStage="aborted"
        journeySubstate="aborted"
      />,
    );
    const root = screen.getByTestId("journey-four-act-progress");
    expect(root).toHaveAttribute("data-aborted", "true");
    expect(root).toHaveAttribute("data-journey-stage", "aborted");
    for (const act of JOURNEY_FOUR_ACTS) {
      expect(screen.getByTestId(`journey-act-${act.id}`)).toHaveAttribute(
        "data-current",
        "false",
      );
    }
    expect(screen.getByTestId("journey-aborted-badge")).toHaveTextContent(
      "已放弃",
    );
  });
});

describe("TASK-P1.75 StudioViewportShell 挂载四幕条", () => {
  it("壳层顶栏渲染进度条并传入 journey_*", () => {
    render(
      <StudioViewportShell
        journeyStage="construction"
        journeySubstate="build_running"
        scheme={<div>scheme</div>}
      />,
    );
    expect(screen.getByTestId("journey-four-act-progress")).toHaveAttribute(
      "data-journey-stage",
      "construction",
    );
    expect(screen.getByTestId("journey-act-construction")).toHaveAttribute(
      "data-current",
      "true",
    );
    expect(screen.getByTestId("journey-substate-label")).toHaveTextContent(
      "进行中",
    );
  });
});
