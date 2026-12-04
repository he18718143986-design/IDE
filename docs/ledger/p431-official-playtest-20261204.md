# 2026-12-04 官方真实试玩台账（P1.31 信任分级与 creation_mode 准入分流验证 · 绿场从零；官方路径走到 MERGED）

> **台账编号**：P-431（预占号当场核对仍空闲后沿用；版本头第 415 条 / 可见编号 `246.`）。P-435 已占版本头第 418 条 / 可见 `249.`，P-433 已占第 417 条 / 可见 `248.`，P-432 已占第 416 条 / 可见 `247.`，均不回写；**P-285 未占用、不改号**。试玩源码按 Tina 点名 tip 前缀 `94882522` 检出完整 SHA `94882522aad9549af5d120c1767000c056e13230`（`docs: TASK-P1.31 完工回写（授权来源可信度修证） (P-430) (#573)`，2026-12-04 17:14:21 Asia/Hong_Kong；父提交 `0af7c6b6a76163c80095a8b6d491825f61c15bb7`，即 [#572](https://github.com/he18718143986-design/IDE/pull/572) P1.31 施工 squash）。开场 Gate 0（约 18:42 Asia/Hong_Kong）official main 为 `4ad0c1d97f053a0e60ee40943a81938ada37648e`（P-432 / [#574](https://github.com/he18718143986-design/IDE/pull/574)），比点名 tip 多一笔纯 docs 立卡，零产品代码；P1.31 施工代码已在点名 tip 上。试玩 Daemon 始终跑在该 tip，未改用后来的 official main。写本台账并开 PR 前再核 official main 为 `b8f734a732721457e68b094876bed1aabfa2f821`（`docs: 立卡 TASK-P1.35（archive_ok 未覆盖面修证） (P-435) (#577)`，2026-12-04 19:12:28 Asia/Hong_Kong；父提交 `1a46f25e6c85996f8053ce6b9dfa6c7ba4be01b7` / P-433 / [#576](https://github.com/he18718143986-design/IDE/pull/576)）。Tina 原点名基线前缀 `1a46f25e`，并已告知 #577 / P-435 落地；本 PR 以当时实际 official main `b8f734a7…` 为基线。P-435 正文已注明 P-431 与 P-434 预占、尚未落地 main，后合入者 rebase 一次、预占号不回写。
> **日期**：2026-12-04（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **诚实口径**：本文件是官方真实试玩记录，**不是产品验收，不是端到端闭环已稳定的声明**。合同 `MERGED`、端到端闭环走通一次口径更新为**第七次独立证据**。第六次独立证据仍是 P-427 合同 `contract_1796312298346_4qock`（项目 main `22e515af2826058afa7b7a65557520dafc72b377`）。不推翻 P-392 未走通。

## 1. 环境

| 项 | 就地数据 |
| --- | --- |
| 点名 tip 前缀 | Tina 写最新 main 前缀 `94882522`。开场只读核对完整 SHA 为 `94882522aad9549af5d120c1767000c056e13230`（2026-12-04 17:14:21 Asia/Hong_Kong；P-430 / [#573](https://github.com/he18718143986-design/IDE/pull/573) squash）。P1.31 施工 squash `0af7c6b6a76163c80095a8b6d491825f61c15bb7`（17:05:35 Asia/Hong_Kong）已是该 tip 的祖先。试玩 worktree 按纪律 detached 在该 tip，不用当时 official main，也不从 `/Users/tina/IDE` 拷贝。 |
| 写台账 / 开 PR 时 official main | `b8f734a732721457e68b094876bed1aabfa2f821`（P-435 / [#577](https://github.com/he18718143986-design/IDE/pull/577) squash，2026-12-04 19:12:28 Asia/Hong_Kong；父提交 `1a46f25e6c85996f8053ce6b9dfa6c7ba4be01b7`）。当场重核第 415 条 / 可见 `246.` 仍空闲，预占号 P-431 沿用。P-435 为第 418 条 / `249.`，P-433 为第 417 条 / `248.`，均不改写。P-285 未占用、不改号。 |
| 试玩源码 worktree | `/private/tmp/ide-worktrees/p131-playtest-20261204`，官方 clone（`git@github.com:he18718143986-design/IDE.git`，**不从** `/Users/tina/IDE` 拷贝）后 `git checkout --detach 94882522aad9549af5d120c1767000c056e13230`。`npm ci` + `npm run build` 完成于 2026-12-04 18:48 左右 Asia/Hong_Kong（package-dist v0.1.0，提交 `9488252`）。结束时 worktree 仍在该 tip，无产品代码改动。 |
| 绿场项目 | `/Users/tina/Downloads/stagent-p131-playtest-20261204`。`git init -b main`。初始 `.gitignore` **没有**预忽略 `.tmp/` 与 `.stagent/`（仅 `node_modules/`、`.DS_Store`、`.env`、`.env.*`、`!.env.example`）。初始提交 `12337ed4b34f1ba474ac0949a36e49a3564fac32`（2026-12-04 18:56:56 Asia/Hong_Kong，作者 Stagent Playtest；README 标题「出门前口袋检查清单」）。 |
| 官方 Daemon | `npx tsx bin/stagent.ts open <proj> --port 3012 --no-browser`。监听 2026-12-04 18:56:57–18:56:59 Asia/Hong_Kong；launcher pid **9230**（npm，后为 ppid 1），中间 tsx pid **9245**，daemon pid **9246**。`GET /health` ok，version 0.1.0，pid 9246，port 3012，repoRoot 即本绿场，currentBranch main。session-token 文件 mode 0600，正文不打印。第一条 health 日志 `2026-12-04T10:56:59.314Z`（18:56:59 Asia/Hong_Kong）。本轮结束后 **3012 保持运行**，未停。 |
| 模型环境 | 绿场 `.tmp/deepseek.env` 为指向 `/Users/tina/IDE/.tmp/deepseek.env` 的本机符号链接。未读内容，未拷离现场。 |
| 控制模式 | 绿场默认 `control_mode=GATEWAY_ENFORCED`（合同 `worker_spec` 实值如此）。 |
| 现场保持 | 未拉、未重置 `/Users/tina/IDE`。未复用既有试玩目录，未占用 3002–3011，未杀 3002/3003/3005/3006/3007/3008/3009/3010/3011；3004 已停、未再启。B 线目录保留。#344（`cursor/j48-anyof-card-9fa1`）未碰。未把 `.stagent/`、`deepdeep.env` 或密钥拷离现场。TASK-P1.35 保持 `NEW_TASK`，本线未开工。 |
| 截图目录 | `/Users/tina/Downloads/stagent-p131-playtest-20261204-screenshots/`（Tina 本机 Safari + `screencapture`，已裁窗口；**不进本 docs PR**）。 |

## 2. 官方路径纪要（新目录）

### 2.1 意图

- 只走 T1，不走官方改写，不另开 T2。
- 中文原话（103 字）：「帮我做一个『出门前口袋检查清单』小页面。打开页面后能看到钥匙、钱包、手机和耳机这四项；每一项可以勾选已带齐或取消勾选；页面上没有新增或删除条目的入口。用本地纯静态页面加一点点 JS 就行，不要外部分发依赖。」
- `turn_text_sha256=03a6c79492150141da97502d9b93e00bec85163dad12df6e18ba2c72831920fe`
- `POST /api/supervisor/turns` 于 2026-12-04 19:02:08 Asia/Hong_Kong 返回 201，`turn_id=T1`，`seq=1`。此后未再登记用户回合。
- 按本 tip 官方 UI 的正常（非质疑）T1 路径，只登记原话，**没有** `POST /api/supervisor/journey`（`journeyPosted=false`）。编译由 `USER_TURN_COMMITTED` 自行启动。

### 2.2 意图编译（schema 失败一次，显式重试后 applied）

官方只读/重试探口以本 tip 代码为准，是 `GET /api/supervisor/intent/status` 与 `POST /api/supervisor/intent/retry`（Bearer）。本台账按实路写。

- 19:02:08：登记 T1 后状态先为 `debouncing`，随即 `running`，`host_ready=true`，`failure_count=0`，`retry_available=false`，横幅「正在整理你刚说的…」。
- 19:02:25（UTC `2026-12-04T11:02:25.369Z`）：`compiler_failure`，`stage=model`，`detail=schema`，`failure_count=1`，`prompt_version=j10.1.0`，`elapsed_ms=15544`，`client_detail=No object generated: response did not match schema.` **不是** 30 秒模型超时。
- 同时 `GET /api/supervisor/intent/status`：`status=rejected`，`last_failure.timeout=false`，`pending_turns=1`，`in_flight=false`，`retry_available=true`，横幅为「方案助手这次没整理好，你刚说的还没整理进方案；可以点「重试」再整理一次」（可重试失败文案，不是超时专用文案）。中栏仍 `available=false`。
- 19:02:26：走官方 `POST /api/supervisor/intent/retry`，`accepted=true`，`reason=accepted`。daemon 日志：`compiler_retry`（`last_failure_detail=schema`）与 `compiler_retry_from_api`（`reason=accepted`）。重试开始后状态为 `running`，横幅回到「正在整理你刚说的…」，`retry_available=false`，`pending_turns` 仍为 1，**没有**新的 `POST /turns`。
- 19:02:39：`compiler_applied`，`model_id=deepseek-flash`，`elapsed_ms=12426`，ops=9。19:02:40 中栏变为 `available=true`，`scheme_id=scheme-active`，`scheme_revision=1`，`frozen=false`，标题「出门前口袋检查清单」，摘要为非空实值（67 字：「做一个本地纯静态的口袋检查清单小页面，固定展示钥匙、钱包、手机、耳机四项，可逐项勾选或取消勾选是否已带齐，不提供新增或删除条目的入口。」），模块 `ITEM-1`「口袋检查清单页」，验收 `ITEM-3` / `ITEM-4` / `ITEM-5` / `ITEM-6` 四条。`failure_count=0`，`last_failure=null`，`pending_turns=0`，`banner=null`。日志中无 `compiler_retry_from_journey`（本轮未发 journey）。

### 2.3 冻结 / 基线 / 分解

- 无可选决策（`decisions=[]`）。`evaluateSchemeConfirmation`：`ok=true`，`code=OK`，`message=未生成 Demo，按静态方案签署`，`demo_mode=none`。
- 冻结 19:02:40：`confirmation_id` / 快照 `scheme-plan-mx8vk1uv-x9xrhdln`，digest `19f850c637110a21d05162f4f373b438c05f6cd60831645c2c05e03add21729e`，`frozen_quotes_count=1`，`item_quote_backlink_covered_count=6`，`item_quote_backlink_uncovered_count=1`，`trust_tier=standard`。
- 分解按官方 UI 签名 `{ scheme, pab: null }`（不传 `repo_facts`），200，`ok=true`，`model_calls=0`，计划 revision 1，桩 `cs-1` / 里程碑 `ms-1`，PAB `pab-scheme-active` revision 1，digest `0e06bce38ab41d37969e8617a94dc501b2573cb4f4e42a810ab9fdfb79ec0f3c`。

### 2.4 确认开工

- 开工确认 id `scheme-start-mx8vk1wl-75ulrqis`。
- 开工合同 `contract_1796382160293_2ujcu`（`schema_version=1.3.2`，`contract_revision=1`，`creation_mode=SEALED_SPEC`），创建于 19:02:40 Asia/Hong_Kong。入场 `AUTO_APPROVAL_FAILED`，原因是未跟踪 `.tmp/`（白话提到「例如 「.tmp/」」）。这是脏树门禁，**不是** `LEGACY_DIRECT` 降级。
- `approve` 先 409 `E_WORKTREE_DIRTY`（`dirty_files=[".tmp/"]`，`dirty_count=1`），再带 `acknowledgeDirty=true` 于 19:02:40 返回，合同进入 `EXECUTING`，`approved_by=local-user`。与 P-398 / P-427 脏树先例一致。

### 2.5 执行

- `run-worker` 19:02:40–19:03:25，`applied=true`，`blockers=[]`，写入 4 个路径：`package.json`、`index.html`、`src/styles.css`、`src/main.js`。未写 `tests/**`、`tsconfig` / `vitest` 配置。任务图有 4 个节点，其中包括「落实：tests/**」，但工作区未落测试文件。日志写明无第三方依赖，直接打开 `index.html` 即可使用。
- `execute` 19:03:30，合同 `AUDITED`。首次证据 `evi_1796382210076_kyiad`，`verdict.status=PASSED`，`can_merge=true`，`summary=All 9 verification command(s) passed`，`verification_retry_count=0`。事件里 `files_changed_count_present=false`，不编造该字段。

### 2.6 合入

- `merge_1` 19:03:30，400 `E_MAIN_TREE_DIRTY`：「主工作区存在 1 处未提交/未跟踪改动……（.tmp/deepseek.env）」。
- 按既有 SOP 只提交 gitignore，把 `.tmp/` 与 `.stagent/` 写入忽略：提交 `52694600c1f5bc240c5408fc6ef856bbaa850e8e`（19:03:30，`chore: ignore .tmp/ and .stagent/ local files`）。
- `merge_2` 409 `E_TARGET_BRANCH_ADVANCED`（`target_head=52694600c1f5bc240c5408fc6ef856bbaa850e8e`，`base_head=12337ed4b34f1ba474ac0949a36e49a3564fac32`）。官方 `POST /api/contracts/:id/merge-decision`，`decision=REPLAY_ON_CURRENT_BASELINE`，于 19:03:35 返回 200，新证据 `evi_1796382215385_q1wox`，合同仍为 `AUDITED`。
- 19:03:35 用重演证据 `evi_1796382215385_q1wox` 再 `merge`，200。合同 `lifecycle_state=MERGED`，`creation_mode` 仍为 `SEALED_SPEC`。项目 main **`f82781c47c6b78ee171b1db70f9ff6f7c806f04a`**（2026-12-04 19:03:35 Asia/Hong_Kong），说明 `feat(1796382160293_2ujcu): 出门前口袋检查清单`。4 文件 +282 行：`index.html`、`package.json`、`src/main.js`、`src/styles.css`。证据指纹：`Evidence-Sha256: 70ea3477ba06e44f827cdb93602d4934deceac33471e387483f8787d5a3a791b`，`Stagent-Evidence-Hash: 5d391e62d10935e690ef07e215ca6ac58b06b3917a35939a2c137c8772bcfa81`，`Stagent-Verdict: PASSED`，`Stagent-Evidence-ID: evi_1796382215385_q1wox`。

本轮**走到** `MERGED`，记为**第七次独立证据**。不推翻 P-392，不宣称产品验收通过或端到端闭环已稳定。

## 3. 三项修证与顺带观察

### (a) 信任分级——通过

- **空目录、尚无 `.git`**（18:56:55 Asia/Hong_Kong）：官方 `resolveRepoTrust` 落 `UNKNOWN`，理由「这个目录不是可识别的 Git 仓库，也没有信任记录，不能执行验证命令」。
- **先行 `git init` 且无 `.stagent/trust.json`**（18:56:56）：落 `REVIEW_REQUIRED`。`.git` 存在不再等于信任。
- 官方 `stagent open` 在已有 `.git` 的本绿场上**没有**自动写信任记录；Daemon 可启动，但随后仍为 `REVIEW_REQUIRED`，`isRepoTrusted=false`。
- **未信任准入**：官方 `assessCommandThreat`（`repoTrusted=false`）`allowed=false`，`category=UNTRUSTED_REPO`，理由要求先运行 `stagent trust` 再执行验证命令。无钥匙 / 有钥匙的 `/health`、`/api/status` 可访问；`/api/state` 无钥匙 401、有钥匙 200（当时合同为空）。
- 官方 CLI `npx tsx bin/stagent.ts trust <proj>` 于 18:57:56 Asia/Hong_Kong 写入 `.stagent/trust.json`：`version=1`，`trusted=true`，`level=TRUSTED`，`repo_root` 锚定本绿场，`confirmed_by=cli:tina`，`source=cli:stagent-trust`，`confirmed_at=2026-12-04T10:57:56.346Z`。之后 `resolveRepoTrust` 为 `TRUSTED`，`isRepoTrusted=true`，同样的验证命令评估 `allowed=true`。`.stagent/` 已写入 `.git/info/exclude`，`git status` 只见 `?? .tmp/`，不见 `trust.json`。
- **绿场自动信任**只在旁路目录 `/tmp/stagent-p131-greenfield-trust-obs` 观察到（未另起 Daemon）：官方 `ensureGitInit({ confirm: true, trustConfirmedBy: cli:tina })` 前为 `UNKNOWN`，`trust_recorded=true` 后为 `TRUSTED`。本绿场因先手工 `git init`，走的是「存量待确认」路径，没有在本项目上触发绿场自动写入。如实记录。

判定：**通过**。

### (b) `creation_mode`——部分通过（`SEALED_SPEC` 走通；直签 `LEGACY_DIRECT` 未练到）

- **通过的部分**：经快照确认、带 `confirmation_id`（`scheme-start-mx8vk1wl-75ulrqis`）的开工合同落 `SEALED_SPEC`，并保持到 `MERGED`。服务端曾尝试自动批准，被未跟踪 `.tmp/` 挡成 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`；`acknowledgeDirty=true` 后显式批准进入 `EXECUTING`。脏树自动批准失败**不是** `LEGACY_DIRECT` 降级。
- **未练到的部分**：正常流程未走到直签路径，故 `LEGACY_DIRECT` 降人工批准并留痕未练到。按纪律不刻意构造。

判定：**部分通过**，并如实限定如上。

### (c) FAST_PATH——未练到

- 正常流程是方案冻结后的确认开工，不是小修 `confirmBossFastPath`。未观察到 `LEGACY_DIRECT`，也未做「多一次批准点击」的 UI 实测。`acknowledgeDirty` 那一次批准属于脏工作区确认，**不能当作 FAST_PATH 核销**。按纪律不刻意构造。

判定：**未练到**。源码直读已确认、未 UI 实测的挂账项继续挂账。

### P1.33 超时重试通道——部分通过（显式重试走通；30s 超时场景未练到）

- **通过的部分**：第一次编译失败后，`GET /api/supervisor/intent/status` 返回 `retry_available=true` 与可重试失败横幅文案；`POST /api/supervisor/intent/retry` 被接受（`accepted=true`）；同 T1 恢复编译并在 12426ms 后 `compiler_applied`，中栏可用；没有重复登记用户回合。daemon 记了 `compiler_retry_from_api`。
- **未练到的部分**：失败类型是 schema（`timeout=false`，`elapsed_ms=15544`），不是 30 秒模型超时。按纪律不刻意构造超时。因此 timeout 专用重试路径与超时专用文案不能记为已验证。
- 前端横幅与「重试」按钮的**界面出现未用截图核到**（失败窗口 19:02:25–19:02:26 走的是官方 API 重试）。不得写成「已经看见按钮」。
- 旅程协同 **未练到**：本轮未发 journey，日志中没有 `compiler_retry_from_journey`。
- 不得把本轮写成「P-419 / P1.33 超时路径已复测通过」。

### P1.23 微重试观察——未自愈（本轮是 schema 失败，但不是「一次成功」）

- 见到一次 `compiler_failure` / `detail=schema`。`daemon.jsonl` **没有** `compiler_schema_failure_debug`，也没有在显式重试之前自愈为 `compiler_applied`。恢复靠的是后来的 P1.33 官方 `POST /intent/retry`。
- 不得写「一次成功、未触发重试路径」：本轮第一次编译没有成功。
- 也不得把这次 schema 失败写成 P1.23 微重试路径已验证或已自愈。

### P-406 缺口复现表

逐条：复现 / 未复现 / 未练到。本轮只记录，不立卡、不评估开工，也不正式关闭 P-406。

1. schema 连败 + 中栏长时间空白——**部分现象出现，随后被显式重试打通**。本轮是 **一次** schema 失败（不是连败），中栏在 19:02:25–19:02:40 为空白，显式重试后变为可用。不得记成微重试自愈，也不得记成「schema 连败已复现」。
2. 绿场未跟踪 `.tmp/` 导致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`——**复现**。确认开工时 `dirty_files=[".tmp/"]`，`acknowledgeDirty=true` 后进入 `EXECUTING`。
3. 清 `E_MAIN_TREE_DIRTY`（gitignore 提交）后出现 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`——**复现**。`E_MAIN_TREE_DIRTY` 指向 `.tmp/deepseek.env`；gitignore 提交后目标分支前进；官方重演成功，用新证据合入成功。
4. 冻结 backlink uncovered count——**走到了**。`frozen_quotes_count=1`，covered=6，uncovered=1。只记录数字，不在本轮解释或修复。
5. 编译成功后 scheme `summary` 为空（标题与模块在仍可冻结）——**未复现**。冻结前摘要为同一段非空实值（「做一个本地纯静态的口袋检查清单小页面…」），长度 67 字。
6. 带钥匙 relaunch 后中栏首屏是「最近项目」而非冻结方案或已合入合同——**本轮未练到，观察不完整**，不得写复现，也不得写已修好。本轮未做官方带钥匙 `POST /api/session/relaunch` 首屏核对。
7. Worker 未写 tsconfig/vitest，P1.20(a) 豁免路径——**观察到 Worker 未写 tsconfig/vitest**，也未写 `tests/**`，绿场仍以 9 条验证命令 `PASSED` 走完执行与合入。未在日志里单独核到豁免路径的显式事件名，故不宣称 P1.20 豁免路径已验证通过。任务图有「落实：tests/**」节点但工作区未落测试文件，见 §6。

### 顺带观察

- **P1.25 `summary` 实值或兜底回填**——本轮是非空实值，走的是「摘要已有实质内容」这一支，不是空摘要兜底分支。冻结放行时摘要非空。
- **验收标准进入 Worker 指令**——合同 `intent.acceptance_criteria` 含四条业主验收，以及「完成后需要你试玩确认」「固定底线清单检查必须全部跑到」等固定项。Worker 日志按验收写了四项口袋清单、勾选、无增删入口、无外部依赖。未另核 `kind=worker_instruction` 事件名。
- **P1.22 证据实值**——合入提交含 `Evidence-Sha256`、`Stagent-Evidence-Hash`、`Stagent-Verdict: PASSED`、`Stagent-Evidence-ID: evi_1796382215385_q1wox`。执行事件里 `files_changed_count` 字段不存在，不编造。
- **新标签不带访问钥匙**——**复现**（P1.19 设计如此，只记录）。见 §5.1。
- **底栏端口**——无钥匙打开 `http://127.0.0.1:3012/` 时，底栏绿条写的是「本机服务: http://127.0.0.1:3001」。见 §6。
- 未把驱动用法问题记成产品缺口。本轮分解按官方签名 `{ scheme, pab: null }` 一次通过；合入使用官方重演证据，没有误用旧证据。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（显式重试后） | 19:02:25 schema 失败（`elapsed_ms=15544`）；19:02:26 `POST /intent/retry` accepted；19:02:39 `compiler_applied`（`elapsed_ms=12426`），中栏 `scheme-active` revision 1，标题「出门前口袋检查清单」 |
| 冻结 | 已冻结 | `scheme-plan-mx8vk1uv-x9xrhdln`，digest `19f850c637110a21d05162f4f373b438c05f6cd60831645c2c05e03add21729e`；covered 6 / uncovered 1 |
| 确认开工 | 已批准（需 acknowledgeDirty） | 开工确认 `scheme-start-mx8vk1wl-75ulrqis`；合同 `contract_1796382160293_2ujcu`，`creation_mode=SEALED_SPEC`；`AUTO_APPROVAL_FAILED` → `E_WORKTREE_DIRTY` → `acknowledgeDirty=true` 后 `EXECUTING` |
| 执行 | 已执行并通过验收 | `run-worker` 4 文件（未写 tests）；`execute` `AUDITED` / `PASSED`（9 条验证命令）；重演证据 `evi_1796382215385_q1wox` |
| 合入 | `MERGED` | 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a`（19:03:35 Asia/Hong_Kong） |

本轮**走到** `MERGED`，记为**第七次独立证据**。不推翻 P-392 未走通。不宣称产品验收通过或端到端闭环已稳定。

## 5. 浏览器观察（如实）

Safari 在 Tina 本机操作；未用箱桌面浏览器打 Tina 电脑的 localhost。页面所见以裁掉窗口外区域的截图为准。截图不进本 PR，也不写 token。

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

- 地址：同源 `http://127.0.0.1:3012/`（无 fragment）。时间约 2026-12-04 19:06 Asia/Hong_Kong。Safari 地址栏可见 `127.0.0.1`（未在栏内读到 `:3012` 字样；实际打开的是 3012）。
- 左上仓库路径仍是占位「（连接 Daemon 后显示仓库路径）」。红字：`Load failed` / `Bearer session token required`。另有「还差模型钥匙：请先去配置，配好再回来说话。这里不会假装在干活。」
- 中栏「打开项目」：当前仍是「（连接 Daemon 后显示仓库路径）」；主文案「还没带上访问钥匙。」主路径在右侧「一键重开」。并可见「最近项目」「新建空项目」「选择文件夹」等入口；无钥匙时「最近项目」处为说明文案「连上之后会列出最近打开过的文件夹。」，未列出既有目录。「新建空项目」输入禁用，按钮为「先一键重开后再新建」。
- 左栏提示还没有文件。
- 右栏：提示这个标签页没带上访问钥匙，有「一键重开（带钥匙）」按钮。
- 底栏：写「本机服务: http://127.0.0.1:3001」，`v0.1 · 有证据才合入`。本标签实际打开的是 3012，底栏端口与地址不一致，见 §6。
- 截图：`01-safari-keyless-window-cropped.png`（不进本 PR）。
- 结论：无钥匙新标签仍不能进入工作台，**与 P1.19 设计如此相符**，只记录。P-427 底栏端口缺口 **复现**。

### 5.2 官方带钥匙打开

- 本轮未做官方 `POST /api/session/relaunch` 带钥匙首屏核对。P-406 项 6 **观察不完整**，不得写复现，也不得写已修好。

### 5.3 成品页

- 合入后项目已有 `index.html`、`src/main.js`、`src/styles.css`、`package.json`。本轮**未截到**成品页渲染。不把未截到的画面写成视觉验收通过。

## 6. 新缺口（现场实测，供 Tina 决定是否立卡；本轮不立卡）

1. 无钥匙打开官方 Daemon `http://127.0.0.1:3012/` 时，工作台底栏绿条显示「本机服务: http://127.0.0.1:3001」，与本标签实际端口不一致。这是 P-427 已记录缺口的复现。只记录，不现场修，不立卡。
2. Worker 任务图有「落实：tests/**」节点，实际未写测试文件；执行仍 9 条验证命令 `PASSED` 并合入。只记录事实，不立卡。
3. （观察限制，不是新缺口结论）编译失败窗口的前端横幅与重试按钮未截图核到，见 §3。
4. （观察限制，不是新缺口结论）带钥匙 relaunch 的首屏与 P-406 缺口 6 未能完整核对，见 §5.2。成品页未截到，见 §5.3。

未把驱动用法问题记成产品缺口。本轮分解与重演合入均按官方签名 / 官方重演证据走通。

## 7. 仍挂账（本轮未解除）

- 合同 `MERGED` / 端到端闭环走通一次口径更新为第七次独立证据（合同 `contract_1796382160293_2ujcu`，项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a`，试玩 tip `94882522aad9549af5d120c1767000c056e13230` 含 P1.31 施工代码）。第六次仍是 P-427 `contract_1796312298346_4qock`。不推翻 P-392 未走通。
- P0/P1 收敛口径维持；不宣称风险完全解除。30s 超时阈值未改；方向一（Client 超时微重试）与方向三（阈值动态化）继续挂账；本轮也没有练到超时专用路径。FAST_PATH 多一次批准点击（源码直读已确认、未 UI 实测）继续挂账。
- CI.2 继续 Hold（P-245）。
- 活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED。
- R23 暂缓。
- Console 拆分与第二批未立卡。
- J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象。
- #344 遗留分支不动（head `b102d1b71adccbc389adb29cf728b2297215032a`）。
- SDK 剩余面挂账未动。
- 待设计项与 `P113-P1-不变量原因` 维持挂账。
- 不自行正式关闭 P-419 / P-416 / TASK-P1.28 / P-406 / P-427。TASK-P1.35 保持 `NEW_TASK` 待点名。派工评估预占 P-434 在另一会话，本台账不占用该号。
- 本线无其他 active 施工卡。本轮不自行立卡、不自行开工下一步候选。

## 8. 测试命令与自证

本 PR 只改文档（`docs/ledger/` 新台账与 README 登记、changelog、版本头与 Sprint 卡位）。不改产品代码，不跑产品单测作为本台账的通过条件。文档 PR 须 13/13 CLEAN（含 Windows Unit、macOS Typecheck、macOS Lint、Docs check）。预存在的 `check:docs` `[card-test-debt]` 警告不「修」。全绿后停，待授权再合入，不自行合入、不用 `--admin`。若 macOS Unit 因 runner 不可用被取消，按 #568 先例至多三次尝试后报审，不继续重跑。
