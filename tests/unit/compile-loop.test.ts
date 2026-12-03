/**
 * TASK-J.10：编译循环 ADV-26～28（STALE 重试 / 耗尽 / ABA）。
 */
import { describe, expect, it, vi } from "vitest";
import {
  COMPILER_DEBOUNCE_MS,
  COMPILER_MODEL_TIMEOUT_MS,
  FAILURE_BANNER_TEXT,
  IntentCompileLoop,
  RETRYABLE_FAILURE_BANNER_TEXT,
  TIMEOUT_RETRY_BANNER_TEXT,
  type IntentCompilerModelClient,
} from "../../daemon/supervisor/intent-compiler/compile-loop";
import { state } from "../helpers/scheme-patch-fixtures";
import type { LedgerState } from "../../src/lib/journey/scheme-patch-types";

function harness(opts: {
  casResults: Array<
    | { ok: true; revision: number }
    | { ok: false; reason: "cas_mismatch" | "io" }
  >;
  /** 每次模型调用时读取的 revision 序列；缺省恒 12 */
  revisions?: number[];
}) {
  const timers: { fn: () => void; ms: number }[] = [];
  let callIdx = 0;
  let casIdx = 0;
  const logs: Record<string, unknown>[] = [];
  const revisionSeq = opts.revisions ? [...opts.revisions] : [];
  let currentRev = revisionSeq.shift() ?? 12;

  const getState = (): LedgerState => state({ scheme_revision: currentRev });

  const client: IntentCompilerModelClient = {
    async generate() {
      callIdx += 1;
      // 合法空补丁（noop）
      return {
        ok: true,
        raw: { quotes: [], ops: [] },
        input_tokens: 1,
        output_tokens: 1,
        model_id: "stub",
      };
    },
  };

  const transcript = [
    { turn_id: "T5", role: "user" as const, text: "我要导出报表" },
  ];
  const view = {
    get: (id: string) =>
      id === "T5"
        ? {
            turn_id: "T5",
            role: "user" as const,
            seq: 5,
            text: "我要导出报表",
            text_sha256: "0".repeat(64),
          }
        : undefined,
  };

  const loop = new IntentCompileLoop({
    getState,
    getTranscript: () => transcript,
    getTranscriptView: () => view,
    modelClient: client,
    casWrite: async () => {
      const r = opts.casResults[casIdx] ?? {
        ok: true as const,
        revision: currentRev + 1,
      };
      casIdx += 1;
      if (r.ok) {
        currentRev = r.revision;
      } else if (revisionSeq.length > 0) {
        // 模拟用户手改推进 revision
        currentRev = revisionSeq.shift() ?? currentRev + 1;
      } else {
        currentRev += 1;
      }
      return r;
    },
    randomNonce: () => "aabbccdd",
    setTimeoutFn: (fn, ms) => {
      timers.push({ fn: fn as () => void, ms });
      return timers.length;
    },
    clearTimeoutFn: () => undefined,
    newId: () => "ITEM-1",
    onLog: (e) => logs.push(e),
  });

  return {
    loop,
    logs,
    get callCount() {
      return callIdx;
    },
    get casCount() {
      return casIdx;
    },
    async flush() {
      const due = timers
        .splice(0, timers.length)
        .filter((t) => t.ms === COMPILER_DEBOUNCE_MS);
      for (const t of due) t.fn();
      await vi.waitFor(() => {
        expect(loop.getStats().lastStatus).not.toBe("debouncing");
        expect(loop.getStats().lastStatus).not.toBe("running");
      });
    },
  };
}

describe("ADV-26～28 编译循环 STALE", () => {
  it("ADV-26：attempt0 CAS mismatch → 重试一次 → applied；失败计数不增加", async () => {
    const h = harness({
      casResults: [
        { ok: false, reason: "cas_mismatch" },
        { ok: true, revision: 13 },
      ],
      revisions: [12, 13],
    });
    h.loop.notifyUserTurnCommitted("T5");
    await h.flush();
    expect(h.callCount).toBe(2);
    expect(h.loop.getStats().lastStatus).toBe("noop"); // 空 ops → noop
    expect(h.loop.getStats().failureCount).toBe(0);
    expect(h.loop.getStats().batchCursor).toBe("T5");
  });

  it("ADV-27：第二次仍 CAS mismatch → stale；失败计数不增加；游标不推进", async () => {
    const h = harness({
      casResults: [
        { ok: false, reason: "cas_mismatch" },
        { ok: false, reason: "cas_mismatch" },
      ],
      revisions: [12, 13, 14],
    });
    h.loop.notifyUserTurnCommitted("T5");
    await h.flush();
    expect(h.callCount).toBe(2);
    expect(h.loop.getStats().lastStatus).toBe("stale");
    expect(h.loop.getStats().failureCount).toBe(0);
    expect(h.loop.getStats().batchCursor).toBeNull();
  });

  it("ADV-28：迟到补丁（ABA）经 CAS 挡下后可重编译", async () => {
    // 第一次 CAS 失败（内容回到旧修订的表象），第二次成功
    const h = harness({
      casResults: [
        { ok: false, reason: "cas_mismatch" },
        { ok: true, revision: 13 },
      ],
      revisions: [12, 13],
    });
    h.loop.notifyUserTurnCommitted("T5");
    await h.flush();
    expect(h.loop.getStats().lastStatus).toBe("noop");
    expect(h.logs.some((l) => l["kind"] === "compiler_cas_mismatch")).toBe(
      true,
    );
  });
});

// ---------------------------------------------------------------------------
// TASK-P1.33：同 T1 就地重试 / 失败态可观测（P133-P1 / P133-P3 / P133-P4）
// ---------------------------------------------------------------------------

type ScriptedResult =
  | "timeout"
  | "schema"
  | "ok"
  | { deferred: Promise<void>; then: "ok" | "timeout" };

function retryHarness(opts: { script: ScriptedResult[]; frozen?: boolean }) {
  const timers: { fn: () => void; ms: number }[] = [];
  const banners: Array<string | null> = [];
  const logs: Record<string, unknown>[] = [];
  const script = [...opts.script];
  let calls = 0;
  let casCount = 0;
  let currentRev = 12;
  let frozen = opts.frozen === true;

  const client: IntentCompilerModelClient = {
    async generate() {
      calls += 1;
      let step = script.shift() ?? "ok";
      if (typeof step === "object") {
        await step.deferred;
        step = step.then;
      }
      if (step === "timeout") return { ok: false, reason: "canceled" };
      if (step === "schema") {
        return { ok: false, reason: "schema", detail: "did not match schema" };
      }
      return {
        ok: true,
        raw: { quotes: [], ops: [] },
        input_tokens: 1,
        output_tokens: 1,
        model_id: "stub",
      };
    },
  };
  const transcript = [
    { turn_id: "T1", role: "user" as const, text: "我要导出报表" },
  ];
  const view = {
    get: (id: string) =>
      id === "T1"
        ? {
            turn_id: "T1",
            role: "user" as const,
            seq: 1,
            text: "我要导出报表",
            text_sha256: "0".repeat(64),
          }
        : undefined,
  };
  const loop = new IntentCompileLoop({
    getState: () => state({ scheme_revision: currentRev }),
    getTranscript: () => transcript,
    getTranscriptView: () => view,
    isFrozen: () => frozen,
    modelClient: client,
    casWrite: async () => {
      casCount += 1;
      currentRev += 1;
      return { ok: true, revision: currentRev };
    },
    randomNonce: () => "aabbccdd",
    setTimeoutFn: (fn, ms) => {
      timers.push({ fn: fn as () => void, ms });
      return timers.length;
    },
    clearTimeoutFn: () => undefined,
    newId: () => "ITEM-1",
    onBanner: (t) => banners.push(t),
    onLog: (e) => logs.push(e),
  });
  const settle = async () => {
    await vi.waitFor(() => {
      const s = loop.getStats().lastStatus;
      expect(s).not.toBe("debouncing");
      expect(s).not.toBe("running");
    });
  };
  return {
    loop,
    banners,
    logs,
    get calls() {
      return calls;
    },
    get casCount() {
      return casCount;
    },
    setFrozen(v: boolean) {
      frozen = v;
    },
    async flushDebounce() {
      const due = timers
        .splice(0, timers.length)
        .filter((t) => t.ms === COMPILER_DEBOUNCE_MS);
      for (const t of due) t.fn();
      await settle();
    },
    settle,
  };
}

describe("TASK-P1.33 同 T1 就地重试与失败态可观测", () => {
  it("P133-P1：超时后 retryPending 重跑同批；不新增 pending、成功后才推进游标并清失败态", async () => {
    const h = retryHarness({ script: ["timeout", "ok"] });
    h.loop.notifyUserTurnCommitted("T1");
    await h.flushDebounce();
    expect(h.loop.getStats().lastStatus).toBe("rejected");
    expect(h.loop.getStats().batchCursor).toBeNull();
    const failed = h.loop.getStatusSnapshot();
    expect(failed.pending_turns).toBe(1);
    expect(failed.retry_available).toBe(true);
    expect(failed.last_failure).toMatchObject({
      stage: "model",
      detail: "timeout",
      timeout: true,
    });
    expect(h.loop.isTurnPending("T1")).toBe(true);

    const r = h.loop.retryPending();
    expect(r).toEqual({ accepted: true, reason: "accepted" });
    await h.settle();

    expect(h.calls).toBe(2);
    expect(h.casCount).toBe(1);
    const stats = h.loop.getStats();
    expect(stats.lastStatus).toBe("noop");
    expect(stats.batchCursor).toBe("T1");
    expect(stats.failureCount).toBe(0);
    const ok = h.loop.getStatusSnapshot();
    expect(ok.pending_turns).toBe(0);
    expect(ok.last_failure).toBeNull();
    expect(ok.retry_available).toBe(false);
    expect(ok.banner).toBeNull();
    expect(h.logs.some((l) => l["kind"] === "compiler_retry")).toBe(true);
  });

  it("P133-P1：指定 turnId 不在未消费批次时拒绝（turn_not_pending），不调模型", async () => {
    const h = retryHarness({ script: ["timeout"] });
    h.loop.notifyUserTurnCommitted("T1");
    await h.flushDebounce();
    expect(h.loop.retryPending({ turnId: "T9" })).toEqual({
      accepted: false,
      reason: "turn_not_pending",
    });
    expect(h.calls).toBe(1);
  });

  it("P133-P1：无 pending / 已成功 / 冻结三态 no-op，不调模型", async () => {
    const empty = retryHarness({ script: [] });
    expect(empty.loop.retryPending()).toEqual({
      accepted: false,
      reason: "no_pending",
    });
    expect(empty.calls).toBe(0);

    const done = retryHarness({ script: ["ok"] });
    done.loop.notifyUserTurnCommitted("T1");
    await done.flushDebounce();
    expect(done.loop.getStats().lastStatus).toBe("noop");
    expect(done.loop.retryPending()).toEqual({
      accepted: false,
      reason: "no_pending",
    });
    expect(done.calls).toBe(1);

    const fz = retryHarness({ script: ["timeout", "ok"] });
    fz.loop.notifyUserTurnCommitted("T1");
    await fz.flushDebounce();
    fz.setFrozen(true);
    expect(fz.loop.retryPending()).toEqual({
      accepted: false,
      reason: "frozen",
    });
    expect(fz.loop.getStatusSnapshot().retry_available).toBe(false);
    expect(fz.calls).toBe(1);
  });

  it("P133-P1：未失败（防抖中）时 not_failed，不抢跑", () => {
    const h = retryHarness({ script: ["ok"] });
    h.loop.notifyUserTurnCommitted("T1");
    expect(h.loop.retryPending()).toEqual({
      accepted: false,
      reason: "not_failed",
    });
    expect(h.calls).toBe(0);
  });

  it("P133-P1：重试在途时再次重试不并发调用模型", async () => {
    let release: () => void = () => undefined;
    const deferred = new Promise<void>((r) => {
      release = r;
    });
    const h = retryHarness({
      script: ["timeout", { deferred, then: "ok" }],
    });
    h.loop.notifyUserTurnCommitted("T1");
    await h.flushDebounce();
    expect(h.loop.retryPending().accepted).toBe(true);
    // 在途：lastStatus=running → 第二次重试不受理，模型只被调一次
    expect(h.loop.getStatusSnapshot().in_flight).toBe(true);
    expect(h.loop.retryPending()).toEqual({
      accepted: false,
      reason: "not_failed",
    });
    release();
    await h.settle();
    expect(h.calls).toBe(2);
    expect(h.loop.getStats().lastStatus).toBe("noop");
  });

  it("P133-P3：未满阈值超时显示超时文案；非超时失败显示可重试文案；不再静默清空", async () => {
    const h = retryHarness({ script: ["timeout", "schema"] });
    h.loop.notifyUserTurnCommitted("T1");
    await h.flushDebounce();
    expect(h.banners.at(-1)).toBe(TIMEOUT_RETRY_BANNER_TEXT);
    expect(h.loop.getStatusSnapshot().banner).toBe(TIMEOUT_RETRY_BANNER_TEXT);
    h.loop.retryPending();
    await h.settle();
    expect(h.banners.at(-1)).toBe(RETRYABLE_FAILURE_BANNER_TEXT);
    expect(h.banners).not.toContain(null);
  });

  it("P133-P4：满 3 次失败仍是 FAILURE_BANNER_TEXT（语义不变），仍可显式重试", async () => {
    const h = retryHarness({ script: ["timeout", "timeout", "timeout", "ok"] });
    h.loop.notifyUserTurnCommitted("T1");
    await h.flushDebounce();
    h.loop.retryPending();
    await h.settle();
    h.loop.retryPending();
    await h.settle();
    expect(h.loop.getStats().failureCount).toBe(3);
    expect(h.banners.at(-1)).toBe(FAILURE_BANNER_TEXT);
    expect(h.loop.getStatusSnapshot().retry_available).toBe(true);
    h.loop.retryPending();
    await h.settle();
    expect(h.loop.getStats().lastStatus).toBe("noop");
    expect(h.banners.at(-1)).toBeNull();
  });

  it("P133-P4：首次即成功路径 modelCalls 不变（=1），无重试日志", async () => {
    const h = retryHarness({ script: ["ok"] });
    h.loop.notifyUserTurnCommitted("T1");
    await h.flushDebounce();
    expect(h.loop.getStats().modelCalls).toBe(1);
    expect(h.logs.some((l) => l["kind"] === "compiler_retry")).toBe(false);
  });

  it("P133-P4：30s 超时常量未改", () => {
    expect(COMPILER_MODEL_TIMEOUT_MS).toBe(30_000);
  });
});
