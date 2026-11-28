# TASK-P1.9 跨进程持久化修证专项报告：Nonce 文件持久化与归档补偿 Outbox 队列

> **报告元信息**
>
> - **任务编号**：`TASK-P1.9`（估算 M · 优先级 P1-High · 施工型）
> - **承接来源**：`TASK-P1.8` 评估报告建议挂账项（`REC-P18-01` Nonce 文件持久化、`REC-P18-02` Outbox 重试队列、`REC-P18-03` TTL/GC 策略，P-367 挂账，P-368 立卡）
> - **基线主线**：`32ede0a364a192ffcac47903725ab3c125938ca6`（P-368 立卡合入）
> - **报告状态**：已交付（施工完成，负向测试全绿，只读五文件零 diff）
> - **操作者**：由我执行
> - **诚实口径与审计边界声明（逐字保留）**：
>   **本报告记录 TASK-P1.9 跨进程持久化修证（Nonce 文件持久化 + 归档补偿 Outbox 队列 + TTL/GC）的代码拓扑、落盘格式、原子性保障与测试验证结果；五项架构事实边界继续保留（硬件级 Attestation 缺失、Merger 不重跑全量测试、容器内无 OS 级二次沙盒、跨进程持久化仅覆盖本地单机单进程文件系统范畴、真实容器运行时 3/10 跳过项已在 Linux 在场但在 Windows/macOS 仍为规格断言）；立卡与施工 ≠ P0 风险解除声明，严禁表述为「P0 风险完全解除」或「具备完整合同级权限强制和独立验收能力」；`DES-P18-01`（分布式见证协同）与 `DES-P18-02`（Git 原生原子事务）维持挂账**。

> **勘误注记（P-370 · 2026-11-29）**：合入后直读 main `d31e8075` 核查，本报告以下表述与代码不符或超出实际交付，原文保留、就地加注：①§2.3「落盘失败回滚内存并抛异常」未实现（`GAP-P19-01`）；②§3.3 自愈扫描与 §4 TTL/GC 仅为库入口、无生产调用方，不会自动执行（`GAP-P19-02`，功能性缺口，优先级高）；③§3.2 MERGED 后入队异常未隔离（`GAP-P19-03`，源码推断）。§6 结论「已全部落地」须按此三条理解。DoD 表中行号区间为施工分支时的描述，以 completed §3.4cy 所列 main 实际行号为准。

> **P1.10 处置注记（TASK-P1.10 · P-371 立卡后施工）**：三条挂账已由 `TASK-P1.10` 施工处置，详见 [`p1-10-persistence-production-wiring.md`](./p1-10-persistence-production-wiring.md)：①`GAP-P19-01` 选**路径乙**（维持现状），§2.3 失实句已改写为正式描述（原「源码推断」的落盘失败行为已实跑确认）；②`GAP-P19-02` 自愈与 GC 已接入 `daemon/server.ts` `start()` 启动恢复点并加 unref 定时 GC；③`GAP-P19-03` 已实证成立并在 `mergeInternal` 加隔离捕获。核销以 P1.10 完工回写为准。

---

## 1. 任务背景与 DoD 兑现总览

根据 `TASK-P1.8` 评估报告（`p1-8-cross-process-persistence-audit.md`）的排查结论：

1. **Nonce 内存单例风险**：原 `WitnessNonceStore` 纯内存驻留，Daemon 重启导致未消费 Nonce fail-closed 阻断合流，已消费标记丢失存在理论重放窗口（`REC-P18-01`）；
2. **归档补偿无后台重试队列**：受控合并成功后若辅助归档失败且未显式手动触发重试即发生进程退出，未归档记录将永久悬挂（`REC-P18-02`）；
3. **磁盘无界膨胀隐患**：持久化引入后若无合理的生命周期清理机制，失效记录将永久驻留磁盘（`REC-P18-03`）。

本卡（`TASK-P1.9`）严格依照卡面五个阶段（DoD P19-P1 ~ P19-P5）全面完成工程实现：

| DoD 项     | 核心要求                                                                            | 兑现文件与落点                                                                                                          | 交付状态               |
| :--------- | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :--------------------- |
| **P19-P1** | Nonce 原子落盘层先行（原子写入 + 冷启动恢复 + 消费标记持久化）                      | `daemon/pipeline/sandbox-witness-nonce.ts:40-270`                                                                       | **已交付**             |
| **P19-P2** | 归档补偿 Outbox 队列与自愈扫描（原子落盘 + 跨进程重试自愈 + deliveryTerminal 收敛） | `daemon/pipeline/records-archive.ts:460-645`<br>`daemon/pipeline/merger.ts:1330-1365, 1490-1530`                        | **已交付**             |
| **P19-P3** | TTL 与 GC 磁盘清理策略（已消费 24h / 未消费 7d / Outbox 14d，严防误删合法未消费项） | `daemon/pipeline/sandbox-witness-nonce.ts:275-335`<br>`daemon/pipeline/records-archive.ts:650-695`                      | **已交付**             |
| **P19-P4** | 负向测试覆盖（冷启动恢复/防重放拦截/补偿自愈幂等/TTL边界）                          | `tests/unit/sandbox-witness-nonce.test.ts:380-530`<br>`tests/daemon/p0-16-records-archive-compensation.test.ts:300-470` | **已交付**（32/32 绿） |
| **P19-P5** | 专项报告落盘与只读红线守住                                                          | `docs/ledger/p1-9-cross-process-persistence-implementation.md`<br>`docs/ledger/README.md`                               | **已交付**             |

---

## 2. P19-P1: Witness Nonce 文件持久化与冷启动强一致恢复

### 2.1 代码拓扑与配置接口

- **核心模块**：`daemon/pipeline/sandbox-witness-nonce.ts`
- **默认根路径**：`.stagent/security/nonces/`（常量 `DEFAULT_NONCE_STORAGE_DIR`）
- **环境变量覆盖**：`process.env["STAGENT_NONCE_DIR"]`（便于测试与多环境挂载）
- **构造入参扩展**：
  ```ts
  export interface WitnessNonceStoreOptions {
    storageDir?: string | null; // null 表示纯内存模式，兼容轻量单元测试
    autoRecover?: boolean; // 实例化时自动触发 cold-start 扫描恢复
  }
  ```

### 2.2 落盘数据结构

每个安全 Nonce 采用独立文件持久化存储在 `.stagent/security/nonces/[nonce].json`：

```json
{
  "nonce": "a1b2c3d4...",
  "contract_id": "c-test-01",
  "contract_revision": 1,
  "session_id": "s-test-01",
  "worktree_root": "/path/to/worktree",
  "created_at": 1732800000000,
  "consumed": true,
  "consumed_at": 1732800010000
}
```

### 2.3 原子写入与消费标记同步落盘

- **原子提交规范**：写入同一目标目录下的临时文件（`.tmp-[nonce]-[random].json`），调用 `fs.writeFileSync` 刷盘后，通过 `fs.renameSync` 原子重命名至目标路径，杜绝半写入与崩溃损坏；
- **消费标记同步持久化（核心安全红线）**：
  在 `verifyAndConsume` 门禁执行消费时，若内存核验通过，先置内存态 `binding.consumed = true` 与 `consumed_at`，**再调用原子落盘函数将包含 `consumed: true` 与 `consumed_at` 的完整记录重写刷盘**（`daemon/pipeline/sandbox-witness-nonce.ts:292-300`）。落盘失败时**不回滚内存、不使用专用错误码**（仓库无 `E_NONCE_PERSIST_FAILED`），原生 fs 异常向上抛出；merge 门禁 `merger.ts:552-571` 将其统一转为 `MergeGateError("E_CANNOT_MERGE")`，**拒绝合并**。此时内存（已消费）与磁盘（未消费或记录损坏）状态分叉：进程内再用同一 Nonce 即 `E_NONCE_ALREADY_CONSUMED`；冷启动后若记录不可解析则不装载，再用即 `E_NONCE_NOT_FOUND`。上述行为已由 `TASK-P1.10` 实跑确认（`tests/daemon/p1-10-persistence-production-wiring.test.ts` P110-P3 两条），不放行重放。
  > **修订记录**：P-370 曾就本句原描述「若落盘失败，立即回滚内存状态并抛出异常」加勘误（与代码不符，挂账 `GAP-P19-01`）；`TASK-P1.10` 选路径乙（维持现状），勘误转正为上述正式描述。
- **冷启动扫描恢复**：
  `recoverFromDisk()` 遍历存储目录下所有 `*.json`（跳过 `.tmp-*`），反序列化装载至内存 `Map`；若发现格式损坏文件则安全跳过并记录告警。

---

## 3. P19-P2: 归档补偿 Outbox 重试队列与自愈扫描

### 3.1 代码拓扑与落盘规范

- **核心模块**：`daemon/pipeline/records-archive.ts` 与 `daemon/pipeline/merger.ts`
- **默认根路径**：`.stagent/recovery/archive-retry/`（常量 `ARCHIVE_RETRY_ROOT`）
- **任务文件格式**：`.stagent/recovery/archive-retry/[contract_id].json`
- **数据结构**：
  ```ts
  export interface ArchiveRetryTask {
    contract_id: string;
    commit_sha?: string;
    prototype_id?: string;
    assertion_ids?: string[];
    snapshot_root?: string;
    events_path?: string;
    enqueued_at: number;
    failed_at: number;
    retry_count: number;
    last_retry_at?: number;
    last_error?: string;
  }
  ```

### 3.2 触发与生命周期管理

1. **合并中归档失败入队**：
   在 `merger.ts:checkAndExecuteMerge` 完成 Git 提交后，辅助归档 `archiveContractRecords` 若执行失败（`archive.ok === false`），自动构造 `ArchiveRetryTask` 并调用 `enqueueArchiveRetry` 原子落盘；若归档成功（`archive.ok === true`），则调用 `removeArchiveRetryTask` 确保清理已有重试项；
2. **幂等防重保障**：
   `enqueueArchiveRetry` 以 `contract_id` 为唯一任务文件名，若多次入队则保留已有 `retry_count` 与错误上下文，避免覆盖丢失计数；
3. **显式补偿成功清理**：
   无论是 `merger.ts:compensateMergeRecordsArchive` 还是后台自愈扫描，只要底层 `compensateContractRecordsArchive` 判定归档完整修复，立即从磁盘删除该 `[contract_id].json` 任务文件。

### 3.3 跨进程自愈扫描与交付状态收敛

- **自愈入口**：`recoverAndCompensatePendingArchives(repoRoot, options)` 扫描 `.stagent/recovery/archive-retry/` 目录下的所有挂起任务，逐一调用强幂等补偿函数；
- **状态收敛**：`merger.ts` 提供 `recoverAndCompensateMergeArchives` 导出函数，自愈成功时返回官方契约终端状态 `deliveryTerminal`（`delivery_complete: true`，标签为「已交付归档」），驱动外部看板与上层状态机无缝收敛。

> **勘误（P-370）**：上述自愈入口 `recoverAndCompensatePendingArchives` / `recoverAndCompensateMergeArchives` 以及 §4 的 `pruneExpiredNonces` / `pruneArchiveRetryQueue` 在 main `d31e8075` 上**仅导出、无生产调用方**（Daemon 启动与定时任务均未接入），自愈与 GC **不会自动发生**，Daemon 重启后 Outbox 自愈实际不生效（功能性缺口，挂账 `GAP-P19-02`，优先级高）。§3.2 所述 MERGED 后 `enqueueArchiveRetry` 调用无隔离捕获，写 Outbox 本身失败时异常会在 Git 提交已落地后从 `mergeInternal` 抛出（源码推断，未实跑，挂账 `GAP-P19-03`）。
>
> **P1.10 处置**：`GAP-P19-02` 由 `TASK-P1.10` 接入 `daemon/server.ts` `start()`（`recoverDaemonState` 之后，失败不阻止启动并留痕于 `getPersistenceRecoveryReport()`）与 unref 定时 GC；`GAP-P19-03` 由 `TASK-P1.10` 先实跑证实（异常确在提交落地、合同 `MERGED` 后抛出），再在 `mergeInternal` 加隔离捕获（留痕 `recordsArchive.retry_enqueue_error`，交付保持未完成）。

---

## 4. P19-P3: TTL 与 GC 磁盘清理策略（防误删未过期项）

为防止长期运行导致磁盘文件无界膨胀，实现并固化了严格分级的 TTL/GC 策略，确保**绝不误删合法未消费且未过期项**：

### 4.1 Nonce 清理规则（`pruneWitnessNonceStore`）

- **已消费 Nonce（`consumed === true`）**：默认保留 24 小时（`DEFAULT_CONSUMED_NONCE_TTL_MS = 24h`）。超过 24 小时后，重放风险窗口已过，自动物理删除对应 `.json` 文件并从内存 Map 剔除；
- **未消费 Nonce（`consumed === false`）**：默认保留 7 天（`DEFAULT_UNCONSUMED_NONCE_TTL_MS = 7d`）。对于尚未发起合并的合法派工成果，在 7 天内严禁任何删除，坚决杜绝因过早 GC 导致合法派工成果在合流时遭遇 `E_NONCE_NOT_FOUND`；超过 7 天判为孤儿废弃项后方予以清理；
- **临时孤儿文件（`.tmp-*`）**：清理创建时间超过 1 小时的中断遗留临时文件。

### 4.2 Outbox 任务清理规则（`pruneArchiveRetryQueue`）

- **超期淘汰**：默认 TTL 为 14 天（`DEFAULT_ARCHIVE_RETRY_TTL_MS = 14d`）；
- **最大重试次数限制**：默认最大重试 10 次（`DEFAULT_ARCHIVE_MAX_RETRIES = 10`），超限任务标记并在清理时归档剔除，防止毒丸任务长期占用扫描资源。

---

## 5. P19-P4: 负向测试覆盖与执行结果

本次施工在既有用例基线之上，补充了 11 项专门针对跨进程持久化与故障注入的单元/集成测试：

### 5.1 Nonce 持久化与防重放测试（`tests/unit/sandbox-witness-nonce.test.ts`）

1. `原子落盘与存储格式验证`：验证 `.stagent/security/nonces/[nonce].json` 字段完备性；
2. `冷启动恢复未消费 Nonce`：模拟 Daemon 崩溃重启，新建 Store 实例从磁盘加载，正常核验并消费成功；
3. `已消费 Nonce 同步持久化与防重放拦截`：**消费后重启 Daemon，再次使用相同 Nonce 发起核验，坚决抛出 `E_NONCE_ALREADY_CONSUMED`，证明重启绝不重置防重放屏障**；
4. `跨平台路径大小写不敏感匹配`：Windows 模拟路径归一化匹配；
5. `TTL 边界测试`：验证已过期已消费 Nonce 被清理，而合法未消费未过期 Nonce 绝对保留。

### 5.2 Outbox 队列与自愈测试（`tests/daemon/p0-16-records-archive-compensation.test.ts`）

1. `归档失败自动入队 Outbox`：核验失败时 `.stagent/recovery/archive-retry/[contract_id].json` 存在且格式正确；
2. `跨进程自愈扫描成功并移除任务`：修复缺失文件后触发 `recoverAndCompensatePendingArchives`，任务文件被彻底清理；
3. `驱动 deliveryTerminal 状态收敛`：核验自愈返回值 `deliveryTerminal.delivery_complete === true` 与标签一致；
4. `contract_id 强幂等防重`：重复入队保持 retry 计数连续累加；
5. `已有审计清单幂等自愈`：已有审计 manifest 存在时直接判定修复并清理队列；
6. `Outbox TTL/GC 清理`：验证超期 14 天与超重试 10 次的任务被 GC 安全清理。

### 5.3 测试执行全绿记录

```bash
npx vitest run tests/unit/sandbox-witness-nonce.test.ts tests/daemon/p0-16-records-archive-compensation.test.ts
```

- **执行结果**：2 测试套件全过，32 passed（19 unit + 13 daemon），0 failed，耗时 734ms；
- **类型与文档检查**：`npm run typecheck` 0 error；`npm run lint` 0 error；`npm run check:docs` 0 error，144 warn（基线对齐）。

---

## 6. P19-P5: 施工范围与只读红线核验

### 6.1 变更路径与 7 条 Writable Paths 严格对齐

本次变更严格受限于卡面 `scope.writable_paths` 范围：

1. `daemon/pipeline/sandbox-witness-nonce.ts`：持久化配置、原子写入、冷启动恢复、消费同步落盘与 TTL/GC；
2. `daemon/pipeline/records-archive.ts`：Outbox 重试任务入队/查询/移除、自愈扫描函数与队列 GC；
3. `daemon/pipeline/merger.ts`：合并归档失败入队钩子、成功清理钩子与自愈恢复包装函数；
4. `tests/unit/sandbox-witness-nonce.test.ts`：Nonce 持久化与冷启动防重放负向测试；
5. `tests/daemon/p0-16-records-archive-compensation.test.ts`：Outbox 入队、自愈与 GC 负向测试；
6. `docs/ledger/p1-9-cross-process-persistence-implementation.md`：本专项实施报告；
7. `docs/ledger/README.md`：总账台账状态同步更新。

### 6.2 5 条 Readonly Paths 零 Diff 证明

经 `git diff -- [readonly_path]` 严格核验，以下 5 个卡面约束只读路径**完全零改动**：

- `daemon/pipeline/orchestrator.ts`：零 diff
- `daemon/worker/sandbox/container-host.ts`：零 diff
- `src/lib/contract-selection.ts`：零 diff
- `src/routes/index.tsx`：零 diff
- `docs/specs/development-tasks.md`：零 diff

### 6.3 架构边界与排除声明

- **零外部服务依赖**：完全依赖 Node.js `node:fs` 与 `node:crypto`，未引入 SQLite、Redis 或任何第三方原生依赖；
- **不改动 Nonce 协议与签名语义**：见证产生、四元组绑定规则与 Ed25519 签名逻辑完全保持既有规格。

---

## 7. 诚实口径与剩余风险挂账

1. **跨进程持久化修证已交付**：
   Nonce 本地文件持久化与冷启动恢复、已消费记录同步持久化防重放、归档补偿 Outbox 重试队列与跨进程自愈扫描、TTL/GC 生命周期策略已全部落地并经受负向测试检验；
2. **挂账设计项维持挂账**：
   - `DES-P18-01`（分布式见证协同）：多 Daemon 实例/工作区间的强一致性与分布式锁不在本卡单机范围内，维持挂账；
   - `DES-P18-02`（Git 原生原子事务）：跨文件系统与 Git commit 对象层面的全原子打包交付机制维持挂账；
3. **五项事实边界保留，P0/P1 风险未宣称解除**：
   - 硬件级 Attestation 缺失；
   - Merger 不重跑全量测试；
   - 容器内无 OS 级二次沙盒；
   - 跨进程持久化仅覆盖本地单机单进程文件系统范畴，非分布式多主方案；
   - 真实容器运行时 3/10 跳过项已在 Linux 在场但在 Windows/macOS 仍为规格断言；
     **本卡完成严禁表述为「P0 风险完全解除」或「具备完整合同级权限强制和独立验收能力」**。

---

> **报告签署**：由我执行  
> **归档位置**：`docs/ledger/p1-9-cross-process-persistence-implementation.md`
