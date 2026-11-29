# TASK-P1.10 专项报告：持久化自愈/GC 生产接入与入队隔离（GAP-P19-01/02/03 修证）

> **报告元信息**
>
> - **任务编号**：`TASK-P1.10`（估算 M（立卡引文 S~M，P-372 对齐）· 优先级 P1-High · 施工型 · 立卡 P-371）
> - **承接来源**：`TASK-P1.9` 交付（#486 squash `d31e8075`）后直读发现的挂账 `GAP-P19-01/02/03`（ledger 登记 P-369，P-370 定性）
> - **施工基线**：main `1dab874f7ccac60dec177903c39a6f2b73141e29`（#489 立卡 squash 后）
> - **报告状态**：施工 PR [#490](https://github.com/he18718143986-design/IDE/pull/490)（head `dab7e34a13dfe03dc18ac20bb4d7298193964121`）squash `35da8551adb873eb90a39a9766fb7091b87ffd44` 合入 main；完工回写 P-372 标 `COMPLETED`。正文行号按施工分支书写，以 completed §3.4cz 所列 main `35da8551` 直读行号为准
> - **操作者**：由我执行
> - **诚实口径（逐字保留）**：**持久化仅覆盖本地单机单进程文件系统范畴；`DES-P18-01/02` 维持挂账；五项事实边界保留；非 P0 风险解除声明。**

---

## 1. 结论总览

| 挂账                                 | DoD     | 结论                                                                                                                                                                                                  | 证据                                                                       |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GAP-P19-02` 自愈/GC 无生产调用方    | P110-P1 | **已接入**：`daemon/server.ts` `start()` 在 `recoverDaemonState` 之后、同一 `enableCrashRecovery` 开关下依次执行归档 Outbox 自愈 → Outbox GC → Nonce GC；另加 unref 定时 GC（默认 6h，`stop()` 清理） | 新测试 5 条（§5），反证：去掉两处调用后 5 条全失败                         |
| `GAP-P19-03` MERGED 后入队异常未隔离 | P110-P2 | **实证成立后修复**：修前实跑确认异常在 Git 提交落地、合同已 `MERGED` 后从 `mergeInternal` 抛出；修后隔离捕获、留痕、交付保持未完成                                                                    | 修前实跑输出（§3.1），新测试 2 条，反证：还原 `merger.ts` 后端到端用例失败 |
| `GAP-P19-01` 报告失实表述            | P110-P3 | **选路径乙**：维持现状（无回滚、无 `E_NONCE_PERSIST_FAILED`），P1.9 报告 P-370 勘误转正为正式描述；原「源码推断，未实跑」的落盘失败行为已实跑                                                         | 新测试 2 条（§4）                                                          |

三条停工点均**未触发**（§6）。readonly 五文件零 diff。

## 2. P110-P1：生产接入（GAP-P19-02）

### 2.1 接入点（按施工分支实际行号）

- `daemon/server.ts:385-409`：新增 `PersistenceRecoveryReport` 留痕结构与 `DEFAULT_PERSISTENCE_GC_INTERVAL_MS`（6h）。**独立于 `RecoveryReport`，未改其结构**，`daemon/recovery/crash-recovery.ts` 未动。
- `daemon/server.ts:418-422`：`DaemonServerOptions.persistenceGcIntervalMs`（0 关闭定时 GC）。
- `daemon/server.ts:815-818`：只读 getter `getPersistenceRecoveryReport()`。
- `daemon/server.ts:821-881`：`runPersistenceSelfHealing(phase)`——启动阶段 `recoverAndCompensateMergeArchives(repoRoot)` → `pruneArchiveRetryQueue(repoRoot)` → `getDefaultWitnessNonceStore().pruneExpiredNonces()`；定时阶段只做两项 GC。**每步独立 try/catch**，错误写入 `errors`（`archive_self_healing:` / `archive_retry_gc:` / `nonce_gc:` 前缀），有错误时尽力写 daemon 日志 `persistence_self_healing_failed`。
- `daemon/server.ts:932-948`：`start()` 中紧随 `recoverDaemonState` 的 try/catch 之后调用，外层再兜一层 try/catch——**失败不阻止启动**，与既有「自愈失败不得阻止 Daemon 启动；错误在报告中留痕」模式一致。
- `daemon/server.ts:1031-1041`：`setInterval` + `unref` 定时 GC（仅 `enableCrashRecovery` 为真且间隔 > 0）；`:1095-1098` `stop()` 清理。

### 2.2 Nonce 默认目录与 `repoRoot` 的关系（卡面要求核实）

- `sandbox-witness-nonce.ts:89-99`：默认单例目录按 `STAGENT_NONCE_DIR`，否则 `path.resolve(process.cwd(), ".stagent/security/nonces")`；**不随 Daemon `repoRoot`**。
- `bin/stagent.ts:128-156`：`repo` 默认 `process.cwd()`，但 `--repo` 或位置参数可指定其他目录——**两者在默认启动方式下一致，指定 `--repo` 时可能不一致**。
- 生产侧生成与消费都走同一默认单例：`orchestrator.ts:1900/2062` `getDefaultWitnessNonceStore().generateNonce`、`merger.ts:554` `getDefaultWitnessNonceStore().verifyAndConsume`。本卡 GC 调用的也是同一单例的 `pruneExpiredNonces()`，作用于 Nonce **实际所在目录**。
- **判定**：GC 无需改目录解析即可正确作用 → 停工点②未触发。目录不随 `repoRoot` 属既有设计现状，本卡不改（卡面排除「不改落盘格式」，目录解析也不在 DoD 内）；报告中 `nonceStorageDir` 字段把实际被 GC 的目录留痕，便于观测。是否改为随 `repoRoot` 留作后续议题，不在本卡宣称。

## 3. P110-P2：入队隔离（GAP-P19-03，先实证再修）

### 3.1 实证（修前，main `1dab874` 未改 `merger.ts`）

构造：真实 approve → execute 得到 `AUDITED` 合同；把 `recordsDir(repo, id)` 与 `.stagent/recovery/archive-retry` 都用普通文件占位（归档与 Outbox `mkdirSync` 必然失败），调用 `squashMerge`。实跑输出（本地 vitest，捕获异常后读取现场）：

```
EMPIRICAL Error: EEXIST: file already exists, mkdir '<tmp>/.stagent/recovery/archive-retry' HEAD_MOVED true STATE MERGED LOG 329165d feat(...): outbox blocked / 6170c51 init
```

同一用例未捕获时的栈：`enqueueArchiveRetry daemon/pipeline/records-archive.ts:508` ← `mergeInternal daemon/pipeline/merger.ts:1343` ← `withContractLock`。

**结论：推断成立**——异常在 Git squash 提交已落地（HEAD 前移）、合同已转 `MERGED` 之后从 `mergeInternal` 抛出，调用方看到「合并失败」而主干与合同实际已合并。

### 3.2 修复

- `daemon/pipeline/merger.ts:1341-1370`：`enqueueArchiveRetry` 外包 try/catch，失败写入 `retryEnqueueError`，不抛出；`removeArchiveRetryTask`（`records-archive.ts:609-625` 内部已 try/catch 返回 false，实测见 §5 用例 7）外层捕获仅作防御。
- `merger.ts:1390-1392`：错误留痕于 `recordsArchive.retry_enqueue_error`；`merger.ts:100-101` 类型新增该可选字段。
- 交付投影不变：仍以 `archive_ok: archive.ok`（此场景为 false）计算，`delivery_complete=false`，manifest 未写出，不伪造交付。
- **未改** Outbox 落盘格式与幂等键（`contract_id`），**未动** merge gate 门禁断言。

## 4. P110-P3：GAP-P19-01 选路径乙

- **所选路径：乙**（维持现状，P-370 勘误转正为正式描述）。理由：路径甲需新增错误码 `E_NONCE_PERSIST_FAILED`，登记文件（错误码表/运行时契约）不在本卡 writable 内，会触发停工点③；路径乙在现状下已满足「不放宽重放拦截」，实测如下。
- **实际行为（实跑，§5 用例 8/9）**：消费标记写盘失败时 `verifyAndConsume` 抛出原生 fs 异常；merge 门禁 `merger.ts:552-571` 将其转为 `MergeGateError("E_CANNOT_MERGE")`，**不放行合并**（原「源码推断，未实跑」现已实跑确认）。内存态已置 `consumed=true`（无回滚，与磁盘分叉），进程内再用同一 Nonce 即 `E_NONCE_ALREADY_CONSUMED`；冷启动后被阻断的记录不可解析、不装载，再用即 `E_NONCE_NOT_FOUND`——**不形成重放窗口**。
- P1.9 报告 `docs/ledger/p1-9-cross-process-persistence-implementation.md` §2.3 已按上述实际行为改写为正式描述，并在文首与 §3.3 注明 P1.10 处置。

## 5. P110-P4：负向测试（`tests/daemon/p1-10-persistence-production-wiring.test.ts`，9 条）

| #   | 用例                                                                                                                                         | DoD        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | 重启后自愈被触发并清队（stop 后 start，Outbox 任务补齐 records/manifest、任务文件移除、`delivery_complete=true`）                            | P110-P1/P4 |
| 2   | 启动 GC 执行且不误删（Outbox：已完成/超期耗尽清、未超期保留；Nonce：已消费超 24h、未消费超 7d 清，未消费未过期与刚消费保留且仍为 consumed）  | P110-P1/P4 |
| 3   | 启动 Nonce GC 抛错不阻止启动，错误留痕，其余两步照常、`RecoveryReport` 照常                                                                  | P110-P4    |
| 4   | 启动归档自愈与 Outbox GC 抛错不阻止启动，两步错误分别留痕，Nonce GC 照常                                                                     | P110-P4    |
| 5   | 定时 GC 以 unref 定时器运行、`stop()` 后不再执行；`enableCrashRecovery=false` 不接入                                                         | P110-P1    |
| 6   | 归档失败且 Outbox 写入失败：提交落地、`MERGED`、`squashMerge` 不抛出、`retry_enqueue_error` 留痕、`delivery_complete=false`、manifest 不存在 | P110-P2/P4 |
| 7   | `removeArchiveRetryTask` 删除失败内部隔离返回 false 不抛出                                                                                   | P110-P2    |
| 8   | merge 门禁消费 Nonce 时落盘失败 → `E_CANNOT_MERGE`                                                                                           | P110-P3    |
| 9   | 落盘失败后进程内重放即拒、冷启动后 Nonce 不可用                                                                                              | P110-P3    |

**反证**：还原 `merger.ts` 到 main → 用例 6 失败（1 failed / 6 passed，当时 7 条）；去掉 `server.ts` 中启动与定时两处 `runPersistenceSelfHealing` 调用 → 用例 1–5 全失败（5 failed / 2 passed）。恢复后全部通过。

**零回归（本地）**：`p0-16-records-archive-compensation`、`sandbox-witness-nonce`（P1.9 用例）、`merger`、`merger-d2b-gates`、`p0-1-evidence-merge-fail-closed`、`crash-recovery`、`chaos-crash-recovery`、`server`、`test-port-map` 与本文件合跑全部通过。端口段 4880–4909，经 `test-port-map` 守卫无重叠。

## 6. 停工点核对

- ① 留痕需改 `crash-recovery.ts`/`RecoveryReport`：**未触发**——新增独立 `PersistenceRecoveryReport` 与 getter，两者零改动。
- ② Nonce 目录与 `repoRoot` 不一致致 GC 须改目录解析：**未触发**——GC 作用于生产实际使用的同一单例目录（§2.2）。
- ③ 路径甲需新增错误码而登记文件不在 writable：**未触发**——选路径乙。

## 7. 边界与遗留

- 自愈仅在 Daemon 启动时执行一次（定时阶段只 GC，不重试补偿）；运行期间新产生的 Outbox 任务需下次启动或显式补偿入口处理。
- 单个 Outbox 任务重入队失败会中断该次扫描（`recoverAndCompensatePendingArchives` 内部未逐项隔离），本卡在启动接入层捕获并留痕，不阻止启动；未改该函数。
- Nonce 默认目录不随 `repoRoot`（§2.2）维持现状。
- `DES-P18-01/02` 维持挂账；五项事实边界保留；本卡不宣称 P0 风险解除。
