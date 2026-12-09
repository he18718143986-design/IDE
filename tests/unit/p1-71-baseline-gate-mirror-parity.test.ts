/**
 * TASK-P1.71：前端镜像 vs `baseline-gates.ts` 逐项一致性。
 * 测试侧可 import daemon（含 node:fs）；渲染端模块不得反向依赖 daemon。
 */
import { describe, expect, it } from "vitest";
import {
  REQUIRED_BASELINE_GATES,
  baselineGateCommand,
  isBaselineGateAlias,
  isBaselineGateCommandShape,
} from "../../daemon/guard/baseline-gates";
import {
  DISPLAY_BASELINE_GATE_ALIASES,
  displayBaselineGateCommand,
  isDisplayBaselineGateAlias,
  isDisplayBaselineGateCommandShape,
} from "../../src/lib/baseline-gate-display";

describe("TASK-P1.71 镜像 alias 集合与标准形状与 baseline-gates.ts 逐项相等", () => {
  it("P171-PARITY-1：镜像 alias 集合与 REQUIRED_BASELINE_GATES 同序同值", () => {
    expect([...DISPLAY_BASELINE_GATE_ALIASES]).toEqual(
      REQUIRED_BASELINE_GATES.map((g) => g.alias),
    );
  });

  it("P171-PARITY-2：每个 alias 的标准形状 executable/args 与 baselineGateCommand 一致", () => {
    for (const alias of DISPLAY_BASELINE_GATE_ALIASES) {
      const mirrored = displayBaselineGateCommand(alias);
      const canonical = baselineGateCommand(alias);
      expect(mirrored.executable).toBe(canonical.executable);
      expect([...mirrored.args]).toEqual([...canonical.args]);
    }
  });

  it("P171-PARITY-3：isDisplayBaselineGateAlias 与 isBaselineGateAlias 同判", () => {
    for (const alias of DISPLAY_BASELINE_GATE_ALIASES) {
      expect(isDisplayBaselineGateAlias(alias)).toBe(true);
      expect(isBaselineGateAlias(alias)).toBe(true);
    }
    expect(isDisplayBaselineGateAlias("npm-test")).toBe(false);
    expect(isBaselineGateAlias("npm-test")).toBe(false);
  });

  it("P171-PARITY-4：标准形状判定与 isBaselineGateCommandShape 同判", () => {
    for (const alias of DISPLAY_BASELINE_GATE_ALIASES) {
      const shape = displayBaselineGateCommand(alias);
      expect(isDisplayBaselineGateCommandShape(alias, shape)).toBe(true);
      expect(isBaselineGateCommandShape(alias, shape)).toBe(true);
      const drifted = {
        executable: shape.executable,
        args: [...shape.args, "--exit", "0"],
      };
      expect(isDisplayBaselineGateCommandShape(alias, drifted)).toBe(false);
      expect(isBaselineGateCommandShape(alias, drifted)).toBe(false);
    }
  });
});
