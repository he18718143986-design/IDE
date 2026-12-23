import { canonicalizeJson, signEvidencePayload } from "./evidence-signer";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  getDefaultWitnessNonceStore,
  type WitnessNonceBinding,
} from "./sandbox-witness-nonce";
import { collectAllContractSecrets } from "../worker/policy-guard";
import { redactSensitiveText } from "../runner/env-filter";
import { getActiveVault } from "../vault";
import type {
  LifecycleState,
  SoftwareContract,
} from "../../src/lib/contract.schema";
import { effectiveCreationMode } from "../../src/lib/contract.schema";
import {
  evidenceBundleSchema,
  deriveCanMerge,
  type ManualConfirmationRecord,
  type EvidenceBundle,
  type TestIntegrityEvidence,
} from "../../src/lib/evidence.schema";
import { ContractStore } from "./contract-store";
import {
  ScopedWorktreeGateway,
  assertContractControlModeEnforced,
} from "../mcp/gateway";
import {
  getExecTokenStore,
  tokenFingerprint,
  type ExecTokenStore,
} from "../core/exec-token";
import { runBoundaryStop } from "../guard/boundary-stop";
import {
  graveyardBlockMessage,
  graveyardViolationTags,
  prepareDispatchGate,
  scanWorktreeGraveyard,
  type GraveyardGateContext,
} from "../guard/graveyard-wiring";
import { WorkerScopeError } from "../worker/ai-worker";
import { loadBaselineDirtyExclusions } from "../baseline/scope-defaults";
import {
  evaluateLatestDemoGate,
  type DemoSignGateDecision,
} from "../supervisor/demo/signing-gate";
import {
  projectDeliveryState,
  type DeliveryState,
} from "../../src/lib/state/delivery-state";
import {
  loadReworkCounter,
  saveReworkCounter,
  seedReworkCounterFromAcceptance,
  recordVerificationRoundFailure,
  splitAssertionRequest,
  type SplitFlowResult,
} from "../guard/rework-store";
import {
  ReworkCounter,
  type ReworkCounterSnapshot,
} from "../guard/assertion-identity";
import { CostMonitor } from "../guard/cost-monitor";
import { LoopGuard } from "../guard/loop-guard";
import {
  isTestPath,
  classifyTouchedTestPaths,
  executeBaselineRerun,
} from "../guard/test-integrity";
import {
  BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  BASELINE_GATE_BLOCKED_EXIT_CODE,
  describeBaselineRealCheckSummary,
  evaluateBaselineGateResults,
  evaluateBaselineRealChecks,
  BASELINE_MAINLINE_MARKER_PATHS,
  formatBaselineRealCheckOutput,
  injectBaselineGateCommands,
  isBaselineGateAlias,
  type BaselineGateShapeOverride,
  type BaselineRealCheckReport,
  collectBaselineCredentialFacts,
  collectContractTextFields,
} from "../guard/baseline-gates";
import { computeWorktreeFingerprint } from "../guard/evidence-integrity";
import { collectGitRangeFacts } from "../supervisor/dispute/evidence-triad";
import {
  contractLockPath,
  withContractLock,
  InvalidStateTransitionError,
} from "../core/contract-mutex";
import { killProcessTree } from "../runner/process-tree";
import { runCommand } from "../runner/command-runner";
import type { DeadlockResilience } from "../state/deadlock-resilience";
import { writeStateFile } from "../guard/state-store";
import {
  loadCurrentGatewayViolation,
  saveGatewayViolation,
} from "../guard/gateway-violation-store";
import {
  type WorkerChange,
  type WorkerModelClient,
  type WorkerRunResult,
} from "../worker/ai-worker";
// TASK-W.6：编排器只依赖 Registry 抽象与派工契约，不 import 具体适配器类（OCP）。
// 内置 Managed AI 工厂由 default-worker-registry 模块持有，经 Registry 注入。
import type { AdapterRegistry } from "../worker/adapter-registry";
import {
  isControlledDispatchable,
  requireControlledDispatch,
  type WorkerDispatchContext,
} from "../worker/worker-dispatch";
import {
  createDefaultWorkerRegistry,
  OPENHANDS_WORKER_ADAPTER_ID,
} from "../worker/default-worker-registry";
import { resolveEvidenceControlMode } from "../worker/worker-adapter.interface";
import type {
  ContainerHostPort,
  SandboxMountMode,
  SandboxWitness,
} from "../worker/sandbox/container-host";
import { createVerificationContainerCommandRunner } from "../worker/sandbox/verification-container-runner";
import {
  RuntimeInterceptor,
  type GatewayViolation,
} from "../worker/runtime-interceptor";
import { assessCommandThreat, isRepoTrusted } from "../worker/threat-guard";
import {
  ensurePlaytestStagentView,
  isPlaytestCheckCommand,
  resolvePlaytestCheckArgs,
} from "../supervisor/preview/resolve-playtest-check-args";
import { OpenAiWorkerClient } from "../worker/openai-client";
import type { ModelGatewayWitnessSnapshot } from "../worker/cli-host/model-gateway-proxy";
import {
  assertDependencyPreparationBindingCurrent,
  assertValidatedDependencyCopy,
  createDefaultDependencyPreparationPort,
  unmountDependencySymlink,
  type DependencyPreparationPort,
} from "../deps/resolver";
import {
  createTaskWorktree,
  DirtyWorktreeConfirmationRequiredError,
  execGit,
  getWorktreePath,
  removeTaskWorktree,
  type WorktreeInfo,
} from "../git/worktree-manager";
import type { PhaseOverlay } from "../mcp/gateway";
import {
  runTwoPhaseConstruction,
  type TwoPhaseHooks,
  type TwoPhaseResult,
} from "./two-phase-runner";
import { shouldRunTwoPhase } from "./two-phase";
import {
  runDesignStep,
  applyDesignDependencyAllow,
  designNotePath,
  type DesignNoteGenerator,
  type DesignSuspensionReason,
} from "../supervisor/design/design-step";
import type {
  DesignNote,
  DetectedEscalation,
} from "../../src/lib/design/design-note";
import type {
  ProjectPlan,
  ProjectPlanScheme,
  RepoFacts,
} from "../../src/lib/project/project-plan";

import {
  deriveObligations,
  detectRunner,
  obligationCommand,
  repoFactsFromPackageJson,
  type TestObligation,
} from "../../src/lib/verification/obligations";
import {
  E_OUT_OF_SCOPE_UNTRACKED,
  UntrackedScopeViolationError,
  describeUntrackedViolations,
  enforceUntrackedScope,
  type UntrackedScopePhase,
  type UntrackedScopeReport,
} from "./untracked-scope-guard";
import {
  E_OUT_OF_SCOPE,
  CandidateScopeViolationError,
  describeCandidateViolations,
  enforceCandidateScope,
  type CandidateAuditPhase,
  type CandidateScopeReport,
} from "./candidate-scope-audit";
import {
  appendSilentContractRecord,
  intersectWithProtection,
  loadRoundState,
  protectionMode,
  requestApproval,
} from "../protection/protection-list";

/**
 * 服务端合同编排器（规范 §1 / §5.2 / §6）：
 * 审批 → PREPARING（真实 Worktree）→ EXECUTING → VERIFYING（真实命令）
 * → Evidence 生成 → AUDITED（可合并）或 PENDING_RESUME（熔断）。
 */
export interface OrchestratorOptions {
  repoRoot: string;
  /** 主工作区脏时是否已获用户确认 */
  acknowledgeDirty?: boolean;
  /** TASK-C.5：验证命令输出的逐行实时回放（内容已脱敏） */
  onTerminalLine?:
    | ((contractId: string, stream: "stdout" | "stderr", line: string) => void)
    | undefined;
  /** TASK-W.4：Gateway 运行时违规广播出口 */
  onGatewayViolation?: ((violation: GatewayViolation) => void) | undefined;
  /** TASK-L.11：可注入设计步骤生成器（测试桩 / 专用 Agent） */
  designNoteGenerator?: DesignNoteGenerator | undefined;
  /**
   * TASK-W.6：受控 Worker 适配器注册表。
   * 未注入时构造默认注册表（内置 Managed AI，GATEWAY_ENFORCED），
   * 保证既有派工路径不变；测试可注入含 Fake 适配器的自定义 registry。
   */
  registry?: AdapterRegistry | undefined;
  /**
   * TASK-W.5c-ii：容器宿主端口（`SANDBOX_ENFORCED` 派工与执行用）。
   * 未注入时 `SANDBOX_ENFORCED` 一律拒绝派工（不静默降级）；真实宿主绑定归
   * `W.5c-iii`，本卡以 mock / stub 注入即可验收。
   */
  containerHost?: ContainerHostPort | undefined;
  /**
   * P1.81: dedicated production verification image host. Presence is meaningful:
   * an explicit undefined means production is unconfigured and must BLOCK.
   */
  verificationContainerHost?: ContainerHostPort | undefined;
  /** Process-local dependency preparation seam for isolated-copy fixtures. */
  dependencyPreparation?: DependencyPreparationPort | undefined;
}

export interface ExecutionOutcome {
  contract: SoftwareContract;
  evidence: EvidenceBundle;
  worktree: WorktreeInfo;
  /** TASK-C.15b：本轮验证后的返工计数快照（若有） */
  rework?: ReworkCounterSnapshot;
  /** TASK-C.15b：投影交付态（REWORK_REQUIRED / ESCALATED_HUMAN …） */
  delivery_state?: DeliveryState;
}

/**
 * TASK-D.3 / D-4：重演时与最新基线冲突。
 *
 * 用独立错误类而不是裸 `Error`，是为了让 HTTP 层能透出机器可读的 `code`：
 * 前端据此仍可给用户"放弃候选成果"这条路，而不是只看到一段中文。
 */
export class ReplayConflictError extends Error {
  readonly code = "E_REPLAY_CONFLICT";
  constructor(detail: string) {
    super(
      `[E_REPLAY_CONFLICT] 目标分支与任务分支存在冲突，无法自动重演：${detail}。` +
        `请选择放弃候选成果，或人工解决冲突后重新验证`,
    );
    this.name = "ReplayConflictError";
  }
}

/** TASK-P1.57（B8）：零底线豁免的显式标注文案（豁免语义不变，只做标注）。 */
export const BASELINE_EXEMPTION_SUMMARY_NOTE =
  "本合同无底线命令、底线判定未执行";

/**
 * TASK-P1.57：在 verdict.summary 末尾追加底线相关标注——
 * B8 零底线豁免显式标注；F2 同名异形覆盖记录。不改 Evidence schema。
 */
export function appendBaselineSummaryNotes(
  summary: string,
  input: {
    baselineRequired: boolean;
    baselineShapeOverrides: readonly BaselineGateShapeOverride[];
    /** TASK-P1.58：登记项真实检查结论（仅底线合同提供；零底线合同不进入真实层）。 */
    baselineRealCheck?: BaselineRealCheckReport | undefined;
  },
): string {
  const notes: string[] = [];
  if (!input.baselineRequired) {
    notes.push(BASELINE_EXEMPTION_SUMMARY_NOTE);
  }
  if (input.baselineRequired && input.baselineRealCheck !== undefined) {
    notes.push(describeBaselineRealCheckSummary(input.baselineRealCheck));
  }
  if (input.baselineShapeOverrides.length > 0) {
    const aliases = [
      ...new Set(input.baselineShapeOverrides.map((o) => o.alias)),
    ];
    notes.push(`底线命令同名异形已覆盖为标准形状（${aliases.join(", ")}）`);
  }
  return notes.length === 0 ? summary : `${summary}；${notes.join("；")}`;
}

/** TASK-L.12 / TASK-P1.58：check-knowledge 命令识别（alias 或 `stagent check knowledge`）。 */
function isKnowledgeCheckCommand(command: {
  alias: string;
  executable: string;
  args: readonly string[];
}): boolean {
  return (
    command.alias === "check-knowledge" ||
    (command.executable === "stagent" &&
      command.args[0] === "check" &&
      command.args[1] === "knowledge")
  );
}

/**
 * TASK-P1.59（M-α）：base **或** candidate 提交内是否同时存在主线回归两标识文件。
 * 任一提交确认同时存在即 present（取 base 防合同删标识逃逸）；无 present 且任一提交读取失败
 * 即 unreadable（→ BLOCKED）；两提交均确认不同时存在才 absent。可凭 base / task SHA 重算。
 */
export function readMainlineMarkersFact(
  worktreePath: string,
  baseSha: string,
  candidateSha: string,
): "present" | "absent" | "unreadable" {
  let unreadable = false;
  for (const sha of [baseSha, candidateSha]) {
    if (!/^[0-9a-f]{7,64}$/i.test(sha)) {
      unreadable = true;
      continue;
    }
    try {
      const out = execFileSync(
        "git",
        [
          "ls-tree",
          "--name-only",
          sha,
          "--",
          ...BASELINE_MAINLINE_MARKER_PATHS,
        ],
        {
          cwd: worktreePath,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      const listed = new Set(
        out
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line !== ""),
      );
      if (BASELINE_MAINLINE_MARKER_PATHS.every((p) => listed.has(p))) {
        return "present";
      }
    } catch {
      unreadable = true;
    }
  }
  return unreadable ? "unreadable" : "absent";
}

/** TASK-P1.58：知识库「不适用」谓词所读的机器事实路径（与 scope-plan-builder 同一文件）。 */
export const BASELINE_KNOWLEDGE_MODULES_YAML_PATH = "docs/system/modules.yaml";

/**
 * TASK-P1.58：候选提交与 Worktree 内 `docs/system/modules.yaml` 存在性（只读机器事实）。
 * 任一来源显示存在即 present；无存在且任一来源读取失败即 unreadable（→ BLOCKED，P1.55 ⑤）；
 * 两来源均确认不存在才 absent。审计方可凭 git_info.task_commit_sha 重算（P1.55 ④）。
 */
export function readModulesYamlFact(
  worktreePath: string,
  candidateSha: string,
): "present" | "absent" | "unreadable" {
  let gitFact: "present" | "absent" | "unreadable";
  if (!/^[0-9a-f]{7,64}$/i.test(candidateSha)) {
    gitFact = "unreadable";
  } else {
    try {
      const out = execFileSync(
        "git",
        [
          "ls-tree",
          "--name-only",
          candidateSha,
          "--",
          BASELINE_KNOWLEDGE_MODULES_YAML_PATH,
        ],
        {
          cwd: worktreePath,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      ).trim();
      gitFact = out === "" ? "absent" : "present";
    } catch {
      gitFact = "unreadable";
    }
  }
  let fsFact: "present" | "absent" | "unreadable";
  try {
    fs.lstatSync(path.join(worktreePath, BASELINE_KNOWLEDGE_MODULES_YAML_PATH));
    fsFact = "present";
  } catch (err) {
    fsFact =
      (err as NodeJS.ErrnoException).code === "ENOENT"
        ? "absent"
        : "unreadable";
  }
  if (gitFact === "present" || fsFact === "present") return "present";
  if (gitFact === "unreadable" || fsFact === "unreadable") return "unreadable";
  return "absent";
}

/** 单条验证命令的执行事实（写入 Evidence 前的中间形态，TASK-W.2b 复用） */
interface VerificationResultInput {
  alias: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  passed: boolean;
  /**
   * TASK-P1.57（F1）/ TASK-P1.70（F5）：本条实际执行的命令形状（executable + 改写后 args）。
   * F1：底线聚合判定核对；F5：子进程条目可选写入 Evidence（合成条目不带此字段）。
   */
  executable?: string;
  args?: string[];
}

/** TASK-D.2：审批前的准入裁决（合同 Scope × 保护清单） */
export type AdmissionDecision =
  "AUTO_APPROVED" | "AUTO_APPROVAL_FAILED" | "NEEDS_APPROVAL" | "SKIPPED";

export interface AdmissionResult {
  decision: AdmissionDecision;
  contract: SoftwareContract;
  /** 白话原因：用于卡片提示与日志，不暴露错误码 */
  reason?: string | undefined;
  /** 命中的受保护条目（无交集时为空） */
  protectedFiles: string[];
  entryNames: string[];
  /** NEEDS_APPROVAL 时的待审批卡 id */
  cardId?: string | undefined;
}

export interface DesignRunInfo {
  status: "ok" | "suspended";
  reason?: DesignSuspensionReason;
  detail?: string;
  note?: DesignNote | null;
  escalation_missed?: DetectedEscalation[];
}

/** TASK-L.12：把 check-knowledge 占位 SHA / 合同号换成真实值，并挂上 design-note 路径。 */
function resolveKnowledgeCheckArgs(
  args: readonly string[],
  ctx: {
    baseSha: string;
    candidateSha: string;
    contractId: string;
    worktreePath: string;
    designNoteFile: string | null;
  },
): string[] {
  const next = [...args];
  const setFlag = (name: string, value: string): void => {
    const idx = next.indexOf(name);
    if (idx >= 0 && idx + 1 < next.length) {
      next[idx + 1] = value;
    } else {
      next.push(name, value);
    }
  };
  setFlag("--base", ctx.baseSha);
  setFlag("--candidate", ctx.candidateSha);
  setFlag("--contract-id", ctx.contractId);
  setFlag("--worktree", ctx.worktreePath);
  if (ctx.designNoteFile) {
    setFlag("--design-note", ctx.designNoteFile);
  }
  // 清掉未替换的占位符（防御）
  for (let i = 0; i < next.length; i += 1) {
    if (next[i] === "__STAGENT_BASE_SHA__") next[i] = ctx.baseSha;
    if (next[i] === "__STAGENT_CANDIDATE_SHA__") next[i] = ctx.candidateSha;
    if (next[i] === "__STAGENT_CONTRACT_ID__") next[i] = ctx.contractId;
  }
  return next;
}

class TPhaseManagedWriteError extends Error {
  readonly code = "T_PHASE_MANAGED_WRITE_FAILED";

  constructor(message: string) {
    super(message);
    this.name = "TPhaseManagedWriteError";
  }
}

/**
 * Apply a whole T-phase managed-write batch through the existing Scoped Gateway.
 * Validate every path before the first write so an out-of-obligation item cannot
 * cause a partially-applied batch.
 */
export async function applyTPhaseManagedChanges(
  gateway: ScopedWorktreeGateway,
  changes: readonly WorkerChange[],
  obligationPaths: readonly string[],
): Promise<void> {
  const allowedPaths = new Set(obligationPaths);
  const seenPaths = new Set<string>();

  let realWorktreeRoot: string;
  try {
    realWorktreeRoot = fs.realpathSync(gateway.getWorktreeRoot());
  } catch {
    throw new TPhaseManagedWriteError(
      "T-phase managed write batch rejected: Worktree root is unavailable",
    );
  }

  for (const change of changes) {
    if (
      change === null ||
      typeof change !== "object" ||
      typeof change.path !== "string" ||
      typeof change.content !== "string" ||
      change.path.includes("\\") ||
      path.isAbsolute(change.path) ||
      path.win32.isAbsolute(change.path) ||
      !allowedPaths.has(change.path) ||
      seenPaths.has(change.path)
    ) {
      throw new TPhaseManagedWriteError(
        "T-phase managed write batch rejected: every change must target " +
          "one unique relative obligation test path",
      );
    }

    const segments = change.path.split("/");
    if (
      segments.length === 0 ||
      segments.some(
        (segment) =>
          segment.length === 0 || segment === "." || segment === "..",
      )
    ) {
      throw new TPhaseManagedWriteError(
        "T-phase managed write batch rejected: non-canonical path",
      );
    }

    let cursor = realWorktreeRoot;
    for (const segment of segments) {
      cursor = path.join(cursor, segment);
      try {
        const stat = fs.lstatSync(cursor);
        if (stat.isSymbolicLink()) {
          throw new TPhaseManagedWriteError(
            "T-phase managed write batch rejected: symlink path component",
          );
        }
      } catch (error) {
        if (error instanceof TPhaseManagedWriteError) throw error;
        if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
        throw new TPhaseManagedWriteError(
          "T-phase managed write batch rejected: path component is unreadable",
        );
      }
    }

    seenPaths.add(change.path);
  }

  for (const change of changes) {
    try {
      const result = await gateway.callTool("stagent_write_file", {
        path: change.path,
        content: change.content,
      });
      if (result.isError === true) {
        throw new TPhaseManagedWriteError(
          "T-phase managed write rejected by ScopedWorktreeGateway for '" +
            change.path +
            "': " +
            JSON.stringify(result.content),
        );
      }
    } catch (error) {
      if (error instanceof TPhaseManagedWriteError) throw error;
      throw new TPhaseManagedWriteError(
        "T-phase managed write failed for '" +
          change.path +
          "': " +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }
}

export class ContractOrchestrator {
  private readonly repoRoot: string;
  private readonly store: ContractStore;
  private readonly acknowledgeDirty: boolean;
  private readonly onTerminalLine?:
    | ((contractId: string, stream: "stdout" | "stderr", line: string) => void)
    | undefined;
  private readonly onGatewayViolation?:
    ((violation: GatewayViolation) => void) | undefined;
  /** TASK-L.11 */
  private readonly designNoteGenerator: DesignNoteGenerator | undefined;
  /** 在途执行（execute/runWorker）的中止控制器：abort 端点凭此强杀子进程树 */
  private readonly abortControllers = new Map<string, AbortController>();
  /** 已请求中止但执行尚未开始的合同：注册控制器时立即进入已中止态 */
  private readonly abortRequested = new Set<string>();
  /**
   * TASK-D.3 / D-5：命令超时看门狗。
   * 由 Daemon 注入（单一租约/看门狗表），orchestrator 不自建第二套。
   */
  private deadlock: DeadlockResilience | null = null;
  /** TASK-C.12a：合同 → 当前有效 exec_token 明文（仅进程内；日志用指纹） */
  private readonly activeExecTokens = new Map<string, string>();
  private readonly execTokenStore: ExecTokenStore = getExecTokenStore();
  /** TASK-J.18d：合同 → 派工墓地上下文（resume / buildRuntime 复用） */
  private readonly graveyardGates = new Map<string, GraveyardGateContext>();
  /** TASK-W.6：受控适配器注册表（默认内置 Managed AI） */
  private readonly workerRegistry: AdapterRegistry;
  /** TASK-W.5c-ii：容器宿主端口（未注入 → SANDBOX_ENFORCED 拒绝派工） */
  private readonly containerHost: ContainerHostPort | undefined;
  /** Dedicated verification host; never implicitly aliases the production Worker host. */
  private readonly verificationContainerHost: ContainerHostPort | undefined;
  private readonly dependencyPreparation: DependencyPreparationPort;
  /**
   * TASK-W.5c-iii：合同 → 最近一次派工的沙箱执行见证。
   *
   * 为什么用实例态而不是返回值：派工（`runWorker`）与验证 / 证据（`execute`）是两个
   * 独立入口（server 侧分两次调用），见证必须跨调用留存才能进到证据面。
   * 每轮派工开始时**先清空**，避免上一轮见证给本轮「冒认」。
   * 条目按合同去重、每轮覆盖（单条仅 5 个字段），长驻不构成内存问题。
   */
  private readonly sandboxWitnesses = new Map<string, SandboxWitness>();
  /** TASK-P1.50：可选 MODEL_GATEWAY 见证快照（由宿主网关注入；无凭据）。 */
  private modelGatewayWitnessSnapshot: ModelGatewayWitnessSnapshot | undefined;
  /**
   * P1.81 obligations → Evidence: latest real T/I stage obligations returned by
   * runTwoPhaseConstruction for each contract (in-process, keyed by contractId).
   * Cleared at the start of every runWorker; consumed by execute() -> writeEvidence.
   */
  private readonly latestTwoPhaseObligations = new Map<
    string,
    TwoPhaseResult["obligations"]
  >();

  constructor(options: OrchestratorOptions) {
    this.repoRoot = path.resolve(options.repoRoot);
    this.store = new ContractStore(this.repoRoot);
    this.acknowledgeDirty = options.acknowledgeDirty ?? false;
    this.onTerminalLine = options.onTerminalLine;
    this.onGatewayViolation = options.onGatewayViolation;
    this.designNoteGenerator = options.designNoteGenerator;
    this.workerRegistry = options.registry ?? createDefaultWorkerRegistry();
    this.containerHost = options.containerHost;
    this.dependencyPreparation =
      options.dependencyPreparation ??
      createDefaultDependencyPreparationPort({
        repoRoot: this.repoRoot,
        runner: (command, args, cwd) =>
          new Promise((resolve) => {
            const child = spawn(command, args, {
              cwd,
              stdio: "ignore",
              env: { ...process.env, CI: "true" },
              detached: true,
            });
            const timer = setTimeout(() => {
              void killProcessTree(child.pid ?? 0, { graceMs: 1_000 }).finally(
                () => resolve({ code: 124 }),
              );
            }, 300_000);
            child.on("close", (code) => {
              clearTimeout(timer);
              resolve({ code: code ?? 1 });
            });
            child.on("error", () => {
              clearTimeout(timer);
              resolve({ code: 1 });
            });
          }),
      });
    // Production Daemon always passes verificationContainerHost explicitly,
    // including undefined when its digest-pinned image is unavailable. Direct
    // Orchestrator tests may inject containerHost, but that path is never used
    // by the production constructor.
    this.verificationContainerHost = Object.prototype.hasOwnProperty.call(
      options,
      "verificationContainerHost",
    )
      ? options.verificationContainerHost
      : Object.prototype.hasOwnProperty.call(options, "containerHost")
        ? options.containerHost
        : undefined;
  }

  /**
   * TASK-P0.3b-2: 验收执行挂载模式解析。
   * 验收阶段（T / verification）执行严格全量只读挂载 readonly_enforced，
   * 施工阶段（I / construction）执行授权路径 scoped 读写挂载。
   */
  resolveContainerMountMode(
    phase: "construction" | "acceptance" | "t" | "i",
  ): SandboxMountMode {
    if (phase === "acceptance" || phase === "t") {
      return "readonly_enforced";
    }
    return "scoped";
  }

  /** TASK-W.6：诊断 / 设置面可读取当前已注册适配器 id 列表 */
  listRegisteredAdapters(): ReturnType<AdapterRegistry["list"]> {
    return this.workerRegistry.list();
  }

  /** TASK-W.9b：判定适配器是否满足受控派工门禁（与 requireControlledDispatch 判定严格同源） */
  isAdapterDispatchable(
    adapterId: string,
    options?: { containerHost?: ContainerHostPort },
  ): boolean {
    const containerHost = options?.containerHost ?? this.containerHost;
    return isControlledDispatchable(this.workerRegistry, adapterId, {
      containerHost,
    });
  }

  /** 测试/诊断：当前合同是否持有有效 exec_token */
  hasActiveExecToken(contractId: string): boolean {
    const t = this.activeExecTokens.get(contractId);
    return Boolean(t && this.execTokenStore.hasActiveToken(t));
  }

  getActiveExecTokenFingerprint(contractId: string): string | null {
    const t = this.activeExecTokens.get(contractId);
    return t ? tokenFingerprint(t) : null;
  }

  /** PAUSED / 越界：吊销施工写权 */
  revokeExecTokenFor(contractId: string): boolean {
    this.activeExecTokens.delete(contractId);
    return this.execTokenStore.revokeExecToken(contractId);
  }

  private issueExecForContract(
    contract: SoftwareContract,
    worktreePath: string,
  ): string {
    const writable =
      contract.authorization.file_system_scope.writable_paths ?? [];
    const issued = this.execTokenStore.issueExecToken({
      contract_id: contract.contract_id,
      worktree: path.resolve(worktreePath),
      writable_paths: writable,
    });
    this.activeExecTokens.set(contract.contract_id, issued.token);
    return issued.token;
  }

  /** TASK-W.8：活动 Gateway 实例（供 Daemon MCP HTTP 端点动态调用与审计） */
  private activeGateway: ScopedWorktreeGateway | null = null;
  private readonly activeGateways = new Map<string, ScopedWorktreeGateway>();

  public getActiveGateway(contractId?: string): ScopedWorktreeGateway | null {
    if (contractId) {
      return this.activeGateways.get(contractId) ?? null;
    }
    return this.activeGateway;
  }

  public setActiveGateway(
    contractId: string,
    gateway: ScopedWorktreeGateway | null,
  ): void {
    if (gateway) {
      this.activeGateway = gateway;
      this.activeGateways.set(contractId, gateway);
    } else {
      this.activeGateways.delete(contractId);
      if (this.activeGateway === gateway || this.activeGateways.size === 0) {
        this.activeGateway = null;
      }
    }
  }

  /** TASK-D.3：由 Daemon 注入看门狗实例（同一张表，避免各层各自判死） */
  setDeadlock(resilience: DeadlockResilience | null): void {
    this.deadlock = resilience;
  }

  getStore(): ContractStore {
    return this.store;
  }

  /** TASK-C.15b：只读返工快照（Worker/LLM 只读） */
  getReworkSnapshot(contractId: string): ReworkCounterSnapshot | null {
    const c = loadReworkCounter(this.repoRoot, contractId);
    return c ? c.snapshot() : null;
  }

  /**
   * TASK-C.15b：Daemon 权威记一次断言失败。
   * 超限 → phase escalated；调用方应吊销 token / 暂停。
   */
  recordAssertionFailure(
    contractId: string,
    assertionId: string,
  ): ReworkCounterSnapshot {
    let counter = loadReworkCounter(this.repoRoot, contractId);
    if (!counter) {
      const contract = this.store.get(contractId);
      if (!contract) throw new Error(`Contract not found: ${contractId}`);
      counter = new ReworkCounter(contractId);
      if (counter.currentPhase === "normal") {
        counter.registerAssertions(contract.intent.acceptance_criteria);
      }
    }
    const snap = counter.recordFailure(assertionId);
    saveReworkCounter(this.repoRoot, counter);
    if (counter.isEscalated) {
      this.revokeExecTokenFor(contractId);
      const cur = this.store.get(contractId);
      if (
        cur &&
        (cur.lifecycle_state === "EXECUTING" ||
          cur.lifecycle_state === "VERIFYING")
      ) {
        this.store.transition({
          contractId,
          lifecycleState: "PENDING_RESUME",
        });
      }
    }
    return snap;
  }

  /** TASK-C.15b：尝试追加断言；返工期必拒 */
  tryAddAssertion(contractId: string, text: string): string {
    let counter = loadReworkCounter(this.repoRoot, contractId);
    if (!counter) {
      counter = new ReworkCounter(contractId);
    }
    const id = counter.tryAddAssertion(text);
    saveReworkCounter(this.repoRoot, counter);
    return id;
  }

  /** TASK-C.15b：拆流钩子（老断言返工 vs 新需求 Out-of-Scope） */
  splitAssertion(contractId: string, assertionText: string): SplitFlowResult {
    const result = splitAssertionRequest(
      this.repoRoot,
      contractId,
      assertionText,
    );
    if (
      result.kind === "rework_existing" &&
      result.snapshot.phase === "escalated"
    ) {
      this.revokeExecTokenFor(contractId);
      const cur = this.store.get(contractId);
      if (
        cur &&
        (cur.lifecycle_state === "EXECUTING" ||
          cur.lifecycle_state === "VERIFYING")
      ) {
        this.store.transition({
          contractId,
          lifecycleState: "PENDING_RESUME",
        });
      }
    }
    return result;
  }

  /** 签署后冻结验收断言 */
  private seedReworkOnApprove(
    contract: SoftwareContract,
  ): ReworkCounterSnapshot {
    return seedReworkCounterFromAcceptance(
      this.repoRoot,
      contract.contract_id,
      contract.intent.acceptance_criteria,
    );
  }

  /**
   * 用户审批：PENDING_APPROVAL/PENDING_REVIEW → APPROVED → PREPARING → EXECUTING。
   * 全程持有合同排他锁：并发的第二次审批会在锁内读到已推进的状态，
   * 抛 E_INVALID_STATE_TRANSITION，杜绝重复建 Worktree / 重复分支。
   */
  async approve(
    contractId: string,
    reviewer: string,
    options?: {
      acknowledgeDirty?: boolean;
      /** 新主路径由 Daemon HTTP 层按冻结快照求值后传入；旧路径回退最新记录。 */
      demoGate?: DemoSignGateDecision;
    },
  ): Promise<SoftwareContract> {
    return withContractLock(
      contractLockPath(this.repoRoot, contractId),
      async () => {
        const current = this.store.get(contractId);
        if (!current) throw new Error(`Contract not found: ${contractId}`);
        if (current.lifecycle_state !== "PENDING_APPROVAL") {
          throw new InvalidStateTransitionError(
            current.lifecycle_state,
            ["PENDING_APPROVAL"],
            "approve",
          );
        }

        // A2: 待审批合同若 control_mode 非 SANDBOX_ENFORCED，直接拒绝且不修改合同/审批。
        assertContractControlModeEnforced(current, `approve:${contractId}`);

        // TASK-C.22 / SSOT v2.0.2：Demo 门禁对“已生成未确认”也必须拒绝。
        // 新主路径传入快照求值结果；旧路径回退最新 Demo 记录。
        {
          const demoGate =
            options?.demoGate ?? evaluateLatestDemoGate(this.repoRoot);
          if (!demoGate.ok) {
            const err = new Error(
              `[${demoGate.code}] ${demoGate.message}`,
            ) as Error & { code?: string };
            err.code = demoGate.code;
            throw err;
          }
        }

        const approvedAt = new Date().toISOString();
        // 先落审批事实，再进入准备阶段（§9.1.1：避免只更新其中一个字段）
        // approved_revision 绑定被批准的合同版本：任何后续 Scope/预算变更都会
        // 递增 contract_revision，从而让本次审批失效（防 TOCTOU，§9.1）
        this.store.transition({
          contractId,
          lifecycleState: "PREPARING",
          approvalStatus: "APPROVED",
          approvedBy: reviewer,
          approvedAt,
          approvedRevision: current.contract_revision,
        });

        const acknowledgeDirty =
          options?.acknowledgeDirty === true || this.acknowledgeDirty;

        try {
          await createTaskWorktree({
            repoRoot: this.repoRoot,
            contractId,
            baseBranch: current.authorization.git.base_branch,
            acknowledgeDirty,
          });
          // 依赖复用/隔离决策（ADR-002）
          await this.prepareDependencies(contractId);
          const executing = this.store.transition({
            contractId,
            lifecycleState: "EXECUTING",
          });
          // TASK-J.18d：派工前绑定校验 + gate pack；失败不签发
          const wt = getWorktreePath(this.repoRoot, contractId);
          const gatePrep = await prepareDispatchGate(this.repoRoot, executing);
          if (!gatePrep.ok) {
            await this.writeEvidence(executing, {
              status: "BLOCKED",
              reasonCode: "PREPARATION_INTERRUPTED",
              summary: `[${gatePrep.code}] ${gatePrep.message}`,
              verificationResults: [],
              scopePassed: false,
              forbiddenViolations: [],
              modifiedFiles: [],
            });
            // 回退待批：快照对不上需重新确认
            return this.store.transition({
              contractId,
              lifecycleState: "PENDING_APPROVAL",
              approvalStatus: "PENDING_REVIEW",
            });
          }
          this.graveyardGates.set(contractId, gatePrep.context);
          // TASK-C.12a：签署开工后签发 exec_token
          this.issueExecForContract(executing, wt);
          // TASK-C.15b：签署开工时冻结 assertion_id 集合
          this.seedReworkOnApprove(executing);
          return executing;
        } catch (err) {
          // 脏主仓未确认：回退待批并抛给 API，由前端带 acknowledge_dirty 重试
          if (err instanceof DirtyWorktreeConfirmationRequiredError) {
            this.store.transition({
              contractId,
              lifecycleState: "PENDING_APPROVAL",
              approvalStatus: "PENDING_REVIEW",
            });
            throw err;
          }
          // 准备中断：回退等待重新审批，并留存原因
          await this.writeEvidence(current, {
            status: "BLOCKED",
            reasonCode: "PREPARATION_INTERRUPTED",
            summary: `Preparation failed: ${(err as Error).message}`,
            verificationResults: [],
            scopePassed: false,
            forbiddenViolations: [],
            modifiedFiles: [],
          });
          return this.store.transition({
            contractId,
            lifecycleState: "PENDING_APPROVAL",
            approvalStatus: "PENDING_REVIEW",
          });
        }
      },
    );
  }

  /**
   * TASK-AUDITED.2：用户显式「退回待批」。
   * AUDITED + APPROVED → PENDING_APPROVAL + PENDING_REVIEW（reason=USER_RETURN_TO_PENDING）。
   * 与 approve 同合同排他锁纪律；经 store.transition / validateTransition，禁止旁路。
   */
  async returnToPending(
    contractId: string,
    _reviewer?: string,
  ): Promise<SoftwareContract> {
    return withContractLock(
      contractLockPath(this.repoRoot, contractId),
      async () => {
        const current = this.store.get(contractId);
        if (!current) throw new Error(`Contract not found: ${contractId}`);
        if (
          current.lifecycle_state !== "AUDITED" ||
          current.approval.status !== "APPROVED"
        ) {
          throw new InvalidStateTransitionError(
            `${current.lifecycle_state}/${current.approval.status}`,
            ["AUDITED/APPROVED"],
            "returnToPending",
          );
        }
        return this.store.transition({
          contractId,
          lifecycleState: "PENDING_APPROVAL",
          approvalStatus: "PENDING_REVIEW",
          transitionContext: { reason: "USER_RETURN_TO_PENDING" },
        });
      },
    );
  }

  /**
   * TASK-D.2 核心目标 1：审批准入裁决（合同 Scope × 全局保护清单）。
   *
   * - **无交集**：写 `.stagent/silent-contracts.jsonl` 备案后直接自动批准并推进到
   *   `PREPARING → EXECUTING`，前端零弹窗、用户零点击；
   * - **有交集**：停在 `PENDING_APPROVAL`，登记一张白话待审批卡，等待用户显式决策；
   * - **失败关闭**：清单读取/规则比对异常一律按「有冲突」阻断，绝不静默放行；
   * - **幂等**：合同不处于待审批态时返回 `SKIPPED`，重复调用不会重建 Worktree。
   */
  async admit(
    contractId: string,
    options?: { demoGate?: DemoSignGateDecision },
  ): Promise<AdmissionResult> {
    const current = this.store.get(contractId);
    if (!current) throw new Error(`Contract not found: ${contractId}`);

    if (
      current.lifecycle_state !== "PENDING_APPROVAL" ||
      current.approval.status !== "PENDING_REVIEW"
    ) {
      return {
        decision: "SKIPPED",
        contract: current,
        reason: `合同不处于待审批态（${current.lifecycle_state} / ${current.approval.status}）`,
        protectedFiles: [],
        entryNames: [],
      };
    }

    const scope = current.authorization.file_system_scope.writable_paths;
    const verdict = intersectWithProtection(this.repoRoot, scope);
    // TASK-P1.31（P131-P2）：准入按合同来源分级；缺字段存量合同按 LEGACY_DIRECT 语义
    const creationMode = effectiveCreationMode(current);

    // 失败关闭：判定过程出错 → 一律视为有冲突，直接阻断（不自动批准、不建 Worktree）
    if (verdict.error) {
      appendSilentContractRecord(this.repoRoot, {
        kind: "contract_admission_fail_closed",
        contract_id: contractId,
        creation_mode: creationMode,
        error: verdict.error,
        scope,
      });
      return {
        decision: "NEEDS_APPROVAL",
        contract: current,
        reason: `保护清单判定失败，已按「有冲突」阻断：${verdict.error}`,
        protectedFiles: verdict.files.length > 0 ? verdict.files : scope,
        entryNames: verdict.entryNames,
      };
    }

    const state = loadRoundState(this.repoRoot);
    const approvedThisRound = verdict.files.filter((f) =>
      state.approvedFiles.includes(f),
    );
    const deniedThisRound = verdict.files.filter((f) =>
      state.deniedFiles.includes(f),
    );
    const outstanding = verdict.files.filter(
      (f) => !state.approvedFiles.includes(f) && !state.deniedFiles.includes(f),
    );
    // 只有「每一个交集文件都已在本轮被同意」才允许自动批准；
    // 任一被拒绝即阻断（拒绝优先于同意，绝不被 approvedFiles 掩盖）。
    const allApproved =
      verdict.files.length > 0 &&
      approvedThisRound.length === verdict.files.length;

    const wouldAutoApprove =
      verdict.files.length === 0 ||
      (allApproved && deniedThisRound.length === 0);

    // TASK-P1.31 Q1（Tina 拍板）：LEGACY_DIRECT 直签取消「无交集自动批准」，一律降为人工批准并留痕
    if (wouldAutoApprove && creationMode === "LEGACY_DIRECT") {
      appendSilentContractRecord(this.repoRoot, {
        kind: "contract_pending_manual_legacy_direct",
        contract_id: contractId,
        creation_mode: creationMode,
        scope,
        protected_files: verdict.files,
      });
      return {
        decision: "NEEDS_APPROVAL",
        contract: current,
        reason: "这份合同不是经确认方案签署的，需要你人工批准后才会开工",
        protectedFiles: verdict.files,
        entryNames: verdict.entryNames,
      };
    }

    // 无交集，或交集文件已全部在本轮被用户明确同意 → 自动批准
    if (wouldAutoApprove) {
      appendSilentContractRecord(this.repoRoot, {
        kind: "contract_auto_approved",
        contract_id: contractId,
        creation_mode: creationMode,
        mode: verdict.hit
          ? "PROTECTED_AUTHORIZED"
          : protectionMode(this.repoRoot),
        scope,
        protected_files: verdict.files,
        approved_this_round: approvedThisRound,
      });
      try {
        const approved = await this.approve(contractId, "stagent-auto", {
          ...(options?.demoGate ? { demoGate: options.demoGate } : {}),
        });
        return {
          decision: "AUTO_APPROVED",
          contract: approved,
          reason: verdict.hit
            ? "合同范围已在本轮获得授权，自动批准"
            : "合同范围未触碰保护清单，自动批准",
          protectedFiles: verdict.files,
          entryNames: verdict.entryNames,
        };
      } catch (err) {
        // 并发下第二次调用会撞上状态机（已推进到 PREPARING/EXECUTING）：
        // 这不是失败，按 SKIPPED 处理，避免把正常并发报成错误。
        if (err instanceof InvalidStateTransitionError) {
          return {
            decision: "SKIPPED",
            contract: this.store.get(contractId) ?? current,
            reason: "合同已被另一次准入推进，跳过重复批准",
            protectedFiles: verdict.files,
            entryNames: verdict.entryNames,
          };
        }
        return {
          decision: "AUTO_APPROVAL_FAILED",
          contract: this.store.get(contractId) ?? current,
          reason: `自动批准未完成：${(err as Error).message}`,
          protectedFiles: verdict.files,
          entryNames: verdict.entryNames,
        };
      }
    }

    // 本轮已拒绝过同一受保护文件：直接阻断，不重复弹卡
    if (deniedThisRound.length > 0) {
      return {
        decision: "NEEDS_APPROVAL",
        contract: current,
        reason: `你本轮已拒绝修改受保护文件：${deniedThisRound.join("、")}`,
        protectedFiles: verdict.files,
        entryNames: verdict.entryNames,
      };
    }

    // 有交集且未授权：登记一张白话卡片（列出本轮全部受保护文件），等待用户显式决策
    const { card } = requestApproval(
      this.repoRoot,
      outstanding,
      verdict.entryNames,
    );
    appendSilentContractRecord(this.repoRoot, {
      kind: "contract_pending_user",
      contract_id: contractId,
      creation_mode: creationMode,
      card_id: card.id,
      protected_files: outstanding,
      entry_names: verdict.entryNames,
    });
    return {
      decision: "NEEDS_APPROVAL",
      contract: current,
      reason: "合同范围触碰保护清单，需要你确认后才会开工",
      protectedFiles: outstanding,
      entryNames: verdict.entryNames,
      cardId: card.id,
    };
  }

  /**
   * 断点续跑（Chaos 场景 1）：崩溃恢复把 EXECUTING/VERIFYING 挂起到 PENDING_RESUME 后，
   * 必须由用户显式确认才能回到 EXECUTING；Worktree 已丢失则拒绝续跑。
   * 没有这个出口，PENDING_RESUME 就是事实上的永久卡死态。
   */
  async resume(contractId: string): Promise<SoftwareContract> {
    return withContractLock(
      contractLockPath(this.repoRoot, contractId),
      async () => {
        const current = this.store.get(contractId);
        if (!current) throw new Error(`Contract not found: ${contractId}`);
        if (current.lifecycle_state !== "PENDING_RESUME") {
          throw new InvalidStateTransitionError(
            current.lifecycle_state,
            ["PENDING_RESUME"],
            "resume",
          );
        }

        const worktreePath = getWorktreePath(this.repoRoot, contractId);
        if (!fs.existsSync(worktreePath)) {
          throw new Error(
            `Cannot resume ${contractId}: worktree lost at ${worktreePath}`,
          );
        }
        // Worktree 必须仍然是健康的 Git 工作区（崩溃可能留下 index.lock / 断头）
        const head = await execGit(["rev-parse", "HEAD"], worktreePath);
        if (head.exitCode !== 0) {
          throw new Error(
            `Cannot resume ${contractId}: worktree is not a healthy git workspace (${head.stderr || head.stdout})`,
          );
        }

        // TASK-C.12a：一次性 resume_token(jti) → 新 exec_token
        this.revokeExecTokenFor(contractId);
        const worktreeResolved = path.resolve(worktreePath);
        const resume = this.execTokenStore.issueResumeToken({
          contract_id: contractId,
        });
        const writable =
          current.authorization.file_system_scope.writable_paths ?? [];
        const issued = this.execTokenStore.consumeResumeToken(resume.token, {
          worktree: worktreeResolved,
          writable_paths: writable,
        });
        this.activeExecTokens.set(contractId, issued.token);

        return this.store.transition({
          contractId,
          lifecycleState: "EXECUTING",
        });
      },
    );
  }

  /**
   * 用户主动中止/驳回（终态 ABORTED）：
   * 1. 不持锁先触发 AbortSignal —— 在途验证命令整树 SIGTERM→3s→SIGKILL 强杀，
   *    后续命令被网关 E_TASK_ABORTED 拒绝，execute 循环立即收尾并释放合同锁；
   * 2. 持锁后合规流转：待审批态走驳回语义（REJECTED），已批准任务保留 APPROVED
   *    （§9.1.1 允许 ABORTED × REJECTED/APPROVED 两种组合）；
   * 3. 清理 Worktree 与任务分支，终态不留现场。
   */
  async abort(
    contractId: string,
    options: { reviewer?: string; reason?: string } = {},
  ): Promise<SoftwareContract> {
    const reviewer = options.reviewer ?? "local-user";
    this.abortRequested.add(contractId);
    this.abortControllers.get(contractId)?.abort();
    try {
      return await withContractLock(
        contractLockPath(this.repoRoot, contractId),
        async () => {
          const current = this.store.get(contractId);
          if (!current) throw new Error(`Contract not found: ${contractId}`);
          const abortable: LifecycleState[] = [
            "DRAFT",
            "PENDING_APPROVAL",
            "PREPARING",
            "EXECUTING",
            "VERIFYING",
            "PENDING_RESUME",
            "AUDITED",
          ];
          if (!abortable.includes(current.lifecycle_state)) {
            throw new InvalidStateTransitionError(
              current.lifecycle_state,
              abortable,
              "abort",
            );
          }

          const worktreePath = getWorktreePath(this.repoRoot, contractId);
          if (fs.existsSync(worktreePath)) {
            await removeTaskWorktree({
              repoRoot: this.repoRoot,
              contractId,
              force: true,
              deleteBranch: true,
            });
          }

          const rejected = current.approval.status !== "APPROVED";
          return this.store.transition({
            contractId,
            lifecycleState: "ABORTED",
            ...(rejected ? { approvalStatus: "REJECTED" as const } : {}),
            rejectionReason: options.reason ?? `Aborted by ${reviewer}`,
          });
        },
      );
    } finally {
      this.abortRequested.delete(contractId);
    }
  }

  /**
   * TASK-L.11 DN-2：用户在意外卡选「可以」装新库。
   * 快照合同文件字节 → 仅写计划插入 dependency 桩 → 再 abort。
   * 不改已签合同的授权字段（dependency_changes_allowed 等）。
   */
  async resolveDesignDependencyAllow(
    contractId: string,
    input: {
      plan: ProjectPlan;
      scheme: ProjectPlanScheme;
      repoFacts: RepoFacts;
      originalStubId: string;
      dependencies: Array<{ name: string; version: string; why: string }>;
      reason?: string;
    },
  ): Promise<{
    aborted: SoftwareContract;
    plan: ProjectPlan;
    dependencyStubId: string;
    contractBytesBeforeAllow: string;
    contractBytesAfterAllow: string;
  }> {
    const contractPath = this.store.filePath(contractId);
    const contractBytesBeforeAllow = fs.readFileSync(contractPath, "utf8");
    const applied = applyDesignDependencyAllow({
      repoRoot: this.repoRoot,
      contractFileBytes: contractBytesBeforeAllow,
      plan: input.plan,
      scheme: input.scheme,
      repoFacts: input.repoFacts,
      originalStubId: input.originalStubId,
      dependencies: input.dependencies,
    });
    if (!applied.ok) {
      throw new Error(`[${applied.code}] ${applied.message}`);
    }
    const contractBytesAfterAllow = fs.readFileSync(contractPath, "utf8");
    const aborted = await this.abort(contractId, {
      reviewer: "local-user",
      reason:
        input.reason ??
        "DN-2: user allowed new dependency; aborting for re-sign after dependency stub",
    });
    return {
      aborted,
      plan: applied.plan,
      dependencyStubId: applied.dependencyStubId,
      contractBytesBeforeAllow,
      contractBytesAfterAllow,
    };
  }

  /** 注册本次执行的中止控制器；若 abort 已先行到达则直接以中止态注册 */
  private beginAbortable(contractId: string): AbortSignal {
    const controller = new AbortController();
    if (this.abortRequested.has(contractId)) controller.abort();
    this.abortControllers.set(contractId, controller);
    return controller.signal;
  }

  private endAbortable(contractId: string): void {
    this.abortControllers.delete(contractId);
  }

  /**
   * 记录本轮派工的沙箱执行见证（TASK-W.5c-iii）。
   * `undefined` 表示本轮**没有**入箱证据 → 清掉旧值，不留可冒认的残留。
   */
  private recordSandboxWitness(
    contractId: string,
    witness: SandboxWitness | undefined,
  ): void {
    if (witness === undefined) this.sandboxWitnesses.delete(contractId);
    else this.sandboxWitnesses.set(contractId, witness);
  }

  /**
   * TASK-P1.50：注入/清除 MODEL_GATEWAY 见证快照（测试与 Daemon 装配用）。
   * 快照不得含凭据或请求/响应体。
   */
  setModelGatewayWitnessSnapshot(
    snapshot: ModelGatewayWitnessSnapshot | undefined,
  ): void {
    this.modelGatewayWitnessSnapshot = snapshot;
  }

  /**
   * 执行合同验证命令并生成 Evidence。
   * 合同排他锁 + 锁内重读状态：并发的第二次 execute 会看到 VERIFYING/AUDITED，
   * 抛 E_INVALID_STATE_TRANSITION，不会产生两份 Evidence 或重复提交。
   */
  async execute(contractId: string): Promise<ExecutionOutcome> {
    return withContractLock(contractLockPath(this.repoRoot, contractId), () =>
      this.executeInternal(contractId),
    );
  }

  private async executeInternal(contractId: string): Promise<ExecutionOutcome> {
    const signal = this.beginAbortable(contractId);
    try {
      return await this.executeWithSignal(contractId, signal);
    } finally {
      this.endAbortable(contractId);
    }
  }

  private async executeWithSignal(
    contractId: string,
    signal: AbortSignal,
  ): Promise<ExecutionOutcome> {
    const current = this.store.get(contractId);
    if (!current) throw new Error(`Contract not found: ${contractId}`);
    if (current.lifecycle_state !== "EXECUTING") {
      throw new InvalidStateTransitionError(
        current.lifecycle_state,
        ["EXECUTING"],
        "execute",
      );
    }

    // A2: 进行中合同到达执行检查点时同样强制门禁，fail-closed 且不修改状态。
    assertContractControlModeEnforced(current, `execute:${contractId}`);

    // TASK-J.28：合同已登记任一条底线命令时，在构建网关前补齐缺项，
    // 使白名单与执行清单一致。空命令合同保持零命令兜底语义（G1 / N-⑩）。
    // TASK-P1.57（F2）：同名同形幂等跳过（SEALED_SPEC 正常路径不回归）；
    // 同名异形显式覆盖为标准形状，并记入 verdict.summary。
    // TASK-P1.69（D-A）：LEGACY_DIRECT（含缺 creation_mode）且命令非空时，
    // 即使零条底线 alias 也注入九条底线命令，随后走聚合 fail-closed 与真实层；
    // SEALED_SPEC / FAST_PATH 不在此分支；零命令仍不注入。
    const baselineShapeOverrides: BaselineGateShapeOverride[] = [];
    if (
      current.verification_spec.commands.some((command) =>
        isBaselineGateAlias(command.alias),
      ) ||
      (effectiveCreationMode(current) === "LEGACY_DIRECT" &&
        current.verification_spec.commands.length > 0)
    ) {
      current.verification_spec = {
        ...current.verification_spec,
        commands: injectBaselineGateCommands(
          current.verification_spec.commands,
          {
            onShapeOverride: (override) =>
              baselineShapeOverrides.push(override),
          },
        ),
      };
    }

    const { gateway, costMonitor, loopGuard, worktreePath, interceptor } =
      this.buildRuntime(current, signal);

    this.store.transition({ contractId, lifecycleState: "VERIFYING" });

    // 测试完整性留痕：提交前捕获 Worktree 改动（覆盖外部编辑器等旁路写入）
    // -uall：未跟踪目录不折叠，否则 tests/ 会被折叠成 "tests" 而识别不出测试文件
    const preCommitStatus = await execGit(
      ["status", "--porcelain", "-uall"],
      worktreePath,
    );

    // TASK-W.2b / TASK-P0.2：执行前全量候选变更守卫。
    // 必须早于 commitWorktree——`git add -A` 一旦把越界文件做进提交，
    // 它们就变成已跟踪文件，`git diff --name-only` 再也区分不出来。
    // TASK-P1.58：保留 PRE 结果供写范围真实检查消费（越界在此已抛错）。
    const preExecutionScope = await this.assertCandidateScope({
      contract: current,
      worktreePath,
      phase: "PRE_EXECUTION",
      costMonitor,
    });

    // 规范 §5.2：Evidence 必须对应真实任务提交；合并前将 Worktree 改动固化到任务分支
    await this.commitWorktree(worktreePath, contractId);
    // Green-stage commit SHA: the task branch commit containing T tests + I implementation.
    const greenCommitSha = this.syncGit(worktreePath, ["rev-parse", "HEAD"]);

    const verificationResults: VerificationResultInput[] = [];
    const portConflictAliases: string[] = [];
    const threatBlockedAliases: string[] = [];
    // W.4 / TASK-P1.31：执行前信任校验锚定主仓库根；.git 存在不再等同信任，只有显式信任记录才放行
    const repoTrusted = isRepoTrusted(this.repoRoot);

    for (const command of current.verification_spec.commands) {
      // W.4：运行时复检降级后，内部验证调用不再豁免，直接跳过且不产生子进程
      if (interceptor.isStopped() || !interceptor.canProduceEvidence()) {
        threatBlockedAliases.push(command.alias);
        verificationResults.push({
          alias: command.alias,
          exitCode: 1,
          stdout: "",
          stderr: "运行时复检已降级为 UNCONTROLLED_EXTERNAL，受控执行停止",
          durationMs: 0,
          passed: false,
          executable: command.executable,
          args: [...command.args],
        });
        continue;
      }

      // TASK-L.12：check-knowledge 占位符 → 真实 base/candidate/合同号
      let commandArgs = [...command.args];
      if (isKnowledgeCheckCommand(command)) {
        const candidateSha =
          this.syncGit(worktreePath, ["rev-parse", "HEAD"]) ?? "HEAD";
        const baseSha =
          this.syncGit(this.repoRoot, [
            "rev-parse",
            current.authorization.git.base_branch,
          ]) ?? candidateSha;
        const dnFile = designNotePath(this.repoRoot, current.contract_id);
        commandArgs = resolveKnowledgeCheckArgs(commandArgs, {
          baseSha,
          candidateSha,
          contractId: current.contract_id,
          worktreePath,
          designNoteFile: fs.existsSync(dnFile) ? dnFile : null,
        });
      }

      // TASK-L.17f：playtest 位置参数 → CLI 旗标 + --repo（对称 check-knowledge）
      // C.23 装配 args=["check","playtest",<id>]；CLI 要 --contract-id / --repo。
      // 威胁守卫拒 Worktree 外绝对路径，故先在 worktree 挂 .stagent 视图，
      // --repo 钉 worktreePath（边界内）；视图链到仓根 contracts/evidence/releases。
      if (isPlaytestCheckCommand(command)) {
        ensurePlaytestStagentView(worktreePath, this.repoRoot);
        commandArgs = resolvePlaytestCheckArgs(commandArgs, {
          contractId: current.contract_id,
          repoRoot: worktreePath,
        });
        // 网关白名单精确匹配：就地改写本轮 playtest args（gateway 持同一合同引用）
        command.args = commandArgs;
      }

      // W.4：威胁守卫必须在创建子进程之前；拒绝即跳过 gateway，不产生任何进程
      const threat = assessCommandThreat({
        executable: command.executable,
        args: commandArgs,
        worktreeRoot: worktreePath,
        repoTrusted,
      });
      if (!threat.allowed) {
        threatBlockedAliases.push(command.alias);
        verificationResults.push({
          alias: command.alias,
          exitCode: 1,
          stdout: "",
          stderr: threat.reason,
          durationMs: 0,
          passed: false,
          executable: command.executable,
          args: [...commandArgs],
        });
        continue;
      }

      const invokeVerificationCommand = () =>
        gateway.callTool(
          "stagent_exec_command",
          {
            command_alias: command.alias,
            executable: command.executable,
            args: commandArgs,
          },
          { internal: true },
        );
      const res =
        current.worker_spec.control_mode === "SANDBOX_ENFORCED"
          ? await gateway.withCommandExecutor(
              createVerificationContainerCommandRunner({
                host: this.verificationContainerHost,
                worktreeRoot: worktreePath,
                writablePaths:
                  current.authorization.file_system_scope.writable_paths,
                mountMode: "readonly_enforced",
              }),
              invokeVerificationCommand,
              { containerExecution: true },
            )
          : await invokeVerificationCommand();
      if (res.error?.code === "E_SANDBOX_CONTAINER_BLOCKED") {
        threatBlockedAliases.push(command.alias);
        verificationResults.push({
          alias: command.alias,
          exitCode: 1,
          stdout: "",
          stderr:
            res.error.message ?? "verification container unavailable; BLOCKED",
          durationMs: 0,
          passed: false,
          executable: command.executable,
          args: [...commandArgs],
        });
        continue;
      }
      const data = (res.data ?? {}) as {
        exitCode?: number;
        stdout?: string;
        stderr?: string;
        durationMs?: number;
      };
      if (res.error?.code === "E_PORT_CONFLICT") {
        portConflictAliases.push(command.alias);
      }
      verificationResults.push({
        alias: command.alias,
        exitCode: data.exitCode ?? 1,
        stdout: data.stdout ?? "",
        stderr: data.stderr ?? (res.error?.message || ""),
        durationMs: data.durationMs ?? 0,
        passed: !res.isError,
        executable: command.executable,
        args: [...commandArgs],
      });
    }

    // 验证命令也可能在 Worktree 内写文件（commit 之后），再次捕获并取并集
    const postVerifyStatus = await execGit(
      ["status", "--porcelain", "-uall"],
      worktreePath,
    );

    // TASK-W.2b / TASK-P0.2：验收前全量候选变更守卫。
    // 验证命令（测试脚本、构建脚本）会绕过网关直接落盘，这是网关拦不到的
    // 第二条通道；命中越界同样阻断，绝不产出 PASSED 证据。
    const postVerifyScope = await this.assertCandidateScope({
      contract: current,
      worktreePath,
      phase: "POST_VERIFICATION",
      costMonitor,
      verificationResults,
    });

    // TASK-J.18d：POST_VERIFICATION 墓地全量扫描
    await this.assertGraveyardScan({
      contract: current,
      worktreePath,
      phase: "POST_VERIFICATION",
      costMonitor,
      verificationResults,
    });

    const worktreeChanged = [
      ...parsePorcelainPaths(preCommitStatus.stdout),
      ...parsePorcelainPaths(postVerifyStatus.stdout),
    ];

    const modifiedFiles = [...gateway.getModifiedFiles()];
    const testsModified =
      gateway.wasTestsModified() || worktreeChanged.some(isTestPath);

    // TASK-P0.4: 测试分类与基线隔离重跑
    const baseRef = current.authorization.git.base_branch || "main";
    const gitRunner = async (args: string[], cwd: string) => {
      return await execGit(args, cwd);
    };

    const testClassification = await classifyTouchedTestPaths({
      worktreePath,
      baseRef,
      candidatePaths: [...worktreeChanged, ...modifiedFiles],
      gitRunner,
    });

    const allowTestMutation =
      current.authorization.execution_permissions
        ?.allow_baseline_test_mutation === true;
    const allowTestConfigMutation =
      current.authorization.execution_permissions
        ?.allow_test_config_mutation === true;

    const testIntegrityEvidence: TestIntegrityEvidence = {
      tests_modified:
        testsModified ||
        testClassification.hasExistingTestMutation ||
        testClassification.addedTests.length > 0 ||
        (testClassification.modifiedTestConfigs?.length ?? 0) > 0,
      modified_existing_tests: testClassification.modifiedExistingTests,
      deleted_existing_tests: testClassification.deletedExistingTests,
      added_tests: testClassification.addedTests,
      exemption: allowTestMutation,
      baseline_rerun_triggered: false,
      baseline_rerun_passed: true,
      restored_paths: [],
      weakened_tests: testClassification.weakenedTests,
      test_asset_manifest_digest: testClassification.testAssetManifestDigest,
      modified_test_configs: testClassification.modifiedTestConfigs,
      restored_fixtures_and_helpers:
        testClassification.modifiedFixturesAndHelpers,
      unregistered_test_assets: testClassification.unregisteredAssets,
      allow_test_config_mutation: allowTestConfigMutation,
    };

    let testBaselineFailureCode:
      | "E_TEST_BASELINE_REGRESSION"
      | "E_TEST_BASELINE_UNAVAILABLE"
      | "E_TEST_CONFIG_MUTATED"
      | undefined;
    let testBaselineFailureReason: string | undefined;

    // TASK-P0.14: 配置文件发生未豁免篡改，确定性阻断并记录失败码
    const modifiedConfigsList = testClassification.modifiedTestConfigs ?? [];
    if (modifiedConfigsList.length > 0 && !allowTestConfigMutation) {
      testBaselineFailureCode = "E_TEST_CONFIG_MUTATED";
      testBaselineFailureReason = `Test configuration mutated without exemption: ${modifiedConfigsList.join(", ")}`;
      testIntegrityEvidence.baseline_rerun_passed = false;
      testIntegrityEvidence.failure_code = "E_TEST_CONFIG_MUTATED";
      testIntegrityEvidence.failure_reason = testBaselineFailureReason;
    }

    if (
      !testBaselineFailureCode &&
      testClassification.hasExistingTestMutation &&
      !allowTestMutation
    ) {
      try {
        const rerunRes = await executeBaselineRerun({
          worktreePath,
          baseRef,
          classification: testClassification,
          verificationCommands: current.verification_spec.commands,
          gitRunner,
          allowTestConfigMutation,
          useShadowWorktree: true,
          runCommand: async (cmd) => {
            try {
              const res = await runCommand(cmd.executable, {
                cwd: cmd.cwd ?? worktreePath,
                argv: { executable: cmd.executable, args: cmd.args },
                timeoutMs: (cmd.timeoutSeconds ?? 30) * 1000,
              });
              return {
                exitCode: res.exitCode,
                stdout: res.stdout,
                stderr: res.stderr,
                timedOut: res.timedOut,
              };
            } catch (err: unknown) {
              const errorObj = err as {
                code?: number | string;
                message?: string;
                stdout?: string;
                stderr?: string;
              };
              const isEnoent = errorObj.code === "ENOENT";
              return {
                exitCode:
                  typeof errorObj.code === "number"
                    ? errorObj.code
                    : isEnoent
                      ? 127
                      : 1,
                stdout: errorObj.stdout ?? "",
                stderr: errorObj.stderr ?? errorObj.message ?? String(err),
                timedOut: false,
              };
            }
          },
        });

        testIntegrityEvidence.baseline_rerun_triggered = rerunRes.triggered;
        testIntegrityEvidence.baseline_rerun_passed = rerunRes.passed;
        testIntegrityEvidence.restored_paths = rerunRes.restored_paths;
        if (!rerunRes.passed) {
          testIntegrityEvidence.failure_code = rerunRes.failure_code;
          testIntegrityEvidence.failure_reason = rerunRes.failure_reason;
          testBaselineFailureCode = rerunRes.failure_code;
          testBaselineFailureReason = rerunRes.failure_reason;
        }
      } catch (rerunErr: unknown) {
        // TASK-P0.13 (Scope D): 异常全捕获 fail-closed，阻断合并并记录可诊断原因
        const msg =
          rerunErr instanceof Error ? rerunErr.message : String(rerunErr);
        testIntegrityEvidence.baseline_rerun_triggered = true;
        testIntegrityEvidence.baseline_rerun_passed = false;
        testIntegrityEvidence.failure_code = "E_TEST_BASELINE_UNAVAILABLE";
        testIntegrityEvidence.failure_reason = `Baseline test rerun encountered unexpected error: ${msg}`;
        testBaselineFailureCode = "E_TEST_BASELINE_UNAVAILABLE";
        testBaselineFailureReason = testIntegrityEvidence.failure_reason;
      }
    }
    // zeroCommands 只按真实子进程条目计：TASK-P1.58 合成条目在其后追加，不改变它。
    const zeroCommands = verificationResults.length === 0;
    const subprocessResultCount = verificationResults.length;
    const baselineRequired = current.verification_spec.commands.some(
      (command) => isBaselineGateAlias(command.alias),
    );
    const gatewayViolation =
      loadCurrentGatewayViolation(
        this.repoRoot,
        current.contract_id,
        current.contract_revision,
      ) !== null;
    // TASK-P1.57：F1 核对命令形状（缺形状按不符）；F3 stdout 为 FORCED 一律不通过。
    const baselineGate = evaluateBaselineGateResults(
      verificationResults.map((result) => ({
        alias: result.alias,
        exitCode: result.exitCode,
        passed: result.passed,
        ...(result.executable !== undefined && result.args !== undefined
          ? { executable: result.executable, args: result.args }
          : {}),
        stdout: result.stdout,
      })),
      { requireCommandShape: true },
    );
    // TASK-P1.58（O2 + O4）：登记项真实检查——聚合阶段进程内评估（测试完整性之后、
    // 底线聚合判定之前），只消费主链既有执法结果。
    // TASK-P1.69（D-A）：LEGACY_DIRECT 零底线直签合同已在注入段补齐底线，baselineRequired
    // 为真后同样进入真实层；残余零底线路径（非 LEGACY_DIRECT）仍不进真实层。
    // 结论以单条合成条目追加到结果末尾（如实标注非子进程），不参与 zeroCommands、
    // 不进 evaluateBaselineGateResults 形状核对；自检子进程条目保留继续计入（Q4）。
    let baselineRealCheck: BaselineRealCheckReport | undefined;
    if (baselineRequired) {
      const knowledgeAliases = current.verification_spec.commands
        .filter(isKnowledgeCheckCommand)
        .map((command) => command.alias);
      const candidateSha =
        this.syncGit(worktreePath, ["rev-parse", "HEAD"]) ?? "unknown";
      // TASK-P1.59：候选 diff（base..candidate，与 Evidence files_changed 同源）并入验证后
      // 工作树改动；任一 SHA 解析失败或 diff 读不到 → null（回滚三项 / 主线回归 BLOCKED）。
      const realBaseSha =
        this.syncGit(this.repoRoot, [
          "rev-parse",
          current.authorization.git.base_branch,
        ]) ?? "unknown";
      const realRange =
        candidateSha === "unknown" || realBaseSha === "unknown"
          ? null
          : await collectRangeFactsForEvidence(
              this.repoRoot,
              worktreePath,
              realBaseSha,
              candidateSha,
            );
      baselineRealCheck = evaluateBaselineRealChecks({
        writableScope: {
          prePassed: preExecutionScope.passed,
          postPassed: postVerifyScope.passed,
          gatewayViolation,
        },
        testIntegrity: {
          failureCode: testBaselineFailureCode,
          baselineRerunTriggered:
            testIntegrityEvidence.baseline_rerun_triggered,
          baselineRerunPassed: testIntegrityEvidence.baseline_rerun_passed,
        },
        subprocessResults: verificationResults.map((result) => ({
          alias: result.alias,
          exitCode: result.exitCode,
          passed: result.passed,
          ...(result.executable !== undefined && result.args !== undefined
            ? { executable: result.executable, args: [...result.args] }
            : {}),
        })),
        knowledge: {
          commandAliases: knowledgeAliases,
          modulesYaml: readModulesYamlFact(worktreePath, candidateSha),
          candidateSha,
        },
        candidateDiff: {
          paths:
            realRange === null
              ? null
              : [...new Set([...realRange.changed_files, ...worktreeChanged])],
          baseSha: realBaseSha,
        },
        mainline: {
          markers: readMainlineMarkersFact(
            worktreePath,
            realBaseSha,
            candidateSha,
          ),
        },
        // TASK-P1.63（S-α + D5）：进程内重扫合同文本 + 本轮子进程 stdout / stderr（已经网关 /
        // command-runner 按库值脱敏，重扫只兜脱敏失效），附名称级存在性计数；只出布尔 / 计数。
        credentials: await collectBaselineCredentialFacts({
          vault: getActiveVault(),
          contractTexts: collectContractTextFields(current),
          commandOutputs: verificationResults.flatMap((result) => [
            result.stdout,
            result.stderr,
          ]),
        }),
      });
      verificationResults.push({
        alias: BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
        exitCode: baselineRealCheck.ok
          ? 0
          : baselineRealCheck.blocking?.verdict === "BLOCKED"
            ? BASELINE_GATE_BLOCKED_EXIT_CODE
            : 1,
        stdout: formatBaselineRealCheckOutput(baselineRealCheck),
        stderr: "",
        durationMs: 0,
        passed: baselineRealCheck.ok,
      });
    }
    // 未登记底线命令的合同不走底线聚合 fail-closed（D-A 后 LEGACY_DIRECT 已注入则登记）。
    // TASK-P1.57（B8）：残余零底线路径仍只在 verdict.summary 显式标注。
    // TASK-P1.69（D-C）：保留别名 baseline-real-check 守卫移出 baselineRequired 分支——
    // 非底线合同若子进程结果占用该别名，同样 fail-closed（不改 baseline-gates.ts）。
    const reservedAliasTakenOutsideBaseline =
      !baselineRequired &&
      verificationResults.some(
        (result) => result.alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      );
    const baselineBlocked =
      (baselineRequired && !baselineGate.ok) ||
      reservedAliasTakenOutsideBaseline;
    // TASK-P1.58：登记项真实检查未通过 → allPassed 为假，verdict 不得为 PASSED（只升不降）。
    // 不并入 baselineBlocked、不新增 status 分支：既有 status / reasonCode 优先级不变
    // （测试基线阻断仍先于底线阻断；check-knowledge 失败仍归 KNOWLEDGE_DRIFT，
    // 重试上限 / 预算触发仍归 BLOCKED），真实层只在原本会 PASSED 的轮次上收紧。
    const baselineRealBlocked =
      baselineRealCheck !== undefined && !baselineRealCheck.ok;
    // G1 守卫条款：verificationResults 为空时不能取 every 的空真值 true（防假绿）
    const allPassed =
      !zeroCommands &&
      verificationResults.every((r) => r.passed) &&
      !baselineBlocked &&
      !baselineRealBlocked;
    const tripped = loopGuard.isTripped() || costMonitor.isTripped();
    // 只有「除端口冲突外没有别的失败」时，才把整轮归因为端口冲突；
    // 若同时存在断言失败，仍按 FAILED/UNSAFE_EXECUTION 处理。
    const failedNonPort = verificationResults.some(
      (r) => !r.passed && !portConflictAliases.includes(r.alias),
    );
    const portConflict = portConflictAliases.length > 0 && !failedNonPort;
    const threatBlocked = threatBlockedAliases.length > 0;
    const interceptorBlocked =
      interceptor.isStopped() ||
      !interceptor.canProduceEvidence() ||
      gatewayViolation;

    // 零命令合同（兜底语义）：不得判 PASSED，置为非 PASSED 的兜底阻断状态，
    // 直到补齐人工确认记录（对齐 N-⑩ 与 G1 守卫条款）。
    const zeroCommandsBlocked = zeroCommands;

    // 端口冲突属于环境问题，不按断言失败处理：BLOCKED + E_PORT_CONFLICT，
    // 由用户清理端口后重跑，而不是让 Worker 误以为用例写错去改代码。
    const testBaselineBlocked = Boolean(testBaselineFailureCode);
    const status = interceptorBlocked
      ? "BLOCKED"
      : threatBlocked
        ? "BLOCKED"
        : portConflict
          ? "BLOCKED"
          : zeroCommandsBlocked
            ? "BLOCKED"
            : testBaselineBlocked
              ? testBaselineFailureCode === "E_TEST_BASELINE_UNAVAILABLE"
                ? "BLOCKED"
                : "FAILED"
              : baselineBlocked
                ? "FAILED"
                : allPassed
                  ? "PASSED"
                  : tripped
                    ? "BLOCKED"
                    : "FAILED";
    const knowledgeFailed = verificationResults.some(
      (r) => !r.passed && r.alias === "check-knowledge",
    );
    const reasonCode = interceptorBlocked
      ? ("UNSAFE_EXECUTION" as const)
      : threatBlocked
        ? ("UNSAFE_EXECUTION" as const)
        : portConflict
          ? ("UNSAFE_EXECUTION" as const)
          : zeroCommandsBlocked
            ? undefined
            : testBaselineBlocked
              ? testBaselineFailureCode === "E_TEST_BASELINE_REGRESSION"
                ? ("TEST_WEAKENED" as const)
                : ("UNSAFE_EXECUTION" as const)
              : baselineBlocked
                ? ("UNSAFE_EXECUTION" as const)
                : allPassed
                  ? undefined
                  : costMonitor.isTripped()
                    ? ("BUDGET_EXHAUSTED" as const)
                    : loopGuard.isTripped()
                      ? ("VERIFICATION_RETRY_LIMIT" as const)
                      : knowledgeFailed
                        ? ("KNOWLEDGE_DRIFT" as const)
                        : ("UNSAFE_EXECUTION" as const);

    const evidenceObligations = this.buildEvidenceObligations(
      contractId,
      greenCommitSha,
    );
    const evidence = await this.writeEvidence(
      current,
      {
        status,
        ...(reasonCode === undefined ? {} : { reasonCode }),
        ...(evidenceObligations === undefined
          ? {}
          : { obligations: evidenceObligations }),
        // TASK-W.5c-ii：档位如实记三值（SANDBOX_ENFORCED 是受控档位，不再收窄为
        // UNCONTROLLED_EXTERNAL——收窄会让「受控派工成功」产出「不可合并证据」）。
        // TASK-W.5c-iii：声明档还要经执行面校正（见 writeEvidence 里的
        // resolveEvidenceControlMode：无沙箱见证 → 降记 UNCONTROLLED_EXTERNAL）。
        workerControlMode: interceptorBlocked
          ? "UNCONTROLLED_EXTERNAL"
          : current.worker_spec.control_mode,
        summary: appendBaselineSummaryNotes(
          interceptorBlocked
            ? "运行时复检发现 Adapter 能力漂移或越权通道，已降级为 UNCONTROLLED_EXTERNAL 并停止受控执行"
            : threatBlocked
              ? `验证被威胁守卫阻断（${threatBlockedAliases.join(", ")}）：命令可能在受控边界之外，已拒绝执行且未产生子进程`
              : portConflict
                ? `验证被端口占用阻断（${portConflictAliases.join(", ")}）：这是环境冲突，不是断言失败。请停止占用端口的进程后重试`
                : zeroCommandsBlocked
                  ? "零命令合同处于兜底等待人工确认状态，未执行自动化验证"
                  : testBaselineBlocked
                    ? `基线测试隔离重跑阻断（${testBaselineFailureCode}: ${testBaselineFailureReason}）`
                    : baselineBlocked
                      ? `固定底线清单 fail-closed（${!baselineGate.ok ? baselineGate.reason : "unknown"}: ${!baselineGate.ok ? baselineGate.alias : "n/a"}）：缺项、未跑、退出码非 0、命令形状不符或强制退出码，verdict 不得为 PASSED`
                      : baselineRealBlocked
                        ? `底线真实检查未通过（${baselineRealCheck?.blocking?.verdict ?? "unknown"} ${baselineRealCheck?.blocking?.reason ?? "unknown"}: ${baselineRealCheck?.blocking?.alias ?? "n/a"}）：登记项本合同不合规，verdict 不得为 PASSED`
                        : allPassed
                          ? `All ${subprocessResultCount} verification command(s) passed`
                          : `Verification failed (${verificationResults.filter((r) => !r.passed).length} command(s))`,
          { baselineRequired, baselineShapeOverrides, baselineRealCheck },
        ),
        verificationResults,
        // 由 TASK-W.2b 的未跟踪文件审计派生，不再写死 true
        scopePassed: postVerifyScope.passed,
        forbiddenViolations: [],
        modifiedFiles,
        testsModified,
        testIntegrity: testIntegrityEvidence,
        ...(this.graveyardGates.has(contractId)
          ? {
              graveyardCheck: this.graveyardGates.get(contractId)!.availability,
            }
          : {}),
      },
      costMonitor,
      worktreePath,
    );

    // TASK-C.15b：断言未过（非端口/威胁/拦截）→ 返工计数；超限升 ESCALATED。
    // 注意：第 N 次失败可能同时触达 LoopGuard → status=BLOCKED；仍须计返工，
    // 否则默认 max_verification_retries=3 时永远到不了 count>MAX(2) 的升格。
    let reworkSnap: ReworkCounterSnapshot | undefined;
    let escalated = false;
    let reworkRequired = false;
    // TASK-C.15b：断言未过（非端口/威胁/拦截/零命令兜底）→ 返工计数；超限升 ESCALATED。
    // 注意：零命令合同不对其计返工（G1 守卫条款与 N-⑩ 裁决）。
    const assertionFailed =
      !allPassed &&
      !portConflict &&
      !threatBlocked &&
      !interceptorBlocked &&
      !zeroCommandsBlocked;
    if (assertionFailed) {
      reworkSnap = recordVerificationRoundFailure(
        this.repoRoot,
        contractId,
        current.intent.acceptance_criteria,
      );
      reworkRequired = true;
      escalated = reworkSnap.phase === "escalated";
    } else if (status === "PASSED") {
      const existing = loadReworkCounter(this.repoRoot, contractId);
      if (existing) reworkSnap = existing.snapshot();
    }

    // G1 守卫条款：零命令合同 nextState 绝不能进入 AUDITED
    const nextState = allPassed
      ? "AUDITED"
      : tripped || escalated
        ? "PENDING_RESUME"
        : zeroCommandsBlocked
          ? "PENDING_RESUME"
          : "EXECUTING";

    if (nextState === "PENDING_RESUME") {
      this.revokeExecTokenFor(contractId);
    }

    const contract = this.store.transition({
      contractId,
      lifecycleState: nextState,
    });
    const worktree = await this.readWorktreeInfo(contractId, worktreePath);

    const delivery_state = projectDeliveryState({
      lifecycle_state: contract.lifecycle_state,
      verifying: false,
      rework_required: reworkRequired && !escalated,
      escalated,
    });

    return {
      contract,
      evidence,
      worktree,
      ...(reworkSnap ? { rework: reworkSnap } : {}),
      delivery_state,
    };
  }

  /**
   * 运行受控 AI Worker：生成代码改动并经网关写入 Worktree。
   * TASK-L.4：存在未豁免义务时走两段式（先红后绿）；全部豁免则保持单段。
   * 失败（越权/预算）时整批拒绝；预算耗尽进入 PENDING_RESUME。
   */
  async runWorker(
    contractId: string,
    options: {
      modelClient?: WorkerModelClient;
      /**
       * TASK-L.4：测试可注入两段式 hooks 片段（如 readObligationReport）。
       * 生产 HTTP 路径不传；未覆盖的 runT/runI 由本方法经 Registry 派工工厂组装受控执行器。
       */
      twoPhase?: Partial<TwoPhaseHooks>;
      /** TASK-L.11：覆盖构造器上的设计生成器 */
      designNoteGenerator?: DesignNoteGenerator;
      /** TASK-L.11：测试可跳过设计步骤（仅旧卡回归）；生产不得跳过 */
      skipDesignStep?: boolean;
      /**
       * TASK-W.6：单次派工覆盖适配器注册表（测试注入 Fake 适配器用）。
       * 未传则用构造器上的默认 / 注入 registry；生产 HTTP 路径不传。
       */
      registry?: AdapterRegistry;
      /**
       * TASK-W.5c-ii：单次派工覆盖容器宿主（测试注入 mock / stub 用）。
       * 未传则用构造器上的 `containerHost`；`SANDBOX_ENFORCED` 未注入宿主即拒绝派工。
       */
      containerHost?: ContainerHostPort;
      /**
       * TASK-P0.3b-2: 容器挂载模式覆盖（例如验收阶段只读 readonly_enforced）
       */
      mountMode?: SandboxMountMode | undefined;
    } = {},
  ): Promise<
    WorkerRunResult & { two_phase?: TwoPhaseResult; design?: DesignRunInfo }
  > {
    return withContractLock(contractLockPath(this.repoRoot, contractId), () =>
      this.runWorkerInternal(contractId, options),
    );
  }

  private deriveContractObligations(contract: SoftwareContract): {
    obligations: TestObligation[];
    waived: Array<{ acceptance_id: string; reason: "no_runner" }>;
  } {
    let facts: ReturnType<typeof repoFactsFromPackageJson> = {};
    try {
      const pkgPath = path.join(this.repoRoot, "package.json");
      if (fs.existsSync(pkgPath)) {
        const raw = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
          scripts?: Record<string, string>;
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        facts = repoFactsFromPackageJson(raw);
      }
    } catch {
      facts = {};
    }
    return deriveObligations(contract, detectRunner(facts));
  }

  /**
   * 跑完一阶段 Worker 后，执行义务命令并写入
   * `.stagent/records/<id>/obligation-report-{t|i}.json`。
   * 集成测若注入了 readObligationReport 则跳过本方法。
   */
  private async materializeObligationReport(
    contract: SoftwareContract,
    gateway: ScopedWorktreeGateway,
    phase: "t" | "i",
    obligations: readonly TestObligation[],
  ): Promise<void> {
    // A2: obligation 命令执行入口门禁（早于记录写入与 stagent_exec_command）。
    assertContractControlModeEnforced(
      contract,
      `obligation:${contract.contract_id}:${phase}`,
    );
    const dir = path.join(
      this.repoRoot,
      ".stagent",
      "records",
      contract.contract_id,
    );
    fs.mkdirSync(dir, { recursive: true });
    const outPath = path.join(dir, `obligation-report-${phase}.json`);

    let facts: ReturnType<typeof repoFactsFromPackageJson> = {};
    try {
      const wtPkg = path.join(gateway.getWorktreeRoot(), "package.json");
      const rootPkg = path.join(this.repoRoot, "package.json");
      const pkgPath = fs.existsSync(wtPkg) ? wtPkg : rootPkg;
      if (fs.existsSync(pkgPath)) {
        const raw = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
          scripts?: Record<string, string>;
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        facts = repoFactsFromPackageJson(raw);
      }
    } catch {
      facts = {};
    }
    const runner = detectRunner(facts);
    const cmd = obligationCommand(
      runner,
      obligations.map((o) => o.test_path),
    );

    let report: unknown = {
      schema: "stagent-obligation-report-v1",
      test_count: 0,
      assertion_failures: 0,
      collection_or_compile_errors: 1,
      exit_code: 1,
    };

    if (cmd) {
      try {
        const overlay = gateway.getPhaseOverlay();
        const isTPhase = phase === "t";
        const worktreeRoot = gateway.getWorktreeRoot();
        const isMountableScopePath = (relPath: string): boolean => {
          if (
            /(^|[\\/])(?:\.git|\.stagent|node_modules)(?:[\\/]|$)/.test(relPath)
          ) {
            return false;
          }
          if (path.isAbsolute(relPath)) {
            const relative = path.relative(worktreeRoot, path.resolve(relPath));
            // External absolute deny paths are already outside the only mounted
            // root; do not feed them to the container mount resolver.
            return (
              relative !== "" &&
              !relative.startsWith("..") &&
              !path.isAbsolute(relative)
            );
          }
          return true;
        };
        const verificationRunner = createVerificationContainerCommandRunner({
          host: this.verificationContainerHost,
          worktreeRoot,
          writablePaths: isTPhase
            ? (overlay?.testWriteAllowlist ?? []).filter(
                (relPath) => gateway.assessWriteAccess(relPath).allowed,
              )
            : contract.authorization.file_system_scope.writable_paths,
          ...(phase === "i"
            ? {
                readonlyPaths: [
                  ...(contract.authorization.file_system_scope.readonly_paths ??
                    []),
                  ...gateway.getModifiedFiles().filter(isTestPath),
                  ...(overlay?.extraForbidden ?? []),
                ].filter(isMountableScopePath),
                strictlyForbiddenPaths: (
                  contract.authorization.file_system_scope
                    .strictly_forbidden_paths ?? []
                ).filter(isMountableScopePath),
              }
            : {}),
          mountMode: "scoped",
        });
        const invokeObligationCommand = () =>
          gateway.callTool(
            "stagent_exec_command",
            {
              executable: cmd.executable,
              args: cmd.args,
            },
            { internal: true },
          );
        const res =
          contract.worker_spec.control_mode === "SANDBOX_ENFORCED"
            ? await gateway.withCommandExecutor(
                verificationRunner,
                invokeObligationCommand,
                { containerExecution: true },
              )
            : await invokeObligationCommand();
        if (res.error?.code === "E_SANDBOX_CONTAINER_BLOCKED") {
          throw Object.assign(
            new Error(
              res.error.message ??
                "verification container unavailable; BLOCKED",
            ),
            { name: "VerificationContainerBlockedError" },
          );
        }
        const data = (res.data ?? {}) as {
          exitCode?: number;
          stdout?: string;
          stderr?: string;
        };
        const actualExitCode =
          typeof data.exitCode === "number" && Number.isInteger(data.exitCode)
            ? data.exitCode
            : res.isError
              ? 1
              : 0;
        const stdout = (data.stdout ?? "").trim();
        // vitest/jest JSON 可能夹在其它日志里：取最后一个 {...} 块
        let parsed: unknown = null;
        if (stdout.startsWith("{")) {
          try {
            parsed = JSON.parse(stdout);
          } catch {
            parsed = null;
          }
        }
        if (parsed === null) {
          const start = stdout.lastIndexOf("{");
          const end = stdout.lastIndexOf("}");
          if (start >= 0 && end > start) {
            try {
              parsed = JSON.parse(stdout.slice(start, end + 1));
            } catch {
              parsed = null;
            }
          }
        }
        if (parsed !== null) {
          report =
            typeof parsed === "object" &&
            parsed !== null &&
            !Array.isArray(parsed)
              ? {
                  ...(parsed as Record<string, unknown>),
                  exit_code: actualExitCode,
                }
              : parsed;
        } else {
          report = {
            schema: "stagent-obligation-report-v1",
            test_count: 1,
            assertion_failures: actualExitCode === 0 ? 0 : 1,
            collection_or_compile_errors: 0,
            exit_code: actualExitCode,
          };
        }
      } catch (error) {
        if ((error as Error)?.name === "VerificationContainerBlockedError") {
          throw error;
        }
        report = {
          schema: "stagent-obligation-report-v1",
          test_count: 0,
          assertion_failures: 0,
          collection_or_compile_errors: 1,
          exit_code: 1,
        };
      }
    }

    fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  private async runWorkerInternal(
    contractId: string,
    options: {
      modelClient?: WorkerModelClient;
      twoPhase?: Partial<TwoPhaseHooks>;
      designNoteGenerator?: DesignNoteGenerator;
      skipDesignStep?: boolean;
      registry?: AdapterRegistry;
      /**
       * TASK-W.5c-ii：容器宿主端口（`SANDBOX_ENFORCED` 派工按宿主可用性判定）。
       * 未传则用构造器上的 `containerHost`；未注入宿主即拒绝派工。
       */
      containerHost?: ContainerHostPort;
      /**
       * TASK-P0.3b-2: 容器挂载模式覆盖（例如验收阶段只读 readonly_enforced）
       */
      mountMode?: SandboxMountMode | undefined;
    } = {},
  ): Promise<
    WorkerRunResult & { two_phase?: TwoPhaseResult; design?: DesignRunInfo }
  > {
    const signal = this.beginAbortable(contractId);
    try {
      // TASK-W.5c-iii：新的一轮派工，先清掉上一轮的沙箱见证——证据面只认本轮实况
      this.sandboxWitnesses.delete(contractId);
      // P1.81: clear previous T/I obligation results; only real results from this run may reach Evidence.
      this.latestTwoPhaseObligations.delete(contractId);
      const current = this.store.get(contractId);
      if (!current) throw new Error(`Contract not found: ${contractId}`);
      if (current.lifecycle_state !== "EXECUTING") {
        throw new InvalidStateTransitionError(
          current.lifecycle_state,
          ["EXECUTING"],
          "run-worker",
        );
      }

      // A2: 非 SANDBOX_ENFORCED 合同不得进入 Worker 执行路径。
      assertContractControlModeEnforced(current, `run-worker:${contractId}`);

      // TASK-L.11：EXECUTING 内、T 段之前先跑设计步骤
      let activeDesignNote: DesignNote | undefined;
      let designInfo: DesignRunInfo | undefined;
      if (options.skipDesignStep !== true) {
        const designGenerator =
          options.designNoteGenerator ?? this.designNoteGenerator;
        const designResult = await runDesignStep({
          repoRoot: this.repoRoot,
          contract: current,
          ...(designGenerator ? { generator: designGenerator } : {}),
        });
        if (designResult.status === "suspended") {
          this.revokeExecTokenFor(contractId);
          this.store.transition({
            contractId,
            lifecycleState: "PENDING_RESUME",
          });
          designInfo = {
            status: "suspended",
            reason: designResult.reason,
            detail: designResult.detail,
            note: designResult.note,
            ...(designResult.escalation_missed
              ? { escalation_missed: designResult.escalation_missed }
              : {}),
          };
          return {
            applied: false,
            changes: [],
            log: [`design:${designResult.reason}`],
            usage: { inputTokens: 0, outputTokens: 0 },
            blockers: [
              { code: designResult.reason, message: designResult.detail },
            ],
            design: designInfo,
          };
        }
        activeDesignNote = designResult.note;
        designInfo = {
          status: "ok",
          note: designResult.note,
          escalation_missed: designResult.escalation_missed,
        };
      }

      // TASK-W.6：派工门禁——按合同 worker_spec.adapter_id 经 Registry 解析受控派工工厂。
      // 缺注册 / UNCONTROLLED_EXTERNAL / 未挂工厂均抛带 code 的 WorkerDispatchError，
      // 绝不静默降级到「无网关执行」或写死 AiWorker。
      const registry = options.registry ?? this.workerRegistry;
      // TASK-P1.36（P136-P1）：适配器登记为 SANDBOX_ENFORCED 时模型调用发生在容器内，
      // 托管模型客户端不会被沙箱工厂消费；此处不再为装配上下文而构造需 OPENAI_API_KEY
      // 的 OpenAiWorkerClient，改用调用即抛错的失败关闭占位客户端。其余档位（含未登记）
      // 原样构造，缺钥报错文本与先后顺序不变；派工门禁位置与参数不变。
      // TASK-P1.50：SANDBOX_ENFORCED 使用 MODEL_GATEWAY 宿主客户端（仍失败关闭；
      // 容器内经 G2 网关访问上游；不降级托管模型、不把凭据送进容器）。
      const modelClient =
        options.modelClient ??
        (registry.get(current.worker_spec.adapter_id)?.control_mode ===
        "SANDBOX_ENFORCED"
          ? createSandboxModelGatewayClient(current.worker_spec.adapter_id)
          : new OpenAiWorkerClient({ repoRoot: this.repoRoot }));
      const userHooks = options.twoPhase ?? {};
      // TASK-W.5c-ii：容器宿主经编排器注入（`SANDBOX_ENFORCED` 门禁按宿主可用性
      // 判定放行；未注入即拒绝，不静默降级）。真实宿主绑定归 W.5c-iii。
      const containerHost = options.containerHost ?? this.containerHost;
      const dispatchFactory = requireControlledDispatch(
        registry,
        current.worker_spec.adapter_id,
        { containerHost },
      );
      // TASK-W.5c-iii：派工上下文必须带上**任务 Worktree**（沙箱唯一挂载根）。
      // 与 repoRoot 严格区分——宿主仓库根绝不可作为容器挂载点。
      const worktreeRoot = getWorktreePath(this.repoRoot, contractId);

      const derived =
        userHooks.obligations !== undefined
          ? {
              obligations: userHooks.obligations,
              waived: userHooks.waived ?? [],
            }
          : this.deriveContractObligations(current);

      // ----- 全部豁免 / 无义务：保持旧单段路径 -----
      if (!shouldRunTwoPhase(derived.obligations)) {
        const { gateway, costMonitor } = this.buildRuntime(current, signal);
        const effectiveMountMode = options.mountMode;
        const phaseContract =
          effectiveMountMode === "readonly_enforced"
            ? {
                ...current,
                authorization: {
                  ...current.authorization,
                  file_system_scope: {
                    ...current.authorization.file_system_scope,
                    writable_paths: [],
                  },
                },
              }
            : current;
        const context: WorkerDispatchContext = {
          contract: phaseContract,
          gateway,
          costMonitor,
          modelClient,
          repoRoot: this.repoRoot,
          worktreeRoot,
          ...(containerHost === undefined ? {} : { containerHost }),
          ...(activeDesignNote ? { designNote: activeDesignNote } : {}),
        };
        // TASK-P1.4 / TASK-P1.12：SANDBOX_ENFORCED 派工前生成安全 CSPRNG Nonce（注入权威 repoRoot 杜绝 cwd 漂移）
        let activeNonceBinding: WitnessNonceBinding | undefined;
        if (current.worker_spec.control_mode === "SANDBOX_ENFORCED") {
          activeNonceBinding = getDefaultWitnessNonceStore({
            repoRoot: this.repoRoot,
          }).generateNonce({
            contract_id: contractId,
            contract_revision: current.contract_revision,
            session_id: randomUUID(),
            worktree_root: worktreeRoot,
          });
        }

        // TASK-W.6：执行器由 Registry 解析出的工厂产出，编排器不 new 具体适配器
        const worker = dispatchFactory(context);

        try {
          const result = await worker.run(signal);
          // TASK-W.5c-iii & TASK-P1.4：记下本轮沙箱见证（附带 Nonce 绑定）
          const rawWitness = result.sandbox;
          const boundWitness =
            rawWitness !== undefined && activeNonceBinding !== undefined
              ? {
                  ...rawWitness,
                  nonce: activeNonceBinding.nonce,
                  contract_id: activeNonceBinding.contract_id,
                  contract_revision: activeNonceBinding.contract_revision,
                  session_id: activeNonceBinding.session_id,
                }
              : rawWitness;
          this.recordSandboxWitness(contractId, boundWitness);
          return {
            ...result,
            two_phase: {
              phase: "single",
              can_merge: true,
              t_attempts: 0,
              i_attempts: 1,
              obligations: [],
              reason_codes: [],
            },
            ...(designInfo ? { design: designInfo } : {}),
          };
        } catch (err) {
          if (err instanceof WorkerScopeError) {
            const gyTags = err.blockers
              .filter((b) => b.code === "E_PROPOSAL_PREVIOUSLY_REJECTED")
              .map((b) => {
                const m = /（([^），]+)）/.exec(b.message);
                return m ? `graveyard:${m[1]}` : "graveyard:unknown";
              });
            // Prefer explicit rejected_id from message; fallback tag
            const violations =
              gyTags.length > 0
                ? gyTags
                : err.code === "E_PROPOSAL_PREVIOUSLY_REJECTED"
                  ? ["graveyard:blocked"]
                  : [];
            if (
              err.code === "E_PROPOSAL_PREVIOUSLY_REJECTED" ||
              violations.length > 0
            ) {
              this.revokeExecTokenFor(contractId);
              this.store.transition({
                contractId,
                lifecycleState: "PENDING_RESUME",
              });
              const gateCtx = this.graveyardGates.get(contractId);
              await this.writeEvidence(
                current,
                {
                  status: "BLOCKED",
                  reasonCode: "SCOPE_VIOLATION",
                  summary: err.message,
                  verificationResults: [],
                  scopePassed: false,
                  forbiddenViolations: violations,
                  modifiedFiles: [...gateway.getModifiedFiles()],
                  testsModified: gateway.wasTestsModified(),
                  ...(gateCtx ? { graveyardCheck: gateCtx.availability } : {}),
                },
                costMonitor,
                gateway.getWorktreeRoot(),
              );
            }
            throw err;
          }
          if (costMonitor.isTripped()) {
            this.revokeExecTokenFor(contractId);
            this.store.transition({
              contractId,
              lifecycleState: "PENDING_RESUME",
            });
            await this.writeEvidence(
              current,
              {
                status: "BLOCKED",
                reasonCode: "BUDGET_EXHAUSTED",
                summary: `Worker aborted: ${(err as Error).message}`,
                verificationResults: [],
                scopePassed: false,
                forbiddenViolations: [],
                modifiedFiles: [...gateway.getModifiedFiles()],
                testsModified: gateway.wasTestsModified(),
              },
              costMonitor,
              gateway.getWorktreeRoot(),
            );
          }
          throw err;
        }
      }

      // ----- 有未豁免义务：组装真实 runT/runI，走两段式 -----
      const bag: {
        changes: WorkerChange[];
        log: string[];
        usage: { inputTokens: number; outputTokens: number };
        applied: boolean;
      } = {
        changes: [],
        log: [],
        usage: { inputTokens: 0, outputTokens: 0 },
        applied: false,
      };

      const runPhaseWorker = async (
        gateway: ScopedWorktreeGateway,
        extras: string[],
        phase?: "t" | "i",
      ): Promise<WorkerChange[]> => {
        const costMonitor = gateway.getCostMonitor();
        if (!costMonitor) {
          throw new Error(
            "ScopedWorktreeGateway missing costMonitor in two-phase run",
          );
        }
        const effectiveMountMode =
          options.mountMode ??
          (phase === "t" ? "readonly_enforced" : undefined);
        const phaseContract =
          effectiveMountMode === "readonly_enforced"
            ? {
                ...current,
                authorization: {
                  ...current.authorization,
                  file_system_scope: {
                    ...current.authorization.file_system_scope,
                    writable_paths: [],
                  },
                },
              }
            : current;
        const phaseExtras =
          phase === "t"
            ? [
                ...extras,
                [
                  "STAGENT_MANAGED_WRITE_PHASE=T：T 阶段容器挂载为 readonly_enforced，禁止尝试在容器内创建或修改文件。",
                  "请把每个义务测试文件的完整内容放入最终 JSON 的 changes:[{path,content}]；",
                  "path 必须是合同 acceptance obligation 对应的相对 test_path。",
                  "Daemon 会在 obligation report 生成前逐项通过 stagent_write_file 受管 Gateway 应用。",
                  "不得输出 diff，不得绕过受管协议。",
                ].join(" "),
              ]
            : extras;
        const context: WorkerDispatchContext = {
          contract: phaseContract,
          gateway,
          costMonitor,
          modelClient,
          repoRoot: this.repoRoot,
          worktreeRoot,
          checksExtras: phaseExtras,
          ...(effectiveMountMode === undefined
            ? {}
            : { mountMode: effectiveMountMode }),
          ...(containerHost === undefined ? {} : { containerHost }),
          ...(activeDesignNote ? { designNote: activeDesignNote } : {}),
        };
        // TASK-P1.4 / TASK-P1.12：两段式派工前生成安全 CSPRNG Nonce（注入权威 repoRoot 杜绝 cwd 漂移）
        let phaseNonceBinding: WitnessNonceBinding | undefined;
        if (current.worker_spec.control_mode === "SANDBOX_ENFORCED") {
          phaseNonceBinding = getDefaultWitnessNonceStore({
            repoRoot: this.repoRoot,
          }).generateNonce({
            contract_id: contractId,
            contract_revision: current.contract_revision,
            session_id: randomUUID(),
            worktree_root: worktreeRoot,
          });
        }

        // TASK-W.6：两段式 T/I 段同样经 Registry 解析出的工厂派工
        const worker = dispatchFactory(context);
        const result = await worker.run(signal);
        // TASK-W.5c-iii & TASK-P1.4：即使后续受管写入失败，也保留真实沙箱见证。
        const rawWitness = result.sandbox;
        const boundWitness =
          rawWitness !== undefined && phaseNonceBinding !== undefined
            ? {
                ...rawWitness,
                nonce: phaseNonceBinding.nonce,
                contract_id: phaseNonceBinding.contract_id,
                contract_revision: phaseNonceBinding.contract_revision,
                session_id: phaseNonceBinding.session_id,
              }
            : rawWitness;
        this.recordSandboxWitness(contractId, boundWitness);
        bag.log.push(...result.log);
        bag.usage.inputTokens += result.usage.inputTokens;
        bag.usage.outputTokens += result.usage.outputTokens;

        const deferOpenHandsTChanges =
          phase === "t" &&
          current.worker_spec.adapter_id === OPENHANDS_WORKER_ADAPTER_ID &&
          result.changes.length > 0;
        if (!deferOpenHandsTChanges) {
          bag.applied = bag.applied || result.applied;
          bag.changes.push(...result.changes);
        }
        return result.changes;
      };

      const hooks: TwoPhaseHooks = {
        obligations: derived.obligations,
        waived: derived.waived,
        runT:
          userHooks.runT ??
          (async (gateway, extras) => {
            const changes = await runPhaseWorker(gateway, extras, "t");
            if (
              current.worker_spec.adapter_id === OPENHANDS_WORKER_ADAPTER_ID &&
              changes.length > 0
            ) {
              await applyTPhaseManagedChanges(
                gateway,
                changes,
                derived.obligations.map((obligation) => obligation.test_path),
              );
              bag.applied = true;
              bag.changes.push(...changes);
              bag.log.push(
                "T-phase managed writes applied through ScopedWorktreeGateway: count=" +
                  String(changes.length),
              );
            }
            if (userHooks.readObligationReport === undefined) {
              await this.materializeObligationReport(
                current,
                gateway,
                "t",
                derived.obligations,
              );
            }
          }),
        runI:
          userHooks.runI ??
          (async (gateway, extras) => {
            await runPhaseWorker(gateway, extras, "i");
            if (userHooks.readObligationReport === undefined) {
              await this.materializeObligationReport(
                current,
                gateway,
                "i",
                derived.obligations,
              );
            }
          }),
        ...(userHooks.readObligationReport === undefined
          ? {}
          : { readObligationReport: userHooks.readObligationReport }),
        ...(userHooks.afterIVerify === undefined
          ? {}
          : { afterIVerify: userHooks.afterIVerify }),
        ...(userHooks.afterGatewayBuilt === undefined
          ? {}
          : { afterGatewayBuilt: userHooks.afterGatewayBuilt }),
      };

      const twoPhase = await this.runTwoPhase(contractId, hooks, signal);
      if (twoPhase.phase === "two_phase" && twoPhase.obligations.length > 0) {
        this.latestTwoPhaseObligations.set(
          contractId,
          twoPhase.obligations.map((item) => ({
            acceptance_id: item.acceptance_id,
            test_path: item.test_path,
            ...(item.red === undefined ? {} : { red: { ...item.red } }),
            ...(item.green === undefined ? {} : { green: { ...item.green } }),
          })),
        );
      }
      const sandboxWitness = this.sandboxWitnesses.get(contractId);

      return {
        applied: bag.applied,
        changes: bag.changes,
        log: bag.log,
        usage: bag.usage,
        blockers: [],
        two_phase: twoPhase,
        // TASK-W.5c-iii：两段式同样带出见证（缺见证即未入箱）
        ...(sandboxWitness === undefined ? {} : { sandbox: sandboxWitness }),
        ...(designInfo ? { design: designInfo } : {}),
      };
    } finally {
      this.endAbortable(contractId);
    }
  }

  /** 将 Worktree 内全部改动提交到任务分支（无改动时静默跳过） */
  private async commitWorktree(
    worktreePath: string,
    contractId: string,
  ): Promise<void> {
    const status = await execGit(["status", "--porcelain"], worktreePath);
    if (status.exitCode !== 0 || status.stdout.trim().length === 0) return;

    await execGit(["add", "-A"], worktreePath);
    const commit = await execGit(
      ["commit", "-m", `chore(stagent): contract ${contractId} changes`],
      worktreePath,
    );
    if (commit.exitCode !== 0) {
      throw new Error(
        `Failed to commit worktree changes: ${commit.stderr || commit.stdout}`,
      );
    }
  }

  /**
   * B2: Phase 2 validates a worktree-bound plan; Phase 3 applies or reuses a
   * manifest-verified private copy. This covers dependency-copy integrity only and does not unblock B3.
   */
  private async prepareDependencies(contractId: string): Promise<void> {
    const worktreePath = getWorktreePath(this.repoRoot, contractId);
    const nodeModulesPath = path.join(worktreePath, "node_modules");
    const oldEntry = fs.lstatSync(nodeModulesPath, { throwIfNoEntry: false });
    if (oldEntry?.isSymbolicLink()) {
      const removed = await unmountDependencySymlink(worktreePath);
      const remaining = fs.lstatSync(nodeModulesPath, {
        throwIfNoEntry: false,
      });
      if (!removed || remaining?.isSymbolicLink()) {
        throw new Error(
          "E_DEPENDENCY_HOST_SYMLINK_FORBIDDEN: failed to remove stale symlink",
        );
      }
    }

    const input = { repoRoot: this.repoRoot, contractId, worktreePath };
    const validated =
      await this.dependencyPreparation.validateForWorktree(input);
    assertDependencyPreparationBindingCurrent(validated, input);
    if (validated.consumed)
      throw new Error(
        "E_DEPENDENCY_PLAN_CONSUMED: dependency plan has already been applied",
      );
    validated.consumed = true;
    await this.dependencyPreparation.applyValidated(validated);
    assertDependencyPreparationBindingCurrent(validated, input);
    assertValidatedDependencyCopy(validated);
  }

  private buildRuntime(
    contract: SoftwareContract,
    signal?: AbortSignal,
    phaseOverlay?: PhaseOverlay,
  ): {
    gateway: ScopedWorktreeGateway;
    costMonitor: CostMonitor;
    loopGuard: LoopGuard;
    worktreePath: string;
    interceptor: RuntimeInterceptor;
  } {
    const worktreePath = getWorktreePath(this.repoRoot, contract.contract_id);
    const guardDir = path.join(this.repoRoot, ".stagent", "guard");
    const costMonitor = new CostMonitor({
      maxCostMinorUnits:
        contract.authorization.cost_limits.max_cost_minor_units,
      currency: contract.authorization.cost_limits.currency,
      ...(contract.authorization.cost_limits.max_input_tokens === undefined
        ? {}
        : {
            maxTotalTokens: contract.authorization.cost_limits.max_input_tokens,
          }),
      statePath: path.join(guardDir, "cost.json"),
    });
    const loopGuard = new LoopGuard({
      maxRetries: contract.authorization.budget_limits.max_verification_retries,
      statePath: path.join(guardDir, "loop.json"),
    });
    const interceptor = new RuntimeInterceptor({
      snapshot: {
        adapter_id: contract.worker_spec.adapter_id,
        // TASK-W.5c-ii：同上，如实传三值（SANDBOX_ENFORCED 属受控档位）。
        control_mode: contract.worker_spec.control_mode,
        tool_interception_supported: true,
        filesystem_permissions: "GATEWAY_ONLY",
        command_permissions: "WHITELIST_ONLY",
        config_fingerprint: `${contract.schema_version}:${contract.contract_revision}:${contract.worker_spec.adapter_id}`,
      },
      worktreeRoot: worktreePath,
      allowedAliases: contract.verification_spec.commands.map((c) => c.alias),
      onDowngrade: (violation) => {
        // 按合同隔离落盘；revision 变化后旧记录自动失效
        saveGatewayViolation(
          this.repoRoot,
          contract.contract_id,
          contract.contract_revision,
          violation,
        );
        this.onGatewayViolation?.(violation);
      },
    });
    // TASK-C.14d：基线脏区排除 → Gateway 升格 E_OUT_OF_SCOPE_UNTRACKED
    const dirtyExclusions = loadBaselineDirtyExclusions(this.repoRoot);
    const gateway = new ScopedWorktreeGateway(worktreePath, contract, {
      costMonitor,
      loopGuard,
      runtimeInterceptor: interceptor,
      requireRepoTrust: true,
      dirtyExclusions,
      ...(phaseOverlay === undefined ? {} : { phaseOverlay }),
      ...(this.graveyardGates.has(contract.contract_id)
        ? { graveyardGate: this.graveyardGates.get(contract.contract_id) }
        : {}),
      ...(this.deadlock === null ? {} : { deadlock: this.deadlock }),
      ...(signal === undefined ? {} : { signal }),
      ...(this.onTerminalLine === undefined
        ? {}
        : {
            onTerminalLine: (stream, line) =>
              this.onTerminalLine?.(contract.contract_id, stream, line),
          }),
      // TASK-C.12a：施工写必须持有 exec_token
      execToken: {
        store: this.execTokenStore,
        getToken: () => this.activeExecTokens.get(contract.contract_id) ?? null,
      },
      // TASK-C.12c / C.14d：越界（含脏区）→ 原子拦截序列
      onScopeBlocked: (_info) => {
        // TASK-C.12c：阻断当次 IO 后跑软停序列；吊销 token 并进入 PENDING_RESUME
        void runBoundaryStop({
          contract_id: contract.contract_id,
          repoRoot: this.repoRoot,
          worktreePath,
          tokenStore: this.execTokenStore,
          workerPid: null,
        }).then(() => {
          this.activeExecTokens.delete(contract.contract_id);
          try {
            const cur = this.store.get(contract.contract_id);
            if (
              cur &&
              (cur.lifecycle_state === "EXECUTING" ||
                cur.lifecycle_state === "VERIFYING" ||
                cur.lifecycle_state === "PREPARING")
            ) {
              this.store.transition({
                contractId: contract.contract_id,
                lifecycleState: "PENDING_RESUME",
              });
            }
          } catch {
            // 状态机拒绝时不吞写阻断本身
          }
        });
      },
    });
    this.activeGateway = gateway;
    this.activeGateways.set(contract.contract_id, gateway);
    return { gateway, costMonitor, loopGuard, worktreePath, interceptor };
  }

  private async readWorktreeInfo(
    contractId: string,
    worktreePath: string,
  ): Promise<WorktreeInfo> {
    return {
      contractId,
      worktreePath,
      branch: `task/${contractId}`,
      baseBranch: "main",
      createdAt: new Date().toISOString(),
      warnings: [],
    };
  }

  /**
   * TASK-W.2b：未跟踪文件 Scope 守卫。
   *
   * 命中越界时的处置顺序（三者缺一不可）：
   * 1. 先写 BLOCKED 证据——留下可追溯的 `scope_audit` 与违规清单，
   *    否则「阻断」只是一次异常，事后无法解释为什么没合入；
   * 2. 合同回退 `EXECUTING`——保留 Worktree 现场供用户清理或升版重批，
   *    不把合同钉死在 `VERIFYING`（那是死锁，见 §6.4 自愈目录）；
   * 3. 抛 `E_OUT_OF_SCOPE_UNTRACKED`——调用方据此终止本轮，不再产出 PASSED。
   *
   * 未抛错即代表本轮未跟踪文件全部落在合同授权内。
   */

  /**
   * TASK-J.18d：POST_VERIFICATION / 执行末墓地全量扫描。
   * 扫描失败 → E_GATE_SCAN_FAILED；强命中 → SCOPE_VIOLATION + graveyard:ID。
   */
  private async assertGraveyardScan(options: {
    contract: SoftwareContract;
    worktreePath: string;
    phase: string;
    costMonitor?: CostMonitor | undefined;
    verificationResults?: VerificationResultInput[] | undefined;
  }): Promise<void> {
    let gateCtx = this.graveyardGates.get(options.contract.contract_id);
    if (!gateCtx) {
      // resume 后 Map 可能空：按合同即时绑定（legacy → unavailable）
      const prep = await prepareDispatchGate(this.repoRoot, options.contract);
      if (!prep.ok) {
        await this.writeEvidence(
          options.contract,
          {
            status: "BLOCKED",
            reasonCode: "PREPARATION_INTERRUPTED",
            summary: `[${prep.code}] ${prep.message}`,
            verificationResults: options.verificationResults ?? [],
            scopePassed: false,
            forbiddenViolations: [],
            modifiedFiles: [],
          },
          options.costMonitor,
          options.worktreePath,
        );
        this.store.transition({
          contractId: options.contract.contract_id,
          lifecycleState: "PENDING_RESUME",
        });
        throw new Error(`[${prep.code}] ${prep.message}`);
      }
      gateCtx = prep.context;
      this.graveyardGates.set(options.contract.contract_id, gateCtx);
    }

    const baseBranch = options.contract.authorization.git.base_branch;
    const scan = await scanWorktreeGraveyard({
      worktreePath: options.worktreePath,
      baseBranch,
      context: gateCtx,
    });

    if (!scan.ok) {
      await this.writeEvidence(
        options.contract,
        {
          status: "BLOCKED",
          reasonCode: "PREPARATION_INTERRUPTED",
          summary: `[E_GATE_SCAN_FAILED] ${scan.reason}`,
          verificationResults: options.verificationResults ?? [],
          scopePassed: false,
          forbiddenViolations: [],
          modifiedFiles: [],
          graveyardCheck: gateCtx.availability,
        },
        options.costMonitor,
        options.worktreePath,
      );
      this.store.transition({
        contractId: options.contract.contract_id,
        lifecycleState: "PENDING_RESUME",
      });
      throw new Error(`[E_GATE_SCAN_FAILED] ${scan.reason}`);
    }

    if (scan.gate.block) {
      const violations = graveyardViolationTags(scan.gate);
      await this.writeEvidence(
        options.contract,
        {
          status: "BLOCKED",
          reasonCode: "SCOPE_VIOLATION",
          summary: graveyardBlockMessage(scan.gate),
          verificationResults: options.verificationResults ?? [],
          scopePassed: false,
          forbiddenViolations: violations,
          modifiedFiles: [],
          graveyardCheck: gateCtx.availability,
        },
        options.costMonitor,
        options.worktreePath,
      );
      this.revokeExecTokenFor(options.contract.contract_id);
      this.store.transition({
        contractId: options.contract.contract_id,
        lifecycleState: "PENDING_RESUME",
      });
      throw new Error(graveyardBlockMessage(scan.gate));
    }

    // legacy unavailable：在后续 PASSED 证据里带 graveyard_check（由调用方合并时写入）
    // 这里把上下文挂回 Map 即可
    void options.phase;
    void scan.warnings;
  }

  private async assertCandidateScope(options: {
    contract: SoftwareContract;
    worktreePath: string;
    phase: CandidateAuditPhase;
    costMonitor?: CostMonitor | undefined;
    verificationResults?: VerificationResultInput[] | undefined;
  }): Promise<CandidateScopeReport> {
    const report = await enforceCandidateScope({
      worktreePath: options.worktreePath,
      scope: options.contract.authorization.file_system_scope,
      phase: options.phase,
      baseBranch: options.contract.authorization.git.base_branch,
    });
    if (report.passed) return report;

    const isOnlyUntracked =
      report.violations.length > 0 &&
      report.violations.every((v) => v.changeType === "UNTRACKED");
    const code = isOnlyUntracked ? E_OUT_OF_SCOPE_UNTRACKED : E_OUT_OF_SCOPE;

    // 复用 forbidden_violations 通道承载违规清单：它是证据包里唯一
    // 既能让 deriveCanMerge 归零、又能逐条追溯的字符串数组。
    const violations = report.violations.map((v) =>
      v.changeType === "UNTRACKED"
        ? `untracked:${v.path}`
        : `candidate:${v.changeType.toLowerCase()}:${v.path}`,
    );
    await this.writeEvidence(
      options.contract,
      {
        status: "BLOCKED",
        reasonCode: "SCOPE_VIOLATION",
        summary: `[${code}] ${describeCandidateViolations(report)}`,
        verificationResults: options.verificationResults ?? [],
        scopePassed: false,
        forbiddenViolations: violations,
        modifiedFiles: report.violations.map((v) => v.path),
      },
      options.costMonitor,
      options.worktreePath,
    );

    this.store.transition({
      contractId: options.contract.contract_id,
      lifecycleState: "EXECUTING",
    });

    if (isOnlyUntracked) {
      throw new UntrackedScopeViolationError({
        phase: report.phase,
        inspected: report.inspected,
        skipped: report.skipped,
        violations: report.violations.map((v) => ({
          path: v.path,
          reason: v.reason,
          message: v.message,
        })),
        passed: report.passed,
      });
    }

    throw new CandidateScopeViolationError(report);
  }

  private async assertUntrackedScope(options: {
    contract: SoftwareContract;
    worktreePath: string;
    phase: UntrackedScopePhase;
    costMonitor?: CostMonitor | undefined;
    verificationResults?: VerificationResultInput[] | undefined;
  }): Promise<UntrackedScopeReport> {
    const report = await this.assertCandidateScope(options);
    return {
      phase: report.phase,
      inspected: report.inspected,
      skipped: report.skipped,
      violations: report.violations.map((v) => ({
        path: v.path,
        reason: v.reason,
        message: v.message,
      })),
      passed: report.passed,
    };
  }

  /**
   * TASK-D.3 / D-3：恢复期发现工作树物理丢失后的自愈重建。
   *
   * `PENDING_RESUME → PREPARING` 是一条带 Guard 的受控边，必须显式携带
   * `WORKTREE_MISSING_HEAL`；否则状态机会按 Fail-Closed 拒绝——这正是设计意图，
   * 避免普通续跑悄悄走成"重建"。
   */
  async healResume(contractId: string): Promise<SoftwareContract> {
    const current = this.store.get(contractId);
    if (!current) throw new Error(`Contract not found: ${contractId}`);
    if (current.lifecycle_state !== "PENDING_RESUME") return current;

    const preparing = this.store.transition({
      contractId,
      lifecycleState: "PREPARING",
      transitionContext: { reason: "WORKTREE_MISSING_HEAL" },
    });

    await createTaskWorktree({
      repoRoot: this.repoRoot,
      contractId,
      baseBranch: current.authorization.git.base_branch,
      force: true,
      acknowledgeDirty: true,
    });

    return preparing;
  }

  /**
   * TASK-D.3 / D-4：以当前分支为基线重演。
   *
   * 做两件事，缺一不可：
   * 1. 把最新目标分支合进任务分支——**用 merge 而不是硬重置**，否则 Worker
   *    的改动会被直接抹掉，用户点"重演"反而丢代码；
   * 2. 推回 EXECUTING 走既有 execute 管道重跑验证。不复用旧证据：旧证据
   *    对应的是旧基线，指纹与合并基线都已失效。
   *
   * 冲突时不做任何自动取舍（既不 ours 也不 theirs），直接 abort merge 并抛错，
   * 把决策权交还用户——这正是 D-4"禁止前端死锁"的另一面：给得出选项，也停得住。
   */
  async replayOnCurrentBaseline(contractId: string): Promise<ExecutionOutcome> {
    const current = this.store.get(contractId);
    if (!current) throw new Error(`Contract not found: ${contractId}`);
    if (current.lifecycle_state !== "AUDITED") {
      throw new InvalidStateTransitionError(
        current.lifecycle_state,
        ["AUDITED"],
        "replay",
      );
    }

    const worktreePath = getWorktreePath(this.repoRoot, contractId);
    if (!fs.existsSync(worktreePath)) {
      throw new Error(`[E_WORKTREE_LOST] Worktree missing: ${worktreePath}`);
    }

    const baseBranch = current.authorization.git.base_branch;
    const merge = await execGit(
      ["merge", "--no-edit", baseBranch],
      worktreePath,
    );
    if (merge.exitCode !== 0) {
      await execGit(["merge", "--abort"], worktreePath);
      throw new ReplayConflictError(
        (merge.stderr || merge.stdout).trim().slice(0, 400) || "git merge 失败",
      );
    }

    this.store.transition({ contractId, lifecycleState: "EXECUTING" });
    return this.execute(contractId);
  }

  /**
   * TASK-D.3 / D-5：命令超时后写入一条证据。
   *
   * 说明：Evidence 的 verdict 枚举只有 PASSED / FAILED / BLOCKED / STALE，
   * 没有 `TIMEOUT`。因此这里用 `BLOCKED + BUDGET_EXHAUSTED` 表达"资源上限导致的
   * 强制回收"，并在 summary 打上 `TIMEOUT:` 前缀——不为一张任务卡去改合同级 Schema。
   */
  async recordCommandTimeout(
    contractId: string,
    info: { command: string; tier: string; timeout_ms: number },
  ): Promise<EvidenceBundle> {
    const contract = this.store.get(contractId);
    if (!contract) throw new Error(`Contract not found: ${contractId}`);

    const worktreePath = getWorktreePath(this.repoRoot, contractId);
    const hasWorktree = fs.existsSync(worktreePath);

    return this.writeEvidence(
      contract,
      {
        status: "BLOCKED",
        reasonCode: "BUDGET_EXHAUSTED",
        summary:
          `TIMEOUT: 命令「${info.command}」超过 ${info.tier} 层 ` +
          `${info.timeout_ms}ms 上限，已由看门狗强制回收（TASK-D.3 / D-5）`,
        verificationResults: [],
        scopePassed: false,
        forbiddenViolations: [],
        modifiedFiles: [],
      },
      undefined,
      hasWorktree ? worktreePath : undefined,
    );
  }

  private buildEvidenceObligations(
    contractId: string,
    greenCommitSha: string | null,
  ): NonNullable<EvidenceBundle["obligations"]> | undefined {
    const staged = this.latestTwoPhaseObligations.get(contractId);
    if (staged === undefined || staged.length === 0) return undefined;
    if (
      greenCommitSha === null ||
      greenCommitSha.trim() === "" ||
      greenCommitSha === "unknown"
    ) {
      return undefined;
    }
    const obligations: NonNullable<EvidenceBundle["obligations"]> = [];
    for (const item of staged) {
      const red = item.red;
      const green = item.green;
      if (red?.classification !== "red" || green?.classification !== "green") {
        return undefined;
      }
      if (
        typeof red.sha !== "string" ||
        red.sha.length === 0 ||
        red.sha === "unknown" ||
        typeof red.exit_code !== "number" ||
        !Number.isInteger(red.exit_code) ||
        typeof green.exit_code !== "number" ||
        !Number.isInteger(green.exit_code)
      ) {
        return undefined;
      }
      obligations.push({
        acceptance_id: item.acceptance_id,
        test_path: item.test_path,
        red: { sha: red.sha, exit_code: red.exit_code },
        green: { sha: greenCommitSha, exit_code: green.exit_code },
      });
    }
    return obligations.length > 0 ? obligations : undefined;
  }

  private async writeEvidence(
    contract: SoftwareContract,
    input: {
      status: EvidenceBundle["verdict"]["status"];
      reasonCode?: EvidenceBundle["verdict"]["reason_code"];
      summary: string;
      verificationResults: VerificationResultInput[];
      scopePassed: boolean;
      forbiddenViolations: string[];
      modifiedFiles: string[];
      /** 本任务是否修改过测试文件（写入 Evidence 供核销人预警复核） */
      testsModified?: boolean;
      /** TASK-P0.4: 测试完整性快照与基线重跑结果 */
      testIntegrity?: TestIntegrityEvidence;
      manualConfirmationRecord?: ManualConfirmationRecord;
      /**
       * TASK-W.4：运行时降级后 Evidence 记录实际控制模式。
       * TASK-W.5c-ii：扩三值（`SANDBOX_ENFORCED` 属受控档位，如实记档）。
       */
      workerControlMode?:
        "GATEWAY_ENFORCED" | "SANDBOX_ENFORCED" | "UNCONTROLLED_EXTERNAL";
      /** TASK-J.18d：墓地检查可用性 */
      graveyardCheck?: "snapshot" | "unavailable";
      /** P1.81: real T/I stage obligations (red/green sha + exit codes), signed in bundle. */
      obligations?: EvidenceBundle["obligations"];
    },
    costMonitor?: CostMonitor,
    worktreePath?: string,
  ): Promise<EvidenceBundle> {
    const evidenceId = `evi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const totals = costMonitor?.getTotals();
    const headSha = worktreePath
      ? this.syncGit(worktreePath, ["rev-parse", "HEAD"]) || "unknown"
      : "unknown";
    // 防篡改指纹：HEAD + porcelain 状态 + 变更文件内容哈希。
    // 合并前会重算比对；用户在 Evidence 生成后偷改 Worktree 必然导致指纹不符。
    const fingerprint = worktreePath
      ? await computeWorktreeFingerprint(worktreePath)
      : createHash("sha256").update("no-worktree").digest("hex");
    // TASK-P1.22：commitWorktree 之后工作树已干净，`git diff HEAD` 会得到空差分
    // 与空内容指纹。改按 base_commit_sha..task_commit_sha 取数，与
    // collectGitRangeFacts 同口径（--numstat / --no-color --no-ext-diff）。
    const baseSha =
      this.syncGit(this.repoRoot, [
        "rev-parse",
        contract.authorization.git.base_branch,
      ]) || "unknown";
    let patch = "";
    let diffStat = "";
    let rangeFiles: Array<{
      path: string;
      additions: number;
      deletions: number;
      binary: boolean;
    }> | null = null;
    if (worktreePath) {
      const range = await collectRangeFactsForEvidence(
        this.repoRoot,
        worktreePath,
        baseSha,
        headSha,
      );
      if (range) {
        patch = range.patch;
        diffStat = range.diff_stat;
        rangeFiles = filesChangedFromRangeFacts(range);
      }
    }

    // TASK-W.5c-ii：如实记三值档位。
    // TASK-W.5c-iii：**记实不记名**——声明 `SANDBOX_ENFORCED` 只是「声称」，
    // 证据只认执行面实况：本轮派工没带 `SandboxWitness`（即没走 runInSandbox）
    // 就降记为 `UNCONTROLLED_EXTERNAL`，不允许「标了沙箱档」本身充当受控证据。
    // TASK-P0.1：同一个值既写入证据、也传给 deriveCanMerge（失败关闭）。
    // TASK-P0.3a：对接见证有效性深度判定（挂载工作树对齐、via=exit 等）。
    const rawWitness = this.sandboxWitnesses.get(contract.contract_id);
    const evidenceControlMode = resolveEvidenceControlMode(
      input.workerControlMode ?? contract.worker_spec.control_mode,
      rawWitness,
    );

    // TASK-P1.4: 收集合同全部凭据并对 Evidence 文本内容脱敏
    const allEvidenceSecrets = Array.from(
      new Set([
        ...collectAllContractSecrets({
          permissions: contract.authorization.execution_permissions,
          worktreeRoot: worktreePath ?? this.repoRoot,
        }),
        ...(getActiveVault()?.currentValues() ?? []),
      ]),
    );

    const safeSummary = input.summary
      ? redactSensitiveText(input.summary, allEvidenceSecrets).text
      : input.summary;

    // TASK-P0.1a P01A-P5: 自动补齐 test_integrity 与基线真实重跑记录区分性加固
    // 当未显式提供 testIntegrity 且属于受控模式时，生成显式带占位标识的默认结构；
    // 若 testsModified 为 true 却未提供 testIntegrity 证据，说明测试被改动但未做完整性审计，拒绝判定通过（fail-closed 拦截）
    const effectiveTestIntegrity: TestIntegrityEvidence | undefined =
      input.testIntegrity !== undefined
        ? input.testIntegrity
        : input.workerControlMode === "GATEWAY_ENFORCED" ||
            input.workerControlMode === "SANDBOX_ENFORCED"
          ? {
              tests_modified: input.testsModified ?? false,
              test_asset_manifest_digest: undefined,
              modified_test_configs: [],
              restored_fixtures_and_helpers: [],
              unregistered_test_assets: [],
              allow_test_config_mutation: false,
              modified_existing_tests: input.testsModified
                ? input.modifiedFiles.filter(
                    (p) =>
                      p.includes("test") ||
                      p.includes("spec") ||
                      p.startsWith("tests/"),
                  ).length > 0
                  ? input.modifiedFiles.filter(
                      (p) =>
                        p.includes("test") ||
                        p.includes("spec") ||
                        p.startsWith("tests/"),
                    )
                  : ["tests/modified_without_evidence"]
                : [],
              deleted_existing_tests: [],
              added_tests: [],
              exemption: false,
              baseline_rerun_triggered: false,
              baseline_rerun_passed: !(input.testsModified ?? false),
              ...(input.testsModified
                ? {
                    failure_code: "E_TEST_BASELINE_REGRESSION" as const,
                    failure_reason:
                      "tests_modified_without_test_integrity_evaluation",
                  }
                : {
                    failure_reason: "placeholder:unmodified_tests_default",
                  }),
              restored_paths: [],
              weakened_tests: [],
            }
          : undefined;

    const bundle: EvidenceBundle = {
      evidence_id: evidenceId,
      contract_id: contract.contract_id,
      // TASK-P0.1：新证据必填合同版本；merger 合并时按当前合同版本重新比对
      contract_revision: contract.contract_revision,
      generated_at: new Date().toISOString(),
      worker_control_mode: evidenceControlMode,
      // TASK-P0.3a & TASK-P1.4：采集沙箱见证原子落盘进 Evidence
      // TASK-P1.50 / E1：若有 MODEL_GATEWAY 快照则合并（无凭据/无正文）
      ...(rawWitness !== undefined
        ? {
            sandbox_witness: enrichSandboxWitnessWithModelGateway(
              rawWitness,
              this.modelGatewayWitnessSnapshot,
            ),
          }
        : {}),
      ...(rawWitness?.session_id !== undefined
        ? { worker_session_id: rawWitness.session_id }
        : {}),
      usage:
        totals && totals.totalTokens > 0
          ? {
              input_tokens: totals.inputTokens,
              output_tokens: totals.outputTokens,
              currency: totals.currency,
              pricing_version:
                contract.authorization.cost_limits.pricing_version,
              accounting_mode: "ESTIMATED",
              estimated_cost_minor_units: totals.totalCostMinorUnits,
              limit_reached: totals.tripped,
              cumulative_cost_minor_units: totals.totalCostMinorUnits,
            }
          : {
              currency: contract.authorization.cost_limits.currency,
              pricing_version:
                contract.authorization.cost_limits.pricing_version,
              accounting_mode: "UNAVAILABLE",
              limit_reached: costMonitor?.isTripped() ?? false,
            },
      worktree_snapshot: {
        head_sha: headSha,
        snapshot_fingerprint: fingerprint,
        captured_at: new Date().toISOString(),
      },
      verdict: {
        status: input.status,
        // §9.2：can_merge 必须等于完整合并门禁的派生结果，统一走 deriveCanMerge
        can_merge: deriveCanMerge({
          status: input.status,
          scopePassed: input.scopePassed,
          budgetExhausted: costMonitor?.isTripped() ?? false,
          forbiddenViolationCount: input.forbiddenViolations.length,
          manualConfirmationDeclared:
            contract.verification_spec.manual_confirmation !== undefined,
          manualConfirmationRecord: input.manualConfirmationRecord,
          // TASK-P0.1：控制模式与合同版本进入派生门（缺失 / 不受控即 false）
          workerControlMode: evidenceControlMode,
          contractRevision: contract.contract_revision,
          contractId: contract.contract_id,
          // TASK-P0.3a：沙箱见证与工作树路径进入派生门（SANDBOX_ENFORCED 必须有效）
          sandboxWitness: rawWitness,
          worktreeRoot: worktreePath,
          // TASK-P0.4: 测试完整性快照
          // TASK-P0.4 & TASK-P0.1a: 测试完整性快照（受控模式下区分占位与真实重跑）
          testIntegrity: effectiveTestIntegrity,
        }),
        summary: safeSummary,
        ...(input.reasonCode === undefined
          ? {}
          : { reason_code: input.reasonCode }),
        verification_retry_count: input.verificationResults.filter(
          (r) => !r.passed,
        ).length,
      },
      scope_audit: {
        passed: input.scopePassed,
        files_changed:
          rangeFiles ??
          input.modifiedFiles.map((p) => ({
            path: p,
            additions: 0,
            deletions: 0,
            binary: false,
          })),
        forbidden_violations: input.forbiddenViolations,
        budget_exhausted: costMonitor?.isTripped() ?? false,
        ...(input.graveyardCheck === undefined
          ? {}
          : { graveyard_check: input.graveyardCheck }),
      },
      verification_results: input.verificationResults
        .slice(-MAX_EVIDENCE_VERIFICATION_RESULTS)
        .map((r) => {
          const safeStdout = redactSensitiveText(
            r.stdout,
            allEvidenceSecrets,
          ).text;
          const safeStderr = redactSensitiveText(
            r.stderr,
            allEvidenceSecrets,
          ).text;
          // TASK-P1.70（F5）：子进程条目写 executable/args；合成条目无形状字段则不写。
          const shapeFields =
            r.executable !== undefined
              ? {
                  executable: r.executable,
                  args: (r.args ?? []).map(
                    (a) => redactSensitiveText(a, allEvidenceSecrets).text,
                  ),
                }
              : {};
          return {
            command_alias: r.alias,
            exit_code: r.exitCode,
            stdout_tail: safeStdout.slice(-MAX_EVIDENCE_TAIL_CHARS),
            stderr_tail: safeStderr.slice(-MAX_EVIDENCE_TAIL_CHARS),
            duration_ms: r.durationMs,
            passed: r.passed,
            ...shapeFields,
          };
        }),
      // TASK-P1.70（F5）：合同命令绑定——盘上批准清单 vs 执行期内存清单（注入不落盘，
      // transition 重读盘后 save 只改生命周期，故 store.get 仍是批准时形状）。
      command_binding: (() => {
        const normalize = (
          commands: SoftwareContract["verification_spec"]["commands"],
        ) =>
          [...commands]
            .map((c) => ({
              alias: c.alias,
              executable: c.executable,
              args: c.args.map(
                (a) => redactSensitiveText(a, allEvidenceSecrets).text,
              ),
            }))
            .sort((a, b) => a.alias.localeCompare(b.alias));
        const approvedOnDisk =
          this.store.get(contract.contract_id)?.verification_spec.commands ??
          contract.verification_spec.commands;
        return {
          approved_commands_canonical: canonicalizeJson(
            normalize(approvedOnDisk),
          ),
          executed_commands_canonical: canonicalizeJson(
            normalize(contract.verification_spec.commands),
          ),
        };
      })(),
      tests_modified: input.testsModified ?? false,
      ...(input.obligations === undefined || input.obligations.length === 0
        ? {}
        : { obligations: input.obligations }),
      // TASK-P0.2a & TASK-P0.1a: 受控执行落盘必须含完整 test_integrity 记录（区分占位与真实重跑）
      ...(effectiveTestIntegrity !== undefined
        ? { test_integrity: effectiveTestIntegrity }
        : {}),
      ...(input.manualConfirmationRecord === undefined
        ? {}
        : { manual_confirmation: input.manualConfirmationRecord }),
      git_info: {
        base_commit_sha: baseSha,
        task_commit_sha: headSha,
        diff_stat: diffStat,
        patch_fingerprint: createHash("sha256").update(patch).digest("hex"),
      },
    };

    // TASK-P1.2: RFC 8785 规范化与 Ed25519 签名生成
    const sigRecord = signEvidencePayload(bundle, { repoRoot: this.repoRoot });
    bundle.signature = sigRecord;

    const validated = evidenceBundleSchema.parse(clampEvidenceSize(bundle));
    const evidenceDir = path.join(this.repoRoot, ".stagent", "evidence");
    fs.mkdirSync(evidenceDir, { recursive: true });
    const jsonPath = path.join(
      evidenceDir,
      `${contract.contract_id}-${validated.evidence_id}.json`,
    );
    writeStateFile(jsonPath, validated);

    // TASK-P1.2: 同步写入独立 .sig 签名凭据文件（放置于 .stagent/signatures 目录以防干扰通用快照列举）
    const sigDir = path.join(this.repoRoot, ".stagent", "signatures");
    fs.mkdirSync(sigDir, { recursive: true });
    const sigPath = path.join(
      sigDir,
      `${contract.contract_id}-${validated.evidence_id}.sig`,
    );
    fs.writeFileSync(sigPath, JSON.stringify(sigRecord, null, 2), "utf8");

    return validated;
  }

  private syncGit(cwd: string, args: string[]): string | null {
    try {
      return execFileSync("git", args, { cwd, encoding: "utf-8" }).trim();
    } catch {
      return null;
    }
  }
  /** TASK-L.4：带运行期收窄的网关（供两段式 / 集成测） */
  buildRuntimeWithOverlay(
    contract: SoftwareContract,
    phaseOverlay?: PhaseOverlay,
    signal?: AbortSignal,
  ): {
    gateway: ScopedWorktreeGateway;
    costMonitor: CostMonitor;
    loopGuard: LoopGuard;
    worktreePath: string;
    interceptor: RuntimeInterceptor;
  } {
    return this.buildRuntime(contract, signal, phaseOverlay);
  }

  /**
   * TASK-L.4：两段式施工（先红后绿）。无未豁免义务时退化为单段。
   * 编排细节见 daemon/pipeline/two-phase-runner.ts。
   * 生产入口：`runWorker` 在存在未豁免义务时调用本方法并经 Registry 派工工厂组装 hooks。
   */
  async runTwoPhase(
    contractId: string,
    hooks: TwoPhaseHooks,
    signal?: AbortSignal,
  ): Promise<TwoPhaseResult> {
    const current = this.store.get(contractId);
    if (!current) throw new Error(`Contract not found: ${contractId}`);
    return runTwoPhaseConstruction(
      {
        contract: current,
        repoRoot: this.repoRoot,
        buildGateway: (overlay) => {
          const { gateway } = this.buildRuntime(current, signal, overlay);
          return gateway;
        },
        commitRedSha: async (gateway) => {
          const wt = gateway.getWorktreeRoot();
          await this.commitWorktree(wt, contractId);
          return this.syncGit(wt, ["rev-parse", "HEAD"]) ?? "unknown";
        },
        transitionPendingResume: (reason, detail) => {
          try {
            this.store.transition({
              contractId,
              lifecycleState: "PENDING_RESUME",
            });
          } catch (err) {
            // 状态机若拒绝直接跳转，仍写入 suspension.json（runner 已写）
            void err;
            void reason;
            void detail;
          }
        },
      },
      hooks,
    );
  }
}

/** 单条验证命令在 Evidence 中保留的日志尾巴字符数 */
export const MAX_EVIDENCE_TAIL_CHARS = 2_000;
/** Evidence 最多保留的验证命令条数（防止狂暴命令把日志灌进存证） */
export const MAX_EVIDENCE_VERIFICATION_RESULTS = 20;
/** Evidence JSON 硬上限：超过则逐级收缩日志尾巴，绝不把几十兆文本塞进存证 */
export const MAX_EVIDENCE_JSON_BYTES = 512 * 1024;

/** 收缩 Evidence 体积直至低于硬上限（保底 200 字符尾巴） */
function clampEvidenceSize(bundle: EvidenceBundle): EvidenceBundle {
  const sizeOf = (b: EvidenceBundle): number =>
    Buffer.byteLength(JSON.stringify(b), "utf-8");

  let tail = MAX_EVIDENCE_TAIL_CHARS;
  let current = bundle;
  while (sizeOf(current) > MAX_EVIDENCE_JSON_BYTES && tail > 200) {
    tail = Math.max(200, Math.floor(tail / 2));
    current = {
      ...current,
      verification_results: current.verification_results.map((r) => ({
        ...r,
        stdout_tail: r.stdout_tail.slice(-tail),
        stderr_tail: r.stderr_tail.slice(-tail),
      })),
    };
  }
  return current;
}

/** 解析 git status --porcelain 输出为相对路径列表（含重命名目标路径） */
function parsePorcelainPaths(stdout: string): string[] {
  return stdout
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => {
      // 保留行首空格：` M styles.css` 的 slice(3) 才是 styles.css，而非 tyles.css
      if (line.length < 4) return "";
      let p = line.slice(3);
      const arrow = p.indexOf(" -> ");
      if (arrow >= 0) p = p.slice(arrow + 4);
      return p.replace(/^"|"$/g, "").replace(/\/$/, "");
    })
    .filter((p) => p !== "");
}

/** TASK-P1.22：先在宿主根、失败再在工作树用同一组命令取 base..task。 */
async function collectRangeFactsForEvidence(
  repoRoot: string,
  worktreePath: string,
  baseSha: string,
  taskSha: string,
) {
  const primary = await collectGitRangeFacts(repoRoot, baseSha, taskSha);
  if (primary) return primary;
  if (worktreePath === repoRoot) return null;
  return collectGitRangeFacts(worktreePath, baseSha, taskSha);
}

/** 用 collectGitRangeFacts 的 --numstat / --name-only 填 scope_audit.files_changed。 */
function filesChangedFromRangeFacts(facts: {
  changed_files: string[];
  diff_stat: string;
}): Array<{
  path: string;
  additions: number;
  deletions: number;
  binary: boolean;
}> {
  const byPath = new Map<
    string,
    { path: string; additions: number; deletions: number; binary: boolean }
  >();
  for (const line of facts.diff_stat.split(/\r?\n/)) {
    if (line === "") continue;
    const tab = line.indexOf("\t");
    const tab2 = tab === -1 ? -1 : line.indexOf("\t", tab + 1);
    if (tab === -1 || tab2 === -1) continue;
    const add = line.slice(0, tab);
    const del = line.slice(tab + 1, tab2);
    const filePath = line.slice(tab2 + 1);
    if (filePath === "") continue;
    const binary = add === "-" || del === "-";
    byPath.set(filePath, {
      path: filePath,
      additions: binary ? 0 : Number.parseInt(add, 10) || 0,
      deletions: binary ? 0 : Number.parseInt(del, 10) || 0,
      binary,
    });
  }
  const rows: Array<{
    path: string;
    additions: number;
    deletions: number;
    binary: boolean;
  }> = [];
  const seen = new Set<string>();
  for (const filePath of facts.changed_files) {
    const rec = byPath.get(filePath);
    rows.push(
      rec ?? { path: filePath, additions: 0, deletions: 0, binary: false },
    );
    seen.add(filePath);
  }
  const leftover = [...byPath.values()].filter((rec) => !seen.has(rec.path));
  leftover.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  rows.push(...leftover);
  return rows;
}

/** TASK-P1.36：沙箱档占位/网关宿主客户端的报错码（调用即抛，绝不发出任何请求）。 */
export const E_SANDBOX_MODEL_CLIENT_PLACEHOLDER =
  "E_SANDBOX_MODEL_CLIENT_PLACEHOLDER" as const;

/**
 * TASK-P1.50：把 MODEL_GATEWAY 见证快照合并进 sandbox_witness（E1）。
 * 不写入请求/响应体与凭据；旧见证无网关字段时保持原样。
 *
 * 注：`daemon/worker/sandbox/container-host.ts` 的运行时 `SandboxWitness` 接口
 * 与 `sandboxWitness()` 产出点本卡未改（不在 writable 列表）；本函数在编排器
 * Evidence 装配前做字段合并，配合 `evidence.schema.ts` 扩展。
 */
export function enrichSandboxWitnessWithModelGateway<T extends object>(
  witness: T | undefined,
  snapshot: ModelGatewayWitnessSnapshot | undefined,
): T | (T & ModelGatewayWitnessSnapshot) | undefined {
  if (witness === undefined) return undefined;
  if (snapshot === undefined) return witness;
  return {
    ...witness,
    egress_via: snapshot.egress_via,
    network_policy: snapshot.network_policy,
    network_mode_effective: snapshot.network_mode_effective,
    gateway_address: snapshot.gateway_address,
    allowed_targets: [...snapshot.allowed_targets],
    egress_allow_count: snapshot.egress_allow_count,
    egress_deny_count: snapshot.egress_deny_count,
  };
}

/**
 * TASK-P1.50（替换 P1.36 占位）：`SANDBOX_ENFORCED` 的宿主侧 MODEL_GATEWAY 客户端。
 *
 * 模型调用仍应发生在容器内、经 G2 宿主代理；宿主侧 `generateChanges` 继续失败关闭
 *（不发请求、不降级托管模型）。错误码保持 `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`
 * 以兼容既有断言；语义升级为网关口径。
 */
export function createSandboxModelGatewayClient(
  adapterId: string,
): WorkerModelClient {
  return {
    generateChanges: async () => {
      const error = new Error(
        `适配器 ${adapterId} 登记为 SANDBOX_ENFORCED；宿主侧不直接调模型。容器内经 MODEL_GATEWAY（G2）访问上游；宿主侧客户端仍失败关闭（不降级托管模型、不把凭据送进容器）`,
      ) as Error & { code: string };
      error.code = E_SANDBOX_MODEL_CLIENT_PLACEHOLDER;
      throw error;
    },
  };
}

/**
 * @deprecated TASK-P1.50：请用 `createSandboxModelGatewayClient`。保留别名以免外部测试断裂。
 */
export function createSandboxModelClientPlaceholder(
  adapterId: string,
): WorkerModelClient {
  return createSandboxModelGatewayClient(adapterId);
}
