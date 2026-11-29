# TASK-P1.13 评估报告：P-379 试玩五条新缺口与 B 线并入项

> **报告元信息**
> - **任务编号**：`TASK-P1.13`（估算 M · 优先级 P1 · 纯评估型 · 立卡 P-380 / [#501](https://github.com/he18718143986-design/IDE/pull/501) squash `58af15ae5e8dfb77cb2f0c9f72551b984f8bedda`）
> - **授权**：Tina t1474u 点名开工评估。本 PR 只交付评估报告与 ledger 登记行；**不改产品代码、不翻转卡面状态、不改索引 / changelog / 版本头 / Sprint**。完工回写另出 docs PR。发现的缺口如实记录，**修证另立卡，本卡不自行立卡**。
> - **评估范围扩展（t1474u 开工指令覆盖立卡卡面 non_goals）**：B 线三条新缺口与原五条一并定性、同一套三分类；关停路径与 P113-P2 折合，不重复计为两条缺陷。
> - **基线主线**：`58af15ae5e8dfb77cb2f0c9f72551b984f8bedda`（P-380 立卡合入后的 main；父提交 `02f4d2be56643c994c3158928a4a87954380e635`）
> - **操作者**：由我执行
> - **评估时间**：2026-11-30，时间均标注 Asia/Hong_Kong（UTC+8）
> - **诚实口径（逐字保留）**：**本卡只评估不施工；不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除**。五项事实边界、`DES-P18-01/02`、P1.11 残余维持挂账，本评估未将其改判。源码审计与现场复现 / 实跑证据分级标注；推断标 `ai_inferred`。

---

## 1. 评估方法与现场纪律

评估按卡面顺序进行：先「多模块冻结后走不通」与「关停接口 404」，再「冻结后界面仍显示未冻结」，最后查证「批准 409」与「规划编号 vs 开工编号」是否设计如此；随后把 B 线三条并入同一报告。

- **源码审计**：在当前 main `58af15ae5e8dfb77cb2f0c9f72551b984f8bedda` 上直读相关生产路径（资格表、冻结写入、中栏投影、批准状态机、合同绑定、关停路由、编排器影子开关与 Nonce 签发）。
- **现场取证**：只读使用留存试玩项目 A（多模块缺口现场）。允许只读 HTTP，但禁止写入台账 / 方案 / 合同，禁止停止、重启或清理 Daemon。
- **未做的事**：未打开浏览器看成品；未再 POST `ensure-minimal` / `decompose` / `freeze` / `shutdown`（后三者会改状态或关掉留存进程）；未消耗新的模型额度；未把 `.stagent/` 或密钥拷离本机。

### 1.1 现场指纹（2026-11-30 04:58 Asia/Hong_Kong 起核）

机器：Tina 的 Mac（machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`）。

| 对象 | 核验结果 | 本评估是否改动 |
| :--- | :--- | :--- |
| 项目 A 目录 `/Users/tina/Downloads/stagent-p112-playtest-20261130` | 仍在 | 只读查看方案 / 台账 / 合同 / 日志；**未改这些文件** |
| Daemon 3002 pid **17859** | 仍在听 `127.0.0.1:3002`，打开的是项目 A，源码 worktree `/private/tmp/ide-worktrees/p112-playtest-20261130` | 只发了 `GET /health`、`GET /api/status`（均 200）。这两次请求在 `daemon.jsonl` 追加了 L30–L31（`2026-11-29T20:58:19.146Z` / `20:58:19.164Z`，即 2026-11-30 **04:58:19** Asia/Hong_Kong）。**台账、方案快照、合同未被改写** |
| Daemon 3001 pid **46636** | 仍在听 3001；进程打开的是 `/Users/tina/Downloads/stagent-j45-key-playtest`（不是项目 A） | 未探测、未停止 |
| Daemon 3003 pid **28192** | 仍在听 3003，打开的是项目 B `/Users/tina/Downloads/stagent-p112-playtest-20261130-b` | 未探测、未停止 |
| Daemon 3004 | 无监听（B 线结束后已停） | 未再启动 |
| B 线目录 `/Users/tina/Downloads/stagent-p113-nonce-baseline-20261130` | 仍在 | 只作只读对照引用，未改 |

B 线实证本身发生在 2026-11-30 约 04:46 Asia/Hong_Kong，源码当时为 `02f4d2be56643c994c3158928a4a87954380e635`。本评估核过：P1.11 影子开关与 Nonce 签发相关生产代码在 `02f4d2be` → `58af15ae` 之间无产品代码变更（P-380 为纯 docs 立卡）。

---

## 2. 逐条定性

每条先给结论，再给证据。证据分级：**源码审计** / **现场复现** / **实跑**（B 线专门实证）。推断标 `ai_inferred`。

### 2.1 P113-P1 多模块方案冻结后精简基线走不通、且没有出路

**总判断：真缺陷（建议修证）。** 要拆成两层，避免把「资格表故意拒绝多模块」误写成缺陷。

#### （a）精简架构基线拒绝多模块——设计如此

**源码审计**：`assessMinimalReadyPabEligibility`（`daemon/supervisor/pab/minimal-ready-pab.ts` L49–L91）规定：方案必须已密封、`size_hint === "standard"`、**`user_visible` 模块恰好 1 个且 `scheme.modules.length === 1`**、流程不跨模块、模块 `kind === "new"`。模块多于一个时，返回 `E_PAB_NOT_READY`，白话是「这个需求涉及多个模块，不能用精简架构基线。」（L71–L73）。这是资格表的明确设计，不是漏判。

官方生成可用 `ReadyPabView` 的入口只有 `POST /api/project/architecture-baseline/ensure-minimal`；`POST /api/project/plan/decompose` 经 `resolvePabForDecompose` → `ensureMinimalReadyPab` → 同一张资格表（`minimal-ready-pab.ts` L203–L222、L142–L149）。未见完整 PAB 的官方写入 / 生成 API（既有 `GET/POST /api/baseline` 是参考基线扫描 / 认可，不是分解器要的 `ReadyPabView`）。路由表未见 `unfreeze`。

`loadSealedLedgerSchemeForMinimalPab`（同文件 L99–L111）在「已有匹配的冻结快照」或「台账 `draft.frozen === true`」时，会把送去资格表的方案标成 `frozen: true`。因此项目 A 台账里 `draft.frozen` 仍为 `false`，**并不是**精简基线 422 的原因；原因是模块数。

#### （b）冻结之后没有完整基线、也没有解冻或可走通的改方案出路——真缺陷（影响主流程可用性）

**现场复现（项目 A，只读既有产物 + 既有日志）**：

1. 用户原话要做一个饮水打卡页，「刷新后杯数还在」。编译器把「本地存储」写成了第二个模块。台账 `active.json`（`updated_at` `2026-11-29T19:56:15.249Z`，即 2026-11-30 **03:56:15** Asia/Hong_Kong）里：`draft.frozen = false`，模块两个——`ITEM-2`「今日饮水打卡页」（用户可见）、`ITEM-3`「本地存储」（用户不可见）。
2. `POST /api/supervisor/scheme/freeze` 在 `2026-11-29T19:58:33.241Z`（**03:58:33** Asia/Hong_Kong）返回 **201**。快照 `scheme-plan-mx29hxxi-a7j07k2o.json`：`status = FROZEN`，`scheme.modules` 仍是这两个模块，内嵌 `scheme.frozen` 仍为 `false`。
3. 紧接着 `POST /api/project/plan/decompose` 在 **03:58:48** Asia/Hong_Kong 返回 **422**；`GET /api/project/plan` 为 **404**。
4. 用户在冻结后说「本地存储不用单独做成一个模块，就放在打卡页里」。意图编译器在 **04:00:10** Asia/Hong_Kong 记了 `compiler_failure` / `E_PATCH_POST_INVARIANT`。台账 `updated_at` 仍停在冻结前，内容未变，模块仍是两个。
5. `POST /api/project/architecture-baseline/ensure-minimal` 在 **04:02:30** Asia/Hong_Kong 返回 **422**。本评估**没有**再发该 POST，故响应体未在本轮重新取到；P-379 台账已记为 `E_PAB_NOT_READY`。与当前资格表（两个模块）一致。响应体 code 在本轮日志里没有落盘，**按源码与既有台账对应，标 `ai_inferred`**。
6. 项目 A 两份合同仍是 `lifecycle_state = DRAFT` / `approval.status = DRAFT`，没有走到确认开工。

**关于 follow-up 的 `E_PATCH_POST_INVARIANT`（待查证其原因，不把它直接等同于冻结闸门）**：

**源码审计**：冻结闸门 `stageFreezeGate` / `failIfFrozen`（`src/lib/journey/scheme-patch-engine.ts` L368–L369、L1706–L1707）读的是 `state.draft.frozen`。官方冻结后项目 A 的该字段仍是 `false`，因此**不会**走 `E_PATCH_FROZEN`。现场出现的是补丁后审计失败码 `E_PATCH_POST_INVARIANT`（同文件 L1680–L1685）。日志没有保存被拒补丁的 journal，无法在本轮判定是「删模块仍被流程引用」这类内容不变量，还是别的原因。故：**冻结后改方案确实失败了（现场）；具体不变量原因待查证；不能写成「冻结闸门已生效」。**

**结论**：资格表拒绝多模块是设计如此；但官方链在「已经冻结、精简基线不够格」之后，既没有完整基线入口，也没有官方解冻，现场一次改方案也没有成功。真实用户若一开口就是多模块（或编译器推断出第二模块），会停在「已冻结、不能分解」。这是建议优先修证的可用性缺口。

---

### 2.2 P113-P2 / B 线关停路径：`POST /api/shutdown` vs `POST /api/daemon/shutdown`（折合为一条）

**总判断：设计如此（不是产品关停口缺失）。** 404 来自调用方写了不存在的路径。与 B 线观察到的 404 同源，不重复计缺陷。

**源码审计**：

- 官方关停口只有 `POST /api/shutdown`（`daemon/server.ts` L6570–L6582）：鉴权后立即 200 `{"status":"shutting_down"}`，再 `setImmediate` 调用 `stop()`。
- 不存在 `POST /api/daemon/shutdown`。未命中的 API 走统一 404（同文件 L6591–L6594）。
- 官方调用方 `daemon/core/open-workspace.ts` L72 使用的是正确路径 `/api/shutdown`。`bin/stagent.ts` 在 SIGINT / SIGTERM 上调用 `daemon.stop()`，不经过错误路径。产品代码与测试中未见 `/api/daemon/shutdown`。
- 健康口是 `GET /health` 与 `GET /api/status`（本评估对 3002 各打了一次，均 200）。`GET /api/health` 同样不在路由表（台账 L117 已注记，不单列为第五条原缺口）。

**现场 / 实跑**：

- P-379 试玩：第一次关停曾得到 `{"status":"shutting_down"}`（说明官方口可用）；第二次对项目 B 误发 `POST /api/daemon/shutdown`，得到 HTTP 404，随后改用 SIGTERM 成功停掉当时的 pid 26259。
- B 线专门实证曾对 3004 误发同一错误路径，同样 404。本评估未向留存 Daemon 发送任何 shutdown（避免关掉现场）。

**结论**：产品关停口存在且官方调用方路径正确。试玩里的「正常关停 404」是探针对错了路径，不是主流程关停不可用。不必按产品缺陷立修证卡。若希望减少以后误探，可在操作说明里写明官方口（属文档约定，不是本卡修证范围）。

---

### 2.3 P113-P4 冻结成功后 midpane / ledger 仍显示 `frozen: false`

**总判断：UI 误报（与 P1.7 同类的投影不一致），建议修证。**

**源码审计**：

- `POST /api/supervisor/scheme/freeze`（`daemon/server.ts` `handleSchemeSnapshot`，写入在 L2712–L2739）只调用 `writeSchemeSnapshot` 写快照文件，**不写** `ledger.state.draft.frozen`。
- `writeSchemeSnapshot`（`daemon/pipeline/scheme-snapshot-store.ts` L869–L948）把快照 `status` 设为 `"FROZEN"`，但 `scheme` 字段原样拷贝传入草案，不会把 `scheme.frozen` 改成 `true`，也不会回写台账。
- `projectSchemeMidpane`（`daemon/supervisor/intent-compiler/scheme-midpane-projection.ts` L146、L217）把中栏的 `frozen` 设为 `draft.frozen === true`。`GET /api/supervisor/scheme-midpane` 投影此函数。因此中栏忠实地反映台账旗标，而不是快照的 `status=FROZEN`。
- 同一次会话里，确认方案成功后 UI 会 `setSchemeDraft(frozen)`（`src/routes/index.tsx` L1634–L1638）；`schemeDraftFromMidpane`（`src/lib/journey/scheme-draft.ts` L177–L179）在 `previous.frozen === true` 时**不**用中栏结果覆盖。所以同一会话的界面可能仍显示已冻结。刷新或重开后，中栏若仍是 `frozen: false`，界面就会跟台账走，显示未冻结。`handleProjectMapConfirmStart`（`src/routes/index.tsx` L1771）还要求 `schemeDraft.frozen` 为真才继续——刷新后可能点不了确认开工。后一点未做浏览器复测，标 `ai_inferred`。

**现场复现**：项目 A 冻结 201 已成功，快照 `status=FROZEN`（**03:58:33** Asia/Hong_Kong）；台账 `draft.frozen` 仍为 `false`，`updated_at` 仍停在冻结前的 **03:56:15** Asia/Hong_Kong；快照内嵌的 `scheme.frozen` 也是 `false`。P-379 台账 L37 / L113 已记录 midpane 仍报 `frozen: false`。这与源码读法一致。

**结论**：权威「已冻结」在快照 `status=FROZEN`；用户和中栏看到的旗标来自从未被冻结路由更新的台账字段。属于投影不一致，与 P1.7「权威状态与界面不是同一源头」同类。它还削弱了冻结闸门（见 2.1：`E_PATCH_FROZEN` 不会在官方冻结后自动生效）。

---

### 2.4 P113-P3「自动开工后再点批准 409」

**总判断：真缺陷在官方确认开工 UI 的重复批准；409 状态机本身是设计如此。建议修证 UI 路径。**

**源码审计（先查是否设计如此）**：

- `ContractOrchestrator.admit` 在 `AUTO_APPROVED` 分支里已经调用 `this.approve(...)`（`daemon/pipeline/orchestrator.ts` L774–L801），合同会离开 `PENDING_APPROVAL`。
- 随后的 `approve`（同文件 L554–L574）若当前状态不是 `PENDING_APPROVAL`，抛 `E_INVALID_STATE_TRANSITION`。HTTP 批准口据此返回 409。这是为了防止重复建工作树，**状态机拒绝第二次批准是设计如此**。
- 但官方地图「确认开工」`handleProjectMapConfirmStart`（`src/routes/index.tsx` L1850–L1871）在 `createContractWithAdmission` 之后**无条件**再调 `approveContract`，没有先看是不是已经 `AUTO_APPROVED`。同一文件另一条授权路径（约 L2218–L2223）则会先判断 `lifecycle_state === "PENDING_APPROVAL"` 才批准。两条路径不一致。

**现场 / 既有试玩**：P-379 项目 B 合同 `contract_1795982782771_ugxyf`：`createContract` 201 后已是 `lifecycle_state=EXECUTING`、`approval.status=APPROVED`（`AUTO_APPROVED`）；再走官方 `approve` 得到 HTTP **409** `E_INVALID_STATE_TRANSITION`。本轮未再对项目 B 发批准请求（避免改留存现场）。未见 abort 被这次 409 触发（与 P-379 口径一致）。

**结论**：409 本身不是状态机写错；该修的是官方确认开工在自动批准之后仍再点一次批准。建议修证项。

---

### 2.5 P113-P3「合同绑定存规划编号而不是开工编号」

**总判断：设计如此（J.55 已锁定）。不是缺陷。**

**源码审计（先查是否设计如此）**：

- 规划确认编号由 `newSchemePlanConfirmationId()` 生成（`scheme-plan-…`），开工编号由 `newSchemeStartConfirmationId()` 生成（`scheme-start-…`）。冻结快照文件名用规划编号。
- 创建合同时请求带的是开工编号。`resolveSchemeSnapshotForConfirmation`（`daemon/http/contract-routes.ts` L71–L87）先按该 id 读文件，读不到再按 `scheme_id + scheme_revision` 找已冻结快照（这正是 J.55 的查找路径）。
- 找到后，`schemeBindingFromSnapshot`（`daemon/pipeline/scheme-snapshot-store.ts` L741–L759）写入的 `confirmation_id` 是**快照自己的** `snapshot.confirmation_id`（规划编号），外加 `snapshot_digest` / `plan_digest`。创建路由 L185–L191 如此调用。

**设计依据**：J.55 卡面与验收（`development-tasks-completed.md` 中 J.55 条目）写明：开工编号只作开工自己的幂等键；`scheme_binding` 必须指向找到的那份冻结快照的规划编号与 digest，**不得写开工编号**。J.55 真钥匙复测（`docs/ledger/j55-key-retest.md`）与 P-379 项目 B（规划 id `scheme-plan-mx29qo8n-i8t55f8w`，开工 id `scheme-start-mx29s083-zyoj53ak`，binding 写规划 id）都符合这一设计。

ADR-0015 锁定的是「合同作为交付单位」以及「确认方案」与「确认开工」两次点击的分工，并不要求 binding 存开工编号。存储值与请求里发出的 `scheme-start-…` 不一致，是 J.55 有意为之，以便批准仍能按规划快照校验。

**结论**：设计如此。不建议按缺陷立修证卡。

---

### 2.6 B 线并入：影子基线开关未接到生产执行路径

**总判断：真缺陷（建议修证）。** 与 P1.9 自愈「只导出未接线」同型：机制在，生产调用没把开关打开。不改变「P1.11 残余维持挂账」的既有口径，本条是对该残余的一次实跑定性。

**源码审计**：`executeBaselineRerun`（`daemon/guard/test-integrity.ts` L699–L711、L746 起）把 `useShadowWorktree` 当作**可选**参数；只有显式为真时才建 `.stagent/tmp/shadow-baselines/` 下的临时影子工作树，失败时 `E_TEST_BASELINE_UNAVAILABLE` fail-closed。编排器生产调用（`daemon/pipeline/orchestrator.ts` L1332–L1338）在改动已有测试、需要重跑时调用该函数，**没有传入** `useShadowWorktree: true`。默认走原位执行。P1.11 测试会显式传这个开关，所以单测绿不能证明官方路径已接线。

**实跑（B 线，2026-11-30，源码 `02f4d2be`，隔离仓库 `/tmp/p113-shadow-repo`）**：

- 打开影子开关调用生产函数：重跑触发且通过；期间可见临时影子工作树；结束后销毁、无残留；故意让影子创建失败时返回 `E_TEST_BASELINE_UNAVAILABLE`，同样无残留。
- 官方调用形态（不传开关）：重跑会触发，但走原位执行，不出现影子工作树。与编排器源码一致。
- **未练到**：官方派工去改已有测试（未授权为此再耗模型额度）。

**结论**：P1.11 交付的影子机制存在且在手动打开开关时行为正确；官方执行路径没有把开关接上。建议修证。

---

### 2.7 B 线并入：官方路径不签发 Nonce、Daemon 无 HTTP 消费探口

**总判断：拆成两层——绿场不签发是设计如此；没有 HTTP 消费探口若要做官方验收口则属待设计，不是功能失效。**

**源码审计**：编排器只在 `current.worker_spec.control_mode === "SANDBOX_ENFORCED"` 时调用 `generateNonce`（`daemon/pipeline/orchestrator.ts` L1897–L1908、L2061–L2072）。内置绿场适配器登记为 `GATEWAY_ENFORCED`，因此「从零做一个小网页」的官方路径本来就不会签发 Nonce。`verifyAndConsume` 是库函数，供沙箱见证路径使用；Daemon 路由表没有 Nonce 签发或消费的 HTTP 探口。

**实跑（B 线，手动调用生产模块，非官方 `SANDBOX_ENFORCED` 派工）**：新目录 `/Users/tina/Downloads/stagent-p113-nonce-baseline-20261130`，Daemon 3004，源码 `02f4d2be`。生产模块签发两枚 Nonce，落到 `.stagent/security/nonces/`。pid 42421 结束后重启为 42960：未消费的仍可消费；已消费的重放被 `E_NONCE_ALREADY_CONSUMED` 拒绝。说明 P1.9 落盘恢复机制在手动调用下有效。

**未练到**：官方 `SANDBOX_ENFORCED` 派工签发（绿场不走此档，本轮也没有新的模型额度授权）。

**结论**：

- 「官方绿场路径不签发 Nonce」是当前控制档设计如此，不能靠常规试玩覆盖；要实证须走会签发的沙箱派工（需模型额度授权）。
- 「没有 HTTP 消费探口」不否定库函数与落盘机制；它不是主流程故障。若产品希望提供官方验收 / 运维探口，列为待设计项，另议是否立卡。

---

## 3. 三分类汇总

### 3.1 建议修证项（本卡不立卡，待 Tina 点名）

| 编号 | 缺口 | 定性 | 证据 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| P113-P1 | 多模块（或不满足精简资格）方案冻结后，没有完整基线、也没有官方解冻 / 可走通的改方案出路，官方链停在不能分解 | 真缺陷（可用性） | 源码审计 + 项目 A 现场（freeze 201，decompose / ensure-minimal 422，改方案 `E_PATCH_POST_INVARIANT`） | 精简资格表拒绝多模块本身是设计如此，见 3.2。建议修的是「冻结后怎么继续」 |
| P113-P4 | 冻结成功后台账 / 中栏仍 `frozen: false` | UI 误报（P1.7 同类投影） | 源码审计 + 项目 A 现场快照 `FROZEN` vs 台账未更新 | 冻结路由不写 `draft.frozen`；中栏只投影该字段。连带使 `E_PATCH_FROZEN` 在官方冻结后不生效 |
| P113-P3-批准 | 确认开工在 `AUTO_APPROVED` 后仍调用 `approve`，打到 409 | 真缺陷（UI 重复批准） | 源码审计 + P-379 项目 B 现场 409 | 状态机拒绝第二次批准是设计如此；应修的是 `handleProjectMapConfirmStart` 无条件再批准（对照同文件已有「仅 PENDING_APPROVAL 才批准」的路径） |
| P113-B-影子 | P1.11 影子基线未接入编排器生产调用 | 真缺陷（只导出未接线） | 源码审计 + B 线实跑（开开关通过，官方形态原位） | 官方派工改已有测试仍未练到 |

### 3.2 设计如此项

| 编号 | 事项 | 依据 |
| :--- | :--- | :--- |
| P113-P1-资格表 | 精简 PAB 要求恰好一个模块，多模块返回 `E_PAB_NOT_READY` | `assessMinimalReadyPabEligibility` 明文规则 |
| P113-P2 / B-关停 | 官方关停口是 `POST /api/shutdown`；`/api/daemon/shutdown` 不存在，未命中即 404 | 路由表 + `open-workspace.ts` 走正确路径；试玩 / B 线 404 为探针对错路径 |
| P113-P3-绑定 | `scheme_binding.confirmation_id` 存规划编号，不存开工编号 | J.55 DoD、查找路径与复测；`schemeBindingFromSnapshot` 写快照自身 id |
| P113-B-Nonce 签发条件 | 仅 `SANDBOX_ENFORCED` 派工签发 Nonce；绿场 `GATEWAY_ENFORCED` 不签发 | 编排器条件分支；B 线机制在手动调用下已通过 |

### 3.3 待设计项

| 编号 | 事项 | 说明 |
| :--- | :--- | :--- |
| P113-B-Nonce 探口 | Daemon 无 Nonce 签发 / 消费 HTTP 探口 | 不是落盘机制失效。若需要官方验收或运维探口，另议是否设计 |
| P113-P1-完整基线形态 | 多模块 / 超精简资格时，完整 PAB 或解冻 / 再冻结的产品形态尚未设计 | 本卡只指出「现在没有出路」，不预设修法（完整 PAB、解冻、或冻结前合并模块等） |
| P113-P1-不变量原因 | 项目 A 冻结后 follow-up 的 `E_PATCH_POST_INVARIANT` 具体审计失败原因 | 日志无补丁 journal；需另构场景才能钉死 |

---

## 4. 仍挂账（本评估未改判）

- 五项事实边界维持。
- `DES-P18-01` / `DES-P18-02` 维持挂账。
- P1.11 卡片内既有残余 / 待设计项维持挂账；本报告 2.6 只是把「生产未接线」从实跑上写清楚，不宣称 P1.11 残余已解除。
- **不宣称 P0 风险已解除。** 不宣称产品验收通过或端到端闭环。
- 合同 `MERGED`、端到端闭环走通一次的口径仍以既有试玩为准，本评估不扩大该口径。

---

## 5. 本 PR 未完成、留给后续的事

- **完工回写**（索引、卡面状态、changelog、版本头、Sprint）另出 docs PR，本 PR 不动这些文件。
- **不自行立修证卡**。建议修证项等 Tina 逐项点名或打包。
- B 线简报如需单独落盘，仍预占 P-381，等点名。
- 第一份试玩目录与 Daemon 3001 / 3002 / 3003 继续按指示保留；B 线目录保留，3004 保持已停止。
