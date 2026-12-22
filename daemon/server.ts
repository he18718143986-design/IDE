import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { WebSocketServer, WebSocket } from "ws";
import { findAvailablePort, PortFinderOptions } from "./core/port-finder";
import {
  acquirePidLock,
  releasePidLock,
  readPidLock,
  PidLockInfo,
  PidLockError,
} from "./core/pid-lock";
import {
  createFrame,
  chunkWorkerLog,
  isClientToServerAllowed,
  isIpcFrame,
  MAX_FRAME_BYTES,
  WS_CLOSE_UNAUTHORIZED,
  type AuthPayload,
  type DemoPreviewStatusPayload,
  type RealPlaytestStatusPayload,
  type IpcFrame,
  type IpcFrameType,
} from "../src/lib/ipc/frames";
import {
  DEMO_ORIGIN_FORBIDDEN,
  isDemoPreviewOrigin,
} from "../src/lib/ipc/demo-origin";
import {
  isRealPreviewOrigin,
  REAL_ORIGIN_FORBIDDEN,
} from "../src/lib/ipc/real-preview-origin";
import {
  resolveConsolePublicDir,
  tryServeConsoleStatic,
} from "./console/static-host";

import {
  createDemoPreviewServer,
  type DemoPreviewServer,
  type DemoPreviewServerOptions,
} from "./supervisor/demo/preview-server";
import {
  assertDemoConfirmedForWrite,
  buildMinimalPrototypeDemo,
  confirmDemoPrototype,
  readDemoConfirm,
  writePrototype,
} from "./supervisor/demo/prototypes";
import {
  evaluateLatestDemoGate,
  evaluateSnapshotDemoGate,
  type DemoSignGateDecision,
} from "./supervisor/demo/signing-gate";
import {
  evaluateSchemeAcceptanceQuality,
  hasQualifiedSchemeAcceptance,
  SCHEME_ACCEPTANCE_EMPTY_MESSAGE,
  WEAK_ACCEPTANCE_MESSAGE,
} from "../src/lib/journey/scheme-draft";
import {
  readSchemeSnapshot,
  writeSchemeSnapshot,
  schemeBindingFromSnapshot,
  SchemeSnapshotConflictError,
  parseSourceTurnRefs,
  sealFrozenQuotes,
  parseTrustTier,
  parseShownPlainTextSha256,
  collectItemQuoteBacklinks,
  evaluateSchemeItemBacklinks,
  FROZEN_QUOTE_MAX_CHARS,
  type FrozenQuotes,
  type FrozenQuotesFailureReason,
  type TrustTier,
} from "./pipeline/scheme-snapshot-store";
import {
  computeTurnTextSha256,
  readTranscript,
} from "./supervisor/intent-compiler/transcript-store";
import { explainLine, TraceBrokenError, E_TRACE_BROKEN } from "./trace/why";
import { loadModulesForRepo } from "./knowledge/modules-store";
import { impactClosure } from "../src/lib/knowledge/impact-closure";
import { ReleaseManager, listReleaseRecords } from "./release/release-manager";
import { ReleaseInvariantError } from "../src/lib/release/release";
import {
  loadOrInitLedgerState,
  markSchemeDraftFrozenCas,
} from "./supervisor/intent-compiler/scheme-ledger-store";
import {
  assertContractScopeAllowed,
  WritableScopePolicyError,
} from "./supervisor/scope-gate";
import {
  assertScopePlanFreshForFreeze,
  assertSignedContractMatchesSnapshot,
  preflightScopePlan,
  SchemeSnapshotMismatchError,
  ScopeInvariantBrokenError,
  ScopePlanDriftError,
} from "./supervisor/scope-preflight";
import { recordConfirmAuthorizations } from "./supervisor/authorization-allowlist-store";
import type { ScopePlan } from "../src/lib/journey/scope-plan";
import {
  createRealPreviewServer,
  writeRealPlaytestStub,
  type RealPreviewServer,
} from "./supervisor/preview/real-preview-server";
import {
  findStaticPreviewRoot,
  NO_PREVIEW_PLAIN_MESSAGE,
  pickPreviewCommand,
  startAppPreview,
  stopAppPreview,
  waitReady,
  type AppPreviewHandle,
} from "./supervisor/preview/app-runner";
import { REAL_PREVIEW_PORT_RANGE } from "./supervisor/preview/types";
import {
  createSessionToken,
  clearSessionToken,
  verifySessionToken,
  isLocalOrigin,
  isLocalHostAuthority,
} from "./core/session-token";
import {
  isRecentProjectPath,
  readRecentProjects,
  recordRecentProject,
} from "./core/recent-projects";
import {
  buildWorkspaceLaunchUrl,
  ensureWorkspaceSession,
} from "./core/open-workspace";
import { pickFolderMacOS } from "./desktop/macos-folder-picker";
import { createEmptyProject } from "./desktop/create-empty-project";
import {
  appendClientTrace,
  appendDaemonLog,
  appendJourneyTurn,
  appendWorkerTerminalLog,
  newRequestId,
  readJourneyTurns,
} from "./core/debug-log";
import { SupervisorSessionManager } from "./supervisor/session-manager";
import { SUPERVISOR_SESSION_SCHEMA_VERSION } from "./supervisor/types";

import {
  createIntentCompilerHost,
  IntentCompilerHost,
  type IntentCompilerModelClient,
  type CompilerLoopStats,
} from "./supervisor/intent-compiler/host";
import { createOpenAiCompilerClient } from "./supervisor/intent-compiler/openai-compiler-client";

import {
  recoverDaemonState,
  type RecoveryReport,
} from "./recovery/crash-recovery";
import {
  clearGatewayViolation,
  loadCurrentGatewayViolation,
} from "./guard/gateway-violation-store";
import { projectDeliveryState } from "../src/lib/state/delivery-state";
import { ContractOrchestrator } from "./pipeline/orchestrator";
import { IllegalContractTransitionError } from "./pipeline/contract-store";
import { TaskGraphEngine, TargetMigrationError } from "./graph/graph-engine";
import { collectWorktreeEvidence } from "./graph/evidence-collector";
import type {
  IlluminationInput,
  VerificationCommandResult,
} from "./graph/illumination-verifier";
import {
  E_COMMAND_NOT_RESOLVED,
  E_COMMAND_SPAWN_FAILED,
} from "./graph/illumination-verifier";
import {
  ensureAllowedCommand,
  resolveStagentCli,
  resolvedCommandString,
} from "./cli-host/resolve-stagent-cli";
import { buildVerifyCommandLogDetail } from "./graph/verify-command-snippet";
import type { SupervisorProposalV1 } from "../src/lib/graph/task-graph";
import { RequirementsStore } from "./supervisor/specs/requirements-store";
import { orchestrateJourney } from "./supervisor/journey/orchestrate";
import { buildJourneyLiveIncidentContext } from "../src/lib/journey/live-incident-context";
import { findTarget, loadReleaseTargets } from "./release/targets-store";
import { handlePlaytestEvidenceRequest } from "./playtest/evidence";
import { handleReferenceSnapshotsRequest } from "./playtest/reference-snapshots";
import { evaluatePlaytestGuard } from "./supervisor/preview/playtest-guard";
import {
  exportRedactedRecordsZip,
  cleanupProjectRecords,
} from "./pipeline/records-export-cleanup";
import {
  buildTimeoutFallbackReport,
  runDisputeSelfCheck,
} from "./supervisor/dispute";
import {
  DisputeTimeoutError,
  DISPUTE_TIMEOUT_MS,
  E_DISPUTE_TIMEOUT,
  type DisputeReport,
} from "./supervisor/dispute/types";
import {
  appendSurfaceLog,
  buildSurfaceLogEntries,
  parseSurfacePresentationRequest,
  surfacePhaseConflict,
} from "./supervisor/dispute/surface-log";
import { recordUserDisputeAttribution } from "./supervisor/dispute/attribution-wiring";
import {
  collectSealFact,
  extractKeywords,
  SpecFactSourceImpl,
} from "./supervisor/dispute/evidence-triad";
import {
  loadEvidenceSnapshot,
  loadLatestEvidenceSnapshot,
  recoverAndCompensateMergeArchives,
  squashMerge,
  TargetBranchAdvancedError,
  type RecoverAndCompensateMergeArchivesResult,
} from "./pipeline/merger";
import { pruneArchiveRetryQueue } from "./pipeline/records-archive";
import { getDefaultWitnessNonceStore } from "./pipeline/sandbox-witness-nonce";
import {
  dispatchNonceProbe,
  isNonceProbePath,
} from "./pipeline/sandbox-witness-nonce-http";
import {
  isContractLockResource,
  setContractLockLeaseObserver,
} from "./core/contract-mutex";
import { killProcessTree } from "./runner/process-tree";
import { runCommand, E_UNAUTHORIZED_COMMAND } from "./runner/command-runner";
import {
  addProtectionEntry,
  closeRound,
  decideApproval,
  drainProtectionRequests,
  ensureRoundStarted,
  loadProtectionList,
  loadRoundState,
  protectionMode,
  recommendProtections,
  removeProtectionEntry,
} from "./protection/protection-list";
import {
  clearCheckpoint,
  ensureCheckpoint,
  getCheckpoint,
  undoLatestCheckpoint,
} from "./protection/auto-checkpoint";
import {
  softwareContractSchema,
  applyContractScopeChange,
  ScopeChangeForbiddenError,
} from "../src/lib/contract.schema";
import { DeadlockResilience } from "./state/deadlock-resilience";
import { handleContractRoutes } from "./http/contract-routes";
import { handleRfiRoutes } from "./rfi/rfi-routes";
import {
  loadPresentationSnapshot,
  persistPresentation,
} from "./state/presentation-store";
import {
  projectContract,
  readLatestEvidenceSignal,
  readArchiveSignal,
  toStateChangedPayload,
  type DaemonRuntimeSignals,
} from "./state/presentation-projector";
import { SessionSeqTracker } from "./state/session-seq";
import type { SoftwareContract } from "../src/lib/contract.schema";
import type { EvidenceBundle } from "../src/lib/evidence.schema";
import { WorktreeWatcher } from "./watcher/fs-watcher";
import { EvidenceInvalidationEngine } from "./watcher/invalidation-engine";
import { buildDependencyGraph, getOrCreateRepoGraph } from "./arch/graph";
import { readDiffFiles } from "./diff/diff-files";
import { launchEditor } from "./editor/launcher";
import {
  getModelSettings,
  getRuntimeKey,
  setRuntimeKey,
} from "./worker/key-store";
// TASK-W.6：daemon 启动 / 项目打开时装配默认受控 Worker 注册表
import {
  createDefaultWorkerRegistry,
  workerModelGatewayDockerOptions,
  type WorkerModelGatewayConfig,
} from "./worker/default-worker-registry";
import type { AdapterRegistry } from "./worker/adapter-registry";
import {
  E_PROBE_EXECUTOR_UNIMPLEMENTED,
  E_PROBE_REPORT_WORDING,
  E_PROBE_SANDBOX_UNAVAILABLE,
  E_WORKER_BUILTIN_LOCKED,
  E_WORKER_DUPLICATED,
  E_WORKER_NOT_FOUND,
  E_WORKER_PROMOTION_REFUSED,
  WorkerRegistrationError,
} from "./worker/verify/worker-registration";
import {
  WorkerRegistrationService,
  createWorkerRuntimeContainerHost,
} from "./worker/verify/worker-registration-service";
import {
  createVault,
  getActiveVault,
  setActiveVault,
  VaultError,
  type Vault,
} from "./vault";
import { readPlan, writePlan } from "./project/plan-store";
import {
  readDesignDependencySurprise,
  clearDesignDependencySurprise,
} from "./supervisor/design/design-dependency-surprise";
import { synthesizeSchemeFromPlan } from "./supervisor/design/scheme-from-plan";
import { readSchemeLedger } from "./supervisor/intent-compiler/scheme-ledger-store";
import { projectSchemeAcceptance } from "./supervisor/intent-compiler/acceptance-projection";
import { projectSchemeMidpane } from "./supervisor/intent-compiler/scheme-midpane-projection";
import {
  applyContractStubTerminal,
  findInFlightContract,
  stubIdFromContract,
  triggerRedecomposeIfNeeded,
} from "./project/contract-sequence";
import { nextStub } from "../src/lib/project/next-stub";

import { applyPlanPatch, type PlanPatch } from "../src/lib/project/plan-patch";
import type { RepoFacts } from "../src/lib/project/project-plan";
import { decompose, type ReadyPabView } from "./supervisor/decomposer";
import {
  ensureFullReadyPab,
  ensureMinimalReadyPab,
  loadSealedLedgerSchemeForMinimalPab,
  resolvePabForDecompose,
} from "./supervisor/pab/minimal-ready-pab";
import {
  httpStatusForErrorCode,
  plainMessageForErrorCode,
} from "../src/lib/error-codes";
import { ChatSessionManager } from "./chat/session-manager";
import {
  decideWrite,
  listRepoTreePaths,
  readFileFor,
  recordViolation,
  type FileAccessContext,
} from "./editor/worktree-files";
import { deleteRepoPath } from "./editor/repo-delete";
import {
  createRepoPath,
  renameRepoPath,
  revealRepoPath,
} from "./editor/repo-fs-ops";
import {
  assertSafeContractId,
  getWorktreePath,
  execGit,
  ensureTaskWorktree,
  DirtyWorktreeConfirmationRequiredError,
  WorktreeError,
} from "./git/worktree-manager";
import { ensureGitInit, inspectGitRepo } from "./git/ensure-git-repo";
import type { ChatAdapter } from "./chat/types";
import { BaselineChatAdapter } from "./chat/baseline-adapter";
import { McpHttpServer } from "./mcp/http-server";
import { DockerContainerHost } from "./worker/cli-host/docker-container-host";
import { setVerificationContainerHost } from "./worker/sandbox/verification-container-runner";
import type { ContainerHostPort } from "./worker/sandbox/container-host";
import { DemoChatAdapter } from "./chat/demo-adapter";
import {
  CLAUDE_CODE_VERIFIED_ON,
  ClaudeCodeAdapter,
  type ClaudeCodeAdapterOptions,
} from "./worker/cli-host/claude-code-adapter";
import {
  E_MODEL_GATEWAY_CHILD_EXITED,
  ModelGatewayChildHost,
  type ModelGatewayChildExitInfo,
  type ModelGatewayChildHostOptions,
  type ModelGatewayChildState,
  type ModelGatewayChildUpstream,
} from "./worker/cli-host/model-gateway-child-host";
import type { ScopedWorktreeGateway } from "./mcp/gateway";
import {
  generateContractDraft,
  type DraftEnrichment,
} from "./supervisor/draft-generator";
import {
  SupervisorBudgetLedger,
  SUPERVISOR_BUDGET_ERROR_CODE,
} from "./supervisor/budget";
import { EnrichError } from "./supervisor/enrich-openai";
import type { SupervisorMessage } from "./supervisor/types";
import {
  acceptBaselineAsReference,
  getLatestBaseline,
  runProgressiveBaselineScan,
  writeBaselineArchive,
  newBaselineScanId,
  SCAN_PROGRESS_COPY,
  type BaselineArchive,
} from "./baseline";

/**
 * TASK-P1.10（GAP-P19-02）：启动持久化自愈与 GC 的留痕报告。
 * 独立于 RecoveryReport（不改其结构）；任一步失败只记入 errors，不阻止 Daemon 启动。
 */
export interface PersistenceRecoveryReport {
  phase: "startup" | "interval";
  ran_at: string;
  /** 归档补偿 Outbox 自愈（仅启动阶段执行；定时阶段为 null） */
  archiveSelfHealing: RecoverAndCompensateMergeArchivesResult | null;
  archiveRetryGc: {
    prunedCount: number;
    remainingCount: number;
    prunedContractIds: string[];
  } | null;
  nonceGc: {
    prunedCount: number;
    remainingCount: number;
    prunedNonces: string[];
  } | null;
  /** 实际被 GC 的 Nonce 目录（TASK-P1.12：优先绑定 Daemon 权威 repoRoot，消除 process.cwd() 漂移） */
  nonceStorageDir: string | null;
  errors: string[];
}

/** TASK-P1.10：定时 GC 默认间隔（6 小时）；0 关闭定时 GC，仅保留启动清理 */
export const DEFAULT_PERSISTENCE_GC_INTERVAL_MS = 6 * 60 * 60 * 1000;

export interface DaemonServerOptions extends PortFinderOptions {
  repoRoot: string;
  version?: string;
  autoShutdownSignals?: boolean;
  /** 启动取得 PID 锁后自动执行崩溃自愈扫描（TASK-A.6），默认开启 */
  enableCrashRecovery?: boolean;
  /**
   * TASK-P1.10：持久化定时 GC 间隔毫秒（Nonce 与归档 Outbox）。默认 6h；0 关闭定时 GC。
   * 仅在 enableCrashRecovery 为真时生效（与启动自愈同一开关）。
   */
  persistenceGcIntervalMs?: number;
  /** WebSocket 客户端首帧 AUTH 的超时毫秒数，超时未鉴权以 4401 断开（默认 5000） */
  authTimeoutMs?: number;
  /** 连接速率限制（TASK-D.1 G-12 防 DoS）：单 IP 在窗口内允许的新建连接数（默认 30） */
  maxConnectionsPerWindow?: number;
  /** 连接速率限制窗口毫秒数（默认 10_000） */
  connectionWindowMs?: number;
  /** 同时在线的最大 WS 客户端数（默认 64） */
  maxClients?: number;
  /** 右栏会话适配器（TASK-C.6）；缺省为 保底 + 演示 */
  chatAdapters?: ChatAdapter[];
  /**
   * TASK-W.6：受控 Worker 适配器注册表。
   * 缺省由 `createDefaultWorkerRegistry()` 构造（内置 Managed AI 受控 +
   * Claude Code worker 仅登记为 UNCONTROLLED_EXTERNAL）；测试可注入自定义 registry。
   */
  workerRegistry?: AdapterRegistry;
  /**
   * TASK-P0.3a：容器宿主端口注入（SANDBOX_ENFORCED 派工与执行用）。
   * 缺省构造启用 node_modules overlay 的 Worker Docker 宿主（环境可用时）；测试可注入 mock / stub。
   * overlay 能力不可用时 fail-closed 置为 undefined（不降级为无 overlay 挂载）。
   * 设置 STAGENT_DISABLE_CONTAINER=1 时强制置为 undefined 并在 daemon.jsonl 输出 WARNING 日志。
   */
  containerHost?: ContainerHostPort | null;
  /**
   * 草案的 L1 白话补全器（可选）。
   * 不注入时 `/api/supervisor/draft` 走**纯 L0**：零模型调用、零费用，
   * 仍会产出白话理由（规则推导出的范围说明）。
   */
  supervisorEnrich?:
    | ((prompt: string) => Promise<DraftEnrichment> | DraftEnrichment)
    | undefined;
  /**
   * TASK-D.1b：覆盖控制台静态根目录（默认 resolveConsolePublicDir()）。
   * 传 `null` 显式关闭同源托管（测试用）。
   */
  consolePublicDir?: string | null;
  /**
   * TASK-J.10 / TASK-J.45：意图编译器模型客户端（可替换）。
   * 缺省：常驻生产客户端，有钥匙才调用模型。
   * 显式 null：离线兜底，不调用模型。
   * 显式桩：测试用，不读进程钥匙。
   * 编译器输出不回流右栏。
   */
  intentCompilerModelClient?: IntentCompilerModelClient | null;
  /** TASK-J.10 测试注入：覆盖编译循环 setTimeout（跳过 1.2s 防抖） */
  intentCompilerSetTimeout?: (fn: () => void, ms: number) => unknown;
  intentCompilerClearTimeout?: (handle: unknown) => void;
  /**
   * TASK-P1.67：启用时，Daemon `start()` 拉起 `ModelGatewayChildHost`，
   * `stop()` 回收（SIGTERM→超时 SIGKILL）。缺省不启用——既有启停路径零变化。
   * 配置经 stdin 传给子进程；密钥不进 argv / 子进程 env。上游本卡默认 inline-mock。
   */
  modelGatewayChild?: ModelGatewayChildWiringOptions | null;
}

/**
 * TASK-P1.67：Daemon 侧网关独立子进程接线配置。
 * 字段与宿主 `ModelGatewayChildHostOptions` 对齐（不含内部 onExit 包装）。
 */
export interface ModelGatewayChildWiringOptions {
  socketPath: string;
  /** 测试只用显式 mock 常量；生产真密钥须另授权，且仍只经 stdin。 */
  apiKey: string;
  allowlist: readonly string[];
  defaultUpstreamHost?: string;
  upstreamProtocol?: "https" | "http";
  authScheme?: "Bearer" | "Raw";
  /** 缺省 `{ kind: "inline-mock" }`（本卡上游一律 mock）。 */
  upstream?: ModelGatewayChildUpstream;
  startTimeoutMs?: number;
  stopTimeoutMs?: number;
  packageRoot?: string;
  entryPath?: string;
  execPath?: string;
  env?: NodeJS.ProcessEnv;
  /** 旁路观察回调；不影响 fail-closed。 */
  onExit?: (info: ModelGatewayChildExitInfo) => void;
}

/** TASK-P1.67：子进程异常退出后的 fail-closed 故障态（不静默降级）。 */
export interface ModelGatewayChildFault {
  code: typeof E_MODEL_GATEWAY_CHILD_EXITED | string;
  unexpected: true;
  exit: ModelGatewayChildExitInfo;
  at: string;
}

export const E_MODEL_GATEWAY_CHILD_UNAVAILABLE =
  "E_MODEL_GATEWAY_CHILD_UNAVAILABLE";

export interface DaemonStatusResponse {
  status: "ok" | "stopping";
  version: string;
  pid: number;
  port: number;
  repoRoot: string;
  /** 主工作区真实检出的分支（P.1 顺手修：顶栏显示实际分支，不再硬编码 main） */
  currentBranch: string | null;
  uptime: number;
  activeContracts: string[];
}

/**
 * TASK-W.7：自助注册错误码 → HTTP 状态码。
 *
 * 区分「用户填错」（400/409）、「权限不允许」（403）、「环境不具备」（503）与
 * 「我们没做完」（501）：若把 501 混进 400，界面上会显示成「你的输入有问题」，
 * 而真相是能力缺口。
 */
function workerRegistrationHttpStatus(code: string): number {
  switch (code) {
    case E_WORKER_NOT_FOUND:
      return 404;
    case E_WORKER_DUPLICATED:
    case E_WORKER_PROMOTION_REFUSED:
      return 409;
    case E_WORKER_BUILTIN_LOCKED:
      return 403;
    case E_PROBE_SANDBOX_UNAVAILABLE:
      return 503;
    case E_PROBE_EXECUTOR_UNIMPLEMENTED:
      return 501;
    case E_PROBE_REPORT_WORDING:
      return 500;
    default:
      return 400;
  }
}

function schemeItemPreviewLabel(
  draft: {
    goals?: unknown;
    out_of_scope?: unknown;
    modules?: unknown;
    flows?: unknown;
    entities?: unknown;
    decisions?: unknown;
    conflicts?: unknown;
    open_questions?: unknown;
    acceptance?: unknown;
  },
  id: string,
): string {
  const collections = [
    draft.goals,
    draft.out_of_scope,
    draft.modules,
    draft.flows,
    draft.entities,
    draft.decisions,
    draft.conflicts,
    draft.open_questions,
    draft.acceptance,
  ];
  for (const arr of collections) {
    if (!Array.isArray(arr)) continue;
    for (const raw of arr) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      if (item["id"] !== id) continue;
      for (const key of [
        "text",
        "name",
        "title",
        "question",
        "purpose",
        "statement",
      ]) {
        const value = item[key];
        if (typeof value === "string" && value.trim().length > 0) {
          return value.trim();
        }
      }
      return id;
    }
  }
  return id;
}

export class StagentDaemon {
  readonly repoRoot: string;
  /** TASK-L.14：进程级保险库（启动时 hydrate） */
  private vault: Vault | null = null;
  private releaseManager: ReleaseManager | null = null;
  readonly host: string;
  readonly version: string;
  readonly startPort: number;
  readonly endPort: number;
  readonly autoShutdownSignals: boolean;
  readonly enableCrashRecovery: boolean;
  readonly authTimeoutMs: number;
  readonly maxConnectionsPerWindow: number;
  readonly connectionWindowMs: number;
  readonly maxClients: number;

  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private clients: Set<WebSocket> = new Set();
  readonly mcpServer: McpHttpServer;
  private sessionToken: string | null = null;
  /** TASK-W.8：受限 MCP Token（仅允许访问 /api/mcp，供 Worker 最小权限通信） */
  private mcpToken: string | null = null;
  /** TASK-D.1b：安装包 dist/public（同源控制台）；缺失则为 null，不托管 */
  private readonly consolePublicDir: string | null;

  private heartbeatTimer: NodeJS.Timeout | null = null;
  /** TASK-P1.10：持久化定时 GC（unref；stop() 清理） */
  private persistenceGcTimer: NodeJS.Timeout | null = null;
  private readonly persistenceGcIntervalMs: number;
  private lastPersistenceRecoveryReport: PersistenceRecoveryReport | null =
    null;
  /** 单 IP 新建连接的时间戳滑窗（速率限制） */
  private connectionWindows: Map<string, number[]> = new Map();
  private currentPort: number | null = null;
  private running: boolean = false;
  private stopping: boolean = false;
  activeContracts: string[] = [];
  private signalCleanupFn: (() => void) | null = null;
  private lastRecoveryReport: RecoveryReport | null = null;
  readonly orchestrator: ContractOrchestrator;
  /**
   * TASK-W.7：受控 Worker 注册表句柄。
   * 与构造时传给编排器的是**同一个对象**（不是拷贝），故升格 / 降级在两处同时生效。
   */
  private readonly workerRegistry: AdapterRegistry;
  /** TASK-W.7：自助注册服务（懒建，避免无关启动路径触碰磁盘） */
  private workerRegistration: WorkerRegistrationService | null = null;
  /** TASK-C.7：Task Graph 权威引擎（Daemon 独占，唯一写手） */
  private readonly graphEngine: TaskGraphEngine;
  /** TASK-S.5：需求规范快照（懒加载，避免无关启动路径创建 specs 目录） */
  private requirementsStoreInstance: RequirementsStore | null = null;
  readonly chat: ChatSessionManager;
  private readonly supervisorEnrich:
    | ((prompt: string) => Promise<DraftEnrichment> | DraftEnrichment)
    | undefined;
  /** TASK-B.2：并发多任务 Worktree 监听与失效引擎 Map（按 contractId 寻址） */
  private armedWatchers = new Map<
    string,
    {
      watcher: WorktreeWatcher;
      engine: EvidenceInvalidationEngine;
      evidenceId: string;
      worktreePath: string;
    }
  >();
  /** TASK-D.3：五类死锁自愈看门狗（D-1~D-5） */
  readonly deadlock: DeadlockResilience;
  /** TASK-C.12b：STATE_CHANGED 的 session_epoch + state_seq */
  private readonly stateSeq = new SessionSeqTracker();
  /** 已发起停止、尚在回收中的合同（投影层据此呈现 STOPPING） */
  readonly stoppingContracts: Set<string> = new Set();
  /**
   * TASK-D.3 / D-4：合并时检测到目标分支已前进的合同。
   * 投影层据此填 `target_branch_ahead`，前端呈现 CONFLICT 与二选一。
   * 在用户做出 merge-decision 之前一直保留；做出后清除。
   */
  readonly targetAdvancedContracts: Set<string> = new Set();
  /** TASK-S.6b：合同 → 真机预览服务（自建或外链挂载） */
  private readonly realPreviews = new Map<string, RealPreviewServer>();
  /** TASK-L.5：合同 → Worktree 应用预览进程（与 realPreviews 配对回收） */
  private readonly appPreviews = new Map<string, AppPreviewHandle>();
  /** TASK-C.11b：当前隔离 Demo 预览（prototypes） */
  private demoPreviewServer: DemoPreviewServer | null = null;
  activePrototypeId: string | null = null;
  private stopSweepFn: (() => void) | null = null;
  /** TASK-C.14：打开即扫的渐进基线（进行中 Promise，防重复扫） */
  private baselineScanInFlight: Promise<BaselineArchive> | null = null;
  /** TASK-J.10：意图编译器宿主（用户消息 → 方案补丁 CAS） */
  private intentCompilerHost: IntentCompilerHost | null = null;
  private readonly intentCompilerModelClient: IntentCompilerModelClient | null;
  /** TASK-J.45：缺省才用生产客户端；显式传入（含 null）不替换 */
  private readonly intentCompilerUsesProductionClient: boolean;
  private readonly intentCompilerSetTimeout:
    ((fn: () => void, ms: number) => unknown) | undefined;
  private readonly intentCompilerClearTimeout:
    ((handle: unknown) => void) | undefined;
  /**
   * TASK-P1.67：网关独立子进程接线（opt-in）。
   * 未配置时保持既有 Daemon 启停行为；配置后 start 拉起、stop 回收。
   */
  private readonly modelGatewayChildWiring: ModelGatewayChildWiringOptions | null;
  private modelGatewayChildHost: ModelGatewayChildHost | null = null;
  private modelGatewayChildFault: ModelGatewayChildFault | null = null;

  constructor(options: DaemonServerOptions) {
    this.repoRoot = path.resolve(options.repoRoot);
    this.modelGatewayChildWiring = options.modelGatewayChild ?? null;
    this.consolePublicDir =
      options.consolePublicDir !== undefined
        ? options.consolePublicDir
        : resolveConsolePublicDir();
    this.host = options.host ?? "127.0.0.1";
    this.version = options.version ?? "0.1.0";
    // 规范 TASK-D.1：动态端口探测范围 3001~3010
    this.startPort = options.startPort ?? 3001;
    this.endPort = options.endPort ?? 3010;
    this.autoShutdownSignals = options.autoShutdownSignals ?? false;
    this.enableCrashRecovery = options.enableCrashRecovery ?? true;
    this.persistenceGcIntervalMs =
      options.persistenceGcIntervalMs ?? DEFAULT_PERSISTENCE_GC_INTERVAL_MS;
    this.authTimeoutMs = options.authTimeoutMs ?? 5_000;
    this.maxConnectionsPerWindow = options.maxConnectionsPerWindow ?? 30;
    this.connectionWindowMs = options.connectionWindowMs ?? 10_000;
    this.maxClients = options.maxClients ?? 64;
    this.mcpToken = randomBytes(32).toString("hex");
    this.mcpServer = new McpHttpServer({
      gateway: () => this.orchestrator.getActiveGateway() ?? undefined,
      isAuthorized: (req) => this.isMcpAuthorized(req),
    });
    // §3.3：图状态由 Daemon 独占维护；每次变更都以全量快照广播给前端。
    // 订阅放在构造期而不是首个请求，保证"第一个连接建立前发生的变更"
    // 也能在后续连接拿到磁盘上的最新状态（getGraph 会读盘恢复）。
    this.graphEngine = new TaskGraphEngine({ repoRoot: this.repoRoot });
    this.graphEngine.subscribe((payload) => {
      this.broadcast("TASK_GRAPH_UPDATED", payload);
    });
    const workerModelGatewayConfig: WorkerModelGatewayConfig | undefined =
      this.modelGatewayChildWiring === null
        ? undefined
        : { hostSocketPath: this.modelGatewayChildWiring.socketPath };
    this.workerRegistry =
      options.workerRegistry ??
      (workerModelGatewayConfig === undefined
        ? createDefaultWorkerRegistry()
        : createDefaultWorkerRegistry({
            modelGateway: workerModelGatewayConfig,
          }));

    let containerHost: ContainerHostPort | undefined;
    let verificationContainerHost: ContainerHostPort | undefined;
    if (process.env["STAGENT_DISABLE_CONTAINER"] === "1") {
      appendDaemonLog(this.repoRoot, {
        level: "warn",
        kind: "container_escape_hatch",
        code: "STAGENT_DISABLE_CONTAINER",
        detail: {
          source: "env:STAGENT_DISABLE_CONTAINER=1",
          message:
            "STAGENT_DISABLE_CONTAINER=1 is set; container isolation disabled via escape hatch",
        },
      });
      containerHost = undefined;
    } else if (options.containerHost !== undefined) {
      containerHost = options.containerHost ?? undefined;
    } else {
      try {
        const workerHost = createWorkerRuntimeContainerHost({
          repoRoot: this.repoRoot,
          ...(workerModelGatewayConfig === undefined
            ? {}
            : {
                modelGateway: workerModelGatewayDockerOptions(
                  workerModelGatewayConfig,
                ),
              }),
        });
        containerHost =
          workerModelGatewayConfig === undefined
            ? workerHost
            : withModelGatewayReadinessGate(workerHost, () =>
                this.assertModelGatewayChildReady(),
              );
      } catch (err) {
        containerHost = undefined;
        appendDaemonLog(this.repoRoot, {
          level: "warn",
          kind: "worker_container_overlay_unavailable",
          code: "E_WORKER_OVERLAY_UNAVAILABLE",
          detail: {
            message:
              "Worker container host node_modules overlay capability unavailable; SANDBOX_ENFORCED Worker dispatch remains fail-closed",
            reason: err instanceof Error ? err.message : String(err),
          },
        });
      }
    }

    // P1.81: verification uses a separate, digest-pinned image; it never changes
    // the existing OpenHands Worker host. Missing/invalid config is fail-closed.
    if (process.env["STAGENT_DISABLE_CONTAINER"] === "1") {
      verificationContainerHost = undefined;
    } else {
      const verificationImage = process.env["STAGENT_VERIFICATION_IMAGE"] ?? "";
      verificationContainerHost =
        /^ghcr\.io\/he18718143986-design\/ide-verification@sha256:[a-f0-9]{64}$/.test(
          verificationImage,
        )
          ? new DockerContainerHost({
              image: verificationImage,
              imagePullPolicy: "never",
              verificationRuntimeNodeModulesOverlay: true,
              repoRoot: this.repoRoot,
              namePrefix: "stagent-verify",
            })
          : undefined;
      if (verificationContainerHost === undefined) {
        appendDaemonLog(this.repoRoot, {
          level: "warn",
          kind: "verification_container_unconfigured",
          code:
            verificationImage.length === 0
              ? "E_VERIFICATION_IMAGE_NOT_CONFIGURED"
              : "E_VERIFICATION_IMAGE_DIGEST_REQUIRED",
          detail: {
            message:
              "Set STAGENT_VERIFICATION_IMAGE to ghcr.io/he18718143986-design/ide-verification@sha256:<64 lowercase hex>; the local image must already exist and verification remains fail-closed",
          },
        });
      }
    }

    setVerificationContainerHost(verificationContainerHost);

    // TASK-P1.12: 启动时将沙箱见证 Nonce 单例强制绑定至 Daemon 权威 repoRoot，消除 process.cwd() 漂移
    getDefaultWitnessNonceStore({ repoRoot: this.repoRoot });

    this.orchestrator = new ContractOrchestrator({
      repoRoot: this.repoRoot,
      // TASK-W.6：注入默认受控 Worker 注册表（可被 options.workerRegistry 覆盖）
      registry: this.workerRegistry,
      // TASK-P0.3a：注入 Worker 容器宿主端口
      containerHost,
      // TASK-P1.81：显式注入独立验证镜像宿主；undefined 必须保持 BLOCKED
      verificationContainerHost,
      // TASK-C.5：验证命令的逐行输出实时推给页面（脱敏在 runner 内完成）
      onTerminalLine: (contractId, stream, line) => {
        this.broadcast("TERMINAL_STREAM", {
          contract_id: contractId,
          stream,
          line,
        });
        try {
          appendWorkerTerminalLog(this.repoRoot, contractId, {
            source: "TERMINAL_STREAM",
            stream,
            lines: [line],
          });
        } catch {
          /* 日志失败不影响施工 */
        }
      },
      // TASK-W.4：运行时违规广播（能力漂移 / 未知通道 / 越界路径）
      onGatewayViolation: (violation) => {
        this.broadcast("GATEWAY_VIOLATION", violation);
      },
    });
    this.chat = new ChatSessionManager({
      repoRoot: this.repoRoot,
      adapters: options.chatAdapters ?? defaultChatAdapters(this.repoRoot),
      publish: (event) => {
        this.broadcast("CHAT_EVENT", event);
      },
    });
    this.supervisorEnrich = options.supervisorEnrich;
    const explicitCompilerClient = options.intentCompilerModelClient;
    this.intentCompilerUsesProductionClient =
      explicitCompilerClient === undefined;
    this.intentCompilerModelClient =
      explicitCompilerClient === undefined
        ? createOpenAiCompilerClient()
        : explicitCompilerClient;
    this.intentCompilerSetTimeout = options.intentCompilerSetTimeout;
    this.intentCompilerClearTimeout = options.intentCompilerClearTimeout;

    // TASK-D.3：看门狗只做"判定 + 调用钩子"，真实动作仍由编排层执行。
    // 这样五类死锁的处置路径与既有控制面保持同一条事实源，不产生第二套状态机。
    this.deadlock = new DeadlockResilience({
      abortContract: async (contractId, reason) => {
        const aborted = await this.orchestrator.abort(contractId, {
          reviewer: "system:deadlock-watchdog",
          reason,
        });
        this.emitContractUpdate(aborted);
      },
      isWorktreeAlive: (contractId) =>
        fs.existsSync(getWorktreePath(this.repoRoot, contractId)),
      healResume: async (contractId) => {
        const healed = await this.orchestrator.healResume(contractId);
        this.emitContractUpdate(healed);
      },
      writeTimeoutEvidence: async (contractId, info) => {
        await this.orchestrator.recordCommandTimeout(contractId, info);
      },
      // D-1 / D-5 共用同一条进程树回收路径（SIGTERM → 宽限 → SIGKILL）
      killProcessTree: async (_contractId, pid) => {
        if (pid === null) return;
        await killProcessTree(pid, { graceMs: 3_000 });
      },
      // D-2 回收只删锁文件本身：绝不触碰合同、证据或工作树。
      // 白名单式的路径判定（必须在 <repoRoot>/.stagent/locks/ 下且以 .lock 结尾），
      // 避免看门狗被任何一条异常记录"带偏"去删业务文件。
      releaseResource: (resource) => {
        if (!isContractLockResource(this.repoRoot, resource)) return;
        try {
          fs.rmSync(path.resolve(resource), { force: true });
        } catch {
          // 锁文件可能已被持有者释放
        }
      },
      onEvent: (event) => {
        // 死锁处置属安全事件：复用既有告警帧，控制台无需新增订阅
        this.broadcast("GATEWAY_VIOLATION", {
          source: "deadlock-watchdog",
          action: event.code,
          ...(event.contract_id === undefined
            ? {}
            : { contract_id: event.contract_id }),
          message: event.detail,
        });
      },
    });

    // D-2：把同一张租约表交给互斥锁层（全局注册，避免每个调用点各自持表）
    setContractLockLeaseObserver(this.deadlock);
    // D-5：命令执行在 Gateway 内，需由编排层把看门狗透传进去
    this.orchestrator.setDeadlock(this.deadlock);
  }

  /** 最近一次启动时的崩溃自愈报告（便于状态端点与测试观测） */
  getRecoveryReport(): RecoveryReport | null {
    return this.lastRecoveryReport;
  }

  /** TASK-P1.10：最近一次持久化自愈/GC 报告（启动或定时），只读观测 */
  getPersistenceRecoveryReport(): PersistenceRecoveryReport | null {
    return this.lastPersistenceRecoveryReport;
  }

  /**
   * TASK-P1.10（GAP-P19-02）：持久化自愈与 GC 的生产接入点。
   * 启动阶段：归档补偿 Outbox 自愈 → Outbox GC → Nonce GC；定时阶段只做两项 GC。
   * 每步独立 try/catch：失败不阻止 Daemon 启动、不影响后续步骤，错误写入报告并尽力写 daemon 日志。
   */
  private runPersistenceSelfHealing(
    phase: "startup" | "interval",
  ): PersistenceRecoveryReport {
    const report: PersistenceRecoveryReport = {
      phase,
      ran_at: new Date().toISOString(),
      archiveSelfHealing: null,
      archiveRetryGc: null,
      nonceGc: null,
      nonceStorageDir: null,
      errors: [],
    };
    const fail = (step: string, err: unknown): void => {
      report.errors.push(
        `${step}: ${err instanceof Error ? err.message : String(err)}`,
      );
    };
    if (phase === "startup") {
      try {
        report.archiveSelfHealing = recoverAndCompensateMergeArchives(
          this.repoRoot,
        );
      } catch (err) {
        fail("archive_self_healing", err);
      }
      // TASK-P1.34：自愈后重投影 MERGED 合同并落盘 / 广播，使补偿成功收敛到「已交付归档」，
      // 并把旧快照里无条件的「已交付归档」按权威归档信号更正；重连回放读到的是同一份事实。
      try {
        for (const contract of this.orchestrator.getStore().list()) {
          if (contract.lifecycle_state === "MERGED") {
            this.publishPresentationState(contract);
          }
        }
      } catch (err) {
        fail("archive_presentation_refresh", err);
      }
    }
    try {
      report.archiveRetryGc = pruneArchiveRetryQueue(this.repoRoot);
    } catch (err) {
      fail("archive_retry_gc", err);
    }
    try {
      const nonceStore = getDefaultWitnessNonceStore({
        repoRoot: this.repoRoot,
      });
      report.nonceStorageDir = nonceStore.getStorageDir();
      report.nonceGc = nonceStore.pruneExpiredNonces();
    } catch (err) {
      fail("nonce_gc", err);
    }
    this.lastPersistenceRecoveryReport = report;
    if (report.errors.length > 0) {
      try {
        appendDaemonLog(this.repoRoot, {
          level: "warn",
          kind: "persistence_self_healing_failed",
          detail: { phase, errors: report.errors },
        });
      } catch {
        /* ignore */
      }
    }
    return report;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get port(): number | null {
    return this.currentPort;
  }

  get pid(): number {
    return process.pid;
  }

  /**
   * Start the Stagent Daemon:
   * 1. Dynamically finds an available port in the specified range (3001..3010)
   * 2. Acquires single-instance repository PID lock
   * 3. Starts HTTP listener with health check and graceful shutdown endpoints
   */
  async start(): Promise<{ port: number; pid: number }> {
    if (this.running) {
      throw new Error(
        `Stagent daemon is already running on port ${this.currentPort}`,
      );
    }

    const port = await findAvailablePort({
      startPort: this.startPort,
      endPort: this.endPort,
      host: this.host,
    });

    await acquirePidLock(this.repoRoot, port, {
      version: this.version,
    });

    // 规范 TASK-A.6 PASS-1：取得 PID 锁后自动扫描并自愈悬空合同
    if (this.enableCrashRecovery) {
      try {
        this.lastRecoveryReport = await recoverDaemonState({
          repoRoot: this.repoRoot,
        });
      } catch (err) {
        // 自愈失败不得阻止 Daemon 启动；错误在报告中留痕
        this.lastRecoveryReport = {
          scannedContracts: 0,
          scannedEvidence: 0,
          records: [],
          orphanWorktrees: [],
          pruned: false,
          errors: [(err as Error).message],
          cleanedLocks: [],
          retainedLocks: [],
        };
      }
      // TASK-P1.10（GAP-P19-02）：同一启动恢复点接入归档 Outbox 自愈与 Nonce/Outbox GC；
      // 内部逐步隔离，此处再兜一层，确保任何异常都不阻止启动
      try {
        this.runPersistenceSelfHealing("startup");
      } catch (err) {
        this.lastPersistenceRecoveryReport = {
          phase: "startup",
          ran_at: new Date().toISOString(),
          archiveSelfHealing: null,
          archiveRetryGc: null,
          nonceGc: null,
          nonceStorageDir: null,
          errors: [`persistence_self_healing: ${(err as Error).message}`],
        };
      }
    }

    // 规范 TASK-D.1 PASS-2：单次随机会话 Token，独立于 PID 文件
    this.sessionToken = createSessionToken(this.repoRoot);
    this.mcpToken = randomBytes(32).toString("hex");

    // TASK-L.14：启动时挂载凭据保险库（钥匙串优先，否则加密文件；测可设 STAGENT_VAULT_BACKEND）
    try {
      this.vault = await createVault({ repoRoot: this.repoRoot });
      setActiveVault(this.vault);
    } catch (err) {
      // 保险库失败不挡 Daemon 启动；HTTP 写接口会报错
      this.vault = null;
      setActiveVault(null);
      try {
        appendDaemonLog(this.repoRoot, {
          level: "warn",
          kind: "vault_init_failed",
          detail: { message: (err as Error).message },
        });
      } catch {
        /* ignore */
      }
    }

    // 规范 TASK-D.1 G-12：单连接帧大小硬上限 2MB（ws 超限自动以 1009 关闭）
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: MAX_FRAME_BYTES,
    });
    this.wss.on("connection", (ws) => {
      this.handleConnection(ws);
    });

    this.server = http.createServer((req, res) => {
      this.handleHttpRequest(req, res);
    });

    // Upgrade 阶段仅校验 Origin；Token 校验移至连接后第一帧 AUTH
    // （浏览器 WebSocket API 无法设置 Authorization 头，query 传 Token 会泄漏进日志）
    this.server.on("upgrade", (req, socket, head) => {
      this.handleUpgrade(req, socket as import("node:net").Socket, head);
    });

    await new Promise<void>((resolve, reject) => {
      if (!this.server) {
        reject(new Error("Server instance missing"));
        return;
      }

      this.server.once("error", (err) => {
        reject(err);
      });

      this.server.listen(
        {
          port,
          host: this.host,
        },
        () => {
          resolve();
        },
      );
    });

    this.currentPort = port;
    this.running = true;
    this.stopping = false;
    // TASK-D.3：1s 粒度的死锁扫描；判据最小为 15s，无需更高精度
    this.stopSweepFn = this.deadlock.startAutoSweep(1_000);
    // TASK-C.14b：打开即自动扫（零弹窗；失败不挡启动）
    void this.ensureBaselineScan().catch(() => undefined);

    // 服务端心跳守护：超过 30s 无任何帧的客户端强制断开
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        const lastSeen = (client as WebSocket & { lastSeen?: number }).lastSeen;
        if (lastSeen && Date.now() - lastSeen > 30_000) {
          client.terminate();
        }
      }
    }, 15_000);
    this.heartbeatTimer.unref?.();

    // TASK-P1.10：持久化定时 GC（unref，不阻止进程退出；stop() 清理）
    if (this.enableCrashRecovery && this.persistenceGcIntervalMs > 0) {
      this.persistenceGcTimer = setInterval(() => {
        try {
          this.runPersistenceSelfHealing("interval");
        } catch {
          /* 定时 GC 尽力而为 */
        }
      }, this.persistenceGcIntervalMs);
      this.persistenceGcTimer.unref?.();
    }

    if (this.autoShutdownSignals) {
      this.installSignalHandlers();
    }

    // TASK-P1.67：opt-in 时拉起网关独立子进程；失败则回滚 HTTP 并 fail-closed。
    if (this.modelGatewayChildWiring) {
      try {
        await this.startModelGatewayChild();
      } catch (err) {
        try {
          await this.stopModelGatewayChild();
        } catch {
          /* best-effort */
        }
        try {
          if (this.server) {
            await new Promise<void>((resolve) => {
              this.server?.close(() => resolve());
            });
            this.server = null;
          }
        } catch {
          /* best-effort */
        }
        this.wss?.close();
        this.wss = null;
        if (this.heartbeatTimer) {
          clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        if (this.persistenceGcTimer) {
          clearInterval(this.persistenceGcTimer);
          this.persistenceGcTimer = null;
        }
        this.stopSweepFn?.();
        this.stopSweepFn = null;
        if (this.signalCleanupFn) {
          this.signalCleanupFn();
          this.signalCleanupFn = null;
        }
        clearSessionToken(this.repoRoot);
        this.sessionToken = null;
        await releasePidLock(this.repoRoot);
        this.running = false;
        this.stopping = false;
        this.currentPort = null;
        throw err;
      }
    }

    return { port, pid: process.pid };
  }

  /**
   * Gracefully stop the daemon:
   * 1. Closes HTTP server
   * 2. Releases PID lock
   * 3. Cleans up OS signal handlers
   */
  async stop(): Promise<void> {
    // TASK-L.14：卸下进程级保险库
    this.vault = null;
    setActiveVault(null);
    if (!this.running || this.stopping) {
      return;
    }
    this.stopping = true;
    // TASK-D.3：停机时先撤掉扫描，避免看门狗在关闭过程中触发新的流转
    this.stopSweepFn?.();
    this.stopSweepFn = null;

    // TASK-P1.67：先回收网关子进程（SIGTERM→超时 SIGKILL），再关 HTTP。
    await this.stopModelGatewayChild();

    // TASK-L.5 / S.6b：回收应用预览进程组 + 真机预览服务
    for (const [id, app] of [...this.appPreviews.entries()]) {
      try {
        await stopAppPreview(app);
      } catch {
        // 停机路径尽最大努力
      }
      this.appPreviews.delete(id);
    }
    for (const [id, srv] of [...this.realPreviews.entries()]) {
      try {
        await srv.stop();
      } catch {
        // 停机路径尽最大努力
      }
      this.realPreviews.delete(id);
    }

    if (this.signalCleanupFn) {
      this.signalCleanupFn();
      this.signalCleanupFn = null;
    }

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.persistenceGcTimer) {
      clearInterval(this.persistenceGcTimer);
      this.persistenceGcTimer = null;
    }

    await this.stopAllEvidenceWatchers();
    if (this.intentCompilerHost) {
      this.intentCompilerHost.dispose();
      this.intentCompilerHost = null;
    }
    await this.chat.shutdown();

    for (const client of this.clients) {
      try {
        client.close(1001, "daemon stopping");
      } catch {
        client.terminate();
      }
    }
    this.clients.clear();
    this.connectionWindows.clear();
    this.wss?.close();
    this.wss = null;
    clearSessionToken(this.repoRoot);
    this.sessionToken = null;
    this.mcpToken = null;
    // TASK-L.16：停掉 LIVE 探活定时器
    this.releaseManager?.stopAllWatches();

    if (this.server) {
      await new Promise<void>((resolve) => {
        this.server?.close(() => {
          resolve();
        });
      });
      this.server = null;
    }

    await releasePidLock(this.repoRoot);

    this.running = false;
    this.stopping = false;
    this.currentPort = null;
  }

  /** 供 CLI / 测试读取本次会话 Token（服务端内存值） */
  getSessionToken(): string | null {
    return this.sessionToken;
  }

  /** TASK-P1.67：网关子进程状态（未接线时为 null）。 */
  getModelGatewayChildState(): ModelGatewayChildState | null {
    return this.modelGatewayChildHost?.state ?? null;
  }

  /** TASK-P1.67：网关子进程 pid（未接线 / 未拉起时为 undefined）。 */
  getModelGatewayChildPid(): number | undefined {
    return this.modelGatewayChildHost?.pid;
  }

  /** TASK-P1.67：fail-closed 故障态；非 null 表示子进程曾意外退出。 */
  getModelGatewayChildFault(): ModelGatewayChildFault | null {
    return this.modelGatewayChildFault;
  }

  /**
   * TASK-P1.67：健康时的 unix socket 路径。
   * 未接线、未就绪、或已 fail-closed 时抛 `E_MODEL_GATEWAY_CHILD_UNAVAILABLE`——不静默降级。
   */
  getModelGatewayChildSocketPath(): string {
    this.assertModelGatewayChildReady();
    const addr = this.modelGatewayChildHost!.getAddress();
    if (addr.startsWith("unix:")) return addr.slice("unix:".length);
    return this.modelGatewayChildWiring!.socketPath;
  }

  /** TASK-P1.67：审计用拉起命令（不含密钥）。未接线时返回 null。 */
  describeModelGatewayChildSpawn(): {
    executable: string;
    args: string[];
  } | null {
    return this.modelGatewayChildHost?.describeSpawn() ?? null;
  }

  /**
   * TASK-P1.67：fail-closed 门闩——异常退出或未就绪时拒绝继续「假绿」使用网关。
   */
  assertModelGatewayChildReady(): void {
    if (this.modelGatewayChildFault?.unexpected) {
      const err = new Error(
        `model gateway child unavailable after unexpected exit (${this.modelGatewayChildFault.code})`,
      );
      (err as Error & { code: string }).code =
        E_MODEL_GATEWAY_CHILD_UNAVAILABLE;
      throw err;
    }
    if (
      !this.modelGatewayChildHost ||
      this.modelGatewayChildHost.state !== "ready"
    ) {
      const err = new Error("model gateway child is not ready");
      (err as Error & { code: string }).code =
        E_MODEL_GATEWAY_CHILD_UNAVAILABLE;
      throw err;
    }
  }

  /** TASK-W.8：供 Worker / 测试读取受限 MCP Token（仅允许访问 /api/mcp 端点） */
  getMcpToken(): string | null {
    return this.mcpToken;
  }

  /** TASK-W.8：动态更新/设置受管 MCP 端点绑定的 Gateway */
  setActiveGateway(gateway: ScopedWorktreeGateway | null | undefined): void {
    this.mcpServer.setGateway(gateway ?? undefined);
  }

  /** TASK-W.8：为 Worker 角色创建携带受管 MCP 端点认证与端口配置的 ClaudeCodeAdapter */
  createWorkerClaudeAdapter(
    options: Partial<ClaudeCodeAdapterOptions> = {},
  ): ClaudeCodeAdapter {
    return new ClaudeCodeAdapter({
      role: "worker",
      mcpPort: () => this.port ?? undefined,
      authToken: () => this.mcpToken ?? undefined,
      ...options,
    });
  }

  /**
   * TASK-J.10：懒创建意图编译宿主。
   * 生产路径由 {@link handleSupervisorJourney} 在用户消息落盘后调用
   * {@link IntentCompilerHost.commitUserTurn}。
   */
  private ensureIntentCompilerHost(): IntentCompilerHost {
    if (this.intentCompilerHost) return this.intentCompilerHost;
    this.intentCompilerHost = createIntentCompilerHost({
      repoRoot: this.repoRoot,
      modelClient: this.intentCompilerModelClient,
      // 生产路径显式看钥匙。测试桩固定为有钥匙，避免被进程钥匙挡掉；
      // 显式 null 客户端仍因 modelClient === null 走离线。
      hasModelKey: this.intentCompilerUsesProductionClient
        ? () => getRuntimeKey() != null
        : () => true,
      ...(this.intentCompilerSetTimeout === undefined
        ? {}
        : { setTimeoutFn: this.intentCompilerSetTimeout }),
      ...(this.intentCompilerClearTimeout === undefined
        ? {}
        : { clearTimeoutFn: this.intentCompilerClearTimeout }),
      onLog: (entry) => {
        try {
          appendDaemonLog(this.repoRoot, {
            kind: "intent_compiler",
            detail: entry,
          });
        } catch {
          /* 日志失败不影响编译 */
        }
      },
    });
    return this.intentCompilerHost;
  }

  /**
   * TASK-P1.33：journey 命中已登记 turn 时的协同重试。
   * 只在宿主已存在时尝试（重启后失败态不保留，不为此新建宿主）；任何异常吞掉不挡旅程。
   */
  private retryIntentCompileForJourneyTurn(turnId: string): void {
    const host = this.intentCompilerHost;
    if (!host) return;
    try {
      const result = host.retryPending({ turnId });
      if (result.accepted) {
        try {
          appendDaemonLog(this.repoRoot, {
            kind: "intent_compiler",
            detail: {
              kind: "compiler_retry_from_journey",
              turn_id: turnId,
              reason: result.reason,
            },
          });
        } catch {
          /* 日志失败不影响旅程 */
        }
      }
    } catch {
      /* 编译宿主异常不挡主路径 */
    }
  }

  /**
   * TASK-P1.33：`GET /api/supervisor/intent/status` —— 只读编译状态。
   * 不写盘、无副作用；宿主未创建时返回空闲态（不为此新建宿主）。
   */
  private handleIntentCompilerStatus(
    res: http.ServerResponse,
    method: string,
  ): void {
    if (method !== "GET") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    const host = this.intentCompilerHost;
    if (!host) {
      this.sendJson(res, 200, {
        host_ready: false,
        status: null,
        failure_count: 0,
        last_failure: null,
        pending_turns: 0,
        in_flight: false,
        retry_available: false,
        banner: null,
      });
      return;
    }
    this.sendJson(res, 200, { host_ready: true, ...host.getCompilerStatus() });
  }

  /**
   * TASK-P1.33：`POST /api/supervisor/intent/retry` —— 显式同批重试。
   * 不登记回合；返回是否受理与原因（受理≠成功，结果经 status 读取）。
   */
  private handleIntentCompilerRetry(
    res: http.ServerResponse,
    method: string,
  ): void {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    const host = this.intentCompilerHost;
    if (!host) {
      this.sendJson(res, 200, { accepted: false, reason: "no_pending" });
      return;
    }
    let result;
    try {
      result = host.retryPending();
    } catch (err) {
      this.sendJson(res, 500, {
        error: "intent_retry_failed",
        message: (err as Error).message,
      });
      return;
    }
    if (result.accepted) {
      try {
        appendDaemonLog(this.repoRoot, {
          kind: "intent_compiler",
          detail: { kind: "compiler_retry_from_api", reason: result.reason },
        });
      } catch {
        /* 日志失败不影响重试 */
      }
    }
    this.sendJson(res, 200, {
      ...result,
      status: host.getCompilerStatus(),
    });
  }

  /** @internal 测试：冲洗防抖并等待编译循环空闲 */
  async flushIntentCompilerForTest(): Promise<void> {
    if (!this.intentCompilerHost) return;
    await this.intentCompilerHost.flushForTest();
  }

  /** @internal 测试：读取编译循环统计 */
  getIntentCompilerStatsForTest(): CompilerLoopStats | null {
    return this.intentCompilerHost?.getStats() ?? null;
  }

  getClientCount(): number {
    return this.clients.size;
  }

  /** 广播任意协议帧（仅已鉴权客户端），返回成功发送的客户端数 */
  broadcast<T>(type: IpcFrameType, payload?: T): number {
    if (!this.wss) return 0;
    const frame = createFrame(type, payload);
    const serialized = JSON.stringify(frame);
    let sent = 0;
    for (const client of this.clients) {
      const tracked = client as WebSocket & { authenticated?: boolean };
      if (tracked.authenticated !== true) continue;
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
        sent += 1;
      }
    }
    return sent;
  }

  /** 日志流式推送（分片 + 有界截断，PASS-5）；TASK-C.17 同步有界落盘 */
  emitWorkerLog(contractId: string, lines: string[]): number {
    try {
      appendWorkerTerminalLog(this.repoRoot, contractId, {
        source: "WORKER_LOG",
        stream: "worker",
        lines,
      });
    } catch {
      /* 日志失败不影响施工 */
    }
    let sent = 0;
    for (const chunk of chunkWorkerLog(contractId, lines)) {
      sent += this.broadcast("WORKER_LOG", chunk);
    }
    return sent;
  }

  /**
   * 合同状态变更广播（Track C）。
   * 客户端据此立即刷新，无需等待下一轮轮询 —— 状态机是推的，不是拉的。
   */
  emitContractUpdate(contract: SoftwareContract): number {
    const sent = this.broadcast("CONTRACT_UPDATE", {
      contract_id: contract.contract_id,
      lifecycle_state: contract.lifecycle_state,
      approval_status: contract.approval?.status,
    });
    // CONTRACT_UPDATE 是既有帧；STATE_CHANGED 才是"前端零逻辑"的权威帧
    this.publishPresentationState(contract);
    return sent;
  }

  /**
   * TASK-D.3：投影 → 落盘 → 广播。
   *
   * 顺序不可颠倒：先落盘再广播，保证"前端收到状态"与"重连能读回"是同一份事实。
   * 若当前信息不足以给出确定性展示态（projectContract 返回 null），
   * 不广播也不落盘——宁可让界面停在上一帧，也不给用户一个错误的进度。
   */
  private publishPresentationState(
    contract: SoftwareContract,
    signals?: DaemonRuntimeSignals,
  ): number {
    const contractId = contract.contract_id;

    if (contract.lifecycle_state === "PENDING_RESUME") {
      this.deadlock.watchResume(contractId);
    } else {
      this.deadlock.unwatchResume(contractId);
    }

    const baseSignals: DaemonRuntimeSignals = signals ?? {
      stopping_requested: this.stoppingContracts.has(contractId),
      evidence: readLatestEvidenceSignal(this.repoRoot, contractId),
      target_branch_ahead: this.targetAdvancedContracts.has(contractId),
      real_preview_running: this.isRealPreviewRunning(contractId),
    };
    // TASK-P1.34：MERGED 一律在此统一注入权威归档信号（只读 audit-manifest），
    // 覆盖默认组装与真机试玩启停两处显式组装；调用方显式给出时以调用方为准。
    const record = projectContract(
      contract,
      contract.lifecycle_state === "MERGED" &&
        baseSignals.archive_ok === undefined
        ? {
            ...baseSignals,
            archive_ok: readArchiveSignal(this.repoRoot, contractId),
          }
        : baseSignals,
    );
    if (!record) return 0;

    persistPresentation(this.repoRoot, record);
    const seq = this.stateSeq.next();
    const demo = readDemoConfirm(this.repoRoot);
    return this.broadcast(
      "STATE_CHANGED",
      toStateChangedPayload(record, {
        seq,
        demo_confirmed: demo?.confirmed === true,
        demo_mode: demo?.demo_mode ?? null,
        // TASK-J.8：表外组合写 daemon.jsonl 告警（沿用 C.17 日志），不进前端载荷
        on_journey_warning: (warning, input) =>
          appendDaemonLog(this.repoRoot, {
            level: "warn",
            kind: "journey_stage",
            contractId,
            code: warning,
            detail: {
              delivery_state: input.delivery_state,
              transient: input.transient,
              lifecycle_state: input.lifecycle_state,
              presentation_state: input.presentation_state,
            },
          }),
      }),
    );
  }

  /** 断线重连/重启后，从 `.stagent/state.json` 还原全部展示态 */
  replayPresentationState(ws: WebSocket): number {
    const snapshot = loadPresentationSnapshot(this.repoRoot);
    let sent = 0;
    for (const record of Object.values(snapshot.contracts)) {
      if (ws.readyState !== WebSocket.OPEN) break;
      {
        const seq = this.stateSeq.next();
        const demo = readDemoConfirm(this.repoRoot);
        ws.send(
          JSON.stringify(
            createFrame(
              "STATE_CHANGED",
              toStateChangedPayload(record, {
                seq,
                demo_confirmed: demo?.confirmed === true,
                demo_mode: demo?.demo_mode ?? null,
              }),
            ),
          ),
        );
      }
      sent += 1;
    }
    return sent;
  }

  /** 供 `GET /api/state` 读取（也便于测试断言落盘结果） */
  getPresentationSnapshot(): ReturnType<typeof loadPresentationSnapshot> {
    return loadPresentationSnapshot(this.repoRoot);
  }

  /** 供测试/诊断：看门狗当前积压的条目 */
  getDeadlockPending(): ReturnType<DeadlockResilience["pendingCounts"]> {
    return this.deadlock.pendingCounts();
  }

  /**
   * Demo 预览生命周期广播（TASK-S.4 / §6.1）。
   * 预览服务只负责报告事件，由这里决定广播给已鉴权客户端。
   */
  emitDemoPreviewStatus(payload: DemoPreviewStatusPayload): number {
    return this.broadcast("DEMO_PREVIEW_STATUS", payload);
  }

  /**
   * 创建与 Daemon 广播绑定的 Demo 预览服务。
   *
   * 生命周期事件自动转成 `DEMO_PREVIEW_STATUS` 帧，前端不必轮询端口；
   * 调用方仍可挂自己的回调（例如写日志），不会被覆盖。
   */
  createDemoPreview(
    rootDir: string,
    options: Omit<DemoPreviewServerOptions, "rootDir" | "onStatusChange"> & {
      onStatusChange?: (payload: DemoPreviewStatusPayload) => void;
    } = {},
  ): DemoPreviewServer {
    return createDemoPreviewServer({
      ...options,
      rootDir,
      onStatusChange: (payload) => {
        this.emitDemoPreviewStatus(payload);
        options.onStatusChange?.(payload);
      },
    });
  }

  emitRealPlaytestStatus(payload: RealPlaytestStatusPayload): number {
    return this.broadcast("REAL_PLAYTEST_STATUS", payload);
  }

  isRealPreviewRunning(contractId: string): boolean {
    const srv = this.realPreviews.get(contractId);
    return srv?.handle !== null && srv?.handle !== undefined;
  }

  /**
   * TASK-S.6b / L.5：启动或挂载真机预览。
   * 优先在 Worktree 里跑用户应用（dev→start→preview）；否则静态目录；
   * 再没有则返回白话失败，不再默写占位桩（显式 stub:true 除外）。
   */
  async startRealPlaytest(input: {
    contractId: string;
    attachUrl?: string | undefined;
    rootDir?: string | undefined;
    worktreeDir?: string | undefined;
    /** 无业务产物时写一页白话桩（产品壳走通） */
    stub?: boolean | undefined;
    title?: string | undefined;
  }): Promise<RealPlaytestStatusPayload> {
    const contractId = input.contractId.trim();
    if (!contractId) {
      throw new Error("[E_REAL_PREVIEW_NO_CONTRACT] contract_id 不能为空");
    }
    await this.stopRealPlaytest(contractId);

    // 1) 显式外链挂载
    if (input.attachUrl) {
      return this.mountRealPreviewServer(contractId, {
        attachUrl: input.attachUrl,
      });
    }

    // 2) 显式静态根
    if (input.rootDir) {
      return this.mountRealPreviewServer(contractId, {
        rootDir: input.rootDir,
      });
    }

    // 3) 显式桩页
    if (input.stub === true) {
      const rootDir = path.join(
        this.repoRoot,
        ".stagent",
        "real-preview",
        contractId,
      );
      writeRealPlaytestStub(rootDir, input.title ?? "真机试玩");
      return this.mountRealPreviewServer(contractId, { rootDir });
    }

    // 4) TASK-L.5：Worktree 真实应用 / 静态回退
    const worktreeDir =
      input.worktreeDir ??
      (() => {
        try {
          return getWorktreePath(this.repoRoot, contractId);
        } catch {
          return null;
        }
      })();

    if (worktreeDir && fs.existsSync(worktreeDir)) {
      const picked = pickPreviewCommand(worktreeDir);
      if (picked) {
        let port: number;
        try {
          port = await findAvailablePort({
            host: "127.0.0.1",
            startPort: REAL_PREVIEW_PORT_RANGE.start,
            endPort: REAL_PREVIEW_PORT_RANGE.end,
          });
        } catch (err) {
          const message = `[E_REAL_PREVIEW_UNAVAILABLE] ${
            err instanceof Error ? err.message : "no port"
          }`;
          const payload: RealPlaytestStatusPayload = {
            contract_id: contractId,
            url: "",
            port: 0,
            status: "ERROR",
            owned: false,
            message,
            updated_at: new Date().toISOString(),
          };
          this.emitRealPlaytestStatus(payload);
          return payload;
        }

        const app = await startAppPreview({ worktreeDir, port });
        const ready = await waitReady(port, {
          getStderr: () => app.stderr(),
        });
        if (!ready.ready) {
          await stopAppPreview(app);
          const stderrTail = ready.stderrTail.trim();
          const message = stderrTail
            ? `预览没能在时限内就绪。\n${stderrTail}`
            : "预览没能在时限内就绪。";
          const payload: RealPlaytestStatusPayload = {
            contract_id: contractId,
            url: "",
            port,
            status: "ERROR",
            owned: false,
            message,
            updated_at: new Date().toISOString(),
          };
          this.emitRealPlaytestStatus(payload);
          return payload;
        }

        this.appPreviews.set(contractId, app);
        return this.mountRealPreviewServer(contractId, {
          attachUrl: app.url,
        });
      }

      const staticRoot = findStaticPreviewRoot(worktreeDir);
      if (staticRoot) {
        return this.mountRealPreviewServer(contractId, {
          rootDir: staticRoot,
        });
      }

      const payload: RealPlaytestStatusPayload = {
        contract_id: contractId,
        url: "",
        port: 0,
        status: "ERROR",
        owned: false,
        message: NO_PREVIEW_PLAIN_MESSAGE,
        updated_at: new Date().toISOString(),
      };
      this.emitRealPlaytestStatus(payload);
      return payload;
    }

    // 5) 无 Worktree：保留产品壳桩页（兼容 S.6b 无业务仓库走通）
    const rootDir = path.join(
      this.repoRoot,
      ".stagent",
      "real-preview",
      contractId,
    );
    writeRealPlaytestStub(rootDir, input.title ?? "真机试玩");
    return this.mountRealPreviewServer(contractId, { rootDir });
  }

  private async mountRealPreviewServer(
    contractId: string,
    options: { rootDir?: string; attachUrl?: string },
  ): Promise<RealPlaytestStatusPayload> {
    const server = createRealPreviewServer({
      contractId,
      ...(options.rootDir === undefined ? {} : { rootDir: options.rootDir }),
      ...(options.attachUrl === undefined
        ? {}
        : { attachUrl: options.attachUrl }),
      onStatusChange: (payload) => {
        this.emitRealPlaytestStatus(payload);
      },
    });
    const handle = await server.start();
    this.realPreviews.set(contractId, server);

    const contract = this.orchestrator.getStore().get(contractId);
    if (
      contract &&
      contract.lifecycle_state === "AUDITED" &&
      contract.approval.status === "APPROVED"
    ) {
      this.publishPresentationState(contract, {
        stopping_requested: this.stoppingContracts.has(contractId),
        evidence: readLatestEvidenceSignal(this.repoRoot, contractId),
        target_branch_ahead: this.targetAdvancedContracts.has(contractId),
        real_preview_running: true,
      });
    }

    return {
      contract_id: contractId,
      url: handle.url,
      port: handle.port,
      status: "RUNNING",
      owned: handle.owned,
      updated_at: new Date().toISOString(),
    };
  }

  async stopRealPlaytest(
    contractId: string,
  ): Promise<RealPlaytestStatusPayload> {
    const id = contractId.trim();
    const app = this.appPreviews.get(id);
    if (app) {
      try {
        await stopAppPreview(app);
      } catch {
        // 回收尽最大努力
      }
      this.appPreviews.delete(id);
    }
    const server = this.realPreviews.get(id);
    const prev = server?.handle;
    if (server) {
      await server.stop();
      this.realPreviews.delete(id);
    }
    const contract = this.orchestrator.getStore().get(id);
    if (contract) {
      this.publishPresentationState(contract, {
        stopping_requested: this.stoppingContracts.has(id),
        evidence: readLatestEvidenceSignal(this.repoRoot, id),
        target_branch_ahead: this.targetAdvancedContracts.has(id),
        real_preview_running: false,
      });
    }
    return {
      contract_id: id,
      url: prev?.url ?? "",
      port: prev?.port ?? 0,
      status: "STOPPED",
      owned: prev?.owned ?? false,
      updated_at: new Date().toISOString(),
    };
  }

  /** Evidence 生成广播：携带结论，供控制台决定是否点亮「核销」 */
  emitEvidenceReady(contractId: string, evidence: EvidenceBundle): number {
    return this.broadcast("EVIDENCE_READY", {
      contract_id: contractId,
      evidence_id: evidence.evidence_id,
      verdict: evidence.verdict.status,
      can_merge: evidence.verdict.can_merge,
    });
  }

  private rejectUpgrade(
    socket: import("node:net").Socket,
    status: number,
    message: string,
  ): void {
    socket.write(
      `HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    );
    socket.destroy();
  }

  private handleUpgrade(
    req: http.IncomingMessage,
    socket: import("node:net").Socket,
    head: Buffer,
  ): void {
    // Host 头必须是回环地址（DNS Rebinding 防线：重绑定后请求不带 Origin，
    // 唯一可靠的判别是 Host 头）
    if (!isLocalHostAuthority(req.headers.host)) {
      this.rejectUpgrade(socket, 403, "Forbidden");
      return;
    }

    // Origin 校验仍在 Upgrade 阶段硬阻断（防跨站 WS 劫持）
    const origin = req.headers.origin;
    // Demo 预览来源额外拦截：sandbox iframe 的 "null" 源与 4100~4110 端口
    if (isDemoPreviewOrigin(origin) || isRealPreviewOrigin(origin)) {
      this.rejectUpgrade(socket, 403, "Forbidden");
      return;
    }
    if (!isLocalOrigin(origin)) {
      this.rejectUpgrade(socket, 403, "Forbidden");
      return;
    }

    // 连接速率限制（G-12 防 DoS）：单 IP 滑窗计数，超限拒绝
    const remote = req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    const windowStart = now - this.connectionWindowMs;
    const recent = (this.connectionWindows.get(remote) ?? []).filter(
      (t) => t >= windowStart,
    );
    if (recent.length >= this.maxConnectionsPerWindow) {
      this.connectionWindows.set(remote, recent);
      this.rejectUpgrade(socket, 429, "Too Many Requests");
      return;
    }
    recent.push(now);
    this.connectionWindows.set(remote, recent);

    // 并发客户端总数上限
    if (this.clients.size >= this.maxClients) {
      this.rejectUpgrade(socket, 503, "Service Unavailable");
      return;
    }

    // 注意：此处不再读取 Authorization 头或 ?token= query。
    // 浏览器原生 WebSocket 无法携带自定义头；query 中的 Token 会进入
    // 访问日志与历史记录。鉴权统一在连接建立后的第一帧 AUTH 完成，
    // 失败 / 超时均以 4401（WS_CLOSE_UNAUTHORIZED）断开。
    if (!this.wss) {
      this.rejectUpgrade(socket, 503, "Service Unavailable");
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.wss?.emit("connection", ws, req);
    });
  }

  private handleConnection(ws: WebSocket): void {
    type TrackedSocket = WebSocket & {
      lastSeen?: number;
      authenticated?: boolean;
    };
    const tracked = ws as TrackedSocket;
    this.clients.add(ws);
    tracked.lastSeen = Date.now();
    tracked.authenticated = false;

    const sendError = (code: string, message: string): void => {
      ws.send(JSON.stringify(createFrame("ERROR", { code, message })));
    };
    const rejectUnauthorized = (reason: string): void => {
      sendError("E_UNAUTHORIZED", reason);
      ws.close(WS_CLOSE_UNAUTHORIZED, "Unauthorized");
    };

    // 首帧 AUTH 超时：未在时限内完成鉴权即断开
    const authTimer = setTimeout(() => {
      if (!tracked.authenticated) {
        rejectUnauthorized("AUTH frame required within auth timeout");
      }
    }, this.authTimeoutMs);
    authTimer.unref?.();

    ws.on("message", (raw) => {
      tracked.lastSeen = Date.now();
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        sendError("INVALID_FRAME", "Frame must be valid JSON");
        if (!tracked.authenticated) {
          ws.close(WS_CLOSE_UNAUTHORIZED, "Unauthorized");
        }
        return;
      }

      if (!isIpcFrame(parsed)) {
        sendError("UNKNOWN_FRAME_TYPE", "Unsupported frame type");
        if (!tracked.authenticated) {
          ws.close(WS_CLOSE_UNAUTHORIZED, "Unauthorized");
        }
        return;
      }

      // 未鉴权连接：唯一合法帧是 AUTH，其余一律以 4401 断开
      if (!tracked.authenticated) {
        if (parsed.type !== "AUTH") {
          rejectUnauthorized("First frame must be AUTH");
          return;
        }
        const payload = parsed.payload as Partial<AuthPayload> | undefined;
        const token = typeof payload?.token === "string" ? payload.token : null;
        if (!verifySessionToken(token, this.sessionToken)) {
          rejectUnauthorized("Invalid session token");
          return;
        }
        tracked.authenticated = true;
        clearTimeout(authTimer);
        ws.send(JSON.stringify(createFrame("AUTH_OK")));
        // TASK-D.3：鉴权通过即回放持久化展示态，前端无需再拉一次接口
        this.replayPresentationState(ws);
        return;
      }

      // 已鉴权连接：帧方向门禁（§6.1 帧字典的收发方约束）。
      // 客户端只允许发送 direction 含 client->server 的帧（PING、CHAT_EVENT），
      // 伪造 server->client 帧（如 PONG / CONTRACT_UPDATE）拒绝并保持连接。
      if (!isClientToServerAllowed(parsed.type)) {
        sendError(
          "FRAME_DIRECTION_FORBIDDEN",
          `Frame type ${parsed.type} is server->client only`,
        );
        return;
      }

      // 规范 PASS-4：客户端每 5s 发送 PING，服务端立即回 PONG
      if (parsed.type === "PING") {
        ws.send(JSON.stringify(createFrame("PONG")));
      }
    });

    ws.on("close", () => {
      clearTimeout(authTimer);
      this.clients.delete(ws);
    });
    ws.on("error", () => {
      clearTimeout(authTimer);
      this.clients.delete(ws);
    });
  }

  private getReleaseManager(): ReleaseManager {
    if (!this.releaseManager) {
      this.releaseManager = new ReleaseManager({
        repoRoot: this.repoRoot,
        vault: this.vault ?? getActiveVault(),
      });
    }
    return this.releaseManager;
  }

  /**
   * TASK-J.19：DN-2 依赖意外卡 HTTP。
   * - GET  /api/design/:contractId/dependency-surprise
   * - POST /api/design/:contractId/dependency-allow  → resolveDesignDependencyAllow
   * - POST /api/design/:contractId/dependency-deny   → abort（不插依赖桩）
   * 不路由到 resume；不改派工面。
   */
  private async handleDesign(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    const match = pathname.match(
      /^\/api\/design\/([^/]+)\/(dependency-surprise|dependency-allow|dependency-deny)$/,
    );
    if (!match) {
      this.sendJson(res, 404, { error: "Not Found", path: pathname });
      return;
    }
    const contractId = decodeURIComponent(match[1]!);
    const action = match[2]!;
    const store = this.orchestrator.getStore();
    const contract = store.get(contractId);
    if (!contract) {
      this.sendJson(res, 404, {
        error: "Contract not found",
        contract_id: contractId,
      });
      return;
    }

    if (method === "GET" && action === "dependency-surprise") {
      const surprise = readDesignDependencySurprise(this.repoRoot, contractId);
      if (!surprise) {
        this.sendJson(res, 404, {
          error: "No DESIGN_NEEDS_DEPENDENCY surprise",
          code: "E_DESIGN_SURPRISE_MISSING",
          contract_id: contractId,
        });
        return;
      }
      this.sendJson(res, 200, {
        ok: true,
        surprise,
        lifecycle_state: contract.lifecycle_state,
      });
      return;
    }

    if (method === "POST" && action === "dependency-deny") {
      if (contract.lifecycle_state !== "PENDING_RESUME") {
        this.sendJson(res, 409, {
          error: `expected PENDING_RESUME, got ${contract.lifecycle_state}`,
          code: "E_INVALID_STATE_TRANSITION",
        });
        return;
      }
      const suspensionPath = path.join(
        this.repoRoot,
        ".stagent",
        "records",
        contractId,
        "suspension.json",
      );
      let suspensionReason: string | null = null;
      try {
        if (fs.existsSync(suspensionPath)) {
          const raw = JSON.parse(fs.readFileSync(suspensionPath, "utf8")) as {
            reason?: string;
          };
          suspensionReason = raw.reason ?? null;
        }
      } catch {
        suspensionReason = null;
      }
      if (suspensionReason !== "DESIGN_NEEDS_DEPENDENCY") {
        this.sendJson(res, 409, {
          error: "suspension is not DESIGN_NEEDS_DEPENDENCY",
          code: "E_DESIGN_SURPRISE_MISMATCH",
          suspension_reason: suspensionReason,
        });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          reviewer?: string;
          reason?: string;
        };
        const aborted = await this.orchestrator.abort(contractId, {
          reviewer: body.reviewer ?? "local-user",
          reason:
            body.reason ??
            "DN-2: user denied new dependency; aborting without dependency stub",
        });
        clearDesignDependencySurprise(this.repoRoot, contractId);
        this.emitContractUpdate(aborted);
        this.sendJson(res, 200, {
          ok: true,
          choice: "deny",
          contract: aborted,
        });
      } catch (err) {
        this.sendActionError(res, err);
      }
      return;
    }

    if (method === "POST" && action === "dependency-allow") {
      if (contract.lifecycle_state !== "PENDING_RESUME") {
        this.sendJson(res, 409, {
          error: `expected PENDING_RESUME, got ${contract.lifecycle_state}`,
          code: "E_INVALID_STATE_TRANSITION",
        });
        return;
      }
      const suspensionPath = path.join(
        this.repoRoot,
        ".stagent",
        "records",
        contractId,
        "suspension.json",
      );
      let suspensionReason: string | null = null;
      try {
        if (fs.existsSync(suspensionPath)) {
          const raw = JSON.parse(fs.readFileSync(suspensionPath, "utf8")) as {
            reason?: string;
          };
          suspensionReason = raw.reason ?? null;
        }
      } catch {
        suspensionReason = null;
      }
      if (suspensionReason !== "DESIGN_NEEDS_DEPENDENCY") {
        this.sendJson(res, 409, {
          error: "suspension is not DESIGN_NEEDS_DEPENDENCY",
          code: "E_DESIGN_SURPRISE_MISMATCH",
          suspension_reason: suspensionReason,
        });
        return;
      }

      const body = (await this.readJsonBody(req)) as {
        dependencies?: Array<{ name: string; version: string; why: string }>;
        original_stub_id?: string;
        reason?: string;
      };
      const surprise = readDesignDependencySurprise(this.repoRoot, contractId);
      const dependencies =
        Array.isArray(body.dependencies) && body.dependencies.length > 0
          ? body.dependencies
          : (surprise?.dependencies ?? []);
      if (dependencies.length === 0) {
        this.sendJson(res, 400, {
          error: "dependencies required",
          code: "E_NO_DEPENDENCY",
        });
        return;
      }

      const plan = readPlan(this.repoRoot);
      if (!plan) {
        this.sendJson(res, 404, {
          error: "project plan not found",
          code: "E_PLAN_INVALID",
        });
        return;
      }

      let originalStubId =
        (typeof body.original_stub_id === "string" && body.original_stub_id) ||
        surprise?.original_stub_id ||
        stubIdFromContract(contract);
      if (!originalStubId) {
        const byContract = plan.contracts.find(
          (c) => c.contract_id === contractId,
        );
        originalStubId = byContract?.stub_id ?? null;
      }
      if (!originalStubId) {
        this.sendJson(res, 400, {
          error: "original_stub_id required",
          code: "E_STUB_NOT_FOUND",
        });
        return;
      }

      const ledger = readSchemeLedger(this.repoRoot);
      const scheme = ledger?.state.draft
        ? {
            scheme_id: ledger.state.draft.scheme_id,
            scheme_revision: ledger.state.draft.scheme_revision,
            size_hint: ledger.state.draft.size_hint,
            goals: ledger.state.draft.goals,
            out_of_scope: ledger.state.draft.out_of_scope,
            modules: ledger.state.draft.modules,
            entities: ledger.state.draft.entities,
            acceptance: ledger.state.draft.acceptance,
          }
        : synthesizeSchemeFromPlan(plan);

      const existingDirs: string[] = [];
      for (const d of ["src", "tests", "docs", "daemon"]) {
        if (fs.existsSync(path.join(this.repoRoot, d))) existingDirs.push(d);
      }
      let hasTestScript = false;
      try {
        const pkgPath = path.join(this.repoRoot, "package.json");
        if (fs.existsSync(pkgPath)) {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
            scripts?: Record<string, string>;
          };
          hasTestScript = typeof pkg.scripts?.["test"] === "string";
        }
      } catch {
        hasTestScript = false;
      }
      const repoFacts: RepoFacts = {
        has_test_script: hasTestScript,
        has_modules_yaml: fs.existsSync(
          path.join(this.repoRoot, "docs", "system", "modules.yaml"),
        ),
        existing_dirs: existingDirs,
      };

      try {
        const resolved = await this.orchestrator.resolveDesignDependencyAllow(
          contractId,
          {
            plan,
            scheme,
            repoFacts,
            originalStubId,
            dependencies,
            ...(body.reason ? { reason: body.reason } : {}),
          },
        );
        clearDesignDependencySurprise(this.repoRoot, contractId);
        this.emitContractUpdate(resolved.aborted);
        // L.9：ABORTED → 桩 aborted；必要时触发重新分解（与 abort 路由对齐）
        let redecompose_requested = false;
        const abortedStubId =
          stubIdFromContract(resolved.aborted) ?? originalStubId;
        if (abortedStubId) {
          const sync = applyContractStubTerminal(
            this.repoRoot,
            abortedStubId,
            "aborted",
            resolved.aborted.contract_id,
          );
          if (sync?.redecompose && sync.plan) {
            const req = triggerRedecomposeIfNeeded(
              this.repoRoot,
              sync.plan,
              abortedStubId,
              resolved.aborted.contract_id,
            );
            redecompose_requested = Boolean(req);
          }
        }
        this.sendJson(res, 200, {
          ok: true,
          choice: "allow",
          contract: resolved.aborted,
          dependency_stub_id: resolved.dependencyStubId,
          plan: resolved.plan,
          contract_bytes_unchanged:
            resolved.contractBytesBeforeAllow ===
            resolved.contractBytesAfterAllow,
          redecompose_requested,
        });
      } catch (err) {
        this.sendActionError(res, err);
      }
      return;
    }

    this.sendJson(res, 405, { error: "Method Not Allowed" });
  }

  /**
   * TASK-L.15：发布 API
   * TASK-L.16：线上问题回流
   * POST /api/releases — 草稿
   * POST /api/releases/:id/run — 执行
   * POST /api/releases/:id/rollback — 手动回滚（新建发布）
   * POST /api/releases/:id/ask-ai — 「让 AI 看看」插 system 修复桩
   * GET  /api/releases — 列表 + 目标
   * GET  /api/releases/targets — 仅目标
   * GET  /api/releases/incidents — 未插桩的线上事故
   */
  private async handleReleases(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    const mgr = this.getReleaseManager();
    try {
      if (method === "GET" && pathname === "/api/releases/targets") {
        this.sendJson(res, 200, { targets: loadReleaseTargets(this.repoRoot) });
        return;
      }
      if (method === "GET" && pathname === "/api/releases") {
        this.sendJson(res, 200, {
          releases: mgr.list(),
          targets: loadReleaseTargets(this.repoRoot),
        });
        return;
      }
      // TASK-L.16：须在 /:id 之前匹配
      if (method === "GET" && pathname === "/api/releases/incidents") {
        this.sendJson(res, 200, {
          releases: mgr.listOpenIncidents(),
        });
        return;
      }
      if (method === "POST" && pathname === "/api/releases") {
        const body = (await this.readJsonBody(req)) as {
          target_id?: string;
          commit_sha?: string;
        };
        if (!body.target_id || !body.commit_sha) {
          this.sendJson(res, 400, {
            error: "target_id and commit_sha are required",
            code: "E_RELEASE_BAD_REQUEST",
          });
          return;
        }
        const draft = await mgr.createDraft({
          target_id: body.target_id,
          commit_sha: body.commit_sha,
        });
        this.sendJson(res, 200, { release: draft });
        return;
      }

      const runMatch = pathname.match(/^\/api\/releases\/([^/]+)\/run$/);
      if (method === "POST" && runMatch) {
        const id = decodeURIComponent(runMatch[1]!);
        const release = await mgr.run(id);
        this.sendJson(res, 200, { release });
        return;
      }
      const rbMatch = pathname.match(/^\/api\/releases\/([^/]+)\/rollback$/);
      if (method === "POST" && rbMatch) {
        const id = decodeURIComponent(rbMatch[1]!);
        const release = await mgr.rollback(id);
        this.sendJson(res, 200, { release });
        return;
      }
      // TASK-L.16：「让 AI 看看」——服务端 applyPlanPatch(add_stub)；HTTP /plan/patch 禁 add_stub
      const askMatch = pathname.match(/^\/api\/releases\/([^/]+)\/ask-ai$/);
      if (method === "POST" && askMatch) {
        const id = decodeURIComponent(askMatch[1]!);
        const result = await mgr.askAiForIncident(id);
        this.sendJson(res, 200, {
          release: result.release,
          plan: result.plan,
          stub_id: result.stub_id,
        });
        return;
      }
      const getMatch = pathname.match(/^\/api\/releases\/([^/]+)$/);
      if (method === "GET" && getMatch) {
        const id = decodeURIComponent(getMatch[1]!);
        const release = mgr.get(id);
        if (!release) {
          this.sendJson(res, 404, {
            error: "Not Found",
            code: "E_RELEASE_NOT_FOUND",
          });
          return;
        }
        this.sendJson(res, 200, { release });
        return;
      }
      if (method === "DELETE" && getMatch) {
        const id = decodeURIComponent(getMatch[1]!);
        mgr.cancelDraft(id);
        this.sendJson(res, 200, { ok: true });
        return;
      }

      this.sendJson(res, 404, { error: "Not Found", path: pathname });
    } catch (err) {
      if (err instanceof ReleaseInvariantError) {
        const status =
          err.code === "E_RELEASE_NOT_FOUND"
            ? 404
            : err.code === "E_RELEASE_MISSING_SECRETS" ||
                err.code === "E_RELEASE_INV2" ||
                err.code === "E_RELEASE_INV3"
              ? 409
              : 400;
        this.sendJson(res, status, { error: err.message, code: err.code });
        return;
      }
      this.sendJson(res, 500, { error: (err as Error).message });
    }
  }

  private isAuthorized(req: http.IncomingMessage): boolean {
    // HTTP API 仅接受 Authorization: Bearer（非浏览器客户端可用）。
    // 绝不接受 ?token= query（规范 TASK-D.1 FAIL：query 会进入访问日志与浏览器历史）
    // 注意：受限 mcpToken 绝不能通过本方法，严格限制在 /api/mcp 端点，杜绝 Worker 越权访问控制台 API
    const authHeader = req.headers.authorization;
    const headerToken =
      typeof authHeader === "string" && authHeader.startsWith("Bearer ")
        ? authHeader.slice("Bearer ".length).trim()
        : null;
    return verifySessionToken(headerToken, this.sessionToken);
  }

  /**
   * TASK-W.8 / TASK-P1.11: 受管 MCP 端点专用鉴权与权限隔离。
   * 双轨认证（最小权限原则）：
   * 1. Worker 进程凭受限 mcpToken 通行，严格限制在 /api/mcp 路由上调用已声明白名单工具；
   *    严格禁止 mcpToken 越权访问任何管理控制台 API（如 /api/contracts、/api/supervisor 等）。
   * 2. 控制台 / 调试工具凭主 sessionToken 亦可通行。
   */
  private isMcpAuthorized(req: http.IncomingMessage): boolean {
    const authHeader = req.headers.authorization;
    const headerToken =
      typeof authHeader === "string" && authHeader.startsWith("Bearer ")
        ? authHeader.slice("Bearer ".length).trim()
        : null;
    if (!headerToken) return false;
    if (this.mcpToken && verifySessionToken(headerToken, this.mcpToken)) {
      return true;
    }
    return verifySessionToken(headerToken, this.sessionToken);
  }

  readJsonBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      let raw = "";
      const limit = 1024 * 1024;
      req.on("data", (chunk: Buffer) => {
        raw += chunk.toString("utf-8");
        if (raw.length > limit) {
          reject(new Error("Request body exceeds 1 MiB limit"));
          req.destroy();
        }
      });
      req.on("end", () => {
        if (!raw.trim()) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(raw));
        } catch {
          reject(new Error("Invalid JSON body"));
        }
      });
      req.on("error", reject);
    });
  }

  /** TASK-W.7：懒建自助注册服务（首次访问 `/api/workers*` 时才触碰 `.stagent/`） */
  private workerRegistrationService(): WorkerRegistrationService {
    if (this.workerRegistration === null) {
      this.workerRegistration = new WorkerRegistrationService({
        repoRoot: this.repoRoot,
        registry: this.workerRegistry,
      });
    }
    return this.workerRegistration;
  }

  /** TASK-W.7：Worker 自助注册 / 探测的 HTTP 入口 */
  private async handleWorkers(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    const match = /^\/api\/workers(?:\/([^/]+))?(?:\/(verify))?$/.exec(
      pathname,
    );
    if (match === null) {
      this.sendJson(res, 404, { error: "Not Found" });
      return;
    }
    const rawId = match[1];
    const adapterId = rawId === undefined ? null : decodeURIComponent(rawId);
    const isVerify = match[2] === "verify";

    try {
      const service = this.workerRegistrationService();

      if (method === "GET" && adapterId === null) {
        this.sendJson(res, 200, { workers: service.list() });
        return;
      }
      if (method === "GET" && adapterId !== null && !isVerify) {
        this.sendJson(res, 200, service.get(adapterId));
        return;
      }
      if (method === "POST" && adapterId === null) {
        const body = await this.readJsonBody(req);
        this.sendJson(res, 201, service.register(body));
        return;
      }
      if (method === "POST" && adapterId !== null && isVerify) {
        const body = (await this.readJsonBody(req)) as {
          target_mode?: unknown;
        };
        const target = body.target_mode ?? "SANDBOX_ENFORCED";
        if (target !== "SANDBOX_ENFORCED" && target !== "GATEWAY_ENFORCED") {
          this.sendJson(res, 400, {
            error: `target_mode 只能是 SANDBOX_ENFORCED / GATEWAY_ENFORCED（收到 ${String(target)}）`,
            code: "E_PROBE_TARGET_INVALID",
          });
          return;
        }
        const outcome = await service.verify(adapterId, {
          target_mode: target,
        });
        this.sendJson(res, 200, outcome);
        return;
      }
      this.sendJson(res, 405, { error: "Method Not Allowed" });
    } catch (err) {
      if (err instanceof WorkerRegistrationError) {
        this.sendJson(res, workerRegistrationHttpStatus(err.code), {
          error: err.message,
          code: err.code,
          message: err.message,
        });
        return;
      }
      this.sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * TASK-P1.18：Nonce HTTP 验收 / 运维探口。
   * 鉴权已在路由入口用 isAuthorized 完成；此处只做方法限制与薄封装分发。
   * 签发条件仍按合同权威 control_mode 判断，不改编排器，不伪造 Nonce。
   */
  private async handleNonceProbe(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, {
        error: "Method Not Allowed",
        path: pathname,
      });
      return;
    }
    let body: unknown;
    try {
      body = await this.readJsonBody(req);
    } catch (err) {
      this.sendJson(res, 400, {
        error: (err as Error).message,
        code: "E_NONCE_PROBE_PARAM_INVALID",
      });
      return;
    }
    const result = dispatchNonceProbe({
      pathname,
      body,
      store: getDefaultWitnessNonceStore({ repoRoot: this.repoRoot }),
      lookupContract: (contractId) => {
        const contract = this.orchestrator.getStore().get(contractId);
        if (!contract) {
          return { found: false };
        }
        return {
          found: true,
          control_mode: contract.worker_spec.control_mode,
          contract_revision: contract.contract_revision,
        };
      },
    });
    this.sendJson(res, result.status, result.body);
  }

  sendJson(res: http.ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  }

  /**
   * 合同动作错误统一出口：并发/状态冲突映射 409（Conflict），
   * 其余仍为 400。错误码随响应回传，便于控制台区分「前置条件不足」与「手慢了」。
   */
  sendActionError(res: http.ServerResponse, err: unknown): void {
    const error = err as Error & { code?: string };
    const conflict =
      error?.code === "E_INVALID_STATE_TRANSITION" ||
      error?.code === "E_CONCURRENT_OPERATION" ||
      error?.code === "E_ILLEGAL_NODE_TRANSITION" ||
      error?.code === "E_UPSTREAM_NOT_ILLUMINATED" ||
      error?.code === "E_REPLAY_CONFLICT";
    this.sendJson(res, conflict ? 409 : 400, {
      error: error?.message ?? String(err),
      ...(error?.code === undefined ? {} : { code: error.code }),
    });
  }

  /**
   * 验证通过后启动活跃 Worktree 监听：外部改动 → Evidence STALE（TASK-B.2）。
   */
  async armEvidenceWatcher(
    contractId: string,
    evidenceId: string,
  ): Promise<void> {
    // 关键收紧点 1：同 contractId 重复武装时先释放旧资源，杜绝同 key 双 watcher 泄漏
    if (this.armedWatchers.has(contractId)) {
      await this.stopEvidenceWatcher(contractId);
    }

    const worktreePath = path.join(
      this.repoRoot,
      ".stagent",
      "worktrees",
      `task-${contractId}`,
    );
    const evidencePath = path.join(
      this.repoRoot,
      ".stagent",
      "evidence",
      `${contractId}-${evidenceId}.json`,
    );
    if (!fs.existsSync(evidencePath)) return;

    const engine = new EvidenceInvalidationEngine(worktreePath);
    engine.register(contractId, evidencePath);

    const watcher = new WorktreeWatcher({
      worktreePath,
      onChange: (changed) => {
        const results = engine.handleChanges(changed);
        // TASK-C.7 §3.4：外部改码不只让 Evidence 失效，也要把相关节点
        // 由绿变灰（STALE_REVERIFY）；这是 Node 级与 Evidence 级的同源降级。
        this.graphEngine.markStale(changed);
        const relativeChanged = changed.map((p) => {
          const rel = path.relative(worktreePath, p);
          return rel.split(path.sep).join("/");
        });
        for (const hit of results) {
          if (!hit.stale) continue;
          // 规范 §6.1 帧：证据失效的权威通知通道（C.4 扩展超集：包含 worktree_path 与 changed_paths）
          this.broadcast("EVIDENCE_STATUS_CHANGED", {
            contract_id: hit.contractId,
            evidence_id: evidenceId,
            status: "STALE",
            reason_code: "EVIDENCE_STALE",
            message:
              "Worktree changed after verification; evidence marked STALE and merge disabled",
            worktree_path: worktreePath,
            changed_paths: relativeChanged,
          });
          // 历史扩展帧：保留至 C.x 完成迁移（协议"至少包括"允许扩展帧并存）
          this.broadcast("SCOPE_ALERT", {
            contract_id: hit.contractId,
            code: "E_EVIDENCE_STALE",
            message:
              "Worktree changed after verification; evidence marked STALE and merge disabled",
          });
        }
      },
    });
    watcher.start();
    // 关键收紧点 1：生产路径武装后等待 Watcher 底层就绪，杜绝武装即写入时的事件遗漏与竞态盲区
    // 就绪超时不阻断武装：降级继续，合并前兜底（证据指纹复核）仍在
    const ready = await watcher.waitUntilReady();
    if (!ready) {
      console.warn(
        `[evidence-watcher] 武装未就绪（contract=${contractId}, root=${worktreePath}），降级继续，合并前兜底仍在`,
      );
    }
    this.armedWatchers.set(contractId, {
      watcher,
      engine,
      evidenceId,
      worktreePath,
    });
  }

  async stopEvidenceWatcher(contractId?: string): Promise<void> {
    if (contractId !== undefined) {
      const entry = this.armedWatchers.get(contractId);
      if (entry) {
        await entry.watcher.stop();
        this.armedWatchers.delete(contractId);
      }
      return;
    }
    await this.stopAllEvidenceWatchers();
  }

  private async stopAllEvidenceWatchers(): Promise<void> {
    const entries = [...this.armedWatchers.values()];
    this.armedWatchers.clear();
    await Promise.all(entries.map((e) => e.watcher.stop()));
  }

  /** 测试自省：当前受武装监听的 contractId 列表 */
  getArmedContractIds(): string[] {
    return [...this.armedWatchers.keys()];
  }

  private fileContext(
    contractId: string | null | undefined,
  ): FileAccessContext {
    if (!contractId) {
      return { repoRoot: this.repoRoot, contract: null, worktreePath: null };
    }
    const contract = this.orchestrator.getStore().get(contractId);
    if (!contract) throw new Error(`contract not found: ${contractId}`);
    const worktreePath = getWorktreePath(this.repoRoot, contractId);
    if (!fs.existsSync(worktreePath)) throw new Error("合同 Worktree 不存在");
    return { repoRoot: this.repoRoot, contract, worktreePath };
  }

  /**
   * Zero-Tool 只读守卫：取一次**已跟踪文件**的工作区状态指纹。
   *
   * 只看已跟踪文件（`--untracked-files=no`）是有意为之：
   * - Supervisor 账本目录 `.stagent/` 是未跟踪的运行时状态，不应因此误判；
   * - 真正要防的是"草案生成顺手改了业务代码"。
   * 非 git 目录 / git 不可用时返回 null（诊断失败不阻断主流程）。
   */
  private repoStatusFingerprint(): string | null {
    try {
      return execFileSync(
        "git",
        ["status", "--porcelain", "--untracked-files=no"],
        {
          cwd: this.repoRoot,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        },
      );
    } catch {
      return null;
    }
  }

  /**
   * `POST /api/supervisor/draft` —— 按需生成合同草案（L0 规则 / 可选 L1 补全）。
   *
   * 三条硬约束（本函数的存在理由）：
   * 1. **零落盘**：草案只回给前端，**不写** `.stagent/contracts`、不建 Worktree、
   *    不碰 git。用 `git status` 的前后指纹做运行时守卫，真被写脏就 500 并拒发草案。
   * 2. **独立账本**：费用只记 `SupervisorBudgetLedger.independent()`
   *    （`.stagent/supervisor-budget.json`），绝不碰 Worker 的合同账本；
   *    账本已熔断时返回 402 `BUDGET_EXHAUSTED`。
   * 3. **Zero-Tool**：不调用任何特权动作（批准 / 合并 / 执行命令）——
   *    这里连 orchestrator 都不 import 使用。
   */
  /**
   * TASK-C.22 / SSOT v2.0.2 §5.2.1：确认方案不可变快照。
   * POST /api/supervisor/scheme/freeze
   * GET  /api/supervisor/scheme/freeze?confirmation_id=...
   */
  private async handleSchemeSnapshot(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    parsedUrl: URL,
  ): Promise<void> {
    if (method === "GET") {
      const confirmationId =
        parsedUrl.searchParams.get("confirmation_id") ?? "";
      const snapshot = readSchemeSnapshot(this.repoRoot, confirmationId);
      if (!snapshot) {
        this.sendJson(res, 404, {
          error: "scheme_snapshot_not_found",
          code: "E_SCHEME_SNAPSHOT_NOT_FOUND",
        });
        return;
      }
      this.sendJson(res, 200, { snapshot });
      return;
    }
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    let body: {
      confirmation_id?: unknown;
      scheme?: unknown;
      demo?: unknown;
      decision?: unknown;
      scope_plan?: unknown;
      source_turns?: unknown;
      trust_tier?: unknown;
      shown_plain_text_sha256?: unknown;
    };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }

    const confirmationId =
      typeof body.confirmation_id === "string" ? body.confirmation_id : "";
    const scheme = body.scheme as Record<string, unknown> | undefined;
    const demo = body.demo as Record<string, unknown> | undefined;
    const decision = body.decision as Record<string, unknown> | undefined;
    const validDemoStatuses = new Set([
      "none",
      "building",
      "ready",
      "failed",
      "degraded_flowcard",
    ]);
    if (
      !scheme ||
      typeof scheme["scheme_id"] !== "string" ||
      typeof scheme["scheme_revision"] !== "number" ||
      !Number.isInteger(scheme["scheme_revision"]) ||
      scheme["scheme_revision"] < 1 ||
      !demo ||
      typeof demo["status"] !== "string" ||
      !validDemoStatuses.has(demo["status"]) ||
      !decision ||
      typeof decision["code"] !== "string" ||
      typeof decision["message"] !== "string" ||
      !["none", "interactive", "degraded"].includes(
        String(decision["demo_mode"]),
      )
    ) {
      this.sendJson(res, 400, {
        error: "invalid_scheme_snapshot",
        code: "E_SCHEME_SNAPSHOT_INVALID",
        message: "scheme / demo / decision 字段不完整",
      });
      return;
    }

    const scopePlanRaw = body.scope_plan;
    if (
      !scopePlanRaw ||
      typeof scopePlanRaw !== "object" ||
      typeof (scopePlanRaw as { plan_digest?: unknown }).plan_digest !==
        "string" ||
      !(scopePlanRaw as { plan_digest: string }).plan_digest
    ) {
      this.sendJson(res, 400, {
        error: "invalid_scheme_snapshot",
        code: "E_SCHEME_SNAPSHOT_INVALID",
        message: "scope_plan 必填（含 plan_digest）",
      });
      return;
    }
    const submittedPlan = scopePlanRaw as ScopePlan;

    const sourceTurns = parseSourceTurnRefs(body.source_turns);
    if (!sourceTurns.ok) {
      this.sendQuotesUnverified(res, sourceTurns.reason);
      return;
    }

    try {
      // 与预检同口径：先等基线扫落定，再用同一份脏区排除重算 digest，
      // 避免「扫描恰好插在预检与冻结之间」造成的假漂移（见 handleScopePreflight）。
      await this.ensureBaselineScan().catch(() => undefined);
      const schemeDraft =
        scheme as unknown as import("../src/lib/journey/scheme-draft").SchemeDraft;
      const freshPlan = assertScopePlanFreshForFreeze({
        repoRoot: this.repoRoot,
        scheme: schemeDraft,
        submitted: submittedPlan,
      });
      // P-201：按前端回传的已登记 id 与哈希，从 transcript 逐字封存原话；对不上即不冻结
      let transcript: ReturnType<typeof readTranscript>;
      try {
        transcript = readTranscript(this.repoRoot);
      } catch {
        this.sendQuotesUnverified(res, "transcript_unreadable");
        return;
      }
      const sealed = sealFrozenQuotes(transcript, sourceTurns.value);
      if (!sealed.ok) {
        this.sendQuotesUnverified(res, sealed.reason, sealed.turn_id);
        return;
      }
      const parsedTier = parseTrustTier(body.trust_tier);
      if (!parsedTier.ok) {
        this.sendJson(res, 400, {
          error: "invalid_scheme_snapshot",
          code: "E_SCHEME_SNAPSHOT_INVALID",
          message: "trust_tier 不是约定的信任档",
        });
        return;
      }
      // 请求省略时默认标准档，新冻结一定落档；旧快照无此段仍视为未选档。
      const trustTier: TrustTier = parsedTier.value ?? "standard";
      const parsedShown = parseShownPlainTextSha256(
        body.shown_plain_text_sha256,
      );
      if (!parsedShown.ok) {
        this.sendJson(res, 400, {
          error: "invalid_scheme_snapshot",
          code: "E_SCHEME_SNAPSHOT_INVALID",
          message: "shown_plain_text_sha256 不是 sha256 十六进制",
        });
        return;
      }
      // TASK-J.18b / GAP-W2：冻结时从账本拷贝完整墓地（含 revived）进快照 1.2
      const ledgerState = loadOrInitLedgerState(this.repoRoot);
      const ledgerGraveyard = ledgerState.graveyard;
      // TASK-J.32a：条目级回链取自账本 V2 草案，不从 v1 快照 scheme 推断。
      const backlinks = collectItemQuoteBacklinks(ledgerState.draft);
      const evaluated = evaluateSchemeItemBacklinks(
        backlinks.items,
        sealed.value,
      );
      if (!evaluated.ok) {
        this.sendQuotesUnverified(res, "turn_hash_mismatch", evaluated.turn_id);
        return;
      }
      const coveredCount = evaluated.verdicts.filter((v) => v.covered).length;
      const uncoveredCount = evaluated.verdicts.length - coveredCount;
      // TASK-J.54 / L-11：只对新快照执行验收门禁；历史 confirmation_id 保持幂等语义。
      // freshPlan 已由 assertScopePlanFreshForFreeze 重算；不调用会检查 frozen 的完整确认谓词。
      if (!readSchemeSnapshot(this.repoRoot, confirmationId)) {
        if (!hasQualifiedSchemeAcceptance(schemeDraft)) {
          this.sendJson(res, 422, {
            error: "scheme_acceptance_empty",
            code: "E_SCHEME_ACCEPTANCE_EMPTY",
            message: SCHEME_ACCEPTANCE_EMPTY_MESSAGE,
          });
          return;
        }
        const acceptanceQuality = evaluateSchemeAcceptanceQuality(
          schemeDraft,
          freshPlan,
        );
        if (!acceptanceQuality.ok) {
          this.sendJson(res, 422, {
            error: "scheme_acceptance_weak",
            code: "E_WEAK_ACCEPTANCE",
            message: WEAK_ACCEPTANCE_MESSAGE,
            reasons: acceptanceQuality.reasons,
          });
          return;
        }
      }
      const written = writeSchemeSnapshot(this.repoRoot, {
        confirmation_id: confirmationId,
        scheme: schemeDraft,
        demo: demo as unknown as import("../src/lib/journey/scheme-draft").DemoGate,
        decision: {
          code: decision["code"] as string,
          message: decision["message"] as string,
          demo_mode: decision["demo_mode"] as
            "none" | "interactive" | "degraded",
        },
        scope_plan: freshPlan,
        graveyard: ledgerGraveyard,
        frozen_quotes: sealed.value,
        trust_tier: trustTier,
        item_quote_backlinks: backlinks,
        ...(parsedShown.value === undefined
          ? {}
          : { shown_plain_text_sha256: parsedShown.value }),
      });
      // TASK-P1.15 / P115-P1：官方冻结成功（含同一 confirmation_id 的幂等 200）后
      // 回写台账 draft.frozen。不改冻结准入、不改快照 digest、不 bump scheme_revision。
      // 台账写入失败不推翻已写入的快照；再次冻结可走幂等 200 补写。
      markSchemeDraftFrozenCas(this.repoRoot);
      this.sendJson(res, written.idempotent ? 200 : 201, {
        snapshot_id: written.snapshot.snapshot_id,
        digest: written.snapshot.digest,
        idempotent: written.idempotent,
        frozen_quotes_count: written.snapshot.frozen_quotes?.quotes.length ?? 0,
        trust_tier: written.snapshot.trust_tier,
        item_quote_backlink_covered_count: coveredCount,
        item_quote_backlink_uncovered_count: uncoveredCount,
      });
    } catch (err) {
      if (err instanceof ScopePlanDriftError) {
        this.sendJson(res, 409, {
          error: "scope_plan_drift",
          code: err.code,
          message: err.message,
          scope_plan: err.scope_plan,
        });
        return;
      }
      if (err instanceof SchemeSnapshotConflictError) {
        this.sendJson(res, 409, {
          error: "scheme_confirmation_conflict",
          code: err.code,
          message: err.message,
        });
        return;
      }
      this.sendActionError(res, err);
    }
  }

  /**
   * P-201：冻结时原话清单校验失败。按 ADR-0018 §3.2 复用 `E_SCHEME_SNAPSHOT_MISMATCH`，
   * `reason` 区分具体原因；不写快照，确认事务据此不签合同。
   */
  private sendQuotesUnverified(
    res: http.ServerResponse,
    reason: FrozenQuotesFailureReason,
    turnId?: string,
  ): void {
    const listBroken =
      reason === "quotes_missing" ||
      reason === "quotes_malformed" ||
      reason === "quotes_duplicate" ||
      reason === "quotes_too_many";
    const message =
      reason === "quotes_empty"
        ? "这份方案还没有登记到你在右栏说的原话，暂时不能冻结。请先在右栏把需求说一遍。"
        : listBroken
          ? "确认请求里的原话清单不完整，方案没有冻结。请刷新页面后重新确认。"
          : "有一句你说过的话和登记记录对不上，方案没有冻结。请再确认一次；仍不行就把那句话重发后再确认。";
    this.sendJson(res, 409, {
      error: "scheme_quotes_unverified",
      code: "E_SCHEME_SNAPSHOT_MISMATCH",
      reason,
      ...(turnId === undefined ? {} : { turn_id: turnId }),
      message,
    });
  }

  /**
   * TASK-J.32b：确认前只读预览。
   * POST /api/supervisor/scheme/backlink-preview
   * 复用 collectItemQuoteBacklinks + evaluateSchemeItemBacklinks，
   * 以及封存时同一套 sealFrozenQuotes；不写快照、不触发封存、无副作用。
   */
  private async handleSchemeBacklinkPreview(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    let body: { source_turns?: unknown };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }

    const emptyFrozen: FrozenQuotes = {
      source: "intent-compiler-transcript",
      sealed_through_seq: 0,
      quotes: [],
    };
    let frozen: FrozenQuotes = emptyFrozen;
    const rawTurns = body.source_turns;
    if (
      rawTurns !== undefined &&
      rawTurns !== null &&
      !(Array.isArray(rawTurns) && rawTurns.length === 0)
    ) {
      const parsed = parseSourceTurnRefs(rawTurns);
      if (!parsed.ok) {
        this.sendJson(res, 200, {
          ok: false,
          reason: parsed.reason,
          message: "确认前预览用的原话清单不完整，没有改任何封存。",
        });
        return;
      }
      let transcript: ReturnType<typeof readTranscript>;
      try {
        transcript = readTranscript(this.repoRoot);
      } catch {
        this.sendJson(res, 200, {
          ok: false,
          reason: "transcript_unreadable",
          message: "暂时读不到已登记的原话，没有改任何封存。",
        });
        return;
      }
      const sealed = sealFrozenQuotes(transcript, parsed.value);
      if (!sealed.ok) {
        this.sendJson(res, 200, {
          ok: false,
          reason: sealed.reason,
          ...(sealed.turn_id === undefined ? {} : { turn_id: sealed.turn_id }),
          message: "有一句原话和登记记录对不上，不能标已覆盖。没有改任何封存。",
        });
        return;
      }
      frozen = sealed.value;
    }

    const ledgerState = loadOrInitLedgerState(this.repoRoot);
    const backlinks = collectItemQuoteBacklinks(ledgerState.draft);
    const evaluated = evaluateSchemeItemBacklinks(backlinks.items, frozen);
    if (!evaluated.ok) {
      this.sendJson(res, 200, {
        ok: false,
        reason: "hash_mismatch",
        item_id: evaluated.item_id,
        turn_id: evaluated.turn_id,
        message: "有一句原话和登记记录对不上，不能标已覆盖。没有改任何封存。",
      });
      return;
    }
    const items = evaluated.verdicts.map((verdict) => ({
      ...verdict,
      label: schemeItemPreviewLabel(ledgerState.draft, verdict.id),
    }));
    const coveredCount = items.filter((item) => item.covered).length;
    this.sendJson(res, 200, {
      ok: true,
      items,
      quotes: frozen.quotes.map((quote) => ({
        turn_id: quote.turn_id,
        seq: quote.seq,
        ...(quote.user_alias_seq === undefined
          ? {}
          : { user_alias_seq: quote.user_alias_seq }),
        text: quote.text,
        turn_text_sha256: quote.turn_text_sha256,
      })),
      covered_count: coveredCount,
      uncovered_count: items.length - coveredCount,
    });
  }

  /**
   * TASK-J.4：范围预检。只读、零模型、零落盘；鉴权同 /api/supervisor/draft。
   */
  private async handleScopePreflight(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    let body: { scheme?: unknown; decisions?: unknown; stub_id?: unknown };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }
    const scheme = body.scheme as Record<string, unknown> | undefined;
    if (
      !scheme ||
      typeof scheme["scheme_revision"] !== "number" ||
      !Number.isInteger(scheme["scheme_revision"]) ||
      scheme["scheme_revision"] < 1
    ) {
      this.sendJson(res, 400, {
        error: "invalid_scheme",
        message: "scheme.scheme_revision 必填且为正整数",
      });
      return;
    }
    try {
      // 范围计划会读基线里的脏区排除（未跟踪/未保存文件），而基线扫是启动时
      // 后台跑的。若预检在扫描落盘前算、冻结在落盘后重算，plan_digest 会无故变化
      // → 假漂移 409。这里先等基线稳定，保证预检与冻结基于同一份基线。
      await this.ensureBaselineScan().catch(() => undefined);
      // TASK-L.9：可选 stub_id → 桩视图预检；缺省时若有计划则用 nextStub
      let stub: import("../src/lib/project/project-plan").ContractStub | null =
        null;
      const plan = readPlan(this.repoRoot);
      if (typeof body.stub_id === "string" && body.stub_id && plan) {
        stub = plan.contracts.find((c) => c.stub_id === body.stub_id) ?? null;
      } else if (plan) {
        stub = nextStub(plan);
      }
      const scope_plan = preflightScopePlan({
        repoRoot: this.repoRoot,
        scheme:
          scheme as unknown as import("../src/lib/journey/scheme-draft").SchemeDraft,
        ...(body.decisions && typeof body.decisions === "object"
          ? {
              decisions:
                body.decisions as import("../src/lib/journey/scope-plan").ScopePlanDecisions,
            }
          : {}),
        ...(stub ? { stub } : {}),
      });
      this.sendJson(res, 200, {
        scope_plan,
        ...(stub
          ? {
              stub_id: stub.stub_id,
              next_stub_id: stub.stub_id,
            }
          : {}),
      });
    } catch (err) {
      this.sendActionError(res, err);
    }
  }

  private async handleSupervisorDraft(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    let body: {
      intent?: unknown;
      context_paths?: unknown;
      enrich?: unknown;
    };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }

    const intent = typeof body.intent === "string" ? body.intent.trim() : "";
    if (intent.length === 0) {
      this.sendJson(res, 400, {
        error: "intent_required",
        message: "intent 不能为空：请用一句自然语言说明要改什么",
      });
      return;
    }
    if (intent.length > 4000) {
      this.sendJson(res, 400, {
        error: "intent_too_long",
        message: `intent 长度 ${intent.length} 超过 4000 字符上限`,
      });
      return;
    }

    const contextPaths = Array.isArray(body.context_paths)
      ? body.context_paths
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
          .slice(0, 50)
      : [];

    // 独立账本：与 Worker/合同账本分文件、分累计值
    const ledger = SupervisorBudgetLedger.independent({
      repoRoot: this.repoRoot,
    });
    if (ledger.isBlocked()) {
      this.sendJson(res, 402, {
        error: "BUDGET_EXHAUSTED",
        code: SUPERVISOR_BUDGET_ERROR_CODE,
        message:
          "Supervisor 独立日预算已用尽；这不会影响 Worker 的合同预算，但也无法继续生成草案。",
        budget: ledger.snapshot(),
      });
      return;
    }

    // enrich 语义：
    // - true  → 必须 L1；未配置则 409（不静默降级）
    // - false → 强制纯 L0
    // - 省略 → 有注入则 L1，否则 L0（「有配置则 enrich，无则 L0」）
    const wantEnrich =
      body.enrich === true
        ? true
        : body.enrich === false
          ? false
          : this.supervisorEnrich !== undefined;
    if (body.enrich === true && this.supervisorEnrich === undefined) {
      this.sendJson(res, 409, {
        error: "ENRICH_NOT_CONFIGURED",
        message:
          "L1 白话补全未配置模型；去掉 enrich 可用纯 L0（零模型调用，仍产出规则理由）。",
      });
      return;
    }

    const now = new Date();
    const message: SupervisorMessage = {
      message_id: `msg_http_${randomUUID()}`,
      role: "user",
      text: intent,
      created_at: now.toISOString(),
      source: "ui",
    };

    const before = this.repoStatusFingerprint();
    try {
      const outcome = await generateContractDraft({
        repoRoot: this.repoRoot,
        messages: [message],
        // 圈选路径优先于文本推断：用户在架构图里点过的文件就是意图本身
        ...(contextPaths.length > 0
          ? { scope: { writablePaths: contextPaths } }
          : {}),
        trigger: "USER_REQUEST",
        now: () => now,
        ...(wantEnrich && this.supervisorEnrich !== undefined
          ? { enrich: this.supervisorEnrich, budgetLedger: ledger }
          : {}),
      });

      if (!outcome.generated) {
        this.sendJson(res, 409, { error: "DRAFT_NOT_GENERATED" });
        return;
      }

      const after = this.repoStatusFingerprint();
      if (before !== null && after !== null && before !== after) {
        this.sendJson(res, 500, {
          error: "ZERO_TOOL_VIOLATION",
          message:
            "草案生成期间仓库工作区被改动；已拒绝返回草案（Zero-Tool 只读契约被破坏）。",
        });
        return;
      }

      this.sendJson(res, 200, {
        draft: {
          // 未落盘的合同草案：lifecycle=DRAFT/DRAFT，可直接由前端继续编辑后提交
          contract: outcome.contract,
          plan: {
            writable_paths: outcome.plan.writable_paths,
            readonly_paths: outcome.plan.readonly_paths,
            strictly_forbidden_paths: outcome.plan.strictly_forbidden_paths,
            commands: outcome.plan.commands,
            budget: outcome.plan.budget,
            protected_files: outcome.plan.protected_files,
            protected_entry_names: outcome.plan.protected_entry_names,
            needs_protection_approval: outcome.plan.needs_protection_approval,
          },
          rationale: outcome.rationale,
          unresolved_questions: outcome.unresolved_questions,
          model_calls: outcome.model_calls,
          usage: outcome.usage ?? null,
        },
        budget: ledger.snapshot(),
      });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === SUPERVISOR_BUDGET_ERROR_CODE) {
        this.sendJson(res, 402, {
          error: "BUDGET_EXHAUSTED",
          code: SUPERVISOR_BUDGET_ERROR_CODE,
          message: (err as Error).message,
          budget: ledger.snapshot(),
        });
        return;
      }
      if (err instanceof EnrichError) {
        // 502：上游模型/网络问题，便于前端区分「没配」与「配了但挂了」
        this.sendJson(res, 502, {
          error: err.enrichCode,
          message: err.message,
          budget: ledger.snapshot(),
        });
        return;
      }
      this.sendJson(res, 400, {
        error: "draft_generation_failed",
        message: (err as Error).message,
      });
    }
  }

  /** TASK-C.3 编辑器读写：保存必须经此端点，越权 403 + GATEWAY_VIOLATION */
  private async handleWorktreeFiles(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    url: URL,
  ): Promise<void> {
    try {
      if (method === "GET") {
        const ctx = this.fileContext(url.searchParams.get("contract_id"));
        this.sendJson(
          res,
          200,
          readFileFor(ctx, url.searchParams.get("path") ?? ""),
        );
        return;
      }
      if (method === "POST") {
        const body = (await this.readJsonBody(req)) as {
          path?: string;
          content?: string;
          contract_id?: string;
        };
        if (typeof body.content !== "string") {
          this.sendJson(res, 400, { error: "content is required" });
          return;
        }
        const ctx = this.fileContext(body.contract_id);
        const d = decideWrite(ctx, String(body.path ?? ""));
        if (!d.allowed || !d.absolutePath) {
          const violation = {
            at: new Date().toISOString(),
            source: "editor" as const,
            contract_id: body.contract_id ?? null,
            path: String(body.path ?? ""),
            reason: d.reason,
          };
          recordViolation(this.repoRoot, violation);
          this.broadcast("GATEWAY_VIOLATION", violation);
          this.sendJson(res, 403, {
            error: "GATEWAY_VIOLATION",
            reason: d.reason,
          });
          return;
        }
        fs.mkdirSync(path.dirname(d.absolutePath), { recursive: true });
        fs.writeFileSync(d.absolutePath, body.content);
        this.sendJson(res, 200, { path: d.relativePath, saved: true });
        return;
      }
      this.sendJson(res, 405, { error: "Method Not Allowed" });
    } catch (err) {
      this.sendJson(res, 400, { error: (err as Error).message });
    }
  }

  /**
   * 合同 ID 白名单 + worktrees 目录包含性校验（C.5 安全修复）。
   * 路由正则只挡 `/`，`..%2F..` 解码后仍可穿越；这里双重校验：
   * 1) ID 只允许 [A-Za-z0-9_-]；
   * 2) path.resolve 结果必须落在 <repo>/.stagent/worktrees 内。
   * 不满足一律抛错，由调用方返回 400，绝不返回任何目录内容。
   */
  resolveWorktreePath(contractId: string): string {
    assertSafeContractId(contractId);
    const root = path.resolve(this.repoRoot, ".stagent", "worktrees");
    const resolved = path.resolve(root, `task-${contractId}`);
    const rel = path.relative(root, resolved);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new Error(
        `worktree path escapes .stagent/worktrees: ${contractId}`,
      );
    }
    return resolved;
  }

  /**
   * TASK-P.1 保护清单与本轮授权的控制面 API。
   * 清单修改只走这里（UI 开关/推荐卡），AI 的任何写通道都被门卫挡住；
   * hook 通道投递的拦截请求在每次访问时并入待审批卡（文件队列，不新增 WS 帧）。
   */
  private async handleProtection(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    try {
      drainProtectionRequests(this.repoRoot);

      if (method === "GET" && pathname === "/api/protection") {
        let entries: unknown[] = [];
        let corrupt: string | null = null;
        try {
          entries = loadProtectionList(this.repoRoot).entries;
        } catch (err) {
          corrupt = (err as Error).message;
        }
        const state = loadRoundState(this.repoRoot);
        const cp = getCheckpoint(this.repoRoot);
        this.sendJson(res, 200, {
          // 清单损坏时门卫按全拦截运行，不能显示成自由模式 VIBE
          mode: corrupt ? "CORRUPT" : entries.length > 0 ? "PROTECTED" : "VIBE",
          entries,
          corrupt,
          round: {
            roundId: state.roundId,
            startedAt: state.startedAt,
            pending: state.pending,
            approvedFiles: state.approvedFiles,
          },
          checkpoint: cp ? { roundId: cp.roundId, at: cp.at } : null,
        });
        return;
      }

      if (method === "GET" && pathname === "/api/protection/recommendations") {
        this.sendJson(res, 200, {
          recommendations: recommendProtections(this.repoRoot),
        });
        return;
      }

      if (
        method === "POST" &&
        pathname === "/api/protection/recommendations/apply"
      ) {
        const body = (await this.readJsonBody(req)) as { names?: string[] };
        const wanted = new Set(body.names ?? []);
        const recs = recommendProtections(this.repoRoot);
        const added = recs
          .filter((r) => wanted.has(r.name))
          .map((r) => addProtectionEntry(this.repoRoot, r.name, r.patterns));
        this.sendJson(res, 200, {
          added,
          entries: loadProtectionList(this.repoRoot).entries,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/protection/entries") {
        const body = (await this.readJsonBody(req)) as {
          name?: string;
          patterns?: string[];
        };
        const name = (body.name ?? "").trim();
        const patterns = (body.patterns ?? []).filter(
          (p) => typeof p === "string" && p.trim().length > 0,
        );
        if (!name || patterns.length === 0) {
          this.sendJson(res, 400, { error: "name 与 patterns 均必填" });
          return;
        }
        const entry = addProtectionEntry(this.repoRoot, name, patterns);
        this.sendJson(res, 201, {
          entry,
          entries: loadProtectionList(this.repoRoot).entries,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/protection/entries/remove") {
        const body = (await this.readJsonBody(req)) as { id?: string };
        if (!body.id || !removeProtectionEntry(this.repoRoot, body.id)) {
          this.sendJson(res, 404, { error: "entry not found" });
          return;
        }
        this.sendJson(res, 200, {
          entries: loadProtectionList(this.repoRoot).entries,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/protection/decisions") {
        const body = (await this.readJsonBody(req)) as {
          cardId?: string;
          decision?: string;
        };
        if (
          !body.cardId ||
          (body.decision !== "approve" && body.decision !== "deny")
        ) {
          this.sendJson(res, 400, { error: "cardId 与 decision 必填" });
          return;
        }
        const card = decideApproval(this.repoRoot, body.cardId, body.decision);
        if (!card) {
          this.sendJson(res, 404, { error: "card not found" });
          return;
        }
        const state = loadRoundState(this.repoRoot);
        this.sendJson(res, 200, {
          card,
          pending: state.pending,
          approvedFiles: state.approvedFiles,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/protection/round/start") {
        try {
          const state = ensureRoundStarted(this.repoRoot, "manual");
          const cp = await ensureCheckpoint(this.repoRoot);
          this.sendJson(res, 200, {
            roundId: state.roundId,
            checkpointAt: cp.at,
          });
        } catch (err) {
          this.sendJson(res, 409, {
            error: "E_CHECKPOINT_FAILED",
            message: `快照失败，本轮不开工：${(err as Error).message}`,
          });
        }
        return;
      }

      if (method === "POST" && pathname === "/api/protection/undo") {
        try {
          const result = await undoLatestCheckpoint(this.repoRoot);
          this.sendJson(res, result.undone ? 200 : 404, result);
        } catch (err) {
          this.sendJson(res, 409, {
            error: "E_UNDO_FAILED",
            message: (err as Error).message,
          });
        }
        return;
      }

      if (method === "GET" && pathname === "/api/protection/pending") {
        const state = loadRoundState(this.repoRoot);
        this.sendJson(res, 200, {
          roundId: state.roundId,
          pending: state.pending,
          approvedFiles: state.approvedFiles,
        });
        return;
      }

      this.sendJson(res, 404, { error: "Not Found", path: pathname });
    } catch (err) {
      this.sendJson(res, 400, { error: (err as Error).message });
    }
  }

  /** TASK-C.6 右栏会话 REST；流式事件经 WS CHAT_EVENT 推送 */
  private async handleChat(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    try {
      if (method === "GET" && pathname === "/api/chat/adapters") {
        this.sendJson(res, 200, { adapters: this.chat.listAdapters() });
        return;
      }
      if (method === "GET" && pathname === "/api/chat/sessions") {
        this.sendJson(res, 200, { sessions: this.chat.listSessions() });
        return;
      }
      if (method === "POST" && pathname === "/api/chat/sessions") {
        const body = (await this.readJsonBody(req)) as { adapter_id?: string };
        const session = this.chat.createSession(body.adapter_id);
        this.sendJson(res, 201, { session });
        return;
      }
      const m = pathname.match(
        /^\/api\/chat\/sessions\/([A-Za-z0-9_-]+)(?:\/(messages|interrupt))?$/,
      );
      if (m) {
        const id = m[1] ?? "";
        const action = m[2];
        if (method === "GET" && !action) {
          const session = this.chat.getSession(id);
          if (!session) this.sendJson(res, 404, { error: "session not found" });
          else this.sendJson(res, 200, { session });
          return;
        }
        if (method === "POST" && action === "messages") {
          // P.1：本轮开工前必须有快照（快照失败则本轮不开工）
          try {
            ensureRoundStarted(this.repoRoot, "chat");
            await ensureCheckpoint(this.repoRoot);
          } catch (err) {
            this.sendJson(res, 409, {
              error: "E_CHECKPOINT_FAILED",
              message: `快照失败，本轮不开工：${(err as Error).message}`,
            });
            return;
          }
          const body = (await this.readJsonBody(req)) as { text?: string };
          const result = this.chat.send(id, String(body.text ?? ""));
          this.sendJson(res, 202, { result });
          return;
        }
        if (method === "POST" && action === "interrupt") {
          this.sendJson(res, 200, { interrupted: this.chat.interrupt(id) });
          return;
        }
      }
      this.sendJson(res, 404, { error: "Not Found", path: pathname });
    } catch (err) {
      this.sendJson(res, 400, { error: (err as Error).message });
    }
  }

  /**
   * C.10p：图谱开工/核销前确保合同任务 Worktree 物理存在。
   *
   * 批准时会建树；MERGED / 清理 / 崩溃后图仍可能挂着合同。这里自愈重建，
   * 基线优先合同 base_branch，缺失则回退 main/master/HEAD。
   */
  private async ensureGraphTaskWorktree(contractIdHint?: string): Promise<
    | { ok: true; worktreePath: string; created: boolean }
    | {
        ok: false;
        status: number;
        body: Record<string, unknown>;
      }
  > {
    const snapshot = this.graphEngine.getGraph();
    if (!snapshot) {
      return {
        ok: false,
        status: 404,
        body: {
          error: "TASK_GRAPH_NOT_FOUND",
          code: "E_GRAPH_NOT_FOUND",
          message: "尚未生成任务图谱",
        },
      };
    }
    const contractId = contractIdHint ?? snapshot.contract_id;
    if (contractIdHint && contractIdHint !== snapshot.contract_id) {
      return {
        ok: false,
        status: 409,
        body: {
          error: "contract_mismatch",
          code: "E_GRAPH_NOT_FOUND",
          message: `图谱所属合同为 ${snapshot.contract_id}，与请求不一致`,
        },
      };
    }
    const contract = this.orchestrator.getStore().get(contractId);
    if (!contract) {
      return {
        ok: false,
        status: 409,
        body: {
          error: "contract_not_found",
          code: "E_GRAPH_NOT_FOUND",
          message: `图谱所属合同 ${contractId} 不存在`,
        },
      };
    }
    try {
      const ensured = await ensureTaskWorktree({
        repoRoot: this.repoRoot,
        contractId,
        preferredBaseBranch: contract.authorization.git.base_branch,
      });
      return {
        ok: true,
        worktreePath: ensured.worktreePath,
        created: ensured.created,
      };
    } catch (err) {
      if (err instanceof DirtyWorktreeConfirmationRequiredError) {
        return {
          ok: false,
          status: 409,
          body: {
            error: "worktree_dirty_confirmation_required",
            code: "E_WORKTREE_DIRTY",
            message: err.message,
            dirty_count: err.dirtyFiles.length,
            dirty_files: err.dirtyFiles,
            plain_message: err.guidance.plain_message,
            exclusion_suggestions: err.guidance.exclusion_suggestions,
            dirty_exclusions: err.guidance.dirty_exclusions,
          },
        };
      }
      const message =
        err instanceof WorktreeError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      return {
        ok: false,
        status: 409,
        body: {
          error: "worktree_ensure_failed",
          code: "E_WORKTREE_UNAVAILABLE",
          message: `无法准备任务 Worktree：${message}`,
        },
      };
    }
  }

  /**
   * Task Graph 控制面（架构 §3.3 / §3.4，TASK-C.7）。
   *
   * 四个端点都只碰 `TaskGraphEngine`，没有任何一处直接写
   * `.stagent/specs/task_graph.json`——"Daemon 独占权威状态"靠这一点保证。
   *
   * - `GET  /api/graph`               读取当前权威快照
   * - `POST /api/graph/proposal`      从 Supervisor 提案建图（全 PENDING）
   * - `POST /api/graph/nodes/start`   按拓扑序开工
   * - `POST /api/graph/verify`        提交物理证据并判定是否点亮
   * - `POST /api/graph/stale`         外部改码 → 节点降级 + 合同降级
   */
  private async handleTaskGraph(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    url: URL,
  ): Promise<void> {
    try {
      if (method === "GET" && url.pathname === "/api/graph") {
        const contractId = url.searchParams.get("contract_id") ?? undefined;
        const graph = this.graphEngine.getGraph(contractId);
        if (!graph) {
          this.sendJson(res, 404, {
            error: "TASK_GRAPH_NOT_FOUND",
            code: "E_GRAPH_NOT_FOUND",
            message: this.graphEngine.lastLoadError ?? "尚未生成任务图谱",
          });
          return;
        }
        this.sendJson(res, 200, { graph });
        return;
      }

      if (method === "POST" && url.pathname === "/api/graph/proposal") {
        const body = (await this.readJsonBody(req)) as {
          proposal?: unknown;
        };
        if (!body.proposal) {
          this.sendJson(res, 400, {
            error: "proposal_required",
            code: "E_PROPOSAL_INVALID",
            message: "proposal 不能为空",
          });
          return;
        }
        const graph = this.graphEngine.createFromProposal(
          body.proposal as SupervisorProposalV1,
        );
        this.sendJson(res, 200, { graph });
        return;
      }

      if (method === "POST" && url.pathname === "/api/graph/nodes/start") {
        const body = (await this.readJsonBody(req)) as { node_id?: unknown };
        if (typeof body.node_id !== "string" || body.node_id === "") {
          this.sendJson(res, 400, {
            error: "node_id_required",
            code: "E_GRAPH_UNKNOWN_NODE",
            message: "node_id 不能为空",
          });
          return;
        }
        // C.10p：开工前确保任务 Worktree 存在（合入后清理 / 历史图仍可施工）
        const ensured = await this.ensureGraphTaskWorktree();
        if (!ensured.ok) {
          this.sendJson(res, ensured.status, ensured.body);
          return;
        }
        const graph = this.graphEngine.startNode(body.node_id);
        this.sendJson(res, 200, { graph });
        return;
      }

      if (method === "POST" && url.pathname === "/api/graph/targets/migrate") {
        // TASK-J.61：把 J.60 之前生成的既有图目标迁移到新判定。
        // 显式接口 + dry_run，不做启动静默迁移；图仍只经 TaskGraphEngine 写。
        const body = (await this.readJsonBody(req)) as Record<string, unknown>;
        const contractIdFromBody =
          typeof body["contract_id"] === "string" ? body["contract_id"] : "";
        const snapshot = this.graphEngine.getGraph();
        if (!snapshot) {
          this.sendJson(res, 404, {
            error: "TASK_GRAPH_NOT_FOUND",
            code: "E_GRAPH_NOT_FOUND",
            message: this.graphEngine.lastLoadError ?? "尚未生成任务图谱",
          });
          return;
        }
        const contractId = contractIdFromBody || snapshot.contract_id;
        const contract = this.orchestrator.getStore().get(contractId);
        if (!contract) {
          this.sendJson(res, 404, {
            error: "contract_not_found",
            code: "E_CONTRACT_NOT_FOUND",
            message: `合同 ${contractId} 不存在`,
          });
          return;
        }
        if (contract.contract_id !== snapshot.contract_id) {
          this.sendJson(res, 409, {
            error: "contract_graph_mismatch",
            code: "E_GRAPH_STALE_SNAPSHOT",
            message: `合同 ${contract.contract_id} 与当前图所属合同 ${snapshot.contract_id} 不一致`,
          });
          return;
        }
        try {
          const result = this.graphEngine.migrateTargets({
            commands: contract.verification_spec?.commands ?? [],
            dryRun: body["dry_run"] === true,
            ...(typeof body["graph_id"] === "string"
              ? { expectedGraphId: body["graph_id"] }
              : {}),
          });
          this.sendJson(res, 200, {
            migrated: result.migrated,
            dry_run: result.dry_run,
            retired: result.retired,
            kept: result.kept,
            revision_before: result.revision_before,
            revision_after: result.revision_after,
            graph: result.graph,
          });
        } catch (err) {
          if (err instanceof TargetMigrationError) {
            this.sendJson(res, 409, {
              error: "target_migration_rejected",
              code: err.code,
              message: err.message,
            });
            return;
          }
          throw err;
        }
        return;
      }

      if (method === "POST" && url.pathname === "/api/graph/verify") {
        const body = (await this.readJsonBody(req)) as Record<string, unknown>;
        const nodeId =
          typeof body["node_id"] === "string" ? body["node_id"] : "";
        if (nodeId === "") {
          this.sendJson(res, 400, {
            error: "node_id_required",
            code: "E_GRAPH_UNKNOWN_NODE",
            message: "node_id 不能为空",
          });
          return;
        }

        // OP-32-A：命令退出码由 Daemon 在 Worktree 内实采，禁止前端伪造。
        // 入参若包含 command_results 或 execution_exit_code，直接拒绝；
        // MANUAL 节点的 manual_approved / manual_approved_source 放行路径除外。
        const hasForbiddenFields =
          body["command_results"] !== undefined ||
          body["execution_exit_code"] !== undefined;
        if (hasForbiddenFields) {
          this.sendJson(res, 400, {
            error: "forged_verification_fields_forbidden",
            code: E_UNAUTHORIZED_COMMAND,
            message:
              "客户端不得伪造 command_results 或 execution_exit_code；退出码必须由 Daemon 在 Worktree 内实采",
          });
          return;
        }

        const snapshot = this.graphEngine.getGraph();
        if (!snapshot) {
          this.sendJson(res, 404, {
            error: "TASK_GRAPH_NOT_FOUND",
            code: "E_GRAPH_NOT_FOUND",
            message: "尚未生成任务图谱",
          });
          return;
        }
        const node = snapshot.nodes.find((item) => item.node_id === nodeId);
        if (!node) {
          this.sendJson(res, 400, {
            error: "unknown_node",
            code: "E_GRAPH_UNKNOWN_NODE",
            message: `图中不存在节点 ${nodeId}`,
          });
          return;
        }
        const contract = this.orchestrator.getStore().get(snapshot.contract_id);
        if (!contract) {
          this.sendJson(res, 409, {
            error: "contract_not_found",
            code: "E_GRAPH_NOT_FOUND",
            message: `图谱所属合同 ${snapshot.contract_id} 不存在`,
          });
          return;
        }

        // C.10p：核销采证前若 Worktree 缺失则重建（避免合入清理后 409）
        const ensured = await this.ensureGraphTaskWorktree(
          snapshot.contract_id,
        );
        if (!ensured.ok) {
          this.sendJson(res, ensured.status, ensured.body);
          return;
        }

        const worktreePath = getWorktreePath(
          this.repoRoot,
          snapshot.contract_id,
        );

        // OP-32-A：安全边界与白名单匹配
        // 合同白名单：verification_spec.commands
        const contractCommands = contract.verification_spec.commands ?? [];
        const allowedCommands = contractCommands.map((spec) =>
          [spec.executable, ...spec.args].join(" ").trim(),
        );

        // 如果请求携带了可选命令别名 command_alias，查表并校验
        const requestedAlias =
          typeof body["command_alias"] === "string" &&
          body["command_alias"].trim() !== ""
            ? body["command_alias"].trim()
            : undefined;

        if (requestedAlias !== undefined) {
          const aliasInContract = contractCommands.some(
            (c) => c.alias === requestedAlias,
          );
          if (!aliasInContract) {
            this.sendJson(res, 400, {
              error: "unauthorized_command_alias",
              code: E_UNAUTHORIZED_COMMAND,
              message: `命令别名 ${requestedAlias} 不在合同白名单中`,
            });
            return;
          }
        }

        // 实采命令退出码：对 COMMAND 模式节点运行其声明命令（或指定别名命令）
        const collectedCommandResults: VerificationCommandResult[] = [];

        if (node.verification_mode === "COMMAND") {
          const targetAliases = requestedAlias
            ? [requestedAlias]
            : node.verification_commands;

          for (const alias of targetAliases) {
            const spec = contractCommands.find((c) => c.alias === alias);
            if (!spec) {
              this.sendJson(res, 400, {
                error: "unauthorized_command_alias",
                code: E_UNAUTHORIZED_COMMAND,
                message: `节点所需命令别名 ${alias} 不在合同白名单中`,
              });
              return;
            }

            const cmdCwd = spec.working_directory
              ? path.resolve(worktreePath, spec.working_directory)
              : worktreePath;

            const resolved = resolveStagentCli({
              executable: spec.executable,
              args: spec.args,
            });
            if (!resolved.ok) {
              collectedCommandResults.push({
                alias,
                error: E_COMMAND_NOT_RESOLVED,
                reason: resolved.reason,
              });
              try {
                appendDaemonLog(this.repoRoot, {
                  level: "error",
                  kind: "graph_verify_command",
                  code: E_COMMAND_NOT_RESOLVED,
                  detail: buildVerifyCommandLogDetail({
                    alias,
                    stdout: "",
                    stderr: "",
                    includeSnippets: true,
                    error: E_COMMAND_NOT_RESOLVED,
                    reason: resolved.reason,
                  }),
                });
              } catch {
                /* 日志失败不改核销判定 */
              }
              continue;
            }

            const commandStr = resolvedCommandString(resolved);
            ensureAllowedCommand(allowedCommands, commandStr);

            try {
              const runRes = await runCommand(commandStr, {
                cwd: cmdCwd,
                argv: {
                  executable: resolved.executable,
                  args: resolved.args,
                },
                allowedCommands,
                timeoutMs: 30_000,
                maxOutputChars: 20_000,
                networkPolicy:
                  contract.authorization.execution_permissions.network_policy,
              });
              collectedCommandResults.push({
                alias,
                exit_code: runRes.exitCode,
              });
              try {
                appendDaemonLog(this.repoRoot, {
                  level: runRes.exitCode === 0 ? "info" : "error",
                  kind: "graph_verify_command",
                  ...(runRes.exitCode === 0
                    ? {}
                    : { code: "E_COMMAND_FAILED" }),
                  detail: buildVerifyCommandLogDetail({
                    alias,
                    stdout: runRes.stdout,
                    stderr: runRes.stderr,
                    includeSnippets: runRes.exitCode !== 0,
                    exit_code: runRes.exitCode,
                  }),
                });
              } catch {
                /* 日志失败不改核销判定 */
              }
            } catch (err: unknown) {
              const errCode = (err as { code?: string })?.code;
              const hasExit =
                typeof (err as { exitCode?: number })?.exitCode === "number";
              const isTimeout = errCode === "E_COMMAND_TIMEOUT";
              const isUnauthorized = errCode === E_UNAUTHORIZED_COMMAND;
              if (!hasExit && !isTimeout && !isUnauthorized) {
                const spawn_code =
                  typeof errCode === "string" && errCode.length > 0
                    ? errCode
                    : "spawn_error";
                collectedCommandResults.push({
                  alias,
                  error: E_COMMAND_SPAWN_FAILED,
                  spawn_code,
                });
                try {
                  appendDaemonLog(this.repoRoot, {
                    level: "error",
                    kind: "graph_verify_command",
                    code: E_COMMAND_SPAWN_FAILED,
                    detail: buildVerifyCommandLogDetail({
                      alias,
                      stdout: "",
                      stderr: "",
                      includeSnippets: true,
                      error: E_COMMAND_SPAWN_FAILED,
                      spawn_code,
                    }),
                  });
                } catch {
                  /* 日志失败不改核销判定 */
                }
                continue;
              }
              const exitCode = hasExit
                ? (err as { exitCode: number }).exitCode
                : isTimeout
                  ? 124
                  : isUnauthorized
                    ? 126
                    : 1;
              collectedCommandResults.push({
                alias,
                exit_code: exitCode,
              });
              try {
                appendDaemonLog(this.repoRoot, {
                  level: "error",
                  kind: "graph_verify_command",
                  code: isTimeout
                    ? "E_COMMAND_TIMEOUT"
                    : isUnauthorized
                      ? E_UNAUTHORIZED_COMMAND
                      : "E_COMMAND_FAILED",
                  detail: buildVerifyCommandLogDetail({
                    alias,
                    stdout: "",
                    stderr: "",
                    includeSnippets: true,
                    exit_code: exitCode,
                  }),
                });
              } catch {
                /* 日志失败不改核销判定 */
              }
            }
          }
        }

        const collected = await collectWorktreeEvidence({
          repoRoot: this.repoRoot,
          contractId: snapshot.contract_id,
          targetFiles: node.target_files,
          scope: contract.authorization.file_system_scope,
        });
        if (!collected.worktree_available) {
          this.sendJson(res, 409, {
            error: "worktree_unavailable",
            code: "E_WORKTREE_UNAVAILABLE",
            message: `任务 Worktree 不存在：${collected.worktree_path}`,
          });
          return;
        }

        const sideEffects = Array.isArray(body["side_effects"])
          ? body["side_effects"]
              .filter(
                (item): item is Record<string, unknown> =>
                  typeof item === "object" && item !== null,
              )
              .map((item) => ({
                path: typeof item["path"] === "string" ? item["path"] : "",
                before_sha256:
                  typeof item["before_sha256"] === "string"
                    ? item["before_sha256"]
                    : null,
                after_sha256:
                  typeof item["after_sha256"] === "string"
                    ? item["after_sha256"]
                    : null,
              }))
              .filter((item) => item.path !== "")
          : [];

        const evidence: Omit<IlluminationInput, "node" | "now"> = {
          files_written: collected.files_written,
          file_hashes: collected.file_hashes,
          scope_valid: collected.scope_valid,
          commit_sha: collected.commit_sha,
          command_results: collectedCommandResults,
          ...(typeof body["expected_exit_code"] === "number"
            ? { expected_exit_code: body["expected_exit_code"] }
            : {}),
          ...(typeof body["manual_approved"] === "boolean"
            ? { manual_approved: body["manual_approved"] }
            : {}),
          ...(body["manual_approved_source"] === "ui_click"
            ? { manual_approved_source: "ui_click" as const }
            : {}),
          ...(typeof body["syntax_check_exit_code"] === "number"
            ? { syntax_check_exit_code: body["syntax_check_exit_code"] }
            : {}),
          ...(sideEffects.length > 0 ? { side_effects: sideEffects } : {}),
        };

        const { result, graph } = this.graphEngine.verifyNode(nodeId, evidence);
        this.sendJson(res, 200, {
          illuminated: result.illuminated,
          ...(result.illuminated
            ? {}
            : { code: result.code, message: result.message }),
          ...(collected.scope_violations.length > 0
            ? { scope_violations: collected.scope_violations }
            : {}),
          graph,
        });
        return;
      }

      if (method === "POST" && url.pathname === "/api/graph/stale") {
        const body = (await this.readJsonBody(req)) as {
          contract_id?: unknown;
          paths?: unknown;
        };
        const paths = Array.isArray(body.paths)
          ? body.paths.filter(
              (item): item is string => typeof item === "string",
            )
          : [];
        if (paths.length === 0) {
          this.sendJson(res, 400, {
            error: "paths_required",
            message: "paths 至少需要一个变更路径",
          });
          return;
        }

        const staleIds = this.graphEngine.markStale(paths);
        const graph = this.graphEngine.getGraph();
        const contractId =
          typeof body.contract_id === "string"
            ? body.contract_id
            : (graph?.contract_id ?? null);

        // §3.4 级联降级：任一 STALE_REVERIFY 出现，AUDITED 合同原子退回 VERIFYING。
        // 图已过期但合同不存在/不是 AUDITED 时不报错——降级是安全动作，不是前置条件。
        let demoted = false;
        if (staleIds.length > 0 && contractId !== null) {
          const contract = this.orchestrator.getStore().get(contractId);
          if (contract?.lifecycle_state === "AUDITED") {
            const next = this.orchestrator.getStore().transition({
              contractId,
              lifecycleState: "VERIFYING",
            });
            this.emitContractUpdate(next);
            demoted = true;
          }
          this.broadcast("SCOPE_ALERT", {
            contract_id: contractId,
            code: "E_EVIDENCE_STALE",
            message:
              "外部文件改动使节点证据过期；相关节点已降级为 STALE_REVERIFY，等待重新验证",
          });
        }

        this.sendJson(res, 200, {
          node_ids: staleIds,
          contract_demoted: demoted,
          graph,
        });
        return;
      }

      this.sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      this.sendActionError(res, err);
    }
  }

  /**
   * TASK-S.6b：真机预览启动 / 停止 / 查询。
   * POST /api/preview/real/start|stop ；GET /api/preview/real/status?contract_id=
   */
  private async handleRealPlaytest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
    parsedUrl: URL,
  ): Promise<void> {
    try {
      if (pathname === "/api/preview/real/status") {
        if (method !== "GET") {
          this.sendJson(res, 405, { error: "Method not allowed" });
          return;
        }
        const contractId = (
          parsedUrl.searchParams.get("contract_id") ?? ""
        ).trim();
        if (!contractId) {
          this.sendJson(res, 400, {
            error: "contract_id_required",
            message: "需要 contract_id",
          });
          return;
        }
        const handle = this.realPreviews.get(contractId)?.handle ?? null;
        this.sendJson(res, 200, {
          contract_id: contractId,
          url: handle?.url ?? null,
          port: handle?.port ?? null,
          status: handle ? "RUNNING" : "STOPPED",
          owned: handle?.owned ?? false,
          updated_at: new Date().toISOString(),
        });
        return;
      }

      if (method !== "POST") {
        this.sendJson(res, 405, { error: "Method not allowed" });
        return;
      }

      let body: {
        contract_id?: unknown;
        attach_url?: unknown;
        root_dir?: unknown;
        stub?: unknown;
        title?: unknown;
      };
      try {
        body = (await this.readJsonBody(req)) as typeof body;
      } catch (err) {
        this.sendJson(res, 400, {
          error: "invalid_json",
          message: (err as Error).message,
        });
        return;
      }

      const contractId =
        typeof body.contract_id === "string" ? body.contract_id.trim() : "";
      if (!contractId) {
        this.sendJson(res, 400, {
          error: "contract_id_required",
          message: "contract_id 不能为空",
        });
        return;
      }

      if (pathname === "/api/preview/real/stop") {
        const payload = await this.stopRealPlaytest(contractId);
        this.sendJson(res, 200, payload);
        return;
      }

      // start
      const loaded = this.orchestrator.getStore().getWithMigration(contractId);
      const title =
        typeof body.title === "string"
          ? body.title
          : loaded?.contract.intent?.title;
      const attachUrl =
        typeof body.attach_url === "string"
          ? body.attach_url.trim()
          : undefined;
      const rootDir =
        typeof body.root_dir === "string" ? body.root_dir.trim() : undefined;
      const worktreeDir =
        typeof (body as { worktree_dir?: unknown }).worktree_dir === "string"
          ? String((body as { worktree_dir?: unknown }).worktree_dir).trim()
          : undefined;
      // TASK-L.5：有 Worktree 时走应用/静态探测，不再默写占位桩；
      // 仅显式 stub:true 或无 Worktree 时才落桩页。
      let worktreeExists = false;
      if (worktreeDir) {
        worktreeExists = fs.existsSync(worktreeDir);
      } else {
        try {
          worktreeExists = fs.existsSync(
            getWorktreePath(this.repoRoot, contractId),
          );
        } catch {
          worktreeExists = false;
        }
      }
      const stubExplicit = body.stub === true;
      const stubFallback =
        !stubExplicit &&
        attachUrl === undefined &&
        (rootDir === undefined || rootDir === "") &&
        !worktreeExists;
      const stub = stubExplicit || stubFallback;

      const payload = await this.startRealPlaytest({
        contractId,
        stub,
        ...(attachUrl ? { attachUrl } : {}),
        ...(rootDir ? { rootDir } : {}),
        ...(worktreeDir ? { worktreeDir } : {}),
        ...(title ? { title } : {}),
      });
      const plain =
        payload.status === "ERROR"
          ? (payload.message ?? NO_PREVIEW_PLAIN_MESSAGE)
          : stub
            ? "真机预览已启动（试玩桩）。可在中栏试玩，或点「在浏览器打开」。"
            : "真机预览已挂载。可在中栏试玩，或点「在浏览器打开」。";
      this.sendJson(res, payload.status === "ERROR" ? 200 : 200, {
        ...payload,
        plain_summary: plain,
        suggest_viewport: "playtest",
      });
    } catch (err) {
      this.sendActionError(res, err);
    }
  }

  /**
   * TASK-C.8c：无钥匙冷开自救。
   * POST /api/session/relaunch —— 不要求 Bearer（调用方恰恰没有钥匙）。
   * 仅返回「当前」Daemon 工作区的带 #token= launchUrl；不开放任意路径；
   * 不打印 Token；Daemon 本就只听 127.0.0.1。
   */
  private handleSessionRelaunch(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): void {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    const token = this.getSessionToken();
    if (!token || this.currentPort === null) {
      this.sendJson(res, 503, {
        error: "当前工作台尚未就绪，请稍后再试。",
        code: "E_SESSION_NOT_READY",
      });
      return;
    }
    const launch = buildWorkspaceLaunchUrl(
      { port: this.currentPort, token },
      {
        forceUiUrl: process.env["STAGENT_UI_URL"] !== undefined,
        ...(process.env["STAGENT_UI_URL"]
          ? { uiUrl: process.env["STAGENT_UI_URL"] }
          : {}),
      },
    );
    try {
      recordRecentProject(this.repoRoot);
    } catch {
      // ignore
    }
    // 响应含 launchUrl（fragment 带 token）；仅本机回环可达；实现不得把 token 打进日志
    this.sendJson(res, 200, {
      path: this.repoRoot,
      port: this.currentPort,
      reused: true,
      sameOrigin: launch.sameOrigin,
      uiUrl: launch.uiUrl,
      launchUrl: launch.launchUrl,
    });
  }

  /**
   * TASK-DS.1：macOS 本机助手 · 系统选夹。
   * - POST /api/desktop/pick-folder  → 200 { path } | 200 { cancelled: true }
   *                                   | 501 { code: E_UNSUPPORTED_PLATFORM } | 401
   * 仅返回绝对路径；打开工作区仍走 /api/recent-projects/open（不另起鉴权旁路）。
   * 本切片 ≠ TASK-D.1e 完成；不宣称桌面壳闭环。
   */
  private handleDesktopPickFolder(
    _req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): void {
    if (method !== "POST" || pathname !== "/api/desktop/pick-folder") {
      this.sendJson(res, 404, { error: "Not found" });
      return;
    }
    const result = pickFolderMacOS({ execFileSync });
    if (!result.ok && result.code === "E_UNSUPPORTED_PLATFORM") {
      this.sendJson(res, 501, {
        code: "E_UNSUPPORTED_PLATFORM",
        error: result.message,
      });
      return;
    }
    if (!result.ok && result.code === "CANCELLED") {
      this.sendJson(res, 200, { cancelled: true });
      return;
    }
    if (!result.ok) {
      this.sendJson(res, 500, {
        code: result.code,
        error: result.message,
      });
      return;
    }
    // 只回路径；Token 不进本响应；后续 open 仍走已鉴权 recent-projects/open
    this.sendJson(res, 200, { path: result.path });
  }

  /**
   * TASK-DS.2：macOS 本机助手 · 新建空项目。
   * - POST /api/desktop/create-empty-project
   *     body { parentPath, name }
   *     → 200 { path } | 4xx { code, error } | 501 E_UNSUPPORTED_PLATFORM | 401
   * 只回绝对 path；打开工作区仍走 /api/recent-projects/open（不另起鉴权旁路）。
   * 本切片 ≠ TASK-D.1e 完成；不宣称桌面壳闭环。
   */
  private async handleDesktopCreateEmptyProject(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    if (method !== "POST" || pathname !== "/api/desktop/create-empty-project") {
      this.sendJson(res, 404, { error: "Not found" });
      return;
    }
    let body: { parentPath?: unknown; name?: unknown };
    try {
      body = (await this.readJsonBody(req)) as {
        parentPath?: unknown;
        name?: unknown;
      };
    } catch (err) {
      this.sendJson(res, 400, { error: (err as Error).message });
      return;
    }
    const parentPath =
      typeof body.parentPath === "string" ? body.parentPath : "";
    const name = typeof body.name === "string" ? body.name : "";
    const result = createEmptyProject({ parentPath, name });
    if (!result.ok && result.code === "E_UNSUPPORTED_PLATFORM") {
      this.sendJson(res, 501, {
        code: "E_UNSUPPORTED_PLATFORM",
        error: result.message,
      });
      return;
    }
    if (!result.ok) {
      const status = result.code === "E_CREATE_FAILED" ? 500 : 400;
      this.sendJson(res, status, {
        code: result.code,
        error: result.message,
      });
      return;
    }
    // 只回路径；Token 不进本响应；后续 open 仍走已鉴权 recent-projects/open
    this.sendJson(res, 200, { path: result.path });
  }

  /**
   * TASK-D.1c / C.8c：最近项目列表与打开。
   * - GET  /api/recent-projects
   * - POST /api/recent-projects/open  { path }
   *   · 当前工作区 / 最近列表：一点重开（D.1c）
   *   · 其它已存在的绝对目录：粘贴路径打开（C.8c；仍需 AUTH + 回环）
   *   · 明确不含系统文件夹选择器（D.1e）——DS.1 选夹走独立 /api/desktop/pick-folder，不改写本注释语义为 D.1e 完成
   */
  private async handleRecentProjects(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    if (method === "GET" && pathname === "/api/recent-projects") {
      // 确保当前工作区也出现在列表（用户首次从本 Daemon 进来时）
      try {
        recordRecentProject(this.repoRoot);
      } catch {
        // ignore
      }
      const items = readRecentProjects();
      this.sendJson(res, 200, { items });
      return;
    }

    if (method === "POST" && pathname === "/api/recent-projects/open") {
      let body: { path?: string };
      try {
        body = (await this.readJsonBody(req)) as { path?: string };
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
        return;
      }
      const rawPath = typeof body.path === "string" ? body.path.trim() : "";
      if (!rawPath) {
        this.sendJson(res, 400, { error: "path is required" });
        return;
      }
      const resolved = path.resolve(rawPath);
      // 当前工作区 / 最近列表：D.1c 一点重开；其它路径：C.8c 粘贴打开（须存在且为目录）
      const isCurrent = resolved === this.repoRoot;
      if (!isCurrent && !isRecentProjectPath(resolved)) {
        try {
          if (
            !fs.existsSync(resolved) ||
            !fs.statSync(resolved).isDirectory()
          ) {
            this.sendJson(res, 400, {
              error: `找不到这个文件夹：${resolved}`,
              code: "E_PATH_NOT_FOUND",
            });
            return;
          }
        } catch {
          this.sendJson(res, 400, {
            error: `打不开这个路径：${resolved}`,
            code: "E_PATH_NOT_FOUND",
          });
          return;
        }
      }

      try {
        let port: number;
        let token: string;
        let reused: boolean;
        if (isCurrent) {
          const t = this.getSessionToken();
          if (!t || this.currentPort === null) {
            this.sendJson(res, 503, {
              error: "当前工作台尚未就绪，请稍后再试。",
            });
            return;
          }
          port = this.currentPort;
          token = t;
          reused = true;
        } else {
          const session = await ensureWorkspaceSession(resolved);
          port = session.port;
          token = session.token;
          reused = session.reused;
        }
        const launch = buildWorkspaceLaunchUrl(
          { port, token },
          {
            forceUiUrl: process.env["STAGENT_UI_URL"] !== undefined,
            ...(process.env["STAGENT_UI_URL"]
              ? { uiUrl: process.env["STAGENT_UI_URL"] }
              : {}),
          },
        );
        try {
          recordRecentProject(resolved);
        } catch {
          // ignore
        }
        // 响应含 launchUrl（fragment 带 token）；仅经已鉴权的本机通道返回，日志不打印 token
        this.sendJson(res, 200, {
          path: resolved,
          port,
          reused,
          sameOrigin: launch.sameOrigin,
          uiUrl: launch.uiUrl,
          launchUrl: launch.launchUrl,
        });
      } catch (err) {
        if (err instanceof PidLockError) {
          this.sendJson(res, 409, {
            error: err.message,
            code: err.code,
          });
          return;
        }
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    this.sendJson(res, 404, { error: "Not found" });
  }

  /**
   * `POST /api/supervisor/journey` —— 非技术旅程右侧唯一入口分流（TASK-S.6）。
   *
   * 根据白话意图静默路由：质疑 → dispute；大事 → 草案；小事 → Fast Path（免强制 Demo）。
   * 底座复用 S.2 / S.5 / requirements-store，不重砌引擎。
   */

  /**
   * TASK-C.11b：创建 / 确认 `.stagent/prototypes/<id>/` Demo，并启动隔离预览。
   * GET：查询确认态；POST action=create|confirm。
   */
  private async handleSupervisorPrototype(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    url: URL,
  ): Promise<void> {
    if (method === "GET") {
      const id = url.searchParams.get("prototype_id") ?? undefined;
      const rec = readDemoConfirm(this.repoRoot, id);
      if (!rec) {
        this.sendJson(res, 200, null);
        return;
      }
      this.sendJson(res, 200, {
        prototype_id: rec.prototype_id,
        relative_root: rec.relative_root,
        confirmed: rec.confirmed,
        confirmed_at: rec.confirmed_at,
        preview_url: null,
        preview_status: null,
      });
      return;
    }
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    let body: {
      action?: unknown;
      title?: unknown;
      prototype_id?: unknown;
      /** confirm 分支：期望的 Demo 呈现形态（非法值回落 INTERACTIVE_DEMO） */
      demo_mode?: unknown;
      /** confirm 分支：是否接受降级形态 */
      accept_degraded?: unknown;
    };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }
    const action = typeof body.action === "string" ? body.action : "";
    if (action === "create") {
      const title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim()
          : "隔离 Demo";
      const prototypeId =
        typeof body.prototype_id === "string" && body.prototype_id.trim()
          ? body.prototype_id.trim()
          : `proto-${Date.now().toString(36)}`;
      const demo = buildMinimalPrototypeDemo(title);
      const written = writePrototype(this.repoRoot, prototypeId, demo);
      const absRoot = path.join(this.repoRoot, written.relative_root);
      try {
        if (this.demoPreviewServer) {
          await this.demoPreviewServer.stop().catch(() => undefined);
          this.demoPreviewServer = null;
        }
      } catch {
        /* ignore */
      }
      const server = this.createDemoPreview(absRoot);
      this.demoPreviewServer = server;
      this.activePrototypeId = written.prototype_id;
      let previewUrl: string | null = null;
      let previewStatus: "RUNNING" | "STOPPED" | "ERROR" = "STOPPED";
      let message: string | undefined;
      try {
        const handle = await server.start();
        previewUrl = handle.url;
        previewStatus = "RUNNING";
      } catch (err) {
        previewStatus = "ERROR";
        message = err instanceof Error ? err.message : "Demo 预览启动失败";
      }
      const rec = readDemoConfirm(this.repoRoot, written.prototype_id);
      this.sendJson(res, 200, {
        prototype_id: written.prototype_id,
        relative_root: written.relative_root,
        confirmed: rec?.confirmed ?? false,
        confirmed_at: rec?.confirmed_at ?? null,
        preview_url: previewUrl,
        preview_status: previewStatus,
        ...(message ? { message } : {}),
      });
      return;
    }
    if (action === "confirm") {
      const prototypeId =
        typeof body.prototype_id === "string" ? body.prototype_id.trim() : "";
      if (!prototypeId) {
        this.sendJson(res, 400, {
          error: "prototype_id_required",
          message: "确认 Demo 需要 prototype_id",
        });
        return;
      }
      const demoModeRaw =
        typeof body.demo_mode === "string" ? body.demo_mode.trim() : "";
      const demo_mode =
        demoModeRaw === "NATIVE_FLOW_CARD" ||
        demoModeRaw === "DEGRADED_FLOW_CARD" ||
        demoModeRaw === "INTERACTIVE_DEMO"
          ? demoModeRaw
          : "INTERACTIVE_DEMO";
      const accept_degraded = body.accept_degraded === true;
      const rec = confirmDemoPrototype(this.repoRoot, prototypeId, {
        demo_mode,
        ...(accept_degraded ? { accept_degraded: true } : {}),
      });
      this.sendJson(res, 200, {
        prototype_id: rec.prototype_id,
        relative_root: rec.relative_root,
        confirmed: rec.confirmed,
        confirmed_at: rec.confirmed_at,
        demo_mode: rec.demo_mode ?? "INTERACTIVE_DEMO",
        accept_degraded: rec.accept_degraded === true,
        preview_url: null,
        preview_status: null,
        message: "Demo 已确认，可以签署白话合同后开工",
      });
      return;
    }
    this.sendJson(res, 400, {
      error: "unknown_action",
      message: "action 须为 create 或 confirm",
    });
  }

  /** TASK-C.17：POST /api/client-events —— CTA / viewport / disabled 原因 */
  private async handleClientEvents(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    let body: {
      events?: unknown;
      event?: unknown;
    };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }
    const rawList: unknown[] = Array.isArray(body.events)
      ? body.events
      : body.event !== undefined
        ? [body.event]
        : [];
    if (rawList.length === 0) {
      this.sendJson(res, 400, {
        error: "events_required",
        message: "需要 events[] 或 event",
      });
      return;
    }
    const requestId = (
      req as http.IncomingMessage & { stagentRequestId?: string }
    ).stagentRequestId;
    let accepted = 0;
    for (const raw of rawList.slice(0, 50)) {
      if (!raw || typeof raw !== "object") continue;
      const ev = raw as Record<string, unknown>;
      const kind = typeof ev["kind"] === "string" ? ev["kind"] : "";
      if (!kind) continue;
      try {
        appendClientTrace(
          this.repoRoot,
          {
            kind,
            ...(typeof ev["ts"] === "string" ? { ts: ev["ts"] } : {}),
            ...(typeof ev["cta"] === "string" ? { cta: ev["cta"] } : {}),
            ...(typeof ev["viewport"] === "string"
              ? { viewport: ev["viewport"] }
              : {}),
            ...(typeof ev["disabled_reason"] === "string"
              ? { disabled_reason: ev["disabled_reason"] }
              : {}),
            ...(typeof ev["contractId"] === "string"
              ? { contractId: ev["contractId"] }
              : typeof ev["contract_id"] === "string"
                ? { contractId: ev["contract_id"] }
                : {}),
            ...(typeof ev["sessionId"] === "string"
              ? { sessionId: ev["sessionId"] }
              : typeof ev["session_id"] === "string"
                ? { sessionId: ev["session_id"] }
                : {}),
            ...(ev["detail"] && typeof ev["detail"] === "object"
              ? { detail: ev["detail"] as Record<string, unknown> }
              : {}),
          },
          ...(requestId === undefined ? [] : [{ requestId }]),
        );
        accepted += 1;
      } catch {
        /* skip bad event */
      }
    }
    this.sendJson(res, 200, { accepted });
  }

  /**
   * `POST /api/supervisor/turns` —— 右栏用户消息登记为原话（J16-P5 / P-201）。
   *
   * Daemon 生成 turn_id 并按 sha256(utf8) 写入编译器 transcript，前端只拿回 id 与哈希；
   * 冻结时凭它们从 transcript 逐字封存，不得事后从聊天记录或方案正文拼凑。
   */
  private async handleSchemeTurnRegister(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    let body: { text?: unknown };
    try {
      body = (await this.readJsonBody(req)) as typeof body;
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (text.length === 0) {
      this.sendJson(res, 400, {
        error: "turn_text_required",
        message: "要登记的这句话是空的",
      });
      return;
    }
    if (text.length > FROZEN_QUOTE_MAX_CHARS) {
      this.sendJson(res, 400, {
        error: "turn_text_too_long",
        message: `这句超过 ${FROZEN_QUOTE_MAX_CHARS} 字`,
      });
      return;
    }
    try {
      const { turn_id, seq } = this.ensureIntentCompilerHost().commitUserTurn({
        text,
      });
      const expected = computeTurnTextSha256(text);
      const persisted = readTranscript(this.repoRoot)?.turns.find(
        (t) => t.turn_id === turn_id,
      );
      if (
        !persisted ||
        persisted.role !== "user" ||
        persisted.text_sha256 !== expected
      ) {
        throw new Error(`登记后回读不一致（${turn_id}）`);
      }
      this.sendJson(res, 201, { turn_id, seq, turn_text_sha256: expected });
    } catch (err) {
      console.warn("[scheme-turn] 原话登记失败", (err as Error).message);
      this.sendJson(res, 500, {
        error: "turn_register_failed",
        message: "这句话没能登记下来",
      });
    }
  }

  /** journey 复用已登记原话：id 存在、是用户发言、哈希与本句和登记记录都一致。 */
  private registeredTurnMatches(
    turnId: string,
    turnSha: string,
    message: string,
  ): boolean {
    let turn;
    try {
      turn = readTranscript(this.repoRoot)?.turns.find(
        (t) => t.turn_id === turnId,
      );
    } catch {
      return false;
    }
    return (
      turn !== undefined &&
      turn.role === "user" &&
      turn.text_sha256 === turnSha &&
      computeTurnTextSha256(message) === turnSha
    );
  }

  private async handleSupervisorJourney(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    url?: URL,
  ): Promise<void> {
    // TASK-C.17：GET 读回旅程（刷新还原）
    if (method === "GET") {
      const cid = url?.searchParams.get("contract_id") ?? undefined;
      const turns = readJourneyTurns(this.repoRoot, cid);
      this.sendJson(res, 200, {
        contract_id: cid ?? null,
        turns,
      });
      return;
    }
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    try {
      let body: {
        message?: unknown;
        contract_id?: unknown;
        session_id?: unknown;
        confirmation_id?: unknown;
        turn_id?: unknown;
        turn_text_sha256?: unknown;
      };
      try {
        body = (await this.readJsonBody(req)) as typeof body;
      } catch (err) {
        this.sendJson(res, 400, {
          error: "invalid_json",
          message: (err as Error).message,
        });
        return;
      }

      const message =
        typeof body.message === "string" ? body.message.trim() : "";
      if (message.length === 0) {
        this.sendJson(res, 400, {
          error: "message_required",
          message: "message 不能为空",
        });
        return;
      }
      if (message.length > 4000) {
        this.sendJson(res, 400, {
          error: "message_too_long",
          message: `message 长度 ${message.length} 超过 4000 字符上限`,
        });
        return;
      }

      const contractId =
        typeof body.contract_id === "string" ? body.contract_id.trim() : "";
      const sessionId =
        typeof body.session_id === "string" ? body.session_id : undefined;

      // J.23 / 复用 #222：confirmation_id 由前端透传，服务端只校验格式，查证在 surface_log
      const rawConfirmation =
        typeof body.confirmation_id === "string"
          ? body.confirmation_id.trim()
          : "";
      if (
        rawConfirmation !== "" &&
        !/^[A-Za-z0-9_-]{1,96}$/.test(rawConfirmation)
      ) {
        this.sendJson(res, 400, {
          error: "confirmation_id_invalid",
          message: "confirmation_id 格式非法",
        });
        return;
      }
      const confirmationId = rawConfirmation === "" ? null : rawConfirmation;

      // P-201：前端已登记过这句时带上 id 与哈希，对上才复用，对不上不进入编排
      const rawTurnId =
        typeof body.turn_id === "string" ? body.turn_id.trim() : "";
      const rawTurnSha =
        typeof body.turn_text_sha256 === "string"
          ? body.turn_text_sha256.trim()
          : "";
      if ((rawTurnId === "") !== (rawTurnSha === "")) {
        this.sendJson(res, 400, {
          error: "turn_ref_incomplete",
          message: "turn_id 与 turn_text_sha256 必须成对出现",
        });
        return;
      }
      const registeredTurn = rawTurnId !== "";
      if (
        registeredTurn &&
        !this.registeredTurnMatches(rawTurnId, rawTurnSha, message)
      ) {
        this.sendJson(res, 409, {
          error: "turn_mismatch",
          message: "这句话和登记记录对不上，请重发",
        });
        return;
      }

      let contract = undefined as
        import("../src/lib/contract.schema").SoftwareContract | undefined;
      if (contractId !== "") {
        const loaded = this.orchestrator
          .getStore()
          .getWithMigration(contractId);
        if (!loaded) {
          this.sendJson(res, 404, {
            error: "contract_not_found",
            message: `合同不存在或不可解析: ${contractId}`,
          });
          return;
        }
        contract = loaded.contract;
      }

      const ledger = SupervisorBudgetLedger.independent({
        repoRoot: this.repoRoot,
      });

      // TASK-L.16：E 类分流真实传参（未传则 hasInProgress 恒假→施工中也会误进 E）
      const contractStore = this.orchestrator.getStore();
      const releaseHints = listReleaseRecords(this.repoRoot).map((r) => {
        let target_label: string | null = r.live_incident?.target_label ?? null;
        if (!target_label) {
          try {
            const t = findTarget(this.repoRoot, r.target_id);
            target_label = t.label ?? t.target_id;
          } catch {
            target_label = r.target_id;
          }
        }
        return {
          state: r.state,
          target_id: r.target_id,
          target_label,
          live_incident: r.live_incident
            ? {
                target_id: r.live_incident.target_id,
                target_label: r.live_incident.target_label,
                ...(r.live_incident.stub_created !== undefined
                  ? { stub_created: r.live_incident.stub_created }
                  : {}),
              }
            : null,
        };
      });
      const liveCtx = buildJourneyLiveIncidentContext({
        releases: releaseHints,
        contracts: contractStore.list().map((c) => ({
          lifecycle_state: c.lifecycle_state,
        })),
        selectedContract: contract
          ? { lifecycle_state: contract.lifecycle_state }
          : null,
      });

      const result = await orchestrateJourney({
        message,
        repoRoot: this.repoRoot,
        liveTargetNames: liveCtx.liveTargetNames,
        hasInProgressContract: liveCtx.hasInProgressContract,
        ...(contract === undefined ? {} : { contract }),
        ...(sessionId === undefined ? {} : { sessionId }),
        ...(confirmationId === undefined ? {} : { confirmationId }),
        requirementsStore: this.requirementsStore,
        budgetLedger: ledger,
        contractStore,
        ...(this.supervisorEnrich === undefined
          ? {}
          : { enrich: this.supervisorEnrich }),
      });

      // TASK-C.17：澄清旅程落盘（journey-<cid>.jsonl + 可选 SupervisorSession）
      const journeyContractId =
        result.contract_id ?? (contractId !== "" ? contractId : undefined);
      const requestId = (
        req as http.IncomingMessage & { stagentRequestId?: string }
      ).stagentRequestId;
      try {
        appendJourneyTurn(this.repoRoot, {
          role: "user",
          text: message,
          ...(journeyContractId === undefined
            ? {}
            : { contractId: journeyContractId }),
          ...(sessionId === undefined ? {} : { sessionId }),
          ...(requestId === undefined ? {} : { requestId }),
        });
        // TASK-J.10：USER_TURN_COMMITTED → 意图编译循环（防抖后组装/merge/CAS）
        // 失败不挡旅程主路径；编译器输出严禁回流右栏（ADR-0014）。
        // P-201：已经由 /api/supervisor/turns 登记过的这句不再重复登记。
        if (!registeredTurn) {
          try {
            const host = this.ensureIntentCompilerHost();
            host.commitUserTurn({ text: message });
          } catch {
            /* 编译宿主异常不挡主路径 */
          }
        } else {
          // TASK-P1.33：已登记的这句若仍在未消费批次且上次编译失败，就地重试同一批。
          // 不重复登记、不改旅程响应与分流；失败不挡主路径（ADR-0014）。
          this.retryIntentCompileForJourneyTurn(rawTurnId);
        }
        appendJourneyTurn(this.repoRoot, {
          role: "assistant",
          text: result.plain_summary,
          ...(journeyContractId === undefined
            ? {}
            : { contractId: journeyContractId }),
          ...(sessionId === undefined ? {} : { sessionId }),
          route: result.route,
          ...(result.code === undefined ? {} : { code: result.code }),
          ...(requestId === undefined ? {} : { requestId }),
        });
        try {
          this.intentCompilerHost?.recordAssistantTurn(result.plain_summary);
        } catch {
          /* ignore */
        }
        if (
          sessionId !== undefined &&
          /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(sessionId)
        ) {
          const sessions = new SupervisorSessionManager(this.repoRoot);
          let ses = sessions.load(sessionId);
          if (!ses) {
            const now = new Date().toISOString();
            ses = sessions.save({
              schema_version: SUPERVISOR_SESSION_SCHEMA_VERSION,
              session_id: sessionId,
              created_at: now,
              updated_at: now,
              messages: [],
              observation: "ACTIVE",
              ...(journeyContractId === undefined
                ? {}
                : { contract_id: journeyContractId }),
            });
          }
          sessions.appendMessage(sessionId, {
            role: "user",
            text: message,
            source: "ui",
          });
          sessions.appendMessage(sessionId, {
            role: "supervisor",
            text: result.plain_summary,
            source: "model",
          });
        }
      } catch {
        /* 旅程日志失败不挡主路径 */
      }

      if (result.dispute_report) {
        this.broadcastDisputeReport(result.dispute_report);
      }

      const draftPayload =
        result.draft === undefined
          ? null
          : {
              contract: result.draft.contract,
              plan: {
                writable_paths: result.draft.plan.writable_paths,
                readonly_paths: result.draft.plan.readonly_paths,
                strictly_forbidden_paths:
                  result.draft.plan.strictly_forbidden_paths,
                commands: result.draft.plan.commands,
                budget: result.draft.plan.budget,
                protected_files: result.draft.plan.protected_files,
                protected_entry_names: result.draft.plan.protected_entry_names,
                needs_protection_approval:
                  result.draft.plan.needs_protection_approval,
              },
              rationale: result.draft.rationale,
              unresolved_questions: result.draft.unresolved_questions,
              model_calls: result.draft.model_calls,
              usage: result.draft.usage ?? null,
            };

      this.sendJson(res, 200, {
        intent: result.intent,
        route: result.route,
        plain_summary: result.plain_summary,
        skip_demo: result.skip_demo === true,
        requirements_updated: result.requirements_updated === true,
        requirements_hint: result.requirements_hint ?? null,
        suggest_viewport: result.suggest_viewport ?? null,
        code: result.code ?? null,
        // TASK-H.5：顶层 contract_id（与落盘一致；草案失败路径为 null）
        contract_id: result.contract_id ?? null,
        draft: draftPayload,
        dispute_report: result.dispute_report ?? null,
        attribution: result.attribution ?? null,
        budget: ledger.snapshot(),
      });
    } catch (err) {
      this.sendActionError(res, err);
    }
  }

  /**
   * `POST /api/supervisor/dispute` —— 质疑自查（TASK-S.5 / 架构 §5.7）。
   *
   * 只读合同与会话、只读 Worktree；产出返工提案或新合同草案（均为未落盘对象），
   * 不执行任何写操作。60s 看门狗超时时不挂死调用方，按 D-3 降级呈递事实。
   */
  /**
   * `POST /api/supervisor/surface-log` —— 记录 §15.4 白话区块的实际呈现（J.16 / GAP-P8）。
   * 只追加到 `<repoRoot>/.stagent/records/surface-log/`，路径由 Daemon 固定，请求体不能指定路径；
   * 鉴权沿用 `isAuthorized`（Bearer），不新开写权限。
   */
  private async handleSurfaceLog(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    let body: unknown;
    try {
      body = await this.readJsonBody(req);
    } catch (err) {
      this.sendJson(res, 400, {
        error: "invalid_json",
        message: (err as Error).message,
      });
      return;
    }
    const parsed = parseSurfacePresentationRequest(body);
    if (!parsed.ok) {
      this.sendJson(res, 400, {
        error: "surface_log_invalid",
        message: parsed.message,
      });
      return;
    }
    // P-201：以确认快照的创建时间校验阶段，确认后的呈现不得记为确认前
    const confirmedAt =
      readSchemeSnapshot(this.repoRoot, parsed.value.confirmation_id)
        ?.created_at ?? null;
    const phaseConflict = surfacePhaseConflict(parsed.value, confirmedAt);
    if (phaseConflict !== null) {
      this.sendJson(res, 409, {
        error: "surface_log_phase_mismatch",
        message: phaseConflict,
      });
      return;
    }
    try {
      const entries = buildSurfaceLogEntries(parsed.value);
      appendSurfaceLog(this.repoRoot, entries);
      this.sendJson(res, 200, {
        written: entries.length,
        confirmation_id: parsed.value.confirmation_id,
      });
    } catch (err) {
      console.warn("[surface-log] 写入失败", (err as Error).message);
      this.sendJson(res, 500, {
        error: "surface_log_write_failed",
        message: (err as Error).message,
      });
    }
  }

  private async handleSupervisorDispute(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    try {
      let body: {
        contract_id?: unknown;
        challenge?: unknown;
        session_id?: unknown;
        user_choice?: unknown;
        confirmation_id?: unknown;
      };
      try {
        body = (await this.readJsonBody(req)) as typeof body;
      } catch (err) {
        this.sendJson(res, 400, {
          error: "invalid_json",
          message: (err as Error).message,
        });
        return;
      }

      const contractId =
        typeof body.contract_id === "string" ? body.contract_id.trim() : "";
      const challenge =
        typeof body.challenge === "string" ? body.challenge.trim() : "";
      if (contractId === "") {
        this.sendJson(res, 400, {
          error: "contract_id_required",
          message: "contract_id 不能为空",
        });
        return;
      }
      if (challenge.length < 4 || challenge.length > 2000) {
        this.sendJson(res, 400, {
          error: "challenge_invalid",
          message: `challenge 长度必须在 4–2000 字符之间（当前 ${challenge.length}）`,
        });
        return;
      }

      const sessionId =
        typeof body.session_id === "string" ? body.session_id : undefined;
      if (
        sessionId !== undefined &&
        !/^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(sessionId)
      ) {
        this.sendJson(res, 400, {
          error: "invalid_session_id",
          message: "session_id 含非法字符或长度不合规",
        });
        return;
      }

      const rawChoice =
        typeof body.user_choice === "string" ? body.user_choice.trim() : "";
      let userChoice: "BUG_FIX" | "REQUIREMENT_CHANGE" | undefined;
      if (rawChoice === "BUG_FIX" || rawChoice === "REQUIREMENT_CHANGE") {
        userChoice = rawChoice;
      } else if (rawChoice !== "") {
        this.sendJson(res, 400, {
          error: "user_choice_invalid",
          message: "user_choice 只能是 BUG_FIX 或 REQUIREMENT_CHANGE",
        });
        return;
      }

      // K-16 接线（P-190）：confirmation_id 由前端透传，服务端只校验格式，查证在 surface_log。
      const rawConfirmation =
        typeof body.confirmation_id === "string"
          ? body.confirmation_id.trim()
          : "";
      if (
        rawConfirmation !== "" &&
        !/^[A-Za-z0-9_-]{1,96}$/.test(rawConfirmation)
      ) {
        this.sendJson(res, 400, {
          error: "confirmation_id_invalid",
          message: "confirmation_id 格式非法",
        });
        return;
      }
      const confirmationId = rawConfirmation === "" ? null : rawConfirmation;

      const loaded = this.orchestrator.getStore().getWithMigration(contractId);
      if (!loaded) {
        this.sendJson(res, 404, {
          error: "contract_not_found",
          message: `合同不存在或不可解析: ${contractId}`,
        });
        return;
      }
      const contract = loaded.contract;

      // 第 0 步：确保需求基准已冻结（不存在则从 contract.intent 初始化）
      this.requirementsStore.ensureBaseline(contract);

      try {
        const report = await runDisputeSelfCheck({
          contract,
          challenge,
          repoRoot: this.repoRoot,
          ...(sessionId === undefined ? {} : { sessionId }),
          ...(userChoice === undefined ? {} : { userChoice }),
        });
        this.broadcastDisputeReport(report);
        const attribution = recordUserDisputeAttribution({
          repoRoot: this.repoRoot,
          report,
          contract,
          confirmationId,
        });
        if (attribution.status === "rejected") {
          console.warn(
            "[dispute] 归因未写入（失败关闭）",
            attribution.reason,
            report.report_id,
          );
        }
        this.sendJson(res, 200, { report, attribution });
      } catch (err) {
        if (err instanceof DisputeTimeoutError) {
          // D-3：超时不空转，降级呈递已抓到的规范事实
          const spec = new SpecFactSourceImpl(this.repoRoot).collect({
            contract,
            keywords: extractKeywords(challenge),
          });
          const report = buildTimeoutFallbackReport({
            contract,
            challenge,
            timeoutMs: DISPUTE_TIMEOUT_MS,
            spec,
            seal: collectSealFact(
              this.repoRoot,
              contract.scheme_binding,
              extractKeywords(challenge),
            ),
          });
          this.broadcastDisputeReport(report);
          this.sendJson(res, 200, {
            report,
            degraded: true,
            code: E_DISPUTE_TIMEOUT,
          });
          return;
        }
        throw err;
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (typeof code === "string" && code.startsWith("E_SPEC_SNAPSHOT_")) {
        this.sendJson(res, 409, {
          error: (err as Error).message,
          code,
        });
        return;
      }

      this.sendActionError(res, err);
    }
  }

  private broadcastDisputeReport(report: DisputeReport): number {
    return this.broadcast("DISPUTE_REPORT_READY", {
      contract_id: report.contract_id,
      report_id: report.report_id,
      change_request_id: report.change_request_id,
      classification: report.classification,
      confidence: report.confidence,
      degraded: report.degraded,
      summary: report.plain_summary,
      facts: {
        prompt: {
          session_id: report.facts.prompt.session_id,
          original_request: report.facts.prompt.original_request,
          matched_messages: report.facts.prompt.matched_messages.length,
          confirmations: report.facts.prompt.confirmations.length,
        },
        spec: report.facts.spec
          ? {
              snapshot_id: report.facts.spec.snapshot_id,
              version: report.facts.spec.version,
              matched_entries: report.facts.spec.matched_entries,
            }
          : null,
        code: {
          worktree_available: report.facts.code.available,
          changed_files: [...report.facts.code.changed_files],
          verification: report.facts.code.verification_results.map(
            (result) => ({
              alias: result.alias,
              exit_code: result.exit_code,
            }),
          ),
          evidence_id: report.facts.code.evidence_id,
        },
      },
      generated_at: report.generated_at,
    });
  }

  private get requirementsStore(): RequirementsStore {
    if (this.requirementsStoreInstance === null) {
      this.requirementsStoreInstance = new RequirementsStore(this.repoRoot);
    }
    return this.requirementsStoreInstance;
  }

  private async handleHttpRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    // Host 头必须是回环地址（DNS Rebinding 防线，与 WS Upgrade 同理）
    if (!isLocalHostAuthority(req.headers.host)) {
      this.sendJson(res, 403, { error: "Forbidden" });
      return;
    }

    // TASK-S.4 / §4.4 P-16：Demo 预览来源一律 403，必须放在 CORS 放行之前。
    // 原因：isLocalOrigin 只校验主机名，会把 http://127.0.0.1:4100 当成本地合法来源，
    // 一旦先走 CORS 分支，Demo iframe 就拿到了跨源读响应的通行证。
    if (isDemoPreviewOrigin(req.headers.origin)) {
      this.sendJson(res, 403, {
        error: "Forbidden",
        code: DEMO_ORIGIN_FORBIDDEN,
      });
      return;
    }
    if (isRealPreviewOrigin(req.headers.origin)) {
      this.sendJson(res, 403, {
        error: "Forbidden",
        code: REAL_ORIGIN_FORBIDDEN,
      });
      return;
    }

    const parsedUrl = new URL(req.url ?? "/", `http://${this.host}`);
    const pathname = parsedUrl.pathname;
    const method = req.method ?? "GET";

    // TASK-C.17：API 请求默认 JSONL（静态资源跳过）
    const requestId = newRequestId();
    (
      req as http.IncomingMessage & { stagentRequestId?: string }
    ).stagentRequestId = requestId;
    const startedAt = Date.now();
    const shouldLogHttp =
      pathname.startsWith("/api/") ||
      pathname === "/health" ||
      pathname === "/api/status";
    if (shouldLogHttp) {
      res.on("finish", () => {
        try {
          appendDaemonLog(this.repoRoot, {
            kind: "http",
            requestId,
            route: `${method} ${pathname}`,
            code: String(res.statusCode),
            duration_ms: Date.now() - startedAt,
          });
        } catch {
          /* ignore */
        }
      });
    }

    // 本地控制台跨端口访问（Vite dev server）所需的 CORS；仅放行回环来源
    const origin = req.headers.origin;
    if (origin && isLocalOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "authorization,content-type",
      );
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    }
    if (method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (
      method === "GET" &&
      (pathname === "/health" || pathname === "/api/status")
    ) {
      const branchRes = await execGit(
        ["rev-parse", "--abbrev-ref", "HEAD"],
        this.repoRoot,
      ).catch(() => null);
      const payload: DaemonStatusResponse = {
        status: this.stopping ? "stopping" : "ok",
        version: this.version,
        pid: process.pid,
        port: this.currentPort ?? 0,
        repoRoot: this.repoRoot,
        currentBranch:
          branchRes?.exitCode === 0 ? branchRes.stdout || null : null,
        uptime: process.uptime(),
        activeContracts: [...this.activeContracts],
      };
      this.sendJson(res, 200, payload);
      return;
    }

    // TASK-C.8c：无钥匙一键重开（故意不要求 AUTH）
    if (pathname === "/api/session/relaunch") {
      this.handleSessionRelaunch(req, res, method);
      return;
    }

    if (method === "GET" && pathname === "/api/state") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      // 返回持久化快照本身，前端据此在首帧前也能还原界面
      this.sendJson(res, 200, this.getPresentationSnapshot());
      return;
    }

    // TASK-W.6：配置面只读诊断——列出已注册 Worker 适配器。
    // 沿用既有鉴权，不新增豁免、不削弱任何既有端点。
    // TASK-W.9b：dispatchable 与 requireControlledDispatch 门禁判定严格同源，
    // 不再硬编码 GATEWAY_ENFORCED，解决 W.7 挂账中的口径分叉。
    if (method === "GET" && pathname === "/api/adapters") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      const adapters = this.orchestrator
        .listRegisteredAdapters()
        .map((entry) => ({
          adapter_id: entry.declaration.adapter_id,
          control_mode: entry.control_mode,
          kind: entry.adapter.kind,
          dispatchable: this.orchestrator.isAdapterDispatchable(
            entry.declaration.adapter_id,
          ),
        }));
      this.sendJson(res, 200, { adapters });
      return;
    }

    // TASK-W.7：Worker 自助注册 / 探测升格。
    // 沿用既有鉴权（不新增豁免）：注册与探测都会落盘，必须与其它写接口同权限。
    if (pathname === "/api/workers" || pathname.startsWith("/api/workers/")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleWorkers(req, res, method, pathname);
      return;
    }

    // C.10f 热修：轻量文件树（无 AST），供资源管理器纯树展示
    if (method === "GET" && pathname === "/api/repo/tree") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const contractId = parsedUrl.searchParams.get("contract_id");
        const ctx = this.fileContext(contractId);
        const root =
          ctx.contract && ctx.worktreePath ? ctx.worktreePath : ctx.repoRoot;
        const files = listRepoTreePaths(root);
        this.sendJson(res, 200, { root, files });
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    // C.10h：资源管理器右键删除（鉴权 + P.1 保护清单；尽量废纸篓）
    if (method === "POST" && pathname === "/api/repo/delete") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          path?: string;
          contract_id?: string;
        };
        const ctx = this.fileContext(body.contract_id ?? null);
        const fileRoot =
          ctx.contract && ctx.worktreePath ? ctx.worktreePath : ctx.repoRoot;
        const outcome = deleteRepoPath({
          protectionRoot: ctx.repoRoot,
          fileRoot,
          relPath: String(body.path ?? ""),
        });
        if (!outcome.ok) {
          this.sendJson(res, outcome.httpStatus, {
            error: outcome.message,
            code: outcome.code,
            message: outcome.message,
          });
          return;
        }
        this.sendJson(res, 200, {
          deleted: true,
          path: outcome.path,
          method: outcome.method,
          message: outcome.message,
        });
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    // C.10i：新建文件 / 文件夹（鉴权 + P.1）
    if (method === "POST" && pathname === "/api/repo/create") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          parent?: string;
          name?: string;
          kind?: "file" | "dir";
          contract_id?: string;
        };
        const kind = body.kind === "dir" ? "dir" : "file";
        const ctx = this.fileContext(body.contract_id ?? null);
        const fileRoot =
          ctx.contract && ctx.worktreePath ? ctx.worktreePath : ctx.repoRoot;
        const outcome = createRepoPath({
          protectionRoot: ctx.repoRoot,
          fileRoot,
          parentRel: String(body.parent ?? ""),
          name: String(body.name ?? ""),
          kind,
        });
        if (!outcome.ok) {
          this.sendJson(res, outcome.httpStatus, {
            error: outcome.message,
            code: outcome.code,
            message: outcome.message,
          });
          return;
        }
        this.sendJson(res, 200, {
          created: true,
          path: outcome.path,
          kind: outcome.kind,
          message: outcome.message,
        });
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    // C.10i：重命名（鉴权 + P.1）
    if (method === "POST" && pathname === "/api/repo/rename") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          from?: string;
          to?: string;
          contract_id?: string;
        };
        const ctx = this.fileContext(body.contract_id ?? null);
        const fileRoot =
          ctx.contract && ctx.worktreePath ? ctx.worktreePath : ctx.repoRoot;
        const outcome = renameRepoPath({
          protectionRoot: ctx.repoRoot,
          fileRoot,
          fromRel: String(body.from ?? ""),
          toRel: String(body.to ?? ""),
        });
        if (!outcome.ok) {
          this.sendJson(res, outcome.httpStatus, {
            error: outcome.message,
            code: outcome.code,
            message: outcome.message,
          });
          return;
        }
        this.sendJson(res, 200, {
          renamed: true,
          from: outcome.from,
          to: outcome.to,
          message: outcome.message,
        });
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    // TASK-H.4：空目录 / 无 .git 单键 git init（已有仓幂等跳过）
    if (method === "POST" && pathname === "/api/repo/git-init") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      let body: { confirm?: boolean } = {};
      try {
        body = (await this.readJsonBody(req)) as { confirm?: boolean };
      } catch {
        body = {};
      }
      const info = inspectGitRepo(this.repoRoot);
      // 单键：前端点确认后传 confirm:true；已有 .git 时幂等跳过
      const result = ensureGitInit(this.repoRoot, {
        confirm: body.confirm === true,
      });
      void info;
      if (!result.ok) {
        this.sendJson(
          res,
          result.code === "E_GIT_INIT_UNCONFIRMED" ? 409 : 500,
          {
            error: result.message,
            code: result.code ?? "E_GIT_INIT_FAILED",
            ...result,
          },
        );
        return;
      }
      this.sendJson(res, 200, result);
      return;
    }

    // C.10i：在 Finder / 文件管理器中显示（鉴权；只读）
    if (method === "POST" && pathname === "/api/repo/reveal") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          path?: string;
          contract_id?: string;
        };
        const ctx = this.fileContext(body.contract_id ?? null);
        const fileRoot =
          ctx.contract && ctx.worktreePath ? ctx.worktreePath : ctx.repoRoot;
        const outcome = revealRepoPath({
          fileRoot,
          relPath: String(body.path ?? ""),
        });
        if (!outcome.ok) {
          this.sendJson(res, outcome.httpStatus, {
            error: outcome.message,
            code: outcome.code,
            message: outcome.message,
          });
          return;
        }
        this.sendJson(res, 200, {
          revealed: true,
          path: outcome.path,
          message: outcome.message,
        });
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    if (method === "GET" && pathname === "/api/arch/graph") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const { graph, durationMs } = getOrCreateRepoGraph(this.repoRoot);
        this.sendJson(res, 200, {
          durationMs,
          stats: graph.getStats(),
          cycles: graph.detectCycles(),
          graph: graph.toJSON(),
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (method === "GET" && pathname === "/api/settings") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      this.sendJson(res, 200, { settings: getModelSettings() });
      return;
    }

    if (method === "POST" && pathname === "/api/settings/openai-key") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          api_key?: string;
          model?: string;
          provider?: string;
          base_url?: string;
          baseURL?: string;
        };
        if (!body.api_key || body.api_key.trim().length < 8) {
          this.sendJson(res, 400, { error: "api_key is required" });
          return;
        }
        setRuntimeKey(body.api_key, body.model, {
          ...(body.provider ? { provider: body.provider } : {}),
          ...((body.base_url ?? body.baseURL)
            ? { baseURL: body.base_url ?? body.baseURL }
            : {}),
        });
        // 绝不回显 Key
        this.sendJson(res, 200, { settings: getModelSettings() });
      } catch (err) {
        this.sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    // TASK-L.10：读项目计划（含服务端权威下一份）
    if (method === "GET" && pathname === "/api/project/plan") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const plan = readPlan(this.repoRoot);
        if (!plan) {
          this.sendJson(res, 404, {
            error: "project plan not found",
            code: "E_PLAN_INVALID",
          });
          return;
        }
        const next = nextStub(plan);
        this.sendJson(res, 200, {
          ok: true,
          plan,
          next_stub_id: next?.stub_id ?? null,
          next_stub: next,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    // TASK-L.8：计划补丁合并与分解器
    if (method === "POST" && pathname === "/api/project/plan/patch") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          patch?: PlanPatch;
          removed_by?: "user" | "replan";
          scheme?: unknown;
          repo_facts?: RepoFacts;
        };
        const patch = body.patch;
        if (!patch || !Array.isArray(patch.ops)) {
          this.sendJson(res, 400, { error: "patch.ops required" });
          return;
        }
        // 用户 HTTP 路径只接受 remove_stub / reorder（供 L.10）
        for (const op of patch.ops) {
          if (op.op !== "remove_stub" && op.op !== "reorder") {
            this.sendJson(res, 422, {
              error: "only remove_stub and reorder are allowed",
              code: "E_PLAN_INVALID",
              rejected_op: op.op,
            });
            return;
          }
        }
        const plan = readPlan(this.repoRoot);
        if (!plan) {
          this.sendJson(res, 404, {
            error: "project plan not found",
            code: "E_PLAN_INVALID",
          });
          return;
        }
        // scheme / repo_facts：调用方传入；缺省用计划上的 scheme_id 占位最小视图
        const scheme = (body.scheme ?? {
          scheme_id: plan.scheme_id,
          scheme_revision: plan.scheme_revision,
          size_hint: "standard",
          goals: [],
          out_of_scope: [],
          modules: [],
          entities: [],
          acceptance: [],
        }) as Parameters<typeof applyPlanPatch>[2];
        const repoFacts: RepoFacts = body.repo_facts ?? {
          has_test_script: true,
          has_modules_yaml: true,
          existing_dirs: ["src"],
        };
        const removedBy =
          body.removed_by ??
          (patch.ops.some((o) => o.op === "remove_stub") ? "user" : "replan");
        const result = applyPlanPatch(plan, patch, scheme, repoFacts, {
          removed_by: removedBy,
        });
        if (!result.ok) {
          const status = httpStatusForErrorCode(result.code) ?? 409;
          this.sendJson(res, status, {
            ok: false,
            code: result.code,
            error: result.plain_message ?? result.code,
            violations: result.violations,
            discarded: result.discarded,
          });
          return;
        }
        // 仅锁定丢弃、其余成功：仍写入（PD-08）
        writePlan(this.repoRoot, result.plan);
        this.sendJson(res, 200, {
          ok: true,
          plan: result.plan,
          discarded: result.discarded,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (
      method === "POST" &&
      pathname === "/api/project/architecture-baseline/ensure-minimal"
    ) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        // 资格判定读台账与密封证明；请求体 scheme（中栏投影）忽略，也不再强求。
        await this.readJsonBody(req);
        const ensured = ensureMinimalReadyPab({
          projectRoot: this.repoRoot,
        });
        if (!ensured.ok) {
          this.sendJson(res, 422, {
            ok: false,
            code: ensured.code,
            error: ensured.plain_message,
          });
          return;
        }
        this.sendJson(res, 200, {
          ok: true,
          pab: ensured.pab,
          created: ensured.created,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (
      method === "POST" &&
      pathname === "/api/project/architecture-baseline/ensure-full"
    ) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        // 资格判定读台账与密封证明；请求体 scheme（中栏投影）忽略，也不再强求。
        await this.readJsonBody(req);
        const ensured = ensureFullReadyPab({
          projectRoot: this.repoRoot,
        });
        if (!ensured.ok) {
          this.sendJson(res, 422, {
            ok: false,
            code: ensured.code,
            error: ensured.plain_message,
          });
          return;
        }
        this.sendJson(res, 200, {
          ok: true,
          pab: ensured.pab,
          created: ensured.created,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (method === "POST" && pathname === "/api/project/plan/decompose") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = (await this.readJsonBody(req)) as {
          scheme?: Parameters<typeof decompose>[0]["scheme"];
          repo_facts?: RepoFacts;
          pab?: ReadyPabView | null;
          project_id?: string;
        };
        // 分解输入读台账与密封证明；请求体 scheme（中栏投影）忽略，也不再强求。
        const loaded = loadSealedLedgerSchemeForMinimalPab(this.repoRoot);
        if (!loaded.ok) {
          this.sendJson(res, 422, {
            ok: false,
            code: loaded.code,
            error: loaded.plain_message,
            violations: [],
            model_calls: 0,
          });
          return;
        }
        const repoFacts: RepoFacts = body.repo_facts ?? {
          has_test_script: true,
          has_modules_yaml: true,
          existing_dirs: ["src"],
        };
        const existing = readPlan(this.repoRoot);
        const resolved = resolvePabForDecompose({
          projectRoot: this.repoRoot,
          pab: body.pab ?? null,
        });
        if (resolved.failure && resolved.pab === null) {
          this.sendJson(res, 422, {
            ok: false,
            code: resolved.failure.code,
            error: resolved.failure.plain_message,
            violations: [],
            model_calls: 0,
          });
          return;
        }
        const result = await decompose({
          scheme: loaded.scheme,
          repoFacts,
          pab: resolved.pab,
          existingPlan: existing,
          ...(body.project_id !== undefined
            ? { project_id: body.project_id }
            : {}),
        });
        if (!result.ok) {
          this.sendJson(res, 422, {
            ok: false,
            code: result.code,
            error: result.plain_message,
            violations: result.violations ?? [],
            model_calls: result.model_calls,
          });
          return;
        }
        writePlan(this.repoRoot, result.plan);
        this.sendJson(res, 200, {
          ok: true,
          plan: result.plan,
          patch: result.patch,
          model_calls: result.model_calls,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    // TASK-L.13：追踪链反查「这段为什么存在」
    if (method === "GET" && pathname === "/api/trace/why") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      const filePath = parsedUrl.searchParams.get("path") ?? "";
      const lineRaw = parsedUrl.searchParams.get("line") ?? "";
      const line = Number(lineRaw);
      if (!filePath.trim() || !Number.isInteger(line) || line < 1) {
        this.sendJson(res, 400, {
          error: "path and positive integer line are required",
          code: "E_TRACE_BROKEN",
        });
        return;
      }
      // 拒绝绝对路径与 .. 逃逸
      const rel = filePath.replace(/\\/g, "/");
      if (rel.startsWith("/") || rel.includes("..")) {
        this.sendJson(res, 400, {
          error: "path must be repo-relative without ..",
          code: "E_TRACE_BROKEN",
        });
        return;
      }
      try {
        const result = await explainLine({
          repoRoot: this.repoRoot,
          path: rel,
          line,
        });
        this.sendJson(res, 200, result);
      } catch (err) {
        if (err instanceof TraceBrokenError) {
          this.sendJson(res, 404, {
            ok: false,
            code: err.code,
            error: err.message,
            ring: err.ring,
            detail: err.detail,
            commit: err.commit ?? null,
            contract_id: err.contract_id ?? null,
            plain_message: plainMessageForErrorCode(E_TRACE_BROKEN),
          });
          return;
        }
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    // TASK-L.18：系统知识库只读 API（/api/knowledge/*；与 /api/design/* 错开）
    if (method === "GET" && pathname === "/api/knowledge/modules") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const loaded = loadModulesForRepo(this.repoRoot);
        if (!loaded.ok) {
          this.sendJson(res, 200, {
            ok: false,
            modules: [],
            edges: [],
            reason: loaded.reason,
            message:
              loaded.reason === "missing"
                ? "还没有系统模块地图。等知识库引导合同写好 docs/system/modules.yaml 后，这里会显示模块卡和依赖。"
                : `modules.yaml 无法解析：${loaded.detail}`,
          });
          return;
        }
        const edges: Array<{ from: string; to: string }> = [];
        for (const m of loaded.data.modules) {
          for (const dep of m.depends_on) {
            edges.push({ from: m.id, to: dep });
          }
        }
        this.sendJson(res, 200, {
          ok: true,
          modules: loaded.data.modules.map((m) => ({
            id: m.id,
            name: m.name,
            purpose: m.purpose,
            paths: m.paths,
            depends_on: m.depends_on,
            interfaces: m.interfaces,
          })),
          edges,
          reason: null,
          message: null,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (method === "GET" && pathname === "/api/knowledge/impact") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      const filePath = parsedUrl.searchParams.get("path") ?? "";
      const rel = filePath.replace(/\\/g, "/");
      if (!rel.trim()) {
        this.sendJson(res, 400, { error: "path is required" });
        return;
      }
      if (rel.startsWith("/") || rel.includes("..")) {
        this.sendJson(res, 400, {
          error: "path must be repo-relative without ..",
        });
        return;
      }
      try {
        const loaded = loadModulesForRepo(this.repoRoot);
        if (!loaded.ok) {
          this.sendJson(res, 200, {
            path: rel,
            owners: [],
            affected: [],
            edges: [],
            empty_reason: "no_modules",
          });
          return;
        }
        const result = impactClosure({
          modules: loaded.data.modules,
          path: rel,
          interfaceConsumers: loaded.interfaceConsumers,
        });
        this.sendJson(res, 200, result);
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    // TASK-J.19：DN-2「可以/不行」设计依赖入口（命名空间 /api/design/*）
    if (pathname === "/api/design" || pathname.startsWith("/api/design/")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleDesign(req, res, method, pathname);
      return;
    }

    // TASK-P1.18：Nonce 验收 / 运维探口（签发 / 消费 / 查询）。
    // 仅主 sessionToken（isAuthorized）；受限 mcpToken 不得越权访问。
    if (isNonceProbePath(pathname)) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleNonceProbe(req, res, method, pathname);
      return;
    }

    // TASK-W.8：受管 MCP HTTP 端点（供 Worker 在 --strict-mcp-config 下挂接）
    if (pathname === "/api/mcp" || pathname.startsWith("/api/mcp/")) {
      if (!this.isMcpAuthorized(req)) {
        this.sendJson(res, 401, {
          error: "Unauthorized",
          message: "Bearer session or MCP token required",
        });
        return;
      }
      await this.mcpServer.handleHttpRequest(req, res);
      return;
    }

    // TASK-L.15：发布生命周期
    if (pathname === "/api/releases" || pathname.startsWith("/api/releases/")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleReleases(req, res, method, pathname);
      return;
    }

    // TASK-L.17c：试玩门禁读侧（薄路由）。只委托 evaluatePlaytestGuard，零改判定逻辑。
    if (pathname === "/api/playtest/status") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      if (method !== "GET") {
        this.sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      const contractId = (
        parsedUrl.searchParams.get("contract_id") ?? ""
      ).trim();
      if (!contractId) {
        this.sendJson(res, 400, {
          error: "contract_id_required",
          code: "E_PLAYTEST_CONTRACT_REQUIRED",
          message: "需要 contract_id",
        });
        return;
      }
      const verdict = evaluatePlaytestGuard({
        repoRoot: this.repoRoot,
        contractId,
      });
      this.sendJson(res, 200, verdict);
      return;
    }

    // TASK-L.17b：结构化试玩证据。请求体只收 contract_id + user_verdict；
    // release_id / timestamp / operator 一律服务端装配（防伪造用户认可）。
    if (pathname === "/api/playtest/evidence") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      if (method !== "POST") {
        this.sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      let rawBody: unknown = {};
      try {
        rawBody = await this.readJsonBody(req);
      } catch (err) {
        this.sendJson(res, 400, {
          error: (err as Error).message,
          code: "E_PLAYTEST_BAD_REQUEST",
        });
        return;
      }
      const result = handlePlaytestEvidenceRequest(this.repoRoot, rawBody);
      this.sendJson(res, result.status, result.body);
      return;
    }

    // TASK-L.17d：参考站抓取成果 → CompareView snapshots（薄读侧）。
    // 经 WebIngestProxy 受控 GET；screenshot_url 本卡恒 null；不持久化快照库。
    if (pathname === "/api/playtest/reference-snapshots") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      if (method !== "GET") {
        this.sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      const contractId = parsedUrl.searchParams.get("contract_id");
      const result = await handleReferenceSnapshotsRequest(
        this.repoRoot,
        contractId,
      );
      this.sendJson(res, result.status, result.body);
      return;
    }
    // TASK-L.14：凭据保险库 HTTP（永不返回明文值）
    if (method === "GET" && pathname === "/api/vault") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const vault = this.vault ?? getActiveVault();
        const names = vault ? await vault.listNames() : [];
        this.sendJson(res, 200, {
          names,
          backend: vault?.backendKind ?? null,
        });
      } catch (err) {
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (method === "PUT" && pathname.startsWith("/api/vault/")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      const name = decodeURIComponent(pathname.slice("/api/vault/".length));
      try {
        const body = (await this.readJsonBody(req)) as { value?: string };
        if (typeof body.value !== "string") {
          this.sendJson(res, 400, {
            error: "value is required",
            code: "E_VAULT_NAME_INVALID",
          });
          return;
        }
        let vault = this.vault ?? getActiveVault();
        if (!vault) {
          vault = await createVault({ repoRoot: this.repoRoot });
          this.vault = vault;
          setActiveVault(vault);
        }
        await vault.setSecret(name, body.value);
        this.sendJson(res, 200, { ok: true, name });
      } catch (err) {
        if (err instanceof VaultError) {
          const status =
            err.code === "E_VAULT_VALUE_TOO_SHORT" ||
            err.code === "E_VAULT_NAME_INVALID"
              ? 400
              : 404;
          this.sendJson(res, status, { error: err.message, code: err.code });
          return;
        }
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    if (method === "DELETE" && pathname.startsWith("/api/vault/")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      const name = decodeURIComponent(pathname.slice("/api/vault/".length));
      try {
        const vault = this.vault ?? getActiveVault();
        if (vault) await vault.deleteSecret(name);
        this.sendJson(res, 200, { ok: true, name });
      } catch (err) {
        if (err instanceof VaultError) {
          this.sendJson(res, 400, { error: err.message, code: err.code });
          return;
        }
        this.sendJson(res, 500, { error: (err as Error).message });
      }
      return;
    }

    // TASK-C.14：项目现状基线档案
    if (pathname.startsWith("/api/records")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleRecords(req, res, method, pathname);
      return;
    }

    if (pathname.startsWith("/api/baseline")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleBaseline(req, res, method, pathname);
      return;
    }

    if (pathname.startsWith("/api/graph")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleTaskGraph(req, res, method, parsedUrl);
      return;
    }

    if (pathname === "/api/supervisor/dispute") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSupervisorDispute(req, res, method);
      return;
    }

    if (pathname === "/api/supervisor/scheme-acceptance") {
      // 只读投影（挂账⑬ 方案 A）：不写盘，沿既有 Bearer 鉴权。
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      if (method !== "GET") {
        this.sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      this.sendJson(
        res,
        200,
        projectSchemeAcceptance(readSchemeLedger(this.repoRoot)),
      );
      return;
    }

    if (
      pathname === "/api/supervisor/intent/status" ||
      pathname === "/api/supervisor/intent/retry"
    ) {
      // TASK-P1.33：编译状态只读 / 显式同批重试；沿既有 Bearer 鉴权。
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      if (pathname === "/api/supervisor/intent/status") {
        this.handleIntentCompilerStatus(res, method);
      } else {
        this.handleIntentCompilerRetry(res, method);
      }
      return;
    }

    if (pathname === "/api/supervisor/scheme-midpane") {
      // TASK-J.22a：中栏只读投影；不写盘、无副作用、不触发封存。
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      if (method !== "GET") {
        this.sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      this.sendJson(
        res,
        200,
        projectSchemeMidpane(readSchemeLedger(this.repoRoot)),
      );
      return;
    }

    if (pathname === "/api/supervisor/surface-log") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSurfaceLog(req, res, method);
      return;
    }

    if (
      pathname === "/api/preview/real/start" ||
      pathname === "/api/preview/real/stop" ||
      pathname === "/api/preview/real/status"
    ) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleRealPlaytest(req, res, method, pathname, parsedUrl);
      return;
    }

    if (pathname === "/api/desktop/pick-folder") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      this.handleDesktopPickFolder(req, res, method, pathname);
      return;
    }

    if (pathname === "/api/desktop/create-empty-project") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleDesktopCreateEmptyProject(req, res, method, pathname);
      return;
    }

    if (pathname.startsWith("/api/recent-projects")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleRecentProjects(req, res, method, pathname);
      return;
    }

    if (pathname === "/api/supervisor/prototype") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSupervisorPrototype(req, res, method, parsedUrl);
      return;
    }

    if (pathname === "/api/supervisor/journey") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSupervisorJourney(req, res, method, parsedUrl);
      return;
    }

    if (pathname === "/api/supervisor/turns") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSchemeTurnRegister(req, res, method);
      return;
    }

    // TASK-C.17：前端轻量 UI trace → 同日志体系
    if (pathname === "/api/client-events") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleClientEvents(req, res, method);
      return;
    }

    if (pathname === "/api/supervisor/scheme/backlink-preview") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSchemeBacklinkPreview(req, res, method);
      return;
    }

    if (pathname === "/api/supervisor/scheme/freeze") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSchemeSnapshot(req, res, method, parsedUrl);
      return;
    }

    if (pathname === "/api/supervisor/scope/preflight") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleScopePreflight(req, res, method);
      return;
    }

    if (pathname === "/api/supervisor/draft") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleSupervisorDraft(req, res, method);
      return;
    }

    if (pathname === "/api/worktree/files") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleWorktreeFiles(req, res, method, parsedUrl);
      return;
    }

    if (pathname.startsWith("/api/protection")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleProtection(req, res, method, pathname);
      return;
    }

    if (pathname.startsWith("/api/chat")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await this.handleChat(req, res, method, pathname);
      return;
    }

    if (pathname === "/api/rfis" || pathname.startsWith("/api/rfis/")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      await handleRfiRoutes(this, req, res, method, pathname);
      return;
    }

    if (pathname.startsWith("/api/contracts")) {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, {
          error: "Unauthorized",
          message: "Bearer session token required",
        });
        return;
      }
      await handleContractRoutes(this, req, res, method, pathname);
      return;
    }

    if (method === "POST" && pathname === "/api/shutdown") {
      if (!this.isAuthorized(req)) {
        this.sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      this.sendJson(res, 200, { status: "shutting_down" });
      // Asynchronously initiate graceful shutdown without blocking response
      setImmediate(() => {
        this.stop().catch((err) => {
          console.error("[Stagent Daemon] Error during shutdown:", err);
        });
      });
      return;
    }

    // TASK-D.1b：API 未命中时尝试同源托管控制台静态资源（dist/public）
    const staticResult = tryServeConsoleStatic(req, res, this.consolePublicDir);
    if (staticResult.served) {
      return;
    }

    this.sendJson(res, 404, {
      error: "Not Found",
      path: pathname,
    });
  }

  /** TASK-C.14f：推送基线进度（与 GET /api/baseline 同形） */
  private broadcastBaselineProgress(
    archive: BaselineArchive | null,
    phase: "stub" | "p0" | "deep" | "done" | "failed" | "accepted",
  ): void {
    const scanning =
      phase === "stub" ||
      phase === "p0" ||
      phase === "deep" ||
      this.baselineScanInFlight !== null;
    this.broadcast("BASELINE_PROGRESS", {
      phase,
      scanning:
        scanning &&
        phase !== "done" &&
        phase !== "failed" &&
        phase !== "accepted",
      accept_label: "认可此基线作为后续参考",
      grants_construction: false as const,
      archive,
    });
  }

  /**
   * TASK-C.14：确保基线渐进扫在跑（打开即扫；已有进行中则复用）。
   */
  ensureBaselineScan(force = false): Promise<BaselineArchive> {
    if (!force && this.baselineScanInFlight) {
      return this.baselineScanInFlight;
    }
    const existing = getLatestBaseline(this.repoRoot);
    if (
      !force &&
      existing &&
      (existing.phase === "done" || existing.phase === "failed") &&
      existing.p0
    ) {
      return Promise.resolve(existing);
    }
    // 同步落一张「正在整理现状」桩，保证首个 GET 立刻有进度文案
    if (!existing || force) {
      const stub: BaselineArchive = {
        schema_version: "1.0.0",
        kind: "project_baseline_archive",
        scan_id: newBaselineScanId(),
        scanned_at: new Date().toISOString(),
        tool_version: this.version,
        review_status: "pending_review",
        accepted_at: null,
        grants_construction: false,
        phase: "p0",
        progress_copy: SCAN_PROGRESS_COPY.scanning,
        p0: null,
        deep: null,
        dirty: {
          clean: true,
          uncommitted: [],
          untracked: [],
          steward_message: null,
          protect_paths: [],
          dirty_exclusions: [],
        },
        os_sandbox: null,
        ignore_rules: ["node_modules/", ".git/", ".stagent/"],
        incomplete: false,
        notes: ["打开即自动扫；确认≠授权"],
      };
      writeBaselineArchive(this.repoRoot, stub);
      this.broadcastBaselineProgress(stub, "stub");
    }
    const run = runProgressiveBaselineScan({
      repoRoot: this.repoRoot,
      toolVersion: this.version,
      callbacks: {
        onP0: (archive) => {
          this.broadcastBaselineProgress(archive, "p0");
        },
        onDeep: (archive) => {
          this.broadcastBaselineProgress(archive, "deep");
        },
        onDone: (archive) => {
          const phase = archive.phase === "failed" ? "failed" : "done";
          this.broadcastBaselineProgress(archive, phase);
        },
      },
    }).finally(() => {
      if (this.baselineScanInFlight === run) {
        this.baselineScanInFlight = null;
      }
    });
    this.baselineScanInFlight = run;
    return run;
  }

  /**
   * GET  /api/baseline           —— 读最新档案；若无则触发打开即扫
   * POST /api/baseline/scan      —— 强制重扫
   * POST /api/baseline/accept    —— 「认可此基线作为后续参考」（≠授权施工）
   */

  /**
   * TASK-H.8：records 脱敏导出 / 单项目清理（本地权威，不上云）。
   * POST /api/records/export   —— 脱敏 zip
   * POST /api/records/cleanup  —— 幂等清除 .stagent/records/
   */
  private async handleRecords(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    if (method !== "POST") {
      this.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    if (pathname === "/api/records/export") {
      let outPath: string | undefined;
      try {
        const body = (await this.readJsonBody(req).catch(() => ({}))) as {
          out_path?: unknown;
        };
        if (typeof body.out_path === "string" && body.out_path.trim()) {
          outPath = body.out_path.trim();
        }
      } catch {
        /* empty body ok */
      }
      const result = exportRedactedRecordsZip({
        repoRoot: this.repoRoot,
        ...(outPath ? { outPath } : {}),
      });
      this.sendJson(res, result.ok ? 200 : 400, result);
      return;
    }
    if (pathname === "/api/records/cleanup") {
      const result = cleanupProjectRecords(this.repoRoot);
      this.sendJson(res, result.ok ? 200 : 400, result);
      return;
    }
    this.sendJson(res, 404, { error: "Not found" });
  }

  private async handleBaseline(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
  ): Promise<void> {
    try {
      if (method === "GET" && pathname === "/api/baseline") {
        let archive = getLatestBaseline(this.repoRoot);
        if (!archive || archive.phase === "idle") {
          void this.ensureBaselineScan();
          archive = getLatestBaseline(this.repoRoot);
        } else if (
          archive.phase === "p0" ||
          archive.phase === "p1" ||
          archive.phase === "p2"
        ) {
          void this.ensureBaselineScan();
        }
        this.sendJson(res, 200, {
          archive,
          scanning: this.baselineScanInFlight !== null,
          accept_label: "认可此基线作为后续参考",
          grants_construction: false,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/baseline/scan") {
        const archive = await this.ensureBaselineScan(true);
        this.sendJson(res, 200, {
          archive,
          scanning: false,
          accept_label: "认可此基线作为后续参考",
          grants_construction: false,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/baseline/accept") {
        let body: { scan_id?: string } = {};
        try {
          body = (await this.readJsonBody(req)) as { scan_id?: string };
        } catch {
          body = {};
        }
        const archive = acceptBaselineAsReference(
          this.repoRoot,
          typeof body.scan_id === "string" ? body.scan_id : undefined,
        );
        this.broadcastBaselineProgress(archive, "accepted");
        this.sendJson(res, 200, {
          archive,
          accepted: true,
          grants_construction: false,
          note: "已认可为后续参考；未授予施工写权，未签发 exec_token",
        });
        return;
      }

      this.sendJson(res, 404, { error: "Not Found", path: pathname });
    } catch (err) {
      this.sendJson(res, 400, { error: (err as Error).message });
    }
  }

  private installSignalHandlers(): void {
    const handleSignal = () => {
      this.stop().finally(() => {
        process.exit(0);
      });
    };

    process.once("SIGINT", handleSignal);
    process.once("SIGTERM", handleSignal);

    this.signalCleanupFn = () => {
      process.removeListener("SIGINT", handleSignal);
      process.removeListener("SIGTERM", handleSignal);
    };
  }

  /**
   * TASK-P1.67：拉起网关独立子进程。
   * 传参经宿主 stdin（密钥不进 argv / env）；异常退出登记 fail-closed 故障态。
   */
  private async startModelGatewayChild(): Promise<void> {
    const wiring = this.modelGatewayChildWiring;
    if (!wiring) return;
    this.modelGatewayChildFault = null;

    const hostOptions: ModelGatewayChildHostOptions = {
      socketPath: wiring.socketPath,
      apiKey: wiring.apiKey,
      allowlist: wiring.allowlist,
      ...(wiring.defaultUpstreamHost === undefined
        ? {}
        : { defaultUpstreamHost: wiring.defaultUpstreamHost }),
      ...(wiring.upstreamProtocol === undefined
        ? {}
        : { upstreamProtocol: wiring.upstreamProtocol }),
      ...(wiring.authScheme === undefined
        ? {}
        : { authScheme: wiring.authScheme }),
      // 本卡默认 inline-mock；真 vendor 上游须另授权。
      upstream: wiring.upstream ?? {
        kind: "inline-mock",
        marker: "p167-daemon",
      },
      ...(wiring.startTimeoutMs === undefined
        ? {}
        : { startTimeoutMs: wiring.startTimeoutMs }),
      ...(wiring.stopTimeoutMs === undefined
        ? {}
        : { stopTimeoutMs: wiring.stopTimeoutMs }),
      ...(wiring.packageRoot === undefined
        ? {}
        : { packageRoot: wiring.packageRoot }),
      ...(wiring.entryPath === undefined
        ? {}
        : { entryPath: wiring.entryPath }),
      ...(wiring.execPath === undefined ? {} : { execPath: wiring.execPath }),
      ...(wiring.env === undefined ? {} : { env: wiring.env }),
      onExit: (info) => {
        try {
          wiring.onExit?.(info);
        } catch {
          /* observer must not break fail-closed */
        }
        if (info.unexpected) {
          this.modelGatewayChildFault = {
            code: E_MODEL_GATEWAY_CHILD_EXITED,
            unexpected: true,
            exit: info,
            at: new Date().toISOString(),
          };
          try {
            appendDaemonLog(this.repoRoot, {
              level: "error",
              kind: "model_gateway_child_unexpected_exit",
              code: E_MODEL_GATEWAY_CHILD_EXITED,
              detail: {
                exitCode: info.code,
                signal: info.signal,
                message:
                  "gateway child exited unexpectedly; refuse silent degrade (fail-closed)",
              },
            });
          } catch {
            /* logging best-effort */
          }
        }
      },
    };

    const host = new ModelGatewayChildHost(hostOptions);
    this.modelGatewayChildHost = host;
    await host.start();
  }

  /** TASK-P1.67：回收网关子进程（幂等）。 */
  private async stopModelGatewayChild(): Promise<void> {
    const host = this.modelGatewayChildHost;
    if (!host) return;
    try {
      await host.stop();
    } finally {
      this.modelGatewayChildHost = null;
    }
  }
}

/**
 * Explicit MODEL_GATEWAY wiring: Worker container execution is refused while
 * the gateway child is not ready or has exited unexpectedly. The proxy keeps
 * the underlying DockerContainerHost instance/methods intact (including A1's
 * overlay capability) and never falls back to host/direct execution.
 */
function withModelGatewayReadinessGate(
  host: ContainerHostPort,
  assertGatewayReady: () => void,
): ContainerHostPort {
  const guardedRun: ContainerHostPort["run"] = async (
    input,
    signal,
    callbacks,
  ) => {
    try {
      assertGatewayReady();
    } catch (err) {
      return {
        exitCode: null,
        stdout: "",
        stderr: err instanceof Error ? err.message : String(err),
        via: "rejected",
        rejection: "HOST_UNAVAILABLE",
        durationMs: 0,
      };
    }
    return host.run(input, signal, callbacks);
  };
  const guardedIsAvailable = (): boolean => {
    try {
      assertGatewayReady();
    } catch {
      return false;
    }
    return host.isAvailable();
  };
  return new Proxy(host as unknown as object, {
    get(target, prop) {
      if (prop === "run") return guardedRun;
      if (prop === "isAvailable") return guardedIsAvailable;
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as unknown as ContainerHostPort;
}

function defaultChatAdapters(repoRoot: string): ChatAdapter[] {
  return [
    // TASK-J.1：右栏是方案搭档，不是施工工人——显式声明 partner（只读工具集）。
    // 不依赖 ClaudeCodeAdapter 的默认值：这一行就是「右栏绝不写主干」的唯一定义处。
    new ClaudeCodeAdapter({
      role: "partner",
      configDir: path.join(repoRoot, ".stagent", "claude-config"),
      verifiedOn: CLAUDE_CODE_VERIFIED_ON,
    }),
    new BaselineChatAdapter(),
    new DemoChatAdapter(),
  ];
}

export function createDaemon(options: DaemonServerOptions): StagentDaemon {
  return new StagentDaemon(options);
}
