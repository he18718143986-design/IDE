/**
 * TASK-P1.71（F6）：Console 批准卡用的底线登记表**前端镜像**。
 *
 * 来源：`daemon/guard/baseline-gates.ts` 的 `REQUIRED_BASELINE_GATES` /
 * `baselineGateCommand`。该文件引用 `node:fs` / `node:path` / `node:url`，
 * 渲染端不可直接 import，故在此手抄字段子集；一致性由
 * `tests/unit/p1-71-baseline-gate-mirror-parity.test.ts` 锁定。
 *
 * 只做提示判定，不是机制拦截（不封 B3；B4 人工兜底有效性不确定）。
 */

export type BaselineGateDisplayShape = {
  readonly executable: string;
  readonly args: readonly string[];
};

/** 与 `REQUIRED_BASELINE_GATES` 同序的九个底线 alias（镜像子集）。 */
export const DISPLAY_BASELINE_GATE_ALIASES = [
  "baseline-safety-writable-scope",
  "baseline-safety-test-integrity",
  "baseline-safety-secrets",
  "baseline-rollback-auto",
  "baseline-rollback-manual",
  "baseline-rollback-no-live",
  "baseline-path-exit-codes",
  "baseline-path-mainline-regression",
  "baseline-path-knowledge",
] as const;

export type DisplayBaselineGateAlias =
  (typeof DISPLAY_BASELINE_GATE_ALIASES)[number];

const DISPLAY_ALIAS_SET: ReadonlySet<string> = new Set(
  DISPLAY_BASELINE_GATE_ALIASES,
);

/** 与 `baselineGateCommand(alias)` 同形：`stagent check baseline-gate --id <alias>`。 */
export function displayBaselineGateCommand(
  alias: string,
): BaselineGateDisplayShape {
  return {
    executable: "stagent",
    args: ["check", "baseline-gate", "--id", alias],
  };
}

export function isDisplayBaselineGateAlias(alias: string): boolean {
  return DISPLAY_ALIAS_SET.has(alias);
}

export function isDisplayBaselineGateCommandShape(
  alias: string,
  shape: BaselineGateDisplayShape,
): boolean {
  if (!isDisplayBaselineGateAlias(alias)) return false;
  const expected = displayBaselineGateCommand(alias);
  return (
    shape.executable === expected.executable &&
    shape.args.length === expected.args.length &&
    shape.args.every((arg, index) => arg === expected.args[index])
  );
}

export type DisplayVerificationCommand = {
  readonly alias: string;
  readonly executable: string;
  readonly args: readonly string[];
};

/** 合同命令中无任何底线 alias → 零底线（批准前必显提示）。 */
export function isZeroBaselineCommands(
  commands: readonly DisplayVerificationCommand[],
): boolean {
  return !commands.some((c) => isDisplayBaselineGateAlias(c.alias));
}

/**
 * 底线 alias 存在但 executable/args 与标准形状不符的条目（逐条标注）。
 * 非底线 alias 不进入本清单（B3 通用提示不做）。
 */
export function listNonStandardBaselineCommands(
  commands: readonly DisplayVerificationCommand[],
): DisplayVerificationCommand[] {
  return commands.filter(
    (c) =>
      isDisplayBaselineGateAlias(c.alias) &&
      !isDisplayBaselineGateCommandShape(c.alias, {
        executable: c.executable,
        args: c.args,
      }),
  );
}

/** 零底线提示文案（对齐执行期事实：无底线判定 / 无 9 项真实检查，仅结果标注）。 */
export const ZERO_BASELINE_APPROVAL_HINT =
  "本合同没有底线命令：执行后不会跑底线判定和 9 项真实检查，只在结果里标注";

/** 非标准形状逐条标注文案前缀（后接 alias）。 */
export const NON_STANDARD_SHAPE_HINT_PREFIX =
  "非标准形状，执行时会被替换为标准底线命令";

export function nonStandardShapeHint(alias: string): string {
  return `${NON_STANDARD_SHAPE_HINT_PREFIX}：${alias}`;
}
