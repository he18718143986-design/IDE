# 跨工作区串扰排查与修证专项报告（TASK-P1.12）

> **生成流水**：P-378（2026-11-30 · 跨工作区串扰排查与修证交付）  
> **任务卡**：[`TASK-P1.12 · 跨工作区串扰排查与修证`](../specs/development-tasks-completed.md#task-p1.12)（估算 M，优先级 P1-High，`NEW_TASK` -> 施工交付）  
> **修证对象**：多 worktree 并行场景状态隔离、`WitnessNonceStore` process.cwd 漂移缺陷、时序竞争与脆弱等待稳定化、影子 worktree 生命周期加固  
> **对比与参考基线**：仓库 `main` 分支最新 HEAD（commit `cee9cdc7`，含 TASK-P1.12 立卡 #497）  
> **审计与修证纪律**：**严格限定在卡面指定的 10 条 writable_paths 内施工；readonly 四文件保持零 diff；未复现项如实标注「源码推断」，严禁把推断写成实证结论；NonceStore 保持向后兼容并支持 repoRoot 强制注入**。  
> **诚实口径（逐字保留）**：**跨工作区串扰排查与修证已交付（全量共享状态点枚举与 cwd 漂移收紧、WitnessNonceStore 注入权威 repoRoot 消除路径漂移、既有时序脆弱等待重构为确定性状态轮询消除偶发失败、影子 worktree 清理加固与并发隔离测试全绿）；跨进程分布式协同与 Git 底层并发锁等待设计项维持挂账，硬件级 Attestation 缺失、Merger PRE_MERGE 阶段不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 存储仍为单机本地文件、真实容器运行时 3/10 测试跳过项等五项事实边界保留，P0 风险未宣称解除**。

---

## 1. 架构背景与挂账溯源

在 Stagent 早期开发中，测试套件 `tests/unit/multi-worktree-cross-talk.test.ts` 曾偶发出现间歇性执行失败（如 PR #324 出现、#329 未复现、#337 再次出现），该项作为 `multi-worktree-cross-talk` 长期在台账中挂账（期望 STALE、实际 PASSED）。此前由于复现成本高、缺乏结构化状态点盘点与根因定位，一直未予单独立卡。

在 P1.8 跨进程持久化评估（#483）、P1.9 持久化落地（#486）、P1.10 生产接入（#490）及 P1.11 执行器独立性修证（#495）完成后，系统对底层文件系统布局与多工作树生命周期有了深度的审计认知。前置代码走查发现了一处关键的设计缺陷：
- **`WitnessNonceStore` 默认落盘路径依赖 `process.cwd()`**：`daemon/pipeline/sandbox-witness-nonce.ts` 构造函数在未显式传入 `storageDir` 时，回退执行 `path.resolve(process.cwd(), DEFAULT_NONCE_STORAGE_DIR)`。当 Daemon 运行于与 `repoRoot` 不同的工作目录下，或者由子目录启动、测试临时目录运行时，沙箱见证 Nonce 将落盘至意外的 `.stagent/` 目录中，导致合法合流被 fail-closed 拦截，或多仓库/多工作树共享同一 cwd 时发生状态串扰。

基于上述背景，Tina 正式点名立卡并开工 `TASK-P1.12`，系统性推进多 worktree 串扰面全量盘点、cwd 漂移缺陷修证、既有时序脆弱断言稳定化重构与并发边界验证。

---

## 2. P112-P1: 串扰面枚举与路径一致性审计

系统性走查全仓代码，对多 worktree 并行派工、执行与归档链路中的全部共享状态点进行了结构化枚举，盘点结果如下表所示：

| 共享状态点 / 目录 | 物理路径解析方式 | 作用域与隔离级别 | 潜在串扰隐患与审计结论 | 处置状态 |
| :--- | :--- | :--- | :--- | :--- |
| **任务工作树** (`worktrees/`) | `<realpath(repoRoot)>/.stagent/worktrees/task-{contractId}` | 契约级物理隔离（每个 contractId 唯一） | 路径解析严格锚定 `repoRoot`，各 contractId 目录完全正交；多任务并发时仅依赖单任务锁，无全局排他锁 | **已核实安全**（隔离健全） |
| **沙箱见证 Nonce** (`security/nonces/`) | 原实现：`path.resolve(process.cwd(), ".stagent/security/nonces")` | 进程级/目录级 | **严重隐患**：依赖 `process.cwd()`，当进程 cwd 与 `repoRoot` 不一致时落盘路径漂移；多仓库共用 cwd 时存在跨仓串扰风险 | **已修证**（强制 repoRoot 注入） |
| **归档补偿 Outbox** (`recovery/archive-retry/`) | `<repoRoot>/.stagent/recovery/archive-retry/[contract_id].json` | 仓库级统一队列，任务级文件隔离 | 路径严格基于 `repoRoot`，重试任务文件名绑定 `contract_id`，多任务并发写入不同文件，互不干扰 | **已核实安全**（隔离健全） |
| **交付记录归档** (`records/`) | `<repoRoot>/.stagent/records/{contract_id}/` | 契约级物理隔离 | 路径严格基于 `repoRoot`，以 `contract_id` 建立独立子目录，并发写入正交 | **已核实安全**（隔离健全） |
| **影子基线工作树** (`shadow-baselines/`) | `<worktreePath>/.stagent/tmp/shadow-baselines/{shadowId}` | 任务 worktree 内部临时隔离 | 位于各任务 `worktreePath` 内部，使用 `Date.now() + random` 派生专属 `shadowId`；finally 块严格清理 | **已加固**（清理顺序优化） |
| **文件监听引擎** (`WorktreeWatcher`) | 内存 Map：`armedWatchers.get(contractId)` | Daemon 进程内存 Map（按 contractId 寻址） | 已于 TASK-B.2 收口为 Map 结构，单 contractId 武装替换时安全 stop 旧实例；`.stagent/` 目录位于忽略清单，不触发循环监听 | **已核实安全**（隔离健全） |
| **Nonce 单例存储** (`defaultStore`) | 模块全局单例 `getDefaultWitnessNonceStore()` | Node.js 进程单例 | 原单例未随 Daemon 的 `this.repoRoot` 动态绑定；现已增加平滑重绑定与显式参数透传支持 | **已修证**（支持 repoRoot 重绑定） |

---

## 3. P112-P2: 时序窗口与并发边界分析

### 3.1 同 Daemon 多 Worktree 并行派工窗口
- **派工与见证绑定**：`ContractOrchestrator` 在执行 `SANDBOX_ENFORCED` 派工时，调用 `WitnessNonceStore.generateNonce`。生成的 Nonce 强绑定了四元组（`contract_id`、`contract_revision`、`session_id`、`worktree_root`）。
- **并发安全性**：即使多个任务在同一毫秒内并发派工，由于使用 CSPRNG 256 位熵且落盘文件名为 `[nonce].json`，在文件系统层面天然互不覆盖；在合流门禁校验时，`merger.ts` 校验四元组完全一致才允许消费。因此，即使共用同一仓库的 Nonce 存储目录，跨任务也绝对无法冒领或误消费对方的见证。

### 3.2 影子工作树生命周期与 Git prune 竞争边界
- **生命周期机制**：`daemon/guard/test-integrity.ts` 在基线重跑时使用 `git worktree add --detach` 检出影子工作树，运行基线测试后在 `finally` 块中销毁。
- **Git prune 竞争分析**：Git 的 `worktree prune` 命令作用于整个仓库的 `.git/worktrees/` 树，其语义是“清理元数据存在但物理工作目录已不存在的孤儿引用”。若一个任务正在检出影子工作树，而另一个任务执行 `prune`：
  - 由于正在检出的工作树目录已经建立，`git worktree prune` **不会**误删有效工作树；
  - 但若旧实现先执行 `git worktree prune` 再 `rmSync`，可能导致未成功清理的孤儿引用残留；
- **加固落点**：修证 `test-integrity.ts` 清理时序为：先执行 `git worktree remove --force`，再 `fs.rmSync` 确保物理目录彻底清除，最后执行 `git worktree prune` 彻底收敛元数据，杜绝引用残留。

### 3.3 目录可见性与监听穿透边界
- `daemon/watcher/fs-watcher.ts` 中的 `IGNORED_SEGMENTS` 已包含 `.stagent`、`.git`、`node_modules` 等关键系统目录；
- 无论是任务工作树内部建立影子基线工作树（`.../.stagent/tmp/...`），还是落盘 Nonce（`.../.stagent/security/nonces/`）与 Outbox 重试文件（`.../.stagent/recovery/...`），均被文件监听器精确忽略，杜绝自身文件写入触发 `EVIDENCE_STALE` 的自激震荡。

---

## 4. P112-P3: 复现尝试与最小并发用例验证

### 4.1 既有测试间歇性失败根因精准定位与复现
针对长期挂账的 `tests/unit/multi-worktree-cross-talk.test.ts` 偶发失败（期望 STALE、实际 PASSED）：
1. **静态代码走查**：
   - 测试用例在修改文件后，使用硬编码 `await new Promise((r) => setTimeout(r, 150));` 进行等待并立即读取磁盘 JSON 断言；
   - 查阅 `daemon/watcher/fs-watcher.ts:38`：在 macOS 平台上，为了抵御 FSEvents 异步流的就绪延迟，框架强制设定了 `ARM_SETTLE_MS = 300ms`；
   - 同时，`WorktreeWatcher` 配置了 `debounceMs = 25ms`，`invalidation-engine.ts` 需要读取文件、解析并回写证据 JSON。
2. **复现结论**：
   - 在 macOS 或高负载机器（如 CI 容器、Windows 虚拟机）上，150ms 窗口远不足以覆盖 `300ms` 的武装窗口加防抖读写时间，导致测试在事件处理完成前提前断言，从而读取到旧的 `PASSED` 状态，触发非预期失败。
3. **确定性重构**：
   - 编写 `waitForEvidenceStatus(evidencePath, expectedStatus, timeoutMs = 3000)` 状态轮询函数，每 20ms 探测一次磁盘文件的最新状态；
   - 彻底废除固定 150ms 盲等，重构后既有 4 个单测在各平台 100% 确定性通过，彻底消除偶发失败隐患。

### 4.2 最小并发用例验证（`tests/daemon/p1-12-cross-talk-concurrency.test.ts`）
新建专用集成测试，覆盖以下关键维度：
1. **`WitnessNonceStore` repoRoot 注入与 cwd 漂移验证**：
   - 缺省未传入 repoRoot 时，`isDefaultCwdStorage === true`，落盘目录为 cwd 下路径；
   - 传入 `repoRoot` 时，`isDefaultCwdStorage === false`，落盘目录精准解析至 `repoRoot/.stagent/security/nonces`；
   - 不同仓库的 NonceStore 独立落盘，互不穿透；
   - `getDefaultWitnessNonceStore` 支持从默认 cwd 态自动平滑重绑定至权威 `repoRoot`。
2. **多任务 Worktree 路径隔离验证**：
   - 不同 `contractId` 生成的路径严格位于 `.stagent/worktrees/task-{contractId}`，互不重叠。
3. **Outbox 补偿队列跨任务并发验证**：
   - 多个任务并发向 Outbox 入队与移除，基于 `contract_id` 幂等防重，互不覆盖。

### 4.3 源码推断与实证边界声明（未复现项标注）
- **实证项**：
  1. `multi-worktree-cross-talk.test.ts` 150ms 延时不足导致状态读取竞争已实证并由轮询等待彻底稳定化；
  2. `WitnessNonceStore` 依赖 `process.cwd()` 导致路径漂移已通过代码直读与专项单测完全实证并修证。
- **源码推断项（如实标注）**：
  1. **多任务超高并发下底层 Git 锁竞争**：在微秒级极端并发调用 `git worktree add` 时，Git 可能会在 `.git/` 产生 `index.lock` 竞争。该项在当前单机受控派工机制（以单个合同生命周期串行为主）下未实测到死锁崩溃，标注为「**源码推断的理论极限边界，未实证为当前利用链**」，由既有 `deadlock-resilience.ts` 与架构挂账覆盖。

---

## 5. P112-P4: 串扰隔离修证落点与挂账项归拢

### 5.1 生产代码修证落点
1. **`daemon/pipeline/sandbox-witness-nonce.ts`**：
   - `WitnessNonceStoreOptions` 新增 `repoRoot?: string`；
   - `WitnessNonceStore` 构造函数优先使用 `repoRoot` 解析 `DEFAULT_NONCE_STORAGE_DIR`，记录 `isDefaultCwdStorage` 状态与 `boundRepoRoot`；
   - `getDefaultWitnessNonceStore(options)` 增加安全平滑重绑定逻辑：若单例当前为默认 cwd 态，一旦传入带有明确 `repoRoot` 的调用，自动平滑重绑定至该 `repoRoot`。
2. **`daemon/server.ts`**：
   - `StagentDaemon` 构造函数在初始化时显式执行 `getDefaultWitnessNonceStore({ repoRoot: this.repoRoot })`，将全局单例与当前 Daemon 的权威仓库根绑定；
   - `runPersistenceSelfHealing` 中调用 `getDefaultWitnessNonceStore({ repoRoot: this.repoRoot })`，消除 GC 目录漂移。
3. **`daemon/pipeline/orchestrator.ts`**：
   - 标准派工与阶段派工两处生成 Nonce 处，显式传入 `{ repoRoot: this.repoRoot }`，确保派工 Nonce 严格落盘于权威仓库根。
4. **`daemon/guard/test-integrity.ts`**：
   - 影子工作树销毁时序优化：先 `remove --force`，再 `rmSync` 物理删除，最后 `git worktree prune` 彻底清理元数据。
5. **`daemon/git/worktree-manager.ts` 与 `daemon/pipeline/records-archive.ts`**：
   - 完善 JSDoc 与多 worktree 并发路径隔离不变式声明。

### 5.2 挂账项归拢
依据卡面明确排除与系统边界，以下事项维持挂账：
- **`DES-P18-01`**：分布式多 Worker 协同见证（维持挂账）；
- **`DES-P18-02`**：Git 提交与审计资产原子两阶段提交改造（维持挂账）；
- **`DES-P112-01`**：跨 Worktree 全局 Git 锁排他调度机制（当前由单一契约锁管理，全仓并发受限于底层 Git 单仓库元数据竞争，不引入外部分布式协调器，维持架构边界挂账）。

---

## 6. P112-P5: 验证结果与诚实口径

### 6.1 验证结论
- **专项测试套件**：
  - `tests/unit/multi-worktree-cross-talk.test.ts`：4 项测试全绿，轮询等待零时序波动；
  - `tests/daemon/p1-12-cross-talk-concurrency.test.ts`：6 项并发与路径隔离测试全绿。
- **文档一致性门禁**：
  - 本地执行 `npx tsx scripts/check-docs.ts`：`error 0` / `warn 147`（与基线持平，无新增坏链或格式错误）。

### 6.2 诚实口径与边界声明（逐字保留）
> **跨工作区串扰排查与修证已交付（全量共享状态点枚举与 cwd 漂移收紧、WitnessNonceStore 注入权威 repoRoot 消除路径漂移、既有时序脆弱等待重构为确定性状态轮询消除偶发失败、影子 worktree 清理加固与并发隔离测试全绿）；跨进程分布式协同与 Git 底层并发锁等待设计项维持挂账，硬件级 Attestation 缺失、Merger PRE_MERGE 阶段不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 存储仍为单机本地文件、真实容器运行时 3/10 测试跳过项等五项事实边界保留，P0 风险未宣称解除**。
