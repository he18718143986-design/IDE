import { describe, expect, it } from "vitest";
import {
  isAuditedOrBeyond,
  isDeliveredLifecycle,
  isPublicDeliveredLifecycle,
  pickDefaultContractId,
  resolveDeliveryNote,
  resolveDeliveryProjection,
} from "../../src/lib/contract-selection";

describe("pickDefaultContractId", () => {
  it("keeps current when still present", () => {
    expect(
      pickDefaultContractId(
        [
          { contract_id: "a", lifecycle_state: "MERGED" },
          { contract_id: "b", lifecycle_state: "DRAFT" },
        ],
        "b",
      ),
    ).toBe("b");
  });

  it("auto-picks the sole contract", () => {
    expect(
      pickDefaultContractId(
        [{ contract_id: "only", lifecycle_state: "DRAFT" }],
        null,
      ),
    ).toBe("only");
  });

  it("prefers MERGED among many", () => {
    expect(
      pickDefaultContractId(
        [
          {
            contract_id: "draft",
            lifecycle_state: "DRAFT",
            updated_at: "2026-10-26T14:00:00.000Z",
          },
          {
            contract_id: "merged",
            lifecycle_state: "MERGED",
            updated_at: "2026-10-26T12:00:00.000Z",
          },
        ],
        null,
      ),
    ).toBe("merged");
  });

  it("prioritizes AUDITED equally with MERGED for default selection", () => {
    expect(
      pickDefaultContractId(
        [
          {
            contract_id: "executing",
            lifecycle_state: "EXECUTING",
            updated_at: "2026-10-26T14:00:00.000Z",
          },
          {
            contract_id: "audited",
            lifecycle_state: "AUDITED",
            updated_at: "2026-10-26T12:00:00.000Z",
          },
        ],
        null,
      ),
    ).toBe("audited");
  });

  it("does not auto-pick among multiple drafts", () => {
    expect(
      pickDefaultContractId(
        [
          { contract_id: "a", lifecycle_state: "DRAFT" },
          { contract_id: "b", lifecycle_state: "PENDING_APPROVAL" },
        ],
        null,
      ),
    ).toBeNull();
  });
});

describe("TASK-P1.7: isPublicDeliveredLifecycle (严格交付判定)", () => {
  it("strictly recognizes only MERGED as delivered", () => {
    expect(isPublicDeliveredLifecycle("MERGED")).toBe(true);
    expect(isPublicDeliveredLifecycle("AUDITED")).toBe(false);
    expect(isPublicDeliveredLifecycle("EXECUTING")).toBe(false);
    expect(isPublicDeliveredLifecycle("DRAFT")).toBe(false);
    expect(isPublicDeliveredLifecycle("ABORTED")).toBe(false);
    expect(isPublicDeliveredLifecycle(null)).toBe(false);
    expect(isPublicDeliveredLifecycle(undefined)).toBe(false);
  });
});

describe("TASK-P1.7: isAuditedOrBeyond (排序与选中文凭辅助)", () => {
  it("recognizes MERGED and AUDITED for priority ranking", () => {
    expect(isAuditedOrBeyond("MERGED")).toBe(true);
    expect(isAuditedOrBeyond("AUDITED")).toBe(true);
    expect(isAuditedOrBeyond("EXECUTING")).toBe(false);
    expect(isAuditedOrBeyond("DRAFT")).toBe(false);
  });
});

describe("TASK-P1.7: isDeliveredLifecycle (历史调用点严格收敛)", () => {
  it("has been corrected to strict delivered semantics: AUDITED is strictly false", () => {
    expect(isDeliveredLifecycle("MERGED")).toBe(true);
    expect(isDeliveredLifecycle("AUDITED")).toBe(false);
    expect(isDeliveredLifecycle("EXECUTING")).toBe(false);
  });
});

describe("TASK-P1.7: resolveDeliveryProjection & resolveDeliveryNote", () => {
  it("resolves null deliveryNote for non-delivered or AUDITED contracts", () => {
    expect(resolveDeliveryNote({ lifecycle_state: "AUDITED" })).toBeNull();
    expect(resolveDeliveryNote({ lifecycle_state: "EXECUTING" })).toBeNull();
    expect(resolveDeliveryNote({ lifecycle_state: "DRAFT" })).toBeNull();
    expect(resolveDeliveryNote({ lifecycle_state: null })).toBeNull();
  });

  it("resolves complete delivery note when MERGED with archive_ok: true", () => {
    const projection = resolveDeliveryProjection({
      lifecycle_state: "MERGED",
      archive_ok: true,
    });
    expect(projection.delivery_complete).toBe(true);
    expect(projection.label).toBe("已交付归档");

    const note = resolveDeliveryNote({
      lifecycle_state: "MERGED",
      archive_ok: true,
    });
    expect(note).toContain("已交付归档");
    expect(note).toContain("本合同已合入");
  });

  it("resolves degraded delivery note when MERGED with archive_ok: false", () => {
    const projection = resolveDeliveryProjection({
      lifecycle_state: "MERGED",
      archive_ok: false,
    });
    expect(projection.delivery_complete).toBe(false);
    expect(projection.label).toBe("已合入（归档未完成，尚未标交付完成）");

    const note = resolveDeliveryNote({
      lifecycle_state: "MERGED",
      archive_ok: false,
    });
    expect(note).toContain("归档未完成，尚未标交付完成");
    expect(note).not.toContain("已交付归档");
  });

  it("resolves standard merged note when archive_ok is unspecified", () => {
    const projection = resolveDeliveryProjection({
      lifecycle_state: "MERGED",
    });
    expect(projection.delivery_complete).toBe(false);
    expect(projection.label).toBe("已合入项目");

    const note = resolveDeliveryNote({
      lifecycle_state: "MERGED",
    });
    expect(note).toContain("本合同已合入项目");
  });
});
