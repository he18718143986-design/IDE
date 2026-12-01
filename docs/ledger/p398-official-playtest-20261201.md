# 2026-12-01 官方真实试玩台账（P1.20 三条修证 · 绿场从零合入）

> **编号**：P-398（版本头第 382 条，可见编号 `213.`）。**P-285 未占用、不改号**。
> **日期**：2026-12-01（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 点名（t1528u）新一轮官方真实试玩——新目录、最新 `main` `bbe66360`，验证 TASK-P1.20 三条已合入修证在真实流程中的表现：绿场从零项目应能走通到 `MERGED`（端到端闭环第二次独立证据）。故意覆盖 (a) 绿场豁免（从零项目新增 `tsconfig.json` / `vitest.config.ts` 等测试配置不再判 `E_TEST_CONFIG_MUTATED`）、(b) 冻结验收要点进入派工指令（如「写死三项、不能增删」）、(c) 若出现 `E_PATCH_POST_INVARIANT` 被拒补丁，则 `journal.verdicts` / `invariant_issues` 可查。
> **基线**：试玩与本台账均以当时 `origin/main` **`bbe66360de87877e229f693c0ee9151c63ca95b3`**（P-397 / [#525](https://github.com/he18718143986-design/IDE/pull/525)，父提交 `d33c99c0fbd0b59b8110be719a970daa045392f1` / [#524](https://github.com/he18718143986-design/IDE/pull/524)）为源码 tip。本 PR 只追加 docs，不改产品代码。
> **诚实口径**：本轮是官方路径上的新一轮独立真实试玩与三条修证记录，**不宣称产品验收通过，不宣称端到端闭环**。若本轮合同到达 `MERGED`，记为**第二次独立证据**，**不推翻** P-392 官方记录（当时主路径 `execute` 200 但 `E_TEST_CONFIG_MUTATED`，`merge` 400，合同停留 `AUDITED`）。合同 `MERGED`、端到端闭环走通一次口径不变（该口径来自 P-379，本轮不改写）。P0/P1 收敛口径维持（专项收敛、剩余项挂账、不宣称风险完全解除）。不立卡、不启动产品代码施工。CI.2 / D.1e / S.3 / 活发送 / §3.3 维持 Hold / DEFERRED。R23 暂缓。#344 与旧试玩目录不动。

## 1. 环境

| 项 | 事实 |
| --- | --- |
| 机器 | Tina 的 Mac（官方 Daemon / 试玩 / API **只在该机**运行） |
| 源码 worktree | `/private/tmp/ide-worktrees/p120-playtest-20261201`，SHA `bbe66360de87877e229f693c0ee9151c63ca95b3`。由该机 `git clone --branch main git@github.com:he18718143986-design/IDE.git` 得到，克隆 tip 即官方 main，**未**对 `/Users/tina/IDE` 做 fetch / pull / reset / checkout。本 worktree 另执行 `npm ci` 与 `npm run build`，使 Daemon 能同源托管 `dist/public`。 |
| 密钥 | 仅符号链接项目与源码 worktree 的 `.tmp/deepseek.env`（指向已有 `/Users/tina/IDE/.tmp/deepseek.env`），**未**把密钥文件或 `.stagent/session-token` 拷离该机；本台账不写出口令或 token 内容。HTTP 鉴权只用 `Authorization: Bearer`。带钥匙打开控制台走官方 `POST /api/session/relaunch` 返回的 `launchUrl`（含 `#token=` fragment），不把钥匙拼进本台账、日志或 PR 正文。 |
| 留存现场 | 第一份试玩目录 `/Users/tina/Downloads/stagent-p112-playtest-20261130` 与项目 B `/Users/tina/Downloads/stagent-p112-playtest-20261130-b` **只读、未改证据、未关 Daemon**。P-392 试玩目录 `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201` 与源码 worktree `/private/tmp/ide-worktrees/p114-p118-playtest-20261201` **原样保留**。B 线目录保留；端口 3004 仍为已停止，本轮未重启。PR #344 未触碰。 |
| 留存 Daemon | 端口 **3002** pid **17859**（父进程 17821）仍监听 `127.0.0.1:3002`。端口 **3003** pid **28192**（父进程 28167）仍监听 `127.0.0.1:3003`。端口 **3005** pid **75617**（launcher 75608）仍监听 `127.0.0.1:3005`（P-392 排查保留，启动于 2026-12-01 05:19:06 Asia/Hong_Kong）。旧 3001 本轮开始前已不在，本轮**未**对其做 kill。 |
| 试玩项目（本轮证据） | `/Users/tina/Downloads/stagent-p120-playtest-20261201`（「今日三件事」）。新建绿场目录，**未**复制旧试玩的 `.stagent`，初始无 `tsconfig.json` / `vitest.config.ts`。初始提交 `b3d5a548f8560411fcaa0933bcc88e24fd6c0bc0`。 |
| 本轮 Daemon | 源码 worktree 内 `./node_modules/.bin/tsx bin/stagent.ts open <本轮项目> --port 3006 --no-browser`。启动于 2026-12-01 21:26:56（Asia/Hong_Kong）；监听后 pid **2448**（launcher 2411），启动完成约 21:26:57，端口 **3006**，`GET /health` HTTP **200**：`status=ok`，`version` 0.1.0，`repoRoot=/Users/tina/Downloads/stagent-p120-playtest-20261201`，`currentBranch=main`，当时 `activeContracts=[]`。日志：「已加载 4 项本机变量」「L1 补全: 已启用」。因已 `npm run build`，控制台地址为同源 `http://127.0.0.1:3006`。本轮结束时仍在运行，未关。 |
| UI | 试玩结束后用 Safari 先打开无钥匙同源 `http://127.0.0.1:3006/`，再以官方 `POST /api/session/relaunch`（不要求 Bearer）返回的带钥匙 `launchUrl` 打开。截图保存在 Tina 本机 `/Users/tina/Downloads/stagent-p120-playtest-20261201-screenshots/`：`01-safari-keyless-window.png`（无钥匙）、`03-safari-with-key-workbench.png`（带钥匙，已裁掉地址栏以免露出 fragment）。所见见 §5。 |

## 2. 官方路径纪要（新目录）

意图走 ADR-0015：方案 → 计划/里程碑 → 一份合同单独确认开工。规划确认 id 为 `scheme-plan-…`，开工 id 为 `scheme-start-…`。未把规划 id 当作 `confirmation_id` 去「修复」查找。确认开工路径对齐现行 `handleProjectMapConfirmStart`：仅当 `lifecycle_state === "PENDING_APPROVAL"` 时才调用 `approveContract`。

实测顺序与结果（时间均为 Asia/Hong_Kong）：

1. 2026-12-01 21:26:57 官方 Daemon 在端口 3006 启动，pid 2448。`GET /health` 与 `GET /api/status` 均为 HTTP **200**，`status=ok`，`repoRoot=/Users/tina/Downloads/stagent-p120-playtest-20261201`，当时 `activeContracts=[]`。冻结前中栏 `available=false`。
2. 21:27:41 首条用户回合登记 `POST /api/supervisor/turns` HTTP **201**：`turn_id=T1`，`seq=1`，`turn_text_sha256=2613ffda3f61902357ffb83ff2473e13b2ce549d465620a8353abf3349ec4552`。随后 `POST /api/supervisor/journey` HTTP **200**（约 9s，`route=MAJOR_DRAFT`），并生成草案合同 `contract_1796131670133_rbgm8`（`lifecycle_state=DRAFT`）。意图编译器在 21:28:00（`2026-12-01T13:28:00.212Z`）记 `compiler_failure` / `stage=model` / `detail=network` / `client_detail=No object generated: response did not match schema.`（`elapsed_ms=17659`，`failure_count=1`，`prompt_version=j10.1.0`）。当时台账 `active.json` **尚未出现**，中栏仍 `available=false`。本条失败**不是** `E_PATCH_POST_INVARIANT`，也**不是** 30s 超时。
3. 21:30:01 第二条用户回合登记为 `T3`（`seq=3`，`turn_text_sha256=38f428efa53a82a536d1716210a18cc3dd62f2014f3b510bc5492e794904f95f`）。journey HTTP **200**，又生成草案合同 `contract_1796131814954_20a51`。编译器在 21:30:22 记同类 `compiler_failure` / `stage=model` / `detail=network` / `client_detail=No object generated: response did not match schema.`（`elapsed_ms=19024`，`failure_count=2`）。中栏仍空。
4. 21:32:41 第三条用户回合登记为 `T5`（`seq=5`，`turn_text_sha256=26a5f177cb005ea0c322cafb945e93293cade0c8adba10f4e159fab5bcb8601f`）。journey HTTP **200**，草案合同 `contract_1796131964018_2nio6`，当时 `unresolved_questions=[]`。编译器在 21:33:09 第三次记同类 schema 失败（`elapsed_ms=26845`，`failure_count=3`）。中栏仍空。本轮轮询期间 Tina 的 Mac 曾短暂不可达，重连后 Daemon pid 2448 与端口 3006 仍在听，失败事件已落盘。
5. 21:35:51 第四条用户回合登记为 `T7`（`seq=7`，`turn_text_sha256=54398c26c1ef9181da70fbe1cdb246ce1b8bd22dd5921dcbf618fdb7374342c6`）。journey HTTP **200**，草案合同 `contract_1796132158168_t0m2r`。21:36:09 编译器记 `compiler_applied` / `status=applied`（`elapsed_ms=16902`，`ops=17`，`ua=4`，`ub=4`，`model_id=deepseek-flash`，`prompt_version=j10.1.0`）。中栏变为 `available=true`，标题「今日三件事」，`scheme_id=scheme-active`，`scheme_revision=1`，`size_hint=standard`，**2 个用户可见模块**：ITEM-2「今日事项列表」、ITEM-3「今日完成统计」。验收 7 条（ITEM-5…ITEM-11），其中包括 ITEM-5「打开页面后能看到晨间整理、专注工作、晚间复盘三项」与 ITEM-11「页面上没有新增或删除事项的入口」。此时台账 `draft.frozen=false`。成功应用后的 `last_journal` 含 `verdicts`（17 条），无 `rejection_code` / `rejected_patch` / `rejected_at`（这是一次成功合并，不是被拒补丁）。
6. 用官方 `schemeDraftFromMidpane` 把中栏投影转成 UI 方案草案后，`POST /api/supervisor/scope/preflight` HTTP **200**（`scope_plan.plan_digest=8b26fb583f03e460cb4ac5503154f040559604a414bdd59c275daf5d9997c078`，`grade.ok=true`，14 个 areas）。21:36:52 官方冻结 `POST /api/supervisor/scheme/freeze` HTTP **201**：`snapshot_id=scheme-plan-mx4qqt57-tv4xhvgc`，`digest=5706905b646dcff77744611bf3f97dade6e1c7f7f47be08e7565eeeeab1a509a`，`idempotent=false`，`trust_tier=standard`，`frozen_quotes_count=4`，回链覆盖 14 / 未覆盖 1。
7. 冻结后核对：中栏 `frozen=true`、`scheme_revision=1`；台账 `state.draft.frozen=true`、`scheme_revision=1`（**未** bump）；两者显示一致。快照内嵌 `scheme.frozen` 仍为 **false**（与 P1.15 刻意不同步以保 digest / 幂等的口径一致）。
8. `POST /api/project/architecture-baseline/ensure-minimal` HTTP **422**，`ok=false`，`code=E_PAB_NOT_READY`，`error=这个需求不是单个用户可见模块，不能用精简架构基线。`（精简资格表未放宽）。
9. `POST /api/project/architecture-baseline/ensure-full` HTTP **200**，`ok=true`，`created=true`。落盘 PAB `mode` 对应完整基线，`status=ready`，`baseline_id=pab-scheme-active`，`baseline_revision=1`，`baseline_digest=1887d282195798dd76050a002e4f81d78e54168cb8844b41a420e14524d95d5d`。
10. `POST /api/project/plan/decompose` HTTP **200**，`ok=true`，`model_calls=0`。计划 `plan_revision=1`，`project_id=proj-scheme-active`，一份桩 `cs-1`（标题为方案目标原文，验收 ITEM-5…ITEM-11）。分解在完整基线路径上继续，未再停在精简 422。
11. 确认开工（官方护栏，21:37:06）：`scheme-start-mx4qr42y-8umho3np`。`POST /api/contracts` HTTP **201**，合同 **`contract_1796132226938_0kxd5`** 直接进入 `lifecycle_state=EXECUTING`、`approval.status=APPROVED`（`approved_by=stagent-auto`，`approved_at=2026-12-01T13:37:06.964Z`），`admission.decision=AUTO_APPROVED`。创建时间对应 2026-12-01 21:37:06 Asia/Hong_Kong。`worker_spec.control_mode=GATEWAY_ENFORCED`（`adapter_id=stagent.builtin.ai-sdk`，`runtime_kind=MANAGED_TOOL_CALLING`）。按 `handleProjectMapConfirmStart` 护栏，因已离开 `PENDING_APPROVAL`，**未**再调用 `approveContract`，官方路径 **没有**出现 409。
12. 观测到合同 `scheme_binding.confirmation_id` **写入的是规划 id** `scheme-plan-mx4qqt57-tv4xhvgc`，不是开工 id `scheme-start-mx4qr42y-8umho3np`（`snapshot_digest` 与冻结 digest 一致）。这是本轮复现，不是本轮去改产品。此前 P-379 / P1.13 已将「规划编号绑定」定性为 J.55 已锁定的设计如此。
13. 建图 HTTP **200**：`graph_id=graph_1796132227051_8e10fd9e`，4 个节点初始均为 `PENDING`（字段名是 `state`）：n1 `src/**`、n2 `package.json`、n3 `index.html`、n4 `tests/**`。
14. 合同字段在派工前已含冻结验收原文：`supervisor_metadata.acceptance_refs` 为 ITEM-5…ITEM-11 七条；`intent.acceptance_criteria` **同样含这七条原文**（另加两条固定底线：「需要你试玩确认」「固定底线清单检查必须全部跑到」）。这与 P-392「只在 `acceptance_refs`、指令只见泛化验证白话」不同，是 P1.20 接线在本轮合同上的落点。
15. `POST /api/contracts/.../run-worker` HTTP **200**（21:37:23–21:39:01，约 98s）。`applied=true`，`two_phase.can_merge=true`。工作区写出 6 个文件：`package.json`、`index.html`、`src/logic.js`、`src/app.js`、`src/styles.css`、`tests/run-tests.cjs`。工作树在 `<项目>/.stagent/worktrees/task-contract_1796132226938_0kxd5`。本轮工人**没有**新增 `tsconfig.json` 或 `vitest.config.ts`（纯 JS + 零依赖 `tests/run-tests.cjs`）。工人日志与代码写明三项固定为晨间整理 / 专注工作 / 晚间复盘，页面只有「完成 / 取消完成」切换，**没有**新增或删除入口；测试含「未知 id 不新增事项」。这与冻结验收 ITEM-5 / ITEM-11 一致，上轮「可增删习惯」的不一致本轮未见。
16. 官方 `POST /api/graph/nodes/start` `{node_id}` 与 `POST /api/graph/verify` `{node_id}`：n1–n4 全部 **ILLUMINATED**，图 `revision=9`，进度 4/4。
17. `POST /api/contracts/.../execute` HTTP **200**（21:40:49–21:40:54，约 5s）。合同 `lifecycle_state=AUDITED`、`approval.status=APPROVED`；证据 **`evi_1796132454066_s8dxl`**。九条门禁命令全部 `exit 0` / `passed=true`：`baseline-safety-writable-scope`、`baseline-safety-test-integrity`、`baseline-safety-secrets`、`baseline-rollback-auto`、`baseline-rollback-manual`、`baseline-rollback-no-live`、`baseline-path-exit-codes`、`baseline-path-mainline-regression`、`baseline-path-knowledge`。`verdict.status=PASSED`，`can_merge=true`，摘要「All 9 verification command(s) passed」。`test_integrity`：`tests_modified=true`，`added_tests=["tests/run-tests.cjs"]`，`modified_test_configs=[]`，`exemption=false`，`allow_test_config_mutation=false`，`baseline_rerun_triggered=false`，`baseline_rerun_passed=true`。**没有** `E_TEST_CONFIG_MUTATED`。根级 `delivery_state=CANDIDATE_VERIFIED` 与 `can_merge=true` 同时出现。另记：证据 `git_info.diff_stat` 为空字符串，`patch_fingerprint=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`（空内容的 SHA-256）；合入后项目 `main` 实际新增 6 个文件、596 行，故该指纹与可见 diff 不一致，按字段原文记录，不把它解释成「没有变更」。
18. 官方 `POST /api/contracts/.../merge` `{evidence_id: evi_1796132454066_s8dxl, reviewer: local-user}` HTTP **200**（21:41:09）。`result.commitSha=efe6ac1496b445fa5c8693d006bb64617af202d6`，合同 `lifecycle_state=MERGED`，`deliveryTerminal.scheme=B_MERGED_IS_TERMINAL`，`label=已交付归档`，`delivery_complete=true`。项目 `main` 在初始 README / `.gitignore` 之上合入 `index.html`、`package.json`、`src/app.js`、`src/logic.js`、`src/styles.css`、`tests/run-tests.cjs`。
19. 本轮结束时 `GET /health` 仍 200，pid 2448，端口 3006，`activeContracts=[]`（已合入合同不再列为 active）。留存 3002 / 3003 / 3005 仍在听。

## 3. 三项修证验证结果

### (a) 绿场豁免（新增测试配置不再判 `E_TEST_CONFIG_MUTATED`）——部分通过

绿场从零项目走完 execute / merge：**没有**返回 `E_TEST_CONFIG_MUTATED`，九条门禁全部 exit 0，`verdict=PASSED`，`can_merge=true`，合入 HTTP 200，合同到达 `MERGED`。

同时必须如实写：本轮工人产出是纯 JS + `tests/run-tests.cjs`，**没有**新增 `tsconfig.json` 或 `vitest.config.ts`。`modified_test_configs=[]`，`exemption=false`，`allow_test_config_mutation=false`。因此 P1.20「基线本无对照的新增 tsconfig / vitest 配置移出 `modifiedTestConfigs`」这条具体豁免路径，**本轮没有练到那两个文件名**。不能把「本轮没碰到这两份配置却合入成功」写成「那两份配置的豁免已在本轮被真实触发」。

### (b) 验收进 Worker 指令（「写死三项、不能增删」）——通过

冻结验收原文（ITEM-5「打开页面后能看到晨间整理、专注工作、晚间复盘三项」、ITEM-11「页面上没有新增或删除事项的入口」，以及 ITEM-6…ITEM-10）在确认开工合同里同时进入了 `intent.acceptance_criteria` 与 `supervisor_metadata.acceptance_refs`。这是 P1.20 `buildConfirmContractFromScopePlan` / `resolveWorkerAcceptanceCriteria` 的官方接线落点；P-392 当时八条冻结原文只在 `acceptance_refs`，指令只见泛化验证白话。

工人产出与上述验收一致：`src/logic.js` 写死三项并注释「页面上不提供新增或删除入口」；`index.html` 只有三项的「完成」按钮，没有新增/删除表单；工人日志写「全页没有任何新增或删除事项的入口」；测试含「未知 id 不新增事项」。上轮「可增删习惯」的不一致本轮未见。

派工 `system_prompt` 全文未在 `worker-contract_….jsonl` 等可查日志里落盘（该日志只保存了 10 条工人施工说明）。本项以官方合同字段（派工指令的输入）与工人产出对照为证据，不假装看见了未落盘的 prompt 原文。

### (c) 被拒补丁落 journal——未练到

本轮**没有**出现 `E_PATCH_POST_INVARIANT`。前三次编译失败都是 `stage=model` / `detail=network` / `client_detail=No object generated: response did not match schema.`，失败时台账文件尚未创建；第四次成功应用后的 `last_journal` 只有成功合并的 `verdicts`（17 条），没有 `rejection_code` / `rejected_patch` / `rejected_at` / `invariant_issues`。`handleMerge` 的 rejected 分支本轮未走到。按纪律不人为砸不变量来制造触发，故记 **未练到**。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（第四次用户回合后才成功） | 中栏 available，2 模块，修订 1，标准档；前三次编译均为 schema 不匹配，见 §2.2–§2.4 |
| 冻结 | 成功 | HTTP 201，`scheme-plan-mx4qqt57-tv4xhvgc`，digest `5706905b…1a509a`；中栏与台账 `frozen=true`；回链覆盖 14 / 未覆盖 1 |
| 确认开工 | 成功（自动批准） | 合同 `contract_1796132226938_0kxd5`，`AUTO_APPROVED` / `EXECUTING`，官方未再批准 |
| 执行 | 跑完且验收通过 | `run-worker` 200；图 4/4 ILLUMINATED；`execute` 200，`verdict=PASSED`，`can_merge=true`；九条门禁 exit 0；无 `E_TEST_CONFIG_MUTATED` |
| 合入 | 已合入 | `merge` HTTP 200；合同 `lifecycle_state=MERGED`；`deliveryTerminal=B_MERGED_IS_TERMINAL` / 「已交付归档」；项目 main 提交 `efe6ac1496b445fa5c8693d006bb64617af202d6` |

本轮合同**到达 `MERGED`**。记为绿场从零主路径上的**第二次独立证据**。不推翻 P-392「该轮主路径未走到 MERGED」的如实记录，也不把本轮写成「端到端闭环」或产品验收通过。

## 5. 浏览器看成品（如实）

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

试玩结束后用 Safari 打开同源控制台 `http://127.0.0.1:3006/`（窗口标题「Stagent — 工作台」，窗口 id 6378，截图 `01-safari-keyless-window.png`）。页面**确实打开**，不是打开失败。

可见内容：

- 顶栏项目名 `stagent-p120-playtest-20261201`，分支 `main`，有「切换项目」「新建需求」。
- 红色告警 **`Bearer session token required`**。中栏提示「还没带上访问钥匙。主路径在右侧『一键重开』。」并给出「备用：一键重开（带钥匙）」。
- 右侧「AI 对话」写：还没连上工作台，先点「一键重开（带钥匙）」——不必去终端，也不必手拷 Token。
- 左栏文件树提示还没有文件（未鉴权标签页看不到已合入 main 的产物）。
- 中部还有「还差模型钥匙：请先去配置，配好再回来说话。这里不会假装在干活。」这是**未带钥匙的标签页**上的提示；Daemon 启动日志已写明 L1 已启用，本轮不把这条未鉴权提示写成「本机没有模型钥匙」。
- 底栏绿条：`本机服务：http://127.0.0.1:3006`，`v0.1 · 有证据才合入`。

上轮「新开标签不带访问钥匙」**本轮复现**。P1.19 / P119-P4 已将其定性为设计如此，本轮只记复现，不立卡。

### 5.2 官方带钥匙打开

随后对 3006 调用官方 `POST /api/session/relaunch`（不要求 Bearer）HTTP **200**，返回带 `#token=` fragment 的 `launchUrl`（`sameOrigin=true`，`uiUrl=http://127.0.0.1:3006`，`reused=true`，`port=3006`）。用该地址在 Safari 打开，**不**把钥匙写入本台账或日志。带钥匙工作台截图为 `03-safari-with-key-workbench.png`（已裁掉地址栏）。

带钥匙后可见：

- 顶栏仍是 `stagent-p120-playtest-20261201` / `main`，有「切换项目」「新建需求」。**没有**红色 `Bearer session token required`，也**没有**「还没带上访问钥匙」。
- 左栏文件树列出已合入 main 的产物：`.gitignore`、`README.md`、`index.html`、`package.json`、`src/app.js`、`src/logic.js`、`src/styles.css`、`tests/run-tests.cjs`。
- 右侧「AI 对话」已可输入（占位「说出你的需求…」，有「发送」），说明会话已连上。
- 底栏绿条：`本机服务：http://127.0.0.1:3006`，`v0.1 · 有证据才合入`。
- 本轮截图里，中栏可见区域是「最近项目」列表（含既有试玩目录与 `/Users/tina/IDE` 的「一点重开（自动带钥匙）」），**没有**在这一屏看到冻结方案「今日三件事」或合同 `MERGED` 卡片。这是带钥匙打开后实际看见的版面，如实记录，不把它写成「中栏已展示冻结方案」。本轮也**没有**另外为 `index.html` 开预览服务做人工点击验收。

## 6. 新缺口（`ai_inferred` / 现场实测，供 Tina 决定是否立卡；本轮不立卡）

1. **意图编译器连续三次 `generateObject` schema 不匹配，中栏长时间空白。** 本轮前三次用户回合均在 17.7s / 19.0s / 26.8s 后因「No object generated: response did not match schema.」失败，台账直到第四次（21:36:09）才出现。真实用户若停在前三次，会看到中栏不可用，官方方案链无法冻结。这与 P-392「先 `E_PATCH_POST_INVARIANT`、再 30s timeout、第三次才 applied」的形态不同：本轮**没有**打到 `COMPILER_MODEL_TIMEOUT_MS=30_000` 超时。不把本轮失败写成「上轮超时缺口原样复现」，但「冻结前编译失败导致中栏空白」这一可用性现象再次出现。
2. **冻结回链 `item_quote_backlink_uncovered_count=1`（覆盖 14）。** P-392 同口径为覆盖 15 / 未覆盖 0。快照 `item_quote_backlinks.items` 列出 15 条且各有 `evidence`，本轮未从该列表唯一确定哪一条被计为未覆盖。只记计数字段原文，不把它解释成「验收原文缺失」。
3. **官方带钥匙 `launchUrl` 打开后，中栏首屏是最近项目列表，不是冻结方案或已合入合同。** 文件树与对话已连上，但不能从这一屏直接读到「今日三件事」冻结态或 `MERGED` 合同卡。可能是重开后的默认版面；本轮未再点击中栏切换视图。
4. **本轮工人未写出 `tsconfig.json` / `vitest.config.ts`。** 绿场合入成功，但 P1.20 (a) 针对这两份文件名的豁免路径本轮未触发。下一次若要专门练这条豁免，需要工人（或另行约定的官方路径）实际新增这两份配置。
5. **派工 `system_prompt` 未落入可查日志。** 验收进指令的合同字段可查，prompt 原文不可查。若后续要审计「指令里到底有没有逐字验收」，需要日志或证据面补落盘。
6. **execute 证据的 `git_info.patch_fingerprint` 为空白内容哈希，同时 `diff_stat` 为空，但合入提交实际新增 596 行。** 合入本身成功；该字段与可见变更不一致，按原文记录。

已有挂账（五项事实边界、`DES-P18-01/02`、P1.11 残余、`P113-P1-完整基线形态`、`P113-P1-不变量原因`、`finish()` 用户编辑路径无 journal、Nonce 在 `SANDBOX_ENFORCED` 派工场景上仍待实证等）不算新缺口，见下节。规划 id 写入 `scheme_binding.confirmation_id` 再次出现，P1.13 已定性为 J.55 设计如此，本轮只记复现。新标签不带钥匙按 P1.19 为设计如此，只记复现。

## 7. 仍挂账（本轮未解除）

- 五项事实边界维持。
- `DES-P18-01` / `DES-P18-02` 维持挂账。
- P1.11 卡片内残余 / 待设计项维持挂账。
- `P113-P1-完整基线形态` 继续挂账。
- `P113-P1-不变量原因` 继续挂账；本轮冻结前的失败是 schema 不匹配，不是该挂账项的补丁细节不足，故不销账。
- `finish()` 用户编辑路径无 journal 维持挂账；本轮也未练到 `E_PATCH_POST_INVARIANT` 被拒补丁 journal。
- Nonce 官方路径在 `SANDBOX_ENFORCED` 派工场景上仍待实证。
- **不宣称 P0 风险已解除**。
- CI.2 Hold；D.1e / S.3 / 活发送 / §3.3 DEFERRED。R23 暂缓。#344 遗留分支不动。SDK 剩余面挂账未动。Console 拆分与第二批未立卡。J.53–J.62 保持关闭。J.16 已 COMPLETED。J.22 无可开工对象。

## 8. 测试命令与自证

本轮主证据是 Tina 本机上的官方 HTTP 路径与 Safari 无钥匙 / 带钥匙各一次观察（见 §2–§5），不是新增单测。本 PR 为纯 docs，预期 CI 必需面 13/13 CLEAN（含 Windows Unit 与 macOS Typecheck）；预存 `check:docs` card-test-debt **警告不修**。

合入前若对 docs 变更跑 `npm run check:docs`，记录于 PR 描述与合入检查，不把警告当失败去改卡片正文。

本文件与 changelog / 版本头 / ledger 索引相互引用；产品代码零 diff。
