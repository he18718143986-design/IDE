# TASK-P1.28 专项报告：Merger 目标分支串行化与 Worker 多文件原子回滚

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.28`](../specs/development-tasks-active.md#task-p1.28)（估算 M · 优先级 P1 · 施工型 · 立卡 P-414 / [#547](https://github.com/he18718143986-design/IDE/pull/547) squash `87fd77da0ba49fe0e47406216cb7b016d4aca6f9`；完工回写另出 docs PR）
> - **授权**：Tina 点名开工 TASK-P1.28（本轮开工授权）。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写后正文迁至 completed。
> - **基线主线**：施工基线 `66f824b2e22a820d5dcf169812004e7344bd6ff7`（P-415 / [#550](https://github.com/he18718143986-design/IDE/pull/550) squash）。
> - **操作者**：由我执行。
> - **施工时间**：2026-12-02，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **诚实口径（逐字保留）**：**Merger 目标分支串行化与 Worker 多文件失败回滚已交付（目标分支互斥锁覆盖基线重核至 commit 完整临界区、同分支并发串行排队后获锁者重验基线拦截、Worker 写入前快照预检与能力缺失拒写、中途失败逆序恢复已改与移除新建、回滚异常显式抛出 WorkerRollbackError 与受影响路径、负向与回归测试 33/33 全绿）；Gateway 权限模型未改、证据信任语义未改、合入对外契约未改（失败关闭沿用 E_TARGET_BRANCH_ADVANCED）；不宣称抵抗掉电/进程崩溃的跨进程原子性（实事求是记录进程内事务回滚与预检快照边界）；DES-P18-01/02 维持挂账，五项事实边界保留，P0 风险未宣称解除**。

---

## 1. 背景与源码直读事实（测试实证 vs 源码推断）

外部工程架构审查（2026-12-01，见 `docs/ledger/architecture-review-adr-20261201.md`）提出了并发与事务边界相关建议。本卡在立卡阶段经直读源码，将整改建议核验为具体代码事实：

### 1.1 Merger 目标分支推进竞争（源码直读事实）

在 `daemon/pipeline/merger.ts` 原实现中：
1. **合同互斥粒度不足以防止目标分支竞争**：
   - 原合并流程通过 `withContractLock(contractLockKey, ...)` 对单一合同加排他锁。
   - 当多个合同（如 `c1` 与 `c2`）同时指向相同的目标分支（如 `main`）并发发起合并时，`c1` 与 `c2` 拥有不同的 `contractLockKey`，两者的合并协程能同时越过工作区清洁检查与目标分支基线重核（`recheckTargetBranch`）。
2. **分支推进竞争窗口**：
   - 若 `c1` 先执行完 `git merge --squash` 并完成提交，此时目标分支 `main` 的 HEAD 已向前推进；
   - 与此同时 `c2` 已经完成了基线重核，继续执行合并，会导致目标分支被并发修改破坏，或发生不可预期的 Git 锁冲突与工作区脏状态。

### 1.2 Worker 多文件改动写入缺乏原子回滚（源码直读事实）

在 `daemon/worker/ai-worker.ts` 原实现中：
1. **逐文件直接落盘**：
   - 原 `applyChanges` 遍历 `changes`，逐个调用 `this.toolset.writeFile(change.path, change.content)`。
2. **中途失败留下半吊子改动**：
   - 若生成了 3 个文件修改：第 1 个修改已写盘，第 2 个写成功，第 3 个由于配额耗尽、I/O 错误或权限受限抛错；
   - 原逻辑直接抛出异常，前两个文件的修改永久停留在 Worktree 中，工作区处于损坏或部分修改状态；
   - 随后的静态检查、基线审计或重试可能读取到破损代码，导致误判或污染。
3. **回滚能力依赖盲区**：
   - 若运行时仅挂载了 `stagent_write_file`，缺少 `stagent_read_file` 或 `stagent_delete_file`，中途失败时根本无法执行回滚。

---

## 2. 施工落点与修证实现

施工严格遵循卡面 8 条 `writable_paths`，3 处 `readonly_paths`（`daemon/mcp/gateway.ts`、`daemon/worker/worker-toolset.ts`、`daemon/pipeline/records-archive.ts`）严格零 diff。

### 2.1 目标分支排他锁与临界区保护（P128-P1）

文件：`daemon/core/contract-mutex.ts`、`daemon/pipeline/merger.ts`

1. **目标分支锁路径规范化与白名单**：
   - 实现 `sanitizeBranchForLock(branch: string): string`：对分支名进行安全转义，替换保留字符与目录分隔符，防止目录穿越。
   - 实现 `targetBranchLockPath(repoRoot: string, baseBranch: string): string`：锁文件统一落在 `.stagent/locks/branch-<sanitizedBranch>.lock`，天然位于已有的合同锁白名单体系下（`isContractLockResource` 为 `true`），无需修改既有锁检查白名单。
   - 实现 `withTargetBranchLock(...)`：复用既有健壮的 `withContractLock` 机制（含心跳、死锁预防、租约管理与异常释放）。
2. **Merger 临界区锁定与两级锁协议**：
   - 在 `daemon/pipeline/merger.ts` 的 `squashMerge` 中：
     - 外层先获取当前合同的合同排他锁 `withContractLock`；
     - 在进入实际合并准备前，获取目标分支排他锁 `withTargetBranchLock(repoRoot, contract.target_branch.base_branch, ...)`；
     - 目标分支锁覆盖：主工作区清洁检查、目标分支基线重核（`recheckTargetBranch`）、`git merge --squash`、`git commit` 的**完整提交临界区**；
     - 提交完成并确定目标分支 HEAD 推进后，退出目标分支锁；后续的归档、清理与状态更新在外层继续执行。
3. **防御竞争与 Fail-Closed 语义维持**：
   - 两个并发合并同一分支的请求中，后获得目标分支锁的合同进入临界区后，重新执行基线核验 `recheckTargetBranch`；
   - 此时目标分支 HEAD 已被先获锁者推进，基线核验立刻侦测到分叉，抛出 `TargetBranchAdvancedError`（`E_TARGET_BRANCH_ADVANCED`）；
   - 合同生命周期保持为 `AUDITED`，Worktree 原样保留，未合入的分支状态与主树完全不动，对外错误契约一字未改。

### 2.2 Worker 多文件事务快照与逆序失败回滚（P128-P2）

文件：`daemon/worker/ai-worker.ts`

1. **预检与回滚工具完备性检查（首个写入前拒写）**：
   - 在应用任何改动前，检查当前 `WorkerToolset` 是否同时挂载了 `stagent_read_file` 与 `stagent_delete_file`；
   - 若缺少必要的回滚工具，直接在首个改动写盘前抛出 `WorkerScopeError`（`code: "E_UNAUTHORIZED_TOOL"`），**达成零文件写入**。
2. **写入前快照捕获**：
   - 识别改动涉及的唯一路径（防止同批次多次触碰同一路径导致快照覆盖）；
   - 在修改前逐一读取现有文件内容（记录 `existed: boolean` 与 `originalContent: string | null`）；
   - 若已有文件为二进制（`meta.binary === true`）或预检读取失败，立刻中止，并在第一个写入前拒写。
3. **写入中途失败与逆序回滚**：
   - 顺序执行写入操作；
   - 一旦某一文件写入抛出异常（如 I/O 错误、权限限制、超出限额等），立刻中断写入循环，启动逆序回滚逻辑；
   - 针对本批次已写入或尝试写入的文件，按相反顺序遍历：
     - 若该文件在写入前不存在（本轮新建），调用 `this.toolset.deleteFile(filePath)` 清理新建文件；
     - 若该文件在写入前已存在，调用 `this.toolset.writeFile(filePath, originalContent)` 恢复原始版本。
4. **回滚异常显式抛出与不吞错**：
   - 若回滚过程完全成功，重新抛出导致写入失败的原始异常（如 `WorkerScopeError`），保留原始错误现场；
   - 若回滚过程中某些文件再次发生失败（例如文件系统变为只读），不静默吞错，抛出专门的 `WorkerRollbackError`（`code: "E_ROLLBACK_FAILED"`），其中封装：
     - `writeError`: 引发回滚的原始写入异常；
     - `failedRollbacks`: 记录未能成功恢复的路径与具体错误信息（`Array<{ path: string; error: string }>`）；
   - 严禁向调用方报告成功，确保上层明确感知工作区处于部分回滚失败的破损状态。

---

## 3. 测试覆盖与验证证据（P128-P3）

本次施工新增并补齐了多维度负向与并发测试，受影响套件全部绿灯通过（33/33）。

### 3.1 目标分支锁单元测试（`tests/unit/deadlock-call-sites.test.ts`）

1. **分支名规范化与白名单路径断言**：
   - 验证 `main`、`feature/alpha-beta`、包含空格与特殊字符的分支名均被正确转义为合法无目录穿越的文件名；
   - 验证生成的锁路径（如 `.stagent/locks/branch-main.lock`）满足 `isContractLockResource`，合法落在锁白名单内。
2. **持锁期间租约与释放断言**：
   - 验证持锁期间产生租约事件，执行完毕后锁被确定性释放，无残留死锁。
3. **同分支串行化与异分支并发互不阻塞**：
   - 验证两个并发任务竞争同一分支时严格按序排队执行；
   - 验证针对不同目标分支（如 `main` 与 `release/v1`）的任务并发执行，彼此独立互不等待。

### 3.2 并发合入目标分支竞争回归测试（`tests/daemon/merger.test.ts`）

1. **两合同并发指向同一目标分支实跑**：
   - 创建两个基于相同初始 `main` 基线的独立合同 `c1` 与 `c2`，均推进至 `AUDITED` + `PASSED`；
   - 并发触发 `squashMerge`；
   - **实测结果**：
     - 恰好一笔成功合入，产出合法的 40 位 `commitSha`，合同进入 `MERGED`；
     - 另一笔被目标分支锁串行化排队，获锁后重验基线侦测到分支前进，严格以 `TargetBranchAdvancedError`（`E_TARGET_BRANCH_ADVANCED`）失败关闭；
     - 失败者的合同保持在 `AUDITED`，其专属 Worktree 原样保留未被误删；
     - 合并流程完全释放目标分支锁，主工作区恢复洁净无残留。

### 3.3 Worker 多文件事务回滚测试（`tests/daemon/ai-worker.test.ts`）

1. **能力缺失零写入测试**：
   - 构造仅挂载 `stagent_write_file` 而缺少读/删回滚工具的 Worker；
   - 执行写入前抛出 `WorkerScopeError`（`E_UNAUTHORIZED_TOOL`），Worktree 内零文件写入。
2. **多文件写入中途失败逆序回滚测试**：
   - 构造 3 个文件修改：已有文件 `src/a.ts` 修改、新建文件 `src/b.ts`、写入 `src/c.ts` 时注入 I/O 失败；
   - 执行失败后，断言 `src/a.ts` 内容精确恢复为初始版本，新建文件 `src/b.ts` 被彻底删除，未创建的 `src/c.ts` 不存在。
3. **回滚二次失败显式报告测试**：
   - 构造在回滚阶段恢复 `src/a.ts` 时遭遇次级权限失败的场景；
   - Worker 显式抛出 `WorkerRollbackError`，`code` 为 `E_ROLLBACK_FAILED`，精确记录失败路径 `src/a.ts` 及次级错误信息，原写入异常作为 `writeError` 完整附带。

### 3.4 本地全量回归测试运行记录

```text
> vitest run tests/unit/deadlock-call-sites.test.ts tests/daemon/merger.test.ts tests/daemon/ai-worker.test.ts

 ✓ node tests/unit/deadlock-call-sites.test.ts (10 tests) 251ms
 ✓ node tests/daemon/ai-worker.test.ts (8 tests) 531ms
 ✓ node tests/daemon/merger.test.ts (15 tests) 4436ms

Test Files  3 passed (3)
     Tests  33 passed (33)
  Duration  6.74s
```

---

## 4. 边界与诚实声明

依据立卡原则与红线要求，对本次施工边界作如下诚实说明：

1. **未实现跨进程/掉电级 ACID 事务（诚实声明）**：
   - 本卡实现的 Worker 多文件写入回滚为**进程内应用层事务回滚**。若在写入或回滚过程中 Node 宿主进程遭遇外部 `SIGKILL`、断电或机器宕机，磁盘上仍可能残留部分写入或未完成删除的文件。
   - 这一限制符合轻量级沙盒工作树的工程现实，完整的 Git Index / Blob 级两阶段原子提交仍挂账在设计项 `DES-P18-01/02` 中，本次施工不宣称解决了系统级断电原子性问题。
2. **三项不变量与红线完全坚守**：
   - **Gateway 权限模型未改**：工具鉴权、作用域隔离、白名单与预算控制未作任何放宽。
   - **证据信任语义未改**：证据快照校验、人工审批守卫条款、签名机制完全维持。
   - **合入对外契约未改**：目标分支被并发推进后，对外统一以 `E_TARGET_BRANCH_ADVANCED` 失败关闭，提供标准二选一恢复路径。
3. **P0 风险未宣称解除**：
   - 本卡属于工程防御加固与并发竞争收敛，不能推导得出 P0 安全风险已完全解除。
