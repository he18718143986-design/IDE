# TASK-P1.21 评估报告：P-398 试玩六条新缺口

> **报告元信息**
> - **任务编号**：[`TASK-P1.21`](../specs/development-tasks-completed.md#task-p1.21)（估算 M · 优先级 P1 · 纯评估型 · 立卡 P-399 / [#527](https://github.com/he18718143986-design/IDE/pull/527) squash `a69ea3df7453e642c086db113bf7614dc1449e3a`，父提交 `f24ee08aaab09873ffc09b1d803455b16662ae3d` / #526；评估交付 [#528](https://github.com/he18718143986-design/IDE/pull/528) squash `5e2f4de21204da4af0417e6b4b81f88df5811c88`；完工回写 P-400，卡面 `COMPLETED`）
> - **授权**：Tina t1533u 授权 squash 合入 #527 并点名开工评估。评估报告由 [#528](https://github.com/he18718143986-design/IDE/pull/528) 交付；评估当时只落盘本报告与 ledger 登记行，不翻转卡面、不改索引 / changelog / 版本头 / 矩阵 / Sprint。完工回写 P-400 将卡面标为 `COMPLETED` 并同步枢纽文件；§2 / §3 / §4 结论原文未改。发现的缺口如实记录，**修证另立卡，本回写不自行立卡**。
> - **基线主线**：official main `a69ea3df7453e642c086db113bf7614dc1449e3a`（P-399 立卡合入后）
> - **操作者**：由我执行
> - **评估时间**：2026-12-02，时间均标注 Asia/Hong_Kong（UTC+8）。现场证据与日志时间戳若为 UTC，已换算为本时区。
> - **诚实口径（逐字保留）**：**本卡只评估不施工；不宣称产品验收通过，不推翻 P-392 未走通，不宣称端到端闭环已稳定，不宣称 P0 / P1 风险解除**。合同 `MERGED`、端到端闭环走通一次口径不变（本轮为第二次独立证据）。P-398 台账与既有挂账（含 `P113-P1-不变量原因`）不整条销账。冻结前 `E_PATCH_POST_INVARIANT` 原因查证不并入本卡。立卡前「前置直读核验」只作代码路径提示，结论一律以本轮证据包 / 日志 / 快照直读加源码核对为准。推断处标明。

---

## 1. 评估方法与现场纪律

评估按卡面顺序进行：先 **P121-P1** `git_info.diff_stat` / `patch_fingerprint` 证据完整性，再 **P121-P2** 意图编译 schema 不匹配三连败（与 P-392 超时模式分别核实），再 **P121-P3** 按 [`p398-official-playtest-20261201.md`](./p398-official-playtest-20261201.md) L113–L116 原文逐条定性，最后 **P121-P4** 三分类归拢落盘本报告。

- **源码审计**：在 official main `a69ea3df7453e642c086db113bf7614dc1449e3a` 上直读 `Orchestrator.writeEvidence` / `commitWorktree`、`collectGitRangeFacts`、`assertCandidateCommitBound` / `assertEvidenceIntegrity`、意图编译客户端与循环、`evaluateSchemeItemBacklinks`、`WorkspaceLayout`、`buildWorkerTaskInstruction`。未改任何产品代码。
- **现场取证**：只读使用本轮留存试玩目录 `/Users/tina/Downloads/stagent-p120-playtest-20261201`、源 worktree `/private/tmp/ide-worktrees/p120-playtest-20261201`、Daemon 3006 / pid **2448**（ppid 2411，`--port 3006 --no-browser`）。机器：Tina 的 Mac（machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`）。允许读合同、证据 JSON、冻结快照、日志字段、项目 git 区间；**禁止**写入台账 / 方案 / 合同，禁止停止、重启或清理任何试玩 Daemon，禁止把 `.stagent/` 或密钥拷离现场，本报告不打印 session token / 访问钥匙 / `.env` / `deepdeep.env` / prompt 正文。该机在评估中一度不可达，证据 `git_info` 已先取到；稍后重试成功，补读冻结快照 `source` 与日志字段。
- **未做的事**：未打开浏览器再做页面试玩；未再 POST 冻结 / 确认开工 / merge / shutdown；未消耗新的模型额度；未对 `/Users/tina/IDE` 做 fetch / pull / reset / checkout；未触碰 PR #344；未关 Daemon 3006 / 3005 / 3002 / 3003；未改任一试玩目录；3004 仍停；未立修证卡；未开始完工回写 PR。

### 1.1 现场指纹（2026-12-02 直读；事件发生在 2026-12-01）

| 对象 | 核验结果 | 本评估是否改动 |
| :--- | :--- | :--- |
| 绿场项目 | `/Users/tina/Downloads/stagent-p120-playtest-20261201` | 否（只读） |
| 源 worktree | `/private/tmp/ide-worktrees/p120-playtest-20261201` | 否 |
| Daemon 3006 | 仍 LISTEN `127.0.0.1:3006`，pid **2448**，ppid 2411，`stagent open … --port 3006 --no-browser` | 否（未关未重启） |
| 合同 | `contract_1796132226938_0kxd5` | 否 |
| 执行证据 | `evi_1796132454066_s8dxl`（`captured_at=2026-12-01T13:40:54.092Z` = 2026-12-01 21:40:54 Asia/Hong_Kong） | 否 |
| 冻结快照 | `scheme-plan-mx4qqt57-tv4xhvgc`，`trust_tier=standard`，`frozen_quotes` 4 条（T1 / T3 / T5 / T7），`sealed_through_seq=7` | 否 |
| 项目合入后 main | `efe6ac1496b445fa5c8693d006bb64617af202d6`（AuthorDate / CommitDate 2026-12-01 21:41:09 +0800） | 否 |
| 任务提交 | `task_commit_sha=c5fd8a1c266314fb9e7e7f8d90fd052ff77c17f5`（`chore(stagent): contract contract_1796132226938_0kxd5 changes`） | 否 |
| 基线提交 | `base_commit_sha=b3d5a548f8560411fcaa0933bcc88e24fd6c0bc0`（亦为合入提交的唯一父提交） | 否 |
| 其他现场 | 第一份试玩目录 + 3002/pid 17859、3003/pid 28192 仍在听；P-392 目录 + 3005/pid 75617 仍在听；B 线目录保留，3004 无监听 | 否 |

---

## 2. 逐条定性

台账原文权威来源：[`p398-official-playtest-20261201.md`](./p398-official-playtest-20261201.md) L112–L117。卡面 §3.4dk 自 `docs/specs/development-tasks-active.md` L2307 起。下文每条都就地给结论与理由，不用「见上条」。

### 2.1 P121-P1 `diff_stat` / `patch_fingerprint` 证据完整性（优先）

**台账 L117 原文要点**：执行证据 `git_info.patch_fingerprint` 是空内容哈希，`diff_stat` 为空，但合入实增 596 行。

**结论：真缺陷（证据生成路径的系统性记录空洞），归入建议修证。** 不是「合入未真正带上 596 行」的记录口径误解，也不是合并闸门设计上故意用空指纹放行。空 `diff_stat` 与空内容指纹就是本轮成功执行路径上 `writeEvidence` 在 `commitWorktree` 之后仍对工作树做 `git diff HEAD` 的直接后果；合入 596 行另由 `task_commit_sha` 绑定的任务提交经 squash 进入项目 main，不靠该指纹生成。

**理由（代码路径）**：

- `Orchestrator.executeWithSignal` 在 `daemon/pipeline/orchestrator.ts` L1123 先 `await this.commitWorktree(worktreePath, contractId)`（`git add -A` 后提交 `chore(stagent): contract … changes`），之后才在 L1485–L1516 调用 `writeEvidence`，并把当时的 `modifiedFiles` 传入。
- `writeEvidence`（同文件 L2699–L2704）在已提交的工作树上执行 `git diff HEAD` 与 `git diff --stat HEAD`，得到的 `patch` / `diffStat` 在工作树干净时为空字符串；L2897–L2899 再写入 `git_info.task_commit_sha = HEAD`、`diff_stat: diffStat`、`patch_fingerprint: sha256(patch)`。
- 同仓 `collectGitRangeFacts`（`daemon/supervisor/dispute/evidence-triad.ts` L614–L650）已注明：`commitWorktree` 已 `git commit` 后 worktree 的 status/diff 为空，右栏必须看 `base..task`。`writeEvidence` 未走这条已存在的正确取数路径。
- `src/lib/evidence.schema.ts` L132–L137：`diff_stat: z.string()` 允许空串；`patch_fingerprint: z.string().min(1)` 可被 64 位空内容哈希满足。注释称其为「SHA-256 一致性校验指纹」，schema 挡不住「空白补丁的合法哈希」。
- 合并绑定与防篡改闸门**不**用该指纹生成提交：`assertCandidateCommitBound`（`daemon/pipeline/merger.ts` L598–L618、调用处约 L1182–L1185）校验 `worktree_snapshot.head_sha` / `git_info.task_commit_sha`；`assertEvidenceIntegrity`（`daemon/guard/evidence-integrity.ts` L316–L331）比对的是 `worktree_snapshot.snapshot_fingerprint`（由 `computeWorktreeFingerprint` 按 HEAD + porcelain + 内容哈希计算，注释见 `orchestrator.ts` L2692–L2695）。因此空的 `git_info` 差分字段不会阻断合入。

**理由（本轮证据包直读，合同 `contract_1796132226938_0kxd5` / 证据 `evi_1796132454066_s8dxl`）**：

- `git_info.diff_stat` 为空字符串（长度 0）。
- `git_info.patch_fingerprint=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`，等于 SHA-256 空字节串，与 `sha256("")` 一致。
- `git_info.base_commit_sha=b3d5a548f8560411fcaa0933bcc88e24fd6c0bc0`，`task_commit_sha=c5fd8a1c266314fb9e7e7f8d90fd052ff77c17f5`，`worktree_snapshot.head_sha` 与任务提交相同。
- `worktree_snapshot.snapshot_fingerprint=fab1f71cbd721b6a889367936dd5d9cda4589111b21ef54ebbaf86d08951ca82`（非空，与 `patch_fingerprint` 不是同一字段）。
- `verdict` 为 PASSED、`can_merge=true`、摘要「All 9 verification command(s) passed」。
- 项目仓库 `git diff --stat BASE..TASK` 与 `BASE..MERGE` 均为「6 files changed, 596 insertions(+)」：`index.html` +40、`package.json` +12、`src/app.js` +128、`src/logic.js` +147、`src/styles.css` +123、`tests/run-tests.cjs` +146。任务提交树与合入提交树同为 `2a312c771849954b30afa7081dcdba7fdf25d43d`。合入提交 `efe6ac1496b445fa5c8693d006bb64617af202d6` 唯一父提交即上述 base，说明文含 Stagent-Evidence-ID `evi_1796132454066_s8dxl`。这实证了「合入绑 `task_commit_sha`，不靠该指纹生成 596 行」。

**旁系记录空洞（并入本条建议修证范围，不另起缺口编号）**：同份证据 `scope_audit.files_changed_count=0`，但 `test_integrity.tests_modified=true` 且 `added_tests=["tests/run-tests.cjs"]`。`writeEvidence` 的 `scope_audit.files_changed` 来自传入的 `modifiedFiles`（L2851、L1516），而该数组取自执行阶段新建 Gateway 的 `gateway.getModifiedFiles()`（L1263），不是 `commitWorktree` 之前的 porcelain，也不是 `base..task`。执行阶段 Gateway 并未经历工人写入，故集合为空；工人改动已在先前提交中。`worktreeChanged`（L1258–L1260，合并了 pre-commit / post-verify porcelain）被用于测试分类，因而 `added_tests` 仍能看到 `tests/run-tests.cjs`，但没有回写到 `git_info.diff_stat` 或 `scope_audit.files_changed`。

**证据信任模型**：合并闸门实际信任的是 `task_commit_sha` / `head_sha` 绑定与 `snapshot_fingerprint` 比对；`git_info.diff_stat` / `patch_fingerprint` 在成功路径上系统性落成「无差分 / 空内容哈希」，不能作为「本次合入改了什么」的可信摘要。UI `EvidenceChecklist` 仍展示 `patch_fingerprint` 截断。把本条仅写成「记录口径」会低估它对证据可读性与一致性校验的损害。

**转立卡候选方向（只建议，不自行立卡）**：修证 `writeEvidence`，在 `commitWorktree` 之后改用已记载的 `base_commit_sha..task_commit_sha` 计算 `diff_stat` 与 `patch_fingerprint`（与 `collectGitRangeFacts` 同口径）；建议同一张修证卡一并改为从同一区间填写 `scope_audit.files_changed`。不改动既有「合入绑任务提交」的闸门。不在本评估中改证据生成逻辑。

### 2.2 P121-P2 意图编译 `generateObject` schema 不匹配三连败

**台账 L112 原文要点**：用户回合级三次 schema 不匹配（约 17.7s / 19.0s / 26.8s），中栏长时间空白；错误「No object generated: response did not match schema.»；第四次成功约 21:36:09。不得写成与 P-392「先 `E_PATCH_POST_INVARIANT`、再 30s timeout、第三次才 applied」或「失败两次再超时」同一事件。

**结论：分项定性。**（1）把 schema 不匹配记成 `reason: "network"` / 日志 `detail=network`——**真缺陷（分类口径错误），建议修证**。（2）三次失败均低于 30s 超时、分属四次用户回合、第四次才 `applied`——**与 P-392 超时模式不是同一事件**；失败事件本身已由本轮日志坐实，根因（模型输出哪一字段不合 `buildCompilerOutputSchema`）因日志未保留 raw object，归 **待查证 / 待设计**。（3）失败未满 3 次时清 banner、方案未 applied，可解释中栏长时间空白——**现行实现如此**；要不要首次失败就给出可见错误，归可选产品设计，不是本轮超时误判。

**理由（本轮日志直读，`.stagent/logs/daemon.jsonl` 中 `kind=intent_compiler` 共 4 条；时间已换算为 Asia/Hong_Kong）**：

- 2026-12-01 21:28:00.212：`compiler_failure`，`stage=model`，`detail=network`，`client_detail=No object generated: response did not match schema.`，`elapsed_ms=17659`，`failure_count=1`，`ua=1`，`ub=1`，`prompt_version=j10.1.0`。
- 2026-12-01 21:30:22.268：同上，`elapsed_ms=19024`，`failure_count=2`，`ua=2`，`ub=2`。
- 2026-12-01 21:33:09.939：同上，`elapsed_ms=26845`，`failure_count=3`，`ua=3`，`ub=3`。
- 2026-12-01 21:36:09.516：`compiler_applied`，`status=applied`，`elapsed_ms=16902`，`ua=4`，`ub=4`，`ops=17`，`model_id=deepseek-flash`，`prompt_version=j10.1.0`。

三次失败耗时 17.659s / 19.024s / 26.845s，均低于 `COMPILER_MODEL_TIMEOUT_MS=30_000`（`daemon/supervisor/intent-compiler/compile-loop.ts` L52）。日志中无 `timeout`、无 `E_PATCH_POST_INVARIANT`、无「先不变量再超时」。`ua` / `ub` 从 1 递增到 4，对应四次独立用户回合，不是同一次 `runOnce` 内对模型的自动连打。

**理由（代码路径）**：

- `createOpenAiCompilerClient`（`daemon/supervisor/intent-compiler/openai-compiler-client.ts`）调用 `generateObject`（`maxRetries: 0`）；非 abort 的 catch（含「No object generated: response did not match schema.」）一律返回 `{ ok: false, reason: "network", detail }`（约 L67）。因此客户端把 schema 校验失败标成 `network`，循环再把该 `reason` 写入日志 `detail`，真正原因只出现在 `client_detail`。
- 编译循环对模型失败不按 schema 自动重试：`runOnce` 的 `attempt: 0 | 1`（同文件 L524 起）只对补丁应用的 STALE / CAS 再试一次（约 L739–L743、L791），不会在 schema 不匹配时再打一次模型。
- `noteFailure`（约 L850–L880）：`failureCount >= COMPILER_FAILURE_PROMPT_THRESHOLD`（值为 3，L53）才 `onBanner(FAILURE_BANNER_TEXT)`，否则 `onBanner(null)`。前两次失败会清 banner，且没有 `compiler_applied`，中栏可长时间无方案。本评估未再打开浏览器复核空白画面，这一段以代码加台账 L112「中栏长时间空白」互证，不另称现场复现。

**与 P-392 的强制区分**：P-392 台账与 [`p1-19-p392-playtest-four-gaps-assessment.md`](./p1-19-p392-playtest-four-gaps-assessment.md) 记载的是冻结前 `E_PATCH_POST_INVARIANT` 与触及 30s 上限的编译超时，不得与本轮三次低于 30s 的 schema 不匹配写成同一事件。本轮也未把冻结前不变量失败并入本卡。

**转立卡候选方向（只建议，不自行立卡）**：将 `generateObject` 的 schema / parse 失败从 `reason: "network"` 中拆出（例如 `invalid` / `schema`），并据此写日志 `detail`，避免可观测性把模型结构错误当成网络故障。是否在首次失败就向中栏展示明确错误、以及如何降低 DeepSeek + 全字段 required schema 的连败率，留给产品 / 提示词设计，不在本卡施工。不在本评估中改 schema 校验或 UI。

### 2.3 P121-P3 其余四条（台账 L113–L116）

#### （a）L113 冻结回链 `item_quote_backlink_uncovered_count=1`（覆盖 14）——设计如此

**台账 L113 原文要点**：快照 `item_quote_backlinks.items` 列出 15 条且各有 `evidence`；不得解释成「验收原文缺失」。本轮台账当时未能唯一确定哪一条被计为未覆盖。

**结论：设计如此（信任规则：`ai_inferred` 即使有 evidence 也不得标已覆盖）。** 不是验收原文缺失，也不是计数器误计。未覆盖的那一条已由本轮快照直读确定为 `ITEM-4`（`source=ai_inferred`，仍有 2 条 evidence）。

**理由（本轮快照直读）**：冻结快照 `.stagent/drafts/schemes/scheme-plan-mx4qqt57-tv4xhvgc.json` 中 `item_quote_backlinks.items` 共 15 条，每条 `evidence_count >= 1`。其中 14 条 `source=user_said`，**仅 `ITEM-4` 为 `source=ai_inferred`**（`evidence_count=2`，`turn_ids=['T5','T3']`）。`frozen_quotes.quotes` 共 4 条：T1 / T3 / T5 / T7（均有 `turn_text_sha256`），`ITEM-4` 的两条 evidence 都落在已密封原话集合内。快照内存放的 `scheme.acceptance` 为 ITEM-5…ITEM-11（台账已记这七条为冻结验收），它们在回链列表中均为 `user_said`；未覆盖的不是验收条目。本报告不转写条目正文。

**理由（代码路径）**：`evaluateSchemeItemBacklinks`（`daemon/pipeline/scheme-snapshot-store.ts` L226 起，注释写明「`ai_inferred` 不得标已覆盖」）在遍历 evidence 之后、给出 `covered: true` 之前，若 `item.source === "ai_inferred"` 则推入 `{ covered: false, reason: "ai_inferred" }` 并 `continue`（约 L265–L271）。冻结处理在 `daemon/server.ts` 约 L2742–L2797 调用该函数，写出 `item_quote_backlink_covered_count` / `item_quote_backlink_uncovered_count`。单测 `tests/unit/scheme-snapshot-frozen-quotes.test.ts`（约 L543）固定「`ai_inferred` 不得冒充已对照」。14 条 `user_said` + 1 条 `ai_inferred` 与覆盖 14 / 未覆盖 1 完全吻合。

**依据**：这是回链信任模型的显式规则，不是缺陷。若将来要把「已有冻结原话 evidence 的推断条目」改计为已覆盖，属于改信任规则，须另案设计，本评估不建议在未拍板前作为修证卡去改判定。

#### （b）L114 带钥匙打开后中栏首屏是最近项目列表——设计如此（现行布局）；是否应恢复冻结方案 / MERGED 合同属待设计

**台账 L114 原文要点**：带钥匙的 `launchUrl` 打开后，中栏首屏是最近项目列表，不是冻结方案或 MERGED 合同；可能是默认布局；本轮未点击切换。

**结论：对「无打开标签时渲染欢迎 / 最近项目页」而言是设计如此，不是钥匙失效或错误路由。** 本轮未再点击切换，也未做新的浏览器复核。若产品期望「带钥匙重开应直接回到冻结方案或 MERGED 合同卡」，那是新的恢复策略，归 **待设计**，不是当前 `WorkspaceLayout` 的实现错误。

**理由（代码路径）**：`src/components/WorkspaceLayout.tsx` L463–L464：`showWelcome = forceProjectWelcome || tabs.length === 0 || activeTab === null`，为真时渲染 `ProjectWelcomePage` / 开项目入口（约 L423、L652）。无打开标签时首屏就是最近项目欢迎页，与台账所见一致。钥匙解决的是会话鉴权，不在本组件里自动打开方案或合同标签。本评估不改 UI。

**转立卡候选方向**：仅当 Tina 点名要「带钥匙恢复上次中栏」时再立产品设计 / 施工卡；本评估不立卡。

#### （c）L115 工人未写出 `tsconfig.json` / `vitest.config.ts`，豁免路径未练到——覆盖缺口（记录口径），不是本轮产品缺陷

**台账 L115 原文要点**：工人未写出这两个配置文件，P1.20（a）豁免路径未练到。

**结论：覆盖事实 / 记录口径，不是「P1.20（a）交付缺失」或工人漏写配置的缺陷。** 本轮工人选择了纯 JS + `tests/run-tests.cjs` 的实现，没有触发「绿场新增测试配置」的豁免分支；因此 **不能** 用本轮 MERGED 宣称 P1.20（a）已在官方绿场被实证。也不把「工人应当写出 tsconfig / vitest.config」写成建议修证，除非产品另行规定必须生成这些文件。

**理由（现场直读）**：项目根目录在评估重读时仍无 `tsconfig.json`、`vitest.config.ts`、`vitest.config.js`。合入 6 个文件为 `package.json`、`index.html`、`src/logic.js`、`src/app.js`、`src/styles.css`、`tests/run-tests.cjs`，与台账 L43、证据 `added_tests=["tests/run-tests.cjs"]`、`modified_test_configs=[]`、`exemption=false`、`allow_test_config_mutation=false` 一致。Daemon 与项目目录未被本评估改写。

**转立卡候选方向**：若需要官方实证 P1.20（a）豁免，应另排一次会写出测试配置的绿场场景；不是本卡修证对象。

#### （d）L116 派工 `system_prompt` 未落入可查日志——建议修证（可观测性）

**台账 L116 原文要点**：派工 `system_prompt` 未落入可查日志，由 `buildWorkerTaskInstruction` 装配。

**结论：建议修证（可观测性缺口）。** 指令确实在内存中由 `buildWorkerTaskInstruction` 装配并交给工人客户端，但本轮可查日志与审计清单中没有 `system_prompt` 字段或正文，事后无法核对工人实际看到的指令。

**理由（代码路径）**：`daemon/worker/session-task-injector.ts` L409 起 `export function buildWorkerTaskInstruction`，约 L579 返回 `system_prompt`。`daemon/worker/ai-worker.ts` 约 L223 调用装配，L245 对 `task.system_prompt` 做 `assertContextHasNoVaultSecrets`；`daemon/worker/openai-client.ts` 约 L122 取 `task.system_prompt` 作为模型 system。`worker-adapter.interface.ts` 亦注明该字段由 injector 按合同逐字段装配。检索上述装配点附近，没有把 `system_prompt` 原文或摘要写入 jsonl 的落盘点。

**理由（本轮日志直读，只查键名与是否出现 `system_prompt` 子串，不打印 prompt 正文）**：

- `logs/worker-contract_1796132226938_0kxd5.jsonl` 共 10 条：第 1 条 `stream=worker`，`lines` 为 10 行施工记录（均不含 `system_prompt` 子串）；后 9 条为 `stream=stdout` 短行。顶层键为 `ts` / `level` / `kind` / `frame` / `contractId` / `stream` / `lines`，全程无 `system_prompt` / `systemPrompt` 键。
- `logs/daemon.jsonl`、四份 `journey-contract_*.jsonl`、以及 `records/contract_1796132226938_0kxd5/audit-manifest.json` 的键搜索：`system_prompt` 出现次数为 0。

**转立卡候选方向（只建议，不自行立卡）**：为派工指令增加可查、可核对的结构化痕迹（例如指令 SHA-256、长度、装配版本、以及写入了哪些合同字段的清单）。**不建议**把完整 `system_prompt` 原文写入日常 jsonl（以免扩大密钥 / 用户原文暴露面）。本评估不改日志实现，也不在报告中转载指令正文。

---

## 3. 三分类预落盘（P121-P4）

### 3.1 建议修证项

1. **执行证据 `git_info.diff_stat` / `patch_fingerprint` 在成功提交后系统性落空**（P121-P1 / 台账 L117）：`writeEvidence` 在 `commitWorktree` 之后仍用工作树 `git diff HEAD`，本轮 `diff_stat=""`、指纹为 `e3b0c442…`（空内容哈希），而 `base..task` / `base..merge` 实为 6 文件 +596 行。合并绑 `task_commit_sha`，不靠该指纹生成合入。建议修证卡：改为按 `base..task` 计值；建议同卡修复 `scope_audit.files_changed_count=0` 的同源空洞。
2. **意图编译把 schema 不匹配记为 `network`**（P121-P2 / 台账 L112）：本轮三次失败的 `client_detail` 已是「No object generated: response did not match schema.」，但 `detail=network`。建议修证卡：区分 schema / parse 与真正的网络或超时失败。
3. **派工 `system_prompt` 无探查落盘**（P121-P3 / 台账 L116）：装配路径明确，本轮 worker / daemon / journey / audit-manifest 均无该字段。建议修证卡：记录哈希、长度与装配配方，而不是完整原文。

### 3.2 设计如此项

1. **冻结回链未覆盖 1 条**（P121-P3 / 台账 L113）：未覆盖条目为快照中唯一的 `ai_inferred` 项 `ITEM-4`（有 evidence，指向已密封的 T5 / T3）。`evaluateSchemeItemBacklinks` 规定推断条目不得标已覆盖。验收 ITEM-5…ITEM-11 均为 `user_said`。不得解释成验收原文缺失。
2. **带钥匙打开后中栏首屏是最近项目列表**（P121-P3 / 台账 L114）：`WorkspaceLayout` 在无打开标签时渲染欢迎页，是现行默认布局。钥匙不负责自动打开方案或合同标签。本轮未点击切换。
3. **编译失败未满 3 次不清错、只清 banner**（P121-P2 的 UX 现况）：`COMPILER_FAILURE_PROMPT_THRESHOLD=3`。这不是把本轮失败写成 30s 超时的理由，只说明现行提示阈值。

### 3.3 待设计 / 待查证项

1. **schema 连败的模型根因**（P121-P2）：日志没有失败 raw object，无法钉死哪一个 schema 字段不合。如何降低连败率（提示词、schema、模型）待设计；不与 P-392 超时合并处理。
2. **带钥匙重开是否应恢复冻结方案 / MERGED 合同中栏**（P121-P3 / 台账 L114 的产品期望）：现行实现不是缺陷；若要「恢复上次工作台」须另案设计。
3. **P1.20（a）豁免路径仍未在官方绿场练到**（P121-P3 / 台账 L115）：覆盖缺口，待另排会写出 `tsconfig.json` / `vitest.config.ts` 的场景；不销账、不宣称该修证已被本轮实证。
4. **冻结前 `E_PATCH_POST_INVARIANT` 具体原因**（既有挂账 `P113-P1-不变量原因`）：**明确不并入本卡**，继续挂账，不关闭，也不是本评估的建议推进项。本轮三次失败是 schema 不匹配，不能用来销该挂账。

---

## 4. 仍挂账（本评估未解除）

- 合同 `MERGED`、端到端闭环走通一次口径不变。本轮到达 `MERGED` 只作为第二次独立证据，**不推翻 P-392 未走通记录**，**不宣称**端到端闭环已稳定。
- P0 / P1 收敛口径维持：专项收敛、剩余项挂账，不宣称风险完全解除。
- `P113-P1-不变量原因` 继续挂账（见 §3.3 第 4 条）。
- CI.2 继续 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED；R23 暂缓。
- Console 拆分与第二批未立卡；J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象；#344 遗留分支不动；SDK 剩余面挂账未动。
- 版本头「第 N 条」与可见编号口径差异继续挂账，本 PR 不改号；P-285 未占用不改号。
- 先存 `[card-test-debt]` warn 不在本 PR「修」。

---

## 5. 测试命令与自证

本 PR 只新增本报告并更新 `docs/ledger/README.md` 登记行，零产品代码。本地以 `tsx scripts/check-docs.ts` 核文档（不得以「修」先存 `[card-test-debt]` warn 来挤绿）。CI 须 13/13 SUCCESS 且 CLEAN（含 Windows Unit 与 macOS Typecheck）。本评估未改证据生成、schema 校验或 UI，未自行合入，未给 Tina 发信，未自行立修证卡。
