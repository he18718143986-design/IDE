/**
 * TASK-P1.75：四幕旅程进度条（方案 → 施工 → 试玩 → 已合入）。
 *
 * 只消费 Daemon 已存 `journey_stage` / `journey_substate` / `journey_archived`，
 * 禁止从 lifecycle / delivery / presentation 自行重算幕次。
 *
 * 落点选型（专报）：挂在 Studio 中栏壳（StudioViewportShell）顶栏，
 * 与 §16.1「中栏顶部常驻四步进度条」对齐；不放工作台全局顶栏。
 *
 * aborted：不占四幕步进位，旁挂「已放弃」标记；四幕均不高亮。
 */
import {
  JOURNEY_STAGES,
  JOURNEY_SUBSTATES,
  type JourneyStage,
  type JourneySubstate,
} from "@/lib/state/journey-stage";

/** 主旅程四幕（不含 aborted） */
export const JOURNEY_FOUR_ACTS = [
  { id: "scheme", label: "方案", step: 1 },
  { id: "construction", label: "施工", step: 2 },
  { id: "playtest", label: "试玩", step: 3 },
  { id: "merged", label: "已合入", step: 4 },
] as const;

export type JourneyFourActId = (typeof JOURNEY_FOUR_ACTS)[number]["id"];

const FOUR_ACT_IDS: readonly JourneyFourActId[] = JOURNEY_FOUR_ACTS.map(
  (a) => a.id,
);

const STAGE_SET = new Set<string>(JOURNEY_STAGES);
const SUBSTATE_SET = new Set<string>(JOURNEY_SUBSTATES);

/** 子态白话（粒度：§16.2 表行名，开工默认） */
export const JOURNEY_SUBSTATE_LABELS: Readonly<Record<JourneySubstate, string>> =
  {
    plan_chatting: "聊天中",
    plan_demo: "Demo 试看",
    plan_handoff: "交接中",
    plan_project_mapping: "整理项目地图",
    build_running: "进行中",
    build_checking: "自动检查",
    build_rework: "返工",
    waiting_for_you: "等你决定",
    build_stopping: "正在停止",
    playtest_live: "体验中",
    playtest_inspecting: "自查中",
    playtest_conflict: "项目有新改动",
    merged: "已合入",
    aborted: "已放弃",
  };

export type JourneyProjectionDegrade = "missing" | "invalid" | null;

export interface JourneyFourActProgressProps {
  /** Daemon 投影 journey_stage；缺省 / 非法走降级 */
  journeyStage?: string | null | undefined;
  journeySubstate?: string | null | undefined;
  journeyArchived?: boolean | null | undefined;
}

function isFourAct(stage: string): stage is JourneyFourActId {
  return (FOUR_ACT_IDS as readonly string[]).includes(stage);
}

/**
 * 规范化幕次：合法四幕或 aborted 原样返回；缺省 → missing；非法 → invalid。
 * 不推断、不重算。
 */
export function resolveJourneyActPresentation(
  journeyStage: string | null | undefined,
): {
  stage: JourneyStage | null;
  degrade: JourneyProjectionDegrade;
  currentActIndex: number; // -1 = 无高亮（缺省/非法/aborted）
} {
  if (journeyStage === undefined || journeyStage === null || journeyStage === "") {
    return { stage: null, degrade: "missing", currentActIndex: -1 };
  }
  if (!STAGE_SET.has(journeyStage)) {
    return { stage: null, degrade: "invalid", currentActIndex: -1 };
  }
  const stage = journeyStage as JourneyStage;
  if (stage === "aborted") {
    return { stage, degrade: null, currentActIndex: -1 };
  }
  if (!isFourAct(stage)) {
    return { stage: null, degrade: "invalid", currentActIndex: -1 };
  }
  return {
    stage,
    degrade: null,
    currentActIndex: FOUR_ACT_IDS.indexOf(stage),
  };
}

export function JourneyFourActProgress(props: JourneyFourActProgressProps) {
  const resolved = resolveJourneyActPresentation(props.journeyStage);
  const substateRaw = props.journeySubstate;
  const substateLabel =
    typeof substateRaw === "string" && SUBSTATE_SET.has(substateRaw)
      ? JOURNEY_SUBSTATE_LABELS[substateRaw as JourneySubstate]
      : null;
  const showArchived =
    resolved.stage === "merged" && props.journeyArchived === true;
  const showAborted = resolved.stage === "aborted";

  return (
    <div
      data-testid="journey-four-act-progress"
      data-journey-stage={resolved.stage ?? ""}
      data-degrade={resolved.degrade ?? ""}
      data-aborted={showAborted ? "true" : "false"}
      data-archived={showArchived ? "true" : "false"}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
      role="navigation"
      aria-label="四幕旅程进度"
    >
      <ol
        data-testid="journey-four-act-steps"
        className="flex min-w-0 items-center gap-1"
      >
        {JOURNEY_FOUR_ACTS.map((act, index) => {
          const isCurrent = index === resolved.currentActIndex;
          const isPast =
            resolved.currentActIndex >= 0 && index < resolved.currentActIndex;
          const state = isCurrent ? "current" : isPast ? "past" : "future";
          return (
            <li
              key={act.id}
              data-testid={`journey-act-${act.id}`}
              data-act={act.id}
              data-state={state}
              data-current={isCurrent ? "true" : "false"}
              aria-current={isCurrent ? "step" : undefined}
              className="flex items-center gap-1"
            >
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className={`px-0.5 text-[10px] ${
                    isPast || isCurrent
                      ? "text-foreground/50"
                      : "text-muted-foreground/40"
                  }`}
                >
                  →
                </span>
              ) : null}
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${
                  isCurrent
                    ? "bg-foreground text-background font-medium"
                    : isPast
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground"
                }`}
              >
                <span className="tabular-nums opacity-70">{act.step}</span>
                <span>{act.label}</span>
              </span>
            </li>
          );
        })}
      </ol>

      {resolved.degrade === "missing" ? (
        <span
          data-testid="journey-degrade-missing"
          className="text-[11px] text-muted-foreground"
        >
          旅程投影未就绪
        </span>
      ) : null}
      {resolved.degrade === "invalid" ? (
        <span
          data-testid="journey-degrade-invalid"
          className="text-[11px] text-amber-700 dark:text-amber-400"
        >
          旅程投影异常
        </span>
      ) : null}
      {showAborted ? (
        <span
          data-testid="journey-aborted-badge"
          className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground"
        >
          已放弃
        </span>
      ) : null}
      {showArchived ? (
        <span
          data-testid="journey-archived-badge"
          className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground"
        >
          已归档
        </span>
      ) : null}
      {substateLabel && !resolved.degrade ? (
        <span
          data-testid="journey-substate-label"
          className="max-w-[40%] truncate text-[11px] text-muted-foreground"
          title={substateLabel}
        >
          {substateLabel}
        </span>
      ) : null}
    </div>
  );
}
