# 2026-11-30 官方真实试玩台账（P1.9–P1.12 路径探测）

> **编号**：P-379（版本头第 363 条）。**P-285 未占用、不改号**。
> **日期**：2026-11-30（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 2026-11-30 明示授权新一轮官方真实试玩——新目录、最新 `main`，覆盖 (1) Nonce 落盘恢复、(2) Outbox 自愈、(3) 影子基线、(4) 跨 worktree 隔离。
> **基线**：试玩与本台账均以当时 `origin/main` **`f8609276a5ee16eac00c28f9e5994b8d450de812`**（P-378 / [#499](https://github.com/he18718143986-design/IDE/pull/499)，2026-11-29 合入）为源码 tip。本 PR 只追加 docs，不改产品代码。
> **诚实口径**：本轮是官方路径上的真实试玩与四项探测记录，**不宣称产品验收通过，不宣称端到端闭环**。J.16 已于 P-205 正式关闭，本轮不是为了完成 J.16。五项事实边界、`DES-P18-01/02`、P1.11 残余挂账维持，除非本轮实证另有结论（本轮没有把它们证伪或解除）。不立卡、不启动产品代码施工。CI.2 / D.1e / S.3 / 活发送 / §3.3 维持 Hold / DEFERRED。#344 与旧试玩目录不动。

## 1. 环境

| 项 | 事实 |
| --- | --- |
| 机器 | Tina 的 Mac（官方 Daemon / 试玩 / API **只在该机**运行） |
| 源码 worktree | `/private/tmp/ide-worktrees/p112-playtest-20261130`，SHA `f8609276a5ee16eac00c28f9e5994b8d450de812`（由 `/Users/tina/IDE` `git fetch` 后 `git worktree add` 自 `origin/main`）。**未**对 `/Users/tina/IDE` 做 pull/reset/checkout；该工作副本在 fetch 后仍为 `b893b1f`，保持原状。**未**在该机新克隆 IDE 仓。 |
| 密钥 | 仅符号链接源仓 `.tmp/deepseek.env`（指向已有 `/Users/tina/IDE/.tmp/deepseek.env`），**未**把密钥文件或 `.stagent/session-token` 拷离该机；本台账不写出口令或 token 内容。HTTP 鉴权只用 `Authorization: Bearer`。 |
| 旧试玩 | `/Users/tina/Downloads/stagent-j45-key-playtest` 与已 `MERGED` 合同 `contract_1795588309763_cy8zx`（P-323，2026-11-26）、PR #344 **全程未触碰**。旧 Daemon pid 46636 仍监听 `127.0.0.1:3001`，未关闭。 |
| 试玩项目 A（未走完） | `/Users/tina/Downloads/stagent-p112-playtest-20261130`（「每日饮水打卡」）。Daemon A pid **17859** 端口 **3002**，本轮结束时仍在运行，未关。 |
| 试玩项目 B（主路径） | `/Users/tina/Downloads/stagent-p112-playtest-20261130-b`（「点击计数器」）。新建目录，**未**复制旧试玩的 `.stagent`。 |
| Daemon B | 源码 worktree 内 `./node_modules/.bin/tsx bin/stagent.ts open <项目B> --port 3003 --no-browser`。初启 pid **23053**；图核销后官方关闭再启 pid **26259**；merge 后 SIGTERM 再启 pid **28192**。全程端口 **3003**，`health.repoRoot` = 项目 B，`version` 0.1.0，L1 已启用。进程 cwd 为源码 worktree；源码 worktree **无** `.stagent`。 |
| 隔离 worktree | `/private/tmp/p112b-isolation-wt2`：对项目 B `git worktree add --detach` 于 init 提交 `eccf44b`（不能用占用中的 `main` 分支名）。该 worktree **无** `.stagent`。 |
| UI | **未做浏览器「看成品」**。官方 HTTP 路径已覆盖能测到的四项探测；Daemon 日志提示未找到 `dist/public`，控制台回退 `http://localhost:5173`，未手动打开。 |

## 2. 官方路径纪要（项目 B）

意图走 ADR-0015：方案 → 计划/里程碑 → 一份合同单独确认开工。规划确认 id 为 `scheme-plan-…`，开工 id 为 `scheme-start-…`。未把规划 id 当作 `confirmation_id` 去「修复」查找。

实测顺序与结果（时间均为 Asia/Hong_Kong）：

1. 首条用户回合只发 turn，编译器产出 4 个 ops、1 个模块「计数器页面」、1 条验收（业主原话）。
2. 冻结 HTTP 成功。`snapshot_id=scheme-plan-mx29qo8n-i8t55f8w`，`digest=0fcecc3a992d5c80c4b5e85ea316c6957c1c58fab4fbb926858c0d7372ff9f79`，`idempotent=false`，`trust_tier=standard`。
3. `decompose` / 精简架构基线可用（单模块），`ok=true`。计划摘要 `plan_digest=8b26fb583f03e460cb4ac5503154f040559604a414bdd59c275daf5d9997c078`。
4. 确认开工：`scheme-start-mx29s083-zyoj53ak`。`createContract` HTTP **201**，合同 **`contract_1795982782771_ugxyf`** 直接进入 `lifecycle_state=EXECUTING`、`approval.status=APPROVED`（`AUTO_APPROVED`）。创建时间 `2026-11-29T20:06:22.771Z`（2026-11-30 04:06:22 Asia/Hong_Kong）。
5. `worker_spec.control_mode=GATEWAY_ENFORCED`（`adapter_id=stagent.builtin.ai-sdk`，`runtime_kind=MANAGED_TOOL_CALLING`）。
6. 观测到合同 `scheme_binding.confirmation_id` **写入的是规划 id** `scheme-plan-mx29qo8n-i8t55f8w`，不是开工 id `scheme-start-mx29s083-zyoj53ak`（`snapshot_digest` 与冻结 digest 一致）。这是实测，不是本轮去改产品。
7. 官方再调 `approve` → HTTP **409** `E_INVALID_STATE_TRANSITION`（已是 `EXECUTING`，期望 `PENDING_APPROVAL`）。**未**走 abort/补偿。后续从图与已签署合同继续。
8. 冻结后 midpane 仍报 `frozen: false`（`scheme_revision=1`）。与「冻结看的是 ledger.draft.frozen，不是 snapshot」的源码读法一致。
9. 建图 HTTP 成功：`graph_id=graph_1795982823462_9b2049d3`，4 个节点初始均为 `PENDING`（字段名是 `state` 不是 `status`）：n1 `src/**`、n2 `package.json`、n3 `index.html`、n4 `tests/**`。
10. `run-worker` HTTP **200**（约 46.8s）。工作区写出 `package.json`、`index.html`、`src/counter.js`、`src/main.js`、`tests/counter.test.mjs`。
11. 官方 `POST /api/graph/nodes/start` `{node_id}` 与 `POST /api/graph/verify` `{node_id}`（仅 COMMAND 节点，服务端收证）：n1–n4 全部 **ILLUMINATED**，图 `revision=9`，进度 4/4 = 100%。
12. 第一次官方关闭（证据文件返回 `{"status":"shutting_down"}`）后重开 Daemon B，pid **26259**，端口仍 3003。已签署且执行中的合同在重启后为 **`PENDING_RESUME`**。官方 `POST /api/contracts/contract_1795982782771_ugxyf/resume` body `{}` → HTTP **200**，回到 `EXECUTING`（`contract_revision` 仍为 1）。`health.activeContracts` 在 `PENDING_RESUME` 期间为空数组。
13. `POST /api/contracts/.../execute` HTTP **200**（约 5.0s）。合同 `AUDITED` / `APPROVED`；证据 **`evi_1795983049721_ri4at`**，`verdict.status=PASSED`，`can_merge=true`，`delivery_state=CANDIDATE_VERIFIED`，`verification_retry_count=0`。九条门禁命令全部 `exit 0`：`baseline-safety-writable-scope`、`baseline-safety-test-integrity`、`baseline-safety-secrets`、`baseline-rollback-auto`、`baseline-rollback-manual`、`baseline-rollback-no-live`、`baseline-path-exit-codes`、`baseline-path-mainline-regression`、`baseline-path-knowledge`。
14. `test_integrity`：`tests_modified=true`，`added_tests=["tests/counter.test.mjs"]`，`modified_existing_tests=[]`，`deleted_existing_tests=[]`，`baseline_rerun_triggered=false`（`baseline_rerun_passed=true` 同时出现，本轮**没有**观察到影子工作树被创建，不把该字段解释成「已重跑」）。
15. 官方 `POST /api/contracts/.../merge` body `{"evidence_id":"evi_1795983049721_ri4at","reviewer":"local-user"}` → HTTP **200**（约 0.2s）。`lifecycle_state=MERGED`，`commitSha=71b31be512a69a8b41767ea010546592954edfd4`，主题 `feat(1795982782771_ugxyf): 计数器网页`，`worktreeRemoved=true`，`nothingToMerge=false`，`recordsArchive.ok=true`（复制 `delivery-summary.json`、`audit-manifest.json`），`deliveryTerminal.delivery_complete=true`，方案 `B_MERGED_IS_TERMINAL`，展示态「已交付归档」。任务分支已不在分支列表中。项目 B `main` 现为 `71b31be`，工作区含上述产品文件。提交说明含合同/证据 trailer（本台账不转写签名值）。
16. 归档目录 `.stagent/records/contract_1795982782771_ugxyf/` 含 `audit-manifest.json`、`delivery-summary.json`、`design-note.json`、`obligations.json`。`audit-manifest.commit_sha` 与 merge 提交一致；manifest sha256 `73c5b2c22fe427166aadffcb461187c271c829367eaeb7ca1a426b41196b91dd`（488 bytes）。官方 merge 成功后 **未自然产生** Outbox 目录（符合 `recordsArchive.ok=true` 时不必入队）。

## 3. 项目 A 为何改用姊妹项目

项目 A「每日饮水打卡」在官方冻结后卡住，**不是**改 ledger 回避：

- 冻结成功：`scheme-plan-mx29hxxi-a7j07k2o`（digest 前缀 `33fd19a5…`），HTTP 201。
- 随后 `decompose` / `ensureMinimalReadyPab` 返回 HTTP **422** `E_PAB_NOT_READY`，用户可见句：「这个需求涉及多个模块，不能用精简架构基线。」（ITEM-2 今日饮水打卡页为 `user_said`，ITEM-3 本地存储为 `ai_inferred`）。未见本轮可走的「完整 PAB」官方 API。
- 冻结后 follow-up 回合出现 `compiler_failure` / `E_PATCH_POST_INVARIANT`；ledger 未变；未见官方 unfreeze API。官方聊天适配（只读 / Claude Code）本环境不可用。
- 一次非争议路径上的 journey 调用在项目 A 产生了 DRAFT 合同 `contract_1795982408463_jkdl2`（官方 UI 在非争议场景不应走这条）。该合同未继续。

因此新建姊妹项目 B 用单模块意图重走官方链。项目 A 与其 Daemon 保留原状，供对照隔离。

## 4. 四项探测

设计约束：只走官方路径与卡片已交付的生产钩子，不编造无关破坏。推断标 `ai_inferred`。宣称不超过实测。

### 4.1 Nonce 落盘恢复 — 结论：未触发（inconclusive）

- **设计**：P1.9 把 Witness Nonce 落到 `repoRoot` 绑定的 `.stagent/security/nonces`，并在冷启动恢复。官方路径在 execute / 重启后应能看到落盘，并在重启后仍可用（若本路径会签发 nonce）。
- **做法**：项目 B 完整跑到 execute，并在图核销后做了一次 Daemon 重启 + 官方 `resume` + `execute`；merge 后再重启一次。每次检查 `.stagent/security/nonces` 以及源码 worktree / 隔离 WT2 / 项目 A 是否出现 nonce 文件。
- **预期（卡片）**：若 `control_mode === "SANDBOX_ENFORCED"`，应 `generateNonce` 并落盘；重启后可恢复。
- **实测**：本轮官方内置适配器合同为 **`GATEWAY_ENFORCED`**。源码上 `generateNonce` / merge 侧 `verifyAndConsume` 只在 `SANDBOX_ENFORCED` 时发生。项目 B 在 execute 之后与两次重启之后均 **无** `.stagent/security/nonces` 目录。源码 cwd、WT2、项目 A 也无该合同的 nonce 文件。因此 **Nonce 落盘与冷启动恢复在本轮官方用户路径上没有被练到**。合同重启恢复（`PENDING_RESUME` → `resume` 200）是另一条机制，不能当作 Nonce 恢复的证据。
- **判定**：inconclusive / 未触发。不判定 P1.9 实现失败，也不判定已在真实流程中验证通过。

### 4.2 Outbox 自愈 — 结论：幂等跳过路径通过（部分）；补偿重写路径未测

- **设计**：P1.10 在 Daemon `start()` 调用 `recoverAndCompensatePendingArchives`。官方 merge 若归档失败会入队 `.stagent/recovery/archive-retry/[contract_id].json`；启动时自愈。
- **自然路径实测**：merge HTTP 200 且 `recordsArchive.ok=true` 后 **没有** Outbox 目录——成功归档本来就不会入队。故自然路径下 `start()` 钩子不会扫到待补偿任务。
- **设计探针（已标明，非无关破坏）**：在归档已完整且 `commit_sha` 与 manifest 一致的前提下，按 `ArchiveRetryTask` 格式写入一条待补偿任务（`retry_count=0`，`last_error` 标明为试玩植入），然后官方停 Daemon 再启动，观察 `start()` 的幂等分支：「若 records 已归档且 audit-manifest 完整且 contract/commit 匹配，则删除任务文件并 skipped」。
- **第二次重启**：`POST /api/daemon/shutdown` 返回 HTTP **404**。改用官方进程处理：对当时 pid 26259 发 **SIGTERM**（`bin/stagent.ts` 在 SIGTERM 上调用 `daemon.stop()`），约 2s 退出，3003 停止监听；植入文件在停机后仍在。再从源码 worktree 官方 `open` 项目 B `--port 3003 --no-browser`。新 pid **28192**，日志：`Stagent Daemon 已启动`，地址 `http://127.0.0.1:3003`，L1 已启用。启动后 Outbox 目录为空（任务文件已消失）。`audit-manifest.json` sha256 仍为 `73c5b2c22fe427166aadffcb461187c271c829367eaeb7ca1a426b41196b91dd`（未改写）。合同仍为 `MERGED` rev 1。启动日志**没有**打印自愈摘要行；可观察证据是任务文件被清掉且归档未毁。
- **未做**：未删除或破坏已完成的 `audit-manifest` 去强迫「补偿重写缺失文件」分支（以免改写已成功的官方归档）。
- **判定**：幂等跳过 + 清队，在生产 `start()` 钩子上 **通过**。补偿成功重写 / 失败重试 / 达上限失败 未测。不能把「官方 merge 自己会留下 Outbox 再自愈」写成已发生。

### 4.3 影子基线 — 结论：未触发（inconclusive）

- **设计**：P1.11 `executeBaselineRerun` 仅在 `testClassification.hasExistingTestMutation && !allowTestMutation` 时，于隔离影子 worktree 重跑既有基线测试。
- **做法**：官方绿场项目从零添加 `tests/counter.test.mjs`，走完 execute，读取 `evidence.test_integrity`。
- **预期（卡片）**：若改动了已有测试文件，应触发影子重跑（`baseline_rerun_triggered=true`），并在失败时 fail-closed。
- **实测**：`baseline_rerun_triggered=false`。只有 `added_tests`，没有 `modified_existing_tests`。按源码，仅新增测试不会进入影子重跑。本轮未在项目中「发明」一次既有测试改写来强行触发（那会偏离本轮授权的官方用户路径）。也未在磁盘上看到影子 worktree 残留。
- **判定**：inconclusive / 未触发。不判定 P1.11 影子实现失败，也不判定已在本轮真实流程中跑过影子基线。`baseline_rerun_passed=true` 同时出现，但无触发、无影子目录，**不**当作「已重跑通过」。

### 4.4 跨 worktree 隔离 — 结论：部分通过（与 P1.12 已交付的 repoRoot 绑定 / 任务树路径相符）

- **做法**：Daemon 从源码 worktree 启动、cwd 不是项目根；项目 B 为 `repoRoot`；另加隔离 WT2 停在 merge 前的 `eccf44b`；同时保留项目 A 与旧试玩。merge 后对比四处磁盘与 git 状态。
- **实测**：
  - 源码 worktree `/private/tmp/ide-worktrees/p112-playtest-20261130` **始终无** `.stagent`（无 nonce / outbox / records 泄漏到源码 cwd）。
  - `health.repoRoot` 始终是项目 B。任务 worktree 在 `.stagent/worktrees/task-contract_1795982782771_ugxyf`，merge 后 `worktreeRemoved=true`，项目 B 的 `git worktree list` 只剩主树 + 我们添加的 WT2。
  - WT2 在 merge 后仍停在 `eccf44b`，工作区只有 `README.md`，**没有**产品文件、**没有** `.stagent`，也没有变成 `71b31be`（分离 HEAD，符合 git worktree 行为）。
  - 项目 A 的 records 未见合同 B 的目录（A 仅有自身 `baseline` 等原有内容）。旧试玩未动。
- **未做**：未开两个 Daemon 对同一仓库的两个 worktree 并发抢 nonce（本轮根本没有 nonce 可抢）；未实测微秒级 Git 锁竞争（P1.12 仍标「源码推断未实证」）。
- **判定**：repoRoot 绑定、任务树落在目标项目、源码 cwd / WT2 / 项目 A 无串入，**通过**。并发互领与 Git 锁竞争 **未测**。不把五项事实边界或 `DES-P18-01/02` 改写成已解除。

## 5. 未做

- 浏览器 UI「看成品」、对 `index.html` 的人工点击验收（合同验收原文写明「完成后需要你试玩确认」——本轮未做这一步人工确认）。
- `SANDBOX_ENFORCED` 路径、Nonce 签发/消费/重启恢复。
- 影子基线在「改动已有测试」条件下的触发与销毁。
- Outbox「归档缺失 → 补偿重写」与失败重试上限。
- 合入本仓 main（本 PR 待授权，不自行合并）。
- 立卡、改产品代码、激活 Hold 项、重开 J.16。
- 把试玩项目推送到 GitHub（试玩仓是 Tina 本机目录，不是本 IDE 仓）。

## 6. 新缺口（`ai_inferred`，供 Tina 决定是否立卡；本轮不立卡）

1. **多模块意图在冻结后无法用精简 PAB 继续，且未见完整 PAB 官方 API**（项目 A 422 `E_PAB_NOT_READY`）。冻结后的 follow-up 会 `E_PATCH_POST_INVARIANT`，也没有官方 unfreeze。真实用户若一开口就是多模块需求，官方链会停在「已冻结、不能分解」。
2. **确认开工 AUTO_APPROVED 之后，再走官方 `approve` 会 409**。若官方 UI 在 AUTO_APPROVED 后仍调用 `approve`，可能打到错误态（abort/补偿路径本轮看到了 409，但**没有**实测到 abort 发生）。
3. **合同 `scheme_binding.confirmation_id` 存的是规划 id，不是开工 id**。ADR-0015 锁定两种 id 分工；存储值与发出的 `scheme-start-…` 不一致。影响面未在本轮继续追。
4. **官方冻结成功后 midpane / ledger 仍 `frozen: false`。** 冻结是否对用户可见，与 snapshot 是否已写盘，不同步。
5. **绿场官方路径练不到 P1.9 Nonce 与 P1.11 影子基线**：内置适配器是 `GATEWAY_ENFORCED`；只新增测试不会触发影子重跑。安全线这几张卡的关键生产分支，不自动出现在当前官方「从零做一个小网页」流程里。
6. **官方 merge 成功时不会留下 Outbox**，`start()` 自愈钩子在快乐路径上不会被触发；本轮只能用标明的植入任务验证幂等清队。
7. **`POST /api/daemon/shutdown` 现为 404**；官方停止是 SIGTERM / SIGINT。第一次关闭曾得到 `{"status":"shutting_down"}`（具体路径未在第二次关闭时复用成功）。
8. 健康检查路径 `/api/health` 为 404；实际可用的是返回 `status/pid/port/repoRoot` 的既有 health 口（本轮以证据文件为准，不把错误路径写成产品缺陷的全部描述）。
9. Daemon 提示没有 `dist/public`，Studio 回退到 5173；本轮跳过 UI，未验证单窗口同源是否可用。

已有挂账（五项事实边界、`DES-P18-01/02`、P1.11 残余等）不算新缺口，见下节。

## 7. 仍挂账（本轮未解除）

- 五项事实边界维持。
- `DES-P18-01` / `DES-P18-02` 维持挂账。
- P1.11 卡片内残余 / 待设计项维持挂账。
- **不宣称 P0 风险已解除**。
- CI.2 Hold；D.1e / S.3 / 活发送 / §3.3 DEFERRED。R23 暂缓。#344 遗留分支不动。

## 8. 测试命令与自证

本轮主证据是 Tina 本机上的官方 HTTP 路径（见 §2–§4），不是新增单测。本 PR 为纯 docs，预期 CI 必需面 13/13 CLEAN；预存 `check:docs` card-test-debt **警告不修**。

合入前在源码 worktree 对 docs 变更跑 `npm run check:docs`（若有），记录于 PR 描述与合入检查，不把警告当失败去改卡片正文。

本文件与 changelog / 版本头 / ledger 索引相互引用；产品代码零 diff。
