# 2026-12-03 官方真实试玩台账（P1.27 / P1.28 / P1.29 修证验证 · 绿场从零；方案阶段未走通合入）

> **台账编号**：P-419（预占号当场沿用；P-285 未占用、不改号）。开场与写本台账前核对 official main 尖端完整 SHA 均为 `cd73f2ed7e9f908802f2c2b5693503e0ec29aeb3`（`docs: TASK-P1.29 完工回写（预算熔断回滚清单透传） (#556)`，父提交 `95d52653dc6531f19bd570fec70d37c1eadfeab8` / [#555](https://github.com/he18718143986-design/IDE/pull/555)）。Tina 点名前缀 `cd73f2ed` 吻合。开 PR 后 official main 前进；本 docs PR 经 Tina 授权变基到 `d81257e666472f27364fbe2f9a48f623a24197ac`（#560 / P-421；其间 #557 / P-420、#559 已落盘）。当场重核第 403 条 / 可见 `234.` 仍空闲，预占号 P-419 沿用；P-285 未占用、不改号。未自行合入。
> **日期**：2026-12-03（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **诚实口径**：本文件是官方真实试玩记录，**不是产品验收，不是端到端闭环已稳定的声明**。合同 `MERGED`、端到端闭环走通一次口径不变；**本轮未走到 `MERGED`，不得记为第六次独立证据**。第五次独立证据仍是 P-413 合同 `contract_1796201175161_0ch1z`（项目 main `47bc0f8c6535a0113ee470ed58dec2dfda8c3a5a`）。不推翻 P-392 未走通。三项修证代码虽已在本基线（P1.27 `#549` / `c657ad8f91405c3c309730d881a4f875d0d3cabd`，P1.28 `#552` / `dda5832a2a8ee4e5d04e223ce00dcba17687b142`，P1.29 `#555` / `95d52653dc6531f19bd570fec70d37c1eadfeab8`），但主路径停在方案阶段，本轮不能证明这三项修证在真实流程中生效。

## 1. 环境

| 项 | 就地数据 |
| --- | --- |
| 点名 main 前缀 | Tina 写最新 official main 前缀 `cd73f2ed`。开场只读核对 official main 尖端完整 SHA 为 `cd73f2ed7e9f908802f2c2b5693503e0ec29aeb3`（2026-12-03 09:08:07 Asia/Hong_Kong；P-418 / [#556](https://github.com/he18718143986-design/IDE/pull/556) squash）。上一轮情性检查时 main 曾为 `c4cde1e19e1f2637052a85bbcab8fee07a159804`（#553 / P-416）。自该点以来落点：#554 `4d21b698a6ef35a481b6e838ea92d95b80bb7810`（P-417 立卡 TASK-P1.29，08:32:30）、#555 `95d52653dc6531f19bd570fec70d37c1eadfeab8`（P1.29 施工，08:55:23）、#556 本 tip（完工回写，09:08:07）。三项修证代码均已在 tip 上；本轮按点名基线试玩，不自行开工、不合入仍开着的 PR（含既有 #551、#344）。 |
| 试玩结束后 official main | 写本台账并开 PR 前再核，当时 official main 仍为试玩基线 `cd73f2ed7e9f908802f2c2b5693503e0ec29aeb3`。开 PR 后依次落入 #557 `2ed3ef4d4355ba13f1c682405c50d08936a32097`（P-420，2026-12-03 09:55:05 Asia/Hong_Kong）、#559 `48e3509e8edd7b84ed8c3c548d694ff862c87b02`（10:02:22）、#560 `d81257e666472f27364fbe2f9a48f623a24197ac`（P-421，10:13:26）。本 docs PR 经授权变基到该 tip。当场重核第 403 条 / 可见 `234.` 仍空闲，预占号 P-419 沿用。 |
| 试玩源码 worktree | `/private/tmp/ide-worktrees/p127-p129-playtest-20261203`，官方 clone（`git@github.com:he18718143986-design/IDE.git`，**不从** `/Users/tina/IDE` 拷贝）后 `git checkout --detach cd73f2ed7e9f908802f2c2b5693503e0ec29aeb3`。`npm ci` + `npm run build`（package-dist v0.1.0，commit `cd73f2e`）。 |
| 本轮项目 | 新绿场目录 `/Users/tina/Downloads/stagent-p127-p129-playtest-20261203`（未复用 p125 / p123 / p122 / p120 / p114 等旧目录）。`git init -b main`，初始 `.gitignore` 只含 `node_modules/`、`.DS_Store`、`.env`、`.env.*`、`!.env.example`，**不预先忽略** `.tmp/` / `.stagent/`。初始提交 `401fd8d3b3cca02cec4f5db9d41df72ca1b68529`（2026-12-03 09:24:46 Asia/Hong_Kong，author Stagent Playtest；说明 `chore: initial green-field project`）。README 标题「厨房常备调味清单」。`.tmp/deepseek.env` 为本机符号链接指向 `/Users/tina/IDE/.tmp/deepseek.env`（33 字节链接，内容未读取、未拷离现场）。试玩结束时工作树仍为该初始提交；未跟踪目录为 `.tmp/` 与 `.stagent/`（预期，未提交）。 |
| 本轮 Daemon | 源码 worktree 内官方启动：`npx tsx bin/stagent.ts open <本轮项目> --port 3010 --no-browser`。启动于 2026-12-03 **09:24:50**（Asia/Hong_Kong）；launcher pid **64522**，监听后 Daemon pid **64556**，端口 **3010**（开场确认 3002–3009 仍被既有现场占用，3010 空闲；未占用、未杀既有 Daemon）。`GET /health` `status=ok`，`version=0.1.0`，`repoRoot=/Users/tina/Downloads/stagent-p127-p129-playtest-20261203`，`currentBranch=main`，`pid=64556`，`port=3010`。启动日志含「已加载 4 项本机变量」与 L1 DeepSeek / OpenAI 兼容映射。会话钥匙文件权限 0600、长度 64 字节，汇报不写 token。绿场默认 `control_mode=GATEWAY_ENFORCED`（本轮未创建开工合同，未在 `worker_spec` 上再核到该字段）。试玩结束后该 Daemon 仍在跑，未关闭。 |
| UI | 试玩结束后在 Tina 本机用 Safari：先打开无钥匙同源 `http://127.0.0.1:3010/`，再以官方 `POST /api/session/relaunch` 返回的带钥匙 `launchUrl` 打开（地址栏 / 截图已避开 fragment，不写 token；带钥匙截图已裁掉工具栏）。无已合入成品页（未走到执行 / 合入）。截图留在 `/Users/tina/Downloads/stagent-p127-p129-playtest-20261203-screenshots/`（`01-safari-keyless-window.png`、`02-safari-keyed-window.png`），不进入本 docs PR。 |

现场保留：既有 Daemon 3002/pid 17859、3003/pid 28192、3005/pid 75617、3006/pid 2448、3007/pid 15647、3008/pid 20650、3009/pid 35437 及对应试玩目录全部保留；B 线目录保留；3004 已停。本轮新增 3010 亦保留。`/Users/tina/IDE` 未拉取未重置。#344 未触碰。

## 2. 官方路径纪要（新目录）

### 2.1 意图

首轮意图原文（未改述，官方改述次数 **0**；未重复上轮「客厅绿植浇水清单」）：

> 帮我做一个『厨房常备调味清单』小页面。打开页面后能看到生抽、香醋、食盐和白糖这四项；每一项可以勾选已补货或取消勾选；页面上没有新增或删除条目的入口。用本地纯静态页面加一点点 JS 就行，不要外部分发依赖。

- 回合：`T1` / `seq=1`（2026-12-03 09:26:17 Asia/Hong_Kong）
- `turn_text_sha256`：`c91e539a8dfb92e686519d3a45d15263f1103286997bcf9ae41c7d77499d2117`
- `POST /api/supervisor/journey` 200（09:26:21），路由 `MAJOR_DRAFT` / `plain_summary`。该 enrich 创建草稿合同 `contract_1796261181385_0tmaz`（`MAJOR_DRAFT` 建议合同，**不是**冻结方案，也不是开工合同）。

### 2.2 意图编译（模型超时一次，中栏从未可用）

- 2026-12-03 09:26:48 Asia/Hong_Kong（UTC `2026-12-03T01:26:48.593Z`）：`kind=intent_compiler` / `compiler_failure`，`stage=model`，`detail=timeout`，`failure_count=1`，`prompt_version=j10.1.0`，`elapsed_ms=30005`，`client_detail=aborted`。这是硬超时 `COMPILER_MODEL_TIMEOUT_MS = 30_000` 中止，**不是** schema 校验失败。
- 中栏自 09:26:21 起轮询约 180 秒始终 `{available:false, scheme_id:null, scheme_revision:null, frozen:false, title:"", summary:"", ...}`。09:36:43 再核中栏仍同样不可用。
- 项目 `.stagent/logs/daemon.jsonl`（试玩结束时 787 行）：种类为 `http`（780）、`llm`（2，两次 journey enrich）、`journey`（4）、`intent_compiler`（1，仅上述 `compiler_failure`）。**无** `compiler_applied`，**无** `compiler_schema_failure_debug`，**无**微重试记录。官方编译循环在模型超时后 `noteFailure` 并返回，**不对 timeout 做 P1.23 微重试**（该路径只针对耗尽的 schema 失败，`attempts: 2`）。
- 09:31:02–09:34:07 用同一条 T1 再 `POST /api/supervisor/journey`（不新注册用户回合、不官方改述）：HTTP 200，又创建草稿合同 `contract_1796261467344_40qb3`；三分钟内**没有**第二次 `intent_compiler` 事件，中栏仍不可用。成绩单 `seq=3`：T1 用户，T2 / T3 为助手（journey 摘要，相同 assistant sha），`user_alias_seq=1`。方案账本目录只有 `transcript.json`，没有已应用的草案状态。
- 按纪律未发 T2、未做官方改述、未现场改产品代码、未手工写入方案。官方路径在方案阶段停止。

### 2.3 冻结 / 基线 / 分解

未执行。没有可用中栏，没有 `scheme_id` / 修订，没有确认决策、冻结快照、`ensure-minimal` / `ensure-full` 或 `decompose`。

### 2.4 确认开工

未执行。没有 `scheme-start-*` 开工合同。上面两个 `contract_*` 只是 enrich 草稿，未进入 `PENDING_APPROVAL` / `AUTO_APPROVAL_FAILED` / `acknowledgeDirty` 路径。

### 2.5 执行

未执行。没有 `run-worker` / `execute`，没有执行证据。

### 2.6 合入

未执行。项目 main 仍停在初始提交 `401fd8d3b3cca02cec4f5db9d41df72ca1b68529`。未遇到 `E_MAIN_TREE_DIRTY`、未改项目 gitignore、未遇到 `E_TARGET_BRANCH_ADVANCED`，也没有 `REPLAY_ON_CURRENT_BASELINE`。合同状态不是 `MERGED`。

## 3. 三项修证与顺带观察

### (a) Recovery 保守化（P1.27）——未练到

- **未练到的原因**：本轮是新绿场，开场与结束时目录内无残留 `.lock`、无 `.stagent/worktrees/`；Daemon 启动日志未见锁回收 / 损坏合同 worktree 扫描事件。方案未产出，未创建合同 worktree，因此未知 PID / 探测异常 / 未来时间戳锁跳过、损坏合同 worktree 保留等保守路径都没有被走到。按纪律不刻意构造残留锁或损坏合同。
- 判定：**未练到**。不能把「本轮没有误删」写成修证已在真流程生效。

### (b) Merger 串行化（P1.28）——未练到

- **未练到的原因**：合入阶段未走到，检查-合并窗口的 `withTargetBranchLock` 没有机会覆盖。按先例「合入阶段正常走通即算路径覆盖」，本轮未走通，故不能记通过。未构造并发竞争。
- 判定：**未练到**。

### (c) Worker 原子写入与回滚清单透传（P1.29）——未练到

- **未练到的原因**：执行阶段未走到，没有写入失败，也没有 `WorkerBudgetExceededError`。无法核对异常是否携带 `failedRollbacks`。不刻意制造写入失败。
- 判定：**未练到**。基线上虽已有 `#555` 施工代码，本轮不能证明该修证在真实流程中生效。

### P1.23 微重试观察——未练到（本轮是模型超时，不是 schema 失败）

- 本轮意图编译 **没有一次成功**，也 **没有 schema 失败**。唯一编译事件是 30 秒模型超时。`daemon.jsonl` 无 `compiler_schema_failure_debug`，无微重试自愈记录。
- 官方循环不对 timeout 做微重试；同一条 T1 再 POST journey 也不会自行重启编译。因此不得把本轮写成「一次成功、未触发重试路径」，更不得宣称 P1.23 微重试路径已验证。
- 判定：**未练到**（触发的是超时路径，不是 schema 微重试路径）。

### P-406 缺口复现表

逐条：复现 / 未复现 / 未练到。本轮只记录，不立卡、不评估开工，也不正式关闭 P-406。

1. schema 连败 + 中栏长时间空白——**现象部分复现，诱因不同**。中栏在首次 journey 后直至结束都是空白（`available=false`），但诱因是模型超时而非 schema 连败；schema 连败本身 **未复现**。不得记成微重试自愈或 schema 连败证据。
2. 绿场未跟踪 `.tmp/` 导致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`——**未练到**（未到确认开工）。结束时工作树确有未跟踪 `.tmp/` 与 `.stagent/`，但批准路径未走到。
3. 清 `E_MAIN_TREE_DIRTY`（gitignore 提交）后出现 `E_TARGET_BRANCH_ADVANCED`，需官方 `REPLAY_ON_CURRENT_BASELINE`——**未练到**（未到合入）。
4. 冻结 backlink uncovered count——**未练到**（未冻结）。
5. 编译成功后 scheme `summary` 为空（标题与模块在仍可冻结）——**未练到**（没有方案，P1.25 本轮无法验证）。
6. 带钥匙 relaunch 后中栏首屏是「最近项目」而非冻结方案或已合入合同——**复现**。见 §5.2。即使本轮没有冻结方案或合入合同，带钥匙首屏仍是既有试玩目录列表。
7. Worker 未写 tsconfig/vitest，P1.20(a) 豁免路径未练到——**未练到**（未到执行）。

### 顺带观察

- **P1.25 `summary` 实值或兜底回填**——**未练到**。没有方案，无法核对 `raw` / 草案 / `resolveSchemeSummaryFallback`；既没有非空实值，也没有空摘要兜底分支。未出现（也无法出现）`summary=""` 放行冻结。
- **P1.20 绿场豁免**——**未练到**。
- **验收标准进入 Worker 指令**——**未练到**（没有 `kind=worker_instruction`）。
- **被拒补丁落 journal**——**未练到**。
- **P1.22 证据实值**——**未练到**（没有 `diff_stat` / `patch_fingerprint`）。不编造 `files_changed_count`。
- **新标签不带访问钥匙**——**复现**（P1.19 设计如此，只记录）。见 §5.1。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 未产出 | 唯一编译事件为 09:26:48 模型超时（`elapsed_ms=30005`，`failure_count=1`）；中栏始终 `available=false`；无 `compiler_applied`；同 T1 二次 journey 未重启编译 |
| 冻结 | 未执行 | 无 `scheme_id` / `scheme-plan-*` / digest / 回链计数 |
| 确认开工 | 未执行 | 无 `scheme-start-*` 开工合同；仅有 enrich 草稿 `contract_1796261181385_0tmaz`、`contract_1796261467344_40qb3`，未进入批准 |
| 执行 | 未执行 | 无 `run-worker` / `execute` / 执行证据 |
| 合入 | 未执行（不是 `MERGED`） | 项目 main 仍为 `401fd8d3b3cca02cec4f5db9d41df72ca1b68529` |

本轮**未**走到 `MERGED`，**不是**第六次独立证据。不推翻 P-392 未走通。不宣称产品验收通过或端到端闭环已稳定。

## 5. 浏览器观察（如实；无成品页）

Safari 在 Tina 本机操作；未用箱桌面浏览器打 Tina 电脑的 localhost。页面所见以截图为准。本轮没有已合入的 `index.html`，故无成品页截图。

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

- 地址：同源 `http://127.0.0.1:3010/`（地址栏为 `127.0.0.1`，无 fragment）。时间约 2026-12-03 09:35:22 Asia/Hong_Kong。
- 顶部项目名 `stagent-p127-p129-playtest-20261203`，红字：`Bearer session token required`。
- 中栏：「还没带上访问钥匙。」主路径在右侧「一键重开」。并可见「最近项目」「新建空项目」等入口；无钥匙时「最近项目」处为说明文案（连上之后才列出最近打开过的文件夹），未列出既有目录。
- 左栏提示还没有文件（无钥匙未列出已跟踪的 `.gitignore` / `README.md`）。
- 右栏：提示这个标签页没带上访问钥匙，有「一键重开（带钥匙）」按钮。
- 底栏：本机服务 `http://127.0.0.1:3010`，`v0.1 · 有证据才合入`。
- 截图：`01-safari-keyless-window.png`。
- 结论：无钥匙新标签仍不能进入工作台，**与 P1.19 设计如此相符**，只记录。

### 5.2 官方带钥匙打开

- 官方 `POST /api/session/relaunch` 后打开带钥匙窗口（约 09:35:46 Asia/Hong_Kong）。汇报与截图均不写 token、不露 fragment（带钥匙截图已裁掉工具栏；为避开地址栏，产品顶栏标题一并裁掉）。
- 左栏文件树可见：`.gitignore`、`README.md`。没有 `index.html` / `src/*`（尚未执行）。
- **中栏首屏是既有试玩目录列表**（可见 `stagent-p122-playtest-202612…`、`stagent-p120-playtest-202612…`、`stagent-p114-p118-playtest-2…`、`stagent-p113-nonce-baseline…`、`stagent-p112-playtest-20261…` 等条目，各带「一点重开（自动带钥匙）」），**不是**冻结方案或已合入合同卡。P-406 缺口 6 **复现**。
- 右栏「AI 对话」可输入；底栏同上，端口 3010。
- 截图：`02-safari-keyed-window.png`。

### 5.3 成品页

无。方案未产出，未执行、未合入，项目内没有产品页面可打开。

## 6. 新缺口（现场实测，供 Tina 决定是否立卡；本轮不立卡）

本轮在既有 P-406 清单之外，现场见到 1 条新产品路径缺口。只记录，**不立卡、不现场修证、不自行开工**。不正式关闭 P-406。

1. **意图编译模型超时后官方路径无法在同一条 T1 上恢复**：硬超时 30 秒（`COMPILER_MODEL_TIMEOUT_MS`）后记 `compiler_failure` / `stage=model` / `detail=timeout`，编译循环不对该失败做微重试（P1.23 微重试只覆盖 schema 失败）；中栏一直 `available=false`。再用同一条用户意图 `POST /api/supervisor/journey` 只再走 enrich、再造一份 `MAJOR_DRAFT` 草稿合同，不会启动第二次编译。按纪律又不能发 T2 / 官方改述。结果是绿场官方路径停在方案阶段，后续冻结 / 开工 / 执行 / 合入全部走不到。定性与是否修证待 Tina 拍板。
2. （P-406 缺口 1 现象）中栏长时间空白本轮再次出现，但诱因是模型超时而非 schema 连败；不把本条并成「schema 连败已复现」。
3. （P-406 缺口 6 复现）带钥匙 relaunch 中栏首屏是「最近项目」。
4. （其余 P-406 项 2、3、4、5、7 与 P1.20 / P1.22 / P1.25）本轮未练到，见 §3。

未使用非官方空 `node.id` 任务图探口；没有把驱动用法问题记成产品缺口。

## 7. 仍挂账（本轮未解除）

- 合同 `MERGED` / 端到端闭环走通一次口径不变（第五次独立证据仍是 P-413）；本轮不是第六次独立证据。不推翻 P-392 未走通。
- P0/P1 收敛口径维持；不宣称风险完全解除。
- CI.2 继续 Hold（P-245）。
- 活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED。
- R23 暂缓。
- Console 拆分与第二批未立卡。
- J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象。
- #344 遗留分支不动（head `b102d1b71adccbc389adb29cf728b2297215032a`）。
- SDK 剩余面挂账未动。
- 待设计项与 `P113-P1-不变量原因` 维持挂账。
- 不自行正式关闭 P-416 / TASK-P1.28 / P-406 / 本台账。TASK-P1.27 / TASK-P1.28 / TASK-P1.29 此前已完工回写在本基线，本轮是验证试玩，不是再施工，也不是正式关闭这些回写台账。
- 本线无其他 active 施工卡。本轮不自行立卡、不自行开工下一步候选。

## 8. 测试命令与自证

本 PR 只改文档（`docs/ledger/` 新台账与 README 登记、changelog、版本头与 Sprint 卡位）。不改产品代码，不跑产品单测作为本台账的通过条件。文档 PR 须 13/13 CLEAN（含 Windows Unit、macOS Typecheck、macOS Lint、Docs check）。预存在的 `check:docs` `[card-test-debt]` 警告不「修」。全绿后停，待授权再合入，不自行合并。
