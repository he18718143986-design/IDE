# TASK-P1.19 评估报告：P-392 试玩四条新缺口

> **报告元信息**
> - **任务编号**：[`TASK-P1.19`](../specs/development-tasks-completed.md#task-p1.19)（估算 M · 优先级 P1 · 纯评估型 · 立卡 P-393 / [#519](https://github.com/he18718143986-design/IDE/pull/519) squash `a620132a7ac3bc054e47e01be4dd1c437d3aecc9`，父提交 `af1d0f0f5e5172a4cb3495aa29a94d142402b614`，树 `62c087e98d60dc7e73df12eafc3b3556d9f0cb9b`；评估交付 [#520](https://github.com/he18718143986-design/IDE/pull/520) squash `c5d9a4e8deeb779f4cc13f5f83c1ebe57898f77a`；完工回写 P-395，卡面 `COMPLETED`）
> - **授权**：Tina t1515u「授权合并 #519」并点名开工评估。评估报告由 [#520](https://github.com/he18718143986-design/IDE/pull/520) 交付；评估当时只落盘本报告与 ledger 登记行，不翻转卡面、不改索引 / changelog / 版本头 / 矩阵 / Sprint。完工回写 P-395 将卡面标为 `COMPLETED` 并同步枢纽文件；§2 / §3 / §4 结论原文未改。发现的缺口如实记录，**修证另立卡，本回写不自行立卡**。
> - **基线主线**：`a620132a7ac3bc054e47e01be4dd1c437d3aecc9`（P-393 立卡合入后的 official main）
> - **操作者**：由我执行
> - **评估时间**：2026-12-01，时间均标注 Asia/Hong_Kong（UTC+8）
> - **外部参照**：允许引用外部架构审查的「Validator Independence」框架作定性参照。本评估在仓库文档、ledger、规格与本工作树源码中检索 `Validator Independence` / 「验证独立性」，**未找到该审查原文**；下文只把该框架当作具名定性参照，不编造引文。
> - **诚实口径（逐字保留）**：**本卡只评估不施工；不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除**。合同 `MERGED`、端到端闭环走通一次口径不变（P-392 本轮主路径未走通如实记录，不推翻前序口径）。P-392 台账与既有挂账（含 `P113-P1-不变量原因`）不整条销账。J.55 复现已锁定为设计如此，只作附录，不作新缺口。源码审计与现场复现分级标注；推断标 `ai_inferred`。

---

## 1. 评估方法与现场纪律

评估按卡面顺序进行：先 **P119-P1** `E_TEST_CONFIG_MUTATED`，再 **P119-P2**「可增删习惯 vs 冻结验收」，再 **P119-P3**「编译失败再超时」，再 **P119-P4**「新标签不带访问钥匙」，最后 **P119-P5** 按三分类落盘本报告。

- **源码审计**：在 official main `a620132a7ac3bc054e47e01be4dd1c437d3aecc9` 上直读判定、豁免、验收接线、编译超时与会话钥匙路径。未改任何产品代码。
- **现场取证**：只读使用本轮留存试玩目录 `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201` 与 Daemon 3005 / pid **75617**（launcher 75608）。允许读合同、证据 JSON、冻结快照、Worker worktree 源码；**禁止**写入台账 / 方案 / 合同，禁止停止、重启或清理任何试玩 Daemon，禁止把 `.stagent/` token 或 `deepdeep.env` 拷离本机，本报告不打印 token。
- **未做的事**：未打开浏览器再做页面试玩；未再 POST 冻结 / 确认开工 / merge / shutdown；未消耗新的模型额度；未对 `/Users/tina/IDE` 做 fetch / pull / reset；未触碰 PR #344；未立修证卡；未开始完工回写 PR。

### 1.1 现场指纹（2026-12-01 约 06:30–06:40 Asia/Hong_Kong 核）

机器：Tina 的 Mac（machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`）。该机间歇不可达，部分二次直读曾失败后重试成功。

| 对象 | 核验结果 | 本评估是否改动 |
| :--- | :--- | :--- |
| 本轮试玩目录 `/Users/tina/Downloads/stagent-p114-p118-playtest-20261201` | 仍在。官方合同 `contract_1796073891615_j3lbs` 仍为 `AUDITED`；冻结快照 `scheme-plan-mx3rzsfd-m6s53sm8`（digest `c75c900d…dc4025`）仍在；证据 `…-evi_1796074083617_70v01.json` 仍在；Worker worktree `task-contract_1796073891615_j3lbs` 仍在。项目 `main` 仍只有初始 README / `.gitignore`（合入未发生） | 只读提取字段与源码；**未改这些文件** |
| Daemon 3005 pid **75617**（launcher 75608） | 本轮评估开始时仍监听 `127.0.0.1:3005`，启动于 2026-12-01 05:19:06 Asia/Hong_Kong，源码 worktree `/private/tmp/ide-worktrees/p114-p118-playtest-20261201` | 只读文件取证。本轮为减少日志追加，**未**再发 `GET /health` |
| 第一份试玩目录与 Daemon 3002 pid **17859**、3003 pid **28192** | 按纪律原样保留 | 未探测、未停止、未改文件 |
| Daemon 3004 | 已停止 | 未再启动 |
| B 线目录 | 保留 | 未改 |

---

## 2. 逐条定性

每条先给结论，再给证据。证据分级：**源码审计** / **现场复现**。推断标 `ai_inferred`。

### 2.1 P119-P1 `E_TEST_CONFIG_MUTATED`（优先）

**总判断：建议修证（需豁免规则）。** 要拆成两层，避免把「P0.14 对未登记新增配置 fail-closed」误写成谓词 bug。

#### （a）未登记新增配置被写入 `modifiedTestConfigs` 并在未豁免时以 `E_TEST_CONFIG_MUTATED` fail-closed——设计如此，不是误判

**源码审计**（official main `a620132a`）：

- `classifyTestAssetKind`（`src/lib/test-asset-manifest.ts` L38–L45、L72–L88）把仓库根或子目录的 `tsconfig.json` / `vitest.config.ts`（以及 playwright / jest / pytest.ini / `.mocharc` 等，见 `CONFIG_FILE_PATTERNS`）判为 `config`。
- `classifyTouchedTestPaths`（`daemon/guard/test-integrity.ts` L341–L351）：`assetKind === "config"` 时，基线已有且内容变化或被删，写入 `modifiedTestConfigs`；**基线不存在但磁盘上新建的配置文件同样写入 `modifiedTestConfigs`，并列入 `unregisteredAssets`**。未见「绿场从零项目 / 基线本无测试配置」的单独分支。
- `executeBaselineRerun`（同文件 L837–L850）在 `modifiedTestConfigs.length > 0` 且 `allowTestConfigMutation` 不为真时，直接 `failure_code: "E_TEST_CONFIG_MUTATED"`，`triggered: false`，不进入基线重跑。失败文案为 `Test configuration mutated without exemption: …`——对「篡改已有配置」与「新增未登记配置」使用同一字符串。
- 编排器 `ContractOrchestrator`（`daemon/pipeline/orchestrator.ts` L1283–L1323）以合同 `authorization.execution_permissions.allow_test_config_mutation === true` 为**唯一**豁免开关（未声明则视为未豁免），并先于 `executeBaselineRerun` 写入同一失败码。
- `executionPermissionsSchema`（`src/lib/contract.schema.ts` L196–L197）中该字段为 `z.boolean().optional()`。官方 schema 默认值（L568–L573）与 `createContractDraft` 工厂（L846–L854）都**不**置该旗；工厂可选的是 `allow_baseline_test_mutation`，不是配置豁免。
- `getMinimalBaselineEnv`（`daemon/guard/test-integrity.ts` L200–L225）的 allowlist 是影子重跑的**环境变量**白名单（`PATH` / `HOME` / `NODE_ENV=test` 等），不是配置文件豁免名单。不得把二者写成同一件事。
- P0.14 台账（`docs/ledger/p0-14-test-asset-manifest-and-baseline-registration.md`）已写明：未获 `allow_test_config_mutation` 时对 `modifiedTestConfigs` 确定性 fail-closed；「未在基线登记的新增配置或关键资产，未获豁免时确定性 fail-closed 拦截。」实现与该设计一致。

#### （b）官方绿场确认开工路径授权写这些配置文件，却不置唯一豁免——建议修证

**现场复现**（本轮官方合同与证据，2026-12-01 只读直读）：

- 证据 `contract_1796073891615_j3lbs-evi_1796074083617_70v01.json`：`verdict.status=FAILED`，`can_merge=false`，`reason_code=UNSAFE_EXECUTION`，`summary` 为「基线测试隔离重跑阻断（E_TEST_CONFIG_MUTATED: Test configuration mutated without exemption: tsconfig.json, vitest.config.ts）」。
- `test_integrity`：`added_tests=["tests/habits.test.ts","tests/storage.test.ts"]`（新增用例本身走已有「可新增测试」路径）；`modified_test_configs` 与 `unregistered_test_assets` 同为 `tsconfig.json`、`vitest.config.ts`；`allow_test_config_mutation=false`；`exemption=false`；`baseline_rerun_triggered=false`。即这两份文件是**基线不存在的新建配置**，不是改已有基线配置。
- 官方合同 `contract_1796073891615_j3lbs`：`lifecycle_state=AUDITED`；`authorization.execution_permissions` 只有 `allowed_commands` / `allowed_environment_variable_names` / `network_policy` / `dependency_changes_allowed`，**未置** `allow_test_config_mutation`（也未置 `allow_baseline_test_mutation`）。`writable_paths` 却包含 `tsconfig.json`、`tsconfig.*.json`、`vitest.config.*`、`vite.config.*`、`*.config.ts` 等。九条固定底线命令在 P-392 台账中记为 exit 0，合入仍被测试完整性阻断；本评估直读了证据里的失败码与配置名单，未再重放 merge。

**结论**：把绿场新建 `tsconfig.json` / `vitest.config.ts` 判进 `modifiedTestConfigs` 并在未豁免时 fail-closed，是 P0.14 的既有设计，不是分类函数写错。活缺口是：**官方绿场路径一边授权 Worker 写这些文件，一边不给出唯一豁免，也没有「基线本无配置时允许新增」的规则**，于是从零项目的合理脚手架会被 `E_TEST_CONFIG_MUTATED` 挡住，合同到不了 `MERGED`。这需要豁免规则修证（例如绿场新增与篡改已有基线分流，或确认开工时与 `writable_paths` 对齐置旗）。具体形态留给修证卡，本卡不施工、不改判定逻辑。

「Validator Independence」在此只作具名参照：本条正是验证门（测试完整性）与授权范围（绿场 `writable_paths`）在真实流程里没有对齐的活缺口。因未找到审查原文，不作引述。

---

### 2.2 P119-P2 「可增删习惯 vs 冻结验收」

**总判断：建议修证（验收口径接线，不是「验收只有三条」）。** 须区分需求理解与验收口径，并以冻结验收原文为真源。

#### （a）台账 L33「验收 8 条」与 L118「写死三项」——以冻结原文为准

**现场复现**（冻结快照 `scheme-plan-mx3rzsfd-m6s53sm8` 与官方合同 `supervisor_metadata.acceptance_refs`，文本一致）：

| id | 冻结验收原文 |
| :--- | :--- |
| ITEM-6 | 打开页面能看到喝水、运动、阅读三项习惯 |
| ITEM-7 | 点击某项习惯后，该项显示今天已完成 |
| ITEM-8 | 对已完成的习惯再点一次，今天的打卡被取消 |
| ITEM-9 | 统计区只显示今天完成了几项和一共几项，并随打卡变化更新 |
| ITEM-10 | 刷新页面后今天的打卡记录还在 |
| ITEM-11 | 页面上没有新增或删除习惯的入口 |
| ITEM-12 | 今天按本地时区零点到第二天零点计算，跨过零点后统计切换为新的一天 |
| ITEM-13 | 打开页面无需登录即可直接使用 |

「写死三项」是 **ITEM-6 的产品内容**（喝水、运动、阅读），不是「验收只有三条」。无增删入口是 **ITEM-11**，同属八条之一。P-392 L118 把「验收写死三项、没有新增或删除入口」并列表述，容易读成条数问题；评估以冻结原文纠正这一读法。

#### （b）八条验收进了 `acceptance_refs`，没有进入 Worker 看到的 `intent.acceptance_criteria`

**源码审计**：

- `buildConfirmContractFromScopePlan`（`src/lib/journey/confirm-scheme-contract.ts` L44–L47、L67–L72、L147）：`intent.acceptance_criteria` 取自 `plan.verification.plain`（为空则回退「按方案验收」）；`scheme.acceptance` 只投影进 `supervisor_metadata.acceptance_refs`（id / text / check），**不覆盖** `intent.acceptance_criteria`。
- 绿场且仓库没有 `package.json` 测试脚本时，`verificationFromPackageJson`（`daemon/supervisor/scope-plan-builder.ts` L310–L315、L351–L356）把 `verification.plain` 写成「这个项目没有自动检查，完成后需要你试玩确认」；随后 L890–L891 再追加 `BASELINE_GATE_PLAIN`（「固定底线清单检查必须全部跑到，缺项、未跑或退出码非 0 则不得 can_merge」，定义于 `daemon/guard/baseline-gates.ts` L104–L105）。这正好是本合同仅有的两条 `intent.acceptance_criteria`。
- `buildWorkerTaskInstruction`（`daemon/worker/session-task-injector.ts` L465–L471）「验收标准（acceptance_criteria）」一节**只渲染** `contract.intent.acceptance_criteria`，不读取 `supervisor_metadata.acceptance_refs`。

**现场复现**：

- 官方合同 `intent.acceptance_criteria` 只有上述两条泛化项；`supervisor_metadata.acceptance_refs` 完整保存 ITEM-6…ITEM-13（含 ITEM-11）；`scheme_item_ids` 为 `ITEM-1` / `ITEM-2` / `ITEM-3`（桩投影，不是八条验收 id）。
- Worker worktree `task-contract_1796073891615_j3lbs` 的 `src/main.ts` 有 `#composer` 表单、「添加习惯」按钮、「删除」按钮，以及空态「还没有习惯，先添加一个开始打卡吧。」`src/habits.ts` 提供 `createHabit`，**没有**预置喝水 / 运动 / 阅读三项。这与 ITEM-6、ITEM-11 直接冲突，也与「Worker 从未在指令里看到这两条冻结原文」这一接线事实相符。

**结论**：这不是「验收只有三项」的条数误读，也不是单纯把锅推给 Worker 理解错需求。冻结验收原文仍在方案与 `acceptance_refs` 里，但确认开工把 Worker 指令建在 `plan.verification.plain` 的泛化项上，八条产品验收没有进入施工指令。建议修证的是这条验收口径接线；本卡不改验收口径、不改 Worker、不改 UI。本轮合同未合入、也未做页面试玩确认，现场证据止于合同字段与 worktree 源码。

---

### 2.3 P119-P3 编译失败再超时

**总判断：须拆开，不能写成一条「编译器坏了」。** 30 秒超时是设计如此；被拒补丁没有 journal 是细节不足（建议修证可观测性）；本轮首轮 `E_PATCH_POST_INVARIANT` 的具体不变量原因仍待查证，且**不能**用来销账已挂账的 `P113-P1-不变量原因`。

**现场复现**（以 P-392 台账 L31–L33、L115 为已落盘现场事实；本评估未再消耗模型额度、未重放编译）：

1. 2026-12-01 05:19:45 Asia/Hong_Kong：首条用户回合后，意图编译器记 `compiler_failure` / `stage=rejected` / `detail=E_PATCH_POST_INVARIANT`（`elapsed_ms=8546`，`failure_count=1`）。当时台账 `active.json` 尚未出现，中栏 `available=false`。日志仍无被拒补丁 journal。
2. 05:21:47：第二次记 `compiler_failure` / `stage=model` / `detail=timeout` / `client_detail=aborted`（`elapsed_ms=30007`，`failure_count=2`）。中栏仍空。
3. 05:22:52：第三次才 `compiler_applied`（`elapsed_ms=17451`）。中栏出现「习惯打卡列表」。这是**冻结前**的失败，不是冻结闸门。

**源码审计**：

- `COMPILER_MODEL_TIMEOUT_MS = 30_000`（`daemon/supervisor/intent-compiler/compile-loop.ts` L52）。到达上限后 abort，返回 `{ ok: false, reason: "timeout", detail: "aborted" }`（L655–L668）。第二次失败的 30007ms / `aborted` 与该上限一致——**设计如此**。
- `mergeSchemePatch`（`src/lib/journey/scheme-patch-engine.ts` L1678–L1688）在 `auditLedgerState` 有 issues 时立刻 `return { status: "rejected", code: "E_PATCH_POST_INVARIANT", … }`，**早于** `journal.verdicts = verdictsOf()`。被拒路径把 journal 带回，但 verdicts 未写入。
- 编译器对 `merge.status === "rejected"` 只调用 `noteFailure`（`compile-loop.ts` L777–L808）：写 `compiler_failure` 日志（stage / detail / elapsed_ms 等），**不** `casWrite` 被拒补丁 journal。因此现场只能看见失败码，看不见是哪一条不变量。

**结论**：

- 30 秒模型超时：设计如此。
- 被拒补丁不落 journal、失败可见但细节不足：建议修证（可观测性）。与已挂账 `P113-P1-不变量原因` **症状同类、时点不同**——本轮发生在冻结前首两次编译，项目 A 那条是冻结后 follow-up。本评估**不**把本轮写成已经钉死或销账该挂账项。
- 本轮首轮 `E_PATCH_POST_INVARIANT` 的具体不变量原因：因无 journal，**仍待查证**。

---

### 2.4 P119-P4 新标签不带访问钥匙

**总判断：设计如此。** 新开的同源标签若不带 `#token=` fragment，本来就不会自动带上主会话。

**源码审计**：

- `saveConnection`（`src/lib/daemon-api.ts` L223–L226）把 `baseUrl` 与 session token 写入 **sessionStorage**，不写 localStorage。
- `loadConnection`（同文件 L164–L218）优先读 URL `#token=` fragment，再读 sessionStorage；仅在「没有 fragment 且 sessionStorage 为空」时，才把 localStorage 当作一次性引导源，并仍落回 sessionStorage。新标签有自己的 sessionStorage，不会继承原标签的钥匙。
- `POST /api/session/relaunch` / `handleSessionRelaunch`（`daemon/server.ts` L4272–L4310）是 TASK-C.8c「无钥匙冷开自救」：不要求 Bearer，只返回当前 Daemon 工作区带 `#token=` 的 `launchUrl`。`OpenProjectEntry.tsx` L289–L303 在没有钥匙时展示「还没带上访问钥匙。」并指向「一键重开（带钥匙）」。

**现场复现**：P-392 台账 L117 已记录：同源 `http://127.0.0.1:3005/` 新标签出现 `Bearer session token required` / 「还没带上访问钥匙」，靠「一键重开（带钥匙）」才连上。本评估未再打开浏览器；源码与既有观察一致。

**结论**：这是 sessionStorage 隔离加 fragment 引导的既有设计，「一键重开」是为此准备的恢复路径，不是漏传会话。不建议当缺陷修；若以后要做「新标签自动带钥匙」，那是产品设计变更，本卡不立。

---

## 3. 三分类预落盘（P119-P5）

### 3.1 建议修证项

1. **P119-P1（b）绿场新增测试配置与唯一豁免开关不对齐。** 官方确认开工授权写 `tsconfig.json` / `vitest.config.*`，但不置 `allow_test_config_mutation`，也没有「基线本无配置时允许新增」的规则，导致从零项目的合理脚手架被 `E_TEST_CONFIG_MUTATED` 阻断合入。需豁免规则修证；本卡不改判定逻辑。证据：`test-integrity.ts` L349–L351、L837–L850；`orchestrator.ts` L1283–L1323；合同未置旗但 `writable_paths` 含这些文件；证据 JSON 的 `unregistered_test_assets` 与失败码。
2. **P119-P2 冻结验收未进入合同 `intent.acceptance_criteria` / Worker 指令。** 八条冻结原文（含 ITEM-6「写死三项」、ITEM-11 无增删入口）只在 `acceptance_refs`；Worker 只看到两条泛化验证白话，并实现了添加 / 删除入口。这是验收口径接线问题。证据：`confirm-scheme-contract.ts` L44–L47、L147；`session-task-injector.ts` L465–L471；`scope-plan-builder.ts` L310–L315、L890–L891；官方合同字段与 worktree `src/main.ts`。
3. **P119-P3（b）被拒补丁不落 journal。** `E_PATCH_POST_INVARIANT` 在写 `journal.verdicts` 之前返回；`noteFailure` 只记日志、不 `casWrite` 被拒补丁。失败可见、细节不足。证据：`scheme-patch-engine.ts` L1678–L1688；`compile-loop.ts` L777–L808；P-392 台账 L31、L115。

### 3.2 设计如此项

1. **P119-P1（a）未登记新增配置 fail-closed 不是谓词误判。** 与 P0.14 设计一致：新建配置进入 `modifiedTestConfigs` + `unregisteredAssets`，未获 `allow_test_config_mutation === true` 时确定性阻断。`getMinimalBaselineEnv` 不是配置豁免名单。
2. **P119-P3（a）30 秒编译模型超时。** `COMPILER_MODEL_TIMEOUT_MS = 30_000`；本轮第二次失败 `elapsed_ms=30007` / `detail=aborted` 符合该上限。
3. **P119-P4 新同源标签不带 `#token=` 不继承主会话。** sessionStorage 隔离；`saveConnection` 不把钥匙写入 localStorage；「一键重开」是 C.8c 设计自救。

### 3.3 待设计 / 待查证项

1. **本轮冻结前首轮 `E_PATCH_POST_INVARIANT` 的具体不变量原因。** 因无被拒补丁 journal，无法钉死是哪一条审计规则。不把它写成已销账 `P113-P1-不变量原因`（时点不同：本轮冻结前 vs 项目 A 冻结后 follow-up）。该挂账项维持。
2. **绿场配置豁免规则的具体形态、以及方案验收进入合同 / Worker 指令的产品形态。** 本卡只确认需要修证，不设计方案、不立修证卡。

---

## 4. 仍挂账（本评估未解除）

- 五项事实边界维持。
- `DES-P18-01` / `DES-P18-02` 维持挂账。
- P1.11 卡片内残余 / 待设计项维持挂账。
- `P113-P1-完整基线形态`、`P113-P1-不变量原因` 维持挂账。
- 合同 `MERGED`、端到端闭环走通一次口径不变；P-392 本轮主路径未走通（官方合同停在 `AUDITED`，项目 `main` 未合入 Worker 产出）如实记录，不推翻前序口径。
- **不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险已解除。**
- CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 保持关闭；J.16 已 COMPLETED；J.22 无可开工对象；#344 遗留分支不动；SDK 剩余面挂账未动。

---

## 5. 附录：J.55 复现（不作新缺口）

P-392 台账 L119 再次记录：`scheme_binding.confirmation_id` 存的是规划编号 `scheme-plan-…`，而不是开工编号 `scheme-start-…`。P1.13 已将其定性为 J.55 已锁定的**设计如此**。本卡按立卡排除项只作附录备忘，不列为新缺口，不进入 §3 三分类计数。

---

## 6. 测试命令与自证

本报告是纯 docs 评估，主证据为 official main 源码直读与留存现场只读核对，不是新增单测。预期 CI 必需面 13/13 CLEAN（含 Windows Unit 与 macOS Typecheck）。预存 `check:docs` card-test-debt **警告不修**。本文件与 `docs/ledger/README.md` 开放项登记行相互引用；产品代码零 diff；不改 changelog / 版本头 / 索引 / 矩阵 / Sprint。
