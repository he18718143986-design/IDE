# TASK-P1.29 专项报告：Worker 预算熔断回滚清单透传与异常结构加固

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.29`](../specs/development-tasks-active.md#task-p1.29)（估算 S · 优先级 P1 · 施工型 · 立卡 P-417 / [#554](https://github.com/he18718143986-design/IDE/pull/554) squash `4d21b698a6ef35a481b6e838ea92d95b80bb7810`；完工回写另出 docs PR）
> - **授权**：Tina 点名开工 TASK-P1.29（本轮开工授权）。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写后正文迁至 completed。
> - **基线主线**：施工基线 `4d21b698a6ef35a481b6e838ea92d95b80bb7810`（P-417 / [#554](https://github.com/he18718143986-design/IDE/pull/554) squash）。
> - **操作者**：由我执行。
> - **施工时间**：2026-12-03，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **诚实口径（逐字保留）**：**Worker 预算熔断回滚清单透传已交付（WorkerBudgetExceededError 扩展可选 failedRollbacks 字段并在熔断回滚未完成时透传残留路径与原因、维护 TOOL_WRITE 阶段契约与不可恢复终止语义、新增 max_tool_calls 耗尽致写入失败且回滚被拒交叉负向测试用例、测试实证 28/28 全绿）；Gateway 预算计数规则与熔断阈值未改、不增加回滚白名单特权；非预算场景既有 WorkerRollbackError 行为与属性未改；Gateway 权限模型未改、证据信任语义未改、Merger 合入对外契约未改；五项事实边界保留，P0 风险未宣称解除**。

---

## 1. 背景与缺陷查证（ledger L126 真缺陷实跑实证）

在 TASK-P1.28 施工期间，通过源码审计发现了一处潜在挂账项（见 ledger L126）：当 Worker 多文件改动写入中途因预算超限熔断时，回滚逻辑在执行逆序恢复或删除时同样需要发起 MCP 工具调用（`stagent_write_file` 或 `stagent_delete_file`）；由于网关 `gateway.ts` 在 `dispatchTool` 入口统一对所有工具调用按 `max_tool_calls` 进行计数并实施无豁免熔断拦截，导致回滚阶段的恢复/删除调用被网关直接拒绝。

在原实现中（`daemon/worker/ai-worker.ts` L490–L501）：
```typescript
if (failedRollbacks.length > 0) {
  // 若触发熔断且回滚时因预算耗尽无法完成删除/恢复，优先抛出 WorkerBudgetExceededError 保留原始阶段契约
  if (writeError instanceof WorkerBudgetExceededError) {
    throw writeError; // ⚠️ 原 writeError 实例中无 failedRollbacks 属性，该清单被完全吞没！
  }
  throw new WorkerRollbackError(
    `Rollback failed for ${failedRollbacks.length} file(s) after write error: ...`,
    writeError,
    failedRollbacks,
    this.failureContext("TOOL_WRITE", task.worktree_root),
  );
}
```

### 1.1 缺陷后果与审计风险
1. **工作区破损信息丢失**：在多文件写入场景中，第 1 个文件成功落盘，第 2 个文件触发预算熔断。随后回滚删除第 1 个文件时被网关熔断拒绝，第 1 个文件实际残留在磁盘中。原逻辑直接抛出原始 `writeError`，导致异常和审计日志完全缺失第 1 个文件的残留路径信息。
2. **违背事务可观测契约**：根据 `p1-28-merger-worker-transaction-boundaries.md` 约定的事务边界设计，Worker 发生破损状态时必须向上层和审计流明确暴露未能回滚的文件清单，以便定位污染源或告警。

经查证与实跑（`max_tool_calls=1` 写入 2 文件场景），定性为**真缺陷（已实跑实证）**。

---

## 2. 结构设计与修证实现

施工严格遵循卡面 5 条 `writable_paths`，3 处 `readonly_paths`（`daemon/mcp/gateway.ts`、`daemon/worker/worker-toolset.ts`、`daemon/pipeline/orchestrator.ts`）严格零 diff。

### 2.1 WorkerBudgetExceededError 扩展 failedRollbacks 字段（P129-P1）

文件：`daemon/worker/ai-worker.ts`

为 `WorkerBudgetExceededError` 扩展可选属性 `failedRollbacks`：
```typescript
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
```

**设计要点**：
- **阶段契约不变**：异常类仍为 `WorkerBudgetExceededError`，错误码保持 `E_BUDGET_EXCEEDED`，错误阶段保持 `TOOL_WRITE`。上层编排器对预算超限的会话终止判定逻辑无需任何调整。
- **审计透明度**：当且仅当回滚出现未完成文件时，携带具体的 `{ path, error }` 清单。

### 2.2 回滚逻辑异常透传修证（P129-P1）

文件：`daemon/worker/ai-worker.ts`

在逆序回滚结束处：
```typescript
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
```

**设计边界与非目标守住**：
- **非预算场景零破坏**：当原写入错误并非 `WorkerBudgetExceededError` 时，依然严格抛出既有的 `WorkerRollbackError`，既有行为与测试 100% 保持一致。
- **全成功场景零变更**：若回滚全部成功（`failedRollbacks.length === 0`），直接抛出原始 `writeError`，不带 `failedRollbacks` 字段。
- **网关预算语义零变更**：未修改 `gateway.ts` 中的计数机制，未为回滚引入任何绕过预算计费的特权通道。

---

## 3. 测试覆盖与实证（P129-P2）

### 3.1 覆盖场景设计

1. **新建文件写入熔断与删除回滚被拒**（`tests/daemon/ai-worker.test.ts` & `tests/unit/worker-budget-and-env.test.ts`）：
   - 配置合同 `max_tool_calls: 1`；
   - 生成 2 个新文件修改（`src/a.ts`、`src/b.ts`）；
   - 首个文件写入成功消耗 1 次工具配额；
   - 次个文件写入触发网关预算熔断；
   - 回滚逆序调用 `delete_file` 尝试删除首个文件，同样被网关熔断拦截；
   - 断言抛出的 `WorkerBudgetExceededError` 包含 `failedRollbacks`，且 `failedRollbacks[0].path === "src/a.ts"`；
   - 断言磁盘上 `src/a.ts` 真实存在，与异常记录完全吻合。
2. **已有文件修改熔断与恢复回滚被拒**（`tests/unit/worker-budget-and-env.test.ts`）：
   - 宿主磁盘上预置 `src/existing.ts`；
   - 配置合同 `max_tool_calls: 1`；
   - Worker 覆盖写入 `src/existing.ts`（消耗第 1 次配额）；
   - 随后尝试写入 `src/next.ts` 触发熔断；
   - 回滚逆序调用 `write_file` 尝试利用快照恢复 `src/existing.ts`，被网关熔断拦截；
   - 断言 `WorkerBudgetExceededError` 携带 `failedRollbacks`，记录 `src/existing.ts` 恢复失败；
   - 断言磁盘上文件内容仍为修改后内容，磁盘残留状态与异常清单吻合。

### 3.2 实测结果
- `npx vitest run tests/daemon/ai-worker.test.ts tests/unit/worker-budget-and-env.test.ts`：
  - `tests/unit/worker-budget-and-env.test.ts`：19 passed (19)
  - `tests/daemon/ai-worker.test.ts`：9 passed (9)
  - 总计 28 passed，0 failed。
- `npx tsc --noEmit`：0 errors。

---

## 4. 边界与诚实口径

1. **事实边界保留**：
   - 不声明 P0 风险解除。
   - 不宣称物理掉电或进程被强杀时的跨进程文件写入原子性（本卡修证的是 Worker 进程生命周期内的异常透传与审计完整性）。
   - 五项事实边界严格保留。
2. **零越界保证**：
   - 严格限定卡面 5 个 `writable_paths`；
   - 3 个 `readonly_paths`（`gateway.ts`、`worker-toolset.ts`、`orchestrator.ts`）零 diff。
