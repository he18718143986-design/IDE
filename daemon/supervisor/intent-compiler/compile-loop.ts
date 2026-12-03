/**
 * 意图编译器 Daemon 编译循环（TASK-J.10）。
 *
 * 实施口径：intent-compiler-prompt.md §7；supervisor.md §14.4 / §14.8。
 * - 只由 USER_TURN_COMMITTED 触发（L-1 / V-05）
 * - 1.2s 防抖；同时最多 1 个在途（L-2）
 * - 只有 STALE 重试一次（L-3）；op 级丢弃不重试
 * - 模型依赖经 {@link IntentCompilerModelClient} 注入（ADR-0014 开放形态）
 * - 无钥匙 → 离线兜底信号（L-7 / V-06）；不把编译器输出回流右栏
 */
import {
  assembleCompilerOutput,
  type AssembleBatch,
  type CompilerSchemaEnums,
} from "../../../src/lib/journey/compiler-output-schema";
import { mergeSchemePatch } from "../../../src/lib/journey/scheme-patch-engine";
import type {
  CompilerEvidence,
  EvidenceItem,
  LedgerState,
  MergeJournal,
  MergeResult,
  SchemeDraftV2,
  SchemeOp,
  SchemePatch,
  TranscriptView,
  TurnRef,
} from "../../../src/lib/journey/scheme-patch-types";
import {
  rebuildSchemeFromCorpus,
  type SchemeDraft,
} from "../../../src/lib/journey/scheme-draft";
import type { SupervisorBudgetLedger } from "../budget";
import {
  assertContextHasNoVaultSecrets,
  E_VAULT_SECRET_IN_CONTEXT,
  VaultSecretInContextError,
} from "../../vault/active";
import { getRuntimeKey } from "../../worker/key-store";
import {
  COMPILER_PROMPT_VERSION,
  renderCompilerSystemPrompt,
} from "./system-prompt";
import {
  renderCompilerInput,
  type CompilerTranscriptMessage,
  type ProjectProfileView,
  type RenderCompilerInputResult,
} from "./render-input";

export const COMPILER_DEBOUNCE_MS = 1_200;
export const COMPILER_MODEL_TIMEOUT_MS = 30_000;
export const COMPILER_FAILURE_PROMPT_THRESHOLD = 3;

import {
  OFFLINE_BANNER_TEXT,
  COMPILING_BANNER_TEXT,
  BUDGET_EXCEEDED_BANNER_TEXT,
  FAILURE_BANNER_TEXT,
  TIMEOUT_RETRY_BANNER_TEXT,
  RETRYABLE_FAILURE_BANNER_TEXT,
} from "../../../src/lib/journey/compiler-banners";

export {
  OFFLINE_BANNER_TEXT,
  COMPILING_BANNER_TEXT,
  BUDGET_EXCEEDED_BANNER_TEXT,
  FAILURE_BANNER_TEXT,
  TIMEOUT_RETRY_BANNER_TEXT,
  RETRYABLE_FAILURE_BANNER_TEXT,
};

export type CompilerTrigger =
  | "USER_TURN_COMMITTED"
  | "AI_REPLY_FINISHED"
  | "IDLE_TIMER"
  | "USER_MANUAL_EDIT";

export interface IntentCompilerModelRequest {
  system: string;
  prompt: string;
  /** zod schema 由调用方按 enums 构造后传入；此处只传 enums 以便桩模型忽略 */
  enums: CompilerSchemaEnums;
  signal?: AbortSignal;
  temperature: 0;
}

export interface IntentCompilerModelSuccess {
  ok: true;
  raw: unknown;
  input_tokens: number;
  output_tokens: number;
  model_id: string;
}

export type IntentCompilerModelFailureReason =
  "timeout" | "invalid" | "network" | "canceled" | "schema";

export interface IntentCompilerModelFailure {
  ok: false;
  reason: IntentCompilerModelFailureReason;
  detail?: string;
}

/**
 * 把 generateObject / 模型客户端抛出的错误分成 schema/parse 与 network。
 * 不占用 invalid（已用于 no_key / no_client / 保险库密钥）。
 */
export function classifyThrownCompilerModelError(
  detail: string,
): "schema" | "network" {
  const text = detail.toLowerCase();
  if (
    text.includes("did not match schema") ||
    text.includes("no object generated") ||
    text.includes("ai_noobjectgeneratederror") ||
    text.includes("typevalidationerror") ||
    text.includes("ai_typevalidationerror") ||
    text.includes("failed to parse") ||
    text.includes("json parse") ||
    text.includes("unexpected end of json") ||
    text.includes("unexpected token")
  ) {
    return "schema";
  }
  return "network";
}

export type IntentCompilerModelResult =
  IntentCompilerModelSuccess | IntentCompilerModelFailure;

/** 可替换模型客户端（测试用桩；生产注入 generateObject） */
export interface IntentCompilerModelClient {
  generate(req: IntentCompilerModelRequest): Promise<IntentCompilerModelResult>;
}

export interface CompilerCasWriteInput {
  expectedPrevRevision: number;
  next: LedgerState;
  /** 没有经过编译回合的账本（如手工植入初始态）允许为空 */
  journal?: MergeJournal | null;
  /** 存储层不落盘 patch，仅编译回合内部使用 */
  patch?: SchemePatch;
  promptVersion?: string | null;
  modelId: string | null;
  offline: boolean;
}

/** TASK-P1.20：被拒补丁 journal 的可查询附加字段（落 last_journal JSON）。 */
export type RejectedPatchJournalExtras = {
  rejection_code: string;
  rejected_at: string;
  rejected_patch: SchemePatch;
  invariant_issues?: ReadonlyArray<{ id: string; message: string }>;
};

/**
 * 把拒绝原因、补丁内容与时点附到 MergeJournal。
 * 类型文件不可改，附加字段靠 JSON 整单落盘（存储层不单独落盘 input.patch）。
 */
export function attachRejectedPatchJournalFields(
  journal: MergeJournal,
  extras: RejectedPatchJournalExtras,
): MergeJournal {
  return Object.assign({}, journal, extras);
}

export function readRejectedPatchJournalFields(
  journal: MergeJournal,
): Partial<RejectedPatchJournalExtras> {
  const rec = journal as MergeJournal & Partial<RejectedPatchJournalExtras>;
  const extras: Partial<RejectedPatchJournalExtras> = {};
  if (typeof rec.rejection_code === "string") {
    extras.rejection_code = rec.rejection_code;
  }
  if (typeof rec.rejected_at === "string") {
    extras.rejected_at = rec.rejected_at;
  }
  if (rec.rejected_patch && typeof rec.rejected_patch === "object") {
    extras.rejected_patch = rec.rejected_patch;
  }
  if (Array.isArray(rec.invariant_issues)) {
    extras.invariant_issues = rec.invariant_issues;
  }
  return extras;
}

export type CompilerCasWriteResult =
  { ok: true; revision: number } | { ok: false; reason: "cas_mismatch" | "io" };

export interface CompilerLoopDeps {
  /** 读取当前账本 */
  getState: () => LedgerState;
  /** 全量/可见 transcript */
  getTranscript: () => readonly CompilerTranscriptMessage[];
  getTranscriptView: () => TranscriptView;
  getProfile?: () => ProjectProfileView | null;
  getHistorySummary?: () => string | null;
  /** 方案是否已冻结（冻结则不编译） */
  isFrozen?: () => boolean;
  /** 是否有模型钥匙；缺省时看 modelClient !== null */
  hasModelKey?: () => boolean;
  modelClient: IntentCompilerModelClient | null;
  budget?: SupervisorBudgetLedger | null;
  /** CAS 落盘 */
  casWrite: (input: CompilerCasWriteInput) => Promise<CompilerCasWriteResult>;
  /** 确定性 new id */
  newId?: (prefix: "ITEM") => string;
  /** 8 位 hex；测试可注入 */
  randomNonce?: () => string;
  /** 时钟 */
  now?: () => number;
  /** 定时器注入 */
  setTimeoutFn?: (fn: () => void, ms: number) => unknown;
  clearTimeoutFn?: (handle: unknown) => void;
  /** 状态横幅 */
  onBanner?: (text: string | null) => void;
  /** 离线兜底后回调（宿主可把启发式 SchemeDraft 刷进中栏） */
  onOfflineFallback?: (corpus: string) => void;
  /** 结构化日志（禁用户原文） */
  onLog?: (entry: Record<string, unknown>) => void;
}

export interface CompilerLoopStats {
  modelCalls: number;
  failureCount: number;
  /** 已推进的批次游标（已消费的最后一条 turn_id） */
  batchCursor: string | null;
  lastStatus:
    | "idle"
    | "debouncing"
    | "running"
    | "applied"
    | "noop"
    | "stale"
    | "rejected"
    | "offline"
    | "budget"
    | "frozen"
    | null;
}

/** TASK-P1.33：最近一次编译失败（进程内；Daemon 重启后不保留）。 */
export interface CompilerLastFailure {
  stage: string;
  detail: string;
  /** 模型调用 30s 超时（stage=model / detail=timeout） */
  timeout: boolean;
  /** ISO 时间 */
  at: string;
}

/** TASK-P1.33：只读编译状态快照（供 GET /api/supervisor/intent/status）。 */
export interface CompilerStatusSnapshot {
  status: CompilerLoopStats["lastStatus"];
  failure_count: number;
  last_failure: CompilerLastFailure | null;
  /** 游标之后尚未消费的用户回合数 */
  pending_turns: number;
  in_flight: boolean;
  retry_available: boolean;
  /** 当前横幅文案（与 onBanner 最后一次下发一致） */
  banner: string | null;
}

export type CompilerRetryReason =
  | "accepted"
  | "queued"
  | "disposed"
  | "no_pending"
  | "turn_not_pending"
  | "not_failed"
  | "frozen";

export interface CompilerRetryResult {
  accepted: boolean;
  reason: CompilerRetryReason;
}

function defaultNonce(): string {
  const bytes = new Uint8Array(4);
  // 非加密随机即可；Node / 浏览器
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * 台账中已占用的最大 ITEM 序号（扫描整份台账，含墓地、建议等处的引用）。
 * 以台账为唯一事实来源：不依赖进程内计数器，因而重启后与同进程内的新批次都不会撞号。
 */
export function maxItemSeqInLedger(state: LedgerState): number {
  let max = 0;
  for (const m of JSON.stringify(state).matchAll(/\bITEM-(\d+)\b/g)) {
    const n = Number(m[1]);
    if (Number.isSafeInteger(n) && n > max) max = n;
  }
  return max;
}

/**
 * 批次级 ITEM 分配器：起点 = 台账最大序号 + 1，批内单调递增。
 * 注入的 newId（测试用）优先，保持原有覆盖能力。
 */
export function createItemIdAllocator(
  state: LedgerState,
  injected?: (prefix: "ITEM") => string,
): (prefix: "ITEM") => string {
  let next = maxItemSeqInLedger(state) + 1;
  return (prefix) => {
    if (injected) return injected(prefix);
    return `${prefix}-${next++}`;
  };
}

/**
 * TASK-J.49：组装成功且本批 ops 为空、标题不足 2 字时，用台账里已有合格模块名补一条 set_title。
 * 全部被 DROP 才变成 noop 的批次（组装后 ops 非空）不补。
 */
export function maybeFillEmptyPatchTitle(
  patch: SchemePatch,
  draft: SchemeDraftV2,
): SchemePatch {
  if (patch.ops.length !== 0) return patch;
  if (draft.title.trim().length >= 2) return patch;

  for (const module of draft.modules) {
    const name = module.name.trim();
    if (name.length < 2 || module.evidence.length === 0) continue;
    const evidence = turnRefsFromModuleEvidence(module.evidence);
    if (evidence.length === 0) continue;
    return {
      ...patch,
      ops: [
        {
          op: "set_title",
          value: name.slice(0, 200),
          evidence,
        },
      ],
    };
  }
  return patch;
}

function turnRefsFromModuleEvidence(evidence: EvidenceItem[]): TurnRef[] {
  const refs: TurnRef[] = [];
  for (const item of evidence) {
    if (item.kind === "turn") {
      refs.push({ ...item.ref });
    }
  }
  return refs;
}

function turnRefsFromCompilerEvidence(evidence: CompilerEvidence[]): TurnRef[] {
  const refs: TurnRef[] = [];
  for (const item of evidence) {
    if ("kind" in item && item.kind === "edit") continue;
    if ("turn_id" in item && typeof item.turn_id === "string") {
      refs.push({ ...item });
    }
  }
  return refs;
}

function isQualifiedAcceptance(id: unknown, text: unknown): boolean {
  return (
    typeof id === "string" &&
    typeof text === "string" &&
    id.trim().length > 0 &&
    text.trim().length > 0
  );
}

function hasQualifiedAcceptanceAfterOps(
  draft: SchemeDraftV2,
  patch: SchemePatch,
): boolean {
  const qualified = new Set<string>();
  for (const item of draft.acceptance) {
    if (isQualifiedAcceptance(item.id, item.text)) qualified.add(item.id);
  }
  for (const op of patch.ops) {
    if (op.op === "remove_item" || op.op === "reject_item") {
      qualified.delete(op.id);
      continue;
    }
    if (op.op !== "upsert_acceptance") continue;
    const id = op.item.id;
    const text = op.item["text"];
    if (isQualifiedAcceptance(id, text)) qualified.add(id);
    else qualified.delete(id);
  }
  return qualified.size > 0;
}

function minimalAcceptanceFromModule(name: string, purpose: string): string {
  const n = name.trim();
  const p = purpose.trim();
  const raw = p ? `打开「${n}」后，${p}` : `可以打开并使用「${n}」`;
  return raw.slice(0, 200);
}

function minimalAcceptanceFromGoal(text: string): string {
  return `可以确认已达成：${text.trim()}`.slice(0, 200);
}

function pickAcceptanceSeed(
  draft: SchemeDraftV2,
  patch: SchemePatch,
): { text: string; evidence: TurnRef[] } | null {
  const namedModules = draft.modules.filter((m) => m.name.trim().length > 0);
  namedModules.sort((a, b) => Number(b.user_visible) - Number(a.user_visible));
  for (const module of namedModules) {
    const evidence = turnRefsFromModuleEvidence(module.evidence);
    if (evidence.length === 0) continue;
    const text = minimalAcceptanceFromModule(module.name, module.purpose);
    if (text.trim().length === 0) continue;
    return { text, evidence };
  }
  for (const goal of draft.goals) {
    if (goal.text.trim().length === 0) continue;
    const evidence = turnRefsFromModuleEvidence(goal.evidence);
    if (evidence.length === 0) continue;
    const text = minimalAcceptanceFromGoal(goal.text);
    if (text.trim().length === 0) continue;
    return { text, evidence };
  }
  for (const op of patch.ops) {
    if (op.op === "upsert_module") {
      const name = typeof op.item["name"] === "string" ? op.item["name"] : "";
      const purpose =
        typeof op.item["purpose"] === "string" ? op.item["purpose"] : "";
      if (name.trim().length === 0) continue;
      const evidence = turnRefsFromCompilerEvidence(op.evidence);
      if (evidence.length === 0) continue;
      const text = minimalAcceptanceFromModule(name, purpose);
      if (text.trim().length === 0) continue;
      return { text, evidence };
    }
    if (op.op === "upsert_goal") {
      const raw = typeof op.item["text"] === "string" ? op.item["text"] : "";
      if (raw.trim().length === 0) continue;
      const evidence = turnRefsFromCompilerEvidence(op.evidence);
      if (evidence.length === 0) continue;
      const text = minimalAcceptanceFromGoal(raw);
      if (text.trim().length === 0) continue;
      return { text, evidence };
    }
  }
  return null;
}

/**
 * TASK-J.53：草案未冻结、已有可见模块或目标、合并后验收仍空时，注入一条
 * source 为 ai_inferred 的 upsert_acceptance。
 * 已有合格验收、既无模块也无目标、或草案已冻结时不补。
 * 不要求本批 ops 为空（与 J.49 标题兜底不同）。
 * 注入的 id 带 new: 前缀；若传入 newId（生产编译循环的 ITEM 分配器），
 * 则在返回前解析为 ITEM-N，以免 assemble 之后的 new: 进入台账。
 */
export function maybeFillEmptyAcceptance(
  patch: SchemePatch,
  draft: SchemeDraftV2,
  newId?: (prefix: "ITEM") => string,
): SchemePatch {
  if (draft.frozen) return patch;
  if (hasQualifiedAcceptanceAfterOps(draft, patch)) return patch;
  const seed = pickAcceptanceSeed(draft, patch);
  if (seed === null) return patch;

  const id = newId ? newId("ITEM") : "new:acceptance";
  const injected: SchemeOp = {
    op: "upsert_acceptance",
    item: {
      id,
      text: seed.text,
      check: "playtest",
      source: "ai_inferred",
    },
    evidence: seed.evidence,
  };
  return { ...patch, ops: [...patch.ops, injected] };
}

/**
 * 编译循环控制器。宿主在用户消息落盘后调用 {@link notifyUserTurnCommitted}。
 */
export class IntentCompileLoop {
  private readonly deps: CompilerLoopDeps;
  private pendingTurnIds: string[] = [];
  private debounceHandle: unknown = null;
  private inFlight = false;
  private rerunAfter = false;
  private failureCount = 0;
  private batchCursor: string | null = null;
  private modelCalls = 0;
  private lastStatus: CompilerLoopStats["lastStatus"] = null;
  private disposed = false;
  private seqCounter = 0;
  private lastFailure: CompilerLastFailure | null = null;
  private currentBanner: string | null = null;

  constructor(deps: CompilerLoopDeps) {
    this.deps = deps;
  }

  getStats(): CompilerLoopStats {
    return {
      modelCalls: this.modelCalls,
      failureCount: this.failureCount,
      batchCursor: this.batchCursor,
      lastStatus: this.lastStatus,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.clearDebounce();
  }

  /** TASK-P1.33：只读状态快照；无副作用。 */
  getStatusSnapshot(): CompilerStatusSnapshot {
    return {
      status: this.lastStatus,
      failure_count: this.failureCount,
      last_failure: this.lastFailure === null ? null : { ...this.lastFailure },
      pending_turns: this.batchSinceCursor().length,
      in_flight: this.inFlight,
      retry_available: this.retryGuard().accepted,
      banner: this.currentBanner,
    };
  }

  /** TASK-P1.33：该回合是否仍在游标之后的未消费批次中。 */
  isTurnPending(turnId: string): boolean {
    return this.batchSinceCursor().includes(turnId);
  }

  /**
   * TASK-P1.33：同批就地重试（显式入口）。
   * 仅当「有未消费批次 且 上次失败 且 未冻结」时重新 kick 同一批：
   * 不新增 pending、不登记回合、不推进游标（成功后才按既有路径推进）；
   * inFlight 时只置 rerunAfter，不并发调用模型。重试走同一预算账本。
   * 不做自动定时重试（Q1 默认）。
   */
  retryPending(opts: { turnId?: string } = {}): CompilerRetryResult {
    const guard = this.retryGuard();
    if (!guard.accepted) return guard;
    if (opts.turnId !== undefined && !this.isTurnPending(opts.turnId)) {
      return { accepted: false, reason: "turn_not_pending" };
    }
    if (this.inFlight) {
      this.rerunAfter = true;
      return { accepted: true, reason: "queued" };
    }
    this.deps.onLog?.({
      kind: "compiler_retry",
      failure_count: this.failureCount,
      pending_turns: this.batchSinceCursor().length,
      last_failure_stage: this.lastFailure?.stage ?? null,
      last_failure_detail: this.lastFailure?.detail ?? null,
      prompt_version: COMPILER_PROMPT_VERSION,
    });
    void this.kick();
    return { accepted: true, reason: "accepted" };
  }

  private retryGuard(): CompilerRetryResult {
    if (this.disposed) return { accepted: false, reason: "disposed" };
    if (this.batchSinceCursor().length === 0) {
      return { accepted: false, reason: "no_pending" };
    }
    if (this.isFrozenNow()) return { accepted: false, reason: "frozen" };
    if (this.lastStatus !== "rejected") {
      return { accepted: false, reason: "not_failed" };
    }
    return { accepted: true, reason: "accepted" };
  }

  private isFrozenNow(): boolean {
    try {
      return (
        this.deps.isFrozen?.() === true || this.deps.getState().draft.frozen
      );
    } catch {
      return false;
    }
  }

  private setBanner(text: string | null): void {
    this.currentBanner = text;
    this.deps.onBanner?.(text);
  }

  /**
   * 唯一合法触发入口（L-1）。其它事件走 {@link notifyNonTrigger} 并保证 modelCalls 不增加。
   */
  notifyUserTurnCommitted(turnId: string): void {
    if (this.disposed) return;
    this.pendingTurnIds.push(turnId);
    this.lastStatus = "debouncing";
    this.armDebounce();
  }

  /** AI 回复完毕 / 空闲计时 / 用户手改：明确不触发（V-05） */
  notifyNonTrigger(
    trigger: Exclude<CompilerTrigger, "USER_TURN_COMMITTED">,
  ): void {
    void trigger;
    // 故意空实现：结构性保证 modelCalls 不变
  }

  private armDebounce(): void {
    const setTimeoutFn = this.deps.setTimeoutFn ?? setTimeout;
    const clearTimeoutFn = this.deps.clearTimeoutFn ?? clearTimeout;
    if (this.debounceHandle !== null) {
      clearTimeoutFn(this.debounceHandle as NodeJS.Timeout);
    }
    this.debounceHandle = setTimeoutFn(() => {
      this.debounceHandle = null;
      void this.kick();
    }, COMPILER_DEBOUNCE_MS);
  }

  private clearDebounce(): void {
    if (this.debounceHandle === null) return;
    const clearTimeoutFn = this.deps.clearTimeoutFn ?? clearTimeout;
    clearTimeoutFn(this.debounceHandle as NodeJS.Timeout);
    this.debounceHandle = null;
  }

  private async kick(): Promise<void> {
    if (this.disposed) return;
    if (this.inFlight) {
      this.rerunAfter = true;
      return;
    }
    if (this.pendingTurnIds.length === 0) return;

    this.inFlight = true;
    try {
      await this.runOnce(0);
    } finally {
      this.inFlight = false;
      if (this.rerunAfter) {
        this.rerunAfter = false;
        if (this.pendingTurnIds.length > 0) {
          void this.kick();
        }
      }
    }
  }

  private batchSinceCursor(): string[] {
    const pending = this.pendingTurnIds.slice();
    if (this.batchCursor === null) return pending;
    const idx = pending.indexOf(this.batchCursor);
    // pending 里可能已不含 cursor；取 cursor 之后新到的
    if (idx >= 0) return pending.slice(idx + 1);
    return pending;
  }

  private async runOnce(attempt: 0 | 1): Promise<void> {
    const batch = this.batchSinceCursor();
    if (batch.length === 0) return;

    if (this.deps.isFrozen?.() === true || this.deps.getState().draft.frozen) {
      this.lastStatus = "frozen";
      this.setBanner(null);
      return;
    }

    const hasKey = this.deps.hasModelKey?.() ?? this.deps.modelClient !== null;
    if (!hasKey || this.deps.modelClient === null) {
      await this.runOffline(batch);
      return;
    }

    if (this.deps.budget?.isBlocked()) {
      this.lastStatus = "budget";
      this.setBanner(BUDGET_EXCEEDED_BANNER_TEXT);
      return;
    }

    this.setBanner(COMPILING_BANNER_TEXT);
    this.lastStatus = "running";

    const state = this.deps.getState();
    const nonce = (this.deps.randomNonce ?? defaultNonce)();
    const rendered = renderCompilerInput({
      state,
      transcript: this.deps.getTranscript(),
      batchTurnIds: batch,
      profile: this.deps.getProfile?.() ?? null,
      historySummary: this.deps.getHistorySummary?.() ?? null,
      nonce,
    });

    const system = renderCompilerSystemPrompt(nonce);
    const enums: CompilerSchemaEnums = {
      ua: rendered.ua,
      ub: rendered.ub,
      ids: rendered.ids,
      rej: rendered.rej,
    };

    let modelResult: IntentCompilerModelResult;
    const started = (this.deps.now ?? Date.now)();
    try {
      if (this.deps.budget) {
        const outcome =
          await this.deps.budget.runModelCall<IntentCompilerModelResult>({
            call: async () => {
              const r = await this.callModel(system, rendered, enums);
              this.modelCalls += 1;
              if (!r.ok) {
                return {
                  result: r,
                  input_tokens: 0,
                  output_tokens: 0,
                };
              }
              return {
                result: r,
                input_tokens: r.input_tokens,
                output_tokens: r.output_tokens,
              };
            },
          });
        modelResult = outcome.result;
      } else {
        modelResult = await this.callModel(system, rendered, enums);
        this.modelCalls += 1;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/E_BUDGET_EXCEEDED|BUDGET/i.test(msg)) {
        this.lastStatus = "budget";
        this.setBanner(BUDGET_EXCEEDED_BANNER_TEXT);
        return;
      }
      modelResult = {
        ok: false,
        reason: classifyThrownCompilerModelError(msg),
        detail: msg,
      };
    }

    const elapsed = (this.deps.now ?? Date.now)() - started;
    if (!modelResult.ok) {
      const clientDetail = redactCompilerClientDetail(modelResult.detail);
      this.noteFailure("model", modelResult.reason, elapsed, rendered, {
        ...(clientDetail === undefined ? {} : { client_detail: clientDetail }),
      });
      return;
    }

    const assembleBatch: AssembleBatch = {
      batchAliases: rendered.ub,
      batchTurnIds: batch,
    };
    const allocItem = createItemIdAllocator(state, this.deps.newId);
    const assembled = assembleCompilerOutput(
      modelResult.raw,
      rendered.aliasMap,
      state.draft.scheme_revision,
      assembleBatch,
      enums,
      allocItem,
    );
    if (!assembled.ok) {
      this.noteFailure("assemble", assembled.subreason, elapsed, rendered, {
        model_id: modelResult.model_id,
      });
      return;
    }

    const patchWithTitle = maybeFillEmptyPatchTitle(
      assembled.patch,
      state.draft,
    );
    const patch = maybeFillEmptyAcceptance(
      patchWithTitle,
      state.draft,
      allocItem,
    );

    const merge = mergeSchemePatch({
      state,
      patch,
      transcript: this.deps.getTranscriptView(),
      ctx: {
        attempt,
        newId: (p) => {
          if (p === "ITEM") return allocItem(p);
          this.seqCounter += 1;
          return `${p}-${this.seqCounter}`;
        },
      },
    });

    await this.handleMerge(
      merge,
      assembled.patch,
      attempt,
      modelResult.model_id,
      elapsed,
      rendered,
    );
  }

  private async callModel(
    system: string,
    rendered: RenderCompilerInputResult,
    enums: CompilerSchemaEnums,
  ): Promise<IntentCompilerModelResult> {
    const client = this.deps.modelClient;
    if (!client) return { ok: false, reason: "invalid", detail: "no_client" };

    try {
      assertContextHasNoVaultSecrets(system);
      assertContextHasNoVaultSecrets(rendered.prompt);
    } catch (err) {
      if (err instanceof VaultSecretInContextError) {
        return {
          ok: false,
          reason: "invalid",
          detail: E_VAULT_SECRET_IN_CONTEXT,
        };
      }
      throw err;
    }

    const controller = new AbortController();
    const setTimeoutFn = this.deps.setTimeoutFn ?? setTimeout;
    const clearTimeoutFn = this.deps.clearTimeoutFn ?? clearTimeout;
    const timer = setTimeoutFn(() => {
      controller.abort();
    }, COMPILER_MODEL_TIMEOUT_MS);

    try {
      const result = await client.generate({
        system,
        prompt: rendered.prompt,
        enums,
        signal: controller.signal,
        temperature: 0,
      });
      if (!result.ok && result.reason === "canceled") {
        return { ok: false, reason: "timeout", detail: "aborted" };
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/abort/i.test(msg))
        return { ok: false, reason: "timeout", detail: msg };
      return {
        ok: false,
        reason: classifyThrownCompilerModelError(msg),
        detail: msg,
      };
    } finally {
      clearTimeoutFn(timer as NodeJS.Timeout);
    }
  }

  private async handleMerge(
    merge: MergeResult,
    patch: SchemePatch,
    attempt: 0 | 1,
    modelId: string,
    elapsed: number,
    rendered: RenderCompilerInputResult,
  ): Promise<void> {
    if (merge.status === "applied" || merge.status === "noop") {
      const cas = await this.deps.casWrite({
        expectedPrevRevision: merge.expected_prev_revision,
        next: merge.next,
        journal: merge.journal,
        patch,
        promptVersion: COMPILER_PROMPT_VERSION,
        modelId,
        offline: false,
      });
      if (!cas.ok) {
        // CAS 失败视为 STALE
        if (attempt === 0) {
          this.deps.onLog?.({
            kind: "compiler_cas_mismatch",
            attempt,
            prompt_version: COMPILER_PROMPT_VERSION,
          });
          await this.runOnce(1);
          return;
        }
        this.lastStatus = "stale";
        // retry=false：不计入失败
        this.setBanner(null);
        this.deps.onLog?.({
          kind: "compiler_stale_exhausted_cas",
          prompt_version: COMPILER_PROMPT_VERSION,
        });
        return;
      }
      // 推进游标：消费本批全部 pending（到当前 pending 末尾）
      const batch = this.batchSinceCursor();
      if (batch.length > 0) {
        this.batchCursor = batch[batch.length - 1] ?? this.batchCursor;
        // 从 pending 里丢掉已消费前缀
        const keepFrom = this.pendingTurnIds.findIndex(
          (id) => id === this.batchCursor,
        );
        if (keepFrom >= 0) {
          this.pendingTurnIds = this.pendingTurnIds.slice(keepFrom + 1);
        } else {
          this.pendingTurnIds = [];
        }
      }
      this.failureCount = 0;
      this.lastFailure = null;
      this.lastStatus = merge.status;
      this.setBanner(null);
      this.deps.onLog?.({
        kind: "compiler_applied",
        status: merge.status,
        prompt_version: COMPILER_PROMPT_VERSION,
        model_id: modelId,
        elapsed_ms: elapsed,
        ua: rendered.ua.length,
        ub: rendered.ub.length,
        ops: patch.ops.length,
        // 不写用户原文
      });
      return;
    }

    if (merge.status === "stale") {
      this.lastStatus = "stale";
      if (merge.retry && attempt === 0) {
        this.deps.onLog?.({
          kind: "compiler_stale_retry",
          code: merge.code,
          prompt_version: COMPILER_PROMPT_VERSION,
        });
        await this.runOnce(1);
        return;
      }
      // retry=false / 已重试：不推进、不计入失败
      this.setBanner(null);
      this.deps.onLog?.({
        kind: "compiler_stale_exhausted",
        code: merge.code,
        prompt_version: COMPILER_PROMPT_VERSION,
      });
      return;
    }

    if (merge.status === "frozen") {
      this.lastStatus = "frozen";
      this.setBanner(null);
      return;
    }

    // rejected — TASK-P1.20：被拒补丁必须落 journal（内容 / 原因 / 时点可查）。
    // 不改当前草案、不消费批次、CAS 冲突不走 STALE 重试（拒绝不是可应用补丁）。
    const current = this.deps.getState();
    const journalExtras = readRejectedPatchJournalFields(merge.journal);
    const rejectedJournal = attachRejectedPatchJournalFields(merge.journal, {
      rejection_code: merge.code,
      rejected_at: new Date((this.deps.now ?? Date.now)()).toISOString(),
      rejected_patch: patch,
      ...(journalExtras.invariant_issues &&
      journalExtras.invariant_issues.length > 0
        ? { invariant_issues: journalExtras.invariant_issues }
        : {}),
    });
    const cas = await this.deps.casWrite({
      expectedPrevRevision: current.draft.scheme_revision,
      next: current,
      journal: rejectedJournal,
      patch,
      promptVersion: COMPILER_PROMPT_VERSION,
      modelId,
      offline: false,
    });
    if (!cas.ok) {
      this.deps.onLog?.({
        kind: "compiler_rejected_journal_cas_mismatch",
        attempt,
        reason: cas.reason,
        prompt_version: COMPILER_PROMPT_VERSION,
      });
    }
    this.noteFailure("rejected", merge.code, elapsed, rendered, {
      model_id: modelId,
    });
  }

  private noteFailure(
    stage: string,
    detail: string,
    elapsed: number,
    rendered: RenderCompilerInputResult,
    extra: Record<string, unknown> = {},
  ): void {
    this.failureCount += 1;
    this.lastStatus = "rejected";
    const timeout = stage === "model" && detail === "timeout";
    this.lastFailure = {
      stage,
      detail,
      timeout,
      at: new Date((this.deps.now ?? Date.now)()).toISOString(),
    };
    this.deps.onLog?.({
      kind: "compiler_failure",
      stage,
      detail,
      failure_count: this.failureCount,
      prompt_version: COMPILER_PROMPT_VERSION,
      elapsed_ms: elapsed,
      ua: rendered.ua.length,
      ub: rendered.ub.length,
      ...extra,
    });
    if (this.failureCount >= COMPILER_FAILURE_PROMPT_THRESHOLD) {
      this.setBanner(FAILURE_BANNER_TEXT);
    } else {
      // TASK-P1.33：未满阈值不再静默清空；超时单独白话文案并给出重试指引。
      this.setBanner(
        timeout ? TIMEOUT_RETRY_BANNER_TEXT : RETRYABLE_FAILURE_BANNER_TEXT,
      );
    }
  }

  private async runOffline(batch: string[]): Promise<void> {
    this.lastStatus = "offline";
    this.setBanner(OFFLINE_BANNER_TEXT);
    const transcript = this.deps.getTranscript();
    const texts = batch
      .map((id) => transcript.find((t) => t.turn_id === id)?.text ?? "")
      .filter((t) => t.length > 0);
    const corpus = texts.join("\n");
    // 启发式只作中栏兜底；无证据、不可溯源（L-7）
    this.deps.onOfflineFallback?.(corpus);
    this.deps.onLog?.({
      kind: "compiler_offline",
      prompt_version: COMPILER_PROMPT_VERSION,
      batch_len: batch.length,
      corpus_len: corpus.length,
    });
    // 离线也推进游标，避免反复提示
    if (batch.length > 0) {
      this.batchCursor = batch[batch.length - 1] ?? this.batchCursor;
      const keepFrom = this.pendingTurnIds.findIndex(
        (id) => id === this.batchCursor,
      );
      if (keepFrom >= 0) {
        this.pendingTurnIds = this.pendingTurnIds.slice(keepFrom + 1);
      } else {
        this.pendingTurnIds = [];
      }
    }
  }
}

const SK_KEY_RE = /sk-[A-Za-z0-9_-]{8,}/g;

/** 失败日志可留原因原文，钥匙本身不落盘。 */
function redactCompilerClientDetail(
  detail: string | undefined,
): string | undefined {
  if (detail == null || detail.length === 0) return undefined;
  let out = detail;
  const key = getRuntimeKey();
  if (key) out = out.split(key).join("[REDACTED]");
  return out.replace(SK_KEY_RE, "[REDACTED]");
}

/** 离线兜底：现行 scheme-draft 启发式（无证据、不可溯源）。 */
export function buildOfflineSchemeDraft(
  corpus: string,
  previous: SchemeDraft | null = null,
): SchemeDraft {
  return rebuildSchemeFromCorpus(previous, corpus);
}
