# TASK-P1.34 专项报告：`archive_ok` 权威透传修证

> **卡位**：[`TASK-P1.34`](../specs/development-tasks-completed.md#task-p1.34)（立卡 P-432 · [#574](https://github.com/he18718143986-design/IDE/pull/574) squash `4ad0c1d97f053a0e60ee40943a81938ada37648e`）。
> **施工基线**：official main `4ad0c1d97f053a0e60ee40943a81938ada37648e`。施工分支 `wip/p1-34-archive-ok`。操作者：由我执行。
> **交付锚点（P-433 完工回写补记）**：施工 PR [#575](https://github.com/he18718143986-design/IDE/pull/575)（head `1c2d5a60f8588ce473726b9a071ee64ae6f67076`）squash `08024b32ee0c31bc522a24e42f0d3f07ab86194b` 合入 main，卡状态 `COMPLETED`。CI：必需面 12 项全绿（三平台 Lint / Typecheck + Ubuntu Unit + Detect / Docs / Knowledge / Perf 均 SUCCESS）；macOS Unit 首轮 1 例失败（`tests/e2e/golden-slice.test.ts` 预览页收到 `foreign-ok`，推断为与 `tests/unit/app-preview-runner.test.ts` 外来监听夹具共用 4200–4210 端口并发串扰，本卡未改这两个文件与预览运行器），单 job 重跑 3803 passed / 0 failed / 32 skipped 转绿；Cursor Bugbot neutral 不挡；`mergeable_state=unstable` 仅由非必需 Windows Unit 存量失败导致——26 failed / 3773 passed / 36 skipped，与 main `4ad0c1d9` 同名作业 26 例按测试名逐条完全一致（0 新增、0 消失），按先例不挡。
> **来源**：TASK-P1.30 评估报告 [`p1-30-sdk-remaining-surface-assessment.md`](./p1-30-sdk-remaining-surface-assessment.md) §1.3 末条 / §1.4 / §2.1；ledger「控制台 / Daemon `archive_ok` 误报已交付风险」挂账行。
> **拍板口径（Tina，本卡不变更）**：Q1 未确认态不显式写「归档未确认」、不改 SDK，沿用「已合入项目」且 `delivery_complete=false`；Q2 真机试玩挂载按 lifecycle `MERGED` 判定，保持现网行为；权威信号从 `audit-manifest.json` 派生，`merger.ts` readonly；实际改的函数是 `projectContract`；`PRESENTATION_MESSAGES` 表不改。

## 1. P134-P1 链路直读（main `4ad0c1d9`）

| 环节              | 位置（main `4ad0c1d9`）                                                                                                                                                                                    | 结论                                                       |
| :---------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| 产生：合入路径    | `daemon/pipeline/merger.ts` L1405 `publicDeliveryCopy`，L1416 `recordsArchive`，L1427 `deliveryTerminal`                                                                                                   | 与卡面 L1404-1430 一致                                     |
| 产生：补偿        | `merger.ts` L1539 `compensateMergeRecordsArchive`                                                                                                                                                          | 与卡面一致；`daemon/` 与 `src/` 下仍无生产调用方（仅测试） |
| 产生：Outbox 自愈 | `merger.ts` L1613 `recoverAndCompensateMergeArchives`；`daemon/server.ts` L855 启动阶段调用                                                                                                                | 与卡面一致；main 上自愈结果只进运维报告，不重新广播        |
| 丢失 ①：合并接口  | `daemon/http/contract-routes.ts` L746 `emitContractUpdate(result.contract)`                                                                                                                                | 只广播合同本体，`deliveryTerminal` 仅在响应体              |
| 丢失 ②：合同列表  | `contract-routes.ts` L98 `GET /api/contracts`                                                                                                                                                              | 返回 `store.list()` 合同本体，无归档字段                   |
| 丢失 ③：展示载荷  | `src/lib/ipc/frames.ts` L124 `StateChangedPayload`；`daemon/state/presentation-store.ts` L27 `PersistedPresentationRecord`；`presentation-projector.ts` L132 `projectContract`、L74 `MERGED: "已交付归档"` | 无归档字段；MERGED 恒为固定文案                            |
| 控制台启发式      | `src/routes/index.tsx` L252 `consoleDeliverySource`；调用点 L2134 / L2698 / L3824                                                                                                                          | 与卡面一致（卡面 L251 为注释行起点）                       |
| 权威持久信号      | `daemon/pipeline/records-archive.ts` L445 `assertRecordsReadyForDelivered`；L647 起 Outbox 幂等防重以 manifest 存在且匹配判定已完成；`daemon/guard/audit-manifest.ts` L104 `readAuditManifest`             | 与卡面一致，可只读派生                                     |
| SDK 文案源        | `src/lib/state/terminal-delivery-closure.ts` L57 `publicDeliveryCopy`                                                                                                                                      | 卡面写 L60-100，函数起点实为 L57（轻微漂移，内容一致）     |
| journey archived  | `src/lib/state/journey-stage.ts` L225-226                                                                                                                                                                  | 仅 DELIVERED 为 true，MERGED 不是误报面，不入本卡          |

与卡面无实质出入；仅 `publicDeliveryCopy` 起始行 L57（卡面 L60）与 `consoleDeliverySource` 起始行 L252（卡面 L251）为一行级漂移。

## 2. P134-P2 权威派生与透传（落点）

1. **`readArchiveSignal(repoRoot, contractId)`**（`presentation-projector.ts`，只读）：`audit-manifest.json` 存在、可解析且 `contract_id` 一致 → `true`；文件不存在，或可解析但 `contract_id` 不一致 → `false`（与 Outbox 防重「manifest 存在且匹配才算已完成」同口径，按卡面 b①）；路径解析 / 读取 / 解析异常 → `undefined`（无法确认，不猜）。不写、不补偿。
2. **`projectContract`**：`DaemonRuntimeSignals` 增可选 `archive_ok`；仅 `MERGED` 时按 `publicDeliveryCopy` 取文案（带合同标题前缀，格式同 `humanMessageFor`），并在记录带 `archive_ok`；非 MERGED 一律走原 `humanMessageFor`，即使误传 `archive_ok` 也忽略。`PRESENTATION_MESSAGES` 表未改，`humanMessageFor("MERGED") === "已交付归档"` 既有断言原样通过。
3. **`PersistedPresentationRecord` / `toStateChangedPayload` / `StateChangedPayload`** 增可选 `archive_ok`；仅有权威值时下发；旧快照缺字段可读，字段存在但非布尔时该记录不采信。
4. **`server.ts`**：`publishPresentationState` 内对 MERGED 统一注入 `readArchiveSignal`（覆盖默认组装与真机试玩启停两处显式组装；调用方显式给出时以调用方为准）；启动阶段 Outbox 自愈之后对**全部 MERGED 合同**重新投影、落盘、广播（见 §3 偏离）。其他函数零 diff。
5. **`GET /api/contracts`**：响应追加 `archive_ok_by_contract`（仅 MERGED 且可确认的合同），合同对象本体不加字段；**映射为空时不输出该字段**，响应形状与旧版一致；合并接口零 diff。控制台暂不消费此映射（见 §3）。
6. **控制台**：`consoleDeliverySource` 删除「MERGED 缺省 true」，`archive_ok` 只取 Daemon 推送的权威值（`STATE_CHANGED` / 展示快照，`resolveConsoleArchiveOk`）；缺失时交 SDK 保守分支（「已合入项目」，`delivery_complete=false`）。Q2：真机试玩两处挂载改用 `consoleMergedPreviewMount`（lifecycle `MERGED`），现网挂载行为不变。合同列表仍走既有 `listContracts`，`daemon-api.ts` 只给 `PresentationStateRecordView` 增可选 `archive_ok`。

## 3. 偏离与取舍（如实）

- **启动重新广播范围**：卡面写「启动阶段 Outbox 自愈 `succeeded` 的合同重新 publish」，实现为对全部 MERGED 合同重新投影。原因：P1.34 之前写入 `.stagent/state.json` 的 MERGED 记录一律是无条件「已交付归档」，若只重刷 `succeeded` 的合同，归档失败且未被补偿的旧记录会经重连回放继续向 Studio 下发「已交付归档」，触发卡面 fail 条款「归档失败或信号缺失时控制台或 Studio 仍显示已交付归档」。代价：每次启动 MERGED 记录 `updated_at` 刷新、`stateSeq` 递增；仍在 `runPersistenceSelfHealing` 启动分支内，独立 try/catch，失败记 `archive_presentation_refresh` 不挡启动。
- **卡面 b③「控制台读 GET 旁路映射」→「Daemon 提供、控制台暂不消费」**（Tina 拍板方案 1）。经过：首版控制台改用新增的 `listContractsWithArchive` 读映射，全量单测中 5 个卡外 UI 测试文件 21 例因只桩了 `listContracts` 而出现未桩真实请求（`[unstubbed-fetch] /api/contracts`），另有卡外 `tests/integration/supervisor-draft-api.test.ts` 1 例严格断言响应等于 `{ contracts: [] }`，触发停工点「卡外测试大面积受影响」并停工报审。方案 1：控制台回用 `listContracts`（既有桩生效），归档结论只取 `STATE_CHANGED` / 展示快照——启动时已重投影全部 MERGED（上条偏离），重连回放自带信号，语义闭环；Daemon 侧映射保留但为空时不输出。代价：Daemon 尚未推送信号时控制台对 MERGED 合同显示「已合入项目」、`delivery_complete=false`（降级方向为不误报）；GET 映射当前无控制台消费方。卡外测试零 diff。
- **测试端口**：本卡 Daemon 集成测试首版占 3690–3699，与 `integration/resume-abort.test.ts` 3690–3695 重叠（`test-port-map` 失败并致本卡集成用例 `EADDRINUSE`），改为空闲区间 3720–3729。
- **manifest `contract_id` 不一致**：WIP 首版定为 `undefined`，本轮按卡面 b①「缺失或不匹配 → false」改为 `false`（两者 `delivery_complete` 均为 false，不影响「不误报已交付」）。
- 前端新增的三个 helper 以 `export` 导出供 UI 测试直接调用；eslint 与 main 同文件结果逐行一致，未新增 warning。

## 4. P134-P3 测试实证

| 命令别名              | 范围                                                                                                                                                                                                                                                     | 结果                                                          |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| archive-ok-focused    | `tests/daemon/p1-34-archive-ok-authoritative-passthrough.test.ts`（15）+ `tests/ui/p1-34-console-archive-ok-delivery.test.tsx`（7）                                                                                                                      | 22/22                                                         |
| out-of-card-affected  | 停工时受影响的卡外 6 个文件（`index-route`、`supervisor-draft-wiring`、`confirm-scheme-starts-planning`、`supervisor-admission-route`、`p1-15-freeze-projection-and-repeat-approve`、`integration/supervisor-draft-api`）+ `test-port-map` + 本卡 2 文件 | 9 文件 65/65（卡外文件零 diff）                               |
| delivery-regression   | `presentation-persistence`、`p0-16-records-archive-compensation`、`task-h2-terminal-state-closure`、`contract-state-projection`、`contract-api`（均 readonly、未改）                                                                                     | 61/61                                                         |
| typecheck             | `npx tsc --noEmit`                                                                                                                                                                                                                                       | 通过                                                          |
| lint                  | 改动 9 个代码 / 测试文件                                                                                                                                                                                                                                 | 0 error、7 warning；warning 与 main 同文件逐行一致            |
| unit-all（方案 1 后） | `npx vitest run`（Linux root 沙箱）                                                                                                                                                                                                                      | 3793 passed / 7 failed / 35 skipped（3835）；7 例逐条比对见下 |
| unit-all 基线         | 同沙箱 main `4ad0c1d9`                                                                                                                                                                                                                                   | 3768 passed / 10 failed / 35 skipped（3813）                  |

**全量失败集合逐条比对**：PR 的 7 例中 6 例在基线同名失败（`write-protection` 1、`approve-acknowledge-dirty` 1、`baseline-c14` 1、`baseline-c14d` 1、`task-h6-dirty-guidance` 1、`deps-reuse` 1，均 root 沙箱环境存量）；第 7 例 `app-preview-runner`「不监听端口时 timeoutMs:3000 失败且含 stderr 尾部」不在基线集合，但基线同文件另一例「不监听时外来 HTTP 监听不得判为 ready」失败，单文件在 PR 与 main 上各连跑 3 次均 12/12，本卡未触及预览运行器，判定为负载下计时波动、非本卡引入。基线独有的 `git-cwd-isolation` 3 例系基线目录为 git 链接工作树（`.git` 为文件）所致的环境差异，不作 PR 通过证据。结论：**0 新增**。

覆盖：manifest 命中 / 缺失 / 损坏 / `contract_id` 不一致 / 只读；MERGED 三态文案与载荷；非 MERGED 不变；`humanMessageFor` 不变；旧快照兼容与非布尔不采信；`GET /api/contracts` 合同本体不加字段且映射正确；启动时旧快照被按权威信号更正、Outbox 补偿成功收敛为「已交付归档」；控制台归档失败 / 字段缺失 `delivery_complete=false`、`deliveryNote` 不显示「已交付归档」，Q2 挂载判据按 MERGED。

**原误报的复现方式**：以测试复现（旧快照无条件「已交付归档」、控制台 MERGED 缺省 true 两条路径在修证前即为误报形态，修证后断言不再误报）；**未跑真实 Daemon / 真实试玩复现**。

## 5. 未覆盖面与挂账

- DELIVERED 链路未动；其他状态透传面未扫（按排除条款，发现同类问题另立卡）。
- 合并接口 `deliveryTerminal` 仍只在 HTTP 响应体（合并接口零 diff）；合入当下的展示态由随后 `publishPresentationState` 读 manifest 得出，不依赖响应体。
- `compensateMergeRecordsArchive` 仍无生产调用方（readonly，未处理）。
- 控制台 `selected` 合同对象本身不带 `archive_ok`；展示快照 / `STATE_CHANGED` 未到达前按缺省走保守分支（不误报，最多短暂显示「已合入项目」）。
- `GET /api/contracts` 的 `archive_ok_by_contract` 目前无控制台消费方；若后续需要列表首屏即得权威值，需另行扩面（卡外 UI 测试补桩）。

## 6. 边界声明

归档执行逻辑、合并门禁、Outbox 重试策略、合同 schema、SDK 判定与文案（`terminal-delivery-closure.ts` / `contract-state-projection.ts`）均未改；13 条 readonly 零 diff、卡外测试零 diff；附加停工点「卡外测试大面积受影响」曾触发并按拍板方案 1 在 writable 内消解，五个卡面停工点未触发；五项事实边界保留，**P0 风险未宣称解除**。本报告不是合并批准。


## 追记（TASK-P1.37 · 2026-12-04，原文以上逐字保留）

> 本报告所述交付说明 `deliveryNote` 只注入 `TaskGraphPane`；任务图页签自 C.10c / C.18 起日常不可达（设计如此），故交付说明在 `archive_ok` 为 `true` / 缺失时日常不可见。TASK-P1.37 已在方案工作台中栏 `middleBanner` 新增只读交付说明（MERGED 且补偿横幅未显示时，文案原样取 SDK），`TaskGraphPane` 传参保持不动。交付判定语义与 SDK 未改。详见 [`p1-37-task-graph-tab-delivery-note.md`](./p1-37-task-graph-tab-delivery-note.md)。
