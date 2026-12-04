# TASK-P1.35 · `archive_ok` 修证未覆盖面（施工专项报告）

> 卡面：[`development-tasks-completed.md` §3.4dx](../specs/development-tasks-completed.md#task-p1.35)（立卡 P-435）。施工基线 official main `59cc41300b6cdc6fa026967c600b33923607265f`（相对立卡基线 `1a46f25e` 与全量测试基线 `b8f734a7` 仅 docs 变更）。操作者：由我执行。
>
> **交付锚点（P-437 完工回写补记）**：施工 PR [#581](https://github.com/he18718143986-design/IDE/pull/581)（head `4d02f541161259d6cee0a16bd02884c03bf5e212`）squash **`4675d6b6f6d79b63c5a32f1df092aaa6f7d69a36`** 于 2026-12-04 21:02:12（香港时间，UTC+8）合入 main（父提交 `955f3a9e7a3598f15124165811bb19e68e2e2b4e` / [#580](https://github.com/he18718143986-design/IDE/pull/580) P-436），卡状态 `COMPLETED`。CI：必需面 12 项全绿（三平台 Lint / Typecheck + Ubuntu / macOS Unit + Detect / Docs / Knowledge / Perf 均 SUCCESS，macOS 无排队无重跑）；Cursor Bugbot neutral 不挡；`mergeable_state=unstable` 仅由非必需 Windows Unit 存量失败导致——26 failed / 3790 passed / 36 skipped，与 main `955f3a9e` 同名作业（job 145032922258，26 failed / 3773 passed / 36 skipped）按「文件 › 用例全名」逐条比对 0 新增、0 消失，本卡新增 2 个测试文件 Windows 全过（12/12 + 5/5），按先例不挡。
>
> **诚实口径**：本报告只记录本卡四项未覆盖面的直读、定性、处置与测试证据；不宣称产品验收或端到端闭环已稳定，P0 风险未宣称解除，五项事实边界保留。施工 PR 合入与完工回写另出 docs PR，本报告不标 COMPLETED。

## §1 四项直读（P135-P1，main `59cc4130`）

| # | 面 | 代码路径与行号（直读） | 与卡面出入 |
|---|---|---|---|
| ① | DELIVERED 链路 | `src/lib/contract.schema.ts` L83-93 `lifecycleStateSchema` 无 `DELIVERED`；`src/lib/state/delivery-state.ts` L221-222 `case "DELIVERED"` 对真实合同不可达；`daemon/pipeline/sign-gc.ts` L128 `transitionMergedToDelivered`（L199 唯一产出 `status: "DELIVERED"`）在 `daemon/`、`src/` 无生产调用方，仅 `tests/unit/task-c15c-sign-gc-archive.test.ts` 调用；`src/lib/state/terminal-delivery-closure.ts` L38-43 `collapseDeliveredAlias`；`src/lib/state/journey-stage.ts` L225 只在 DELIVERED 时 `archived: true`；`daemon/state/presentation-projector.ts` L244 `journey_archived: journey.archived` | 无出入 |
| ② | 合并接口 `deliveryTerminal` | `daemon/pipeline/merger.ts` L1427 合入回执组装 `deliveryTerminal`；展示态由 `daemon/server.ts` L1381 `emitContractUpdate` → `publishPresentationState` 对 MERGED 注入 `readArchiveSignal`（`presentation-projector.ts` L306 起）得出；前端不读 `deliveryTerminal` | 无出入 |
| ③ | 补偿路径 | `merger.ts` L1539 `compensateMergeRecordsArchive`、L1613 `recoverAndCompensateMergeArchives`；`server.ts` L837 `runPersistenceSelfHealing`，归档自愈只在 startup 分支（L856 调用、L960 startup、L1060 interval 不跑归档自愈）；`records-archive.ts` L468 `DEFAULT_ARCHIVE_MAX_RETRIES = 10`、L630 `recoverAndCompensatePendingArchives`、L715 `pruneArchiveRetryQueue`。施工前 `compensateMergeRecordsArchive` 在 `daemon/`、`src/` 无生产调用方 | 无出入 |
| ④ | GET 旁路映射 | `daemon/http/contract-routes.ts` L106-116 `archive_ok_by_contract`（空映射不输出）；`src/lib/daemon-api.ts` L456 `listContracts` 只取 `body.contracts` | 无出入 |

## §2 逐项定性与处置（P135-P2，Q1～Q4 全默认）

| # | 定性 | 处置 | 测试锁定 |
|---|---|---|---|
| ① | 运行期不可达、非误报面、设计如此（H.2 方案 B）；真实 MERGED 合同 `journey_archived` 恒 `false`，属**少报非误报** | 不改代码（Q1 残留不删、Q2 `journey_archived` 不跟 `archive_ok`） | 是：枚举不含 DELIVERED；真实 MERGED + `archive_ok=true` 时 `journey_archived=false`、`delivery_state` 非 DELIVERED |
| ② | 合入回执、设计如此；与展示态同源（同一份 audit-manifest） | 不改合并接口 | 是：合入归档成功 / 失败两路，按 merger 同口径 `publicDeliveryCopy({ archive_ok: archive.ok })` 构造的 `delivery_complete` 与随后 `STATE_CHANGED.archive_ok` 一致；补偿回执与随后推送一致 |
| ③ | 真实缺口：运行期无补偿出路 | **Q3-A**：新增显式补偿接口 `POST /api/contracts/:id/compensate-archive` + 控制台「重新归档」入口，用户触发 | 是，见 §4 |
| ④ | 保留为 Daemon 只读对外字段，控制台不消费（经 STATE_CHANGED 不误报） | Q4 默认保留不消费，未改 | 未新增（GET 形状由 readonly 的 `contract-api` / `supervisor-draft-api` 测试原样锁定） |

## §3 实现（7 writable 内）

- `daemon/http/contract-routes.ts`：新增 `compensate-archive` 专用匹配（L523 起）。仅 POST（否则 405）；合同不存在 404；`lifecycle_state !== "MERGED"` → 409 `E_ARCHIVE_COMPENSATION_NOT_MERGED`；`readArchiveSignal === true` → 409 `E_ARCHIVE_ALREADY_CONFIRMED`；`=== undefined`（manifest 损坏/无法确认）→ 409 `E_ARCHIVE_SIGNAL_UNREADABLE`，三者均不调用补偿（失败关闭）。仅 `=== false` 时以 Outbox 待补偿任务（`getArchiveRetryTask`，若有）中的 `prototype_id` / `commit_sha` / `assertion_ids` 调用既有 `compensateMergeRecordsArchive`（只调用不改），随后 `server.emitContractUpdate(contract)` 重新投影广播，响应体回执 `ok` / `deliveryTerminal` / 重读后的 `archive_ok`。判定与补偿之间无 `await`（补偿同步落盘），同合同并发请求在单线程内串行，后到者读到 `true` 即 409，重复调用幂等。鉴权沿用 `server.ts` L6803 `/api/contracts` 统一 Bearer 鉴权（readonly，未改）。
- `src/lib/daemon-api.ts`：新增 `compensateContractArchive` 与 `CompensateArchiveResult`；409 抛 `DaemonApiError` 不吞。未新增列表函数（避开 P1.34 §3 停工陷阱）。
- `src/routes/index.tsx`：新增 `consoleArchiveCompensationVisible`（仅 MERGED 且权威 `archive_ok === false`）、`ArchiveCompensationBanner`（交付说明 + 其下方「重新归档」按钮）与 `handleArchiveCompensation`。点击只发请求，失败/`ok=false` 只显示白话错误；**不写 `presentationByContract`、不写 `contracts`**，交付态等 Daemon 推送收敛。`consoleMergedPreviewMount` 调用点数量未变。

## §4 测试证据（P135-P3）

- 新增 `tests/daemon/p1-35-archive-ok-uncovered-surfaces.test.ts`：12/12 通过——补偿成功收敛「已交付归档」并移除 Outbox 任务、沿用任务 `commit_sha`；补偿再次失败仍 `archive_ok=false` 不误报；非 MERGED / 已归档 / manifest 损坏 → 409 且不补偿、不广播、文件原样；重复调用幂等；404 / 405 / 401；`deliveryTerminal` 两路一致性；DELIVERED 锁定两条。补偿失败用 P0.16 同一手法（记录目录位置占成普通文件）模拟。
- 新增 `tests/ui/p1-35-console-archive-compensation.test.tsx`：5/5 通过——显示判据（false 显示、true/缺失/非 MERGED 不显示）；交付说明在按钮之前；进行中禁用、失败只报错不改交付说明；API 路径与方法、409 抛错；接线断言（入口在 middleBanner 顶部、不挂任务图，处理函数不写本地交付态）。
- 回归与全量比对结果见施工 PR 描述（同机对 `b8f734a7` 基线逐条比对）。
- **测试边界如实标注**：`deliveryTerminal` 一致性的「合入」一路未经真实 `squashMerge` 端到端调用，而是以与 merger 相同的构造口径（`publicDeliveryCopy({ archive_ok: archive.ok })`）对真实归档结果断言；补偿一路为真实 HTTP 端到端。

## §5 偏离与挂账

1. **已批准偏离（Tina 拍板）**：卡面 b③ 写「控制台在交付说明处给出入口」，指任务图交付说明（`TaskGraphPane`）。因任务图页签在日常界面打不开、用户不可见，入口改放**方案工作台顶部**（中栏 `middleBanner` 首位，显示交付说明并在其正下方放「重新归档」）。任务图仍只接 `deliveryNote`，未改。
2. **转记挂账（不立卡）**：「任务图页签日常打不开」——与 P1.34 `deliveryNote` 只接入 `TaskGraphPane` 导致交付说明日常不可见同源；本卡入口横幅在 `archive_ok=false` 时顺带展示交付说明，但 `true` / 缺失时方案工作台仍不展示交付说明，未覆盖。
3. 无 Outbox 任务时（已被 `pruneArchiveRetryQueue` GC）补偿以 `commit_sha=null` 写交付摘要，与启动自愈缺省口径一致，如实记录。
4. lint：`src/routes/index.tsx` 新增 1 条 `react-refresh/only-export-components` warning（导出纯函数，与 P1.34 既有导出同类），0 error。
5. 未发现其他状态透传面同类问题；五个停工点均未触发。


## 追记（TASK-P1.37 · 2026-12-04，原文以上逐字保留）

> §5 第 2 条「`true` / 缺失时方案工作台仍不展示交付说明，未覆盖」已由 TASK-P1.37 覆盖：方案工作台中栏 `middleBanner` 在补偿横幅之后新增只读交付说明，与本卡补偿横幅互斥（`archive_ok === false` 仍由补偿横幅展示交付说明）。补偿入口、判据与处理函数未改。详见 [`p1-37-task-graph-tab-delivery-note.md`](./p1-37-task-graph-tab-delivery-note.md)。
