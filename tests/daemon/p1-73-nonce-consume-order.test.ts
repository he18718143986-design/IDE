/**
 * TASK-P1.73 DoD-(a)：Nonce 消费顺序——校验失败不消耗；重放被拒。
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  assertEvidenceControlAndRevision,
  MergeGateError,
} from "../../daemon/pipeline/merger";
import {
  getDefaultWitnessNonceStore,
  resetDefaultWitnessNonceStore,
} from "../../daemon/pipeline/sandbox-witness-nonce";

function makeSnapshot(nonce: string) {
  return {
    worker_control_mode: "SANDBOX_ENFORCED" as const,
    contract_revision: 1,
    sandbox_witness: {
      host_kind: "docker",
      via: "exit" as const,
      exit_code: 0,
      duration_ms: 50,
      worktree_root: "/repo/wt",
      nonce,
      contract_id: "c-p173-nonce",
      contract_revision: 1,
      session_id: "sess-p173",
    },
  };
}

describe("TASK-P1.73 Nonce consume order", () => {
  beforeEach(() => {
    resetDefaultWitnessNonceStore();
  });

  it("P173-A1：非破坏性校验（consumeNonce=false）不消耗 Nonce；随后仍可消费", () => {
    const store = getDefaultWitnessNonceStore();
    const binding = store.generateNonce({
      contract_id: "c-p173-nonce",
      contract_revision: 1,
      session_id: "sess-p173",
      worktree_root: "/repo/wt",
    });
    const snapshot = makeSnapshot(binding.nonce);

    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
        contractId: "c-p173-nonce",
        consumeNonce: false,
      }),
    ).not.toThrow();

    // 校验失败场景：错误合同版本 → 抛错且 Nonce 仍可用
    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 99, "/repo/wt", {
        contractId: "c-p173-nonce",
        consumeNonce: false,
      }),
    ).toThrow(MergeGateError);

    // 失败后仍可原子消费一次
    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
        contractId: "c-p173-nonce",
        consumeNonce: true,
      }),
    ).not.toThrow();
  });

  it("P173-A2：重放同一 Nonce 被拒", () => {
    const store = getDefaultWitnessNonceStore();
    const binding = store.generateNonce({
      contract_id: "c-p173-nonce",
      contract_revision: 1,
      session_id: "sess-p173",
      worktree_root: "/repo/wt",
    });
    const snapshot = makeSnapshot(binding.nonce);

    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
        contractId: "c-p173-nonce",
        consumeNonce: true,
      }),
    ).not.toThrow();

    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
        contractId: "c-p173-nonce",
        consumeNonce: true,
      }),
    ).toThrow(MergeGateError);
  });

  it("P173-A3：绑定错配校验失败（consumeNonce=false）不消耗 Nonce", () => {
    const store = getDefaultWitnessNonceStore();
    const binding = store.generateNonce({
      contract_id: "c-p173-nonce",
      contract_revision: 1,
      session_id: "sess-p173",
      worktree_root: "/repo/wt",
    });
    const snapshot = makeSnapshot(binding.nonce);

    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
        contractId: "c-OTHER",
        consumeNonce: false,
      }),
    ).toThrow(MergeGateError);

    // 正确绑定后仍可消费
    expect(() =>
      assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
        contractId: "c-p173-nonce",
        consumeNonce: true,
      }),
    ).not.toThrow();
  });
});
