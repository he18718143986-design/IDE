# TASK-P1.17 专项报告：跨层统一只读状态上下文 SDK

> **报告元信息**
> - **任务编号**：[`TASK-P1.17`](../specs/development-tasks-completed.md#task-p1.17)（估算 M · 优先级 P1 · 施工型 · 立卡 P-389 / [#513](https://github.com/he18718143986-design/IDE/pull/513) squash `f95898a40295a765acf57ed8f8875c4b9d5a1e56`）
> - **授权**：Tina 在 #513 合入后点名开工 `TASK-P1.17`。`TASK-P1.18` 暂不点名，本卡未开工 Nonce HTTP 探口。
> - **基线主线**：`f95898a40295a765acf57ed8f8875c4b9d5a1e56`（P-389 / #513 squash；父提交 `47aabf77d23530929ee338a0418759bd30bfa92b` / #512）
> - **操作者**：由我执行
> - **施工时间**：2026-12-01，时间均标注 Asia/Hong_Kong（UTC+8）
> - **诚实口径（逐字保留）**：本卡只做跨层只读状态投影收口。不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除。不把 P1.7 / P1.15 点修写成 SDK 已交付。P1.7 只核销 `ISSUE-P16-01/02`，不是本 SDK。五项事实边界保留。继续挂账 8 条设计项维持不动。施工时卡面仍为 `NEW_TASK`；完工回写（P-390）后正文迁至 completed。本报告主体仍是施工当时的盘点与验证记录。

---

## 1. 盘点结论（P117-P1）

在基线 main `f95898a` 上直读前端与 Daemon 呈现层对合同 / 方案 / 交付状态的读取路径。盘点覆盖卡面列出的消费面与形式化表。**不得把 P1.7 / P1.15 点修写成 SDK 已交付**：开工前产品代码无 `useContractStateProjection` / `ContractStateProjection` 符号。

### 1.1 主消费点（本卡 writable，已迁移）

| 文件 | 符号 / 位点 | 派生方向 | 是否私自转换 | 本卡处置 |
| :--- | :--- | :--- | :--- | :--- |
| `src/lib/contract-selection.ts` | `isPublicDeliveredLifecycle` / 已纠偏的 `isDeliveredLifecycle` / `resolveDeliveryProjection` / `resolveDeliveryNote`；`isAuditedOrBeyond` 仅排序 | 交付判定与 TaskGraph 交付文案；P1.7 点修入口 | 点修后已走 `publicDeliveryCopy`，但仍是分散入口，不是统一 SDK | 改为薄包装，内部走 `projectContractState` |
| `src/lib/state/terminal-delivery-closure.ts` | `publicDeliveryCopy` | 交付终态文案与 `delivery_complete` 原语 | 否（权威原语） | 语义不改；注明 UI 主消费点应走 SDK |
| `src/routes/index.tsx` | 试玩挂载、刷新恢复试玩、`TaskGraphPane` 的 `deliveryNote`；`toExecutionStatus` / `APPROVED_STATES` 三处 | 交付完成才挂业务成品 URL；Worker 执行态与 Worktree 绑定 | 交付面已消费 P1.7 包装；执行面仍直接调适配器；控制台在 `archive_ok` 缺失时对 MERGED 缺省为 true（启发式，不是权威字段） | 交付与执行映射改走 SDK；启发式收到 `consoleDeliverySource`，不升格为 SDK 默认 |
| `src/components/workspace-adapters.ts` | `toExecutionStatus` / `APPROVED_STATES` | Worker 施工视角：AUDITED / MERGED → `DONE` | 经 P1.7 核准为 worker-only；若被 UI 当成交付终态仍会误报 | 映射逻辑收入 SDK 的 `execution` 面；本函数改为薄包装 |
| `src/lib/contract-card.ts` | `cardStatusOf` | 合同双状态机 → 任务卡状态（MERGED → `COMPLETED`） | 是另一套私自映射；`COMPLETED` 不表示 `delivery_complete` | 改走 SDK `ui_copy.cardStatus`；MERGED 仍为 `COMPLETED`，不与交付完成混用 |
| `src/components/contract/ContractCard.tsx` | 本地 `STATE_LABEL` | 生命周期中文标签 | 是。原把 MERGED 无条件写成「已交付归档」，与 `publicDeliveryCopy` 在 `archive_ok` 非 true 时的保守文案冲突 | 改走 SDK `ui_copy.lifecycleLabel`；MERGED 文案跟随交付投影 |
| `src/components/supervisor-view-model.ts` | `toSupervisorContractView.state` / `isBossFastPathPresentation` | 督导视图透传 lifecycle；老板三步台只在草案 / 待审批收成 | 透传本身不是改写；但未经过统一收口 | lifecycle 读取改走 SDK，语义不变 |
| `src/lib/journey/scheme-draft.ts` | `schemeDraftFromMidpane` 消费 `view.frozen` / `previous.frozen` | P1.15 冻结旗标前端消费 | 原为布尔直读；风险是再解释冻结语义 | 改走 `projectSchemeFrozen` 单向透传，不改冻结状态机 |

### 1.2 形式化表与 Daemon 呈现层（盘点覆盖，本卡只读，挂账）

| 文件 | 符号 | 派生方向 | 本卡处置 |
| :--- | :--- | :--- | :--- |
| `src/lib/state/presentation-state.ts` | `getPresentationState` | 15 展示态，依赖 `(lifecycle, approval, runtime)` | 保持独立形式化表。SDK 不重实现、不调用（缺 runtime 信号时不得猜测） |
| `src/lib/state/journey-stage.ts` | `projectJourneyStage` | 旅程阶段，另需 `delivery_state` 等 | 同上，挂账另卡方可接入可选 `journey` 面 |
| `src/lib/state/delivery-state.ts` | `DELIVERY_STATES` / `projectDeliveryState` | 轨 A 交付主生命周期，含内部 `DELIVERED` 别名 | 保持原语；对外交付完成仍以 `publicDeliveryCopy` / SDK `delivery` 为准 |
| `daemon/state/presentation-projector.ts` | `projectContract` / `toStateChangedPayload` / `PRESENTATION_MESSAGES` | Daemon 呈现记录投影，消费上述形式化表 | **不是本 SDK**。只读。全量迁到前端 SDK 会超出估算 M，且需改 readonly 路径 |
| `daemon/supervisor/intent-compiler/scheme-midpane-projection.ts` | `projectSchemeMidpane` | 中栏只读投影，含 `draft.frozen === true` 透传 | 只读。前端经 `schemeDraftFromMidpane` 消费；Daemon 侧不在本卡改 |

### 1.3 其他读取点（非私自转换或超出 M）

- `src/routes/index.tsx` 仍有多处对权威 `lifecycle_state` 的相等判断（批准、暂停、恢复、AUDITED 核销入口等）。这是控制流守卫，不是把状态翻译成另一套展示语义，本卡不机械改写。
- `src/components/release/ReleasePane.tsx` 的 `STATE_LABEL` 作用于 **发布单** `release.state`，不是合同生命周期，不纳入本 SDK。
- Daemon 编排器、合同存储、merger、`daemon/server.ts` 等读写权威状态或走状态机，不在本卡施工；`daemon/server.ts` 归 `TASK-P1.18` 只读边界。
- 前端 `archive_ok` 仍未由 Daemon 全面透传。控制台三处交付消费保留「MERGED 且字段缺失时缺省 true」的既有启发式，并在报告中标明：这不是权威归档事实。

---

## 2. 设计要点（P117-P2）

### 2.1 输入与输出

- **输入**：`projectContractState(source)` / 卡面名 `useContractStateProjection(source)`。`source` 可以是摊平字段（`lifecycle_state`、`approval_status`、`archive_ok`、`compensated`、`scheme_frozen`），也可以是带 `approval.status` 的合同形状。不在 SDK 内做 schema 校验，以免把投影收口做成状态机。
- **输出**（一次派生、四同出）：
  - `lifecycle`：`state`、`approval`、`isPublicDelivered`（仅 MERGED）、`isAuditedOrBeyond`（仅排序）、`scheme_frozen`（未提供为 `null`，不把「未提供」解释成未冻结）
  - `delivery`：包装 `publicDeliveryCopy`（`terminal` / `delivery_complete` / `label`）
  - `execution`：`status`（worker-only；AUDITED / MERGED → `DONE`）、`approvedForWorktree`
  - `ui_copy`：`lifecycleLabel`、`deliveryLabel`（与 `delivery.label` 同一来源）、`deliveryNote`、`cardStatus`

### 2.2 单向派生规则

1. 四面上值只从权威输入向下算，禁止用 `execution.status` 或任务卡 `COMPLETED` 反推交付完成。
2. 仅 `lifecycle_state === "MERGED"` 可为公开交付；`AUDITED` 一律不是交付。
3. `delivery_complete` 仍要求 MERGED 且 `archive_ok === true`；归档失败或未知不得写「已交付归档」。
4. MERGED / ABORTED 的 `ui_copy.lifecycleLabel` 跟随 `delivery.label`；其余生命周期用固定中文表（AUDITED =「待核销」）。
5. 冻结旗标只做 `=== true` 透传（`projectSchemeFrozen`），不改冻结 / 解冻状态机。
6. 既有形式化表（presentation / journey / delivery-state）与 Daemon `presentation-projector` 仍是各自的权威投影，本卡不把它们折进 SDK，以免重写运行时判据或改 readonly 文件。

### 2.3 命名（卡面符号与 lint 别名）

卡面要求符号为 `useContractStateProjection`。该名前缀会被 `react-hooks/rules-of-hooks` 误判为 Hook，而主消费点必须写在纯函数、回调与条件表达式里。收口模块因此导出同函数别名 `projectContractState`，并保证 `useContractStateProjection === projectContractState`。产品代码与测试调用点使用 `projectContractState`；卡面名称仍导出并在测试中断言同一引用。收口路径保持卡面规定的 `src/lib/state/contract-state-projection.ts`，本次未改路径。

### 2.4 迁移顺序（已执行）

1. 新建收口模块，内部调用既有 `publicDeliveryCopy`，不改其语义。
2. 将 `contract-selection`、`workspace-adapters`、`cardStatusOf` 改为薄包装。
3. 迁移 `ContractCard`、督导视图、`schemeDraftFromMidpane`、控制台主消费点。
4. 补单向派生一致性负向测试，并核对既有 P1.7 测试不放宽语义。

### 2.5 R-11 护栏

全量迁移（含 Daemon 呈现层、形式化表接入 SDK 第 5/6 面、控制台全部 lifecycle 相等判断、未列入 writable 的其他前端）会超出估算 M、走到 L。本卡只收口 writable 内主消费点，剩余面挂账另卡，不把本卡做成 L，不重开 J.16 一次例外。

---

## 3. 修证落点（P117-P3）

- 新建 `src/lib/state/contract-state-projection.ts`。
- `src/lib/contract-selection.ts`：交付判定与文案函数改为调用 SDK；`isAuditedOrBeyond` 仍只做排序辅助。
- `src/lib/state/terminal-delivery-closure.ts`：仅补充「UI 主消费点走 SDK」说明，原语语义零改。
- `src/routes/index.tsx`：三处交付消费与三处执行态 / Worktree 绑定改走 SDK。
- `src/components/workspace-adapters.ts`、`src/lib/contract-card.ts`、`src/components/contract/ContractCard.tsx`、`src/components/supervisor-view-model.ts`、`src/lib/journey/scheme-draft.ts`：按设计收口。
- 可见文案变化（一致性纠偏，不是状态机改动）：`ContractCard` 在 MERGED 且 `archive_ok` 非 true 时，不再无条件显示「已交付归档」，而与 `publicDeliveryCopy` 一致。
- `ContractCard` 的批准 / 退回待批控制流仍读取 `contract.lifecycle_state === "PENDING_APPROVAL"` 等权威字段字面量（`TASK-AUDITED.2` 接线自证扫描该写法，该测试不在本卡 writable_paths，不得改测试）。展示标签走 SDK。

未改：状态机、合同 schema、绿场不签发 Nonce 条件、`daemon/server.ts`、形式化表、P1.18、继续挂账的 8 条设计项。

---

## 4. 测试与验证（P117-P4）

本地在基线工作树（分支 `feat/p117-contract-state-projection-sdk`，基于 `f95898a`）执行：

1. **类型检查**
   ```bash
   npx tsc --noEmit
   # 退出码 0
   ```
2. **针对性单测**
   ```bash
   npx vitest run tests/lib/contract-state-projection.test.ts tests/lib/contract-selection.test.ts tests/unit/task-graph-delivery-projection.test.ts
   # Test Files  3 passed (3)
   # Tests  42 passed (42)
   ```
   其中新建 `tests/lib/contract-state-projection.test.ts` 覆盖：同一输入多次派生一致、合同形状与摊平输入一致、AUDITED 不得交付、`execution.DONE` 不得冒充 `delivery_complete`、MERGED 在 `archive_ok` 三值下的文案、ABORTED 终态非交付、`ui_copy.deliveryLabel` 与 `delivery.label` 同原、私自转换负向断言、冻结旗标透传、既有包装与 SDK 一致、卡面符号与 `projectContractState` 为同一函数。既有 P1.7 测试全部保持，且不放宽「仅 MERGED 才算交付」。
3. **相关回归**
   ```bash
   npx vitest run tests/unit/contract-card.test.ts tests/unit/task-c18-scheme-draft.test.ts tests/unit/supervisor-draft-view-model.test.ts tests/ui/p1-15-freeze-projection-and-repeat-approve.test.tsx tests/lib/contract-state-projection.test.ts tests/lib/contract-selection.test.ts tests/unit/task-graph-delivery-projection.test.ts
   # Test Files  7 passed (7)
   # Tests  69 passed (69)
   ```
4. **Lint（变更文件）**：`npx eslint` 对卡面列出的源与测试文件无 error。`src/routes/index.tsx` 仍有既有 warning（react-refresh / exhaustive-deps），不是本卡引入的规则失败。
5. **文档门禁**
   ```bash
   npm run check:docs
   # 退出码 0；error 0 · warn 162
   # 其中 3 条 card-touches 警告是预期：卡面仍为 NEW_TASK，yaml 仍声明「新建」三个已落地文件
   # （收口模块、新测试、本报告）。完工回写另出 docs PR 后再核销，本施工 PR 不改卡面。
   ```

---

## 5. 挂账剩余面（不得在本卡做成 L）

1. **形式化展示 / 旅程 / 交付枚举表接入 SDK**：若要增加 `presentation` / `journey` 面，须在有完整 runtime 信号时另卡设计，并可能修卡才能改只读路径。
2. **Daemon 呈现层**（`presentation-projector.ts`、`projectSchemeMidpane`、presentation store）：只读盘点完毕，迁移须另卡。
3. **控制台 `archive_ok` 权威透传**：现网启发式仍在 `consoleDeliverySource`；把缺省成功信号从控制台去掉或改为 Daemon 下发，须另卡，避免本卡扩大范围。
4. **控制流中的 lifecycle 相等判断**：不属于私自转换，如要统一改写为 `projection.lifecycle.state === …`，属机械扩面，另卡。
5. **继续挂账 8 条设计项**维持不动（含 `DESIGN-P16-02`、`DES-P18-01/02`、P-374 三条成组、官方解冻与冻结即密封冲突、`P113-P1-不变量原因`）。
6. **`TASK-P1.18`** 已立卡待点名，本卡未开工。

---

## 6. 边界与诚实声明

- 本卡不是代码合并批准，也不是 P0 风险解除声明。
- 不宣称产品验收通过或端到端闭环。合同 `MERGED`、端到端闭环走通一次的既有口径不扩大。
- 不改绿场不签发 Nonce 的条件，不改状态机语义，不引入外部依赖。
- 未改动或清理第一份试玩目录与 Daemon 3001 / 3002 / 3003 / 3004，未拉取或重置 `/Users/tina/IDE`，未触碰 #344。
- 完工回写（卡面 `COMPLETED`、索引、changelog、版本头、Sprint）另出 docs PR，不在本施工 PR 处理。
