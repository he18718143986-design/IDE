import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  answerRfiRecord,
  closeRfiRecord,
  createRfiRecord,
  rejectRfiRecord,
  RfiTransitionError,
} from "../../src/lib/rfi.schema";
import { RfiStore } from "../../daemon/rfi/rfi-store";

const raised = () =>
  createRfiRecord({
    rfi_id: "00000000-0000-4000-8000-000000000001",
    contract_id: "contract-1",
    raised_by: "WORKER",
    request: {
      question: "验收标准对分页边界没有说明，应该按什么口径处理？",
      evidence_refs: ["scheme:acceptance:ac-1"],
      affected_nodes: ["node-2"],
      impact_assessment: "可能影响分页组件和对应验收范围",
    },
    at: "2026-01-01T00:00:00.000Z",
  });

describe("RFI non-blocking clarification state machine", () => {
  it("answers as CLARIFICATION and preserves append-only history", () => {
    const open = raised();
    const answered = answerRfiRecord(
      open,
      {
        answer: "保持现有页码口径，空结果显示为空状态。",
        resolution: "CLARIFICATION",
      },
      "2026-01-01T00:01:00.000Z",
    );
    expect(answered.status).toBe("ANSWERED");
    expect(answered.authorization_granted).toBe(false);
    expect(answered.history.map((event) => event.event)).toEqual([
      "RAISED",
      "ANSWERED",
    ]);
    expect(() =>
      answerRfiRecord(
        answered,
        {
          answer: "再次回答",
          resolution: "CLARIFICATION",
        },
        "2026-01-01T00:02:00.000Z",
      ),
    ).toThrow(RfiTransitionError);
  });

  it("SCOPE_CHANGE is recorded but never grants authority", () => {
    const answered = answerRfiRecord(
      raised(),
      {
        answer: "增加一个新的筛选能力。",
        resolution: "SCOPE_CHANGE",
      },
      "2026-01-01T00:01:00.000Z",
    );
    expect(answered.resolution).toBe("SCOPE_CHANGE");
    expect(answered.authorization_granted).toBe(false);
    expect(answered.status).toBe("ANSWERED");
  });

  it("rejects then closes; OPEN cannot close directly", () => {
    const open = raised();
    expect(() => closeRfiRecord(open, "2026-01-01T00:01:00.000Z")).toThrow(
      RfiTransitionError,
    );
    const rejected = rejectRfiRecord(
      open,
      "当前方案没有足够依据，暂不答复。",
      "2026-01-01T00:01:00.000Z",
    );
    expect(rejected.status).toBe("REJECTED");
    expect(closeRfiRecord(rejected, "2026-01-01T00:02:00.000Z").status).toBe(
      "CLOSED",
    );
  });

  it("does not permit a closed record to discard its resolution or rejection provenance", () => {
    const answered = answerRfiRecord(
      raised(),
      {
        answer: "沿用合同内的分页规则。",
        resolution: "CLARIFICATION",
      },
      "2026-01-01T00:01:00.000Z",
    );
    const closed = closeRfiRecord(answered, "2026-01-01T00:02:00.000Z");
    expect(closed.status).toBe("CLOSED");
    expect(closed.answer).toBe("沿用合同内的分页规则。");
    expect(closed.resolution).toBe("CLARIFICATION");
  });

  it("persists under .stagent/rfis/<contract>/<rfi>.json", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-rfi-"));
    try {
      const store = new RfiStore(root);
      const created = store.create("contract-1", {
        question: "接口字段的默认值在合同中没有定义，采用什么规则？",
        evidence_refs: [],
        affected_nodes: ["node-1"],
        impact_assessment: "可能影响接口兼容性",
      });
      expect(
        fs.existsSync(
          path.join(
            root,
            ".stagent",
            "rfis",
            "contract-1",
            `${created.rfi_id}.json`,
          ),
        ),
      ).toBe(true);
      expect(store.list("contract-1")).toHaveLength(1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
