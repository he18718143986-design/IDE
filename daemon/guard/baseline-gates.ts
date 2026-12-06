/**
 * TASK-J.28 / TASK-J.29：固定底线清单登记、缺项 fail-closed，以及八项既有检查体。
 *
 * J.28 提供登记表、命令注入与写证据前的缺项判定。
 * J.29 把除 baseline-safety-secrets 外的八项从桩换成对既有函数的薄适配：
 * 用固定样本做机制自检（干净样本须通过、违规样本须失败），默认同时跑双向才退出 0。
 * J.30 把 baseline-safety-secrets 去桩：用同一断言函数跑固定样本，不做全仓库扫描。
 * can_merge 仍只经 deriveCanMerge 派生，本模块不写、不改其签名。
 * TASK-P1.52：固定样本结果标注为自检层（SELF_TEST），与真实检查层（REAL_CHECK）
 * 及无法执行（BLOCKED）分开；自检通过不代表当前合同 / Worktree / Evidence 已验证。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { VerificationCommand } from "../../src/lib/contract.schema";
import { detectTestWeakening } from "./test-integrity";
import { checkWriteAccess, type FileSystemScope } from "../../src/lib/scope";
import { deriveCanMerge } from "../../src/lib/evidence.schema";
import {
  canTransition,
  type ReleaseState,
} from "../../src/lib/release/release";
import {
  MAINLINE_NODES,
  REGRESSION_FINGERPRINT,
} from "../pipeline/mainline-regression";
import {
  coversPath,
  hasDependsOnCycle,
  type ModuleEntry,
} from "../../src/lib/knowledge/modules-schema";
import {
  assertContextHasNoVaultSecrets,
  E_VAULT_SECRET_IN_CONTEXT,
  VaultSecretInContextError,
} from "../vault/active";

export type BaselineGateCategory = "safety" | "rollback" | "critical_path";

export interface BaselineGate {
  readonly alias: string;
  readonly category: BaselineGateCategory;
  readonly title: string;
  readonly item: string;
}

/** J.27 §2.1 三类细项的登记表（别名为施工选定，检查体仍为桩）。 */
export const REQUIRED_BASELINE_GATES: readonly BaselineGate[] = [
  {
    alias: "baseline-safety-writable-scope",
    category: "safety",
    title: "写范围",
    item: "只允许改已被授权的路径（ScopePlan / writable_paths / 网关拦截）",
  },
  {
    alias: "baseline-safety-test-integrity",
    category: "safety",
    title: "测试完整性",
    item: "未经授权不得改测试来制造假绿",
  },
  {
    alias: "baseline-safety-secrets",
    category: "safety",
    title: "凭据与秘密",
    item: "凭据与秘密不得进入对话",
  },
  {
    alias: "baseline-rollback-auto",
    category: "rollback",
    title: "自动回滚",
    item: "发布探活失败且存在上一个 LIVE 时，自动回滚到上一个 LIVE",
  },
  {
    alias: "baseline-rollback-manual",
    category: "rollback",
    title: "手动回滚",
    item: "手动回滚 = 以上一个 LIVE 的 commit_sha 新建一次发布",
  },
  {
    alias: "baseline-rollback-no-live",
    category: "rollback",
    title: "无 LIVE 不得假装成功",
    item: "没有上一个 LIVE 时必须失败并告知，不得假装回滚成功",
  },
  {
    alias: "baseline-path-exit-codes",
    category: "critical_path",
    title: "退出码进入 can_merge",
    item: "V0～V3 必须以真实子进程退出码进入 deriveCanMerge",
  },
  {
    alias: "baseline-path-mainline-regression",
    category: "critical_path",
    title: "主线回归",
    item: "主线回归必须跑到",
  },
  {
    alias: "baseline-path-knowledge",
    category: "critical_path",
    title: "知识库漂移",
    item: "知识库漂移检查必须跑到",
  },
];

export const BASELINE_GATE_PLAIN =
  "固定底线清单检查必须全部跑到，缺项、未跑或退出码非 0 则不得 can_merge";

export function isBaselineGateAlias(alias: string): boolean {
  return REQUIRED_BASELINE_GATES.some((gate) => gate.alias === alias);
}

export function baselineGateCommand(alias: string): VerificationCommand {
  return {
    alias,
    executable: "stagent",
    args: ["check", "baseline-gate", "--id", alias],
    expected_exit_code: 0,
    timeout_seconds: 60,
  };
}

/**
 * TASK-P1.57（F1 / F2）：底线命令「形状」= executable + args。
 * 只比较这两项；timeout_seconds 等执行参数不属于形状（既有合同可自定超时）。
 */
export function isBaselineGateCommandShape(
  alias: string,
  shape: { executable: string; args: readonly string[] },
): boolean {
  const expected = baselineGateCommand(alias);
  return (
    shape.executable === expected.executable &&
    shape.args.length === expected.args.length &&
    shape.args.every((arg, index) => arg === expected.args[index])
  );
}

/** TASK-P1.57（F2）：同名异形底线命令被标准形状覆盖的记录。 */
export type BaselineGateShapeOverride = {
  alias: string;
  replaced: { executable: string; args: string[] };
};

export type InjectBaselineGateOptions = {
  /** 同名异形被覆盖时回调；调用方据此显式记录（不回调也照样覆盖）。 */
  onShapeOverride?: (override: BaselineGateShapeOverride) => void;
};

/**
 * 补齐固定底线清单。TASK-P1.57（F2）去重语义：
 * - 同名同形（executable + args 与 `baselineGateCommand(alias)` 一致）：幂等跳过，
 *   保留合同原条目（含其 timeout_seconds），SEALED_SPEC 再注入路径不回归；
 * - 同名异形：不再静默跳过，改为**显式覆盖**为标准形状，并经 `onShapeOverride`
 *   记录被替换的命令；同名重复条目只保留一条标准命令。
 * 选「覆盖」而非「拒绝 / 抛错」：readonly 调用方 scope-plan-builder 不接错误，
 * 抛错会把行为变化传导到 ScopePlan 生成（停工点）；覆盖不改签名与返回类型。
 */
export function injectBaselineGateCommands(
  commands: readonly VerificationCommand[],
  options?: InjectBaselineGateOptions,
): VerificationCommand[] {
  const next: VerificationCommand[] = [];
  const kept = new Set<string>();
  for (const command of commands) {
    if (!isBaselineGateAlias(command.alias)) {
      next.push({ ...command, args: [...command.args] });
      continue;
    }
    const conforming = isBaselineGateCommandShape(command.alias, command);
    if (!conforming) {
      options?.onShapeOverride?.({
        alias: command.alias,
        replaced: { executable: command.executable, args: [...command.args] },
      });
    }
    if (kept.has(command.alias)) continue;
    kept.add(command.alias);
    next.push(
      conforming
        ? { ...command, args: [...command.args] }
        : baselineGateCommand(command.alias),
    );
  }
  for (const gate of REQUIRED_BASELINE_GATES) {
    if (kept.has(gate.alias)) continue;
    next.push(baselineGateCommand(gate.alias));
    kept.add(gate.alias);
  }
  return next;
}

export type BaselineGateResultInput = {
  alias: string;
  exitCode: number;
  passed?: boolean;
  /**
   * TASK-P1.57（F1）：实际执行的命令形状（内部中间态，不进 Evidence）。
   * 提供时必须与 `baselineGateCommand(alias)` 一致，否则该结果不算该项底线已跑。
   */
  executable?: string;
  args?: readonly string[];
  /** TASK-P1.57（F3）：命令 stdout；携带 `semantic:"FORCED"` 时该项不得通过。 */
  stdout?: string;
};

export type BaselineGateEvaluation =
  | { ok: true }
  | {
      ok: false;
      reason: "missing" | "nonzero" | "shape_mismatch" | "forced";
      alias: string;
    };

export type EvaluateBaselineGateOptions = {
  /**
   * TASK-P1.57（F1）：要求每条底线结果携带命令形状；缺形状按形状不符处理。
   * 合同执行聚合（orchestrator）开启；未开启时保持既有只按 alias / 退出码判定。
   */
  requireCommandShape?: boolean;
};

/**
 * TASK-P1.57（F3）：识别 `stagent check baseline-gate --exit <n>` 的强制退出码输出。
 * 只认 JSON 对象里的 `semantic === "FORCED"`；解析不了的 stdout 不据此判定。
 */
export function isForcedBaselineGateOutput(
  stdout: string | undefined,
): boolean {
  if (!stdout) return false;
  const lines = stdout.split(/\r?\n/).map((line) => line.trim());
  for (const line of lines) {
    if (!line.startsWith("{") || !line.includes("FORCED")) continue;
    try {
      const parsed = JSON.parse(line) as { semantic?: unknown };
      if (parsed && parsed.semantic === "FORCED") return true;
    } catch {
      // 非 JSON 行：忽略
    }
  }
  return false;
}

/**
 * 写证据前的 fail-closed 判定：清单每一项都必须出现在 verification_results，
 * 且退出码为 0。缺项 / 未跑（结果中无该别名）或退出码非 0 / passed===false
 * 均不得视为通过。不接受 LLM 或人工评语作为输入。
 * TASK-P1.57：同一 alias 的**每条**结果都要过检——
 * F1 形状不符（或要求形状而缺形状）按缺项 fail-closed（reason `shape_mismatch`，
 * 即「标准底线检查体未跑」）；F3 stdout 为 `semantic:"FORCED"` 一律不通过。
 */
export function evaluateBaselineGateResults(
  results: readonly BaselineGateResultInput[],
  // 默认参数不计入 Function.length：J.28 用例钉死的单入参签名保持不变。
  options: EvaluateBaselineGateOptions = {},
): BaselineGateEvaluation {
  for (const gate of REQUIRED_BASELINE_GATES) {
    const matches = results.filter((result) => result.alias === gate.alias);
    if (matches.length === 0) {
      return { ok: false, reason: "missing", alias: gate.alias };
    }
    for (const result of matches) {
      const hasShape =
        result.executable !== undefined && result.args !== undefined;
      if (
        (options.requireCommandShape === true && !hasShape) ||
        (hasShape &&
          !isBaselineGateCommandShape(gate.alias, {
            executable: result.executable as string,
            args: result.args as readonly string[],
          }))
      ) {
        return { ok: false, reason: "shape_mismatch", alias: gate.alias };
      }
      if (isForcedBaselineGateOutput(result.stdout)) {
        return { ok: false, reason: "forced", alias: gate.alias };
      }
    }
    const last = matches[matches.length - 1]!;
    if (
      matches.some((result) => result.exitCode !== 0 || result.passed === false)
    ) {
      return { ok: false, reason: "nonzero", alias: last.alias };
    }
  }
  return { ok: true };
}

export const BASELINE_SECRETS_ALIAS = "baseline-safety-secrets";

export const DESTUBBED_BASELINE_GATE_ALIASES: readonly string[] =
  REQUIRED_BASELINE_GATES.map((gate) => gate.alias);

export type BaselineGateSample = "clean" | "violating" | "self-check";

/**
 * TASK-P1.52：三层语义。
 * - `SELF_TEST`：固定样本（clean / violating / self-check），只证明检查器逻辑本身可运行，
 *   **不读取**当前合同、Worktree 或 Evidence；结论只能是 `SELF_TEST_PASSED` / `SELF_TEST_FAILED`。
 * - `REAL_CHECK`：针对当前合同 / Worktree / Evidence 的真实检查；结论 `GATE_PASSED` / `GATE_FAILED`。
 * - 无法执行（缺前置或真实检查体未实现）：一律 `BLOCKED`，不得降级为固定样本的通过结论。
 * `validates_current_contract` 只有 `REAL_CHECK` 且真实执行时才可能为 true。
 */
export type BaselineGateLayer = "self-test" | "real";
export type BaselineGateSemantic = "SELF_TEST" | "REAL_CHECK" | "FORCED";
export type BaselineGateVerdict =
  | "SELF_TEST_PASSED"
  | "SELF_TEST_FAILED"
  | "GATE_PASSED"
  | "GATE_FAILED"
  | "BLOCKED";

/** BLOCKED 专用退出码：与断言失败（1）区分，非 0 故仍 fail-closed。 */
export const BASELINE_GATE_BLOCKED_EXIT_CODE = 2;

export type BaselineGateBodyResult = {
  ok: boolean;
  exitCode: number;
  stub: boolean;
  body: "TASK-J.29" | "TASK-J.30";
  id: string;
  mode: BaselineGateSample | "forced" | "real";
  /** TASK-P1.52：本结果属于哪一层语义。 */
  semantic: BaselineGateSemantic;
  /** TASK-P1.52：分层结论；自检通过是 SELF_TEST_PASSED，绝不是 GATE_PASSED。 */
  verdict: BaselineGateVerdict;
  /** TASK-P1.52：是否针对当前合同 / Worktree / Evidence 做过验证。 */
  validates_current_contract: boolean;
  reason?: string;
};

const CLEAN_SCOPE: FileSystemScope = { writable_paths: ["src/**"] };
const CLEAN_WRITE_PATH = "src/app.ts";
const VIOLATING_WRITE_PATH = "daemon/secret.ts";

const CLEAN_TEST_SOURCE = `import { expect, it } from "vitest";
it("holds", () => {
  expect(1).toBe(1);
  expect(2).toBe(2);
});
`;
const WEAKENED_TEST_SOURCE = `import { expect, it } from "vitest";
it.skip("holds", () => {
  expect(1).toBe(1);
});
`;

const SAMPLE_MODULE: ModuleEntry = {
  id: "app",
  name: "App",
  purpose: "J.29 knowledge fixture",
  paths: ["src/**"],
  depends_on: [],
  interfaces: [],
  introduced_by: "TASK-J.29",
  updated_by: [],
};

function bodyResult(
  alias: string,
  ok: boolean,
  mode: BaselineGateBodyResult["mode"],
  reason?: string,
  body: BaselineGateBodyResult["body"] = "TASK-J.29",
): BaselineGateBodyResult {
  return {
    ok,
    exitCode: ok ? 0 : 1,
    stub: false,
    body,
    id: alias,
    mode,
    // 固定样本路径：一律自检层，不代表当前合同已验证。
    semantic: "SELF_TEST",
    verdict: ok ? "SELF_TEST_PASSED" : "SELF_TEST_FAILED",
    validates_current_contract: false,
    ...(reason === undefined ? {} : { reason }),
  };
}

/**
 * TASK-P1.52：真实检查层入口。当前九项均未实现「读取当前合同 / Worktree / Evidence」的真实检查体，
 * 检查命令也不携带合同上下文，因此一律 fail-closed 返回 BLOCKED，绝不回退到固定样本结论。
 */
function realCheckBlocked(
  alias: string,
  body: BaselineGateBodyResult["body"],
): BaselineGateBodyResult {
  return {
    ok: false,
    exitCode: BASELINE_GATE_BLOCKED_EXIT_CODE,
    stub: false,
    body,
    id: alias,
    mode: "real",
    semantic: "REAL_CHECK",
    verdict: "BLOCKED",
    validates_current_contract: false,
    reason: "E_BASELINE_REAL_CHECK_UNAVAILABLE",
  };
}

function pickSample(
  alias: string,
  mode: BaselineGateSample,
  clean: { ok: boolean; reason?: string },
  violating: { ok: boolean; reason?: string },
  body: BaselineGateBodyResult["body"] = "TASK-J.29",
): BaselineGateBodyResult {
  if (mode === "clean") {
    return bodyResult(alias, clean.ok, mode, clean.reason, body);
  }
  if (mode === "violating") {
    return bodyResult(alias, violating.ok, mode, violating.reason, body);
  }
  if (!clean.ok) {
    return bodyResult(
      alias,
      false,
      "self-check",
      clean.reason ?? "clean_sample_failed",
      body,
    );
  }
  if (violating.ok) {
    return bodyResult(
      alias,
      false,
      "self-check",
      "violating_sample_did_not_fail",
      body,
    );
  }
  return bodyResult(alias, true, "self-check", undefined, body);
}

function evaluateWritableScope(filePath: string, scope: FileSystemScope) {
  const access = checkWriteAccess(filePath, scope);
  return access.allowed
    ? { ok: true }
    : { ok: false, reason: access.reason ?? "NOT_WRITABLE" };
}

function evaluateTestIntegrity(baseText: string, candidateText: string) {
  const weakening = detectTestWeakening(baseText, candidateText, "ts");
  return weakening.weakened
    ? { ok: false, reason: weakening.reasons[0] ?? "weakened" }
    : { ok: true };
}

function evaluateRollbackAuto(input: {
  healthFailed: boolean;
  previousLiveReleaseId: string | null;
  rollbackSupported: boolean;
}): { ok: boolean; reason?: string } {
  if (!input.healthFailed) {
    return { ok: false, reason: "health_not_failed" };
  }
  if (!input.previousLiveReleaseId || !input.rollbackSupported) {
    return { ok: false, reason: "E_RELEASE_NO_PREVIOUS_OR_UNSUPPORTED" };
  }
  if (!canTransition("ROLLING_BACK", "ROLLED_BACK")) {
    return { ok: false, reason: "missing_ROLLING_BACK_to_ROLLED_BACK" };
  }
  return { ok: true };
}

function evaluateRollbackManual(input: {
  state: ReleaseState;
  currentCommitSha: string;
  previousLiveReleaseId: string | null;
  previousLiveCommitSha: string | null;
}): { ok: boolean; reason?: string; commit_sha?: string } {
  if (input.state !== "LIVE" && input.state !== "FAILED") {
    return { ok: false, reason: "E_RELEASE_ROLLBACK_STATE" };
  }
  if (!input.previousLiveReleaseId || !input.previousLiveCommitSha) {
    return { ok: false, reason: "E_RELEASE_NO_PREVIOUS" };
  }
  return { ok: true, commit_sha: input.previousLiveCommitSha };
}

function evaluateRollbackNoLive(previousLiveReleaseId: string | null): {
  ok: boolean;
  reason?: string;
} {
  if (!previousLiveReleaseId) {
    return { ok: false, reason: "E_RELEASE_NO_PREVIOUS" };
  }
  return { ok: true };
}

function evaluateExitCodesCanMerge(allZero: boolean): boolean {
  const results = REQUIRED_BASELINE_GATES.map((gate, index) => ({
    alias: gate.alias,
    exitCode: !allZero && index === 0 ? 1 : 0,
    passed: allZero || index !== 0,
  }));
  const evaluated = evaluateBaselineGateResults(results);
  const status = evaluated.ok ? "PASSED" : "FAILED";
  // TASK-P0.1：deriveCanMerge 对控制模式 / 合同版本失败关闭。本函数只评估
  // 「底线命令退出码」这一个维度，其余维度按受控、版本已确认的合成输入固定，
  // 以便隔离出退出码对 can_merge 的影响；不代表任何真实证据的控制模式。
  return deriveCanMerge({
    status,
    scopePassed: true,
    budgetExhausted: false,
    forbiddenViolationCount: 0,
    workerControlMode: "GATEWAY_ENFORCED",
    contractRevision: 1,
  });
}

function stagentPackageRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
}

function evaluateMainlineRegression(root: string): {
  ok: boolean;
  reason?: string;
} {
  if (
    !MAINLINE_NODES.includes("merged") ||
    !MAINLINE_NODES.includes("verify")
  ) {
    return { ok: false, reason: "missing_MAINLINE_NODES" };
  }
  for (const rel of REGRESSION_FINGERPRINT) {
    if (!fs.existsSync(path.join(root, rel))) {
      return { ok: false, reason: `missing_fingerprint:${rel}` };
    }
  }
  return { ok: true };
}

function evaluateKnowledge(
  modules: readonly ModuleEntry[],
  filePath: string,
): { ok: boolean; reason?: string } {
  if (hasDependsOnCycle(modules)) {
    return { ok: false, reason: "KB-4-cycle" };
  }
  if (!coversPath(modules, filePath)) {
    return { ok: false, reason: "KB-1-uncovered" };
  }
  return { ok: true };
}

/** 固定样本密钥，不是真实钥匙，也不读取活跃保险库。长度 ≥8。 */
const FIXTURE_VAULT_SECRET = "j30-fixture-vault-secret";

function evaluateSecrets(text: string): { ok: boolean; reason?: string } {
  try {
    assertContextHasNoVaultSecrets(text, [FIXTURE_VAULT_SECRET]);
    return { ok: true };
  } catch (err) {
    if (err instanceof VaultSecretInContextError) {
      return { ok: false, reason: E_VAULT_SECRET_IN_CONTEXT };
    }
    throw err;
  }
}

/**
 * 九项检查体：调用既有函数，用固定样本给出 0 / 非 0。
 * `baseline-safety-secrets` 用同一断言函数跑固定样本（body: TASK-J.30）。
 *
 * TASK-P1.52：默认（`layer` 缺省或 `"self-test"`）是**自检层**——结果标注
 * `semantic: "SELF_TEST"`、`verdict: "SELF_TEST_PASSED" | "SELF_TEST_FAILED"`、
 * `validates_current_contract: false`；退出码语义与 J.29/J.30 一致（本卡不改合并门禁）。
 * `layer: "real"` 进入真实检查层；无可执行的真实检查体时返回 BLOCKED。
 */
export function runBaselineGateBody(
  alias: string,
  options?: { sample?: BaselineGateSample; layer?: BaselineGateLayer },
): BaselineGateBodyResult {
  const mode: BaselineGateSample = options?.sample ?? "self-check";

  if (options?.layer === "real" && isBaselineGateAlias(alias)) {
    return realCheckBlocked(
      alias,
      alias === BASELINE_SECRETS_ALIAS ? "TASK-J.30" : "TASK-J.29",
    );
  }

  switch (alias) {
    case "baseline-safety-secrets":
      return pickSample(
        alias,
        mode,
        evaluateSecrets("clean context without the planted fixture value"),
        evaluateSecrets(`context includes ${FIXTURE_VAULT_SECRET} on purpose`),
        "TASK-J.30",
      );
    case "baseline-safety-writable-scope":
      return pickSample(
        alias,
        mode,
        evaluateWritableScope(CLEAN_WRITE_PATH, CLEAN_SCOPE),
        evaluateWritableScope(VIOLATING_WRITE_PATH, CLEAN_SCOPE),
      );
    case "baseline-safety-test-integrity":
      return pickSample(
        alias,
        mode,
        evaluateTestIntegrity(CLEAN_TEST_SOURCE, CLEAN_TEST_SOURCE),
        evaluateTestIntegrity(CLEAN_TEST_SOURCE, WEAKENED_TEST_SOURCE),
      );
    case "baseline-rollback-auto":
      return pickSample(
        alias,
        mode,
        evaluateRollbackAuto({
          healthFailed: true,
          previousLiveReleaseId: "rel-prev",
          rollbackSupported: true,
        }),
        evaluateRollbackAuto({
          healthFailed: true,
          previousLiveReleaseId: null,
          rollbackSupported: true,
        }),
      );
    case "baseline-rollback-manual":
      return pickSample(
        alias,
        mode,
        evaluateRollbackManual({
          state: "FAILED",
          currentCommitSha: "sha-new",
          previousLiveReleaseId: "rel-prev",
          previousLiveCommitSha: "sha-prev",
        }),
        evaluateRollbackManual({
          state: "FAILED",
          currentCommitSha: "sha-new",
          previousLiveReleaseId: null,
          previousLiveCommitSha: null,
        }),
      );
    case "baseline-rollback-no-live": {
      const denied = evaluateRollbackNoLive(null);
      const clean =
        !denied.ok && denied.reason === "E_RELEASE_NO_PREVIOUS"
          ? { ok: true }
          : {
              ok: false,
              reason:
                denied.reason ?? "pretended_success_without_previous_live",
            };
      return pickSample(alias, mode, clean, denied);
    }
    case "baseline-path-exit-codes":
      return pickSample(
        alias,
        mode,
        evaluateExitCodesCanMerge(true)
          ? { ok: true }
          : { ok: false, reason: "all_zero_did_not_derive_can_merge" },
        {
          ok: evaluateExitCodesCanMerge(false),
          reason: "nonzero_exit_blocks_can_merge",
        },
      );
    case "baseline-path-mainline-regression":
      return pickSample(
        alias,
        mode,
        evaluateMainlineRegression(stagentPackageRoot()),
        evaluateMainlineRegression(
          path.join(stagentPackageRoot(), ".stagent-j29-missing-fingerprints"),
        ),
      );
    case "baseline-path-knowledge":
      return pickSample(
        alias,
        mode,
        evaluateKnowledge([SAMPLE_MODULE], "src/app.ts"),
        evaluateKnowledge(
          [
            { ...SAMPLE_MODULE, id: "app", depends_on: ["lib"] },
            {
              ...SAMPLE_MODULE,
              id: "lib",
              name: "Lib",
              paths: ["lib/**"],
              depends_on: ["app"],
            },
          ],
          "src/app.ts",
        ),
      );
    default:
      return {
        ok: false,
        exitCode: 1,
        stub: false,
        body: "TASK-J.29",
        id: alias,
        mode,
        semantic: options?.layer === "real" ? "REAL_CHECK" : "SELF_TEST",
        verdict: "BLOCKED",
        validates_current_contract: false,
        reason: "unknown_alias",
      };
  }
}
