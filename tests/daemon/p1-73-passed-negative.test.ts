/**
 * TASK-P1.73 DoD-(c)：PASSED 负向——零命令/ENOENT/非零/超时/拦截不得可合并 PASSED。
 *
 * 口径：orchestrator 对五路径分别置 BLOCKED/FAILED（readonly 直读实装）；
 * 本测对派生函数 deriveCanMerge 与「status≠PASSED → 不可合并」做逐路径断言，
 * 不改 orchestrator / baseline-gates / Evidence 字段语义。
 */
import { describe, it, expect } from "vitest";
import { deriveCanMerge } from "../../src/lib/evidence.schema";

const baseOk = {
  scopePassed: true,
  budgetExhausted: false,
  forbiddenViolationCount: 0,
  workerControlMode: "GATEWAY_ENFORCED" as const,
  contractRevision: 1,
};

describe("TASK-P1.73 PASSED negatives", () => {
  it("P173-C1 零命令：status=BLOCKED → can_merge=false（对齐 G1 / N-⑩）", () => {
    // orchestrator：zeroCommands → status BLOCKED，不得 PASSED
    expect(
      deriveCanMerge({ ...baseOk, status: "BLOCKED" }),
    ).toBe(false);
    expect(
      deriveCanMerge({ ...baseOk, status: "PASSED" }),
    ).toBe(true); // 对照：仅真实 PASSED 可合并
  });

  it("P173-C2 ENOENT：命令缺失 → status=FAILED → can_merge=false", () => {
    // orchestrator：子进程 ENOENT → passed:false → allPassed:false → FAILED
    expect(
      deriveCanMerge({ ...baseOk, status: "FAILED" }),
    ).toBe(false);
  });

  it("P173-C3 非零退出：passed:false → status=FAILED → can_merge=false", () => {
    expect(
      deriveCanMerge({ ...baseOk, status: "FAILED" }),
    ).toBe(false);
  });

  it("P173-C4 超时：timedOut → passed:false → status=FAILED/BLOCKED → can_merge=false", () => {
    expect(
      deriveCanMerge({ ...baseOk, status: "FAILED" }),
    ).toBe(false);
    expect(
      deriveCanMerge({ ...baseOk, status: "BLOCKED" }),
    ).toBe(false);
  });

  it("P173-C5 拦截：interceptorBlocked → status=BLOCKED + UNCONTROLLED → can_merge=false", () => {
    expect(
      deriveCanMerge({
        ...baseOk,
        status: "BLOCKED",
        workerControlMode: "UNCONTROLLED_EXTERNAL",
      }),
    ).toBe(false);
    // 即便误标 PASSED，不受控模式仍 fail-closed
    expect(
      deriveCanMerge({
        ...baseOk,
        status: "PASSED",
        workerControlMode: "UNCONTROLLED_EXTERNAL",
      }),
    ).toBe(false);
  });
});
