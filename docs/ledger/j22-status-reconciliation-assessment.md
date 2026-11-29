# TASK-J.22 状态核对与开工前提评估（P-373）

> **报告元信息**
>
> - **类型**：评估型 docs 落盘，只出结论不施工；不改任何产品代码，不动 `TASK-J.22` 及子卡卡面本体。
> - **授权来源**：Tina 本轮指令「点名评估 J.22 拆卡评估（右栏白话分流方案 B，评估型，不直接开工）」；直读发现前提与 main 不符后停工报审，Tina 选择「出 J.22 状态核对 PR」。
> - **基线**：main `001a633299321b7fb1509d34900c5990ec31dc7f`（#491 squash 后），全部结论按该 SHA 直读文件得出，不以代码搜索零命中为证据。
> - **操作者**：由我执行
> - **writable**：本报告与 `docs/ledger/README.md` 登记行；changelog P-373 与版本头为指令要求的流水同步。

---

## 1. 结论

**结论分类：三分类均不适用——不存在可开工对象。**

- 「可直接开工」不成立：`TASK-J.22` 母卡 `status: SPLIT`，卡面明令「不再作为施工依据，不得按本卡开工」，且列为 `fail` 条件。
- 「需修卡后开工」不成立：母卡验收 J22-P1/P2/P3 已由子卡 J.22a/b/c 全部承接并交付，修卡没有剩余施工内容可承载。
- 「建议重立卡」仅在有新需求时适用：若要做「右栏白话分流」方向的新能力，应按新需求单独立卡（见 §5），而不是复用 J.22 编号。

此前状态口径「J.22 未开工」有误，按 main 更正为「**J.22 母卡 SPLIT 追溯，子卡 J.22a/b/c 均 COMPLETED（P-229）**」。

## 2. 前提核对：评估对象与卡面不符

| 指令前提                      | main 直读事实                                                                                                                     | 位置                                                                                  |
| :---------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| J.22 = 「右栏白话分流方案 B」 | J.22 标题为「中栏方案来源统一为编译器台账（挂账⑬ 方案 B · 根本解）」，P-187 立卡，估算 L                                          | `docs/specs/development-tasks-active.md:849-949`                                      |
| J.22 未开工                   | `status: SPLIT`；P-215 拆为 J.22a/b/c；P-229 归档注记「三子卡均已 COMPLETED」                                                     | `development-tasks-active.md:855-857`、索引 `development-tasks-index.md:181-184`      |
| 「右栏白话分流」待做          | 该能力对应 `TASK-S.6`（右侧唯一入口分流 + 确认原型开工），2026-10-24 `COMPLETED`，merge `6415fbd`；`TASK-S.6b` 真机收口 COMPLETED | 索引 `development-tasks-index.md:16`、`:74`；`development-tasks-completed.md:482-504` |

另注：枢纽读法写明「右栏 = 只读 AI 搭档（`TASK-J.1`），中栏 = Supervisor 方案画布」（`docs/specs/development-tasks.md` 读法段），与「方案 B」属中栏一致。

## 3. 卡面有效性核对（(a)）

### 3.1 子卡交付锚定

| 子卡                               | 状态               | 交付                                                              | 估算 |
| :--------------------------------- | :----------------- | :---------------------------------------------------------------- | :--- |
| `TASK-J.22a` 来源统一 + 无台账降级 | COMPLETED（P-226） | #279 squash `d5a994dbc4973a3894cf78a217a1f1ec906017f1`            | M    |
| `TASK-J.22b` 条目级呈现            | COMPLETED（P-228） | #282 squash `7677ca79590e708346372fcf01bd9930e5c7ffde`            | M    |
| `TASK-J.22c` 真实试玩              | COMPLETED（P-229） | delivered pr 284 / tip `71fd5b302862347a2f516ac4113f76e297042080` | S    |

### 3.2 路径仍指向真实代码

母卡与子卡 writable/readonly 涉及的 12 个路径在 main 均存在：`src/routes/index.tsx`、`src/lib/journey/scheme-draft.ts`、`src/components/studio/SchemeReviewPane.tsx`、`src/components/studio/ScopeAcceptanceBlock.tsx`、`tests/ui/scheme-source-unification.test.tsx`、`tests/ui/scope-acceptance-surface-log.test.tsx`、`tests/unit/scheme-acceptance-projection.test.ts`、`tests/unit/scheme-midpane-projection.test.ts`、`daemon/supervisor/intent-compiler/scheme-midpane-projection.ts`、`daemon/supervisor/intent-compiler/acceptance-projection.ts`、`daemon/supervisor/intent-compiler/scheme-ledger-store.ts`、`daemon/pipeline/scheme-snapshot-store.ts`。

### 3.3 交付物在 main 上仍生效

- `src/routes/index.tsx:470`：`schemeLedgerAbsent` 状态（「TASK-J.22a：台账不可用或无实质内容 → 中栏标『方案尚未生成』」）。
- `src/routes/index.tsx:772-780`：`refreshSchemeFromLedger`，中栏来自台账只读投影。
- `src/routes/index.tsx:1263`：注释「禁止 rebuildSchemeFromCorpus 作默认源」；路由内无 `rebuildSchemeFromCorpus` 调用。
- `rebuildSchemeFromCorpus` 仍定义于 `src/lib/journey/scheme-draft.ts:778`，唯一生产调用在 `daemon/supervisor/intent-compiler/compile-loop.ts:859` `buildOfflineSchemeDraft`（注释「离线兜底：现行 scheme-draft 启发式（无证据、不可溯源）」）。这是编译器离线兜底，不是中栏默认源，与 J22-P3「启发式仅为明确降级态」不冲突。
- 测试收录：`tests/ui/**` 属 `vitest.globs.ts` `DOM_INCLUDE`、`tests/unit/**` 属 `NODE_INCLUDE`，会被 CI 跑到。#491 head `a385b9ad75056cdf9360558b540cbe89c0c26afa`（产品代码树与 main `001a6332` 相同）三平台 Unit 均 success。**推断**：J.22 相关用例在该次运行中通过；未单独实跑或逐条提取用例结果。

### 3.4 后续改动对前提的影响

J.22 子卡完成（2026-11-16）后，直读 GitHub 提交历史，相关文件的改动：

| 文件                                         | 之后的提交                                                                  |
| :------------------------------------------- | :-------------------------------------------------------------------------- |
| `src/routes/index.tsx`                       | #318 `6f2ec657`（J.41b）、#361 `f69d0264`（J.50b）、#480 `f1d82733`（P1.7） |
| `src/components/studio/SchemeReviewPane.tsx` | #301 `cb37efef`（J.38b）、#307 `6d7faca2`（J.38e）、#318、#361              |
| `src/lib/journey/scheme-draft.ts`            | #375 `6ea454c6`（J.54 冻结前校验验收非空）                                  |
| `src/lib/contract-selection.ts`              | #480 `f1d82733`（P1.7）                                                     |
| `src/components/workspace-adapters.ts`       | #480 `f1d82733`（P1.7）                                                     |

- `contract-selection.ts` 是控制台合同默认选中与交付投影辅助（`isAuditedOrBeyond` 仅供排序、消费 `publicDeliveryCopy`）；`workspace-adapters.ts` 是合同 LifecycleState 到 Worker 执行状态的映射（P1.7 注明「worker-only，严禁当交付终态」）。两者属**交付状态投影**，不在 J.22 任何子卡的 writable/readonly 中，也不触及中栏方案来源。P1.6/P1.7 的交付投影修证不改变 J.22 前提。
- 中栏后续加层（J.38b/e、J.41b、J.50b、J.54）在台账投影之上叠加，§3.3 列出的台账投影与降级标注仍在。

## 4. 估算复核（(c)）

母卡估算 L，按 R-11 已拆；子卡 M/M/S 均已交付。没有剩余工作量可复核，原估算无需调整。

## 5. 拆分与后续建议（(b)）

J.22 无需再拆，也不建议重新标为可开工。若 Tina 要推进以下方向，均按新需求另行点名立卡，编号另取：

1. **§3.3 条目级自动点亮**：J.22 归档注记写明「§3.3 自动点亮未实现」，属已知未交付项，不在 J.22 范围。
2. **条目-原话关联**：J22B-P2 标为不适用（「本卡未实现条目-原话关联」），若要做须先立卡。
3. **右栏白话分流新能力**：S.6 已交付基础分流；若有新的右栏需求，需先说明期望行为，再出评估或立卡。

以上三项仅为方向列举，不在本 PR 登记为挂账，不构成开工建议。

## 6. 顺带登记：版本头编号口径不一致（低优先级）

`docs/specs/development-tasks.md` 版本头中，changelog 所称「第 N 条」与可见列表编号是两套计数（P-372 记「第 356 条」，可见编号 `187.`；P-371 记「第 355 条」，可见编号 `186.`；可见编号段不连续）。P-371 之前已存在，非 #491 引入。Tina 裁定不修、不单开 PR，在 ledger 开放项登记一行，后续有 docs 清理类卡时顺带统一。本 PR 的版本头新条目沿用现行口径（可见编号 `188.`，changelog 记「第 357 条」），不扩大也不修正该偏差。

## 7. 诚实口径

- 本评估只读，未改产品代码，未改 `TASK-J.22`/`J.22a`/`J.22b`/`J.22c` 卡面。
- 「J.22 相关用例在 CI 中通过」为基于 #491 三平台 Unit success 的推断，未逐条提取。
- 状态维持：合同 `MERGED`、端到端闭环走通一次；P0/P1 专项收敛、剩余项挂账、不宣称风险完全解除；CI.2 Hold（P-245）；活发送/§3.3/D.1e/S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；`multi-worktree-cross-talk` 挂账未动；J.53–J.62 关闭；#344 不动；无 active 施工卡。
