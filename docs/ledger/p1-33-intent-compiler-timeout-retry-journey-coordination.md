# TASK-P1.33 专项报告：意图编译超时就地重试与旅程协同修证

> **卡位**：[`TASK-P1.33`](../specs/development-tasks-active.md#task-p1.33)（立卡 P-425 · [#565](https://github.com/he18718143986-design/IDE/pull/565) squash `8b4c31e6af30e49df1da5d50ab805f33a709213c`）。
> **施工基线**：official main `8b4c31e6af30e49df1da5d50ab805f33a709213c`。施工分支 `feat/p1.33-timeout-retry-journey`。操作者：由我执行。
> **来源**：TASK-P1.32 评估报告 [`p1-32-intent-compiler-timeout-recovery-assessment.md`](./p1-32-intent-compiler-timeout-recovery-assessment.md) §3.2 / §3.3 / §4.2；P-419 试玩（`elapsed_ms=30005`，`stage=model` / `detail=timeout`，同 T1 无法恢复）。
> **施工记录（如实）**：本卡首轮本地施工成果随临时沙箱回收而丢失，未推远端、未形成 PR，其测试结果作废、不作验证依据；本报告所列全部改动与测试均为在 `8b4c31e6` 上**重新施工、重新运行**的结果，施工中途已按纪律推 WIP 分支留存。

## 1. 范围与方向编号

- 范围＝评估报告**方向二（§4.2）全量**：同 T1 就地重试入口、journey 协同触发、超时失败可观测。
- **继续挂账（不入本卡）**：方向一（Client 层超时微重试）、方向三（30s 阈值动态化 / 放宽）、方向四（评测纪律文档）。卡面排除语中「动态化属方向一」按报告原文应为方向三，立卡时已修正编号，排除意图不变。
- Q1 按默认执行：**不加自动定时重试**，只做显式重试入口 + journey 协同触发。

## 2. 交付落点（P133-P1 ～ P133-P3）

### 2.1 P133-P1 同 T1 就地重试（`compile-loop.ts` / `host.ts` / `server.ts`）

- `IntentCompileLoop.retryPending({ turnId? })`：守卫顺序 `disposed` → 游标后无未消费批次（`no_pending`）→ 冻结（`frozen`）→ 上次非失败（`not_failed`，即 `lastStatus !== "rejected"`）→ 指定 turn 不在未消费批次（`turn_not_pending`）。通过后复用既有 `kick()` 重跑**同一批**：不新增 `pendingTurnIds`、不调 `commitUserTurn`、不推进游标；成功后游标推进仍走既有 `handleMerge` 成功分支（代码未改）。重试走同一 `budget.runModelCall`（预算熔断语义不变）。
- 并发：`kick()` 设置 `inFlight` 后立即在 `runOnce` 中把 `lastStatus` 置为 `running`，因此在途时再次重试按守卫返回 `not_failed`，**不并发调用模型**（单测实证）。`retryPending` 内另保留「`inFlight` 时只置 `rerunAfter` 返回 `queued`」的防御分支；按源码推断该分支在当前状态机下不可达（`rejected` 与 `inFlight` 不同时成立），如实记录，未专门构造测试。
- `IntentCompilerHost.retryPending()` / `getCompilerStatus()`：透传，不改 `commitUserTurn`。
- `POST /api/supervisor/intent/retry`：Bearer 鉴权；返回 `{ accepted, reason, status }`（受理≠成功，结果经状态接口读取）；宿主未创建时 `no_pending`，**不为此新建宿主**。

### 2.2 P133-P2 旅程协同（`server.ts` `handleSupervisorJourney`）

- 仅在 `registeredTurn === true` 分支新增 `else` 调用 `retryIntentCompileForJourneyTurn(rawTurnId)`：宿主存在且该 turn 仍在未消费批次、上次失败、未冻结时触发同批重试；任何异常吞掉不挡旅程主路径（ADR-0014）。
- **未改**：`orchestrateJourney` 调用顺序、草案生成、`/api/supervisor/journey` 请求 / 响应结构与分流结果；编译成功**不**作为草案签发门禁；编译器输出不回流右栏。`registeredTurn` 防重复 commit 机制保留。
- 函数级 readonly 核对：`handleSchemeTurnRegister`、`registeredTurnMatches` 与 main 逐字节一致（零 diff）。

### 2.3 P133-P3 超时失败可观测（`compile-loop.ts` / `compiler-banners.ts` / `CompilerStatusBanner.tsx` / `daemon-api.ts` / `routes/index.tsx` / `server.ts`）

- 编译循环保存 `lastFailure { stage, detail, timeout, at }`（超时＝`stage=model && detail=timeout`），成功后清空；全部横幅下发统一经 `setBanner` 记录当前文案（下发时机与内容除下条外不变）。
- `noteFailure` 未满 3 次**不再 `onBanner(null)` 静默清空**：超时下发 `TIMEOUT_RETRY_BANNER_TEXT`，其它可重试失败下发 `RETRYABLE_FAILURE_BANNER_TEXT`（均含「重试」指引）；满 3 次仍为 `FAILURE_BANNER_TEXT`（语义不变）。
- `GET /api/supervisor/intent/status`：只读、无副作用、Bearer 鉴权；返回 `host_ready / status / failure_count / last_failure / pending_turns / in_flight / retry_available / banner`；宿主未创建时返回空闲态且**不新建宿主**。`scheme-midpane` 投影形状未改。
- 前端：`daemon-api.ts` 新增 `fetchIntentCompilerStatus` / `retryIntentCompile`；`CompilerStatusBanner` 新增可选 `onRetry` / `retrying`（不传时渲染与原组件一致，`intent-compiler-offline.test.tsx` 未改仍通过）；`routes/index.tsx` 在中栏 `middleBanner` 挂载横幅，`retry_available` 时显示重试按钮。

## 3. 设计取舍与偏离（如实）

- **前端刷新方式与卡面措辞不同**：卡面写「随既有中栏轮询刷新」，直读 `routes/index.tsx` 发现中栏台账投影**并无既有轮询**（仅在登记原话后调用一次 `refreshSchemeFromLedger`）。且 `src/tests/setup.ts` 的 TASK-CI.3 未桩请求哨兵为严格态，若首屏挂载即拉取新接口，将使 9 个挂载 `routes/index` 的 UI 测试（均不在本卡 writable）判红，触发停工点 4。故采用：**仅在本次说话登记成功后（及点重试后）短轮询**状态（首读延迟 1.5s，越过 1.2s 防抖；间隔 2s；单轮至多 25 次，覆盖 30s 超时余量），编译结束（成功 / 失败 / 无待编译）即停；成功后顺带刷新中栏台账投影。**首屏不主动拉取**：页面刷新后若存在失败态，需等下一句话或其它触发才显示横幅（未覆盖面，见 §5）。
- 30s 常量 `COMPILER_MODEL_TIMEOUT_MS`、`callModel` 超时逻辑、`openai-compiler-client.ts`、P1.23 微重试条件均未改。

## 4. 测试实证（本轮重新运行）

| 命令别名 | 范围 | 结果 |
| :-- | :-- | :-- |
| timeout-retry-focused | `tests/unit/compile-loop.test.ts`（既有 3 + 新增 9）、`tests/integration/intent-compiler-timeout-recovery.test.ts`（新增 3）、`tests/ui/compiler-status-banner-retry.test.tsx`（新增 5） | 20/20 通过（新增 17 例） |
| compiler-journey-regression | `p1-23-intent-compiler-robustness`（10）、`intent-compiler-journey-wiring`（2）、`dispute-seal-turn-register`（4）、`intent-compiler-offline`（3）、`golden-slice`（1） | 20/20 通过（五文件均未改） |
| typecheck | `npx tsc --noEmit` | 通过 |
| lint | 改动 10 个代码 / 测试文件 `eslint` | 0 error；5 条 warning 均为 `routes/index.tsx` 存量（main 同文件同类 warning 存在），非本卡引入 |
| unit-all | `npm test` | 见 PR 描述（以 CI 为准） |

- 变异核对：临时去掉 journey 协同调用后，P133-P2 集成用例失败（模型调用次数停在 1）；恢复后通过。说明该用例确实约束协同行为。
- P133-P4 映射：重试不重复登记（用户回合条数 / `turn_id` / `seq` 不变）、成功推进游标并写出方案账本、在途不并发、no-op 三态（无 pending / 已成功 / 冻结）及 `not_failed` / `turn_not_pending`、二次 journey 触发重编译且响应键集合与分流结果同首次成功对照一致、首次成功路径 `modelCalls=1`、满 3 次横幅不变、30s 常量断言、前端超时文案与重试按钮。

## 5. 未覆盖面与挂账

- 失败态**不持久化**：Daemon 重启后 `lastFailure` 与未消费批次均不保留（宿主内存态），重启后同 T1 仍需新的一句话触发编译。按卡面 non_goals 如实记录。
- 首屏不主动拉取编译状态（§3 原因）；若要首屏可见，需把状态并入既有推送通道或补齐相关 UI 测试离线桩，属卡外文件，另卡处理。
- `retryPending` 的 `queued` 分支按源码推断不可达，未专门测试。
- 方向一 / 方向三 / 方向四继续挂账；`P113-P1-不变量原因`、`finish()` journal 待设计等既有挂账不受影响。
- 未做真实模型 / 真实试玩复测；本卡验证全部基于桩模型的单元 / 集成 / UI 测试。

## 6. 边界声明

30s 阈值未改、微重试范围未改、回合登记对外契约未改（`/api/supervisor/turns`、`handleSchemeTurnRegister`、`registeredTurnMatches` 零 diff）、旅程分流对外契约未改；五项事实边界保留，**P0 风险未宣称解除**。本报告不是合并批准。
