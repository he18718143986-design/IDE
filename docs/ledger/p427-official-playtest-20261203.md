# 2026-12-03 官方真实试玩台账（P1.33 超时重试通道与旅程协同验证 · 绿场从零；官方路径走到 MERGED）

> **台账编号**：P-427（预占号当场核对空闲后沿用；P-285 未占用、不改号）。开场 Gate 0 与写本台账、开 PR 前核对 official main 尖端完整 SHA 均为 `bff5d5fdf19ac7a958ce0caab895ad34abeb500f`（`docs: TASK-P1.33 完工回写（意图编译超时就地重试与旅程协同修证） (P-426) (#567)`，2026-12-03 23:18:14 Asia/Hong_Kong；父提交 `fdf3a7079ff76ed1355e04214d6586616d2450a4`，即 #566 P1.33 施工 squash）。Tina 点名前缀 `bff5d5fd` 吻合，且就是当时 official main 尖端。P1.33 施工代码已在该 tip 上（`GET /api/supervisor/intent/status`、`POST /api/supervisor/intent/retry`，以及 `retry_available` / 横幅字段）。Gate 0 通过后才开试，未换基线、未自行变基、未自行合入 #566 或任何未点名 PR。
> **日期**：2026-12-03（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **诚实口径**：本文件是官方真实试玩记录，**不是产品验收，不是端到端闭环已稳定的声明**。合同 `MERGED`、端到端闭环走通一次口径不变；**本轮走到 `MERGED`，记为第六次独立证据**。第五次独立证据仍是 P-413 合同 `contract_1796201175161_0ch1z`（项目 main `47bc0f8c6535a0113ee470ed58dec2dfda8c3a5a`）。不推翻 P-392 未走通。本轮是 P-419 缺口场景的直接复测，但现场第一次编译失败是 **schema 失败**（`elapsed_ms=21524`，`last_failure.timeout=false`），**不是** 30 秒模型超时；不得把本轮写成「P-419 超时路径已复测通过」。

## 1. 环境

| 项 | 就地数据 |
| --- | --- |
| 点名 main 前缀 | Tina 写最新 official main 前缀 `bff5d5fd`。开场只读核对 official main 尖端完整 SHA 为 `bff5d5fdf19ac7a958ce0caab895ad34abeb500f`（2026-12-03 23:18:14 Asia/Hong_Kong；P-426 / [#567](https://github.com/he18718143986-design/IDE/pull/567) squash）。此前施工 PR [#566](https://github.com/he18718143986-design/IDE/pull/566)（当时 OPEN head `ef8bfb6604624ee941dc9d484093ddb2bcaaf85d`，基线 `8b4c31e6af30e49df1da5d50ab805f33a709213c` / #565）已由另一会话 squash 为 `fdf3a7079ff76ed1355e04214d6586616d2450a4` 并回写为本 tip。P1.33 代码已在 tip 上。 |
| 试玩结束后 official main | 写本台账并开 PR 前再核，当时 official main 仍为试玩基线 `bff5d5fdf19ac7a958ce0caab895ad34abeb500f`。当场重核第 411 条 / 可见 `242.` 仍空闲，预占号 P-427 沿用。P-285 未占用、不改号。 |
| 试玩源码 worktree | `/private/tmp/ide-worktrees/p133-playtest-20261203`，官方 clone（`git@github.com:he18718143986-design/IDE.git`，**不从** `/Users/tina/IDE` 拷贝）后 `git checkout --detach bff5d5fdf19ac7a958ce0caab895ad34abeb500f`。`npm ci` + `npm run build` 完成于 2026-12-03 23:32:41 Asia/Hong_Kong（package-dist v0.1.0，commit `bff5d5f`）。 |
| 绿场项目 | `/Users/tina/Downloads/stagent-p133-playtest-20261203`。`git init -b main`。初始 `.gitignore` **没有**预忽略 `.tmp/` 与 `.stagent/`（仅 `node_modules/`、`.DS_Store`、`.env`、`.env.*`、`!.env.example`）。初始提交 `8bc356a8217ee7e28e72afa7b5409e385fb4ceec`（2026-12-03 23:32:55 Asia/Hong_Kong，作者 Stagent Playtest；README 标题「书桌常备文具清单」）。 |
| 官方 Daemon | `npx tsx bin/stagent.ts open <proj> --port 3011 --no-browser`。监听 2026-12-03 23:33:09–11 Asia/Hong_Kong；launcher pid **90005**（npm，ppid 1），daemon pid **90038**。`GET /health` ok，version 0.1.0，repoRoot 即本绿场，currentBranch main，「已加载 4 项本机变量」，L1 DeepSeek / OpenAI compat。session-token 文件 mode 0600，正文不打印。startedAt `2026-12-03T15:33:10.847Z`。本轮结束后 **3011 保持运行**，未停。 |
| 模型环境 | 绿场 `.tmp/deepseek.env` 为指向 `/Users/tina/IDE/.tmp/deepseek.env` 的本机符号链接（33 字节）。未读内容，未拷离现场。 |
| 控制模式 | 绿场默认 `control_mode=GATEWAY_ENFORCED`（合同 `worker_spec` 实值如此）。 |
| 现场保持 | 未拉、未重置 `/Users/tina/IDE`。未复用既有试玩目录，未占用 3002–3010，未杀 3002/3003/3005/3006/3007/3008/3009/3010；3004 已停、未再启。B 线目录保留。#344（`cursor/j48-anyof-card-9fa1` / `b102d1b71adccbc389adb29cf728b2297215032a`）未碰。未把 `.stagent/`、`deepdeep.env` 或密钥拷离现场。 |
| 截图目录 | `/Users/tina/Downloads/stagent-p133-playtest-20261203-screenshots/`（Tina 本机 Safari + `screencapture`，截图裁掉工具栏；**不进本 docs PR**）。 |

## 2. 官方路径纪要（新目录）

### 2.1 意图

- 只走 T1，不走官方改写，不另开 T2。
- 中文原话（102 字）：「帮我做一个『书桌常备文具清单』小页面。打开页面后能看到钢笔、铅笔、橡皮和直尺这四项；每一项可以勾选已备齐或取消勾选；页面上没有新增或删除条目的入口。用本地纯静态页面加一点点 JS 就行，不要外部分发依赖。」
- `turn_text_sha256=64441fea81f36a235f85472ff0a6d900e7ace93c2588ceb1211d6857a15736ec`
- `POST /api/supervisor/turns` 于 2026-12-03 23:34:41 Asia/Hong_Kong 返回 201，`turn_id=T1`，`seq=1`。此后未再登记用户回合。

### 2.2 意图编译（schema 失败一次，显式重试后 applied）

官方只读/重试探口以本 tip 代码为准，是 `GET /api/supervisor/intent/status` 与 `POST /api/supervisor/intent/retry`（Bearer），**不是**点名简报里的 `/api/supervisor/intent-compiler/status`。本台账按实路写。

- 23:34:45：`POST /api/supervisor/journey`（同 T1）200，`MAJOR_DRAFT` / enrich。草稿合同 id `contract_1796312085013_6wbli`（enrich 草案，不是后来开工合同）。当时编译状态：`host_ready=true`，`status=running`，`failure_count=0`，`retry_available=false`，横幅「正在整理你刚说的…」。
- 23:35:04（UTC `2026-12-03T15:35:04.510Z`）：`compiler_failure`，`stage=model`，`detail=schema`，`failure_count=1`，`prompt_version=j10.1.0`，`elapsed_ms=21524`，`client_detail=No object generated: response did not match schema.` **不是** 30 秒模型超时。
- 同时 `GET /api/supervisor/intent/status`：`status=rejected`，`last_failure.timeout=false`，`pending_turns=1`，`in_flight=false`，`retry_available=true`，横幅为「方案助手这次没整理好，你刚说的还没整理进方案；可以点「重试」再整理一次」（可重试失败文案，不是超时专用文案）。该横幅在随后轮询中一直保持到 23:36:15，未被静默清空。
- 23:36:15：中栏仍 `available=false`（首次 journey 后已轮询约 90 秒）。因 `retry_available=true`，走官方 `POST /api/supervisor/intent/retry`，200，`accepted=true`，`reason=accepted`。daemon 日志：`compiler_retry`（`last_failure_detail=schema`）与 `compiler_retry_from_api`（`reason=accepted`）。重试开始后状态为 `running`，横幅回到「正在整理你刚说的…」，`retry_available=false`，`pending_turns` 仍为 1，**没有**新的 `POST /turns`。
- 23:36:29：`compiler_applied`，`status=applied`，`model_id=deepseek-flash`，`elapsed_ms=14447`，ops=9；`failure_count=0`，`last_failure=null`，`pending_turns=0`，`banner=null`。中栏变为 `available=true`，`scheme_id=scheme-active`，`scheme_revision=1`，`frozen=false`，标题「书桌常备文具清单」，摘要为非空实值，模块 `ITEM-1`「文具清单页」，验收 `ITEM-4` / `ITEM-5` 两条。因为中栏已恢复，**没有**再发同 T1 二次 journey，日志中无 `compiler_retry_from_journey`。

### 2.3 冻结 / 基线 / 分解

- 无可选决策（`decisions=[]`）。`evaluateSchemeConfirmation`：`ok=true`，`code=OK`，`message=未生成 Demo，按静态方案签署`。
- 冻结 23:36:29：`confirmation_id` / 快照 `scheme-plan-mx7pwcbb-ru0wy8yj`，digest `086cb4730e305f9a29ecc48e36e2ae9adaef82a53f945e51e974e1bade8d08bb`，`frozen_quotes_count=1`，`item_quote_backlink_covered_count=5`，`item_quote_backlink_uncovered_count=2`，`trust_tier=standard`。
- `ensure-minimal` 200，PAB `pab-scheme-active` revision 1，digest `222c87d38d5ae5ac4b852aa1a37c5f218d2384d3cbfaee50602167c05abe15c4`，`status=ready`。
- `ensure-full` 422 `E_PAB_NOT_READY`「这个需求可以用精简架构基线，请走精简路径。」——与既有精简路径先例一致，继续走精简。
- 第一次 `decomposeProjectPlan` 在驱动里带了 `repo_facts.has_modules_yaml=false`，得到 422 `E_PLAN_INVALID` / D-9 / `cs-1`「这个需求我还没拆好」（`model_calls=0`）。这是驱动用法偏离：本 tip 官方 UI（`src/routes/index.tsx`）只传 `{ scheme, pab: null }`，不传 `repo_facts`。23:38:18 按官方签名重试，200，`ok=true`，`model_calls=0`，计划 revision 1，桩 `cs-1` / 里程碑 `ms-1`。**不把第一次 D-9 记成产品缺口。**

### 2.4 确认开工

- 开工确认 id `scheme-start-mx7pyo2y-xl9r2en6`。
- 开工合同 `contract_1796312298346_4qock`（`schema_version=1.3.2`，`contract_revision=1`），创建于 23:38:18。入场 `AUTO_APPROVAL_FAILED`，原因是未跟踪 `.tmp/`（白话提到「例如 「.tmp/」」）。
- `approve` 先 409 `E_WORKTREE_DIRTY`（`dirty_files=[".tmp/"]`，`dirty_count=1`），再带 `acknowledgeDirty=true` 于 23:38:18 返回 200，合同进入 `EXECUTING`，`approved_by=stagent-auto`。与 P-398 先例一致。

### 2.5 执行

- `run-worker` 23:38:18–23:39:04，`applied=true`，`blockers=[]`，写入 5 个路径：`index.html`、`src/styles.css`、`src/app.js`、`package.json`、`tests/static.test.mjs`。未写 `tsconfig` / `vitest` 配置。日志写明可写范围「index.html、src/**、tests/**、package.json」。
- `execute` 23:39:09，合同 `AUDITED`。首次证据 `evi_1796312349196_erer2`，`verdict.status=PASSED`，`can_merge=true`，`summary=All 9 verification command(s) passed`，`verification_retry_count=0`。事件里 `files_changed_count_present=false`，不编造该字段。

### 2.6 合入

- `merge_1` 23:39:09，400 `E_MAIN_TREE_DIRTY`：「主工作区存在 1 处未提交/未跟踪改动……（.tmp/deepseek.env）」。
- 按既有 SOP 只提交 gitignore，把 `.tmp/` 与 `.stagent/` 写入忽略：提交 `8e7fdc5e03062a08bfdeca8b446a65903c1dfbb8`（23:39:09，`chore: ignore .tmp/ and .stagent/ local files`）。
- `merge_2` 409 `E_TARGET_BRANCH_ADVANCED`（`target_head=8e7fdc5e…`，`base_head=8bc356a8…`）。官方 `POST` `REPLAY_ON_CURRENT_BASELINE` 于 23:39:14 返回 200，新证据 `evi_1796312354462_0qrry`，合同仍为 `AUDITED`。施工树出现合并提交 `3e7e7549870db0ea32747ae041270733f30642b5`（`Merge branch 'main' into task/contract_1796312298346_4qock`）。
- 第一次拿重演后的旧证据 `evi_1796312349196_erer2` 再 merge，400 `E_OUT_OF_SCOPE`（`.gitignore` 修改不在 `writable_paths`）。这是驱动取错证据 id，**不是**产品在官方重演证据上的失败。
- 23:40:34 用重演证据 `evi_1796312354462_0qrry` 再 `merge`，200。合同 `lifecycle_state=MERGED`。项目 main **`22e515af2826058afa7b7a65557520dafc72b377`**（2026-12-03 23:40:34 Asia/Hong_Kong），说明 `feat(1796312298346_4qock): 书桌常备文具清单`。5 文件 +504 行：`index.html`、`package.json`、`src/app.js`、`src/styles.css`、`tests/static.test.mjs`。证据指纹：`Evidence-Sha256: d93c6733a77cc59ba74e4425e7113ef2e401510307db8329611719d1501dede1`，`Stagent-Evidence-Hash: d92b80274429c6301c42fc6c1a0bbfb39ac1e8cdf581662a330a5cc47d61208a`，`Stagent-Verdict: PASSED`。

本轮**走到** `MERGED`，记为**第六次独立证据**。不推翻 P-392，不宣称产品验收通过或端到端闭环已稳定。

## 3. 三项修证与顺带观察

### (a) 超时重试通道——部分通过（显式重试走通；30s 超时场景未练到）

- **通过的部分**：第一次编译失败后，`GET /api/supervisor/intent/status` 返回 `retry_available=true` 与可重试失败横幅文案；`POST /api/supervisor/intent/retry` 被接受（`accepted=true`）；同 T1 恢复编译并在 14447ms 后 `compiler_applied`，中栏可用；没有重复登记用户回合。daemon 记了 `compiler_retry_from_api`。
- **未练到的部分**：失败类型是 schema（`timeout=false`，`elapsed_ms=21524`），不是 30 秒模型超时。按纪律不刻意构造超时。因此 timeout 专用重试路径与超时专用文案不能记为已验证。
- 前端横幅与「重试」按钮的**界面出现未用截图核到**（失败窗口 23:35:04–23:36:15 走的是官方 API 重试，当时没有对工作台截图）。不得写成「已经看见按钮」。
- 判定：**部分通过**，并如实限定如上。不能把本轮写成 P-419 超时路径的复测通过。

### (b) 旅程协同——未练到

- **未练到的原因**：显式 API 重试后中栏已恢复，驱动因此没有再发同 T1 二次 journey。没有观察到「失败编译之后二次 journey 是否还会绕过编译生成脱节草案」，日志中也没有 `compiler_retry_from_journey`。
- 判定：**未练到**。

### (c) 超时可观测——部分通过（失败未满 3 次未静默清横幅；超时专用文案未练到）

- **通过的部分**：`failure_count=1`（未满 3）时，status 横幅从 23:35:04 保持到 23:36:15 显式重试，没有被静默清空。
- **未练到的部分**：`last_failure.timeout=false`，实际横幅是可重试失败文案「方案助手这次没整理好，你刚说的还没整理进方案；可以点「重试」再整理一次」，不是超时专用文案（「方案助手这次整理超时了…」）。
- 判定：**部分通过**，超时专用白话文案 **未练到**。

### P1.23 微重试观察——未自愈（本轮是 schema 失败，但不是「一次成功」）

- 见到一次 `compiler_failure` / `detail=schema`。`daemon.jsonl` **没有** `compiler_schema_failure_debug`，也没有在显式重试之前自愈为 `compiler_applied`。恢复靠的是后来的 P1.33 官方 `POST /intent/retry`。
- 不得写「一次成功、未触发重试路径」：本轮第一次编译没有成功。
- 也不得把这次 schema 失败写成 P1.23 微重试路径已验证或已自愈。jsonl 无法证明 Client 微重试是否在内部跑过；只能记：对外只落了一次 schema `compiler_failure`，然后是 P1.33 显式重试。
- 判定：微重试自愈 **未发生**；debug 日志 **未出现**。

### P-406 缺口复现表

逐条：复现 / 未复现 / 未练到。本轮只记录，不立卡、不评估开工，也不正式关闭 P-406。

1. schema 连败 + 中栏长时间空白——**部分现象出现，随后被显式重试打通**。本轮是 **一次** schema 失败（不是连败），中栏在 23:35:04–23:36:29 为空白，显式重试后变为可用。不得记成微重试自愈，也不得记成「schema 连败已复现」。
2. 绿场未跟踪 `.tmp/` 导致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`——**复现**。确认开工时 `dirty_files=[".tmp/"]`，`acknowledgeDirty=true` 后进入 `EXECUTING`。
3. 清 `E_MAIN_TREE_DIRTY`（gitignore 提交）后出现 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`——**复现**。`E_MAIN_TREE_DIRTY` 指向 `.tmp/deepseek.env`；gitignore 提交后目标分支前进；官方重演成功，用新证据合入成功。
4. 冻结 backlink uncovered count——**走到了**。`frozen_quotes_count=1`，covered=5，uncovered=2。只记录数字，不在本轮解释或修复。
5. 编译成功后 scheme `summary` 为空（标题与模块在仍可冻结）——**未复现**。冻结前 `raw` / 草案 / `resolveSchemeSummaryFallback` 均为同一段非空摘要（「做一个本地纯静态的『书桌常备文具清单』页面：…」），`raw_empty=false`。
6. 带钥匙 relaunch 后中栏首屏是「最近项目」而非冻结方案或已合入合同——**本轮未完整练到，不得写复现，也不得写已修好**。官方 `POST /api/session/relaunch` 后截到的画面仍提示还没带上访问钥匙，中栏是「切换项目」，「最近项目」处为「还没有最近项目…」说明文案，**没有**列出既有试玩目录，也不是冻结方案或已合入合同卡。可能是该标签并未真正带上钥匙。观察不完整。
7. Worker 未写 tsconfig/vitest，P1.20(a) 豁免路径——**观察到 Worker 未写 tsconfig/vitest**，绿场用 `package.json` 里的 `node --test tests/` 走完执行与合入。未在日志里单独核到豁免路径的显式事件名，故不宣称 P1.20 豁免路径已验证通过。

### 顺带观察

- **P1.25 `summary` 实值或兜底回填**——本轮是非空实值，走的是「摘要已有实质内容」这一支，不是空摘要兜底分支。冻结放行时摘要非空。
- **验收标准进入 Worker 指令**——合同 `intent.acceptance_criteria` 含两条业主验收，以及「完成后需要你试玩确认」「固定底线清单检查必须全部跑到」等固定项。Worker 日志按验收写了四项文具、勾选、无增删入口。未另核 `kind=worker_instruction` 事件名。
- **P1.22 证据实值**——合入提交含 `Evidence-Sha256`、`Stagent-Evidence-Hash`、`Stagent-Verdict: PASSED`、`Stagent-Evidence-ID: evi_1796312354462_0qrry`。执行事件里 `files_changed_count` 字段不存在，不编造。
- **新标签不带访问钥匙**——**复现**（P1.19 设计如此，只记录）。见 §5.1。
- **底栏端口**——无钥匙打开 `http://127.0.0.1:3011/` 时，底栏绿条写的是「本机服务: http://127.0.0.1:3001」。见 §6。
- 未使用非官方空 `node.id` 任务图探口；没有把驱动用法问题（分解 D-9、合入时用错旧证据导致 `E_OUT_OF_SCOPE`）记成产品缺口。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（显式重试后） | 23:35:04 schema 失败；23:36:15 `POST /intent/retry` accepted；23:36:29 `compiler_applied`，中栏 `scheme-active` revision 1，标题「书桌常备文具清单」 |
| 冻结 | 已冻结 | `scheme-plan-mx7pwcbb-ru0wy8yj`，digest `086cb4730e305f9a29ecc48e36e2ae9adaef82a53f945e51e974e1bade8d08bb`；covered 5 / uncovered 2 |
| 确认开工 | 已批准（需 acknowledgeDirty） | 开工确认 `scheme-start-mx7pyo2y-xl9r2en6`；合同 `contract_1796312298346_4qock`；`AUTO_APPROVAL_FAILED` → `E_WORKTREE_DIRTY` → `acknowledgeDirty=true` 后 `EXECUTING` |
| 执行 | 已执行并通过验收 | `run-worker` 5 文件；`execute` `AUDITED` / `PASSED`（9 条验证命令）；重演证据 `evi_1796312354462_0qrry` |
| 合入 | `MERGED` | 项目 main `22e515af2826058afa7b7a65557520dafc72b377`（23:40:34 Asia/Hong_Kong） |

本轮**走到** `MERGED`，记为**第六次独立证据**。不推翻 P-392 未走通。不宣称产品验收通过或端到端闭环已稳定。

## 5. 浏览器观察（如实）

Safari 在 Tina 本机操作；未用箱桌面浏览器打 Tina 电脑的 localhost。页面所见以裁掉工具栏的截图为准。截图不进本 PR，也不写 token。

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

- 地址：同源 `http://127.0.0.1:3011/`（无 fragment）。时间约 2026-12-03 23:44:24 Asia/Hong_Kong。
- 左上仓库路径仍是占位「（连接 Daemon 后显示仓库路径）」。红字：`Bearer session token required`。另有「还差模型钥匙：请先去配置，配好再回来说话。这里不会假装在干活。」
- 中栏「打开项目」：当前仍是「（连接 Daemon 后显示仓库路径）」；主文案「还没带上访问钥匙。」主路径在右侧「一键重开」。并可见「最近项目」「新建空项目」「选择文件夹」等入口；无钥匙时「最近项目」处为说明文案（连上之后才列出最近打开过的文件夹），未列出既有目录。「新建空项目」输入禁用，按钮为「先一键重开后再新建」。
- 左栏提示还没有文件。
- 右栏：提示这个标签页没带上访问钥匙，有「一键重开（带钥匙）」按钮。
- 底栏：写「本机服务: http://127.0.0.1:3001」，`v0.1 · 有证据才合入`。本标签实际打开的是 3011，底栏端口与地址不一致，见 §6。
- 截图：`01-safari-keyless-window.png`。
- 结论：无钥匙新标签仍不能进入工作台，**与 P1.19 设计如此相符**，只记录。

### 5.2 官方带钥匙打开

- 官方 `POST /api/session/relaunch` 后打开返回的 `launchUrl`（约 23:44:47 Asia/Hong_Kong；汇报与截图均不写 token、不露 fragment；截图已裁掉工具栏）。
- 截到的画面仍提示还没带上访问钥匙，右栏仍有「一键重开（带钥匙）」。中栏标题是「切换项目」，「最近项目」处为「还没有最近项目。可用「新建空项目」「选择文件夹」或粘贴路径打开…」，**没有**既有试玩目录列表，也不是冻结方案或已合入合同卡。
- 不得据此写 P-406 缺口 6 复现，也不得写已修好。本项观察不完整。
- 截图：`02-safari-keyed-window.png`。

### 5.3 成品页

项目合入后已有 `index.html`（以及 `src/app.js`、`src/styles.css`、`package.json`、`tests/static.test.mjs`）。Safari 用 `file://` 打开时弹出系统对话框「确认要加载的文件」（可见绿场目录与 `index.html`），**没有截到渲染后的清单页**。未把该对话框当作成品页。随后在本环境用临时 `python3 -m http.server` 想改走本地 HTTP，进程未能进入 LISTEN，未再为此开长期服务。成品页视觉验收因此 **未截到**。

## 6. 新缺口（现场实测，供 Tina 决定是否立卡；本轮不立卡）

1. 无钥匙打开官方 Daemon `http://127.0.0.1:3011/` 时，工作台底栏绿条显示「本机服务: http://127.0.0.1:3001」，与本标签实际端口不一致。只记录，不现场修，不立卡。
2. （观察限制，不是新缺口结论）带钥匙 relaunch 的首屏与 P-406 缺口 6 的「最近项目列表」未能完整核对，见 §5.2。
3. （观察限制，不是新缺口结论）编译失败窗口的前端横幅与重试按钮未截图核到，见 §3(a)。

未把驱动用法问题记成产品缺口：第一次分解带 `has_modules_yaml=false` 触发 D-9；第一次重演后误用旧证据触发 `E_OUT_OF_SCOPE`。两者按官方签名 / 官方重演证据重试后都走通了。

## 7. 仍挂账（本轮未解除）

- 合同 `MERGED` / 端到端闭环走通一次口径不变；本轮为第六次独立证据（合同 `contract_1796312298346_4qock`，项目 main `22e515af2826058afa7b7a65557520dafc72b377`）。第五次仍是 P-413。不推翻 P-392 未走通。
- P0/P1 收敛口径维持；不宣称风险完全解除。30s 超时阈值未改；方向一（Client 超时微重试）与方向三（阈值动态化）继续挂账；本轮也没有练到超时专用路径。
- CI.2 继续 Hold（P-245）。
- 活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED。
- R23 暂缓。
- Console 拆分与第二批未立卡。
- J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象。
- #344 遗留分支不动（head `b102d1b71adccbc389adb29cf728b2297215032a`）。
- SDK 剩余面挂账未动。
- 待设计项与 `P113-P1-不变量原因` 维持挂账。
- 不自行正式关闭 P-419 / P-416 / TASK-P1.28 / P-406 / 本台账。TASK-P1.31 保持 `NEW_TASK` 待点名。本轮不正式关闭 TASK-P1.32。
- 本线无其他 active 施工卡。本轮不自行立卡、不自行开工下一步候选。

## 8. 测试命令与自证

本 PR 只改文档（`docs/ledger/` 新台账与 README 登记、changelog、版本头与 Sprint 卡位）。不改产品代码，不跑产品单测作为本台账的通过条件。文档 PR 须 13/13 CLEAN（含 Windows Unit、macOS Typecheck、macOS Lint、Docs check）。预存在的 `check:docs` `[card-test-debt]` 警告不「修」。全绿后停，待授权再合入，不自行合入、不用 `--admin`。

## 9. 合入例外补记（#568 以 `--admin` 合入）

> 补记性质：本节为 #568 合入后的如实补记，不改动本台账 §1–§8 的试玩事实与结论口径。§8 所写「须 13/13 CLEAN」「不用 `--admin`」是开 PR 时的预期，实际合入路径与之不同，以本节为准。

- **PR**：[#568](https://github.com/he18718143986-design/IDE/pull/568)，head `3e74632af76ab1334fa14aaee107cb0d42a25c03`，base `bff5d5fdf19ac7a958ce0caab895ad34abeb500f`，纯 docs 4 文件 +194/−0，零产品代码。
- **检查结论**：13 项中 12 项 SUCCESS（含 Windows Unit、macOS Lint、macOS Typecheck、Docs check）；**macOS Unit 未实际执行**，不记为 13/13 全绿。
- **macOS Unit 三次尝试**（run `47143546846`），均因托管 runner 不可用、排队约 15 分钟后被取消，`runner_name` 为空、0 步骤、从未执行，非用例失败：
  1. 第 1 次：2026-12-03T15:51:27Z → 16:06:28Z，cancelled；
  2. 第 2 次：2026-12-03T16:08:39Z → 16:23:40Z，cancelled（job `144397850393`）；
  3. 第 3 次（由我执行重跑）：2026-12-03T17:00:02Z → 17:15:03Z，cancelled（job `144434601647`）。
- **普通合入被挡**：普通 squash 请求被规则集必需检查拒绝（HTTP 405 `Required status check "Unit tests (macos-latest)" is cancelled`）；当时规则集 `main`（id `26435584`）`bypass_actors` 为空、`current_user_can_bypass=never`，未自行修改规则集。
- **授权链**：Tina 拍板走基础设施例外路径 → Tina 本人在 GitHub 网页端为规则集 `main` 的 Bypass list 添加「Repository admin · Always」并保存（`updated_at=2026-12-04T01:33:05+08:00`）→ 直读复核 `bypass_actors=[RepositoryRole id 5, always]`、`current_user_can_bypass=always` → 以管理员绕过 squash 合入。
- **合入结果**：squash `c45abab8e51022b1a1ae7b490c274286f8144862`（父 `bff5d5fdf19ac7a958ce0caab895ad34abeb500f`，线性历史），2026-12-03T17:34:34Z（2026-12-04 01:34:34 Asia/Hong_Kong）。操作者：由我执行（`--admin`，Tina 授权）。
- **善后**：Bypass list 授权是否移除由 Tina 决定，本补记不代为操作。
