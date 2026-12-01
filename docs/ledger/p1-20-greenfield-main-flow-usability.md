# TASK-P1.20 专项报告：绿场从零主流程可用性修证

> **报告元信息**
> - **任务编号**：[`TASK-P1.20`](../specs/development-tasks-completed.md#task-p1.20)（估算 M · 优先级 P1 · 施工型 · 立卡 P-396 / [#523](https://github.com/he18718143986-design/IDE/pull/523) squash `7d6ff7e6e5f10a03857e90ce4eca3163dec0ba5e`；施工 [#524](https://github.com/he18718143986-design/IDE/pull/524) squash `d33c99c0fbd0b59b8110be719a970daa045392f1`，完工回写 P-397）
> - **授权**：Tina 点名开工 `TASK-P1.20`（t1522u）；完工回写授权见 t1524u「按先例授权合并 #524」。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写（P-397）后正文迁至 completed。
> - **基线主线**：`7d6ff7e6e5f10a03857e90ce4eca3163dec0ba5e`（P-396 / [#523](https://github.com/he18718143986-design/IDE/pull/523) squash；父提交 `5e58fc2fbcd1a2e594b77cbf032d6b326d0ab8c5` / [#522](https://github.com/he18718143986-design/IDE/pull/522)）
> - **操作者**：由我执行
> - **施工时间**：2026-12-01，时间均标注 Asia/Hong_Kong（UTC+8）
> - **诚实口径（逐字保留）**：合同 `MERGED`、端到端闭环走通一次口径不变；P-392 主路径未走通如实记录，不推翻前序口径。不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除。不得放宽对既有测试配置的变异判定。不改冻结状态机语义。不引入外部依赖。不销账、不并入 `P113-P1-不变量原因`。

---

## 1. 豁免选型（先于落地）

三选一对照：

| 选项 | 机制 | 判断 |
| :--- | :--- | :--- |
| **新增配置豁免规则（本卡选用）** | 分类时：基线不存在、工作区新增的测试配置文件**不**进入 `modifiedTestConfigs`，只记 `unregisteredAssets` | 最窄。只放开「本无既有对照」的新增文件；既有配置的修改 / 删除仍进 `modifiedTestConfigs`，生产路径仍 fail-closed 为 `E_TEST_CONFIG_MUTATED`。不必改合同默认旗标，也不需要「从零项目」检测器 |
| 从零项目特判 | 先判断整仓是否绿场，再整单放开 | 更宽，且要定义「从零」边界，容易滑向通用授权模型 |
| 合同 `allow_test_config_mutation` 默认放开绿场 | 确认开工写旗标，或合同默认 true | 卡面硬约束：若走此路必须限定「基线本无既有测试配置」，**不得**做成所有合同默认 true。官方确认开工本来就不置该旗标；把默认改 true 会放宽既有配置拦截，直接踩红线 |

**选用「新增配置豁免规则」的理由**：这是能让从零项目新增 `tsconfig.json` / `vitest.config.*` 走完合并、同时不放松既有测试配置变异检测的最窄改动。实现只改 `classifyTouchedTestPaths` 一处分类；`executeBaselineRerun` / `orchestrator` / `merger` 仍只看 `modifiedTestConfigs`，既有拦截路径零改语义。未引入新的通用授权模型，本卡维持估算 M，无需把剩余面挂账另卡。

**既有配置变异仍拦截（已用负向测试锁住）**：基线已有 `vitest.config.ts`、工作区改内容 → 仍进入 `modifiedTestConfigs` → `allowTestConfigMutation === false` 时仍返回 `E_TEST_CONFIG_MUTATED`。`allow_test_config_mutation` 默认值未改，也未在确认开工路径置 true。

未改文件（在 `writable_paths` 内但本选型无需动）：`src/lib/test-asset-manifest.ts`（清单审计不是生产合并拦截路径）、`daemon/pipeline/orchestrator.ts`、`daemon/pipeline/merger.ts`、`src/lib/contract.schema.ts`。

---

## 2. 落地（P120-P1～P3）

### 2.1 (a) 绿场豁免对齐

- **函数**：`classifyTouchedTestPaths`（`daemon/guard/test-integrity.ts`）
- **行号（本施工头）**：L349–L354。原先 L349–L351 把「基线没有、磁盘上新建」的配置同时推入 `modifiedTestConfigs` 与 `unregisteredAssets`；现仅推入 `unregisteredAssets`。
- **未改**：`existedInBase` 分支（删除 L337–L338、内容变更 L345–L347）仍写入 `modifiedTestConfigs`。`executeBaselineRerun` 对 `E_TEST_CONFIG_MUTATED` 的判定条件未改。

### 2.2 (b) 验收接线

冻结验收（含 ITEM-6「写死三项」文案、ITEM-11 不得增删入口）经 `acceptance_refs` 保存；历史上 `buildConfirmContractFromScopePlan` 只把 `plan.verification.plain` 写入 `intent.acceptance_criteria`，Worker 指令又只读该字段。`verification.plain` 条数不是不变式。本卡双接线：

1. `buildConfirmContractFromScopePlan`（`src/lib/journey/confirm-scheme-contract.ts` L40–L60）：若 `scheme.acceptance` 文案非空，优先作为 `intent.acceptance_criteria`，再去重并入 `plan.verification.plain`。`acceptance_refs` 投影保持原样（后续 L67 起）。
2. `resolveWorkerAcceptanceCriteria`（新建，`daemon/worker/session-task-injector.ts` L85 起）+ `buildWorkerTaskInstruction`（验收段落 L493、返回字段 L575）：派工时先取 `supervisor_metadata.acceptance_refs[].text`，再并入 `intent.acceptance_criteria`，去重保序。即使确认链未把冻结原文写入 intent，Worker 指令仍能看到 ITEM-6 / ITEM-11。

无 `acceptance_refs` 的既有合同行为不变（既有 `worker-adapter` 顺序断言仍通过）。

### 2.3 (c) 被拒补丁落 journal

- **写点 1（引擎，确定性，不加时点）**：`mergeSchemePatch`（`src/lib/journey/scheme-patch-engine.ts` L1680–L1691）。原先在 `journal.verdicts = verdictsOf()` 之前（旧 L1680–L1686）带着空 `verdicts` 返回 `E_PATCH_POST_INVARIANT`。现先写 `verdicts`，再用 `Object.assign` 附上 `invariant_issues`。不加 `Date.now()`，以守 A-10 同输入逐字节相等。
- **写点 2（编译循环，时点在此写入）**：`IntentCompileLoop.handleMerge` 的 rejected 分支（`daemon/supervisor/intent-compiler/compile-loop.ts` L816–L848）。不再只 `noteFailure`。调用 `attachRejectedPatchJournalFields`（L130–L135）把 `rejection_code`、`rejected_patch`、`rejected_at`（`deps.now` 可注入）以及引擎带来的 `invariant_issues` 附到 journal，再 `casWrite`：`expectedPrevRevision` 与 `next` 均为当前草案（修订号不前进、不消费批次）；存储层按既有逻辑把 `input.journal` 整单写入 `last_journal`（存储层仍不单独落盘 `input.patch`，故补丁内容必须在 journal 内）。CAS 冲突只记 `compiler_rejected_journal_cas_mismatch`，**不**走 STALE 重试。
- **`finish()` 用户编辑路径**：同文件 L1726 仍是 `EditResult` `{ ok: false, code: "E_PATCH_POST_INVARIANT" }`，无 journal。卡面不强制并入，本卡未改。若后续要补，应另卡扩展 `EditResult`（类型文件本卡只读）。

未把豁免设计膨胀成新的通用授权模型。

---

## 3. 负向测试（P120-P4）

| 文件 | 断言 |
| :--- | :--- |
| `tests/daemon/p1-20-greenfield-main-flow-usability.test.ts`（新建） | 绿场新增 `vitest.config.ts` / `tsconfig.json`：`modifiedTestConfigs` 为空、记入 `unregisteredAssets`、`executeBaselineRerun` 不返回 `E_TEST_CONFIG_MUTATED`；既有配置改内容仍拦截；`buildConfirmContractFromScopePlan` 把 ITEM-6 / ITEM-11 写入 intent 且 Worker `system_prompt` 含原文；仅有 `acceptance_refs` 时指令仍含冻结原文；`mergeSchemePatch` 拒绝时 `verdicts` / `invariant_issues` 非空且两次结果字节相等；`handleMerge` 对被拒补丁 `casWrite`（内容 / 原因 / 时点 `2026-12-01T01:20:00.000Z`）；`casWriteSchemeLedger` 把上述字段写入 `.stagent/drafts/scheme-ledger/active.json` 的 `last_journal` |
| `tests/unit/test-integrity-guard.test.ts` | `P120-U1` / `P120-U2`：与上相同的分类 + 拦截对 |
| `tests/unit/scheme-patch-merge.test.ts` | 扩展 A-09：被拒 journal `verdicts` 与 `invariant_issues` 非空，序列化不含 `rejected_at` |
| `tests/unit/worker-instruction-checks.test.ts` | ITEM-6 / ITEM-11 进入 `resolveWorkerAcceptanceCriteria`、`acceptance_criteria` 与 `system_prompt`，且排在泛化白话之前 |
| `tests/unit/worker-adapter.test.ts` | 同上，覆盖该可写测试文件 |

未改（也不应改）可写范围外的 `tests/unit/test-obligations.test.ts`、`tests/unit/compile-loop.test.ts`；本地连同它们以及 P0.4 接线 / fail-closed、`test-asset-manifest` 回归均通过。

---

## 4. 报告登记与范围自证（P120-P5）

- 本文件：`docs/ledger/p1-20-greenfield-main-flow-usability.md`
- ledger README 登记：文件列表 **L72**；开放项 **L166**（完工回写 P-397 后已核销，卡面 `COMPLETED`）
- 施工 PR 当时未编辑：`docs/specs/development-tasks.md`、changelog、索引、版本头、active 卡面状态、`P-285` 空号；卡面迁档与 changelog / 版本头 / Sprint 同步由完工回写 P-397 完成
- 只读路径零 diff：`docs/ledger/p1-19-p392-playtest-four-gaps-assessment.md`、`docs/ledger/p392-official-playtest-20261201.md`、`docs/ledger/p0-14-test-asset-manifest-and-baseline-registration.md`、`daemon/supervisor/scope-plan-builder.ts`、`daemon/worker/default-worker-registry.ts`、`daemon/worker/ai-worker.ts`、`src/lib/state-machine.ts`、`src/lib/evidence.schema.ts`、`docs/specs/development-tasks.md`

---

## 5. 仍挂账、本卡不销账

- `P113-P1-不变量原因`：冻结前 `E_PATCH_POST_INVARIANT` 的现场具体原因未钉死；本卡只补「被拒后可查询」，不把该待查证项并入或关闭。
- `P113-P1-完整基线形态` 及其他 P1.16 继续挂账设计项维持不动。
- `finish()` 用户编辑路径无 journal：本卡不强制，未做，挂在本报告供后续另卡。
- 政策口径不变：只有合同 `MERGED` 才算交付；P-392 主路径未走到 `MERGED`。不宣称 P0 风险解除。

施工 PR 当时不自我合并、不做完工回写；卡面迁档与 changelog / 索引 / 版本头 / Sprint 同步由完工回写 P-397 完成。
