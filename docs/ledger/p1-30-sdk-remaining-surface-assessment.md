# TASK-P1.30 评估报告：SDK 剩余面归拢评估（SDK Remaining Surface Triage Assessment）

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.30`](../specs/development-tasks-active.md#task-p1.30)（估算 M · 优先级 P1 · 纯评估型 · 立卡 P-420 / [#557](https://github.com/he18718143986-design/IDE/pull/557) squash `2ed3ef4d4355ba13f1c682405c50d08936a32097`；完工回写另出 docs PR）
> - **授权**：Tina 点名开工 TASK-P1.30（本轮开工授权）。本报告随评估 PR 落盘。评估时卡面仍为 `NEW_TASK`；完工回写后正文迁至 completed。
> - **基线主线**：`2ed3ef4d4355ba13f1c682405c50d08936a32097`（P-420 / #557 squash）。下文所有行号均指该基线。
> - **操作者**：由我执行。
> - **评估时间**：2026-12-03，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **方法**：只读源码盘点（静态阅读 + `grep` 消费点检索）。**未运行 Daemon、未复现运行时现象**；凡标「代码级推断」的结论均未经实跑实证。
> - **诚实口径（逐字保留）**：**只评估不施工——不改 SDK 本体、不改形式化表、不改 Daemon 呈现层、不改控制台启发式；发现的缺口如实记录挂账，修证另立卡。本 PR 只改 2 条 writable_paths，8 条 readonly_paths 与 strictly_forbidden_paths 零 diff，零产品代码改动；五项事实边界保留，P0 风险未宣称解除。**

---

## 0. 结论摘要

| # | 剩余面（来源 `p1-17-contract-state-projection-sdk.md` §5 L133–140） | 风险性质 | 定性 | 估算 |
| :- | :--- | :--- | :--- | :--- |
| 1 | 形式化表接入 SDK（`presentation-state.ts` / `journey-stage.ts` / `delivery-state.ts`） | 机械扩面；本面自身无独立误报 | **继续挂账** | —（触发后另估） |
| 2 | Daemon 呈现层迁移（`presentation-projector.ts`、`projectSchemeMidpane`） | 迁移方向与 SSOT 相反；唯一误报点（MERGED 文案）归入第 3 面 | **设计如此** | — |
| 3 | 控制台 `archive_ok` 权威透传（`consoleDeliverySource` 缺省启发式） | **真实误报风险（代码级推断）**：归档失败窗口内控制台与 Daemon 文案都会显示「已交付归档」 | **建议修证待立卡** | M |
| 4 | 控制流 lifecycle 相等判断（`src/routes/index.tsx`） | 机械扩面；控制流读权威字段是正确做法 | **设计如此** | — |

合计：建议修证 1 条、设计如此 2 条、继续挂账 1 条。`DESIGN-P16-01` 维持「部分核销」，残余收窄为第 3 面（待立卡）与第 1 面（挂账）。

---

## 1. P130-P1：逐面盘点现状与消费点

### 1.1 现有 SDK 边界（对照基准）

- `src/lib/state/contract-state-projection.ts:1-19` 明示：SDK 是纯函数单向派生，**「本模块不是 Daemon `presentation-projector.ts`，也不替代 presentation-state / journey-stage / delivery-state 形式化表」**（`:17-18`）。
- 交付判定唯一来源 `publicDeliveryCopy`（`src/lib/state/terminal-delivery-closure.ts:60-100`）：`archive_ok === true` → `已交付归档`/`delivery_complete: true`（`:78-86`）；`=== false` → `已合入（归档未完成，尚未标交付完成）`（`:88-95`）；未提供 → `已合入项目`（`:99`）。即 SDK 自身对「未知」是保守的。
- `src/routes/index.tsx` 中 `projectContractState` 共 8 处引用（`:198` import；`:2038`、`:2602`、`:3728` 交付面；`:2941`、`:2942`、`:3060`、`:3861` 执行面）。

### 1.2 面 1：形式化表接入 SDK

| 表 | 职责 | 消费点（基线检索） |
| :--- | :--- | :--- |
| `src/lib/state/presentation-state.ts`（343 行） | 15+1 展示态确定性投影；输入域外抛 `PresentationStateProjectionError`（`:15-17`）；组合合法性以 `validateStatePair` 为唯一事实源（`:19-20`） | Daemon：`presentation-projector.ts`、`presentation-store.ts`；前端：`index.tsx`（仅取 `PRESENTATION_STATES` 词表校验快照，`:968-978`）、`StudioViewportShell.tsx`、`viewport-routing.ts`、`ipc/frames.ts`（类型） |
| `src/lib/state/journey-stage.ts`（235 行） | 四幕+子态投影；`:5-6`「只由本模块算出，Daemon 随 STATE_CHANGED 下发；前端只消费，不得自行组合底层状态推导」 | 仅 `daemon/state/presentation-projector.ts` |
| `src/lib/state/delivery-state.ts`（273 行） | EO-01 交付主生命周期 DAG、轨 A/B/C 分轨、`canSign` 硬谓词 | Daemon：`presentation-projector.ts`、`orchestrator.ts`、`contract-routes.ts`、`signing-gate.ts`、`server.ts`；前端：`journey-stage.ts`、`terminal-delivery-closure.ts` |

**判断**：三张表的消费者以 Daemon 为主，前端仅取词表与类型；它们依赖的运行时判据（`verification`、`evidence.can_merge`、`target_branch_ahead`、`dispute_open` 等，见 `presentation-projector.ts:32-54`）前端拿不到。把它们包进 `projectContractState` 增加 `presentation` / `journey` 面，要么在前端伪造判据（违背 `presentation-state.ts:15-17`「不猜」红线），要么只是转发 Daemon 已下发的字段——后者属**机械扩面**，不降低任何现有误报。唯一与交付相关的展示差异（MERGED 不看 `archive_ok`）根源在面 3，不在表本身。

### 1.3 面 2：Daemon 呈现层迁移

- `daemon/state/presentation-projector.ts:23-29`：本模块不重复实现映射规则，唯一事实源是 `getPresentationState`，只做「收集 daemon 信号、白话文案、组装载荷」。`toStateChangedPayload`（`:156-222`）在 Daemon 侧串联 `projectDeliveryState` 与 `projectJourneyStage` 并下发 `delivery_state` / `journey_stage` / `journey_substate` / `journey_archived`。消费点仅 `daemon/server.ts:272`（forbidden，只读检索未改）。
- `daemon/supervisor/intent-compiler/scheme-midpane-projection.ts:1-6`：台账 → 中栏只读投影（TASK-J.22a / J.38b），领域是方案台账，**与合同 lifecycle/delivery 无交集**；消费点仅 `daemon/server.ts:315`。
- **唯一误报点**：`PRESENTATION_MESSAGES.MERGED = "已交付归档"`（`presentation-projector.ts:74`），对所有 MERGED 合同无条件下发，不读归档结果；前端在 `index.tsx:3982-3985` 原样传入 `StudioViewportShell`，在 `StudioViewportShell.tsx:69-77`（`data-testid="studio-presentation-message"`）展示。该点与面 3 同根，并入面 3 处理。

### 1.4 面 3：控制台 `archive_ok` 权威透传

- 启发式本体：`src/routes/index.tsx:247-263`，`archive_ok: contract?.archive_ok ?? (lifecycle_state === "MERGED" ? true : undefined)`；注释自认「不是权威字段」。
- 三个调用点：`:2038`（真机试玩启动时判定 `delivered`）、`:2602`（选中合同的交付副作用 `useEffect`）、`:3728`（`TaskGraphPane.deliveryNote` 文案）。
- 权威信号存在但未下达控制台：`daemon/pipeline/merger.ts:1407` 以 `archive.ok` 产出 `publicDeliveryCopy`，`:1427` 写 `deliveryTerminal`；补偿路径 `:1570`/`:1578`/`:1598`，Outbox 自愈 `:1621`/`:1626`。但：
  - `src/lib/contract.schema.ts` 中 `archive_ok` 命中 0 处——合同对象不带该字段；
  - 合同列表 `daemon/http/contract-routes.ts:99` 返回 `store.list()`（合同本体）；合并接口 `:726` 调 `squashMerge`，`:740` 广播的是 `result.contract`，`:758` 虽在响应体带回完整 `result`（含 `deliveryTerminal`），但 `src/` 下无任何代码读取 `deliveryTerminal`；
  - `StateChangedPayload`（`src/lib/ipc/frames.ts:124-147`）有 `delivery_state` / `journey_archived`，无归档成败字段。
- **结论（代码级推断，未实跑）**：控制台拿到的 `archive_ok` 恒为 `undefined`，启发式恒生效，MERGED 一律按 `delivery_complete: true`、`已交付归档` 处理；Daemon 呈现文案同样恒为 `已交付归档`。在「合入成功但归档失败、Outbox 尚未补偿成功」的窗口内，控制台与 Studio 头部会把未完成归档的合同显示为已交付，与 merger 的 `deliveryTerminal.delivery_complete=false` 相矛盾。这违背 `merger.ts:106`「失败不得伪造成功文案」的既有契约，属**真实误报风险**。窗口长度取决于 Outbox 补偿节奏，本评估未测量。

### 1.5 面 4：控制流 lifecycle 相等判断

`src/routes/index.tsx` 中 `lifecycle_state ===/!== "<状态>"` 共 14 处（含 `:261` 启发式本身）。其余 13 处逐条：

| 行 | 用途 | 性质 |
| :--- | :--- | :--- |
| `:1886`、`:2242` | 列表刷新后仍处 `PENDING_APPROVAL` 才调 `approveContract`（防重复批准） | 动作门控 |
| `:2209-2210` | `DRAFT` 合同需先持久化 | 动作门控 |
| `:2505` | 选中 `AUDITED` 时自动恢复 Evidence | 副作用触发 |
| `:3033` | `PENDING_APPROVAL` 走批准动作 | 动作门控 |
| `:3132`、`:3173`、`:3195` | Worker / 验证 / 恢复按钮按 `EXECUTING` / `PENDING_RESUME` 启用 | 按钮门控 |
| `:3214-3215` | 终态 `MERGED` / `ABORTED` 禁用中止 | 按钮门控 |
| `:3235` | `PENDING_APPROVAL` 时按钮文案「驳回合同」 | 动作语义文案 |
| `:3394` | `PENDING_RESUME` 时轮询 | 副作用触发 |
| `:3778` | `EXECUTING` 且未 PASSED 才可跑 Worker | 按钮门控 |

全部是**按权威 lifecycle 门控动作**，与状态机允许的迁移一一对应，没有把 lifecycle 翻译成交付/展示语义（那类用法已在 P1.17 收口到 SDK）。改写为 `projection.lifecycle.state === …` 只换取值路径，不改变任何判定结果，属**机械扩面**，无误报风险可降。

---

## 2. P130-P2：逐面定性三分类

### 2.1 建议修证待立卡（1 条）

**面 3 · `archive_ok` 权威透传（含面 2 的 MERGED 文案）**

- **问题**：归档失败窗口内，控制台交付判定与 Studio 呈现文案虚标「已交付归档」（§1.4，代码级推断）。
- **技术方向（供立卡参考，不在本卡施工）**：
  1. Daemon 侧把归档结果作为权威字段持久化并下发：优先评估**独立交付记录**（随 `recordsArchive` / Outbox 补偿更新），避免改合同 schema；若选择扩展合同 schema 须过合同版本评审；
  2. 合同列表与 `STATE_CHANGED` 携带该字段；`PRESENTATION_MESSAGES.MERGED` 改为按 `publicDeliveryCopy` 取文案；
  3. 控制台删除 `consoleDeliverySource` 的「MERGED 缺省 true」，缺字段时交给 SDK 的保守分支（`已合入项目`，`delivery_complete: false`）；
  4. 负向测试：归档失败 → 控制台 `delivery_complete=false` 且 Studio 文案非「已交付归档」；Outbox 补偿成功 → 收敛为 `已交付归档`；旧 Daemon 不带字段 → 不虚标。
- **预估影响范围**：`daemon/pipeline/merger.ts`（只增透传，不改合入语义）、`daemon/state/presentation-projector.ts`、`daemon/http/contract-routes.ts`、`src/lib/ipc/frames.ts`、`src/routes/index.tsx`，及对应测试；`daemon/server.ts` 若需改动必须在立卡时显式解禁。
- **估算**：M（跨 Daemon/前端两层，但每层改动小；若决定改合同 schema 则需重估）。
- **须守的事实边界**：不改 merger 合入/补偿语义与 Outbox 重试策略；不放宽「仅 MERGED 且归档成功才算交付」。

### 2.2 设计如此（2 条）

**面 2 · Daemon 呈现层迁移（除 MERGED 文案外）**

- 依据：`journey-stage.ts:5-6` 与 `presentation-projector.ts:23-29` 确立「Daemon 计算、前端消费」的 SSOT 方向；运行时判据只在 Daemon 侧可得（§1.2）。把呈现层迁到前端 SDK 会让前端猜判据，违背 `presentation-state.ts:15-17`「输入域外一律失败、不猜」红线，属架构倒退。`projectSchemeMidpane` 属方案台账领域，与合同状态投影无关，不在 SDK 范围。
- 处置：不迁移、不立卡；MERGED 文案随 §2.1 修正。

**面 4 · 控制流 lifecycle 相等判断**

- 依据：13 处均为动作/按钮门控与副作用触发，直接读权威 lifecycle 是正确做法；SDK 的 `lifecycle.state` 是透传值，改写不改判定（§1.5）。P1.17 §5 第 4 条已认定「不属于私自转换」。
- 处置：不立卡。

### 2.3 继续挂账（1 条）

**面 1 · 形式化表接入 SDK**

- 现状：三表各自是 Daemon 侧事实源，前端无运行时判据；接入 SDK 当前只是转发字段（§1.2）。
- **触发条件**（任一成立再评估立卡）：
  1. 前端需要在无 Daemon 推送时本地推导展示态 / 幕次（如离线回放、多合同并列视图需同源判定）；
  2. 出现前端某消费点自行组合 `presentation_state` / `journey_*` / `delivery_state` 导致与 Daemon 下发不一致的实证；
  3. §2.1 立卡施工时若发现 `presentation` 面需与 `delivery` 面同源校验，可在该卡内顺带评估。
- 依赖：§2.1 完成后再看是否还有残余价值。

---

## 3. P130-P3：登记与边界

- 本报告落盘本文件，并在 [`README.md`](./README.md) 报告索引新增一行、开放项 `TASK-P1.30` 行更新为「评估交付待回写」。
- `DESIGN-P16-01`（README 开放项「P1.16 建议推进设计项」行）**维持部分核销**，本 PR 不改该行；残余收窄口径待完工回写时同步。
- 本卡不立任何新卡；§2.1 的修证卡须由 Tina 另行点名立卡。

## 4. 边界与诚实声明

- 本报告不是代码合并批准，也不是 P0 风险解除声明；不宣称产品验收通过。合同 `MERGED`、端到端闭环走通一次的既有口径不扩大。
- 面 3 的误报风险为**代码级推断**，未运行 Daemon 复现，未测量 Outbox 补偿窗口长度。
- 只读检索覆盖 `src/` 与 `daemon/` 的 `.ts`/`.tsx`；`daemon/server.ts` 仅检索 import 行以确认消费点，未改动。
- 评估会话未触碰试玩目录、Daemon 3002/3003/3005–3009、`.stagent/` 与 `/Users/tina/IDE`；新一轮试玩（预占 P-419）在另一会话并行，本卡与其零文件交集。
- 完工回写（卡面 `COMPLETED`、索引、changelog、版本头、矩阵、Sprint）另出 docs PR，不在本评估 PR 处理。
