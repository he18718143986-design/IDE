# TASK-P1.27 专项报告：Recovery 锁清理保守化与损坏合同 Worktree 保留

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.27`](../specs/development-tasks-completed.md#task-p1.27)（估算 M · 优先级 P1 · 施工型 · 立卡 P-414 / [#547](https://github.com/he18718143986-design/IDE/pull/547) squash `87fd77da0ba49fe0e47406216cb7b016d4aca6f9`；施工 [#549](https://github.com/he18718143986-design/IDE/pull/549) squash `c657ad8f91405c3c309730d881a4f875d0d3cabd`；完工回写 P-415）
> - **授权**：Tina 点名开工 TASK-P1.27（施工授权）。本报告随施工 PR 落盘。施工合入后卡面已标 `COMPLETED`，正文迁至 completed（完工回写 P-415）。
> - **基线主线**：施工基线 `87fd77da0ba49fe0e47406216cb7b016d4aca6f9`（P-414 / [#547](https://github.com/he18718143986-design/IDE/pull/547) squash）；施工合入 squash `c657ad8f91405c3c309730d881a4f875d0d3cabd`（[#549](https://github.com/he18718143986-design/IDE/pull/549)）。
> - **操作者**：由我执行。
> - **施工时间**：2026-12-02，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **诚实口径（逐字保留）**：**Recovery 锁清理保守化与损坏合同 Worktree 保留已交付（锁清理未知持有者/探测与时间戳异常跳过删除、仅死亡进程超阈值清理、损坏合同 Worktree 保留防误删、负向与回归测试全绿）；Gateway 权限模型未改、证据信任语义未改、合入对外契约未改；DES-P18-01/02 与 DES-P112-01 维持挂账，五项事实边界保留，P0 风险未宣称解除**。

---

## 1. 背景与源码直读事实（测试实证 vs 源码推断）

外部工程架构审查（2026-12-01，见 `docs/ledger/architecture-review-adr-20261201.md`）提出了并发与事务边界相关建议。本卡在立卡阶段经直读源码（main `87fd77da`），将整改建议核验为具体代码事实并拆分为两张任务卡（P1.27 与 P1.28）。

### 1.1 锁清理边界脆弱性（源码直读事实）

在 `daemon/recovery/git-lock.ts` 原实现中：
1. **未知 PID 锁误删隐患**：原 `parseOwnerPid` 遇到空文件或非数字文件返回 `null`。而在主循环中，原逻辑仅在 `if (pid && isProcessRunning(pid))` 时跳过；如果 `pid === null`，则直接进入年龄判断 `if (ageMs < minAgeMs) continue;`，一旦年龄超过阈值就会 `fs.unlinkSync(file)`。
   - **事实后果**：对于 Git 自身创建的许多无 PID 锁（如普通的 `.git/index.lock`），若一次长时间运行的外部 Git 操作或备份超过了 `minAgeMs`（默认 5s），自愈流程会直接误删活跃锁，导致正在运行的 Git 命令与自愈流程并发写入冲突。
2. **时钟回拨/异常时间戳隐患**：原逻辑 `const ageMs = Math.max(0, now - stat.mtimeMs)`，当文件处于未来时间戳（如时钟回拨或跨节点挂载时钟偏差）时，直接 clamp 为 0，而未显式识别时间戳异常。
3. **阈值判定边界**：原逻辑 `if (ageMs < minAgeMs) continue;`，在 `ageMs === minAgeMs` 时放行删除。

### 1.2 损坏合同关联 Worktree 被误删隐患（源码直读事实）

在 `daemon/recovery/crash-recovery.ts` 原实现中：
1. **损坏合同跳过但不登记**：当 `contracts/*.json` 存在格式错误（`JSON.parse` 抛错）或缺失 `contract_id` 字段时，原逻辑仅在 `report.errors` 中记录一条错误，然后 `continue`，未将该合同的 ID 或文件 stem 记录到 `knownContractIds` 中。
2. **孤儿 Worktree 误删**：随后执行孤儿工作树清理时，扫描 `.stagent/worktrees/task-*`，判断条件为 `if (knownContractIds.has(contractId)) continue;`。因为损坏合同未进 `knownContractIds`，对应的 `task-<stem>` 目录会被判定为孤儿，直接执行 `removeTaskWorktree` 强制物理删除并删分支。
   - **事实后果**：一旦磁盘损坏、进程异常中断写入导致合同文件损坏，用户或 Worker 辛苦编写的代码工作树现场会在下一次 Daemon 启动时被静默物理毁灭。

---

## 2. 施工落点与修证实现

施工严格遵循卡面 6 条 `writable_paths`，两处 `readonly_paths`（`daemon/core/pid-lock.ts`、`daemon/git/worktree-manager.ts`）零 diff。

### 2.1 Git 锁清理保守化（P127-P1）

文件：`daemon/recovery/git-lock.ts`
1. **未知持有者保守跳过（Fail-Closed）**：
   - `parseOwnerPid(filePath: string): number | null` 严格要求解析出有效正整数 PID（`Number.isSafeInteger(pid) && pid > 0`）。
   - 若 `pid === null`（文件为空、非数字、读取失败等），无法确切证明锁已失效，**一律跳过保留**（`result.skipped.push(file); continue;`），禁止仅凭年龄误删。
2. **时钟异常与未来时间戳跳过**：
   - 检查 `if (!Number.isFinite(stat.mtimeMs) || stat.mtimeMs > now)`，遇到未来时间戳或无效 mtime 时，**一律跳过保留**。
3. **进程探测异常跳过**：
   - 调用 `isProcessRunning(pid)` 若抛出异常，视为探测状态不确定，**一律跳过保留**。
   - 若进程仍存活，**跳过保留**。
4. **严格大于阈值才回收**：
   - 必须在明确确认持有者进程已死亡的前提下，计算 `ageMs = now - stat.mtimeMs`。
   - 只有严格大于阈值（`ageMs > minAgeMs`）时才执行 `fs.unlinkSync(file)`；小于或等于阈值一律保留。

### 2.2 损坏合同现场与关联 Worktree 保留（P127-P2）

文件：`daemon/recovery/crash-recovery.ts`
1. **合同扫描识别损坏与缺失 ID**：
   - 维护 `corruptedContractStems = new Set<string>()`。
   - 遇 `JSON.parse` 异常：提取文件名 stem，加入 `corruptedContractStems`，并记录 `report.errors`。
   - 遇缺失 `contract_id` 或非空字符串校验失败：提取文件名 stem，加入 `corruptedContractStems`，并记录 `report.errors`。
   - 正常合同：将 `contractId` 与 `stem` 均加入 `knownContractIds`。
2. **孤儿 Worktree 判定三态分支**：
   - 状态 1（合法合同）：`knownContractIds.has(contractId)`，跳过不处理；
   - 状态 2（损坏合同保留）：`corruptedContractStems.has(contractId)`，**保留现场**，加入 `report.retainedWorktrees`，在 `report.errors` 中显式记录保留原因，绝不调用 `removeTaskWorktree`；
   - 状态 3（真实孤儿）：既非合法合同亦非损坏合同，按原规则调用 `removeTaskWorktree` 清理并 prune，加入 `report.orphanWorktrees`。
3. **合同目录不可读安全保护**：
   - 若 `fs.readdirSync(contractsDir)` 发生 I/O 错误，标记 `contractsDirReadFailed = true`。
   - 此时孤儿清理全量跳过，并在 `report.errors` 记录保护提示，防止因配置/权限偶发故障误删所有工作树。
4. **契约兼容性**：
   - `RecoveryReport` 扩展可选字段 `retainedWorktrees?: string[]`，与 readonly 的 `daemon/server.ts` 既有回退逻辑完全兼容。

---

## 3. 测试实证与回归验证（P127-P3）

### 3.1 单元测试套件实跑结果（测试实证）

执行套件：
```bash
npx vitest run tests/daemon/chaos-crash-recovery.test.ts tests/daemon/crash-recovery.test.ts
```
**实跑结果**：**2 文件，18 项测试全部通过（18/18 SUCCESS，0 failed）**。

#### `tests/daemon/chaos-crash-recovery.test.ts`（9/9 通过）
1. `SIGKILL 打断 git 操作：index.lock 残留造成「幽灵占用」，恢复后锁被清除且仓库可写`（PASS）：进程写入 PID 后被 SIGKILL，死进程持有的陈旧锁在超过阈值后被成功回收；
2. `陈旧 PID 锁被回收，活进程持有的 PID 锁仍被拒绝（不制造幽灵占用）`（PASS）；
3. `EXECUTING 中断：Worktree 与分支保留，合同转 PENDING_RESUME，且可 resume 后跑完闭环`（PASS）；
4. `Worktree 元数据被毁：判定 WORKTREE_LOST 并转 ABORTED（不假装可续跑）`（PASS）；
5. `孤儿 Worktree 被清理，且恢复流程幂等（二次扫描不重复改写）`（PASS）；
6. `锁清理保守性：持有者存活的锁文件不会被误删，持有者死后才回收`（PASS）；
7. **P127 新增** `未知持有者锁文件（空文件 / 非数字 / 无法解析 PID）：即使年龄超阈值也保留，不被误删`（PASS，测试实证）：断言空内容和非数字内容的锁文件在 `minAgeMs: 0` 下均不进入 `removed`、保留在 `skipped` 且磁盘文件完好；
8. **P127 新增** `时间戳异常锁文件（未来时间戳）：保守保留不误删`（PASS，测试实证）：断言未来 1 小时时间戳的锁文件即使 PID 已死也跳过保留；
9. **P127 新增** `锁年龄阈值精确判定：小于阈值保留、等于阈值保留、严格大于阈值才回收`（PASS，测试实证）：使用时间钉子精确断言 `< 5000ms` 保留、`=== 5000ms` 保留、`5001ms > 5000ms` 回收。

#### `tests/daemon/crash-recovery.test.ts`（9/9 通过）
1. `初始状态：无残存合同 → 空报告`（PASS）；
2. `已完成/已放弃状态（COMPLETED, MERGED, ABORTED）保持终态不变`（PASS）；
3. `中间状态（PREPARING, PENDING_APPROVAL）：回滚到 PENDING_APPROVAL 并清理 worktree`（PASS）；
4. `中间状态（EXECUTING, REVERTING）：标记 PENDING_RESUME 并保留 worktree`（PASS）；
5. `孤儿 Worktree：元数据缺失（WORKTREE_LOST）时标记 ABORTED 并清理`（PASS）；
6. `孤儿 Worktree：无对应合同 → 清理并 prune`（PASS，真实孤儿回归实证）；
7. `幂等：已恢复的合同再次扫描不产生新记录`（PASS）；
8. `Daemon 取得 PID 锁后自动执行自愈扫描（TASK-A.6 PASS-1）`（PASS）；
9. **P127 新增** `损坏合同（JSON 无效）：保留合同文件并保留对应 task-<stem> Worktree，不被孤儿清理误删`（PASS，测试实证）：断言写入非法 JSON 时，`task-<stem>` 进入 `retainedWorktrees` 而非 `orphanWorktrees`，磁盘工作树与合同文件均完好保留；
10. **P127 新增** `损坏合同（缺失 contract_id）：保留合同文件并保留对应 task-<stem> Worktree`（PASS，测试实证）：断言合法 JSON 但缺 `contract_id` 时，同样列入 `retainedWorktrees` 保护现场。

### 3.2 治理与基线校验（测试实证）
- `npx tsc --noEmit`：0 error；
- `npm run lint`：0 error，19 warnings（均为既有 React 组件 fast refresh 警告，本卡 0 新增警告）；
- `npm run check:docs`：error 0，warn 202（与基线一致，无退化）；
- `npx vitest run tests/unit/docs-check.test.ts`：34/34 tests passed。

---

## 4. 证据等级与实证对照表

| 场景 / 判定点 | 证据等级 | 验证形式与结论 |
| :--- | :--- | :--- |
| 未知 PID 锁保守保留（空文件/非数字） | **测试实证** | `chaos-crash-recovery.test.ts` 新增用例，`minAgeMs: 0` 下依然跳过并保留磁盘文件 |
| 未来时间戳 / 时钟异常锁保留 | **测试实证** | `chaos-crash-recovery.test.ts` 新增用例，mtime 调至未来 1 小时依然跳过并保留 |
| 锁年龄严格大于阈值边界（<, =, >） | **测试实证** | `chaos-crash-recovery.test.ts` 精确时钟钉子断言 3000ms/5000ms 保留、5001ms 删除 |
| 损坏 JSON 合同工作树保留 | **测试实证** | `crash-recovery.test.ts` 新增用例，断言 `retainedWorktrees` 包含对应路径且磁盘目录完好 |
| 缺少 `contract_id` 合同工作树保留 | **测试实证** | `crash-recovery.test.ts` 新增用例，断言保护现场不误删 |
| 真正孤儿工作树清理回归 | **测试实证** | `crash-recovery.test.ts` 既有用例 `c-orphan` 正常清理并 prune，无回归退化 |
| 跨平台 Windows 锁清理行为 | **源码推断** | 依赖 Node.js `fs.unlinkSync` 与 `isProcessRunning`，在 Windows runner 上受既有跨平台环境差异限制（无新增差异） |

---

## 5. 未解决项与挂账维持

1. **未改 Gateway 权限模型**：本卡仅处理 Recovery 锁与工作树物理清理保守化，不涉及 Gateway 权限校验规则。
2. **未改证据信任语义**：`Evidence` 结构、签名校验与门禁语义原样保持。
3. **未改合入流程对外契约**：合入检查与 Squash Merge 对外契约原样保持。
4. **挂账项原样维持**：
   - `TASK-P1.28`（Merger 目标分支互斥与 Worker 多文件失败回滚，P-414 待开工）；
   - `DES-P18-01/02`（并发跨 Worktree 串扰系统性架构解耦，维持挂账）；
   - `DES-P112-01`（临时目录与 Outbox 路径隔离，维持挂账）；
   - `finish()` journal 挂账项、`E_PATCH_POST_INVARIANT` 查证、`P113-P1-不变量原因`、`SANDBOX_ENFORCED`+OpenHands 派工实测、跨平台真机验收、容器内 OS 级二次沙盒、Console 拆分与第二批未立卡维持原状。
5. **诚实口径**：**五项事实边界保留，P0 风险未宣称解除**。
