import { describe, expect, it } from "vitest";
import {
  RfiIllegalTransitionError,
  RfiRecordSchema,
  StagentRaiseRfiSchema,
  transitionRfi,
  type RfiRecord,
} from "../../src/lib/rfi.schema";

function openRfi(): RfiRecord {
  const at = "2026-12-13T00:00:00.000Z";
  return RfiRecordSchema.parse({
    schema_version: "1.0.0",
    rfi_id: "1e64f35e-1a43-4b40-9bd4-8f2c3f6b4a12",
    contract_id: "contract-rfi-test",
    kind: "CLARIFICATION",
    question: "Which error message should be shown?",
    impact_assessment: "The acceptance copy is ambiguous.",
    affected_nodes: ["node-login"],
    evidence_refs: [],
    state: "OPEN",
    created_at: at,
    created_by: "WORKER",
    history: [{ event: "OPENED", actor: "WORKER", at }],
  });
}

describe("TASK-P1.87 RFI state machine", () => {
  it("only permits OPEN → ANSWERED → CLOSED", () => {
    const opened = openRfi();
    const answered = transitionRfi(opened, {
      action: "ANSWER",
      answer: "Show the inline validation message.",
      resolution: "CLARIFICATION",
      at: "2026-12-13T00:01:00.000Z",
    });
    const closed = transitionRfi(answered, {
      action: "CLOSE",
      at: "2026-12-13T00:02:00.000Z",
    });

    expect(answered.state).toBe("ANSWERED");
    expect(closed.state).toBe("CLOSED");
    expect(closed.history.map((entry) => entry.event)).toEqual([
      "OPENED",
      "ANSWERED",
      "CLOSED",
    ]);
  });

  it("only permits OPEN → REJECTED → CLOSED", () => {
    const rejected = transitionRfi(openRfi(), {
      action: "REJECT",
      reason: "The existing contract already covers this behavior.",
      at: "2026-12-13T00:01:00.000Z",
    });
    const closed = transitionRfi(rejected, {
      action: "CLOSE",
      at: "2026-12-13T00:02:00.000Z",
    });

    expect(rejected.state).toBe("REJECTED");
    expect(closed.state).toBe("CLOSED");
    expect(closed.history.map((entry) => entry.event)).toEqual([
      "OPENED",
      "REJECTED",
      "CLOSED",
    ]);
  });

  it("rejects every transition outside the specified graph", () => {
    const opened = openRfi();
    const answered = transitionRfi(opened, {
      action: "ANSWER",
      answer: "Use the current behavior.",
      resolution: "CLARIFICATION",
    });
    const rejected = transitionRfi(opened, {
      action: "REJECT",
      reason: "Not needed.",
    });
    const closed = transitionRfi(answered, { action: "CLOSE" });

    expect(() => transitionRfi(opened, { action: "CLOSE" })).toThrowError(
      RfiIllegalTransitionError,
    );
    expect(() =>
      transitionRfi(answered, {
        action: "ANSWER",
        answer: "Second answer",
        resolution: "CLARIFICATION",
      }),
    ).toThrowError(RfiIllegalTransitionError);
    expect(() =>
      transitionRfi(rejected, {
        action: "ANSWER",
        answer: "Cannot answer a rejected RFI",
        resolution: "CLARIFICATION",
      }),
    ).toThrowError(RfiIllegalTransitionError);
    expect(() => transitionRfi(closed, { action: "CLOSE" })).toThrowError(
      RfiIllegalTransitionError,
    );
  });

  it("keeps history append-only and classifies SCOPE_CHANGE without granting scope", () => {
    const opened = openRfi();
    const answered = transitionRfi(opened, {
      action: "ANSWER",
      answer: "This requires another acceptance condition.",
      resolution: "SCOPE_CHANGE",
    });

    expect(answered.resolution).toBe("SCOPE_CHANGE");
    expect(answered.history.slice(0, opened.history.length)).toEqual(
      opened.history,
    );
    expect(answered.history).toHaveLength(opened.history.length + 1);
    expect(answered).not.toHaveProperty("writable_paths");
    expect(answered).not.toHaveProperty("plan_digest");
    expect(answered).not.toHaveProperty("exec_token");
    expect(answered).not.toHaveProperty("scheme_patch");
  });

  it("binds creation to a contract outside the Worker-supplied input", () => {
    const parsed = StagentRaiseRfiSchema.parse({
      kind: "SCOPE_CHANGE",
      question: "A new approval is needed.",
      impact_assessment: "The requested behavior changes the signed scope.",
    });

    expect(parsed.affected_nodes).toEqual([]);
    expect(parsed.evidence_refs).toEqual([]);
    expect(() =>
      StagentRaiseRfiSchema.parse({
        ...parsed,
        contract_id: "attacker-selected-contract",
      }),
    ).toThrow();
  });

  it("requires history actors and final state metadata to match the event", () => {
    const opened = openRfi();
    expect(() =>
      RfiRecordSchema.parse({
        ...opened,
        history: [{ event: "OPENED", actor: "USER", at: opened.created_at }],
      }),
    ).toThrow();

    const answered = transitionRfi(opened, {
      action: "ANSWER",
      answer: "Clarified.",
      resolution: "CLARIFICATION",
    });
    const closed = transitionRfi(answered, { action: "CLOSE" });
    const { closed_by: _closedBy, ...missingClosedBy } = closed;
    expect(() => RfiRecordSchema.parse(missingClosedBy)).toThrow();
  });

  it("rejects a record with non-append-only or malformed history", () => {
    const opened = openRfi();
    expect(() =>
      RfiRecordSchema.parse({
        ...opened,
        history: [],
      }),
    ).toThrow();
    expect(() =>
      RfiRecordSchema.parse({
        ...opened,
        history: [{ event: "ANSWERED", actor: "USER", at: opened.created_at }],
      }),
    ).toThrow();
  });
});
