/**
 * TASK-P1.17：跨层统一只读状态上下文 SDK。
 *
 * 卡面符号为 `useContractStateProjection(contract)`，实现为纯函数，不是 React Hook。
 * 因 `use*` 前缀会被 react-hooks 误判为 Hook，产品调用点使用同函数别名
 * `projectContractState`（`useContractStateProjection === projectContractState`）。
 * 以本收口为合同状态的唯一派生视图，
 * 同时输出 lifecycle / delivery / execution / ui_copy，保证单向派生，
 * 杜绝各 UI 组件私自转换状态。
 *
 * 派生方向（只读，不改状态机语义）：
 * - lifecycle：透传权威 lifecycle / approval，并给出严格交付判定与排序辅助；
 * - delivery：包装 `publicDeliveryCopy`（仅 MERGED 可为交付终态；AUDITED 不是交付）；
 * - execution：Worker 施工视角（AUDITED / MERGED → DONE），不得冒充 delivery_complete；
 * - ui_copy：生命周期中文标签、交付文案与任务卡状态，一律由上面三面派生，反向解释禁止。
 *
 * 本模块不是 Daemon `presentation-projector.ts`，也不替代
 * presentation-state / journey-stage / delivery-state 形式化表。
 */
import type { ExecutionStatus } from "../../components/workspace-types";
import { publicDeliveryCopy } from "./terminal-delivery-closure";

/** 任务卡状态（与 `contract-card.ts` 的 CARD_STATUSES 同词，本 SDK 只派生其中可由合同双状态机得出的取值）。 */
export const PROJECTION_CARD_STATUSES = [
  "NEW_TASK",
  "READY",
  "IN_PROGRESS",
  "COMPLETED",
  "ABORTED",
] as const;
export type ProjectionCardStatus = (typeof PROJECTION_CARD_STATUSES)[number];

/** Worker 侧已批准、编辑区应绑定 Worktree 的生命周期（不含 MERGED / ABORTED / 草案）。 */
export const WORKTREE_APPROVED_LIFECYCLES = [
  "PREPARING",
  "EXECUTING",
  "VERIFYING",
  "PENDING_RESUME",
  "AUDITED",
] as const;

/**
 * 生命周期中文标签。MERGED 的对外展示不以本表「已交付归档」为终局：
 * 具体文案必须跟 `publicDeliveryCopy`（视 archive_ok）走，避免无归档证据时虚标完成。
 */
export const LIFECYCLE_UI_LABELS: Readonly<Record<string, string>> = {
  DRAFT: "草案",
  PENDING_APPROVAL: "待审批",
  PREPARING: "准备中",
  EXECUTING: "执行中",
  VERIFYING: "验证中",
  PENDING_RESUME: "待恢复",
  AUDITED: "待核销",
  MERGED: "已合入项目",
  ABORTED: "已中止",
};

export interface ContractStateProjectionInput {
  lifecycle_state?: string | null | undefined;
  approval_status?: string | null | undefined;
  /** records 归档是否完成；缺省视为未知，不得宣称已交付完成 */
  archive_ok?: boolean | null | undefined;
  compensated?: boolean | undefined;
  /** P1.15 官方冻结旗标透传；未提供则为 null（不把「未提供」解释成未冻结） */
  scheme_frozen?: boolean | null | undefined;
}

/**
 * 可接受完整合同（`approval.status`）或已摊平的投影输入。
 * 不在本模块校验合同 schema，以免把投影收口做成状态机。
 */
export type ContractStateProjectionSource =
  | null
  | undefined
  | ContractStateProjectionInput
  | {
      lifecycle_state?: string | null | undefined;
      approval?: { status?: string | null | undefined } | null | undefined;
      approval_status?: string | null | undefined;
      archive_ok?: boolean | null | undefined;
      compensated?: boolean | undefined;
      scheme_frozen?: boolean | null | undefined;
    };

export interface ContractStateProjection {
  lifecycle: {
    state: string;
    approval: string | null;
    /** 严格交付判定：仅 MERGED 为 true */
    isPublicDelivered: boolean;
    /** 默认选中排序辅助：MERGED 或 AUDITED；不得冒充交付判定 */
    isAuditedOrBeyond: boolean;
    /** 官方冻结旗标透传；未提供为 null */
    scheme_frozen: boolean | null;
  };
  delivery: {
    terminal: boolean;
    delivery_complete: boolean;
    label: string;
    compensated?: boolean;
  };
  execution: {
    /** Worker 施工视角；AUDITED 的 DONE 不是端到端交付 */
    status: ExecutionStatus;
    approvedForWorktree: boolean;
  };
  ui_copy: {
    lifecycleLabel: string;
    /** 与 delivery.label 同一来源，禁止消费点另写一套 */
    deliveryLabel: string;
    deliveryNote: string | null;
    cardStatus: ProjectionCardStatus;
  };
}

export function normalizeProjectionInput(
  source: ContractStateProjectionSource,
): ContractStateProjectionInput {
  if (source == null) return {};
  const loose = source as ContractStateProjectionInput & {
    approval?: { status?: string | null } | null;
  };
  const fromApprovalObject =
    loose.approval && typeof loose.approval === "object"
      ? (loose.approval.status ?? null)
      : null;
  return {
    ...(loose.lifecycle_state !== undefined
      ? { lifecycle_state: loose.lifecycle_state }
      : {}),
    ...(loose.approval_status !== undefined || fromApprovalObject !== null
      ? { approval_status: loose.approval_status ?? fromApprovalObject }
      : {}),
    ...(loose.archive_ok !== undefined ? { archive_ok: loose.archive_ok } : {}),
    ...(loose.compensated !== undefined
      ? { compensated: loose.compensated }
      : {}),
    ...(loose.scheme_frozen !== undefined
      ? { scheme_frozen: loose.scheme_frozen }
      : {}),
  };
}

export function isPublicDeliveredLifecycle(
  state: string | null | undefined,
): boolean {
  return state === "MERGED";
}

export function isAuditedOrBeyond(state: string | null | undefined): boolean {
  return state === "MERGED" || state === "AUDITED";
}

/**
 * P1.15 冻结旗标单向透传：只把「明确为 true」视为已冻结，
 * 不把 undefined / 其它真值类型再解释一遍。
 */
export function projectSchemeFrozen(
  frozen: boolean | null | undefined,
): boolean {
  return frozen === true;
}

function projectExecutionStatus(state: string): ExecutionStatus {
  switch (state) {
    case "PREPARING":
    case "EXECUTING":
    case "VERIFYING":
      return "EXECUTING";
    case "PENDING_RESUME":
      return "PAUSED";
    case "AUDITED":
    case "MERGED":
      return "DONE";
    default:
      return "IDLE";
  }
}

function projectCardStatus(
  lifecycle: string,
  approval: string | null,
): ProjectionCardStatus {
  switch (lifecycle) {
    case "DRAFT":
    case "PENDING_APPROVAL":
      return "NEW_TASK";
    case "PREPARING":
      return approval === "APPROVED" ? "READY" : "NEW_TASK";
    case "EXECUTING":
    case "VERIFYING":
    case "PENDING_RESUME":
    case "AUDITED":
      return "IN_PROGRESS";
    case "MERGED":
      return "COMPLETED";
    case "ABORTED":
      return "ABORTED";
    default:
      return "NEW_TASK";
  }
}

function projectDeliveryNote(input: {
  lifecycle_state: string;
  archive_ok?: boolean | null;
  delivery_complete: boolean;
  terminal: boolean;
}): string | null {
  if (!input.lifecycle_state) return null;
  if (input.delivery_complete) {
    return "本合同已合入（已交付归档）。下方施工图是合入前的核销快照（可能仍显示失败）；成品请看「真机试玩」，或打开仓库 / 本机 Vite（如 http://127.0.0.1:5180/）。归档在 .stagent/records/。";
  }
  if (input.terminal && input.lifecycle_state === "MERGED") {
    if (input.archive_ok === false) {
      return "本合同已合入（归档未完成，尚未标交付完成）。下方施工图是合入前的核销快照；成品请看「真机试玩」，或打开仓库 / 本机 Vite。";
    }
    return "本合同已合入项目。下方施工图是合入前的核销快照；成品请看「真机试玩」，或打开仓库 / 本机 Vite。";
  }
  return null;
}

function projectLifecycleLabel(state: string, deliveryLabel: string): string {
  if (state === "MERGED" || state === "ABORTED") return deliveryLabel;
  return LIFECYCLE_UI_LABELS[state] ?? (state || "");
}

/**
 * 统一只读状态投影。同一权威输入不得在不同消费点得出互相冲突的四面上值。
 * execution.status === "DONE" 不蕴含 delivery.delivery_complete。
 */
export function projectContractState(
  source: ContractStateProjectionSource,
): ContractStateProjection {
  const input = normalizeProjectionInput(source);
  const lifecycle_state = input.lifecycle_state ?? "";
  const approval = input.approval_status ?? null;
  const delivery = publicDeliveryCopy({
    lifecycle_state,
    ...(input.archive_ok !== undefined ? { archive_ok: input.archive_ok } : {}),
    ...(input.compensated !== undefined
      ? { compensated: input.compensated }
      : {}),
  });
  const deliveryNote = projectDeliveryNote({
    lifecycle_state,
    ...(input.archive_ok !== undefined ? { archive_ok: input.archive_ok } : {}),
    delivery_complete: delivery.delivery_complete,
    terminal: delivery.terminal,
  });
  const scheme_frozen =
    input.scheme_frozen === undefined ? null : input.scheme_frozen;

  return {
    lifecycle: {
      state: lifecycle_state,
      approval,
      isPublicDelivered: isPublicDeliveredLifecycle(lifecycle_state),
      isAuditedOrBeyond: isAuditedOrBeyond(lifecycle_state),
      scheme_frozen,
    },
    delivery: {
      terminal: delivery.terminal,
      delivery_complete: delivery.delivery_complete,
      label: delivery.label,
      ...(delivery.compensated !== undefined
        ? { compensated: delivery.compensated }
        : {}),
    },
    execution: {
      status: projectExecutionStatus(lifecycle_state),
      approvedForWorktree: (
        WORKTREE_APPROVED_LIFECYCLES as readonly string[]
      ).includes(lifecycle_state),
    },
    ui_copy: {
      lifecycleLabel: projectLifecycleLabel(lifecycle_state, delivery.label),
      deliveryLabel: delivery.label,
      deliveryNote,
      cardStatus: projectCardStatus(lifecycle_state, approval),
    },
  };
}

/** 卡面登记名；与 projectContractState 为同一函数。 */
export const useContractStateProjection = projectContractState;
