import { useEffect, useState, type ReactNode } from "react";
import type { PresentationState } from "@/lib/state/presentation-state";
import { JourneyFourActProgress } from "@/components/studio/JourneyFourActProgress";

/**
 * Studio 工作台外壳（TASK-C.18：单页方案审阅；TASK-J.23：支持挂载与切入质疑自查；
 * TASK-P1.75：中栏壳顶栏挂四幕旅程进度条）。
 *
 * - 中间主工作页默认挂「方案审阅」
 * - 支持在质疑触发或用户切换时切入「质疑自查」面板（J.23 纯接线挂载）
 * - 左侧「选合同 / 规范与资产」栏（C.16 保留）
 * - 顶栏常驻四幕进度（只消费已存 journey_*，不重算）
 */
export interface StudioViewportShellProps {
  presentationState?: PresentationState | null | undefined;
  presentationMessage?: string | null | undefined;
  /** TASK-P1.75：Daemon 已存旅程投影（缺省则进度条降级） */
  journeyStage?: string | null | undefined;
  journeySubstate?: string | null | undefined;
  journeyArchived?: boolean | null | undefined;
  /** 活动视口标识（"scheme" | "dispute" 等） */
  activeViewport?: string | undefined;
  onViewportChange?: ((viewport: string) => void) | undefined;
  contractRail?: ReactNode | undefined;
  /**
   * C.18：主方案内容。优先使用；未传时回退拼旧插槽（兼容过渡测试）。
   */
  scheme?: ReactNode | undefined;
  /** TASK-J.23：质疑自查面板 */
  dispute?: ReactNode | undefined;
  /** @deprecated C.18 日常不再展示；仅 fallback */
  demo?: ReactNode | undefined;
  /**
   * TASK-P1.78：施工幕任务图。仅当 journeyStage === "construction" 且传入时，
   * 中栏改呈此插槽（任务图为主）；未传 / 非施工幕 / 缺省或非法 stage 时回现行方案页。
   */
  graph?: ReactNode | undefined;
  contract?: ReactNode | undefined;
  playtest?: ReactNode | undefined;
}

export function StudioViewportShell(props: StudioViewportShellProps) {
  const presentationState = props.presentationState ?? null;
  const activeViewport = props.activeViewport ?? "scheme";
  const isDispute = activeViewport === "dispute" && Boolean(props.dispute);

  // TASK-P1.78：施工幕收口——只认 Daemon 已存 journey_stage 精确值 "construction"，
  // 且必须传入 graph 插槽；dispute 优先。不新增视口 ID、不动 activeViewport。
  const isConstructionAct =
    !isDispute &&
    props.journeyStage === "construction" &&
    props.graph !== undefined &&
    props.graph !== null &&
    props.graph !== false;
  // 施工幕内「查看方案」本地切换（组件本地 state，非视口 / 非 Tab）；离开施工幕即复位。
  const [constructionPeekScheme, setConstructionPeekScheme] = useState(false);
  useEffect(() => {
    if (!isConstructionAct) setConstructionPeekScheme(false);
  }, [isConstructionAct]);
  const showConstructionGraph = isConstructionAct && !constructionPeekScheme;

  const mainContent = isDispute
    ? props.dispute
    : showConstructionGraph
      ? props.graph
      : (props.scheme ??
        props.contract ??
        props.demo ?? (
          <div className="p-4 text-xs text-muted-foreground">暂无方案内容</div>
        ));

  const main = (
    <div
      data-testid="studio-viewport-shell"
      data-single-pane="true"
      data-active-viewport={isDispute ? "dispute" : "scheme"}
      data-presentation-state={presentationState ?? ""}
      className="flex h-full min-h-0 flex-1 flex-col"
    >
      <div
        data-testid="studio-viewport-header"
        className="flex shrink-0 flex-col gap-1 border-b border-border px-3 py-1.5"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <JourneyFourActProgress
            journeyStage={props.journeyStage}
            journeySubstate={props.journeySubstate}
            journeyArchived={props.journeyArchived}
          />
          {props.presentationMessage ? (
            <span
              data-testid="studio-presentation-message"
              className="ml-auto max-w-[40%] truncate text-[11px] text-muted-foreground"
              title={props.presentationMessage}
            >
              {props.presentationMessage}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-foreground">
            {isDispute ? "质疑自查" : "方案审阅"}
          </span>
          {isDispute && props.onViewportChange ? (
            <button
              type="button"
              data-testid="studio-back-to-scheme"
              onClick={() => props.onViewportChange?.("scheme")}
              className="rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              返回方案审阅
            </button>
          ) : null}
        </div>
      </div>

      <div
        data-testid="studio-viewport-content"
        className="relative min-h-0 flex-1 overflow-hidden"
      >
        <div
          role="region"
          aria-label={
            isDispute ? "质疑自查" : showConstructionGraph ? "施工" : "方案审阅"
          }
          data-testid={
            isDispute
              ? "studio-viewport-panel-dispute"
              : showConstructionGraph
                ? "studio-viewport-panel-construction"
                : "studio-viewport-panel-scheme"
          }
          data-active="true"
          className="absolute inset-0 flex min-h-0 flex-col overflow-auto"
        >
          {isConstructionAct ? (
            <div
              data-testid="studio-construction-entry"
              className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-muted/20 px-3 py-1 text-[11px] text-muted-foreground"
            >
              <span data-testid="studio-construction-hint">
                ②
                施工：任务图为主视图。项目地图与系统地图在方案页，规范与资产在左栏。
              </span>
              <button
                type="button"
                data-testid="studio-construction-toggle"
                aria-pressed={constructionPeekScheme}
                onClick={() => setConstructionPeekScheme((v) => !v)}
                className="ml-auto rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {constructionPeekScheme ? "回到任务图" : "查看方案"}
              </button>
            </div>
          ) : null}
          {mainContent}
        </div>
      </div>
    </div>
  );

  if (!props.contractRail) {
    return main;
  }

  return (
    <div data-testid="studio-with-rail" className="flex h-full min-h-0 flex-1">
      <aside
        data-testid="studio-contract-rail"
        className="flex w-56 shrink-0 flex-col overflow-auto border-r border-border bg-muted/20"
      >
        {props.contractRail}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{main}</div>
    </div>
  );
}
