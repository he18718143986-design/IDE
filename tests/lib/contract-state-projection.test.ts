import { describe, expect, it } from "vitest";
import { cardStatusOf } from "../../src/lib/contract-card";
import {
  isAuditedOrBeyond,
  isDeliveredLifecycle,
  isPublicDeliveredLifecycle,
  resolveDeliveryNote,
  resolveDeliveryProjection,
} from "../../src/lib/contract-selection";
import { toExecutionStatus } from "../../src/components/workspace-adapters";
import { publicDeliveryCopy } from "../../src/lib/state/terminal-delivery-closure";
import {
  projectSchemeFrozen,
  projectContractState,
  useContractStateProjection,
  type ContractStateProjection,
} from "../../src/lib/state/contract-state-projection";

function facets(p: ContractStateProjection) {
  return {
    lifecycle: p.lifecycle,
    delivery: p.delivery,
    execution: p.execution,
    ui_copy: p.ui_copy,
  };
}

describe("TASK-P1.17 useContractStateProjection 单向派生", () => {
  it("卡面符号与 projectContractState 是同一函数", () => {
    expect(useContractStateProjection).toBe(projectContractState);
  });

  it("同一权威输入多次派生得到相同的四面上值", () => {
    const input = {
      lifecycle_state: "MERGED",
      approval_status: "APPROVED",
      archive_ok: true,
    };
    const a = projectContractState(input);
    const b = projectContractState(input);
    expect(facets(a)).toEqual(facets(b));
  });

  it("接受合同形状（approval.status）与摊平输入并得到同一投影", () => {
    const fromFlat = projectContractState({
      lifecycle_state: "AUDITED",
      approval_status: "APPROVED",
    });
    const fromContract = projectContractState({
      lifecycle_state: "AUDITED",
      approval: { status: "APPROVED" },
    });
    expect(facets(fromFlat)).toEqual(facets(fromContract));
  });

  it("AUDITED 不是交付：delivery_complete 为 false，lifecycle 文案不得写已交付归档", () => {
    const p = projectContractState({
      lifecycle_state: "AUDITED",
      approval_status: "APPROVED",
      archive_ok: true,
    });
    expect(p.lifecycle.isPublicDelivered).toBe(false);
    expect(p.lifecycle.isAuditedOrBeyond).toBe(true);
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.delivery.terminal).toBe(false);
    expect(p.ui_copy.lifecycleLabel).toBe("待核销");
    expect(p.ui_copy.deliveryNote).toBeNull();
    expect(p.ui_copy.deliveryLabel).not.toContain("已交付归档");
    expect(p.ui_copy.cardStatus).toBe("IN_PROGRESS");
  });

  it("execution.DONE（AUDITED）不得冒充 delivery_complete", () => {
    const p = projectContractState({ lifecycle_state: "AUDITED" });
    expect(p.execution.status).toBe("DONE");
    expect(p.execution.approvedForWorktree).toBe(true);
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.lifecycle.isPublicDelivered).toBe(false);
  });

  it("MERGED + archive_ok true：严格交付完成，文案为已交付归档", () => {
    const p = projectContractState({
      lifecycle_state: "MERGED",
      approval_status: "APPROVED",
      archive_ok: true,
    });
    expect(p.lifecycle.isPublicDelivered).toBe(true);
    expect(p.delivery.delivery_complete).toBe(true);
    expect(p.delivery.terminal).toBe(true);
    expect(p.delivery.label).toBe("已交付归档");
    expect(p.ui_copy.deliveryLabel).toBe("已交付归档");
    expect(p.ui_copy.lifecycleLabel).toBe("已交付归档");
    expect(p.ui_copy.deliveryNote).toContain("已交付归档");
    expect(p.ui_copy.cardStatus).toBe("COMPLETED");
    expect(p.execution.status).toBe("DONE");
    expect(p.execution.approvedForWorktree).toBe(false);
  });

  it("MERGED + archive_ok false：已合入但不得宣称交付完成", () => {
    const p = projectContractState({
      lifecycle_state: "MERGED",
      archive_ok: false,
    });
    expect(p.lifecycle.isPublicDelivered).toBe(true);
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.delivery.terminal).toBe(true);
    expect(p.delivery.label).toBe("已合入（归档未完成，尚未标交付完成）");
    expect(p.ui_copy.lifecycleLabel).toBe(
      "已合入（归档未完成，尚未标交付完成）",
    );
    expect(p.ui_copy.deliveryNote).toContain("归档未完成，尚未标交付完成");
    expect(p.ui_copy.deliveryNote).not.toContain("已交付归档");
  });

  it("MERGED 且 archive_ok 未知时用保守「已合入项目」，不得虚标已交付归档", () => {
    const p = projectContractState({ lifecycle_state: "MERGED" });
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.delivery.label).toBe("已合入项目");
    expect(p.ui_copy.lifecycleLabel).toBe("已合入项目");
    expect(p.ui_copy.deliveryNote).toContain("本合同已合入项目");
    expect(p.ui_copy.deliveryNote).not.toContain("已交付归档");
  });

  it("ABORTED 是终态但不是交付完成", () => {
    const p = projectContractState({ lifecycle_state: "ABORTED" });
    expect(p.delivery.terminal).toBe(true);
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.lifecycle.isPublicDelivered).toBe(false);
    expect(p.ui_copy.lifecycleLabel).toBe("已中止");
    expect(p.ui_copy.cardStatus).toBe("ABORTED");
    expect(p.execution.status).toBe("IDLE");
  });

  it("ui_copy.deliveryLabel 必须与 delivery.label 同一来源", () => {
    for (const state of [
      "DRAFT",
      "PENDING_APPROVAL",
      "EXECUTING",
      "AUDITED",
      "MERGED",
      "ABORTED",
    ]) {
      const p = projectContractState({
        lifecycle_state: state,
        archive_ok: state === "MERGED" ? true : undefined,
      });
      expect(p.ui_copy.deliveryLabel).toBe(p.delivery.label);
    }
  });

  it("负向：把 AUDITED 私自当成已交付会与 SDK 冲突", () => {
    const p = projectContractState({ lifecycle_state: "AUDITED" });
    const privateBypassDelivered = p.lifecycle.state === "AUDITED";
    expect(privateBypassDelivered).toBe(true);
    expect(p.lifecycle.isPublicDelivered).toBe(false);
    expect(p.delivery.delivery_complete).toBe(false);
  });

  it("负向：用 execution.DONE 宣称交付完成会与 SDK 冲突", () => {
    const p = projectContractState({ lifecycle_state: "AUDITED" });
    const privateBypass = p.execution.status === "DONE";
    expect(privateBypass).toBe(true);
    expect(p.delivery.delivery_complete).toBe(false);
  });

  it("状态回退到施工中时不得残留交付文案", () => {
    for (const st of ["EXECUTING", "VERIFYING", "PENDING_APPROVAL", "DRAFT"]) {
      const p = projectContractState({
        lifecycle_state: st,
        archive_ok: true,
      });
      expect(p.lifecycle.isPublicDelivered).toBe(false);
      expect(p.delivery.delivery_complete).toBe(false);
      expect(p.ui_copy.deliveryNote).toBeNull();
    }
  });

  it("冻结旗标只做官方透传，不把未提供解释成未冻结", () => {
    expect(projectSchemeFrozen(true)).toBe(true);
    expect(projectSchemeFrozen(false)).toBe(false);
    expect(projectSchemeFrozen(undefined)).toBe(false);
    expect(
      projectContractState({ scheme_frozen: true }).lifecycle.scheme_frozen,
    ).toBe(true);
    expect(
      projectContractState({ lifecycle_state: "DRAFT" }).lifecycle
        .scheme_frozen,
    ).toBeNull();
  });
});

describe("TASK-P1.17 既有包装与 SDK 一致，且不放宽 MERGED 才算交付", () => {
  it("isPublicDeliveredLifecycle / isDeliveredLifecycle 与 SDK 一致", () => {
    for (const st of [
      "MERGED",
      "AUDITED",
      "EXECUTING",
      "DRAFT",
      "ABORTED",
      null,
      undefined,
    ]) {
      const projected = projectContractState({
        lifecycle_state: st,
      }).lifecycle.isPublicDelivered;
      expect(isPublicDeliveredLifecycle(st)).toBe(projected);
      expect(isDeliveredLifecycle(st)).toBe(projected);
    }
    expect(isPublicDeliveredLifecycle("AUDITED")).toBe(false);
    expect(isPublicDeliveredLifecycle("MERGED")).toBe(true);
  });

  it("isAuditedOrBeyond 仍只做排序辅助，与交付判定分离", () => {
    expect(isAuditedOrBeyond("AUDITED")).toBe(true);
    expect(isAuditedOrBeyond("MERGED")).toBe(true);
    expect(isPublicDeliveredLifecycle("AUDITED")).toBe(false);
    expect(
      projectContractState({ lifecycle_state: "AUDITED" }).lifecycle
        .isAuditedOrBeyond,
    ).toBe(true);
  });

  it("resolveDeliveryProjection / resolveDeliveryNote 与 SDK 一致", () => {
    const cases = [
      { lifecycle_state: "AUDITED" },
      { lifecycle_state: "MERGED", archive_ok: true },
      { lifecycle_state: "MERGED", archive_ok: false },
      { lifecycle_state: "MERGED" },
      { lifecycle_state: "EXECUTING", archive_ok: true },
    ];
    for (const input of cases) {
      const p = projectContractState(input);
      expect(resolveDeliveryProjection(input)).toEqual(p.delivery);
      expect(resolveDeliveryNote(input)).toBe(p.ui_copy.deliveryNote);
    }
  });

  it("toExecutionStatus 与 SDK execution.status 一致，且不改 worker-only 语义", () => {
    expect(toExecutionStatus("AUDITED")).toBe(
      projectContractState({ lifecycle_state: "AUDITED" }).execution.status,
    );
    expect(toExecutionStatus("AUDITED")).toBe("DONE");
    expect(
      projectContractState({ lifecycle_state: "AUDITED" }).delivery
        .delivery_complete,
    ).toBe(false);
    expect(
      publicDeliveryCopy({ lifecycle_state: "AUDITED" }).delivery_complete,
    ).toBe(false);
  });

  it("cardStatusOf 与 SDK ui_copy.cardStatus 一致", () => {
    expect(cardStatusOf("DRAFT", "DRAFT")).toBe("NEW_TASK");
    expect(cardStatusOf("PREPARING", "APPROVED")).toBe("READY");
    expect(cardStatusOf("VERIFYING", "APPROVED")).toBe("IN_PROGRESS");
    expect(cardStatusOf("AUDITED", "APPROVED")).toBe("IN_PROGRESS");
    expect(cardStatusOf("MERGED", "APPROVED")).toBe("COMPLETED");
    expect(cardStatusOf("ABORTED", "REJECTED")).toBe("ABORTED");
    expect(cardStatusOf("MERGED", "APPROVED")).toBe(
      projectContractState({
        lifecycle_state: "MERGED",
        approval_status: "APPROVED",
      }).ui_copy.cardStatus,
    );
  });
});
