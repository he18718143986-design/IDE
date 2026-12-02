# 2026-12-02 官方真实试玩台账（P1.25 方案 summary 空门禁修证 · 绿场从零合入）

> **台账编号**：P-413（预占号当场沿用；P-285 未占用、不改号）。本轮变基到 official main `c657ad8f91405c3c309730d881a4f875d0d3cabd`（TASK-P1.27 施工 / [#549](https://github.com/he18718143986-design/IDE/pull/549)，父提交 `87fd77da0ba49fe0e47406216cb7b016d4aca6f9`）。当场直读新 tip：changelog 顶端仍为 P-414，版本头第 397 条 / 可见 `228.` 仍由 P-414 占用，第 **398** 条 / 可见 **`229.`** 仍空闲，本条沿用该序号。#549 未新占流水号；不覆盖其已落盘施工与专项报告。
> **日期**：2026-12-02（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **诚实口径**：本文件是官方真实试玩记录，**不是产品验收，不是端到端闭环已稳定的声明**。合同 `MERGED`、端到端闭环走通一次口径不变；本轮走到 `MERGED`，记为**第五次独立证据**（前四次：P-379 口径下的既有证据、P-398 合同 `contract_1796132226938_0kxd5`、P-403 合同 `contract_1796182371846_fbtfb`、P-406 合同 `contract_1796187863941_miusc`）。**不推翻 P-392 未走通**。P0/P1 收敛口径维持。不自行立新卡、不自行评估开工。**不正式关闭 P-406 台账**（Tina 本轮未对 #539 落点做正式确认）。

---

## 1. 环境

| 项 | 就地数据 |
| --- | --- |
| 点名 main 前缀 | Tina 写最新 official main 前缀 `4558b4c5`。开场只读核对 official main 尖端完整 SHA 为 `4558b4c5a6007032a584847542fbadfd9f53a487`（`docs: TASK-P1.25 完工回写（方案 summary 空门禁三层修证） (P-412) (#546)`，父提交 `e6eda19fbc899b3e9ba036b698ab46d8b68d0d15`，提交时间 2026-12-02 16:36:21 Asia/Hong_Kong），**前缀吻合**，试玩源码按该完整 SHA 检出，未悄悄换 SHA。该 tip 相对先前 tip `b45847cdfc1445dfed1b3785f49c3a9c1c2fc489`（P-406 / #539 squash）前进 6 个提交（含 P-409 立卡、P-410 立卡、TASK-P1.26 评估、P-411 回写、P1.25 施工 #545、P-412 回写）。P1.25 修证已落盘：施工 squash `e6eda19fbc899b3e9ba036b698ab46d8b68d0d15`，回写即本 tip。现场直读 changelog 最新条 **P-412**，版本头第 396 条 / 可见 `227.`。 |
| 试玩结束后 official main | 写本台账并开 PR 前再核，当时 official main 仍为试玩基线 `4558b4c5a6007032a584847542fbadfd9f53a487`。开 PR 后 tip 先到 `87fd77da0ba49fe0e47406216cb7b016d4aca6f9`（P-414 / #547），再前进到 `c657ad8f91405c3c309730d881a4f875d0d3cabd`（TASK-P1.27 施工 / #549）。本轮变基以 `c657ad8f…` 为基，不回退、不改产品代码，不改写 P-414 原文，不覆盖 #549 已落盘施工与专项报告。 |
| 试玩源码 worktree | `/private/tmp/ide-worktrees/p125-playtest-20261202`，官方 clone 后 `git checkout --detach 4558b4c5a6007032a584847542fbadfd9f53a487`。`npm ci` + `npm run build`（package-dist v0.1.0，commit 4558b4c，`dist/public` 已就绪）。`.tmp/deepseek.env` 只做指向 `/Users/tina/IDE/.tmp/deepseek.env` 的符号链接，不拷贝、不打印。未 pull / reset `/Users/tina/IDE`，也未从该目录拷产品树。 |
| 本轮项目 | 新绿场目录 `/Users/tina/Downloads/stagent-p125-playtest-20261202`（未复用 p123 / p122 / p120 / p114 等旧目录）。`git init -b main`，初始提交 `75ade30b93895544145a08ff38732c7a7feed929`（2026-12-02 16:45:22 Asia/Hong_Kong）。初始 `.gitignore` 仅有 `node_modules/`、`.DS_Store`、`.env` 类，**未**预置忽略 `.tmp/` / `.stagent/`（与 P-406 试玩一致，以便观察脏树 / `E_TARGET_BRANCH_ADVANCED`）。 |
| 本轮 Daemon | 源码 worktree 内官方启动：`tsx bin/stagent.ts open <本轮项目>`。启动于 2026-12-02 **16:45:31**（Asia/Hong_Kong）；launcher pid **35432**，监听后 Daemon pid **35437**，监听约 16:45:40，端口 **3009**（开场确认 3009 空闲；未占用、未改端口）。`GET /health` HTTP **200**：`status=ok`，`version` 0.1.0，`repoRoot=/Users/tina/Downloads/stagent-p125-playtest-20261202`，`currentBranch=main`。绿场默认 `control_mode=GATEWAY_ENFORCED`。本轮结束时仍在运行，未关。既有 3002/17859、3003/28192、3005/75617、3006/2448、3007/15647、3008/20650 全程保留，未杀；3004 已停，未重启；旧 3001 已死 pid 未杀。 |
| UI | 试玩结束后在 Tina 本机用 Safari：先打开无钥匙同源 `http://127.0.0.1:3009/`，再以官方 `POST /api/session/relaunch`（不要求 Bearer）返回的带钥匙 `launchUrl` 打开（地址栏 / 截图已避开 fragment，不写 token；带钥匙截图已裁掉工具栏）；另用 `file://` 打开已合入的 `index.html`。截图保存在 `/Users/tina/Downloads/stagent-p125-playtest-20261202-screenshots/`：`01-safari-keyless-window.png`（无钥匙）、`02-safari-keyed-window.png`（带钥匙，已裁掉工具栏）、`03-safari-product-index.png`（成品页）。所见见 §5。 |

现场保留：P-392 `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201` + `/private/tmp/ide-worktrees/p114-p118-playtest-20261201`；P-398 `/Users/tina/Downloads/stagent-p120-playtest-20261201` + `/private/tmp/ide-worktrees/p120-playtest-20261201`；P1.22 `/Users/tina/Downloads/stagent-p122-playtest-20261202` + `/private/tmp/ide-worktrees/p122-playtest-20261202`；P1.23 `/Users/tina/Downloads/stagent-p123-playtest-20261202` + `/private/tmp/ide-worktrees/p123-playtest-20261202`；第一轮试玩目录与 B 线目录同样保留。本轮目录与 Daemon 3009 结束后原样保留。未把 `.stagent/` 与密钥拷离现场。#344 遗留分支不动。

## 2. 官方路径纪要（新目录）

### 2.1 意图

首轮意图原文（未改述，官方改述次数 **0**；未重复上轮「周末徒步清单」）：

> 帮我做一个『客厅绿植浇水清单』小页面。打开页面后能看到龟背竹、橡皮树、绿萝和虎尾兰这四项；每一项可以勾选已浇水或取消勾选；页面上没有新增或删除条目的入口。用本地纯静态页面加一点点 JS 就行，不要外部分发依赖。

- 回合：`T1` / `seq=1`（2026-12-02 16:46:04 Asia/Hong_Kong）
- `turn_text_sha256`：`149997a2c8af8e009ab11623b590b3bf87a1ddd26d369655c30cd9374ee0f668`
- `POST /api/supervisor/journey` 200（16:46:13），路由 `MAJOR_DRAFT`

### 2.2 意图编译（一次成功，未触发微重试路径）

- 2026-12-02 16:46:14/15 Asia/Hong_Kong（UTC `2026-12-02T08:46:14.688Z`）：`kind=intent_compiler` / `compiler_applied`，`prompt_version=j10.1.0`，`model_id=deepseek-flash`，`elapsed_ms=8563`，`ops=9`。
- 中栏于 16:46:15 `available=true`（attempt 1，poll 1）：`scheme_id=scheme-active`，`scheme_revision=1`，`frozen=false`，**标题**「客厅绿植浇水清单」，**`summary` 为非空模型生成实值**：「做一个纯本地的客厅绿植浇水清单静态页面：打开即可看到龟背竹、橡皮树、绿萝、虎尾兰四项，每项可勾选或取消已浇水状态；不提供新增或删除条目的入口，也不引入任何外部依赖。」`raw_empty=false`。1 个模块「浇水清单页」，无冲突，3 条验收（ITEM-3 四项可见；ITEM-4 可勾选/取消已浇水；ITEM-5 无增删入口）。决策 ITEM-7：「浇水勾选状态需要刷新页面后仍保留吗？」推荐「用浏览器 localStorage 保存勾选状态，刷新后保留」。
- 冻结前当场核对：`raw_summary`、草案 `draft_summary` 与 `resolveSchemeSummaryFallback` 返回值**三者相同**，均为上段非空文本；`raw_empty=false` / `draft_empty=false` / `fallback_empty=false`。兜底函数走的是「有效原摘要」分支，**模块名派生 / 首条验收派生 / 标题兜底等空摘要回填路径本轮未练到**（因为原摘要已有实值）。
- 项目 `.stagent/logs/daemon.jsonl`：编译阶段种类为 http / llm（仅 enrich）/ journey / intent_compiler（仅 `compiler_applied`）/ journey_stage。**无** `compiler_schema_failure_debug`，**无** `compiler_failure`。本轮 schema 失败次数 **0**（对比 P-398 三连、P-403 六连、P-406 零次）。

### 2.3 冻结 / 基线 / 分解

- 确认决策：ITEM-7 取推荐项（localStorage 保留勾选）。
- 冻结（16:46:15）：`confirmation_id` / `snapshot_id` = `scheme-plan-mx5vswu0-ilom3o29`，digest `7b0d45eeff319064f32a0a9abfc261daf2935aedad2e25b9d6b8b9a1be29347b`，`trust_tier=standard`，`frozen_quotes_count=1`，回链 **覆盖 5 / 未覆盖 2**。中栏随后 `frozen=true`。标题、模块与**非空 `summary`** 一并冻结；**未**出现 `summary=""` 仍放行冻结。
- `ensure-minimal` HTTP 200，创建精简 PAB `pab-scheme-active`。`ensure-full` HTTP 422 / `E_PAB_NOT_READY`：「这个需求可以用精简架构基线，请走精简路径。」（与 P-403 / P-406 精简路径一致。）
- `decompose` ok，`model_calls=0`，里程碑「第一期」，合同桩「浇水清单页」。

### 2.4 确认开工

- 合同号：`contract_1796201175161_0ch1z`
- 开工确认：`scheme-start-mx5vswvt-9roq9j0j`
- `control_mode=GATEWAY_ENFORCED`（`worker_spec`）
- 创建（16:46:15）：`lifecycle_state=PENDING_APPROVAL`，`admission_decision=AUTO_APPROVAL_FAILED`
- 首次 `approve`（16:46:15，无 `acknowledgeDirty`）：HTTP 409 / `E_WORKTREE_DIRTY`，提示未提交改动「`.tmp/`」
- 官方二次批准（16:47:04）：`acknowledgeDirty=true`，`reviewer=stagent-auto` → `lifecycle_state=EXECUTING`，`approval.status=APPROVED`，`approved_by=stagent-auto`

### 2.5 执行

- `run-worker`（16:47:04–16:47:26）：应用 `index.html`、`src/styles.css`、`src/app.js`、`package.json`；未写 `tsconfig.json` / `vitest.config.*` / `tests/**`。
- `daemon.jsonl`：`kind=worker_instruction`，`system_prompt_sha256=39794b8ec2c297a85eed636f4295dfeb4817640837b20ca82941f15bf73ebd58`，`system_prompt_length=3461`，`section_titles` 含「验收标准（acceptance_criteria）」；只记哈希/长度/标题，**未**写入完整 `system_prompt`。
- 任务图 illuminate 出现 `E_GRAPH_UNKNOWN_NODE` / 空 `node.id`：与 P-403 / P-406 相同，属驱动脚本用法问题，不作为产品新缺口立卡；执行仍继续。
- `execute`（16:47:32）：`lifecycle_state=AUDITED`，证据 `evi_1796201251700_v6uzz`。实值：`diff_stat` 为 `52\t0\tindex.html\n7\t0\tpackage.json\n117\t0\tsrc/app.js\n161\t0\tsrc/styles.css`；`patch_fingerprint=4231df902c5941cbc98b393ed8974b20c43dcfb836d470e00af342a7138d9158`（非空，也不是空内容哈希 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）；`scope_audit.files_changed` 数组长度 **4**；**无** `files_changed_count` 字段。`git.base_commit_sha=75ade30b93895544145a08ff38732c7a7feed929`，`git.task_commit_sha=b2b0c28aca93ea2cda223529de0226003ae37d82`。无 `E_TEST_CONFIG_MUTATED`，无 `E_PATCH_POST_INVARIANT`。

### 2.6 合入

- 第一次 merge（16:47:32）：HTTP 400 / `E_MAIN_TREE_DIRTY`，提示 `.tmp/deepseek.env`。
- 操作者按 P-398/P-403/P-406 先例，只把 `.tmp/` 与 `.stagent/` 写入项目 `.gitignore` 并提交 `697745c4b51c408f5ff6f90f82b88be08bd0f2e1`（2026-12-02 16:47:48 +0800），**不提交** env 或 session-token。
- 第二次 merge（16:47:57）：HTTP 409 / `E_TARGET_BRANCH_ADVANCED`，`target_head=697745c4b51c408f5ff6f90f82b88be08bd0f2e1`，`base_head=75ade30b93895544145a08ff38732c7a7feed929`，选项含 `REPLAY_ON_CURRENT_BASELINE`。
- 官方 `POST .../merge-decision` `decision=REPLAY_ON_CURRENT_BASELINE` HTTP 200，新证据 `evi_1796201282370_d0nhd`；指纹与 diff 与执行证据相同，基线改为 `697745c4…`，task `8a2d88d65ff02b413ec2d07d52651a8d7b972727`。
- 第三次 merge（16:48:02）HTTP 200：`lifecycle_state=MERGED`，项目 main `47bc0f8c6535a0113ee470ed58dec2dfda8c3a5a`，说明 `feat(1796201175161_0ch1z): 客厅绿植浇水清单`（2026-12-02 16:48:02 +0800），变更 `.gitignore`、`README.md`、`index.html` +52、`package.json` +7、`src/app.js` +117、`src/styles.css` +161，`worktreeRemoved=true`。合入所用证据 id 为重演后的 `evi_1796201282370_d0nhd`。

## 3. 两项验证与顺带观察

### (a) summary 实值（set_summary 必填 + 展示层兜底回填）——通过

- **通过的部分**：冻结前 `scheme.summary` 为模型生成的非空实值（见 §2.2 全文），审查面板不再空洞；API / 草案 / `resolveSchemeSummaryFallback` 三者一致且 `raw_empty=false`。冻结成功时 summary 不是 `""`，**不能**记「修证未生效」。合同 `intent.description` 亦带同一段实值摘要。
- **未练到的部分**：因原摘要已有实值，`resolveSchemeSummaryFallback` 的空摘要兜底分支（模块名派生 / 首条验收派生 / 标题兜底）本轮未触发。不把本轮写成「兜底回填路径已在真流程练到」。
- 判定：**通过**（冻结前 stored/API `summary` 有实值，未再放行 `summary=""`）。不宣称 schema/门禁已改（P-412 诚实口径仍成立：修证是提示词必填 + 展示层兜底，`isReviewableScheme` 宽容条件未改）。

### (b) P1.23 微重试观察——部分通过 / 未触发重试路径

- **通过的部分**：本轮意图编译 **一次成功**，schema 失败次数 **0**，中栏 poll 1 即可用；相较 P-398（三连）与 P-403（六连）连败未再现。未做官方改述。
- **未练到的部分**：因一次成功，**未触发重试路径**。`daemon.jsonl` 无 `compiler_schema_failure_debug`，也无微重试自愈记录。按 P1.23 实现，该脱敏日志只在微重试仍失败时落盘（`attempts: 2`）；一次成功因此不会出现该日志。
- 判定：**部分通过**（一次成功属实；微重试与脱敏失败日志路径未练到）。不得宣称该路径已在真实流程中被验证。

### P-406 缺口复现表

逐条：复现 / 未复现 / 未练到。本轮只记录，不立卡、不评估开工，也不正式关闭 P-406。

1. schema 连败 + 中栏长时间空白——**未复现**。一次 `compiler_applied`，中栏 poll 1 可用。因未触发失败/重试，不能把本轮记成微重试自愈证据。
2. 绿场未跟踪 `.tmp/` 导致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`——**复现**。官方 `acknowledgeDirty=true` 后进入 `EXECUTING`。
3. 清 `E_MAIN_TREE_DIRTY`（gitignore 提交）后出现 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`——**复现**。重演后新证据再 merge 到 `MERGED`。
4. 冻结 backlink uncovered count——**复现**。本轮未覆盖 **2**（P-406 为 3，P-403 为 1）。仍成功冻结。
5. 编译成功后 scheme `summary` 为空（标题与模块在仍可冻结）——**未复现**。本轮 `summary` 有模型生成实值，这是 P1.25 本轮要验证的目标。
6. 带钥匙 relaunch 后中栏首屏是「最近项目」而非冻结方案或已合入合同——**复现**。见 §5.2。
7. Worker 未写 tsconfig/vitest，P1.20(a) 豁免路径未练到——**未练到**。工人写了 `index.html` / `src/*` / `package.json`，项目 main 无测试配置文件，无 `E_TEST_CONFIG_MUTATED`。

### 顺带观察

- **P1.20 绿场豁免**——**未练到**（工人仍不写测试配置，豁免路径未触发）。
- **验收标准进入 Worker 指令**——**通过**。`kind=worker_instruction`，章节含「验收标准（acceptance_criteria）」；只记哈希 / 长度 / 标题，不写完整 prompt。产出与验收一致：四项写死、可勾选已浇水、无增删、无外部分发依赖。
- **被拒补丁落 journal**——**未练到**。本轮没有 `E_PATCH_POST_INVARIANT`，按纪律不人为砸不变量。
- **P1.22 证据实值**——**通过**。执行证据与重演证据均有实值 `diff_stat` / `patch_fingerprint` / `files_changed` 数组长度 4；无 `files_changed_count` 字段（不编造）；指纹不是空哈希。
- **新标签不带访问钥匙**——**复现**（P1.19 设计如此，只记录）。见 §5.1。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（第一次用户回合即成功） | 中栏 available，1 模块，修订 1，标准档；`compiler_applied` 一次；非空 `summary`；见 §2.2 |
| 冻结 | 成功 | `scheme-plan-mx5vswu0-ilom3o29`，digest `7b0d45eeff319064f32a0a9abfc261daf2935aedad2e25b9d6b8b9a1be29347b`；中栏 `frozen=true`；回链覆盖 5 / 未覆盖 2；`summary` 为非空实值 |
| 确认开工 | 成功（先自动批准失败，后官方 acknowledgeDirty 批准） | 合同 `contract_1796201175161_0ch1z`；创建时 `AUTO_APPROVAL_FAILED` / `PENDING_APPROVAL` / `E_WORKTREE_DIRTY`；16:47:04 `acknowledgeDirty` 后 `APPROVED` / `EXECUTING` / `stagent-auto` / `GATEWAY_ENFORCED` |
| 执行 | 跑完 | `run-worker` 应用 4 个文件；`execute` 200，`AUDITED`，证据 `evi_1796201251700_v6uzz` 已有实值；无 `E_TEST_CONFIG_MUTATED` |
| 合入 | `MERGED` | 先 `E_MAIN_TREE_DIRTY`，gitignore 后 `E_TARGET_BRANCH_ADVANCED`，官方 `REPLAY_ON_CURRENT_BASELINE` 后证据 `evi_1796201282370_d0nhd`，项目 main `47bc0f8c6535a0113ee470ed58dec2dfda8c3a5a` |

本轮走到 `MERGED`，记为**第五次独立证据**。不推翻 P-392 未走通。不宣称产品验收通过或端到端闭环已稳定。

## 5. 浏览器看成品（如实）

Safari 在 Tina 本机操作；未用箱桌面浏览器打 Tina 电脑的 localhost。页面所见以截图为准。

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

- 地址：同源 `http://127.0.0.1:3009/`（地址栏为 `127.0.0.1`，无 fragment）。
- 顶部项目名 `stagent-p125-playtest-20261202`，红字：`Bearer session token required`。
- 中栏：「还没带上访问钥匙。」主路径在右侧「一键重开」。并可见「最近项目」「新建空项目」等入口；无钥匙时「最近项目」处为说明文案（连上之后才列出最近打开过的文件夹），未列出既有目录。
- 左栏提示还没有文件（无钥匙未列出已合入文件）。
- 右栏：提示这个标签页没带上访问钥匙，有「一键重开（带钥匙）」按钮。
- 底栏：本机服务 `http://127.0.0.1:3009`，`v0.1 · 有证据才合入`。
- 截图：`01-safari-keyless-window.png`。
- 结论：无钥匙新标签仍不能进入已合入合同工作台，**与 P1.19 设计如此相符**，只记录。

### 5.2 官方带钥匙打开

- 官方 `POST /api/session/relaunch` 200，`reused=true`，`sameOrigin=true`，`port=3009`，`path` 为本轮绿场目录；`launchUrl` 已就地写入 0600 文件，汇报与截图均不写 token、不露 fragment（带钥匙截图已裁掉工具栏）。
- 左栏文件树可见：`.gitignore`、`README.md`、`index.html`、`package.json`、`src/app.js`、`src/styles.css`。
- **中栏首屏是「最近项目」列表**（可见既有试玩目录如 `stagent-p120-playtest-20261201`、`stagent-p114-p118-playtest-20261201`、`stagent-p113-nonce-baseline-20261130`、`stagent-p112-playtest-20261130` 等条目），**不是**冻结方案或已合入合同卡。P-406 缺口 6 **复现**。
- 右栏「AI 对话」可输入；底栏同上，端口 3009。
- 截图：`02-safari-keyed-window.png`。

### 5.3 成品页（Safari 打开已合入的 `index.html`）

- 首次 `file://` 时 Safari 弹出本机文件确认对话框，点「打开」后进入页面（浏览器门禁，不是产品缺口）。
- 窗口标题与页内标题：**客厅绿植浇水清单**。提示「勾选表示今天已经浇过水，取消勾选即恢复为待浇水。」
- 四项：龟背竹、橡皮树、绿萝、虎尾兰，各有勾选框，状态「待浇水」；页脚「已浇水 0 / 4 项」。
- 未见新增或删除条目的入口。
- 源码为本地纯静态页面：`index.html` 引用本地 `./src/styles.css` 与 `./src/app.js`，无 CDN / `https` 外链；`package.json` 为 private、scripts 为空，说明无外部依赖；勾选状态按已确认的 ITEM-7 使用 localStorage。
- 截图：`03-safari-product-index.png`（地址栏为项目内 `file://…/index.html`，无 token）。

## 6. 新缺口（现场实测，供 Tina 决定是否立卡；本轮不立卡）

本轮**没有超出既有 P-406 缺口清单的新产品缺口**需要另立卡。下列为 P-406 缺口在本轮的复现结论，作为追加现场证据；定性与是否修证仍待拍板。**不正式关闭 P-406**，也不自行立新卡、不自行开工下一步候选。

1. （本轮未复现）schema 连败 + 中栏长时间空白——一次成功；微重试路径仍未练到。
2. （复现）未跟踪 `.tmp/` 致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`。
3. （复现）gitignore 提交清 `E_MAIN_TREE_DIRTY` 后 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`。
4. （复现）冻结回链未覆盖计数（本轮 2）。
5. （本轮未复现）方案 `summary` 为空仍可冻结——本轮 summary 有模型生成实值；空摘要兜底回填路径本身未练到。
6. （复现）带钥匙 relaunch 中栏首屏是「最近项目」。
7. （仍未练到）Worker 未写测试配置，P1.20(a) 豁免路径未练到。

驱动脚本任务图 `node.id` 为空导致 `E_GRAPH_UNKNOWN_NODE` 与 P-403 / P-406 相同，记为驱动用法问题，不作为产品新缺口。

## 7. 仍挂账（本轮未解除）

- 合同 `MERGED` / 端到端闭环走通一次口径不变（本轮为第五次独立证据）；不推翻 P-392 未走通。
- P0/P1 收敛口径维持；不宣称风险完全解除。
- CI.2 继续 Hold（P-245）。
- 活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED。
- R23 暂缓。
- Console 拆分与第二批未立卡。
- J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象。
- #344 遗留分支不动（head `b102d1b71adccbc389adb29cf728b2297215032a`）。
- SDK 剩余面挂账未动。
- 待设计项与 `P113-P1-不变量原因` 维持挂账。
- TASK-P1.24 / TASK-P1.25 / TASK-P1.26 已在此前完工核销；本轮是 P1.25 修证后的真实试玩验证，不是再施工。不正式关闭 P-406 或本台账。
- 本线无其他 active 施工卡。本轮不自行立卡、不自行开工下一步候选。

## 8. 测试命令与自证

本 PR 只改文档（`docs/ledger/` 新台账与 README 登记、changelog、版本头与 Sprint 卡位）。不改产品代码，不跑产品单测作为本台账的通过条件。文档 PR 须 13/13 CLEAN（含 Windows Unit 与 macOS Typecheck）。预存在的 `check:docs` `[card-test-debt]` 警告不「修」。全绿后停，待授权再合入，不自行合并。
