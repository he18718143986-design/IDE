/**
 * 控制台合同默认选中与交付投影辅助：
 * 刷新后 selectedId 为空时，避免「合同审阅」空态误导。
 * 仅在「只有一份」或「已有明确交付/施工中」时自动选，不抢多份草稿的注意力。
 *
 * TASK-P1.17：交付判定与交付文案统一走 `projectContractState`，
 * 本文件保留既有函数签名作为薄包装，避免存量调用点分叉。
 */
import {
  isAuditedOrBeyond as projectionIsAuditedOrBeyond,
  projectContractState,
} from "./state/contract-state-projection";

export type ContractSelectionInput = {
  contract_id: string;
  lifecycle_state: string;
  updated_at?: string | undefined;
  created_at?: string | undefined;
};

/**
 * 排序辅助函数：判定合同是否处于已完成施工审计（AUDITED）或已合入（MERGED）阶段。
 * 仅供默认选中优先级排序使用，绝不冒充端到端交付判定。
 * TASK-P1.17：派生收口于 projectContractState().lifecycle.isAuditedOrBeyond。
 */
export function isAuditedOrBeyond(state: string | null | undefined): boolean {
  return projectionIsAuditedOrBeyond(state);
}

function rankLifecycle(state: string): number {
  if (isAuditedOrBeyond(state)) return 0;
  if (state === "EXECUTING" || state === "VERIFYING" || state === "REPAIRING")
    return 1;
  if (state === "PENDING_APPROVAL") return 2;
  return 3;
}

function stamp(c: ContractSelectionInput): string {
  return c.updated_at ?? c.created_at ?? "";
}

export function pickDefaultContractId(
  contracts: readonly ContractSelectionInput[],
  currentId: string | null,
): string | null {
  if (currentId && contracts.some((c) => c.contract_id === currentId)) {
    return currentId;
  }
  if (contracts.length === 0) return null;
  if (contracts.length === 1) return contracts[0]!.contract_id;

  const sorted = [...contracts].sort((a, b) => {
    const rd =
      rankLifecycle(a.lifecycle_state) - rankLifecycle(b.lifecycle_state);
    if (rd !== 0) return rd;
    return stamp(b).localeCompare(stamp(a));
  });
  const top = sorted[0]!;
  // 多份合同时：只自动跳到已交付或施工中，避免误选草稿
  if (rankLifecycle(top.lifecycle_state) <= 1) return top.contract_id;
  return null;
}

/** 合入合同：真机试玩优先挂业务 Vite（常见本机端口），不再只起白话桩。 */
export const MERGED_PRODUCT_PREVIEW_URLS = [
  "http://127.0.0.1:5180/",
  "http://127.0.0.1:5173/",
] as const;

/**
 * 严格交付判定函数（TASK-P1.7 · ISSUE-P16-01；TASK-P1.17 收口到投影 SDK）：
 * 仅当 lifecycle 为 MERGED 时视为物理合入交付；AUDITED 态仅为门禁已审计待合流，绝非已交付。
 */
export function isPublicDeliveredLifecycle(
  state: string | null | undefined,
): boolean {
  return projectContractState({ lifecycle_state: state }).lifecycle
    .isPublicDelivered;
}

/**
 * @deprecated 历史交付判定函数。为防止存量调用点误判，已纠偏为严格交付判定（仅 MERGED 为 true）。
 * 推荐迁移至 isPublicDeliveredLifecycle 或直接消费 projectContractState。
 */
export function isDeliveredLifecycle(
  state: string | null | undefined,
): boolean {
  return isPublicDeliveredLifecycle(state);
}

export interface DeliveryProjectionInput {
  lifecycle_state: string | null | undefined;
  archive_ok?: boolean | null | undefined;
  compensated?: boolean | undefined;
}

/**
 * 统一包装消费投影 SDK 的 delivery 面（底层仍是 publicDeliveryCopy）。
 */
export function resolveDeliveryProjection(input: DeliveryProjectionInput) {
  return projectContractState({
    lifecycle_state: input.lifecycle_state,
    ...(input.archive_ok !== undefined ? { archive_ok: input.archive_ok } : {}),
    ...(input.compensated !== undefined
      ? { compensated: input.compensated }
      : {}),
  }).delivery;
}

/**
 * 统一生成 TaskGraphPane 交付提示文案（TASK-P1.7 · P17-P2；TASK-P1.17 收口）：
 * - AUDITED 态：返回 null（严禁显示已交付/已合入文案）；
 * - MERGED 且 archive_ok === true：返回交付归档完成文案；
 * - MERGED 且 archive_ok === false：返回降级提示文案；
 * - MERGED 且 archive_ok === undefined：返回合入项目文案。
 */
export function resolveDeliveryNote(
  input: DeliveryProjectionInput,
): string | null {
  return projectContractState({
    lifecycle_state: input.lifecycle_state,
    ...(input.archive_ok !== undefined ? { archive_ok: input.archive_ok } : {}),
    ...(input.compensated !== undefined
      ? { compensated: input.compensated }
      : {}),
  }).ui_copy.deliveryNote;
}
