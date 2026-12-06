# TASK-P1.58 底线真实检查层第一批：四个 S 项接线 + O2 登记切换 + O4 进程内评估（施工）

> **性质**：施工型专项报告，随施工 PR 提交。方向为 Tina 拍板的 P1.54 **建议 A（O2 + O4，第一批四个 S 项）**，按卡 §3.4eu 施工。
> **基线**：official main `775d303cc6a7286debb47bf407aee74d442666f5`。下文行号均为本施工分支直读。
> **重做说明**：本卡曾在已回收沙箱中施工，远端无 WIP，原本地数字（22/22、76/76、66/66）**未验证、不沿用**；本报告所有数字均为本沙箱从 main 重做后重跑所得。
> **明确排除**：不做凭据项（第二批）、回滚三项与主线回归；不改 Evidence schema、不改门禁语义与 status 优先级；不实现 F4；不宣称独立验收已建立；不升格独立证据（第六次仍 P-427，不推翻 P-392）；不提前核销 ledger L173。
> **实测口径**：未跑真机实测、未真调供应商；以下结论以单元 / 集成测试与直读为据，不等于现场实测复现。

操作者：由我执行。

---

## 1. 落地方式（DoD a–d）

### 1.1 O2 登记表（机器可判）

`daemon/guard/baseline-gates.ts`：

| 符号                                                | 说明                                                                                                                                                                                                    |
| :-------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `REAL_CHECK_BASELINE_GATE_ALIASES`（L305）          | 已上线真实检查登记表 = 第一批四个 S 项：`baseline-safety-writable-scope` / `-test-integrity` / `baseline-path-exit-codes` / `baseline-path-knowledge`。凭据、回滚三项、主线回归未登记，仍只有自检口径。 |
| `NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES`（L316） | 「不适用」白名单，仅 `baseline-path-knowledge`（P1.55 条件 ③）。                                                                                                                                        |
| `BASELINE_REAL_CHECK_SYNTHETIC_ALIAS`（L324）       | 合成条目保留别名 `baseline-real-check`；不是底线 alias，不进 `evaluateBaselineGateResults` 形状核对；被合同命令占用即 BLOCKED。                                                                         |
| `evaluateBaselineRealChecks`（L576）                | 纯函数聚合：只评估登记项；登记了却无判定体 → BLOCKED；白名单外出现不适用 → BLOCKED（`na_not_allowed`）。                                                                                                |

**只升不降**：登记项的自检子进程条目照常注入、照常执行、照常进 `evaluateBaselineGateResults`（Q4 保留叠加）；真实结论只叠加、不替换。`stagent check baseline-gate --layer real` CLI 子进程不带合同上下文，仍一律 BLOCKED（P158-R3 钉死）。

### 1.2 四个 S 项接线既有执法（不新建检查体）

| 项         | 判定体                        | 消费的既有执法产物                                                                                                                                                                                                                                                                                 |
| :--------- | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 写范围     | `realCheckWritableScope` L424 | PRE_EXECUTION `assertCandidateScope` 返回值（原先丢弃，现以 `preExecutionScope` 接住，orchestrator L1274）、POST `postVerifyScope.passed`、`loadCurrentGatewayViolation`（提升为 `gatewayViolation` 常量，仍只调一次，同时供 `interceptorBlocked` 使用）。越界本就抛错，走到聚合即 PRE/POST 已过。 |
| 测试完整性 | `realCheckTestIntegrity` L449 | P0.4 `testBaselineFailureCode` 与 `testIntegrityEvidence.baseline_rerun_triggered/passed`；评估点在测试完整性之后。                                                                                                                                                                                |
| 退出码     | `realCheckExitCodes` L477     | 本轮网关子进程 `exitCode` / `passed` 一致性（网关 `passed = exitCode === 0`）。取非底线条目；无非底线条目时取除本项外的底线子进程条目（`basis.set` 记规则）；集合为空 → GATE_FAILED（本项永不允许不适用）。只核一致性，不重复 `allPassed`：子进程如实失败仍判一致，整轮由既有 `allPassed` 判失败。 |
| 知识库     | `realCheckKnowledge` L519     | 合同 `check-knowledge` 命令结果（与 `knowledgeFailed` 同源；命令识别 `isKnowledgeCheckCommand`，与 L.12 改写同口径）。有命令无结果 / 失败 → GATE_FAILED。                                                                                                                                          |

### 1.3 O4 聚合阶段进程内评估（落点选 (i) 合成条目）

`daemon/pipeline/orchestrator.ts` L1586–1628：在测试完整性之后、底线自检聚合 `evaluateBaselineGateResults` 之后、status 计算之前，仅 `baselineRequired` 时进程内评估，并在结果末尾追加**一条**合成条目：

- `stdout` 为单行紧凑 JSON（`formatBaselineRealCheckOutput`，L646）：`semantic:"REAL_CHECK"`、`source:"in-process"`、`subprocess:false`、`stage:"aggregation"`，逐项 `v`（verdict）/ `r`（reason）/ `na`（谓词编号）/ `vc`（validates_current_contract）/ `b`（basis）；上限 1800 字符，超长丢 basis 仍可解析（P158-O4 用例），不被 2000 字符尾截截坏。
- `exitCode` 为结论映射（通过 0 / 失败 1 / BLOCKED 用既有 `BASELINE_GATE_BLOCKED_EXIT_CODE`），`durationMs: 0`；不伪装成子进程退出码，身份由 stdout `subprocess:false` 与保留别名标注。
- `zeroCommands`（L1558）与 `subprocessResultCount`（L1559）在追加前计算，零命令语义不变；PASSED summary 的命令数取子进程数。
- 合成条目不进 `evaluateBaselineGateResults`，P1.57 F1 `requireCommandShape` 对子进程条目的形状核对未放宽。
- Evidence 只留最后 20 条：合成条目追加在末尾，命令再多也保留（P158-I4）。

**选 (i) 不选 (ii) 的理由（最小回归面）**：Evidence schema 为 readonly，结论与判定依据只能落现有字段；(i) 只用 `verification_results` 现有六字段，不改 `evaluateBaselineGateResults` 签名（J.28 钉死单入参 `Function.length` 不变）；零底线合同不追加，`orchestrator.test.ts:127`、`chaos-output-bomb.test.ts:189` 的长度 1 断言不受影响（全量已核）。

**接入门禁的方式（不改 status 优先级）**：真实层未通过只把 `allPassed` 置假（L1636–1643），**不并入 `baselineBlocked`、不新增 status 分支**。效果：测试基线阻断仍先于底线阻断；`check-knowledge` 失败仍归 `KNOWLEDGE_DRIFT`；重试上限 / 预算触发仍归 BLOCKED；其余失败落既有 `FAILED / UNSAFE_EXECUTION`（P158-I2 断言）。真实层只在原本会 PASSED 的轮次上收紧。施工中曾短暂并入 `baselineBlocked`，自查发现会把 `KNOWLEDGE_DRIFT` / 重试上限改判为 `UNSAFE_EXECUTION`（属改变既有 status/reasonCode 语义），已在全量回归前改回本方式。summary 在真实层阻断时写「底线真实检查未通过（verdict reason: alias）」。

已知副作用（如实记录）：底线合同的 `verification_results` 多一条合成条目，Console 等按条目计数的展示会多计 1；端口冲突轮若同时真实层未通过，`failedNonPort` 为真，不再归因端口冲突（只收紧）。

### 1.4 「不适用」——仅知识库项，谓词 NA-KB-1，六条件

| 条件（P1.55）           | 落地                                                                                                                                                             |
| :---------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ① 谓词登记在代码        | `BASELINE_KNOWLEDGE_NA_RULE_ID = "NA-KB-1"`，判定在 `realCheckKnowledge`。                                                                                       |
| ② 只吃机器事实          | 合同命令清单 + `readModulesYamlFact`（orchestrator L306）：候选提交 `git ls-tree` 与 Worktree `lstat`。任一来源存在即 present（比卡面「Worktree 不存在」更严）。 |
| ③ 白名单                | `NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES` 仅知识库项；其余三项出现不适用一律 BLOCKED。                                                                         |
| ④ 写进 Evidence、可重算 | 合成条目 `b:{cmd,results,modules_yaml,sha}` + `na:"NA-KB-1"`；审计方凭 `git_info.task_commit_sha` 重算。                                                         |
| ⑤ 读取失败 BLOCKED      | SHA 不可解析、git 出错或 lstat 非 ENOENT → `unreadable` → BLOCKED。                                                                                              |
| ⑥ 与通过可区分、不抬升  | verdict `GATE_NOT_APPLICABLE`，`validates_current_contract` 恒为 false，计数单列「不适用」。                                                                     |

反例：`modules.yaml` 存在却无 `check-knowledge` → GATE_FAILED；有命令即须真跑过，不判不适用；**NA-γ**（子进程退出 0 且 stdout 写「不适用」）——子进程 stdout 不被读取，modules.yaml 存在时仍 GATE_FAILED。

### 1.5 B8 / zeroCommands / F1 / Evidence 上限

零底线 alias 合同不进入真实层（与 `baselineRequired` 同口径），无合成条目、summary 只写豁免（P158-I5）；`zeroCommands` 不变；F1 形状核对不放宽；Evidence 20 条 / 2000 字符上限未改。

## 2. 测试

| 文件                                                            | 用例                                                                                                                            |
| :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| `tests/daemon/p1-58-baseline-real-check-batch1.test.ts`（新增） | 39 例：登记表 R1–R6、四项通过/违规、NA 六条件逐条与反例、NA-γ、合成条目格式与超长、summary、`readModulesYamlFact`、集成 I1–I5。 |
| `tests/unit/baseline-gates.test.ts`                             | +2 例：注入不含合成条目；`evaluateBaselineGateResults` 不认识合成别名（既不能补缺项也不受形状核对影响）。                       |

相关回归（本沙箱）：P1.58 + baseline-gates + P1.57 + orchestrator + chaos-output-bomb + scope-plan + test-obligations，7 文件 122/122 通过。typecheck（`tsc --noEmit -p .`）、ESLint、Prettier 通过。

## 3. 全量差分（同一沙箱、顺序执行、同一目录）

| 运行                                 | 文件 | 用例 | 通过 | 失败 | 跳过 |
| :----------------------------------- | ---: | ---: | ---: | ---: | ---: |
| 施工分支（先跑）                     |  419 | 3984 | 3944 |    5 |   35 |
| 干净 main `775d303c`（stash 后再跑） |  418 | 3943 | 3903 |    5 |   35 |

逐文件逐用例对比：失败集合**完全一致**（5 例，均为基线存量）；main 有而分支无的用例 0；状态变化 0；分支多出 41 例全部通过，只来自上表两个测试文件。**新增失败 0。**

基线存量 5 例（本沙箱，与本卡无关，不推断原因）：`approve-acknowledge-dirty`、`baseline-c14`、`baseline-c14d`、`write-protection`、`task-h6-dirty-guidance` 各 1 例。本数字与此前其他沙箱口径（11/8）不同，按本沙箱实测记录，不合并解读。

## 4. 范围核对

改动限 writable：`daemon/guard/baseline-gates.ts`、`daemon/pipeline/orchestrator.ts`、`tests/unit/baseline-gates.test.ts`、新增 `tests/daemon/p1-58-baseline-real-check-batch1.test.ts`、本报告。`tests/daemon/orchestrator.test.ts` 未改。readonly 8 项（`evidence-signer.ts`、`contract-routes.ts`、`evidence.schema.ts`、`scope-plan-builder.ts`、`bin/stagent.ts`、P1.57 测试、`scope-plan.test.ts`、`test-obligations.test.ts`）及 readonly ledger 报告零 diff；forbidden 未触。未触发停工点。

## 5. 挂账（不核销）

凭据项（第二批）、回滚三项、主线回归仍为自检口径；ledger L173 由完工回写 docs PR 按结果补记，本 PR 不改台账。
