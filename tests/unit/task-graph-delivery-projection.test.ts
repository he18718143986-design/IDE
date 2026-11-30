// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { TaskGraphPane } from "../../src/components/studio/TaskGraphPane";
import {
  isAuditedOrBeyond,
  isDeliveredLifecycle,
  isPublicDeliveredLifecycle,
  resolveDeliveryNote,
  resolveDeliveryProjection,
} from "../../src/lib/contract-selection";
import { toExecutionStatus } from "../../src/components/workspace-adapters";
import { publicDeliveryCopy } from "../../src/lib/state/terminal-delivery-closure";
import { projectContractState } from "../../src/lib/state/contract-state-projection";
import {
  computeProgress,
  type TaskGraph,
  type TaskNode,
} from "../../src/lib/graph/task-graph";

function makeGraph(): TaskGraph {
  const nodes: TaskNode[] = [
    {
      node_id: "n1",
      title: "落实示例",
      kind: "CODE_MODIFICATION",
      depends_on: [],
      functional_area: "area",
      target_files: ["src/a.ts"],
      verification_mode: "COMMAND",
      verification_commands: ["test"],
      state: "PENDING",
      executed_at: null,
      commit_sha: null,
    },
  ];
  return {
    schema_version: "1.0",
    graph_id: "g1",
    contract_id: "c1",
    revision: 1,
    functional_tree: [{ id: "area", title: "示例功能", parent_id: null }],
    nodes,
    fingerprints: [],
    progress: computeProgress(nodes),
    issues: [],
    generated_at: "2026-10-24T00:00:00.000Z",
    updated_at: "2026-10-24T00:00:00.000Z",
  };
}

describe("TASK-P1.7 Delivery Projection Invariants & Presentation Consistency", () => {
  describe("P17-P1: 严格交付判定与排序辅助函数拆分", () => {
    it("isPublicDeliveredLifecycle returns true ONLY for MERGED", () => {
      expect(isPublicDeliveredLifecycle("MERGED")).toBe(true);
      expect(isPublicDeliveredLifecycle("AUDITED")).toBe(false);
      expect(isPublicDeliveredLifecycle("EXECUTING")).toBe(false);
      expect(isPublicDeliveredLifecycle("VERIFYING")).toBe(false);
      expect(isPublicDeliveredLifecycle("PENDING_APPROVAL")).toBe(false);
      expect(isPublicDeliveredLifecycle("DRAFT")).toBe(false);
      expect(isPublicDeliveredLifecycle("ABORTED")).toBe(false);
      expect(isPublicDeliveredLifecycle(null)).toBe(false);
      expect(isPublicDeliveredLifecycle(undefined)).toBe(false);
    });

    it("isAuditedOrBeyond preserves ranking priority for both AUDITED and MERGED", () => {
      expect(isAuditedOrBeyond("MERGED")).toBe(true);
      expect(isAuditedOrBeyond("AUDITED")).toBe(true);
      expect(isAuditedOrBeyond("EXECUTING")).toBe(false);
      expect(isAuditedOrBeyond("DRAFT")).toBe(false);
    });

    it("isDeliveredLifecycle legacy function has been corrected to strict MERGED semantics", () => {
      // 纠偏确认：历史 isDeliveredLifecycle 绝不再将 AUDITED 冒充交付
      expect(isDeliveredLifecycle("AUDITED")).toBe(false);
      expect(isDeliveredLifecycle("MERGED")).toBe(true);
    });
  });

  describe("P17-P2 & P17-P4: UI 交付文案权威投影与负向/降级断言", () => {
    it("AUDITED 状态严禁产生交付完成投影与交付文案", () => {
      const projection = resolveDeliveryProjection({
        lifecycle_state: "AUDITED",
      });
      expect(projection.delivery_complete).toBe(false);
      expect(projection.terminal).toBe(false);
      expect(projection.label).toBe("AUDITED");

      const note = resolveDeliveryNote({ lifecycle_state: "AUDITED" });
      expect(note).toBeNull();
    });

    it("TaskGraphPane 在 AUDITED 状态下绝不渲染交付提示横条", () => {
      const note = resolveDeliveryNote({ lifecycle_state: "AUDITED" });
      render(
        React.createElement(TaskGraphPane, {
          graph: makeGraph(),
          deliveryNote: note,
        }),
      );
      const el = screen.queryByTestId("task-graph-delivery-note");
      expect(el).toBeNull();
    });

    it("MERGED 且 archive_ok: true 时，TaskGraphPane 渲染已交付归档文案", () => {
      const note = resolveDeliveryNote({
        lifecycle_state: "MERGED",
        archive_ok: true,
      });
      expect(note).not.toBeNull();
      render(
        React.createElement(TaskGraphPane, {
          graph: makeGraph(),
          deliveryNote: note,
        }),
      );
      const el = screen.getByTestId("task-graph-delivery-note");
      expect(el).toBeInTheDocument();
      expect(el.textContent).toContain("本合同已合入（已交付归档）");
      expect(el.textContent).toContain("归档在 .stagent/records/");
    });

    it("MERGED 且 archive_ok: false 时，TaskGraphPane 渲染降级文案，绝不宣称已交付归档", () => {
      const note = resolveDeliveryNote({
        lifecycle_state: "MERGED",
        archive_ok: false,
      });
      expect(note).not.toBeNull();
      render(
        React.createElement(TaskGraphPane, {
          graph: makeGraph(),
          deliveryNote: note,
        }),
      );
      const el = screen.getByTestId("task-graph-delivery-note");
      expect(el).toBeInTheDocument();
      expect(el.textContent).toContain("归档未完成，尚未标交付完成");
      expect(el.textContent).not.toContain("已交付归档");
    });

    it("MERGED 且 archive_ok 未知时，TaskGraphPane 渲染已合入项目保守文案", () => {
      const note = resolveDeliveryNote({
        lifecycle_state: "MERGED",
        archive_ok: undefined,
      });
      expect(note).not.toBeNull();
      render(
        React.createElement(TaskGraphPane, {
          graph: makeGraph(),
          deliveryNote: note,
        }),
      );
      const el = screen.getByTestId("task-graph-delivery-note");
      expect(el).toBeInTheDocument();
      expect(el.textContent).toContain("本合同已合入项目");
      expect(el.textContent).not.toContain("已交付归档");
    });

    it("状态回退（如 REPAIRING / EXECUTING）时不误报交付文案", () => {
      // 模拟合同从已合入或已审计发生状态回退/重启
      const states = [
        "REPAIRING",
        "EXECUTING",
        "VERIFYING",
        "PENDING_APPROVAL",
        "DRAFT",
      ];
      for (const st of states) {
        const note = resolveDeliveryNote({
          lifecycle_state: st,
          archive_ok: true,
        });
        expect(note).toBeNull();
      }
    });
  });

  describe("P17-P3: toExecutionStatus worker-only 语义核准与隔离", () => {
    it("toExecutionStatus maps AUDITED to DONE in worker perspective", () => {
      expect(toExecutionStatus("AUDITED")).toBe("DONE");
      expect(toExecutionStatus("MERGED")).toBe("DONE");
      expect(toExecutionStatus("EXECUTING")).toBe("EXECUTING");
      expect(toExecutionStatus("PENDING_RESUME")).toBe("PAUSED");
      expect(toExecutionStatus("DRAFT")).toBe("IDLE");
    });

    it("Worker-only DONE status must NOT be conflated with UI delivery_complete", () => {
      // 核心架构断言：Worker 执行状态为 DONE 时，不等于端到端已交付
      const workerStatus = toExecutionStatus("AUDITED");
      expect(workerStatus).toBe("DONE");

      // UI 交付状态投影必须坚持以 publicDeliveryCopy 为准
      const uiDelivery = publicDeliveryCopy({ lifecycle_state: "AUDITED" });
      expect(uiDelivery.delivery_complete).toBe(false);
      expect(uiDelivery.terminal).toBe(false);

      // TASK-P1.17：同一输入经 SDK 不得把 worker DONE 写成交付完成
      const projected = projectContractState({
        lifecycle_state: "AUDITED",
      });
      expect(projected.execution.status).toBe("DONE");
      expect(projected.delivery.delivery_complete).toBe(false);
      expect(projected.delivery).toEqual(
        resolveDeliveryProjection({ lifecycle_state: "AUDITED" }),
      );
    });
  });
});
