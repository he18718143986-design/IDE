# TASK-P1.15 专项修证报告：冻结投影同步 + 确认开工不重复批准

> **生成流水**：TASK-P1.15 施工交付（2026-11-30 · Asia/Hong_Kong）。本报告随施工 PR 预落盘；卡面状态回写与 docs 枢纽文件更新另出完工回写 docs PR，不在本施工 PR 改 `development-tasks*.md`，也不把 ledger 开放项 L149 改成「已交付核销 / COMPLETED」。
> **任务卡**：[`TASK-P1.15`](../specs/development-tasks-completed.md#task-p1.15)（估算 M，优先级 P1，施工型；立卡 P-385 / [#507](https://github.com/he18718143986-design/IDE/pull/507) squash `24948e5604066f355332e5f8143f1347789df99a`）。施工时卡面仍为 `NEW_TASK`；完工回写后正文迁至 completed。
> **对比基线**：仓库 `main` `24948e5604066f355332e5f8143f1347789df99a`（父提交 `b15608505989a81c89f14f1429f65dcceafb56f9`）。
> **选型**：按卡面推荐方案施工——官方冻结成功后回写台账 `draft.frozen=true`，中栏继续只投影该字段；确认开工仅在 `lifecycle_state === "PENDING_APPROVAL"` 时才调用 `approveContract`。不改冻结状态机语义，不动批准状态机本身（第二次批准 409 仍是正确行为），不新增官方解冻，不同步快照内嵌 `scheme.frozen`（避免 `updatedAt` 改 digest 破坏幂等）。
> **诚实口径**：本卡只修 P-382 评估给出的两条前端投影 / 界面层缺口。五项事实边界保留；待设计项维持挂账。**不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除。**

---

## 1. 冻结投影同步落点（P115-P1）

根因仍成立：官方 `POST /api/supervisor/scheme/freeze`（`daemon/server.ts` `handleSchemeSnapshot`）原先只调用 `writeSchemeSnapshot` 把快照 `status` 写成 `FROZEN`，不写 `ledger.state.draft.frozen`。`GET /api/supervisor/scheme-midpane` 只读 `projectSchemeMidpane`，而该投影把 `frozen` 设为 `draft.frozen === true`。因此刷新或重开后，界面跟台账走，会误报未冻结。同会话内确认方案成功后的 `setSchemeDraft(frozen)`（`src/routes/index.tsx` L1637–L1638）以及 `schemeDraftFromMidpane` 在 `previous.frozen === true` 时不覆盖的行为保持不变。

本卡落地：

1. 新增 `markSchemeDraftFrozenCas`（`daemon/supervisor/intent-compiler/scheme-ledger-store.ts` L226–L271）。经既有 `casWriteSchemeLedger` 只把 `draft.frozen` 设为 `true`，**不 bump** `scheme_revision`，原样保留 journal / modelId / promptVersion / offline。已是 `frozen=true` 时幂等成功。无台账文件时不新建空壳（避免中栏出现「已冻结但无内容」的空投影）。CAS 冲突时短暂重试；写入失败不推翻已写入的快照，再次冻结可走同一 `confirmation_id` 的幂等 200 补写。
2. `handleSchemeSnapshot` 在 `writeSchemeSnapshot` 成功之后、返回 201 / 幂等 200 之前调用该辅助（`daemon/server.ts` L2735–L2738）。冻结失败路径（空验收 4xx、原话校验 409、冲突 409 等）不回写台账。
3. **默认不改** `scheme-snapshot-store.ts`：不把快照内嵌 `scheme.frozen` 改成 `true`，以免刷新 `updatedAt` 改变 digest，破坏同一 `confirmation_id` 的幂等 200 / 冲突 409。
4. **不改** 只读的 `scheme-midpane-projection.ts`：中栏继续只投影 `draft.frozen`。台账同步后，`GET /api/supervisor/scheme-midpane` 的 `frozen` 与快照 `status=FROZEN` 一致。刷新或按中栏重建草案（`schemeDraftFromMidpane(view, null)`）后仍显示已冻结。
5. **不改** `src/lib/journey/scheme-draft.ts`：`freezeScheme` 的幂等与 `updatedAt` 规则、同会话 `previous.frozen === true` 不覆盖，均保持。

---

## 2. 确认开工前置检查落点（P115-P2）

根因仍成立：`handleProjectMapConfirmStart`（`src/routes/index.tsx`）在 `createContractWithAdmission` 之后无条件调用 `approveContract`。创建时 admit 可能已经 `AUTO_APPROVED`，再批一次会打到批准状态机的 `E_INVALID_STATE_TRANSITION` → HTTP 409。这是状态机的正确行为，不是状态机缺陷。确认开工界面没有另一个独立的「再批准」按钮；可见入口仍是地图上的「确认开工」，责任点就是该处理函数。

本卡落地：在 `createContractWithAdmission` 之后先 `listContracts`，仅当 `lifecycle_state === "PENDING_APPROVAL"` 时才调用 `approveContract`（`src/routes/index.tsx` L1868–L1886），对齐同文件 `handlePlainAuthorize`（现 L2228 一带，立卡时为 L2218–L2223，行号因本卡插入下移，模式未改）。已 `AUTO_APPROVED` 或已离开待批准态时不再发起批准，消除 409 误报；仍处于 `PENDING_APPROVAL` 时仍可正常批准。

**未改** `ContractOrchestrator.approve` / `admit`（`daemon/pipeline/orchestrator.ts` 只读）。第二次批准返回 409 仍是设计如此。

---

## 3. 负向测试结果（P115-P3）

本地命令（施工工作树，基线 `24948e5604066f355332e5f8143f1347789df99a`）：

```text
npx vitest run \
  tests/ui/p1-15-freeze-projection-and-repeat-approve.test.tsx \
  tests/ui/confirm-scheme-starts-planning.test.tsx \
  tests/unit/scheme-midpane-projection.test.ts \
  tests/integration/scheme-confirm-http-injection.test.ts
```

结果：4 个测试文件全部通过，28 项全部通过。

```text
npm run check:docs
```

结果：error 0 · warn 156。其中 card-test-debt 仍为立卡时的 154 条既有 warn，未「修掉」。另增 2 条 `[card-touches]`：卡面仍把 `tests/ui/p1-15-freeze-projection-and-repeat-approve.test.tsx` 与 `docs/ledger/p1-15-freeze-projection-and-repeat-approve.md` 标为新建，施工后这两份文件已存在。这是卡面仍为 `NEW_TASK`、本 PR 不得改 `development-tasks-active.md` 的预期现象，留给完工回写 docs PR；不是新增 error。

覆盖要点：

- **（a）冻结投影**：`markSchemeDraftFrozenCas` 回写 `draft.frozen=true` 且不 bump `scheme_revision`；无台账不新建空壳；已冻结幂等。官方 `POST /api/supervisor/scheme/freeze` 201 之后，台账 `draft.frozen`、中栏 `frozen` 均为 true，与快照 `status=FROZEN` 一致；按中栏重建草案（无同会话 previous）仍显示已冻结；同一 `confirmation_id` 再冻一次走幂等 200，台账保持 frozen、revision 不变。空验收冻结失败（4xx）不回写台账、不写新快照。中栏单元测试确认 `frozen` 只投影 `draft.frozen`、不改台账。同会话 `previous.frozen === true` 不被中栏 `false` 覆盖。
- **（b）重复批准**：确认开工在合同仍为 `PENDING_APPROVAL` 时调用一次 `approveContract`（既有 `J50b-P2` 与本卡 `P115-P3` 用例）。已 `AUTO_APPROVED` 或已离开 `PENDING_APPROVAL`（如 `EXECUTING`）时不调用 `approveContract`；测试里把再次批准做成 409，路径未打出该错误，开工仍完成。不把「第二次批准改为 200」当作验收。

---

## 4. 仍挂账项（不因本卡销账）

1. **官方解冻 / 再冻结的产品形态**（本卡明确不选这条路，也未新增解冻通道）。
2. **`size_hint=large` 等是否需要独立的「完整架构设计」产品**。`TASK-P1.14` 已部分兑现完整基线出路，不把该待设计项整条销账。
3. **Nonce 的 HTTP 验收探口**。
4. **项目 A 后续改方案失败（`E_PATCH_POST_INVARIANT`）的具体原因**。冻结闸门在台账同步后会按既有规则自然恢复生效，本卡不改该闸门的状态机语义，也不把该项销账。
5. **docs 枢纽完工回写**（索引 / 卡面迁出 / changelog / 版本头 / 矩阵 / Sprint / ledger L149 核销）不在本施工 PR，待授权合入后另出 docs PR。

`DES-P18-01/02`、`DESIGN-P16-01/02` 等既有设计项维持挂账。

五项事实边界保留：硬件级 Attestation 缺失、Merger 不重跑全量测试等既有口径不变。不因本卡宣称 P0 风险已解除。

---

## 5. 范围与未完成

- 本施工只改卡面 `writable_paths` 中实际需要改动的文件：`daemon/server.ts`、`scheme-ledger-store.ts`、`src/routes/index.tsx`、新建 `tests/ui/p1-15-freeze-projection-and-repeat-approve.test.tsx`、既有 `tests/integration/scheme-confirm-http-injection.test.ts` 与 `tests/unit/scheme-midpane-projection.test.ts` 的补充，以及本报告与 `docs/ledger/README.md` 文件清单登记行。默认不改 `scheme-snapshot-store.ts`、`scheme-draft.ts`、`confirm-scheme-starts-planning.test.tsx`（既有 J50b-P2 已覆盖「仍待批准时可正常批准」，本卡新用例放在新测试文件）。readonly 13 条零 diff。未改 `development-tasks*.md`。
- 卡面状态、changelog、index、Sprint、ledger L149 的完工回写**不在本 PR**。
- 本报告记录的是施工工作树本地 focused 测试与 `check:docs` 结果；CI 必需面结论以合入前检查为准。
- 不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除。
