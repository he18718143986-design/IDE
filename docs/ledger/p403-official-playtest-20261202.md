# 2026-12-02 官方真实试玩台账（P1.22 证据修证 · 绿场从零合入）

> **编号**：P-403（版本头第 388 条，可见编号 `219.`）。**P-285 未占用、不改号**。P-404（立卡 TASK-P1.23 / [#533](https://github.com/he18718143986-design/IDE/pull/533) squash `35ee56655c58e1347a1e2fb9213b34e8996bf6d2`）已在本轮试玩进行中合入 official main，并写明「台账 PR 预占 P-403，本条不占用」；因此本条仍用预占号 **P-403**，流水与可见编号当场核对后顺延为第 **388** 条 / 可见 `219.`（第 387 条 / 可见 `218.` 已是 P-404），不回写、不改号 P-404。
> **日期**：2026-12-02（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 点名（t1543u）新一轮官方真实试玩——新目录、最新 main `d086bc6d`，验证 TASK-P1.22 证据修证在真实流程中的表现：合入后 `diff_stat` / `patch_fingerprint` / `scope_audit.files_changed` 应有实值（非空、非空白内容哈希 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）；顺带观察 schema 连败是否复现、失败原因是否标为独立 `schema` 类而非误标 `network`。
> **基线**：试玩源码以当时 `origin/main` **`d086bc6df665b5aa9d57b30e368778af0f9b4584`**（P-402 / [#532](https://github.com/he18718143986-design/IDE/pull/532)，父提交 `f517abde4e91296c91000a6268b5158270a0326e` / [#531](https://github.com/he18718143986-design/IDE/pull/531)）为 tip；本台账 docs PR 基于试玩结束后的 official main **`35ee56655c58e1347a1e2fb9213b34e8996bf6d2`**（P-404 / [#533](https://github.com/he18718143986-design/IDE/pull/533)）。本 PR 只追加 docs，不改产品代码。
> **诚实口径**：本轮是官方路径上的新一轮独立真实试玩与 P1.22 证据修证记录，**不宣称产品验收通过，不宣称端到端闭环**。本轮合同到达 `MERGED`，记为**第三次独立证据**，**不推翻** P-392 官方记录（当时主路径 `execute` 200 但 `E_TEST_CONFIG_MUTATED`，`merge` 400，合同停留 `AUDITED`）。合同 `MERGED`、端到端闭环走通一次口径不变（该口径来自 P-379，本轮不改写）。P0/P1 收敛口径维持（专项收敛、剩余项挂账、不宣称风险完全解除）。不立卡、不启动产品代码施工（含已立卡未开工的 TASK-P1.23）。CI.2 / D.1e / S.3 / 活发送 / §3.3 维持 Hold / DEFERRED。R23 暂缓。#344 与旧试玩目录不动。

## 1. 环境

| 项 | 事实 |
| --- | --- |
| 机器 | Tina 的 Mac（官方 Daemon / 试玩 / API **只在该机**运行） |
| 源码 worktree | `/private/tmp/ide-worktrees/p122-playtest-20261202`，精确检出 official main `d086bc6df665b5aa9d57b30e368778af0f9b4584`。由该机 `git clone --branch main git@github.com:he18718143986-design/IDE.git` 得到后 detached checkout 该 SHA，**未**从 `/Users/tina/IDE` 复制，**未**对该目录做 fetch / pull / reset / checkout。本 worktree 另执行 `npm ci` 与 `npm run build`，使 Daemon 能同源托管 `dist/public`。 |
| 密钥 | 仅符号链接项目与源码 worktree 的 `.tmp/deepseek.env`（指向已有 `/Users/tina/IDE/.tmp/deepseek.env`），**未**把密钥文件或 `.stagent/session-token` 拷离该机；本台账不写出口令或 token 内容。HTTP 鉴权只用 `Authorization: Bearer`。带钥匙打开控制台走官方 `POST /api/session/relaunch` 返回的 `launchUrl`（含 `#token=` fragment），不把钥匙拼进本台账、日志或 PR 正文。 |
| 留存现场 | 第一份试玩目录与 Daemon **3002**/pid **17859**、**3003**/pid **28192** 原样保留。P-392 目录 `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201` 与源码 worktree `/private/tmp/ide-worktrees/p114-p118-playtest-20261201` 与 Daemon **3005**/pid **75617** 原样保留。P-398 目录 `/Users/tina/Downloads/stagent-p120-playtest-20261201` 与 worktree `/private/tmp/ide-worktrees/p120-playtest-20261201` 与 Daemon **3006**/pid **2448**（launcher 2411）原样保留。B 线目录保留；端口 3004 仍为已停止，本轮未重启。旧 3001 本轮开始前已不在监听，本轮**未**对其做 kill。PR #344 未触碰。`/Users/tina/IDE` 未拉取、未重置。 |
| 本轮项目 | 新绿场目录 `/Users/tina/Downloads/stagent-p122-playtest-20261202`（未复用 p120 / p114 等旧目录）。`git init -b main`，初始提交 `75515644ca7faf0f2870aeec54c73407cf62823b`（2026-12-02 11:16:21 Asia/Hong_Kong）。初始 `.gitignore` 仅有 `node_modules/`、`.DS_Store`、`.env` 类，**未**像 P-398 目录那样预置忽略 `.tmp/` / `.stagent/`。 |
| 本轮 Daemon | 源码 worktree 内 `./node_modules/.bin/tsx bin/stagent.ts open <本轮项目> --port 3007 --no-browser`。启动于 2026-12-02 11:16:33（Asia/Hong_Kong）；监听后 pid **15647**（launcher 15642），启动完成约 11:16:36，端口 **3007**，`GET /health` HTTP **200**：`status=ok`，`version` 0.1.0，`repoRoot=/Users/tina/Downloads/stagent-p122-playtest-20261202`，`currentBranch=main`，当时 `activeContracts=[]`。日志：「已加载 4 项本机变量」「L1 补全: 已启用」。因已 `npm run build`，控制台地址为同源 `http://127.0.0.1:3007`。本轮结束时仍在运行，未关。 |
| UI | 试玩结束后用 Safari 先打开无钥匙同源 `http://127.0.0.1:3007/`，再以官方 `POST /api/session/relaunch`（不要求 Bearer）返回的带钥匙 `launchUrl` 打开；另用 `file://` 打开已合入的 `index.html`。截图保存在 Tina 本机 `/Users/tina/Downloads/stagent-p122-playtest-20261202-screenshots/`：`01-safari-keyless-window.png`（无钥匙）、`04-safari-keyed-window.png`（带钥匙，新窗口；地址栏未露出 fragment）、`03-safari-product-index.png`（成品页）。所见见 §5。 |

## 2. 官方路径纪要（新目录）

意图走 ADR-0015：方案 → 计划/里程碑 → 一份合同单独确认开工。规划确认 id 为 `scheme-plan-…`，开工 id 为 `scheme-start-…`。未把规划 id 当作 `confirmation_id` 去「修复」查找。确认开工路径对齐现行 `handleProjectMapConfirmStart`：仅当 `lifecycle_state === "PENDING_APPROVAL"` 时才调用 `approveContract`。

本轮首轮意图原文（完整记录，后五次用户回合 T1/T3/T5/T7/T9 使用同一原文，`turn_text_sha256=aaae206cd91a448afdc3f53b93e6270257f6110427c1e13bb9680e2676299b1c`）：

> 帮我做一个『周末野餐清单』小页面。打开页面后能看到面包、水果、水和防风垫这四项；每一项可以勾选已打包或取消勾选；页面上没有新增或删除条目的入口。用本地纯静态页面加一点点 JS 就行，不要外部分发依赖。

首轮五次后中栏仍不可用，又追加两次范围相当的改述（官方 `turns` + `journey`，未改产品代码）：

- T11（`turn_text_sha256=4485dd25cb940f0a8257e4c78818044b9add6c523e707b1f6fd065dd6bbdee82`）：「请做一个本地静态网页：周末野餐清单。页面固定显示四项：面包、水果、水、防风垫。用户只能勾选或取消勾选已打包，不能新增或删除条目。只要 HTML + CSS + 少量 JS，不要安装或引入外部依赖。」
- T13（`turn_text_sha256=613910cb03361f883845b37519299168004d3ea4ff8c90afed3f5f14cb75a9c5`）：「做一个周末野餐清单页面，固定四项面包、水果、水、防风垫，只能勾选已打包，不能增删，本地 HTML+JS，无外部依赖。」

实测顺序与结果（时间均为 Asia/Hong_Kong）：

1. 2026-12-02 11:16:36 官方 Daemon 在端口 3007 启动，pid 15647。`GET /health` HTTP **200**，`status=ok`，`repoRoot=/Users/tina/Downloads/stagent-p122-playtest-20261202`，当时 `activeContracts=[]`。冻结前中栏 `available=false`。
2. 11:18:49 起连续五次用户回合（T1/T3/T5/T7/T9）均 `POST /api/supervisor/turns` HTTP **201**，随后 `POST /api/supervisor/journey` HTTP **200**（`route=MAJOR_DRAFT`），并各生成一份草案合同（如 `contract_1796181533281_ya3wj` 等，均为 journey 草案，不是后文官方确认开工合同）。意图编译器五次均记 `compiler_failure` / `stage=model` / **`detail=schema`** / `client_detail=No object generated: response did not match schema.`（`failure_count` 1→5，`elapsed_ms` 分别为 14189 / 11476 / 10238 / 6831 / 9734，`prompt_version=j10.1.0`）。中栏始终 `available=false`。这些失败**不是** `network`，**不是** `E_PATCH_POST_INVARIANT`，也**不是** 30s 超时。
3. 11:31:21 第六次用户回合 T11（改述 1），同样 `compiler_failure` / `detail=schema` / `failure_count=6` / `elapsed_ms=12469`，中栏仍不可用。
4. 11:31:40 第七次用户回合 T13（改述 2）。11:31:49（`2026-12-02T03:31:49.243Z`）记 `compiler_applied`（`status=applied`，`model_id=deepseek-flash`，`elapsed_ms=7526`，`ops=8`）。中栏 `available=true`，`scheme_id=scheme-active`，`scheme_revision=1`，标题「周末野餐清单」，`summary` 为空，1 个模块「野餐清单页面」，无未决冲突，4 条验收（ITEM-3～ITEM-6：四项可见、勾选切换、无增删入口、仅 HTML/CSS/少量 JS 无外部依赖）。这是「连续六次 schema 不匹配后第七次成功」，**不是** P-398「连续三次 schema 不匹配后第四次成功」，也**不是** P-392「两次编译失败再 30s 超时」。
5. 11:32:51 `POST /api/supervisor/scope/preflight` 200；`evaluateSchemeConfirmation` 为 `OK`（「未生成 Demo，按静态方案签署」）。`POST /api/supervisor/scheme/freeze` 成功，`confirmation_id=scheme-plan-mx5klw3w-6vvahldo`，digest `f503bd167e8ecdfee317126e48c35b4cfeec51768d73303e66f5f3b236cb8411`，`idempotent=false`，`trust_tier=standard`，封存原话 7 条，回链覆盖 6 / 未覆盖 1。中栏 `frozen=true`。
6. `POST /api/project/architecture-baseline/ensure-minimal` HTTP **200**（`created=true`，精简基线 `pab-scheme-active`）。`ensure-full` HTTP **422** / `E_PAB_NOT_READY`（「这个需求可以用精简架构基线，请走精简路径。」）。这与 P-398「ensure-minimal 422 再 ensure-full 200」方向相反，本轮是单模块绿场走精简路径。随后 `POST /api/project/plan/decompose`（`pab: null`）HTTP 200，`model_calls=0`，计划 1 里程碑 / 1 合同桩。
7. 11:32:51 官方确认开工 `POST /api/contracts` 创建合同 **`contract_1796182371846_fbtfb`**，`worker_spec.control_mode=GATEWAY_ENFORCED`，`scheme_binding.confirmation_id` 为规划 id `scheme-plan-mx5klw3w-6vvahldo`（J.55 设计如此，只记复现）。**未**得到 `AUTO_APPROVED` / `EXECUTING`：`admission_decision=AUTO_APPROVAL_FAILED`，合同停留 `PENDING_APPROVAL`。首次不带 `acknowledge_dirty` 的 `approve` 返回 HTTP **409** / `E_WORKTREE_DIRTY`（未跟踪 `.tmp/`，即本机环境符号链接）。官方 UI 对应「确认后列入绝不触碰」：11:33:38 以 `acknowledgeDirty=true` 再批准，HTTP 成功，`lifecycle_state=EXECUTING`，`approval.status=APPROVED`，`approved_by=stagent-auto`。
8. 11:33:38–11:33:57 `POST /api/contracts/…/run-worker`：`applied=true`，改动路径 **`index.html`**、**`package.json`**，无 blockers。`daemon.jsonl` 出现 `kind=worker_instruction`（`system_prompt_sha256=2a26c9c656f113b064b8cc41e161c364247c2648f4923b792aaeccbea663e676`，`system_prompt_length=3360`，章节标题清单含「验收标准（acceptance_criteria）」，不写完整 prompt）。工人日志写明四项写死、可勾选、无增删入口、无外部依赖。
9. 11:34:02 `POST /api/contracts/…/execute` HTTP 200，合同 `AUDITED`，证据 **`evi_1796182442491_n5gio`**：`diff_stat` 为 `208\t0\tindex.html\n12\t0\tpackage.json`，`patch_fingerprint=13eb480db078798e6d5f5ecb3229150a2ad3407b588d8f547389a857f9665eac`（非空、不是 `e3b0c442…`），`scope_audit.files_changed` 两元素（`index.html` 208/0、`package.json` 12/0），**无** `files_changed_count` 字段；`git_info.base_commit_sha=75515644ca7faf0f2870aeec54c73407cf62823b`，`task_commit_sha=c1ba0c73affb808f50376e51746d0c74f2eb8c23`。首次 `merge` 被 `E_MAIN_TREE_DIRTY`（未跟踪 `.tmp/deepseek.env`）阻断。
10. 为清掉主树脏态，操作者按 P-398 目录惯例把 `.tmp/` 与 `.stagent/` 写入项目 `.gitignore`（**不**把环境符号链接提交进仓库），于 11:40:17 在项目 main 提交 `bc078a97725ecc729f3135cad7203953a4a096d6`。再次 `merge` 返回 HTTP **409** / `E_TARGET_BRANCH_ADVANCED`（`base_head=75515644…`，`target_head=bc078a97…`）。随后走官方 `POST /api/contracts/…/merge-decision`，`decision=REPLAY_ON_CURRENT_BASELINE`，HTTP 200，合同仍为 `AUDITED`，新证据 **`evi_1796182932943_2yj1c`**（`generated_at=2026-12-02T03:42:12.980Z` = 11:42:12）：`verdict.status=PASSED`，`can_merge=true`，摘要「All 9 verification command(s) passed」；`diff_stat` / `files_changed` / `patch_fingerprint` 与执行时一致（同一份交付），`base_commit_sha` 改为 `bc078a97725ecc729f3135cad7203953a4a096d6`，`task_commit_sha=fc9d389e68ad649dafcd450eb397572fede8d9e6`；仍无 `files_changed_count`。
11. 11:42:13 以新证据再 `merge` HTTP **200**，合同 **`lifecycle_state=MERGED`**，`worktreeRemoved=true`，`nothingToMerge=false`。项目 main 提交 **`b967880af2e18c627e690efb506108c550bebddb`**（`feat(1796182371846_fbtfb): 周末野餐清单`，2026-12-02 11:42:13 +0800），`index.html` +208 / `package.json` +12，与证据实值一致。本轮结束时新目录与 Daemon 3007/pid 15647 保持运行。

## 3. 两项验证与顺带观察

### (a) 证据实值（`diff_stat` / `patch_fingerprint` / `files_changed`）——通过

合入所用证据 `evi_1796182932943_2yj1c`（以及执行当时的 `evi_1796182442491_n5gio`）均有实值，且与实际交付一致：

- `diff_stat`：`208\t0\tindex.html\n12\t0\tpackage.json`（非空）。
- `patch_fingerprint`：`13eb480db078798e6d5f5ecb3229150a2ad3407b588d8f547389a857f9665eac`（非空，**不是**空白内容哈希 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）。
- `scope_audit.files_changed`：数组长度 2，元素为 `index.html`（additions 208，deletions 0）与 `package.json`（additions 12，deletions 0），与工人 `change_paths` 及合入提交 `git show --stat` 一致。
- schema **没有** `files_changed_count` 字段；本轮以 `files_changed` 数组长度为准，不伪造该字段。
- P-398 的空 `diff_stat` / 空白内容哈希缺陷本轮未见。

### (b) schema 连败观察（失败原因标注）——通过

本轮**触发**了意图编译失败。六次失败的 `daemon.jsonl` 均为 `kind=compiler_failure`（外包在 `intent_compiler` 中）、`stage=model`、**`detail=schema`**，`client_detail=No object generated: response did not match schema.`，**没有**误标为 `network`。P1.22 拆出的独立 `schema` 类在真实路径上被用到。

形态上：连续六次 schema 不匹配后第七次 `compiler_applied`。不要写成与 P-398「三次失败第四次成功」或 P-392「两次失败再 30s 超时」同一事件。六次失败耗时约 6.8s–14.2s，未打到 30s 超时。schema 连败可用性现象再次出现；根因修证已由并行会话立卡为 TASK-P1.23（P-404），本轮只记本轮证据，**不另行立卡、不开工该卡**。

### P1.20 三条修证顺带观察

- **绿场豁免不判 `E_TEST_CONFIG_MUTATED`**：本轮 execute / 重演后的证据 `verdict=PASSED`，九条门禁全部通过，合入成功，**没有**返回 `E_TEST_CONFIG_MUTATED`。但工人只写了 `index.html` 与 `package.json`（`package.json` 的 `test`/`lint`/`typecheck` 是本地 `node -e` 提示脚本），**没有**新增 `tsconfig.json` 或 `vitest.config.ts`。因此针对这两份文件名的豁免路径本轮**未练到**，不能把「没碰到这两份配置却合入成功」写成「豁免已被真实触发」。记 **部分通过 / 豁免路径未练到**。
- **验收进入 Worker 指令**——**通过**。冻结验收 ITEM-3～ITEM-6 进入合同 `intent.acceptance_criteria` 与 `supervisor_metadata.acceptance_refs`；`daemon.jsonl` 的 `worker_instruction` 章节清单含「验收标准（acceptance_criteria）」（只记哈希 / 长度 / 标题，不写完整 prompt）。工人产出与验收一致：四项写死、可勾选、无增删、无外部依赖。
- **被拒补丁落 journal**——**未练到**。本轮没有 `E_PATCH_POST_INVARIANT`，按纪律不人为砸不变量。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（第七次用户回合后才成功） | 中栏 available，1 模块，修订 1，标准档；前六次编译均为 `detail=schema`，见 §2.2–§2.4 |
| 冻结 | 成功 | `scheme-plan-mx5klw3w-6vvahldo`，digest `f503bd16…36cb8411`；中栏 `frozen=true`；回链覆盖 6 / 未覆盖 1 |
| 确认开工 | 成功（先自动批准失败，后官方 acknowledgeDirty 批准） | 合同 `contract_1796182371846_fbtfb`；创建时 `AUTO_APPROVAL_FAILED` / `PENDING_APPROVAL` / `E_WORKTREE_DIRTY`；11:33:38 `acknowledgeDirty` 后 `APPROVED` / `EXECUTING` / `stagent-auto` / `GATEWAY_ENFORCED` |
| 执行 | 跑完且验收通过 | `run-worker` 200，`applied=true`；`execute` 200，`AUDITED`，证据 `evi_1796182442491_n5gio` 已有实值；九条门禁在重演证据上全部通过；无 `E_TEST_CONFIG_MUTATED` |
| 合入 | 已合入（经官方重演） | 首次 merge 因主树 `.tmp/deepseek.env` 脏被 `E_MAIN_TREE_DIRTY` 阻断；gitignore 提交后 `E_TARGET_BRANCH_ADVANCED`；`REPLAY_ON_CURRENT_BASELINE` 后新证据 `evi_1796182932943_2yj1c`；再 merge HTTP 200；合同 `MERGED`；项目 main `b967880af2e18c627e690efb506108c550bebddb`（11:42:13 Asia/Hong_Kong） |

本轮合同**到达 `MERGED`**。记为绿场从零主路径上的**第三次独立证据**。不推翻 P-392「该轮主路径未走到 MERGED」的如实记录，也不把本轮写成「端到端闭环」或产品验收通过。

## 5. 浏览器看成品（如实）

### 5.1 无钥匙新标签（观察上轮缺口是否复现）

试玩结束后用 Safari 打开同源控制台 `http://127.0.0.1:3007/`（窗口标题「Stagent — 工作台」，截图 `01-safari-keyless-window.png`）。页面**确实打开**，不是打开失败。

可见内容：

- 顶栏项目名 `stagent-p122-playtest-20261202`，分支 `main`，有「切换项目」「新建需求」。
- 红色告警 **`Bearer session token required`**。中栏提示「还没带上访问钥匙。主路径在右侧『一键重开』。」并给出「备用：一键重开（带钥匙）」。
- 右侧「AI 对话」写：还没连上工作台，先点「一键重开（带钥匙）」——不必去终端，也不必手拷 Token。
- 左栏文件树提示还没有文件（未鉴权标签页看不到已合入 main 的产物）。
- 中部还有「还差模型钥匙：请先去配置，配好再回来说话。这里不会假装在干活。」这是**未带钥匙的标签页**上的提示；Daemon 启动日志已写明 L1 已启用，本轮不把这条未鉴权提示写成「本机没有模型钥匙」。
- 底栏绿条：`本机服务：http://127.0.0.1:3007`，`v0.1 · 有证据才合入`。

上轮「新开标签不带访问钥匙」**本轮复现**。P1.19 / P119-P4 已将其定性为设计如此，本轮只记复现，不立卡。

### 5.2 官方带钥匙打开

随后对 3007 调用官方 `POST /api/session/relaunch`（不要求 Bearer）HTTP **200**，返回带 `#token=` fragment 的 `launchUrl`（`sameOrigin=true`，`uiUrl=http://127.0.0.1:3007`，`reused=true`，`port=3007`）。用该地址在 Safari **新窗口**打开（窗口 id 7185），**不**把钥匙写入本台账或日志。带钥匙工作台截图为 `04-safari-keyed-window.png`（地址栏只见 `127.0.0.1`，未露出 fragment）。

带钥匙后可见：

- 顶栏仍是 `stagent-p122-playtest-20261202` / `main`，有「切换项目」「新建需求」。**没有**红色 `Bearer session token required`，也**没有**「还没带上访问钥匙」。
- 左栏文件树列出已合入 main 的产物：`.gitignore`、`README.md`、`index.html`、`package.json`。
- 右侧「AI 对话」已可输入（占位「说出你的需求：质疑、新功能或小改…」，有「发送」），说明会话已连上。
- 底栏绿条：`本机服务：http://127.0.0.1:3007`，`v0.1 · 有证据才合入`。
- 中栏可见区域是「最近项目」列表（含既有试玩目录与「一点重开（自动带钥匙）」），**没有**在这一屏看到冻结方案「周末野餐清单」或合同 `MERGED` 卡片。这是带钥匙打开后实际看见的版面，如实记录，不把它写成「中栏已展示冻结方案」。

### 5.3 成品页（Safari 打开已合入的 `index.html`）

另用 Safari 以 `file://` 打开 `/Users/tina/Downloads/stagent-p122-playtest-20261202/index.html`（截图 `03-safari-product-index.png`，标签标题「周末野餐清单」）。页面标题「周末野餐清单」，说明「点击任意条目切换『已打包 / 未打包』，再次点击可取消勾选」。固定四项：面包、水果、水、防风垫，初始均为「未打包」，底部「已打包 0 / 4」。未见新增或删除条目的入口。页面为本地静态 HTML + 内联样式与脚本，无外部 `script src` / CDN。本轮只做打开观察，未在截图里再点选勾选。

## 6. 新缺口（`ai_inferred` / 现场实测，供 Tina 决定是否立卡；本轮不立卡）

1. **意图编译器连续六次 `generateObject` schema 不匹配，中栏长时间空白，第七次才成功。** 失败原因已正确标为独立 `schema` 类。真实用户若停在前六次，会看到中栏不可用，官方方案链无法冻结。这与 P-398 / P-392 的具体形态不同，但「冻结前编译失败导致中栏空白」这一可用性现象再次出现。根因修证已立卡 TASK-P1.23（P-404，立卡 ≠ 开工）；本轮只提供一轮新的独立现场证据，**不另立卡、不开工**。
2. **绿场项目若存在未跟踪的 `.tmp/` 环境符号链接，官方确认开工不会走完 `AUTO_APPROVED`。** 本轮创建合同为 `AUTO_APPROVAL_FAILED` / `PENDING_APPROVAL`，首次批准 409 `E_WORKTREE_DIRTY`。需要走官方「确认脏树 / acknowledgeDirty」后才进入 `EXECUTING`。P-398 目录预置了忽略 `.tmp/`，本轮初始 gitignore 未含该项，故踩到。
3. **为清掉 `E_MAIN_TREE_DIRTY` 在项目 main 上提交 gitignore 后，合入变为 `E_TARGET_BRANCH_ADVANCED`，必须走官方 `REPLAY_ON_CURRENT_BASELINE` 才能合入。** 重演产生了新证据且实值仍正确，最终 `MERGED`。这是操作者清理脏树与合入门禁的真实交互，记入缺口清单供拍板，不把它写成产品故障已修复。
4. **冻结回链 `item_quote_backlink_uncovered_count=1`（覆盖 6）。** 只记计数字段原文，不把它解释成「验收原文缺失」。
5. **编译成功后方案 `summary` 为空。** 因已有标题与 1 个模块，`evaluateSchemeConfirmation` 仍为 OK，冻结成功。只记现象。
6. **官方带钥匙 `launchUrl` 打开后，中栏首屏是最近项目列表，不是冻结方案或已合入合同。** 文件树与对话已连上，但不能从这一屏直接读到「周末野餐清单」冻结态或 `MERGED` 合同卡。与 P-398 观察同类，可能是重开后的默认版面。
7. **本轮工人未写出 `tsconfig.json` / `vitest.config.ts`。** 绿场合入成功，但 P1.20 (a) 针对这两份文件名的豁免路径本轮未触发。

已有挂账（五项事实边界、`DES-P18-01/02`、P1.11 残余、`P113-P1-完整基线形态`、`P113-P1-不变量原因`、`finish()` 用户编辑路径无 journal、Nonce 在 `SANDBOX_ENFORCED` 派工场景上仍待实证等）不算新缺口，见下节。规划 id 写入 `scheme_binding.confirmation_id` 再次出现，P1.13 已定性为 J.55 设计如此，本轮只记复现。新标签不带钥匙按 P1.19 为设计如此，只记复现。P1.23 已立卡，不把本轮 schema 连败再立一张卡。

## 7. 仍挂账（本轮未解除）

- 五项事实边界维持。
- `DES-P18-01` / `DES-P18-02` 维持挂账。
- P1.11 卡片内残余 / 待设计项维持挂账。
- `P113-P1-完整基线形态` 继续挂账。
- `P113-P1-不变量原因` 继续挂账；本轮冻结前的失败是 schema 不匹配，不是该挂账项的补丁细节不足，故不销账。
- `finish()` 用户编辑路径无 journal 维持挂账；本轮也未练到 `E_PATCH_POST_INVARIANT` 被拒补丁 journal。
- Nonce 官方路径在 `SANDBOX_ENFORCED` 派工场景上仍待实证。
- TASK-P1.23（schema 连败根因修证）已立卡（P-404），**立卡 ≠ 开工**，本轮不开工。
- **不宣称 P0 风险已解除**。
- CI.2 Hold；D.1e / S.3 / 活发送 / §3.3 DEFERRED。R23 暂缓。#344 遗留分支不动。SDK 剩余面挂账未动。Console 拆分与第二批未立卡。J.53–J.62 保持关闭。J.16 已 COMPLETED。J.22 无可开工对象。

## 8. 测试命令与自证

本轮主证据是 Tina 本机上的官方 HTTP 路径与 Safari 无钥匙 / 带钥匙 / 成品页各一次观察（见 §2–§5），不是新增单测。本 PR 为纯 docs，预期 CI 必需面 13/13 CLEAN（含 Windows Unit 与 macOS Typecheck）；预存 `check:docs` card-test-debt **警告不修**。

合入前若对 docs 变更跑 `npm run check:docs`，记录于 PR 描述与合入检查，不把警告当失败去改卡片正文。

本文件与 changelog / 版本头 / ledger 索引相互引用；产品代码零 diff。
