# 2026-12-02 官方真实试玩台账（P1.23 意图编译器鲁棒性 · 绿场从零合入）

> **台账编号**：P-406（预占号当场沿用；P-285 未占用、不改号）。现场直读最新流水为 P-408（TASK-P1.24 完工回写，版本头第 391 条 / 可见 `222.`）；本条顺延为版本头第 **392** 条 / 可见 **`223.`**。
> **日期**：2026-12-02（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **诚实口径**：本文件是官方真实试玩记录，**不是产品验收，不是端到端闭环已稳定的声明**。合同 `MERGED`、端到端闭环走通一次口径不变；若本轮走到 `MERGED`，记为**第四次独立证据**（前三次：P-379 口径下的既有证据、P-398 合同 `contract_1796132226938_0kxd5`、P-403 合同 `contract_1796182371846_fbtfb`）。**不推翻 P-392 未走通**。P0/P1 收敛口径维持。不自行立新卡、不自行评估开工；P-407 已为 P-403 七条缺口立纯评估型卡 TASK-P1.24，**立卡 ≠ 开工**，本轮不点名开工该卡。

---

## 1. 环境

| 项 | 就地数据 |
| --- | --- |
| 点名 main 前缀 | Tina 写最新 main `42f0a2c9`。开场只读核对 official main 尖端完整 SHA 为 `42f0a2c94632d0d01d9bbba889b31e3f47d47732`（`docs(P-405): TASK-P1.23 完工回写 · 意图编译器鲁棒性三条 (#536)`，父提交 `0b7f4b511d079e93b4297f9b8d1b460a3d6aae39`），**前缀吻合**，试玩源码按该完整 SHA 检出，未悄悄换 SHA。 |
| 试玩结束后 official main | 写本台账前再核，official main 已前进到 `fb339f2e4b4a54bd606e1beeb9665d3b392449cf`（`docs(specs): 立卡 TASK-P1.24 · P-403 试玩七条新缺口深化评估 (P-407) (#537)`，父提交正是试玩所用 `42f0a2c94632d0d01d9bbba889b31e3f47d47732`）。文档 PR 以该新尖端为基，不回退、不改产品代码。 |
| 试玩源码 worktree | `/private/tmp/ide-worktrees/p123-playtest-20261202`，官方 clone 后 `git checkout --detach 42f0a2c94632d0d01d9bbba889b31e3f47d47732`。`npm ci` + `npm run build`。`.tmp/deepseek.env` 只做指向 `/Users/tina/IDE/.tmp/deepseek.env` 的符号链接，不拷贝、不打印。未 pull / reset `/Users/tina/IDE`，也未从该目录拷产品树。 |
| 本轮项目 | 新绿场目录 `/Users/tina/Downloads/stagent-p123-playtest-20261202`（未复用 p122 / p120 / p114 等旧目录）。`git init -b main`，初始提交 `d3dd2170f78979f118c35538647e836d2dd470fe`（2026-12-02 13:02:20 Asia/Hong_Kong）。初始 `.gitignore` 仅有 `node_modules/`、`.DS_Store`、`.env` 类，**未**像 P-398 目录那样预置忽略 `.tmp/` / `.stagent/`（以便观察 P-403 缺口 2/3 是否复现）。 |
| 本轮 Daemon | 源码 worktree 内官方启动：`tsx bin/stagent.ts open <本轮项目> --port 3008 --no-browser`。启动于 2026-12-02 13:02:37（Asia/Hong_Kong）；launcher pid **20642**，监听后 Daemon pid **20650**，监听约 13:02:49，端口 **3008**，`GET /health` HTTP **200**：`status=ok`，`version` 0.1.0，`repoRoot=/Users/tina/Downloads/stagent-p123-playtest-20261202`，`currentBranch=main`，当时 `activeContracts=[]`。日志：「已加载 0 项本机变量」「L1 补全: 已启用（DeepSeek / OpenAI 兼容口）」。因已 `npm run build`，控制台地址为同源 `http://127.0.0.1:3008`。本轮结束时仍在运行，未关。既有 3002/17859、3003/28192、3005/75617、3006/2448、3007/15647 全程保留。 |
| UI | 试玩结束后在 Tina 本机用 Safari：先打开无钥匙同源 `http://127.0.0.1:3008/`，再以官方 `POST /api/session/relaunch`（不要求 Bearer）返回的带钥匙 `launchUrl` 打开（地址栏 / 截图已避开 fragment，不写 token）；另用 `file://` 打开已合入的 `index.html`。截图保存在 `/Users/tina/Downloads/stagent-p123-playtest-20261202-screenshots/`：`01-safari-keyless-window.png`（无钥匙）、`02-safari-keyed-window.png`（带钥匙，已裁掉工具栏）、`03-safari-product-index.png`（成品页）。所见见 §5。 |

## 2. 官方路径纪要（新目录）

### 2.1 意图

首轮意图原文（未改述，官方改述次数 **0**）：

> 帮我做一个『周末徒步清单』小页面。打开页面后能看到登山鞋、水壶、地图和雨衣这四项；每一项可以勾选已打包或取消勾选；页面上没有新增或删除条目的入口。用本地纯静态页面加一点点 JS 就行，不要外部分发依赖。

- 回合：`T1` / `seq=1`（2026-12-02 13:04:08 Asia/Hong_Kong）
- `turn_text_sha256`：`6c997614468195ec72e78bf335d7280be351224c583d92a600b8bec77dee8285`
- `POST /api/supervisor/journey` 200（13:04:11），路由 `MAJOR_DRAFT`

### 2.2 意图编译（一次成功，未触发微重试路径）

- 2026-12-02 13:04:23 Asia/Hong_Kong（UTC `2026-12-02T05:04:23.578Z`）：`kind=intent_compiler` / `compiler_applied`，`prompt_version=j10.1.0`，`model_id=deepseek-flash`，`elapsed_ms=14308`，`ops=10`。
- 中栏于同一时刻 `available=true`（attempt 1，poll 6，约在 journey 后 12 秒）：`scheme_id=scheme-active`，`scheme_revision=1`，`frozen=false`，**标题**「周末徒步清单」，**`summary=""`（空）**，1 个模块「周末徒步清单页」，无冲突，4 条验收（登山鞋/水壶/地图/雨衣四项且仅这四项；可勾选/取消；无增删入口；本地纯静态无外部依赖）。
- 项目 `.stagent/logs/daemon.jsonl`：**无** `compiler_schema_failure_debug`，**无** `compiler_failure`。本轮 schema 失败次数 **0**（对比 P-398 三连、P-403 六连）。
- 同日志中与编译相关的模型调用：`kind=llm` / `source=enrich`（deepseek-flash）一次；未见单独的编译器 `llm` 行。按 P1.23 实现，`compiler_schema_failure_debug` 仅在「初次 schema 失败且 1 次微重试仍失败」时落盘（`attempts: 2`）；一次成功因此不会出现该日志，也**未练到**微重试自愈。

### 2.3 冻结 / 基线 / 分解

- 确认决策：勾选状态刷新后不保留（ITEM-9，取推荐项）。
- 冻结（13:04:23）：`confirmation_id` / `snapshot_id` = `scheme-plan-mx5nvlu0-brem8nfd`，digest `d14166a901da80b61ec53b03885dd9f98ab80cf254dc37933f87ea9e1bfb8a5c`，`trust_tier=standard`，`frozen_quotes_count=1`，回链 **覆盖 6 / 未覆盖 3**。中栏随后 `frozen=true`。标题与模块在，空 `summary` 仍可冻结。
- `ensure-minimal` HTTP 200，创建精简 PAB `pab-scheme-active`。`ensure-full` HTTP 422 / `E_PAB_NOT_READY`：「这个需求可以用精简架构基线，请走精简路径。」（与 P-403 精简路径一致，与 P-398 多模块路径相反。）
- `decompose` ok，里程碑「第一期」，合同桩「周末徒步清单页」。

### 2.4 确认开工

- 合同号：`contract_1796187863941_miusc`
- 开工确认：`scheme-start-mx5nvlvp-i6l13kvg`
- `control_mode=GATEWAY_ENFORCED`（`worker_spec`）
- 创建（13:04:23）：`lifecycle_state=PENDING_APPROVAL`，`admission_decision=AUTO_APPROVAL_FAILED`
- 首次 `approve`（13:04:24，无 `acknowledgeDirty`）：HTTP 409 / `E_WORKTREE_DIRTY`，`dirty_files=[".tmp/"]`（未跟踪的环境符号链接目录），`dirty_exclusions=[".tmp/"]`
- 官方二次批准（13:06:21）：`acknowledgeDirty=true`，`reviewer=stagent-auto` → `lifecycle_state=EXECUTING`，`approval.status=APPROVED`，`approved_by=stagent-auto`，`approved_at=2026-12-02T05:06:21.120Z`

### 2.5 执行

- `run-worker`（13:06:21–13:06:29）：`applied=true`，变更路径仅 `index.html`；未改 `package.json`，未写 `tsconfig.json` / `vitest.config.*` / `tests/**`。`blockers=[]`。模型 `deepseek-flash`。
- `daemon.jsonl`：`kind=worker_instruction`（`ts=2026-12-02T05:06:21.197Z`），`system_prompt_sha256=5e682fd207f53fd69c016d0a0a50c548ad7358960d1e7a166a76fcaea75f8116`，`system_prompt_length=3352`，`section_titles` 含「验收标准（acceptance_criteria）」等 12 节；只记哈希/长度/标题，**未**写入完整 `system_prompt`。
- 任务图 illuminate 四次 `E_GRAPH_UNKNOWN_NODE` / `node_id 不能为空`：与 P-403 相同，属驱动脚本用空 `node.id` 的用法问题，不作为产品新缺口立卡；执行仍继续。
- `execute`（13:06:34）：`lifecycle_state=AUDITED`，证据 `evi_1796187994457_si9c6`。实值：`diff_stat` 为 `146\t0\tindex.html`；`patch_fingerprint=eb9f4528131be4eb3bf40fddf67914ca6e51310826d1cb052325b05dbd614a8b`（非空，也不是空内容哈希 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）；`scope_audit.files_changed` 数组长度 1（`index.html` +146/−0）；**无** `files_changed_count` 字段。`git.base_commit_sha=d3dd2170f78979f118c35538647e836d2dd470fe`，`git.task_commit_sha=da14d3323af88f7c4d951e397715c1ac844319d7`。无 `E_TEST_CONFIG_MUTATED`，无 `E_PATCH_POST_INVARIANT`。

### 2.6 合入

- 第一次 merge（13:06:34）：HTTP 400 / `E_MAIN_TREE_DIRTY`，提示 `.tmp/deepseek.env`。
- 操作者按 P-398/P-403 先例，只把 `.tmp/` 与 `.stagent/` 写入项目 `.gitignore` 并提交 `30233fd7407f252692b260676631b432c71c7854`（2026-12-02 13:06:49 +0800，说明 `chore: ignore .tmp/ and .stagent/ local files`），**不提交** env 或 session-token。
- 第二次 merge（13:07:12）：HTTP 409 / `E_TARGET_BRANCH_ADVANCED`，`target_head=30233fd7407f252692b260676631b432c71c7854`，`base_head=d3dd2170f78979f118c35538647e836d2dd470fe`，选项含 `REPLAY_ON_CURRENT_BASELINE`。
- 官方 `POST .../merge-decision` `decision=REPLAY_ON_CURRENT_BASELINE`（13:07:12）HTTP 200，新证据 `evi_1796188037501_c68le`；指纹与 diff 与执行证据相同，基线改为 `30233fd7…`，task `1610b7ca7e3aaf07e06290d59548be945acb9f13`。
- 第三次 merge（13:07:17）HTTP 200：`lifecycle_state=MERGED`，项目 main `b54f2b26576c5d900fb13f078047ffb65d184d9f`，说明 `feat(1796187863941_miusc): 周末徒步清单`（2026-12-02 13:07:17 +0800），`index.html` +146，`worktreeRemoved=true`。合入所用证据 id 为重演后的 `evi_1796188037501_c68le`。

## 3. 两项验证与顺带观察

### (a) schema 连败观察（预处理容错 / 限 1 次带反馈微重试）——部分通过

- **通过的部分**：本轮意图编译 **一次成功**，schema 失败次数 **0**，中栏约 12 秒内可用；相较 P-398（三连）与 P-403（六连）连败未再现。未做官方改述。
- **未练到的部分**：因一次成功，**未触发重试路径**。`daemon.jsonl` 无 `compiler_schema_failure_debug`，也无微重试自愈记录。按 P1.23 实现，该脱敏日志只在微重试仍失败时落盘，本轮路径与设计一致，但不能作为「微重试自愈已在真流程练到」的证据。
- 判定：**部分通过**（连败减少 / 一次成功属实；微重试与脱敏失败日志路径未练到）。不宣称 P1.23 已在真实流程中验证微重试自愈。

### (b) P-403 七条缺口复现观察

逐条：复现 / 未复现 / 未练到。本轮只记录，不立卡、不评估开工。P-407 已为这七条立纯评估型卡 TASK-P1.24（立卡 ≠ 开工）。

1. schema 连败 + 中栏长时间空白（同时看 P1.23 是否改善）——**未复现**。一次 `compiler_applied`，中栏未长时间空白。与 P1.23 交付后的改善方向相容，但因未触发失败/重试，不能把本轮记成微重试自愈证据。
2. 绿场未跟踪 `.tmp/` 导致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`——**复现**。官方 `acknowledgeDirty=true` 后进入 `EXECUTING`。
3. 清 `E_MAIN_TREE_DIRTY`（gitignore 提交）后出现 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`——**复现**。重演后新证据再 merge 到 `MERGED`。
4. 冻结 backlink uncovered count——**复现**。本轮未覆盖 **3**（P-403 为 1）。仍成功冻结。
5. 编译成功后 scheme `summary` 为空（标题与模块在仍可冻结）——**复现**。`summary=""`，标题「周末徒步清单」、1 模块，冻结成功。
6. 带钥匙 relaunch 后中栏首屏是「最近项目」而非冻结方案或已合入合同——**复现**。见 §5.2。
7. Worker 未写 tsconfig/vitest，P1.20(a) 豁免路径未练到——**复现 / 未练到**。工人只写 `index.html`，项目 main 无测试配置文件，无 `E_TEST_CONFIG_MUTATED`。

### 顺带观察

- **P1.20 绿场豁免**——**未练到**（工人仍不写测试配置，豁免路径未触发）。
- **验收标准进入 Worker 指令**——**通过**。`kind=worker_instruction`，章节含「验收标准（acceptance_criteria）」；只记哈希 / 长度 / 标题，不写完整 prompt。产出与验收一致：四项写死、可勾选、无增删、无外部分发依赖。
- **被拒补丁落 journal**——**未练到**。本轮没有 `E_PATCH_POST_INVARIANT`，按纪律不人为砸不变量。
- **P1.22 证据实值**——**通过**。执行证据与重演证据均有实值 `diff_stat` / `patch_fingerprint` / `files_changed` 数组长度 1；无 `files_changed_count` 字段（不编造）；指纹不是空哈希。
- **新标签不带访问钥匙**——**复现**（P1.19 设计如此，只记录）。见 §5.1。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（第一次用户回合即成功） | 中栏 available，1 模块，修订 1，标准档；`compiler_applied` 一次；见 §2.2 |
| 冻结 | 成功 | `scheme-plan-mx5nvlu0-brem8nfd`，digest `d14166a9…1bfb8a5c`；中栏 `frozen=true`；回链覆盖 6 / 未覆盖 3；`summary` 为空 |
| 确认开工 | 成功（先自动批准失败，后官方 acknowledgeDirty 批准） | 合同 `contract_1796187863941_miusc`；创建时 `AUTO_APPROVAL_FAILED` / `PENDING_APPROVAL` / `E_WORKTREE_DIRTY`；13:06:21 `acknowledgeDirty` 后 `APPROVED` / `EXECUTING` / `stagent-auto` / `GATEWAY_ENFORCED` |
| 执行 | 跑完 | `run-worker` 200，`applied=true`，仅 `index.html`；`execute` 200，`AUDITED`，证据 `evi_1796187994457_si9c6` 已有实值；无 `E_TEST_CONFIG_MUTATED` |
| 合入 | `MERGED` | 先 `E_MAIN_TREE_DIRTY`，gitignore 后 `E_TARGET_BRANCH_ADVANCED`，官方 `REPLAY_ON_CURRENT_BASELINE` 后证据 `evi_1796188037501_c68le`，项目 main `b54f2b26576c5d900fb13f078047ffb65d184d9f` |

本轮走到 `MERGED`，记为**第四次独立证据**。不推翻 P-392 未走通。不宣称产品验收通过或端到端闭环已稳定。

## 5. 浏览器看成品（如实）

Safari 在 Tina 本机操作；未用箱桌面浏览器打 Tina 电脑的 localhost。Apple Events 的 `do JavaScript` 因 Safari「允许来自 Apple 事件的 JavaScript」未开启而不可用，页面所见以截图为准。

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

- 地址：同源 `http://127.0.0.1:3008/`（地址栏为 `127.0.0.1`，无 fragment）。
- 顶部红字：`Bearer session token required`。
- 中栏：「还没带上访问钥匙。」主路径在右侧「一键重开」。并可见「最近项目」「新建空项目」等入口。
- 左栏提示还没有文件（无钥匙未列出已合入文件）。
- 右栏：提示这个标签页没带上访问钥匙，有「一键重开（带钥匙）」按钮。
- 底栏：本机服务 `http://127.0.0.1:3008`，`v0.1 · 有证据才合入`。
- 截图：`01-safari-keyless-window.png`。
- 结论：无钥匙新标签仍不能进入已合入合同工作台，**与 P1.19 设计如此相符**，只记录。

### 5.2 官方带钥匙打开

- 官方 `POST /api/session/relaunch` 200，`reused=true`，`sameOrigin=true`，`port=3008`，`path` 为本轮绿场目录；`launchUrl` 已就地写入 0600 文件，汇报与截图均不写 token、不露 fragment（带钥匙截图已裁掉工具栏）。
- 左栏文件树可见：`.gitignore`、`README.md`、`index.html`。
- **中栏首屏是「最近项目」列表**（可见既有试玩目录等条目），**不是**冻结方案或已合入合同卡。P-403 缺口 6 **复现**。
- 右栏「AI 对话」可输入；底栏同上，端口 3008。
- 截图：`02-safari-keyed-window.png`。

### 5.3 成品页（Safari 打开已合入的 `index.html`）

- 首次 `file://` 时 Safari 弹出「确认要加载的文件」本机文件对话框，点「打开」后进入页面（浏览器门禁，不是产品缺口）。
- 窗口标题与页内标题：**周末徒步清单**。提示「出发前逐项确认，勾选表示已装包。」
- 四项：登山鞋、水壶、地图、雨衣，各有勾选框；状态「已打包 0 / 4」。
- 未见新增或删除条目的入口。
- 源码为单文件纯静态 HTML + 内联 CSS/JS，无 `<script src>` / 外链 CDN。
- 截图：`03-safari-product-index.png`（地址栏为项目内 `file://…/index.html`，无 token）。

## 6. 新缺口（现场实测，供 Tina 决定是否立卡；本轮不立卡）

本轮**没有超出 P-403 七条范围的新产品缺口**需要另立卡。下列为 P-403 七条在本轮的复现结论，作为追加现场证据；定性与是否修证仍待拍板。P-407 已立 `TASK-P1.24` 纯评估型卡覆盖这七条，**本轮不自行开工该卡，也不另立新卡**。

1. （本轮未复现）schema 连败 + 中栏长时间空白——P1.23 修证后本轮一次成功；微重试路径仍未练到。
2. （复现）未跟踪 `.tmp/` 致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`。
3. （复现）gitignore 提交清 `E_MAIN_TREE_DIRTY` 后 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`。
4. （复现）冻结回链未覆盖计数（本轮 3）。
5. （复现）方案 `summary` 为空仍可冻结。
6. （复现）带钥匙 relaunch 中栏首屏是「最近项目」。
7. （仍未练到）Worker 未写测试配置，P1.20(a) 豁免路径未练到。

驱动脚本任务图 `node.id` 为空导致 `E_GRAPH_UNKNOWN_NODE` 与 P-403 相同，记为驱动用法问题，不作为产品新缺口。

## 7. 仍挂账（本轮未解除）

- 合同 `MERGED` / 端到端闭环走通一次口径不变（本轮为第四次独立证据）；不推翻 P-392 未走通。
- P0/P1 收敛口径维持；不宣称风险完全解除。
- CI.2 继续 Hold（P-245）。
- 活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED。
- R23 暂缓。
- Console 拆分与第二批未立卡。
- J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象。
- #344 遗留分支不动（head `b102d1b71adccbc389adb29cf728b2297215032a`）。
- SDK 剩余面挂账未动。
- 待设计项与 `P113-P1-不变量原因` 维持挂账。
- TASK-P1.24（P-407）立卡待开工，本轮未点名开工。
- 本线无其他 active 施工卡。本轮是试玩验证，不是 TASK-P1.23 再施工。

## 8. 测试命令与自证

本 PR 只改文档（`docs/ledger/` 新台账与 README 登记、changelog、版本头与 Sprint 卡位）。不改产品代码，不跑产品单测作为本台账的通过条件。文档 PR 须 13/13 CLEAN（含 Windows Unit 与 macOS Typecheck）。预存在的 `check:docs` `[card-test-debt]` 警告不「修」。全绿后停，待授权再合入，不自行合并。
