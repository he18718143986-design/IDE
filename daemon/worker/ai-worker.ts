import path from "node:path";
import fs from "node:fs";
import type { SoftwareContract } from "../../src/lib/contract.schema";
import type { DesignNote } from "../../src/lib/design/design-note";
import type { ScopedWorktreeGateway } from "../mcp/gateway";
import type { CostMonitor } from "../guard/cost-monitor";
import {
  buildWorkerTaskInstruction,
  resolveExposedTools,
  summarizeWorkerTaskInstruction,
  type WorkerTaskInstruction,
  type WorkerStandardTool,
} from "./session-task-injector";
import { appendDaemonLog } from "../core/debug-log";
import { mountWorkerTools, type WorkerToolset } from "./worker-toolset";
import {
  MANAGED_AI_CAPABILITY,
  type AdapterCapabilityDeclaration,
} from "./worker-adapter.interface";
import {
  evaluateGraveyardGate,
  pickPrimaryVerdict,
  type BlockingCode,
  type LineVerdict,
} from "../guard/worker-graveyard-gate";
import { artifactChangesFromProposedWrites } from "../guard/graveyard-wiring";
import type { SandboxWitness } from "./sandbox/container-host";
import { assertContextHasNoVaultSecrets } from "../vault/active";

/**
 * 受控 AI Worker（Daemon 侧，替代已删除的浏览器 Worker）。
 *
 * 安全边界：
 * 1. 任务上下文由 `session-task-injector` 依据**已批准合同**逐字段装配，
 *    模型只能看到合同授权的范围（可写/只读/禁区/验收/预算/工具/已知限制）；
 * 2. 工作目录锁定为隔离 Worktree 根（提供 repoRoot 时强制校验隔离目录），
 *    既不能等于宿主根，也不能是宿主根的祖先；
 * 3. 只读取合同 writable_paths 内的现有文件作为上下文（不读 .env / 严禁路径）；
 * 4. 调用模型前执行费用预检（assertCanConsume）；
 * 5. 模型返回的全部改动先做 Scope + 预算整体校验，任一越权则整批拒绝（不落半成品）；
 * 6. 实际写盘一律经 ScopedWorktreeGateway（并发锁、文件数预算、审计日志）；
 * 7. 模型用量回写 CostMonitor（持久化，重启不重置）。
 *
 * 本模块不引入任何子进程 / 原生 Shell 能力：文件与命令操作只能经网关。
 */

export interface WorkerChange {
  path: string;
  content: string;
}

export interface WorkerUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface WorkerGenerationInput {
  contract: SoftwareContract;
  /** 由注入器装配的完整任务指令（System Prompt 的唯一来源） */
  task: WorkerTaskInstruction;
  files: Array<{ path: string; content: string }>;
  signal?: AbortSignal;
}

export interface WorkerGenerationResult {
  changes: WorkerChange[];
  log: string[];
  usage: WorkerUsage;
}

/** 可注入的模型客户端（测试使用 fake，生产使用 OpenAI） */
export interface WorkerModelClient {
  generateChanges(
    input: WorkerGenerationInput,
  ): Promise<WorkerGenerationResult>;
}

/** 失败上下文：随异常回传控制面，用于 BLOCKED 证据归因与排障 */
export interface WorkerFailureContext {
  contract_id: string;
  contract_revision: number;
  worktree_root: string;
  stage:
    | "CONTEXT_ASSEMBLY"
    | "BUDGET_PRECHECK"
    | "MODEL_CALL"
    | "SCOPE_VALIDATION"
    | "TOOL_WRITE";
}

export interface WorkerRunResult {
  applied: boolean;
  changes: WorkerChange[];
  log: string[];
  usage: WorkerUsage;
  blockers: Array<{ code: string; message: string }>;
  /**
   * TASK-W.5c-iii：沙箱执行见证。**仅当**本次执行确实经 `runInSandbox()` 进入容器
   * 时出现；`SANDBOX_ENFORCED` 派工若缺该字段，即视为「有档位、无执行」，不得
   * 记为受控证据。`GATEWAY_ENFORCED` 执行恒不携带。
   */
  sandbox?: SandboxWitness | undefined;
}

export class WorkerScopeError extends Error {
  readonly code: string;
  readonly blockers: Array<{ code: string; message: string }>;
  /** 失败发生的合同 / Worktree / 阶段，供控制面生成 BLOCKED 证据 */
  readonly context?: WorkerFailureContext | undefined;

  constructor(
    blockers: Array<{ code: string; message: string }>,
    context?: WorkerFailureContext | undefined,
    primaryCode?: string | undefined,
  ) {
    const code = primaryCode ?? "E_OUT_OF_SCOPE";
    super(
      `[${code}] Worker changes rejected: ${blockers.map((b) => b.message).join("; ")}`,
    );
    this.name = "WorkerScopeError";
    this.code = code;
    this.blockers = blockers;
    this.context = context;
  }
}

/** 模型调用失败：保留 cause 与上下文，由编排器决定是否转 BLOCKED / 重试 */
export class WorkerAdapterError extends Error {
  readonly stage: WorkerFailureContext["stage"];
  readonly context: WorkerFailureContext;

  constructor(
    message: string,
    context: WorkerFailureContext,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "WorkerAdapterError";
    this.stage = context.stage;
    this.context = context;
  }
}

/**
 * G-09 资源熔断：工具调用或命令执行次数超限。
 * 不可恢复——当前 Worker 会话必须终止，需提高预算并重新审批后才能继续。
 * TASK-P1.29：支持携带 failedRollbacks 字段，记录因熔断或回滚被拒未能完成恢复的磁盘残留清单。
 */
export class WorkerBudgetExceededError extends Error {
  readonly code = "E_BUDGET_EXCEEDED";
  readonly context: WorkerFailureContext;
  readonly failedRollbacks?: Array<{ path: string; error: string }>;

  constructor(
    message: string,
    context: WorkerFailureContext,
    failedRollbacks?: Array<{ path: string; error: string }>,
  ) {
    super(`[E_BUDGET_EXCEEDED] ${message}`);
    this.name = "WorkerBudgetExceededError";
    this.context = context;
    if (failedRollbacks && failedRollbacks.length > 0) {
      this.failedRollbacks = failedRollbacks;
    }
  }
}

/**
 * TASK-P1.28：Worker 多文件写入失败回滚异常。
 * 记录原始写入错误与回滚阶段未能成功恢复的受影响路径清单。
 * 不报告成功，不静默吞错。
 */
export class WorkerRollbackError extends Error {
  readonly code = "E_ROLLBACK_FAILED";
  readonly writeError: Error;
  readonly failedRollbacks: Array<{ path: string; error: string }>;
  readonly context: WorkerFailureContext;

  constructor(
    message: string,
    writeError: Error,
    failedRollbacks: Array<{ path: string; error: string }>,
    context: WorkerFailureContext,
  ) {
    super(`[E_ROLLBACK_FAILED] ${message}`);
    this.name = "WorkerRollbackError";
    this.writeError = writeError;
    this.failedRollbacks = failedRollbacks;
    this.context = context;
  }
}

const MAX_CONTEXT_FILES = 20;
const MAX_CONTEXT_CHARS = 100_000;
/** 粗估：1 token ≈ 4 字符 */
const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

export class AiWorker {
  private readonly gateway: ScopedWorktreeGateway;
  private readonly costMonitor: CostMonitor;
  private readonly modelClient: WorkerModelClient;
  private readonly declaration: AdapterCapabilityDeclaration;
  private readonly repoRoot: string | undefined;
  private readonly exposedTools: readonly string[] | undefined;
  /** TASK-L.4：本段义务清单等，注入「你会被这样检查」 */
  private readonly checksExtras: readonly string[] | undefined;
  /** TASK-L.11：已校验 DesignNote，注入「技术方案」 */
  private readonly designNote: DesignNote | undefined;
  private readonly toolset: WorkerToolset;

  constructor(options: {
    gateway: ScopedWorktreeGateway;
    costMonitor: CostMonitor;
    modelClient: WorkerModelClient;
    /** 适配器能力声明；缺省使用内置 Managed AI 声明（含 5 条 known_limitations） */
    declaration?: AdapterCapabilityDeclaration | undefined;
    /** 宿主仓库根：提供时强制校验 Worktree 必须位于 <repo>/.stagent/worktrees/ */
    repoRoot?: string | undefined;
    /** 期望暴露的工具子集；缺省按合同授权推导 */
    exposedTools?: readonly string[] | undefined;
    /** TASK-L.4：追加到检查段的本段义务清单 */
    checksExtras?: readonly string[] | undefined;
    /** TASK-L.11：设计说明 */
    designNote?: DesignNote | undefined;
  }) {
    this.gateway = options.gateway;
    this.costMonitor = options.costMonitor;
    this.modelClient = options.modelClient;
    this.declaration = options.declaration ?? MANAGED_AI_CAPABILITY;
    this.repoRoot = options.repoRoot;
    this.exposedTools = options.exposedTools;
    this.checksExtras = options.checksExtras;
    this.designNote = options.designNote;

    // 工具在构造期按合同授权一次性挂载：未授权命令执行时 exec 工具根本不实例化
    this.toolset = mountWorkerTools({
      gateway: this.gateway,
      exposedTools: resolveExposedTools(
        this.gateway.getContract(),
        this.exposedTools,
      ),
    });
  }

  /** 已挂载的受控 MCP 工具（W.2 五大工具的子集，由合同授权推导） */
  get tools(): WorkerToolset {
    return this.toolset;
  }

  /** 适配器能力声明（第 9 项 known_limitations 随指令注入模型） */
  get capability(): AdapterCapabilityDeclaration {
    return this.declaration;
  }

  /**
   * 装配任务指令（不调用模型）。
   * 审批前置与 Worktree 边界校验在此完成，失败抛 `WorkerInstructionError` /
   * `WorkerBoundaryError`，调用方无需自行拼装提示词。
   */
  prepare(): WorkerTaskInstruction {
    const gate = this.gateway.getGraveyardGate?.() ?? null;
    const instruction = buildWorkerTaskInstruction({
      contract: this.gateway.getContract(),
      worktreeRoot: this.gateway.getWorktreeRoot(),
      ...(this.repoRoot === undefined ? {} : { repoRoot: this.repoRoot }),
      declaration: this.declaration,
      ...(this.exposedTools === undefined
        ? {}
        : { exposedTools: this.exposedTools }),
      ...(this.checksExtras === undefined
        ? {}
        : { checksExtras: this.checksExtras }),
      ...(this.designNote === undefined ? {} : { designNote: this.designNote }),
      ...(gate && gate.availability === "snapshot"
        ? { graveyard: gate.graveyard }
        : {}),
    });
    this.logWorkerInstructionTrace(instruction);
    return instruction;
  }

  /** TASK-P1.22：派工指令痕迹落日常 daemon.jsonl，不写完整 prompt。 */
  private logWorkerInstructionTrace(task: WorkerTaskInstruction): void {
    if (!this.repoRoot) return;
    try {
      const summary = summarizeWorkerTaskInstruction(task);
      appendDaemonLog(this.repoRoot, {
        kind: "worker_instruction",
        contractId: task.contract_id,
        detail: {
          system_prompt_sha256: summary.system_prompt_sha256,
          system_prompt_length: summary.system_prompt_length,
          section_titles: summary.section_titles,
          contract_revision: task.contract_revision,
        },
      });
    } catch {
      /* 可观测性失败不得改变装配 */
    }
  }

  async run(signal?: AbortSignal): Promise<WorkerRunResult> {
    const contract = this.gateway.getContract();
    const task = this.prepare();
    const context = await this.collectContext(task);
    assertContextHasNoVaultSecrets(task.system_prompt);
    for (const file of context) {
      assertContextHasNoVaultSecrets(file.content);
    }

    // G-09：上下文读取本身也消耗工具调用配额；熔断后不得再发起模型调用
    if (this.gateway.isBudgetTripped()) {
      throw new WorkerBudgetExceededError(
        `Gateway budget exhausted before model call: ${JSON.stringify(this.gateway.getCallCounters())}`,
        this.failureContext("BUDGET_PRECHECK", task.worktree_root),
      );
    }

    // 费用预检：输入上下文 + 预期输出上限
    const estimatedInput = estimateTokens(
      context.map((f) => f.content).join("\n"),
    );
    this.costMonitor.assertCanConsume(estimatedInput, 4_000);

    let generated: WorkerGenerationResult;
    try {
      generated = await this.modelClient.generateChanges({
        contract,
        task,
        files: context,
        ...(signal === undefined ? {} : { signal }),
      });
    } catch (err) {
      // 模型侧失败同样必须带上下文回传控制面，便于生成 BLOCKED 证据
      throw new WorkerAdapterError(
        `Model call failed for contract ${contract.contract_id}: ${(err as Error).message}`,
        this.failureContext("MODEL_CALL", task.worktree_root),
        { cause: err },
      );
    }

    const { blockers, lineVerdicts } = this.validateChanges(
      contract,
      generated.changes,
      generated.log,
    );
    if (blockers.length > 0) {
      const primary = pickPrimaryVerdict(
        lineVerdicts.length > 0
          ? lineVerdicts
          : blockers.map((b) => ({ code: b.code as BlockingCode })),
      );
      throw new WorkerScopeError(
        blockers,
        this.failureContext("SCOPE_VALIDATION", task.worktree_root),
        primary?.code,
      );
    }

    if (generated.changes.length > 0) {
      // TASK-P1.28 / P128-P2：回滚能力预检
      // 若读/删/回滚能力未挂载，必须在首个写入前拒写，保证权限不足时零文件写入
      const requiredTools: WorkerStandardTool[] = [
        "stagent_write_file",
        "stagent_read_file",
        "stagent_delete_file",
      ];
      const missingTools = requiredTools.filter((t) => !this.toolset.has(t));
      if (missingTools.length > 0) {
        throw new WorkerScopeError(
          missingTools.map((t) => ({
            code: "E_UNAUTHORIZED_TOOL",
            message: `Required tool '${t}' is not mounted for multi-file transactional write and rollback`,
          })),
          this.failureContext("TOOL_WRITE", task.worktree_root),
          "E_UNAUTHORIZED_TOOL",
        );
      }

      // 取得所有目标文件的可恢复快照（在任何物理写入发生前）
      // 注意：直接从 worktree 读取快照而不消耗 MCP 工具调用预算配额，保证预算仅统计写入行为本身
      const snapshots = new Map<
        string,
        { existed: boolean; content?: string }
      >();
      for (const change of generated.changes) {
        if (snapshots.has(change.path)) continue;
        const fullPath = path.resolve(task.worktree_root, change.path);
        try {
          if (fs.existsSync(fullPath)) {
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
              throw new WorkerScopeError(
                [
                  {
                    code: "EISDIR",
                    message: `Target path '${change.path}' is a directory`,
                  },
                ],
                this.failureContext("TOOL_WRITE", task.worktree_root),
                "EISDIR",
              );
            }
            const rawText = fs.readFileSync(fullPath, "utf8");
            snapshots.set(change.path, { existed: true, content: rawText });
          } else {
            snapshots.set(change.path, { existed: false });
          }
        } catch (err) {
          if (err instanceof WorkerScopeError) throw err;
          throw new WorkerScopeError(
            [
              {
                code: "SNAPSHOT_FAILED",
                message: `Failed to snapshot '${change.path}': ${(err as Error).message}`,
              },
            ],
            this.failureContext("TOOL_WRITE", task.worktree_root),
          );
        }
      }

      // 依次执行写入；中途遇错中断写入并触发逆序回滚
      const writtenFiles: string[] = [];
      let writeError: Error | null = null;

      for (const change of generated.changes) {
        const res = await this.toolset.writeFile(change.path, change.content);
        if (res.isError) {
          if (res.error?.code === "E_BUDGET_EXCEEDED") {
            writeError = new WorkerBudgetExceededError(
              `Gateway budget exhausted while writing '${change.path}': ${res.error.message}`,
              this.failureContext("TOOL_WRITE", task.worktree_root),
            );
          } else {
            writeError = new WorkerScopeError(
              [
                {
                  code: res.error?.code ?? "WRITE_FAILED",
                  message:
                    res.error?.message ?? `Failed to write ${change.path}`,
                },
              ],
              this.failureContext("TOOL_WRITE", task.worktree_root),
            );
          }
          break;
        }
        writtenFiles.push(change.path);
      }

      // 若发生写入错误，按逆序恢复既有文件并移除本轮新建文件
      if (writeError !== null) {
        const failedRollbacks: Array<{ path: string; error: string }> = [];
        const uniqueWrittenInReverse: string[] = [];
        const seen = new Set<string>();
        for (let i = writtenFiles.length - 1; i >= 0; i--) {
          const p = writtenFiles[i];
          if (p !== undefined && !seen.has(p)) {
            seen.add(p);
            uniqueWrittenInReverse.push(p);
          }
        }

        for (const filePath of uniqueWrittenInReverse) {
          const snap = snapshots.get(filePath);
          if (!snap) continue;
          try {
            if (snap.existed) {
              const rbRes = await this.toolset.writeFile(
                filePath,
                snap.content ?? "",
              );
              if (rbRes.isError) {
                failedRollbacks.push({
                  path: filePath,
                  error:
                    rbRes.error?.message ?? `Failed to restore '${filePath}'`,
                });
              }
            } else {
              const delRes = await this.toolset.deleteFile(filePath);
              if (delRes.isError && delRes.error?.code !== "ENOENT") {
                failedRollbacks.push({
                  path: filePath,
                  error:
                    delRes.error?.message ?? `Failed to delete '${filePath}'`,
                });
              }
            }
          } catch (err) {
            failedRollbacks.push({
              path: filePath,
              error: (err as Error).message,
            });
          }
        }

        if (failedRollbacks.length > 0) {
          // 若触发熔断且回滚时因预算耗尽无法完成删除/恢复，优先抛出 WorkerBudgetExceededError 保留原始阶段契约
          // TASK-P1.29：透传 failedRollbacks 清单，避免工作区破损/残留信息被吞没
          if (writeError instanceof WorkerBudgetExceededError) {
            const rawMsg = writeError.message.startsWith("[E_BUDGET_EXCEEDED] ")
              ? writeError.message.slice("[E_BUDGET_EXCEEDED] ".length)
              : writeError.message;
            throw new WorkerBudgetExceededError(
              `${rawMsg}; rollback incomplete for ${failedRollbacks.length} file(s): ${failedRollbacks.map((f) => `${f.path} (${f.error})`).join("; ")}`,
              writeError.context,
              failedRollbacks,
            );
          }
          throw new WorkerRollbackError(
            `Rollback failed for ${failedRollbacks.length} file(s) after write error: ${failedRollbacks.map((f) => `${f.path} (${f.error})`).join("; ")}`,
            writeError,
            failedRollbacks,
            this.failureContext("TOOL_WRITE", task.worktree_root),
          );
        }

        // 回滚全部成功，抛出原始写入错误
        throw writeError;
      }
    }

    this.costMonitor.recordUsage(
      generated.usage.inputTokens,
      generated.usage.outputTokens,
      undefined,
      { source: "ai-worker", contract_id: contract.contract_id },
    );

    return {
      applied: generated.changes.length > 0,
      changes: generated.changes,
      log: generated.log,
      usage: generated.usage,
      blockers: [],
    };
  }

  private failureContext(
    stage: WorkerFailureContext["stage"],
    worktreeRoot: string,
  ): WorkerFailureContext {
    const contract = this.gateway.getContract();
    return {
      contract_id: contract.contract_id,
      contract_revision: contract.contract_revision,
      worktree_root: worktreeRoot,
      stage,
    };
  }

  /** 仅读取 writable_paths 内已存在的文件，且总量有界 */
  private async collectContext(
    task: WorkerTaskInstruction,
  ): Promise<Array<{ path: string; content: string }>> {
    const files: Array<{ path: string; content: string }> = [];
    let totalChars = 0;

    for (const pattern of task.allowed_paths) {
      // 仅处理具体路径（含通配符的声明无法枚举，交给模型按需新建）
      if (pattern.includes("*")) continue;
      const res = await this.toolset.readFile(pattern);
      if (res.isError) continue;
      const content = res.content[0]?.text ?? "";
      if (totalChars + content.length > MAX_CONTEXT_CHARS) break;
      files.push({ path: pattern, content });
      totalChars += content.length;
      if (files.length >= MAX_CONTEXT_FILES) break;
    }

    return files;
  }

  /** 整批预校验：任一越权 / 墓地强命中 → 全部拒绝，绝不写半成品 */
  private validateChanges(
    contract: SoftwareContract,
    changes: WorkerChange[],
    log: string[] = [],
  ): {
    blockers: Array<{ code: string; message: string }>;
    lineVerdicts: LineVerdict[];
  } {
    const blockers: Array<{ code: string; message: string }> = [];
    const budget = contract.authorization.budget_limits.max_file_modifications;

    if (changes.length > budget) {
      blockers.push({
        code: "E_BUDGET_EXCEEDED",
        message: `Worker proposed ${changes.length} file changes, exceeding budget of ${budget}`,
      });
    }

    const seen = new Set<string>();
    const lineVerdicts: LineVerdict[] = [];
    for (const change of changes) {
      if (seen.has(change.path)) {
        blockers.push({
          code: "DUPLICATE_CHANGE",
          message: `Duplicate change for '${change.path}'`,
        });
        continue;
      }
      seen.add(change.path);
      // TASK-L.4：经网关评估，使 phaseOverlay 收窄在预校验阶段即生效
      const access = this.gateway.assessWriteAccess(change.path);
      if (!access.allowed) {
        const code = access.code ?? "E_OUT_OF_SCOPE";
        blockers.push({
          code,
          message:
            access.message ??
            `Path '${change.path}' is outside authorized writable scope`,
        });
        if (
          code === "E_FORBIDDEN_PATH" ||
          code === "E_OUT_OF_SCOPE" ||
          code === "E_OUT_OF_SCOPE_UNTRACKED"
        ) {
          lineVerdicts.push({ code: code as BlockingCode });
        }
      }
    }

    // TASK-J.18d：墓地门禁（整批）；阻断则与路径越权一并进入 pickPrimaryVerdict
    const gateCtx = this.gateway.getGraveyardGate?.() ?? null;
    if (gateCtx) {
      const artifactChanges = artifactChangesFromProposedWrites(
        this.gateway.getWorktreeRoot(),
        changes,
      );
      const gate = evaluateGraveyardGate({
        graveyard: gateCtx.graveyard,
        changes: artifactChanges,
        commands: [],
        texts: log.map((text) => ({ text, source: "log" as const })),
        availability: gateCtx.availability,
      });
      if (gate.block && gate.primary) {
        blockers.push({
          code: gate.primary.code,
          message: `触及用户否决过的方案（${gate.primary.rejected_id}）；整批不写盘`,
        });
        lineVerdicts.push({
          code: gate.primary.code,
          detail: {
            lock: gate.primary.lock,
            rejected_id: gate.primary.rejected_id,
          },
        });
      }
      // 弱证据 / unavailable：不阻断；warnings 由编排器在证据侧记录
      void gate.warnings;
    }

    return { blockers, lineVerdicts };
  }
}
