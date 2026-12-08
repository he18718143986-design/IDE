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
 * TASK-P1.58：增设「已上线真实检查」登记表（第一批四个 S 项）与进程内真实检查判定，
 * 由 orchestrator 聚合阶段消费主链既有执法结果；CLI `--layer real` 仍一律 BLOCKED。
 * TASK-P1.59：第二批登记回滚三项（R-γ 改动面适用 + R-β 回滚回归跑过）与主线回归（M-α，
 * 消费 `scripts/mainline-regression.mjs` 实际执行结果；TASK-P1.62 三清单对齐落地（B1+S1+R1），basis 标 alignment: aligned）。
 * TASK-P1.63：第 9 项凭据项登记（S-α「本合同文本无凭据夹带」+ D5 = D1 进程内重扫 + D4 名称级存在性证明），
 * 事实只带布尔 / 计数 / 后端类型，凭据值与名称不出本模块的收集函数。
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
import type { Vault } from "../vault/types";
import { RELEASE_TARGETS_REL } from "../release/targets-store";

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

/**
 * TASK-P1.58（O2）：「已上线真实检查」登记表（第一批四个 S 项）。
 * 登记项在合同执行聚合阶段（orchestrator，进程内、测试完整性之后、底线聚合之前）
 * 额外要求**本合同**真实检查通过——消费主链既有真实执法结果，不新建检查体；
 * TASK-P1.59 第二批追加回滚三项与主线回归；TASK-P1.63 追加凭据项（9/9 全部登记）。
 * 门禁只升不降：登记项的自检子进程条目保留并继续计入（Q4），真实结论叠加不替换。
 * 注意：`stagent check baseline-gate --layer real`（CLI 子进程）不携带合同上下文，
 * 仍一律 BLOCKED；本登记表只作用于聚合阶段进程内评估。
 */
export const REAL_CHECK_BASELINE_GATE_ALIASES: readonly string[] = [
  "baseline-safety-writable-scope",
  "baseline-safety-test-integrity",
  "baseline-path-exit-codes",
  "baseline-path-knowledge",
  // TASK-P1.59 第二批
  "baseline-rollback-auto",
  "baseline-rollback-manual",
  "baseline-rollback-no-live",
  "baseline-path-mainline-regression",
  // TASK-P1.63 凭据项（S-α + D5）；不进「不适用」白名单
  "baseline-safety-secrets",
];

/**
 * TASK-P1.58：允许「不适用」的登记项白名单（P1.55 条件 ③）。
 * safety×3 与 exit-codes 永不允许不适用；第一批中仅知识库项可能不适用。
 * TASK-P1.59：回滚三项（NA-RB-1）与主线回归（NA-ML-1）按 P1.55 条件 ③ 加入白名单。
 */
export const NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES: readonly string[] = [
  "baseline-path-knowledge",
  "baseline-rollback-auto",
  "baseline-rollback-manual",
  "baseline-rollback-no-live",
  "baseline-path-mainline-regression",
];

/**
 * TASK-P1.58（O4）：进程内合成结论条目的保留别名。不是底线 alias（不进
 * `evaluateBaselineGateResults` 的形状核对），也不得被合同命令占用。
 */
export const BASELINE_REAL_CHECK_SYNTHETIC_ALIAS = "baseline-real-check";

/** 知识库项「不适用」谓词编号（P1.55 条件 ①④）。 */
export const BASELINE_KNOWLEDGE_NA_RULE_ID = "NA-KB-1";

/** TASK-P1.59：回滚三项「不适用」谓词（R-γ：候选 diff ∩ 发布面为空）。 */
export const BASELINE_ROLLBACK_NA_RULE_ID = "NA-RB-1";

/** TASK-P1.59：主线回归「不适用」谓词（M-α：base 与 candidate 均非 Stagent 仓）。 */
export const BASELINE_MAINLINE_NA_RULE_ID = "NA-ML-1";

/**
 * TASK-P1.59（R-γ）：代码登记的发布面。`daemon/release/**`（含 release-manager.ts 的
 * L608 部署失败恢复 / L881 探活失败回滚 / L1005 手动回滚）、`src/lib/release/**`（发布记录与
 * 状态机）、发布目标配置（readonly targets-store 既有导出 RELEASE_TARGETS_REL）。
 */
export const BASELINE_ROLLBACK_RELEASE_SURFACE: readonly string[] = [
  "daemon/release/**",
  "src/lib/release/**",
  RELEASE_TARGETS_REL,
];

/**
 * TASK-P1.59（R-β）：各回滚项登记的回滚回归文件（须以 `npx vitest run <文件>` 形态跑过并通过）。
 * - auto：RO-02 / RO-03 等自动回滚回归（release-manager.ts L881 / L608 路径）；
 * - manual / no-live：本卡测试内的手动回滚与无 LIVE 回归（`rollback()` L1005 / E_RELEASE_NO_PREVIOUS）。
 */
export const BASELINE_ROLLBACK_REGRESSION_FILES: Readonly<
  Record<string, readonly string[]>
> = {
  "baseline-rollback-auto": ["tests/integration/release-local-process.test.ts"],
  "baseline-rollback-manual": [
    "tests/daemon/p1-59-baseline-real-check-batch2.test.ts",
  ],
  "baseline-rollback-no-live": [
    "tests/daemon/p1-59-baseline-real-check-batch2.test.ts",
  ],
};

/** TASK-P1.59（M-α）：Stagent 仓判定标识（两者同时存在）。 */
export const BASELINE_MAINLINE_MARKER_PATHS: readonly string[] = [
  "scripts/mainline-regression.mjs",
  "daemon/pipeline/mainline-regression.ts",
];

/** TASK-P1.59（M-α）：主线回归执行入口；npm 形态另以 package.json 为入口。 */
export const BASELINE_MAINLINE_ENTRY = "scripts/mainline-regression.mjs";

export function isRealCheckRegisteredAlias(alias: string): boolean {
  return REAL_CHECK_BASELINE_GATE_ALIASES.includes(alias);
}

export type BaselineRealCheckVerdict =
  "GATE_PASSED" | "GATE_FAILED" | "GATE_NOT_APPLICABLE" | "BLOCKED";

export type BaselineRealCheckBasisValue = string | number | boolean | string[];

export type BaselineRealCheckItem = {
  alias: string;
  verdict: BaselineRealCheckVerdict;
  reason?: string;
  na_rule_id?: string;
  /** 只有真实执行且通过才为 true；不适用 / 失败 / BLOCKED 永远 false（条件 ⑥）。 */
  validates_current_contract: boolean;
  /** 紧凑判定依据（机器事实摘要），写进合成条目 stdout。 */
  basis: Record<string, BaselineRealCheckBasisValue>;
};

/** 单条子进程验证结果（进程内评估只读的最小事实）。 */
export type BaselineRealCheckSubprocessResult = {
  alias: string;
  exitCode: number;
  passed: boolean;
  /** TASK-P1.59：命令形状（回滚回归 / 主线回归识别用）；缺省视为不匹配任何形态。 */
  executable?: string;
  args?: readonly string[];
};

/**
 * TASK-P1.58：四个 S 项真实检查所消费的既有执法事实（全部由 orchestrator 主链产生）。
 * 本模块只做纯函数判定，不读文件、不起进程。
 */
export type BaselineRealCheckFacts = {
  writableScope: {
    /** PRE_EXECUTION `assertCandidateScope` 结果（越界已抛错，走到聚合即 true）。 */
    prePassed: boolean;
    /** POST_VERIFICATION `assertCandidateScope` 结果（`postVerifyScope.passed`）。 */
    postPassed: boolean;
    /** `loadCurrentGatewayViolation(...) !== null`。 */
    gatewayViolation: boolean;
  };
  testIntegrity: {
    /** P0.4 / P0.14 `testBaselineFailureCode`；undefined 表示无阻断码。 */
    failureCode?: string | undefined;
    baselineRerunTriggered: boolean;
    baselineRerunPassed: boolean;
  };
  /** 本轮全部子进程验证结果（合成条目追加前；不含合成条目）。 */
  subprocessResults: readonly BaselineRealCheckSubprocessResult[];
  knowledge: {
    /** 合同是否含 check-knowledge 命令（alias 或 `stagent check knowledge` 形态）。 */
    commandAliases: readonly string[];
    /** Worktree 候选提交内 `docs/system/modules.yaml` 存在性；读取失败为 unreadable。 */
    modulesYaml: "present" | "absent" | "unreadable";
    /** 候选提交 SHA（审计方凭 Evidence git_info.task_commit_sha 重算）。 */
    candidateSha: string;
  };
  /**
   * TASK-P1.59：候选 diff 路径集（base..candidate，与 Evidence scope_audit.files_changed 同源，
   * 并入验证后工作树改动）；读取失败为 null（→ BLOCKED，不得降级为不适用）。
   */
  candidateDiff: {
    paths: readonly string[] | null;
    baseSha: string;
  };
  /** TASK-P1.59：base 或 candidate 提交内是否同时存在主线回归两标识文件。 */
  mainline: {
    markers: "present" | "absent" | "unreadable";
  };
  /**
   * TASK-P1.63（S-α + D5）：凭据项事实——只有布尔 / 计数 / 后端类型，**不含凭据值与名称**。
   * 由 `collectBaselineCredentialFacts` 在聚合阶段进程内生成；缺省视为无事实源（BLOCKED）。
   */
  credentials?: BaselineCredentialFacts | undefined;
};

/** TASK-P1.63：凭据项事实（D4 名称级存在性 + D1 进程内重扫计数）。 */
export type BaselineCredentialFacts = {
  /** D4：是否存在活跃保险库（`getActiveVault() !== null`）。 */
  vaultActive: boolean;
  /** D4：后端类型；无活跃库为 "none"。 */
  backendKind: "keychain" | "file" | "memory" | "none";
  /** D4：名称计数（只取数量，名称不出收集函数）；读取异常为 null（→ BLOCKED）。 */
  namesCount: number | null;
  /** 进程内缓存值的个数（只取数量）；名称计数 > 0 且本值为 0 = 未 hydrate（→ BLOCKED）。 */
  cachedCount: number;
  /** D1：重扫结果计数；无需扫描（无库 / 零秘密 / 未 hydrate / 读取异常）为 null。 */
  scan: {
    contractTextFields: number;
    contractTextHits: number;
    commandOutputStreams: number;
    commandOutputHits: number;
  } | null;
};

export type BaselineRealCheckReport = {
  ok: boolean;
  items: BaselineRealCheckItem[];
  /** 首个不通过项（ok=false 时给出）。 */
  blocking?: {
    alias: string;
    verdict: BaselineRealCheckVerdict;
    reason: string;
  };
  counts: {
    registered: number;
    total: number;
    real_passed: number;
    not_applicable: number;
    failed: number;
  };
};

function realItem(
  alias: string,
  verdict: BaselineRealCheckVerdict,
  basis: Record<string, BaselineRealCheckBasisValue>,
  extra?: { reason?: string; na_rule_id?: string },
): BaselineRealCheckItem {
  return {
    alias,
    verdict,
    ...(extra?.reason === undefined ? {} : { reason: extra.reason }),
    ...(extra?.na_rule_id === undefined
      ? {}
      : { na_rule_id: extra.na_rule_id }),
    validates_current_contract: verdict === "GATE_PASSED",
    basis,
  };
}

/** 写范围：消费 PRE / POST `assertCandidateScope` 与网关违规记录（接线，不新建）。 */
function realCheckWritableScope(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckItem {
  const alias = "baseline-safety-writable-scope";
  const f = facts.writableScope;
  const basis = {
    pre: f.prePassed,
    post: f.postPassed,
    gw_violation: f.gatewayViolation,
  };
  if (!f.prePassed) {
    return realItem(alias, "GATE_FAILED", basis, { reason: "pre_scope" });
  }
  if (!f.postPassed) {
    return realItem(alias, "GATE_FAILED", basis, { reason: "post_scope" });
  }
  if (f.gatewayViolation) {
    return realItem(alias, "GATE_FAILED", basis, {
      reason: "gateway_violation",
    });
  }
  return realItem(alias, "GATE_PASSED", basis);
}

/** 测试完整性：消费 P0.4 隔离重跑结果（循环后、进程内）。不改 status 优先级。 */
function realCheckTestIntegrity(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckItem {
  const alias = "baseline-safety-test-integrity";
  const f = facts.testIntegrity;
  const basis: Record<string, BaselineRealCheckBasisValue> = {
    code: f.failureCode ?? "none",
    rerun: f.baselineRerunTriggered,
    rerun_passed: f.baselineRerunPassed,
  };
  if (f.failureCode !== undefined) {
    return realItem(alias, "GATE_FAILED", basis, { reason: f.failureCode });
  }
  if (!f.baselineRerunPassed) {
    return realItem(alias, "GATE_FAILED", basis, {
      reason: "baseline_rerun_failed",
    });
  }
  return realItem(alias, "GATE_PASSED", basis);
}

const EXIT_CODES_ALIAS = "baseline-path-exit-codes";

/**
 * 退出码：消费本轮网关子进程退出码与 passed 的一致性（gateway `isError = exitCode !== 0`）。
 * 取非底线条目；无非底线条目时取除本项外的底线子进程条目（规则记入 basis.set）。
 * 集合为空判 GATE_FAILED——本项永不允许「不适用」。
 */
function realCheckExitCodes(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckItem {
  const subprocess = facts.subprocessResults.filter(
    (r) => r.alias !== BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  );
  const nonBaseline = subprocess.filter((r) => !isBaselineGateAlias(r.alias));
  const set = nonBaseline.length > 0 ? "non-baseline" : "baseline-fallback";
  const consumed =
    nonBaseline.length > 0
      ? nonBaseline
      : subprocess.filter((r) => r.alias !== EXIT_CODES_ALIAS);
  const mismatched = consumed
    .filter(
      (r) => !Number.isInteger(r.exitCode) || r.passed !== (r.exitCode === 0),
    )
    .map((r) => r.alias);
  const basis: Record<string, BaselineRealCheckBasisValue> = {
    set,
    n: consumed.length,
    mismatch: [...new Set(mismatched)],
  };
  if (consumed.length === 0) {
    return realItem(EXIT_CODES_ALIAS, "GATE_FAILED", basis, {
      reason: "no_subprocess_results",
    });
  }
  if (mismatched.length > 0) {
    return realItem(EXIT_CODES_ALIAS, "GATE_FAILED", basis, {
      reason: "exit_code_passed_mismatch",
    });
  }
  return realItem(EXIT_CODES_ALIAS, "GATE_PASSED", basis);
}

/**
 * 知识库：消费 check-knowledge 结果（与 orchestrator `knowledgeFailed` 同源）。
 * 「不适用」谓词 NA-KB-1（P1.55 六条件）：合同无 check-knowledge 命令 **且**
 * 候选提交内无 `docs/system/modules.yaml`；读取失败 BLOCKED；modules.yaml 存在却无
 * check-knowledge 判 GATE_FAILED；有命令但无结果判 GATE_FAILED。子进程 stdout 里写
 * 「不适用」（NA-γ）不被读取，不可能据此通过。
 */
function realCheckKnowledge(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckItem {
  const alias = "baseline-path-knowledge";
  const f = facts.knowledge;
  const aliases = new Set(f.commandAliases);
  const results = facts.subprocessResults.filter((r) => aliases.has(r.alias));
  const basis: Record<string, BaselineRealCheckBasisValue> = {
    cmd: f.commandAliases.length > 0,
    results: results.length,
    modules_yaml: f.modulesYaml,
    sha: f.candidateSha,
  };
  if (f.commandAliases.length > 0) {
    if (results.length === 0) {
      return realItem(alias, "GATE_FAILED", basis, {
        reason: "check_knowledge_not_run",
      });
    }
    if (results.some((r) => !r.passed || r.exitCode !== 0)) {
      return realItem(alias, "GATE_FAILED", basis, {
        reason: "check_knowledge_failed",
      });
    }
    return realItem(alias, "GATE_PASSED", basis);
  }
  if (f.modulesYaml === "unreadable") {
    return realItem(alias, "BLOCKED", basis, {
      reason: "modules_yaml_unreadable",
    });
  }
  if (f.modulesYaml === "present") {
    return realItem(alias, "GATE_FAILED", basis, {
      reason: "check_knowledge_missing",
    });
  }
  return realItem(alias, "GATE_NOT_APPLICABLE", basis, {
    na_rule_id: BASELINE_KNOWLEDGE_NA_RULE_ID,
  });
}

function normalizeRepoPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^\.\//, "");
}

/** 发布面匹配：`x/**` 按目录前缀，其余精确匹配。 */
export function isReleaseSurfacePath(filePath: string): boolean {
  const p = normalizeRepoPath(filePath);
  return BASELINE_ROLLBACK_RELEASE_SURFACE.some((entry) =>
    entry.endsWith("/**") ? p.startsWith(entry.slice(0, -2)) : p === entry,
  );
}

/** `npx vitest run … <file> …` 形态且包含指定文件之一。 */
function isVitestRunOf(
  r: BaselineRealCheckSubprocessResult,
  files: readonly string[],
): boolean {
  if (r.executable !== "npx" || !r.args) return false;
  if (r.args[0] !== "vitest" || r.args[1] !== "run") return false;
  const targets = r.args.slice(2).map(normalizeRepoPath);
  return files.some((f) => targets.includes(f));
}

/** 主线回归执行形态：`node scripts/mainline-regression.mjs` 或 `npm run test:mainline`。 */
function mainlineRunForm(
  r: BaselineRealCheckSubprocessResult,
): "node" | "npm" | null {
  if (!r.args) return null;
  if (
    r.executable === "node" &&
    r.args.length === 1 &&
    normalizeRepoPath(r.args[0]!) === BASELINE_MAINLINE_ENTRY
  ) {
    return "node";
  }
  if (
    r.executable === "npm" &&
    r.args.length === 2 &&
    r.args[0] === "run" &&
    r.args[1] === "test:mainline"
  ) {
    return "npm";
  }
  return null;
}

/**
 * 回滚三项（R-γ + R-β）：
 * - R-γ 决定是否适用：候选 diff ∩ 发布面为空 → GATE_NOT_APPLICABLE（NA-RB-1）；diff 读不到 → BLOCKED；
 * - 命中发布面 → R-β：本合同须有子进程结果以 `npx vitest run <登记回归文件>` 跑过且全部通过；
 *   登记回归文件本身出现在 diff 中 → GATE_FAILED（防改回归自证）。
 * 门禁时刻结构上不存在本合同的发布记录（发布仅在合并后由用户手动触发），本检查不读取、
 * 不伪造其可达性，basis.rec 如实写 "none_at_gate"。
 */
function makeRollbackEvaluator(alias: string) {
  return (facts: BaselineRealCheckFacts): BaselineRealCheckItem => {
    const files = BASELINE_ROLLBACK_REGRESSION_FILES[alias] ?? [];
    const paths = facts.candidateDiff.paths;
    if (paths === null) {
      return realItem(
        alias,
        "BLOCKED",
        { base: facts.candidateDiff.baseSha },
        { reason: "diff_unreadable" },
      );
    }
    const normalized = paths.map(normalizeRepoPath);
    const hits = [...new Set(normalized.filter(isReleaseSurfacePath))];
    if (hits.length === 0) {
      return realItem(
        alias,
        "GATE_NOT_APPLICABLE",
        { hits: 0, n: normalized.length, base: facts.candidateDiff.baseSha },
        { na_rule_id: BASELINE_ROLLBACK_NA_RULE_ID },
      );
    }
    const runs = facts.subprocessResults.filter((r) => isVitestRunOf(r, files));
    const basis: Record<string, BaselineRealCheckBasisValue> = {
      hits: hits.length,
      files: [...files],
      runs: runs.length,
      rec: "none_at_gate",
    };
    if (files.length === 0) {
      return realItem(alias, "BLOCKED", basis, {
        reason: "no_regression_registered",
      });
    }
    if (files.some((f) => normalized.includes(f))) {
      return realItem(alias, "GATE_FAILED", basis, {
        reason: "rollback_regression_modified",
      });
    }
    if (runs.length === 0) {
      return realItem(alias, "GATE_FAILED", basis, {
        reason: "rollback_regression_not_run",
      });
    }
    if (runs.some((r) => !r.passed || r.exitCode !== 0)) {
      return realItem(alias, "GATE_FAILED", basis, {
        reason: "rollback_regression_failed",
      });
    }
    return realItem(alias, "GATE_PASSED", basis);
  };
}

/**
 * 主线回归（M-α）：Stagent 仓 = base **或** candidate 同时含两标识文件（取 base 防删标识逃逸）；
 * 两者都否 → GATE_NOT_APPLICABLE（NA-ML-1）；读不到 → BLOCKED。Stagent 仓须有本合同子进程
 * 以 `node scripts/mainline-regression.mjs` 或 `npm run test:mainline` 跑过并通过；入口文件
 * （npm 形态另加 package.json）出现在 diff 中 → GATE_FAILED（防改入口自证）。
 * 只消费 `.mjs` 入口的实际执行；三清单已按 TASK-P1.62 对齐（basis.alignment = "aligned"），
 * 共享事实源 JSON 同属入口（改它 → mainline_entry_modified，防缩小实跑集自证）。
 */
function realCheckMainlineRegression(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckItem {
  const alias = "baseline-path-mainline-regression";
  const markers = facts.mainline.markers;
  if (markers === "unreadable") {
    return realItem(
      alias,
      "BLOCKED",
      { markers, alignment: "aligned" },
      { reason: "mainline_markers_unreadable" },
    );
  }
  if (markers === "absent") {
    return realItem(
      alias,
      "GATE_NOT_APPLICABLE",
      { markers, alignment: "aligned" },
      { na_rule_id: BASELINE_MAINLINE_NA_RULE_ID },
    );
  }
  const runs = facts.subprocessResults
    .map((r) => ({ r, form: mainlineRunForm(r) }))
    .filter(
      (
        x,
      ): x is { r: BaselineRealCheckSubprocessResult; form: "node" | "npm" } =>
        x.form !== null,
    );
  const forms = [...new Set(runs.map((x) => x.form))];
  const basis: Record<string, BaselineRealCheckBasisValue> = {
    markers,
    runs: runs.length,
    form: forms,
    alignment: "aligned",
  };
  const paths = facts.candidateDiff.paths;
  if (paths === null) {
    return realItem(alias, "BLOCKED", basis, { reason: "diff_unreadable" });
  }
  if (runs.length === 0) {
    return realItem(alias, "GATE_FAILED", basis, {
      reason: "mainline_regression_not_run",
    });
  }
  const normalized = paths.map(normalizeRepoPath);
  const entries = new Set<string>([
    BASELINE_MAINLINE_ENTRY,
    "daemon/pipeline/mainline-regression.manifest.json",
  ]);
  if (forms.includes("npm")) entries.add("package.json");
  if (normalized.some((p) => entries.has(p))) {
    return realItem(alias, "GATE_FAILED", basis, {
      reason: "mainline_entry_modified",
    });
  }
  if (runs.some(({ r }) => !r.passed || r.exitCode !== 0)) {
    return realItem(alias, "GATE_FAILED", basis, {
      reason: "mainline_regression_failed",
    });
  }
  return realItem(alias, "GATE_PASSED", basis);
}

/** TASK-P1.63：凭据项命中来源类别（只报类别与计数，不报位置细节）。 */
export const BASELINE_CREDENTIAL_HIT_SOURCES = [
  "contract_text",
  "command_output",
] as const;

/**
 * TASK-P1.63（D1）：进程内重扫——逐段文本复用 `assertContextHasNoVaultSecrets`
 * （显式传入值集合，同一「长度 ≥6」过滤），只返回命中段数；值不出本函数、不进返回值。
 */
export function countTextsWithVaultValues(
  texts: readonly string[],
  values: readonly string[],
): number {
  let hits = 0;
  for (const text of texts) {
    try {
      assertContextHasNoVaultSecrets(text, values);
    } catch (err) {
      if (err instanceof VaultSecretInContextError) {
        hits += 1;
        continue;
      }
      throw err;
    }
  }
  return hits;
}

/**
 * TASK-P1.63：「合同文本」= 合同对象内全部字符串叶子（递归，含 intent / verification_spec /
 * authorization 等各字段的值；不含字段名）。逐叶扫描，避免 JSON 转义导致漏判。
 */
export function collectContractTextFields(contract: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<unknown>();
  const walk = (value: unknown): void => {
    if (typeof value === "string") {
      out.push(value);
      return;
    }
    if (value === null || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const v of value) walk(v);
      return;
    }
    for (const v of Object.values(value as Record<string, unknown>)) walk(v);
  };
  walk(contract);
  return out;
}

/**
 * TASK-P1.63（D5 = D1 + D4）：聚合阶段进程内收集凭据项事实。
 * - D4：只读活跃库是否存在、后端类型、名称数量（`listNames()` 立即取 length），不读后端值；
 * - D1：用进程内缓存值（`currentValues()`）重扫合同文本与命令输出，只出命中计数；
 * - 返回值只含布尔 / 计数 / 后端类型；凭据值与名称不出本函数。读取异常 → namesCount=null。
 */
export async function collectBaselineCredentialFacts(input: {
  vault: Vault | null;
  contractTexts: readonly string[];
  commandOutputs: readonly string[];
}): Promise<BaselineCredentialFacts> {
  const vault = input.vault;
  if (vault === null) {
    return {
      vaultActive: false,
      backendKind: "none",
      namesCount: 0,
      cachedCount: 0,
      scan: null,
    };
  }
  const backendKind = vault.backendKind;
  let namesCount: number;
  let values: readonly string[];
  try {
    namesCount = (await vault.listNames()).length;
    values = vault.currentValues();
  } catch {
    return {
      vaultActive: true,
      backendKind,
      namesCount: null,
      cachedCount: 0,
      scan: null,
    };
  }
  const cachedCount = values.length;
  if (namesCount === 0 || cachedCount === 0) {
    return {
      vaultActive: true,
      backendKind,
      namesCount,
      cachedCount,
      scan: null,
    };
  }
  return {
    vaultActive: true,
    backendKind,
    namesCount,
    cachedCount,
    scan: {
      contractTextFields: input.contractTexts.length,
      contractTextHits: countTextsWithVaultValues(input.contractTexts, values),
      commandOutputStreams: input.commandOutputs.length,
      commandOutputHits: countTextsWithVaultValues(
        input.commandOutputs,
        values,
      ),
    },
  };
}

/**
 * TASK-P1.63：凭据项真实检查（S-α「本合同文本无凭据夹带」）。
 * 判定：无事实 / 无活跃库 / 读取异常 / 名称计数 > 0 但缓存未 hydrate → BLOCKED；
 * 活跃且零秘密 → GATE_PASSED（secrets_considered=0）；任一来源命中 → GATE_FAILED；其余 GATE_PASSED。
 * basis：D4 三字段 vault_active / backend_kind / secrets_considered；BLOCKED 附 blocked 原因码；
 * 命中时附各来源类别命中计数。不写凭据名称、值、片段或哈希。
 */
function realCheckSecrets(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckItem {
  const alias = BASELINE_SECRETS_ALIAS;
  const f = facts.credentials;
  if (f === undefined) {
    return realItem(
      alias,
      "BLOCKED",
      { vault_active: false, backend_kind: "none", blocked: "no_vault_facts" },
      { reason: "no_vault_facts" },
    );
  }
  if (!f.vaultActive) {
    return realItem(
      alias,
      "BLOCKED",
      {
        vault_active: false,
        backend_kind: "none",
        secrets_considered: 0,
        blocked: "no_active_vault",
      },
      { reason: "no_active_vault" },
    );
  }
  if (f.namesCount === null) {
    return realItem(
      alias,
      "BLOCKED",
      {
        vault_active: true,
        backend_kind: f.backendKind,
        blocked: "vault_read_error",
      },
      { reason: "vault_read_error" },
    );
  }
  const basis: Record<string, BaselineRealCheckBasisValue> = {
    vault_active: true,
    backend_kind: f.backendKind,
    secrets_considered: f.namesCount,
  };
  if (f.namesCount === 0) {
    return realItem(alias, "GATE_PASSED", basis);
  }
  if (f.cachedCount === 0) {
    return realItem(
      alias,
      "BLOCKED",
      { ...basis, blocked: "vault_not_hydrated" },
      { reason: "vault_not_hydrated" },
    );
  }
  if (f.scan === null) {
    return realItem(
      alias,
      "BLOCKED",
      { ...basis, blocked: "scan_unavailable" },
      { reason: "scan_unavailable" },
    );
  }
  const { contractTextHits, commandOutputHits } = f.scan;
  if (contractTextHits > 0 || commandOutputHits > 0) {
    return realItem(
      alias,
      "GATE_FAILED",
      {
        ...basis,
        hit_contract_text: contractTextHits,
        hit_command_output: commandOutputHits,
      },
      {
        reason:
          contractTextHits > 0
            ? "credential_in_contract_text"
            : "credential_in_command_output",
      },
    );
  }
  return realItem(alias, "GATE_PASSED", basis);
}

const REAL_CHECK_EVALUATORS: Readonly<
  Record<string, (facts: BaselineRealCheckFacts) => BaselineRealCheckItem>
> = {
  "baseline-safety-writable-scope": realCheckWritableScope,
  "baseline-safety-test-integrity": realCheckTestIntegrity,
  "baseline-path-exit-codes": realCheckExitCodes,
  "baseline-path-knowledge": realCheckKnowledge,
  "baseline-rollback-auto": makeRollbackEvaluator("baseline-rollback-auto"),
  "baseline-rollback-manual": makeRollbackEvaluator("baseline-rollback-manual"),
  "baseline-rollback-no-live": makeRollbackEvaluator(
    "baseline-rollback-no-live",
  ),
  "baseline-path-mainline-regression": realCheckMainlineRegression,
  "baseline-safety-secrets": realCheckSecrets,
};

/**
 * TASK-P1.58：登记项真实检查聚合（纯函数）。
 * - 只评估登记表内的项；登记了却无判定体 → BLOCKED（fail-closed）；
 * - 通过 = GATE_PASSED，或 GATE_NOT_APPLICABLE 且 alias 在白名单内；
 *   白名单外出现不适用一律按不通过处理；
 * - 子进程结果占用保留别名 → BLOCKED（合成条目身份不可伪造）。
 */
export function evaluateBaselineRealChecks(
  facts: BaselineRealCheckFacts,
): BaselineRealCheckReport {
  const reservedTaken = facts.subprocessResults.some(
    (r) => r.alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  );
  const items: BaselineRealCheckItem[] = REAL_CHECK_BASELINE_GATE_ALIASES.map(
    (alias) => {
      const evaluate = REAL_CHECK_EVALUATORS[alias];
      if (!evaluate) {
        return realItem(alias, "BLOCKED", {}, { reason: "no_real_check_body" });
      }
      const item = evaluate(facts);
      if (
        item.verdict === "GATE_NOT_APPLICABLE" &&
        !NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES.includes(alias)
      ) {
        return { ...item, verdict: "BLOCKED", reason: "na_not_allowed" };
      }
      return item;
    },
  );
  let blocking: BaselineRealCheckReport["blocking"];
  if (reservedTaken) {
    blocking = {
      alias: BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      verdict: "BLOCKED",
      reason: "reserved_alias_taken",
    };
  }
  for (const item of items) {
    if (blocking) break;
    const passes =
      item.verdict === "GATE_PASSED" ||
      (item.verdict === "GATE_NOT_APPLICABLE" &&
        NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES.includes(item.alias));
    if (!passes) {
      blocking = {
        alias: item.alias,
        verdict: item.verdict,
        reason: item.reason ?? item.verdict,
      };
    }
  }
  const counts = {
    registered: items.length,
    total: REQUIRED_BASELINE_GATES.length,
    real_passed: items.filter((i) => i.verdict === "GATE_PASSED").length,
    not_applicable: items.filter((i) => i.verdict === "GATE_NOT_APPLICABLE")
      .length,
    failed: items.filter(
      (i) => i.verdict === "GATE_FAILED" || i.verdict === "BLOCKED",
    ).length,
  };
  return {
    ok: blocking === undefined,
    items,
    ...(blocking === undefined ? {} : { blocking }),
    counts,
  };
}

/** 合成条目 stdout 上限（Evidence `stdout_tail` 截 2000 字符，留余量）。 */
export const BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS = 1_800;

/**
 * TASK-P1.58（O4）：合成条目 stdout——单行紧凑 JSON，如实标注进程内、非子进程。
 * 超长时逐步丢弃 basis 细节：先丢 GATE_PASSED 项 basis（TASK-P1.59，保留不适用 / 失败项依据），
 * 再不行全丢（保留 alias / verdict / reason / na_rule_id），
 * 保证不被 Evidence 尾截截断成不可解析。
 */
export function formatBaselineRealCheckOutput(
  report: BaselineRealCheckReport,
): string {
  const head = {
    semantic: "REAL_CHECK",
    source: "in-process",
    subprocess: false,
    stage: "aggregation",
    task: "TASK-P1.58",
    ok: report.ok,
    registered: `${report.counts.registered}/${report.counts.total}`,
  };
  const compact = (withBasis: (i: BaselineRealCheckItem) => boolean) =>
    JSON.stringify({
      ...head,
      items: report.items.map((i) => ({
        id: i.alias,
        v: i.verdict,
        ...(i.reason === undefined ? {} : { r: i.reason }),
        ...(i.na_rule_id === undefined ? {} : { na: i.na_rule_id }),
        vc: i.validates_current_contract,
        ...(withBasis(i) ? { b: i.basis } : {}),
      })),
      ...(report.blocking === undefined ? {} : { blocking: report.blocking }),
    });
  const full = compact(() => true);
  if (full.length <= BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS) return full;
  const partial = compact((i) => i.verdict !== "GATE_PASSED");
  if (partial.length <= BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS) return partial;
  return compact(() => false);
}

/**
 * TASK-P1.58：verdict.summary 标注——如实写「已登记 X/9 项真实」与各结论计数。
 */
export function describeBaselineRealCheckSummary(
  report: BaselineRealCheckReport,
): string {
  const c = report.counts;
  return `底线真实检查层（聚合阶段进程内评估、非子进程）：已登记 ${c.registered}/${c.total} 项真实（通过 ${c.real_passed}、不适用 ${c.not_applicable}、未通过 ${c.failed}），其余 ${c.total - c.registered} 项仍为自检口径`;
}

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
