# 2026-12-01 官方真实试玩台账（P1.14 / P1.15 / P1.18 路径探测）

> **编号**：P-392（版本头第 376 条，可见编号 `207.`）。**P-285 未占用、不改号**。
> **日期**：2026-12-01（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 点名（t1510u）新一轮官方真实试玩——新目录、最新 `main` `ccd01537`，覆盖 (a) 多模块冻结后 `ensure-full` 完整基线可继续分解（P1.14），(b) 冻结后中栏与台账 `draft.frozen` 显示一致（P1.15），(c) 确认开工已自动批准状态下不再重复批准 409（P1.15），(d) `/api/nonce/issue|consume|query` 官方探口实证（P1.18）。
> **基线**：试玩与本台账均以当时 `origin/main` **`ccd01537069a55ae83d5de10f89bd8befa274c9f`**（P-391 / [#517](https://github.com/he18718143986-design/IDE/pull/517)，2026-11-30 合入）为源码 tip。本 PR 只追加 docs，不改产品代码。
> **诚实口径**：本轮是官方路径上的新一轮独立真实试玩与四项修证记录，**不宣称产品验收通过，不宣称端到端闭环**。合同 `MERGED`、端到端闭环走通一次口径不变（本轮为新一轮独立证据，不把本轮合入失败写成推翻既有口径）。P0/P1 收敛口径维持（专项收敛、剩余项挂账、不宣称风险完全解除）。不立卡、不启动产品代码施工。CI.2 / D.1e / S.3 / 活发送 / §3.3 维持 Hold / DEFERRED。R23 暂缓。#344 与旧试玩目录不动。

## 1. 环境

| 项 | 事实 |
| --- | --- |
| 机器 | Tina 的 Mac（官方 Daemon / 试玩 / API **只在该机**运行） |
| 源码 worktree | `/private/tmp/ide-worktrees/p114-p118-playtest-20261201`，SHA `ccd01537069a55ae83d5de10f89bd8befa274c9f`。由该机 `git clone --branch main git@github.com:he18718143986-design/IDE.git` 得到，**未**对 `/Users/tina/IDE` 做 fetch / pull / reset / checkout。本 worktree 另执行 `npm ci` 与 `npm run build`，使 Daemon 能同源托管 `dist/public`。 |
| 密钥 | 仅符号链接项目与源码 worktree 的 `.tmp/deepseek.env`（指向已有 `/Users/tina/IDE/.tmp/deepseek.env`），**未**把密钥文件或 `.stagent/session-token` 拷离该机；本台账不写出口令或 token 内容。HTTP 鉴权只用 `Authorization: Bearer`。 |
| 留存现场 | 第一份试玩目录 `/Users/tina/Downloads/stagent-p112-playtest-20261130` 与项目 B `/Users/tina/Downloads/stagent-p112-playtest-20261130-b` **只读排查、未改证据、未关 Daemon**。B 线目录 `/Users/tina/Downloads/stagent-j45-key-playtest`、`/Users/tina/Downloads/stagent-p113-nonce-baseline-20261130` 保留；端口 3004 仍为已停止。PR #344 未触碰。 |
| 留存 Daemon | 端口 **3002** pid **17859**（父进程 17821）仍监听 `127.0.0.1:3002`，打开第一份试玩目录，启动于 2026-11-30 03:54:48（Asia/Hong_Kong）。端口 **3003** pid **28192**（父进程 28167）仍监听 `127.0.0.1:3003`，打开项目 B，启动于 2026-11-30 04:13:19。旧 3001 pid 46636 **本轮开始前已不在**（端口未监听），本轮**未**对其做 kill。 |
| 试玩项目（本轮证据） | `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201`（「习惯打卡」）。新建目录，**未**复制旧试玩的 `.stagent`。初始提交 `b4f3cfa3df472a8ea00e1e5467493661bb038286`。 |
| 本轮 Daemon | 源码 worktree 内 `./node_modules/.bin/tsx bin/stagent.ts open <本轮项目> --port 3005 --no-browser`。启动后 pid **75617**（launcher 75608），端口 **3005**，`health.repoRoot` = 本轮项目，`version` 0.1.0，L1 已启用（日志：「已加载 4 项本机变量」「L1 补全: 已启用」）。因已 `npm run build`，控制台地址为同源 `http://127.0.0.1:3005`（不再回退 5173）。本轮结束时仍在运行，未关。 |
| 为何读留存现场 | 只读第一份试玩台账 `drafts/scheme-ledger/active.json`，确认当年「每日饮水打卡」是标准档 **2 模块**（「今日饮水打卡页」「本地存储」），以便本轮在**新目录**独立构造多模块方案。未对留存现场做写入、未对其 Daemon 发会改状态的请求。本轮官方证据全部落在新目录。 |
| UI | 试玩结束后用 Safari 打开 `http://127.0.0.1:3005/`，窗口标题「Stagent — 工作台」。截图保存在 Tina 本机 `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201-screenshots/12-safari-onscreen-6378.png`。所见见 §5。 |

## 2. 官方路径纪要（新目录）

意图走 ADR-0015：方案 → 计划/里程碑 → 一份合同单独确认开工。规划确认 id 为 `scheme-plan-…`，开工 id 为 `scheme-start-…`。未把规划 id 当作 `confirmation_id` 去「修复」查找。确认开工路径对齐现行 `handleProjectMapConfirmStart`：仅当 `lifecycle_state === "PENDING_APPROVAL"` 时才调用 `approveContract`。

实测顺序与结果（时间均为 Asia/Hong_Kong）：

1. 2026-12-01 05:19:06 官方 Daemon 在端口 3005 启动，pid 75617。`GET /health` 与 `GET /api/status` 均为 HTTP **200**，`status=ok`，`repoRoot=/Users/tina/Downloads/stagent-p114-p118-playtest-20261201`，当时 `activeContracts=[]`。冻结前中栏 `available=false`。
2. 05:19:36 首条用户回合登记 `POST /api/supervisor/turns` HTTP **201**：`turn_id=T1`，`turn_text_sha256=272d76ff63a801b5095d1978560283122357a214c03c9ddae668aab75789424d`。随后 `POST /api/supervisor/journey` HTTP **200**（约 4.6s，`route=MAJOR_DRAFT`），并生成草案合同 `contract_1796073580720_gib69`（`lifecycle_state=DRAFT`）。意图编译器在 05:19:45 记 `compiler_failure` / `stage=rejected` / `detail=E_PATCH_POST_INVARIANT`（`elapsed_ms=8546`，`failure_count=1`，`model_id=deepseek-flash`，`prompt_version=j10.1.0`）。当时台账 `active.json` **尚未出现**，中栏仍 `available=false`。日志仍无被拒补丁 journal。
3. 05:21:16 第二条用户回合（回答未决问题）登记为 `T3`（`seq=3`，`turn_text_sha256=a1ce895dfe71a1f49bfe28efc1b6091f20050c2793a6d20a9e59aef08235fb53`）。journey HTTP **200**，又生成草案合同 `contract_1796073683185_262vv`。编译器在 05:21:47 记 `compiler_failure` / `stage=model` / `detail=timeout` / `client_detail=aborted`（`elapsed_ms=30007`，`failure_count=2`）。中栏仍空。
4. 05:22:33 第三条用户回合登记为 `T5`（`seq=5`，`turn_text_sha256=52f6f156acff4515be27a276cfc2fcc790470e06d2811f1f1fd45af84b0ee7ff`）。journey HTTP **200**。05:22:52 编译器记 `compiler_applied` / `status=applied`（`elapsed_ms=17451`，`ops=16`，`ua=3`，`ub=3`）。中栏变为 `available=true`，标题「习惯打卡列表」，`scheme_id=scheme-active`，`scheme_revision=1`，`size_hint=standard`，**2 个用户可见模块**：ITEM-2「习惯打卡列表」、ITEM-3「今日完成统计」。验收 8 条（ITEM-6…ITEM-13）。此时台账 `draft.frozen=false`。
5. 用官方 `schemeDraftFromMidpane` 把中栏投影转成 UI 方案草案后，`POST /api/supervisor/scope/preflight` HTTP **200**（直接把 V2 台账草案送预检会 400「p.trim is not a function」，故走与 UI 相同的中栏转换，不是旁路改产品）。05:24:05 官方冻结 `POST /api/supervisor/scheme/freeze` HTTP **201**：`snapshot_id=scheme-plan-mx3rzsfd-m6s53sm8`，`digest=c75c900dfbfe5725aacecb5e0cf33a96debaa61480ea86a557355487f9dc4025`，`idempotent=false`，`trust_tier=standard`，`frozen_quotes_count=3`，回链覆盖 15 / 未覆盖 0。
6. 冻结后核对：中栏 `frozen=true`、`scheme_revision=1`；台账 `state.draft.frozen=true`、`scheme_revision=1`（**未** bump）；两者显示一致。快照内嵌 `scheme.frozen` 仍为 **false**（与 P1.15 刻意不同步以保 digest / 幂等的口径一致）。
7. `POST /api/project/architecture-baseline/ensure-minimal` HTTP **422**，`ok=false`，`code=E_PAB_NOT_READY`，`error=这个需求不是单个用户可见模块，不能用精简架构基线。`（精简资格表未放宽）。
8. `POST /api/project/architecture-baseline/ensure-full` HTTP **200**，`ok=true`，`created=true`。落盘 PAB `mode=full`，`status=ready`，`baseline_id=pab-scheme-active`，`baseline_revision=1`，`baseline_digest=85241000c637a8dfb1a81ff1b3f47f97c893754623a31679e4eb2a4cf91be4d8`。
9. `POST /api/project/plan/decompose` HTTP **200**，`ok=true`，`model_calls=0`。计划 `plan_revision=1`，`project_id=proj-scheme-active`，一份桩 `cs-1`（标题为方案目标原文，验收 ITEM-6…ITEM-13）。分解在完整基线路径上继续，未再停在精简 422。
10. 确认开工（官方护栏，05:24:51）：`scheme-start-mx3s0s9b-r46wdgd5`。`POST /api/contracts` HTTP **201**，合同 **`contract_1796073891615_j3lbs`** 直接进入 `lifecycle_state=EXECUTING`、`approval.status=APPROVED`（`approved_by=stagent-auto`，`approved_at=2026-11-30T21:24:51.642Z`），`admission.decision=AUTO_APPROVED`。创建时间对应 2026-12-01 05:24:51 Asia/Hong_Kong。`worker_spec.control_mode=GATEWAY_ENFORCED`（`adapter_id=stagent.builtin.ai-sdk`，`runtime_kind=MANAGED_TOOL_CALLING`）。按 `handleProjectMapConfirmStart` 护栏，因已离开 `PENDING_APPROVAL`，**未**再调用 `approveContract`，官方路径 **没有**出现 409。
11. 观测到合同 `scheme_binding.confirmation_id` **写入的是规划 id** `scheme-plan-mx3rzsfd-m6s53sm8`，不是开工 id `scheme-start-mx3s0s9b-r46wdgd5`（`snapshot_digest` 与冻结 digest 一致）。这是本轮复现，不是本轮去改产品。此前 P-379 / P1.13 已将「规划编号绑定」定性为 J.55 已锁定的设计如此。
12. 建图 HTTP **200**：`graph_id=graph_1796073891733_68fabcfe`，4 个节点初始均为 `PENDING`（字段名是 `state`）：n1 `src/**`、n2 `package.json`、n3 `index.html`、n4 `tests/**`。
13. `POST /api/contracts/.../run-worker` HTTP **200**（05:25:08–05:27:14，约 126s）。`applied=true`，工作区写出 10 个文件：`package.json`、`tsconfig.json`、`vitest.config.ts`、`index.html`、`src/habits.ts`、`src/storage.ts`、`src/main.ts`、`src/styles.css`、`tests/habits.test.ts`、`tests/storage.test.ts`。工作树在 `<项目>/.stagent/worktrees/task-contract_1796073891615_j3lbs`。Worker 日志写了「添加习惯表单」与「删除」，与冻结验收「页面上没有新增或删除习惯的入口 / 写死三项」并不一致（见 §6）。
14. 官方 `POST /api/graph/nodes/start` `{node_id}` 与 `POST /api/graph/verify` `{node_id}`：n1–n4 全部 **ILLUMINATED**，图 `revision=9`，进度 4/4。
15. `POST /api/contracts/.../execute` HTTP **200**（05:27:58–05:28:03，约 5.0s）。合同 `lifecycle_state=AUDITED`、`approval.status=APPROVED`；证据 **`evi_1796074083617_70v01`**。九条门禁命令全部 `exit 0`：`baseline-safety-writable-scope`、`baseline-safety-test-integrity`、`baseline-safety-secrets`、`baseline-rollback-auto`、`baseline-rollback-manual`、`baseline-rollback-no-live`、`baseline-path-exit-codes`、`baseline-path-mainline-regression`、`baseline-path-knowledge`。但 `verdict.status=FAILED`，`can_merge=false`，`reason_code=UNSAFE_EXECUTION`，摘要为「基线测试隔离重跑阻断（E_TEST_CONFIG_MUTATED: Test configuration mutated without exemption: tsconfig.json, vitest.config.ts）」。`test_integrity`：`tests_modified=true`，`added_tests=["tests/habits.test.ts","tests/storage.test.ts"]`，`modified_test_configs=["tsconfig.json","vitest.config.ts"]`，`baseline_rerun_triggered=false`，`baseline_rerun_passed=false`，`failure_code=E_TEST_CONFIG_MUTATED`。根级 `delivery_state=CANDIDATE_VERIFIED` 与 `can_merge=false` 同时出现，本轮按字段原文记录，不把前者解释成已可合入。
16. 官方 `POST /api/contracts/.../merge` `{evidence_id, reviewer: local-user}` HTTP **400**，`code=E_CANNOT_MERGE`，`error=[E_CANNOT_MERGE] Evidence verdict is FAILED (can_merge=false)`。合入后合同仍为 `AUDITED` / `APPROVED`，**不是** `MERGED`。项目 `main` 仍只有初始 README / `.gitignore`。
17. 本轮结束时 `GET /health` 仍 200，pid 75617，端口 3005，`activeContracts=["contract_1796073891615_j3lbs"]`。留存 3002 / 3003 仍在听。

## 3. 四项验证结果

### (a) P1.14 冻结出路（多模块冻结后 `ensure-full` 可继续分解）——通过

在新目录独立构造标准档双模块方案并冻结后：

- `ensure-minimal` HTTP **422** `E_PAB_NOT_READY`，原文「这个需求不是单个用户可见模块，不能用精简架构基线。」精简资格表未放宽。
- `ensure-full` HTTP **200**，`ok=true`，`created=true`，PAB `mode=full` / `status=ready`，digest `85241000c637a8dfb1a81ff1b3f47f97c893754623a31679e4eb2a4cf91be4d8`。
- 随后 `decompose` HTTP **200**，`ok=true`，产出桩 `cs-1`，官方链在冻结后继续分解。

证据目录为新试玩目录，不是留存现场。留存现场只用于理解历史多模块形态。

### (b) P1.15 冻结后中栏与台账 `draft.frozen` 显示一致——通过

冻结 HTTP **201** 之后立刻核对：

- 中栏 `GET /api/supervisor/scheme-midpane`：`frozen=true`，`scheme_revision=1`。
- 台账 `drafts/scheme-ledger/active.json`：`state.draft.frozen=true`，`scheme_revision=1`（未 bump）。
- 两者一致。
- 快照 `drafts/schemes/scheme-plan-mx3rzsfd-m6s53sm8.json` 内嵌 `scheme.frozen=false`，与「`markSchemeDraftFrozenCas` 回写台账、不 bump 修订、刻意不同步快照内嵌 `scheme.frozen`」口径相符。

### (c) P1.15 确认开工已自动批准时不再重复批准 409——通过

`createContract` 后合同已是 `EXECUTING` / `APPROVED`（`AUTO_APPROVED`）。官方确认开工护栏判断 `lifecycle_state !== "PENDING_APPROVAL"`，**跳过** `approveContract`，本轮官方路径 **没有**发出第二次批准，因此 **没有**出现 409。未在官方路径之外再手动打 `approve` 去「制造」409（状态机对已离开待批准态仍应拒绝第二次批准，那是既有设计，不是本项要修的界面误报）。

### (d) P1.18 Nonce 官方探口——部分通过

官方入口均走 `POST`，Nonce 只在请求体，不进 URL。鉴权为管理面主会话令牌。本轮绿场合同 `control_mode=GATEWAY_ENFORCED`，**未**伪造 `SANDBOX_ENFORCED` 合同。

| 探测 | HTTP | 关键字段 | 有无 `binding` / `nonce` |
| --- | --- | --- | --- |
| `POST /api/nonce/issue` 对本轮开工合同 | **409** | `issued=false`，`code=E_NONCE_CONTROL_MODE_DENIES_ISSUE`，`error=当前档位不签发 Nonce`，`control_mode=GATEWAY_ENFORCED` | 无 |
| 同上，请求体另带 `control_mode=SANDBOX_ENFORCED`（ spoof ） | **409** | 同上，权威档位仍是 `GATEWAY_ENFORCED`，请求体档位被忽略 | 无 |
| `POST /api/nonce/issue` 合同不存在 `contract_does_not_exist_p392` | **404** | `issued=false`，`code=E_NONCE_PROBE_CONTRACT_NOT_FOUND` | 无 |
| `POST /api/nonce/issue` 无 `Authorization` | **401** | `{"error":"Unauthorized"}` | 无 |
| `POST /api/nonce/query` 查询未签发的占位 Nonce | **404** | `found=false`，`code=E_NONCE_NOT_FOUND` | 无 |
| `POST /api/nonce/consume` 消费未签发的占位 Nonce | **404** | `consumed=false`，`code=E_NONCE_NOT_FOUND` | 无 |

**未练到**：`SANDBOX_ENFORCED` 合同上的签发 → 查询 → 消费 → 重放 409 `E_NONCE_ALREADY_CONSUMED`。原因：本轮官方绿场确认开工合同权威档位是 `GATEWAY_ENFORCED`，按纪律不在绿场官方路径上伪造 `SANDBOX_ENFORCED` 以求「通过」。受限 `mcpToken` 越权拒绝本轮也未单独练到（未从官方路径取出 mcpToken）。

## 4. 各节点状态（就地给出）

| 节点 | 状态 | 证据 |
| --- | --- | --- |
| 方案 | 已产出（第三次用户回合后才成功） | 中栏 available，2 模块，修订 1，标准档；前两次编译失败见 §2.2–§2.3 |
| 冻结 | 成功 | HTTP 201，`scheme-plan-mx3rzsfd-m6s53sm8`，digest `c75c900d…dc4025`；中栏与台账 `frozen=true` |
| 确认开工 | 成功（自动批准） | 合同 `contract_1796073891615_j3lbs`，`AUTO_APPROVED` / `EXECUTING`，官方未再批准 |
| 执行 | 跑完但验收失败关闭 | `run-worker` 200；图 4/4 ILLUMINATED；`execute` 200 但 `verdict=FAILED`，`can_merge=false`，`E_TEST_CONFIG_MUTATED`（`tsconfig.json`、`vitest.config.ts`） |
| 合入 | 未合入 | `merge` HTTP 400 `E_CANNOT_MERGE`；合同仍为 `AUDITED`，不是 `MERGED` |

## 5. 浏览器看成品（如实）

试玩结束后用 Safari 打开同源控制台 `http://127.0.0.1:3005/`（窗口标题「Stagent — 工作台」，窗口 id 6378，截图 `12-safari-onscreen-6378.png`）。页面**确实打开**，不是打开失败。

可见内容：

- 顶栏项目名 `stagent-p114-p118-playtest-20261201`，分支 `main`，有「切换项目」「新建需求」。
- 红色告警 **`Bearer session token required`**。中栏提示「还没带上访问钥匙。主路径在右侧『一键重开』。」并给出「备用：一键重开（带钥匙）」。
- 右侧「AI 对话」写：「还没连上工作台，暂时不能和助手对话。多半是这个标签页没带上访问钥匙。先点下面一键重开——不必去终端，也不必手拷 Token。」
- 左栏文件树：「还没有文件。确认已连接本机服务后会自动列出项目文件。」（即便连上，`main` 上也只有初始 README，因为合入未成功，产物在合同 worktree。）
- 中部还有「还差模型钥匙：请先去配置，配好再回来说话。这里不会假装在干活。」这是**未带钥匙的标签页**上的提示；Daemon 启动日志已写明 L1 已启用，本轮不把这条未鉴权提示写成「本机没有模型钥匙」。
- 底栏绿条：`本机服务：http://127.0.0.1:3005`，`v0.1 · 有证据才合入`。

本轮**没有**在浏览器里点「一键重开（带钥匙）」——Safari 未开启 Apple Events 的 JavaScript，本机 osascript 也无辅助访问，不能自动点按钮；也**没有**把 session-token 拼进 URL 或打到日志里。因此中栏方案、冻结旗标、合同卡、任务图在这次浏览器观察里都**没看到**。也**没有**为工作树里的习惯打卡页另开预览服务或做人工点击验收。

## 6. 新缺口（`ai_inferred` / 现场实测，供 Tina 决定是否立卡；本轮不立卡）

1. **首轮意图编译可能失败且中栏长时间空白。** 本轮第一次用户回合在 8.5s 后被 `E_PATCH_POST_INVARIANT` 拒绝，台账未创建；第二次 30s 超时（`COMPILER_MODEL_TIMEOUT_MS`）。日志仍然没有保存被拒补丁 journal（与已挂账 `P113-P1-不变量原因` 同类：失败可见、细节不足）。第三次才 `compiler_applied`。真实用户若停在前两次，会看到中栏不可用，官方方案链无法冻结。这是本轮**冻结前**就出现的失败，不是冻结闸门。
2. **绿场 Worker 写入 `tsconfig.json` / `vitest.config.ts` 后，execute 因 `E_TEST_CONFIG_MUTATED` 失败，merge 400 `E_CANNOT_MERGE`。** 九条基线命令都是 exit 0，但测试完整性把新建测试配置判为未豁免变更。上一轮成功合入的项目 B 写出的是 `*.mjs` 测试、没有这两份配置文件。本轮合同未能到达 `MERGED`。不把「曾有一次别的项目 MERGED」写成这次也闭环。
3. **新开的浏览器标签页不会自动带上主会话钥匙。** 同源 `http://127.0.0.1:3005/` 打开后出现 `Bearer session token required` / 「还没带上访问钥匙」，要靠「一键重开（带钥匙）」才连上。未连上时看不到方案、冻结态或合同。这是本轮浏览器观察的事实。
4. **Worker 实现与冻结验收不完全一致。** 验收写死三项、没有新增或删除入口；Worker 日志与代码包含添加习惯表单和删除。本轮没有做页面试玩确认（合同也未合入 main）。
5. **规划 id 写入 `scheme_binding.confirmation_id` 再次出现**（存的是 `scheme-plan-…` 而不是 `scheme-start-…`）。P1.13 已将其定性为 J.55 已锁定的设计如此，本轮只记复现，不把它当作新的待立卡项，除非 Tina 要求重开。

已有挂账（五项事实边界、`DES-P18-01/02`、P1.11 残余、`P113-P1-完整基线形态` 中官方解冻 / `size_hint=large` 完整架构设计、`SANDBOX_ENFORCED` 派工场景下的 Nonce 官方路径实证等）不算新缺口，见下节。

## 7. 仍挂账（本轮未解除）

- 五项事实边界维持。
- `DES-P18-01` / `DES-P18-02` 维持挂账。
- P1.11 卡片内残余 / 待设计项维持挂账。
- `P113-P1-完整基线形态` 继续挂账（本轮只实证了已交付的 `ensure-full` 出路，不把该待设计项整条销账）。
- `P113-P1-不变量原因` 继续挂账；本轮在冻结前又见到同类「失败可见、补丁细节不足」。
- Nonce 官方路径在 `SANDBOX_ENFORCED` 派工场景上仍待实证。
- **不宣称 P0 风险已解除**。
- CI.2 Hold；D.1e / S.3 / 活发送 / §3.3 DEFERRED。R23 暂缓。#344 遗留分支不动。SDK 剩余面挂账未动。Console 拆分与第二批未立卡。J.53–J.62 保持关闭。J.16 已 COMPLETED。J.22 无可开工对象。

## 8. 测试命令与自证

本轮主证据是 Tina 本机上的官方 HTTP 路径与一次 Safari 打开控制台的观察（见 §2–§5），不是新增单测。本 PR 为纯 docs，预期 CI 必需面 13/13 CLEAN（含 Windows Unit）；预存 `check:docs` card-test-debt **警告不修**。

合入前在源码 worktree 对 docs 变更跑 `npm run check:docs`（若有），记录于 PR 描述与合入检查，不把警告当失败去改卡片正文。

本文件与 changelog / 版本头 / ledger 索引相互引用；产品代码零 diff。
