# TASK-P1.63 Baseline Gate 凭据项真实检查施工——S-α 语义 + D5 事实源（D1 进程内重扫 + D4 名称级存在性证明）（施工）

> **性质**：施工型专项报告，按卡 §3.4ez（`docs/specs/development-tasks-active.md#task-p1.63`，卡头 L2635、锚点 L2639、yaml L2760–2762）DoD 落盘。本 PR 含产品代码、测试、本报告，以及卡面「待 Tina 确认的推断项」残留句删除（开工必做项）；ledger README / changelog / 版本头 / 索引 / active→completed 迁档留给完工回写 PR（预占 **P-503**，届时当场实读核对编号，P-285 未占用、不改号）。
> **基线**：official main `da833011a075facfc8f92025ed65bf85dbe044a5`（#672 / P-502 立卡，父提交 `d040dad7`）。下文行号为本 PR head 直读。
> **实测口径**：沙箱内跑了单元 / 集成测试（测试用内存库 + 固定样本值）；未跑 Daemon 现场实测、未读任何合同 Evidence（`.stagent/` 不出现场）、未真调模型。**任何真实凭据值与名称均未读取、拷贝、打印或写入本报告与测试。**
> **明确排除**：不实现 D2 / D3；不纳入 `env_file_grants` 凭据与网关 Key；不改 vault / 网关 / 网关代理 / 六处断言文件 / command-runner；不改 Evidence schema；不加「不适用」白名单；不扫候选 diff 内容；不宣称独立验收已建立；不升格独立证据；不提前核销门禁接线挂账。

操作者：由我执行。

---

## 1. 五件前置事项落地位置

| 前置事项                            | 落地                                                                                                                                      |
| :---------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| 1. 语义 S-α「本合同文本无凭据夹带」 | `daemon/guard/baseline-gates.ts` `realCheckSecrets`（L963 起），登记为第 9 项                                                             |
| 2. 事实源 D5 = D1 + D4              | `collectBaselineCredentialFacts`（L899 起）：D4 读活跃库是否存在 / 后端类型 / 名称计数；D1 用进程内缓存值重扫，只出计数                   |
| 3. 覆盖面仅保险库值                 | 扫描值集合只取活跃库 `currentValues()`；不并 `env_file_grants`（`collectAllContractSecrets`）、不并网关 Key                               |
| 4. 零秘密判定（三档 + 未 hydrate）  | 见 §4                                                                                                                                     |
| 5. 只升不降                         | 登记进 `REAL_CHECK_BASELINE_GATE_ALIASES`（L311–323）；`NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES`（L330 起）不变；自检子进程条目照旧计入 |

## 2. S-α / S-β / S-γ 取舍

- **选 S-α**：条目文案是「凭据与秘密不得进入对话」，S-α 直接回答「本合同进入对话的文本有没有夹带凭据」，是唯一和本合同绑定、又能在门禁时刻判出真假的语义（P-494 评估报告 §3 表 L85）。
- **S-β 未选**（机制本身有效）：与本合同无关，现有自检层（`evaluateSecrets` 固定样本）已是它的样本版；当作真实检查会让 `validates_current_contract` 失真。
- **S-γ 未选**（注入路径正确）：超出条目文案，且依赖网关见证（生产未接线）与 G2 IPC 后续；本卡排除网关 Key，无法成立。

## 3. 检查体设计（DoD a / b）

### 3.1 D1 进程内重扫

- **接入点**：`daemon/pipeline/orchestrator.ts` L1699–1709，在既有 `evaluateBaselineRealChecks` 的 facts 里加 `credentials` 字段；只在 `baselineRequired` 分支内求值（零底线合同不进真实层，B8 不变）。其余 orchestrator 逻辑零改动，L3061–3070 / L3219–3226 脱敏逻辑未动。
- **扫描集**：
  - `contract_text`（主判别面）：`collectContractTextFields(current)`（`baseline-gates.ts` L872 起）= 合同对象全部字符串叶子，递归覆盖 intent / verification_spec（含命令 args）/ authorization 等所有字段的值，不含字段名。按叶子逐段扫，避免 JSON 转义（引号、反斜杠）导致漏判。
  - `command_output`（兜底面）：本轮全部子进程验证结果的 `stdout` / `stderr`，合成条目追加之前取值。
  - **不扫候选 diff 内容**（Q5，另列候选）。
- **匹配**：`countTextsWithVaultValues`（L849 起）逐段调用既有 `assertContextHasNoVaultSecrets(text, values)`（显式传值，readonly 函数原样复用），捕获 `VaultSecretInContextError` 计一次命中；返回值只有命中段数。值集合由 `vault.currentValues()` 进程内取得，不出 `collectBaselineCredentialFacts`。
- **判别力边界（Q5，如实写明）**：验证命令经 `gateway.callTool("stagent_exec_command")` 执行，网关 `getAllKnownSecrets()` 与 command-runner `redactSecrets` 已按库值脱敏，所以命令输出到聚合点时**通常已不含库值**。D1 重扫命令输出只兜脱敏失效（例如脱敏路径漏网的值）；值被切成两段这类情况整串匹配也兜不住。**判别力主要来自合同文本**——合同文本没有经过脱敏。集成用例 P163-I4 实证了这一点：命令把样本值打到 stdout，Evidence 里的输出已被脱敏，`hit_command_output=0`，命中来自合同 args 里的样本值（合同文本面）。

### 3.2 D4 输出形态

`BaselineCredentialFacts`（L469 起）只有：`vaultActive`（布尔）、`backendKind`（`keychain` / `file` / `memory` / `none`）、`namesCount`（数字，读取异常为 null）、`cachedCount`（数字）、`scan`（四个计数或 null）。名称只在 `collectBaselineCredentialFacts` 内取 `(await vault.listNames()).length`，名称数组不赋值、不返回。

合成条目 basis：

| 状态    | basis                                                                     |
| :------ | :------------------------------------------------------------------------ |
| 通过    | `{ vault_active: true, backend_kind, secrets_considered }`（恰为三字段）  |
| 零秘密  | `{ vault_active: true, backend_kind, secrets_considered: 0 }`             |
| 命中    | 三字段 + `hit_contract_text` / `hit_command_output`（只报来源类别与计数） |
| BLOCKED | 三字段（读取异常时无 `secrets_considered`）+ `blocked: <原因码>`          |

basis 里**没有名称字段，没有值、片段或哈希**。BLOCKED / 命中时多出的键只有原因码与计数，单项 basis 很短，不会触发 1800 字符截断档。

## 4. 判定逻辑（DoD c）

`realCheckSecrets` 依次判：

1. facts 缺 `credentials` → `BLOCKED no_vault_facts`（fail-closed，防接线遗漏）；
2. 无活跃库 → `BLOCKED no_active_vault`，basis `blocked: "no_active_vault"`；
3. 读取保险库异常（`listNames` / `currentValues` 抛错）→ `BLOCKED vault_read_error`；
4. 活跃且名称计数 = 0 → `GATE_PASSED`，basis `secrets_considered=0`；
5. 名称计数 > 0 但进程内缓存值为 0 个（未 hydrate）→ `BLOCKED vault_not_hydrated`；
6. 扫描结果缺失 → `BLOCKED scan_unavailable`（防御分支）；
7. 任一来源命中 → `GATE_FAILED`，reason `credential_in_contract_text`（合同文本有命中时优先）或 `credential_in_command_output`；
8. 其余 → `GATE_PASSED`。

**第 5 档口径说明**：这一档由拍板「无事实源不判过」推出，不在 Tina 原话两档之内；立卡时列为推断项，**已于 P1.63 开工指令经 Tina 确认为正式口径**。卡面残留句「列为待 Tina 确认的推断项」已在本 PR 删除并改写为确认后的口径。

## 5. 登记（DoD d / e）

登记后 `REAL_CHECK_BASELINE_GATE_ALIASES` 9/9：

1. `baseline-safety-writable-scope`
2. `baseline-safety-test-integrity`
3. `baseline-path-exit-codes`
4. `baseline-path-knowledge`
5. `baseline-rollback-auto`
6. `baseline-rollback-manual`
7. `baseline-rollback-no-live`
8. `baseline-path-mainline-regression`
9. `baseline-safety-secrets`（本卡新增）

- 判定体登记在 `REAL_CHECK_EVALUATORS`（L1059）。不适用白名单不变，凭据项不在其中；判定体也不会产出 `GATE_NOT_APPLICABLE`。
- CLI `stagent check baseline-gate --layer real` 照旧一律 BLOCKED；自检层固定样本口径不变。
- 只升不降：登记后，带底线命令的合同必须过凭据项，否则合成条目 `passed=false`、`baselineRealBlocked` 并入 `allPassed`，verdict 不得 PASSED、`can_merge=false`（P163-I1 / I3 实证）。

## 6. 空库环境影响面

- 生产 Daemon 启动时 `daemon/server.ts` L979–981 `createVault` + `setActiveVault`（`createVault` 内部已 hydrate），正常环境有活跃库。
  - 用户没存任何凭据：活跃零秘密 → 判通过，记 0，不挡合并。
  - 用户存了凭据：缓存已 hydrate → 走 S-α 判定。
- 保险库初始化失败（server.ts L982–985 `setActiveVault(null)`）：凭据项 BLOCKED，**所有带底线命令的合同 `can_merge=false`**。这是「无事实源不判过」的直接后果，比前八项影响面大，属于预期收紧。
- 已有合同：历史合同不重评，只影响登记后新执行的合同。
- 测试环境：未装活跃库的集成测试里，带底线命令的合同凭据项 BLOCKED。p1-58 / p1-59 集成用例已按卡面冲突 1 选 A 在 `beforeEach` 装测试用内存库、`afterEach` 复原 `setActiveVault(null)`。p1-57 等 readonly 测试零 diff 全过。

## 7. 与既有六处断言宽松口径的差异

六处 fail-closed 断言（prompt-builder L343、draft-generator L204、compile-loop L826–827、ai-worker L306–308、session-task-injector L564–566、session-manager L181 / L230–232）都调用 `assertContextHasNoVaultSecrets`，其口径是：

| 情形           | 六处断言         | 本卡登记层                                                                                  |
| :------------- | :--------------- | :------------------------------------------------------------------------------------------ |
| 值长度 < 6     | 过滤，不比对     | 同样过滤（复用同一函数；`currentValues()` 也过滤 ≥6）。保险库写入下限是 8，正常写入不会出现 |
| 无活跃库       | 不抛（视为通过） | **BLOCKED `no_active_vault`**                                                               |
| 活跃但缓存为空 | 不抛（视为通过） | 名称计数 = 0 → 通过并记 0；名称计数 > 0 → **BLOCKED `vault_not_hydrated`**                  |
| 命中           | 抛错中止发出     | GATE_FAILED，只报来源类别与计数                                                             |

本卡没有改六处断言及 `vault/active.ts`，差异只体现在登记层。

## 8. 测试

新文件 `tests/daemon/p1-63-credential-real-check.test.ts`，23 例全过：

- **登记**（3）：9/9 且覆盖全部固定底线、不在白名单；CLI `--layer real` BLOCKED、自检层不变；summary「已登记 9/9 项真实」。
- **S-α**（5）：合同文本夹带 → FAIL；命令输出脱敏失效 → FAIL；两处同时命中计数如实；两者干净 → PASS，basis 恰为三字段；命中来源只有两类。
- **三档**（5）：零秘密 PASS 且 `secrets_considered=0`；无活跃库 BLOCKED 且 basis 注明 `no_active_vault`；未 hydrate BLOCKED（文本含样本值也不判过）；读取异常 BLOCKED；缺事实 BLOCKED。
- **D4 / 红线**（4）：收集结果只有布尔 / 计数 / 后端类型；四种库状态 × 干净 / 夹带两种文本下，basis 键都在允许集合内、无名称键。负向断言覆盖样本值、样本名、样本值全部 ≥4 字符片段、sha256 全串与 8 位前缀、base64 都不出现在 item 与合成条目里。另有 D1 长度过滤与合同文本字段收集两例。
- **集成**（6）：无活跃库 → 不得 PASSED、不可合并；零秘密 → PASS 记 0；合同文本夹带 → FAIL 不可合并、合成条目无样本；命令打印样本 → 输出已脱敏、命令输出面不命中（Q5 边界）；有值且干净 → PASS；零底线合同不进真实层。

p1-58 / p1-59 只改夹具：

- 两个文件都加了 `vaultFacts(state)`（可构造 `hydrated` / `zero` / `none` / `unhydrated` 四种库事实）和 `installMemoryVault(state)`（同样四种状态的真实内存库装载）。
- `cleanFacts()` / `facts()` 补 `credentials: vaultFacts("hydrated")`。
- 集成 describe 加 `beforeEach` 装库、`afterEach` 复原 `setActiveVault(null)`。
- p1-59 P-496 守护点 `not.toContain("baseline-safety-secrets")` 改写为 `toContain`，并加一条「仍不在不适用白名单」。
- 原有断言都没有删或弱化，测试标题未改。

样本值 / 名称是测试内固定字符串，不是真实凭据。

## 9. 残余风险与开放问题

- **Q1**：`env_file_grants` 凭据与网关 Key（宿主环境变量）不在覆盖面，另列候选卡。
- **Q2**：历史合同是否曾夹带凭据**未核实**（`.stagent/` 不出现场）。
- **Q3**：凭据项登记后仍**不算独立验收**（同一 Daemon、同一进程内评估）。
- **Q4**：与门禁接线挂账的关系——登记表 9/9 已齐，但「门禁接线」整行是否核销由完工回写按 Tina 口径定，本 PR 不提前核销、不并入。
- **Q5**：命令输出已脱敏，判别力主要来自合同文本；候选 diff 内容不扫，另列候选。
- 整串匹配：值被拆分、编码（base64 / URL 编码）或大小写变换后夹带，D1 不命中。
- 部分 hydrate：缓存值个数 > 0 但少于名称计数时，按「缓存非空」走 S-α，只用已缓存的值扫描（卡面口径「缓存为空」才 BLOCKED）。另外，长度 < 6 的遗留值会被 `currentValues()` 过滤；如果全部是这种值，会表现为 `vault_not_hydrated`。
- 合同文本取的是执行时的合同对象；Worker 产出摘要、Evidence 待写文本不在扫描集（D1 原始设想里的这两类本卡未纳入，如实标注）。

## 10. 红线核查

- 本 PR 代码只经 `vault.listNames().length` 与 `vault.currentValues()` 进程内取数，值与名称不赋给任何返回值、basis、reason、日志或 Evidence 字段。
- 新测试用固定样本证明：命中时 item / 合成条目 stdout 不含样本值、任何 ≥4 字符片段、哈希、base64 或样本名。
- readonly 面（`daemon/vault/**`、`model-gateway-proxy.ts`、六处断言文件、`gateway.ts`、`command-runner.ts`、`policy-guard.ts`、`server.ts`、`evidence.schema.ts`、`scope-plan-builder.ts`、`gateway-violation-store.ts`、p1-57 测试、p1-58 / 59 / 60 / 62 台账原文）零 diff。
- 停工点均未触发。
