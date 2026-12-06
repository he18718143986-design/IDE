# TASK-P1.54 评估报告：Baseline Gate 真实检查层评估与过渡档设计（只读直读不施工）

> **卡**：TASK-P1.54 · 评估/设计型（只读直读不施工）· 估算 M · P1
> **基线 official main**：`fa52724366041f221f36fea29e4c3a9c64ec4634`（[#644](https://github.com/he18718143986-design/IDE/pull/644) / P-482 立卡）
> **本 PR 角色**：只落本专项报告（对齐 #642 评估 PR「只交报告、不正式闭卡」先例）。ledger README「Baseline Gate 三层语义拆分」行补记、changelog / 版本头 / 矩阵 / 索引 / Sprint / active→completed 迁档**留给完工回写 PR**（同 #642→#643 先例；ledger 行号届时当场实读）。
> **P 号**：标题/提交预占 **P-483**。当场实读：changelog 首条为 `## P-482`（版本头第 466 条、可见 `297.`）；全仓 `docs/` 无 `P-483`。故 P-483 对应版本头第 **467** 条、可见编号 **`298.`**（可见序号 `298.` ≠ 历史编号 P-298）。**P-285 未占用、不改号**。
> **操作者**：由我执行。
> **开放问题默认**：Q1 不跑新实测、不真调（本报告全部为源码直读与推理）；Q2 建议只出不选定；Q3 与 Conformance Matrix（外部审查报告 P3）/ 独立审查机制挂账的关系如实标注，不并入本卡（§6）。
> **诚实口径**：不实现真实检查体；不改合并门禁逻辑；不改 Evidence schema；不改产品代码与测试；readonly 六文件与两份台账原文零 diff；不宣称独立验收已建立；不升格独立证据（第七次仍 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c4` / tip `94882522`；第六次仍 P-427）；不推翻 P-392；不提前核销。

---

## 0. 结论摘要

1. **现状（直读确认）**：九项 gate 全部以 `stagent check baseline-gate --id <alias>` 子进程命令注入验证清单；命令**不带 `--layer`**，CLI 走默认自检层，跑固定样本，退出码 0；orchestrator 把它们与普通验证命令一起真跑，经 `evaluateBaselineGateResults`（只看「九项都出现且退出码 0」）进入 `allPassed` / `status` / `can_merge`。即：**当前合并判定里的九条底线 PASSED 仍是自检口径，不证明当前合同满足底线**（与 P1.52 §6 一致）。
2. **注入面比挂账描述更广**：`scope-plan-builder.ts` L885–891 对**每份经 ScopePlan 生成的合同无条件注入**九条命令（不仅是「带底线命令的合同」）；orchestrator L1124–1137 再对已登记任一条底线命令的合同补齐缺项。所以「直接把命令切到 `--layer real`」会让**几乎所有新合同**以退出码 2 判 FAILED（底线 nonzero），不只是部分合同。
3. **关键新发现——四项已有真实执法，但不在 baseline gate 里**：写范围（`assertCandidateScope` PRE/POST，越界直接抛错 + BLOCKED 证据）、测试完整性（P0.4 分类 + 基线隔离重跑 + `deriveCanMerge(testIntegrity)`）、退出码进 can_merge（gateway 子进程退出码 → `verificationResults` → `deriveCanMerge`）、知识库漂移（`check-knowledge` 真命令，`modules.yaml` 存在时注入）**都已在 orchestrator 主链真实执行**。baseline gate 对这四项是「重复声明 + 自检」，真实检查层可以**消费既有产物**，而不必重写检查逻辑。
4. **关键约束——时序**：测试完整性证据（L1320–1435）与聚合判定（L1436+）都发生在验证命令循环（L1170–1268）**之后**。作为循环内子进程运行的真实检查**看不到**本轮测试完整性结果，也看不到本轮其它命令的退出码（「退出码进 can_merge」用子进程自证自己是自指）。因此至少 test-integrity、exit-codes 两项的真实检查**只能在 orchestrator 内、循环之后评估**，不能沿用「子进程命令 + 退出码」的形态。
5. **三类需先定性**：回滚三项（`baseline-rollback-*`）与主线回归（`baseline-path-mainline-regression`）对「一份普通改码合同」没有天然的按合同事实——多数合同不产生发布记录；主线回归自检检查的是 **Stagent 自身包根**（`stagentPackageRoot()`）的指纹文件，不是目标项目 Worktree。凭据项缺「守卫确实对本合同上下文跑过」的持久记录。这五项在动手前需要 Tina 定性「真实检查到底检查什么 / 何时算不适用」。
6. **成本分级**：S × 4（写范围、测试完整性、退出码、知识库）；M × 1（凭据）；回滚三项与主线回归视定性结果为 S（改为机制回归 / 明确不适用）到 L（按合同真实验证发布行为）。详见 §2 表。
7. **过渡档**：§3 给出五个选项（O1 全局三档开关、O2 逐项登记切换、O3 自检降为参考信号、O4 真实检查改在聚合阶段进程内评估、O5 引入「不适用」结论）及合并判定口径变化、门禁强度变化、退出条件。§4 给出建议组合 A/B/C，**只出不选定**。

---

## 1. DoD (a)：直读结论（基线 `fa527243`，行号当场实读）

### 1.1 九项清单与检查体（`daemon/guard/baseline-gates.ts`，readonly）

| 落点                              | 行号     | 直读结论                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REQUIRED_BASELINE_GATES`         | L49–104  | 九项：safety×3（writable-scope / test-integrity / secrets）、rollback×3（auto / manual / no-live）、critical_path×3（exit-codes / mainline-regression / knowledge）；每项只有 alias / category / title / item 文案，无输入声明                                                                           |
| `BASELINE_GATE_PLAIN`             | L106–107 | 「缺项、未跑或退出码非 0 则不得 can_merge」——口径只约束「跑到 + 退出码」，不约束「检查了什么」                                                                                                                                                                                                           |
| `baselineGateCommand`             | L113–121 | `stagent check baseline-gate --id <alias>`，**无 `--layer`、无合同 / Worktree 参数**，timeout 60 s                                                                                                                                                                                                       |
| `injectBaselineGateCommands`      | L123–137 | 按 alias 去重补齐九条                                                                                                                                                                                                                                                                                    |
| `evaluateBaselineGateResults`     | L153–167 | 九项每项必须出现在结果中且 `exitCode===0 && passed!==false`；否则 `missing` / `nonzero`                                                                                                                                                                                                                  |
| `DESTUBBED_BASELINE_GATE_ALIASES` | L171–172 | 等于全部九项（「已去桩」指自检体有实现，不指真实检查）                                                                                                                                                                                                                                                   |
| 层语义                            | L176–194 | `SELF_TEST`（固定样本，不读合同 / Worktree / Evidence）/ `REAL_CHECK` / `FORCED`；BLOCKED 退出码 2                                                                                                                                                                                                       |
| `realCheckBlocked`                | L260–281 | `--layer real` 九项一律 `BLOCKED` / `E_BASELINE_REAL_CHECK_UNAVAILABLE` / `validates_current_contract=false`                                                                                                                                                                                             |
| `pickSample`                      | L283–315 | 自检 = clean 样本须过、violating 样本须挂，两者成立才 `SELF_TEST_PASSED`                                                                                                                                                                                                                                 |
| 九个 `evaluate*` 体               | L317–446 | 均复用既有产品函数跑**固定输入**：`checkWriteAccess` / `detectTestWeakening` / release `canTransition` / `deriveCanMerge` 合成输入 / `MAINLINE_NODES`+`REGRESSION_FINGERPRINT` 文件存在性 / `hasDependsOnCycle`+`coversPath` / `assertContextHasNoVaultSecrets`（固定 fixture 秘密，**不读活跃保险库**） |
| `stagentPackageRoot`              | L394–396 | 主线回归自检看的是 Stagent 包根，不是目标 Worktree                                                                                                                                                                                                                                                       |
| `runBaselineGateBody`             | L453–587 | `layer==="real"` 先短路到 BLOCKED（L459–464），否则按 alias 跑自检                                                                                                                                                                                                                                       |

CLI（`bin/stagent.ts` L705–788，readonly）：解析 `--id` / `--sample` / `--layer` / `--exit`；无 `--layer` 时 `options` 为空 → 自检；stdout 为 JSON（含 `semantic` / `verdict` / `validates_current_contract`），退出码即 `body.exitCode`。同文件已有 `check test-integrity`（L559，需 `--base/--candidate` 文件路径）与 `check knowledge`（L605）两个**真实**检查子命令。

### 1.2 注入逻辑

- `daemon/supervisor/scope-plan-builder.ts` L885–891：注释「TASK-J.28：固定底线清单始终注入」——对每份 ScopePlan **无条件** `injectBaselineGateCommands`，并强制 `manual_only=false`、追加 `BASELINE_GATE_PLAIN`。
- 同文件 L696–697 / L826–883：`check-knowledge` 只在 `knowledge_bootstrap` 或 `modules.yaml` 存在时注入（参数带 `__STAGENT_BASE_SHA__` / `__STAGENT_CANDIDATE_SHA__` / `__STAGENT_CONTRACT_ID__` 占位）。
- `daemon/pipeline/orchestrator.ts` L1124–1137：已登记任一条底线命令的合同，在建网关前补齐缺项，使白名单与执行清单一致；空命令合同保持零命令兜底（G1 / N-⑩）。

### 1.3 消费与聚合判定链路（`orchestrator.ts`，readonly）

| 阶段                            | 行号       | 直读结论                                                                                                                                                                                                                                                                     |
| ------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PRE_EXECUTION 写范围守卫        | L1151–1159 | `assertCandidateScope` → `enforceCandidateScope(file_system_scope, base_branch)`，越界写 BLOCKED 证据并抛错（L2516–2575）                                                                                                                                                    |
| 提交 Worktree                   | L1162      | 先固化任务提交                                                                                                                                                                                                                                                               |
| 验证命令循环                    | L1170–1268 | 逐条：降级检查 → `check-knowledge` 占位替换（L1185–1208，**已有「给命令注入合同上下文」的先例**）→ playtest 参数改写（L1210–1222）→ 威胁守卫 → `gateway.callTool("stagent_exec_command")` → 记 `exitCode/stdout/stderr/passed`。九条底线命令在此**作为普通子进程真跑**       |
| POST_VERIFICATION 写范围 / 墓地 | L1276–1296 | 再审候选变更；越界同样抛错                                                                                                                                                                                                                                                   |
| 测试完整性（P0.4）              | L1306–1435 | 分类 + 基线隔离重跑，产出 `testIntegrityEvidence`——**晚于循环**                                                                                                                                                                                                              |
| 底线聚合                        | L1436–1453 | `baselineRequired`（合同命令含任一底线 alias）且 `evaluateBaselineGateResults` 不 ok → `baselineBlocked`；`allPassed = !zeroCommands && every(passed) && !baselineBlocked`                                                                                                   |
| status                          | L1475–1494 | 优先级：拦截器 > 威胁 > 端口 > 零命令 > 测试基线 > **底线 → FAILED** > PASSED                                                                                                                                                                                                |
| reasonCode / summary            | L1497–1550 | 底线阻断 → `UNSAFE_EXECUTION`，summary「固定底线清单 fail-closed …」                                                                                                                                                                                                         |
| 写证据 / can_merge              | L2780–2943 | `deriveCanMerge({status, scopePassed, forbiddenViolationCount, workerControlMode, contractRevision, sandboxWitness, testIntegrity …})`；九条底线 stdout 原样进 `verification_results`，随 Evidence 签名（`evidence-signer.ts` 签整份剥离签名字段的 payload，无底线专属逻辑） |

`daemon/http/contract-routes.ts`、`evidence-signer.ts` 全文无 baseline 相关逻辑（grep 直读确认）。

### 1.4 定性

- 合并判定事实：九条底线对 can_merge 的实际约束 = 「九个自检子进程都能跑且退出码 0」，即**检查器可运行性**，而不是**当前合同合规性**。
- 真实执法另有来源：写范围、测试完整性、退出码、知识库四项的真实约束今天来自 §1.3 的主链守卫，与 baseline gate 无关。
- 这意味着「补真实检查层」有两种根本不同的形态：**(i) 子进程形态**（沿用命令 + 退出码，命令需携带合同 / Worktree 上下文，类比 `check-knowledge` 占位替换）；**(ii) 进程内形态**（orchestrator 在聚合阶段直接消费已产出的 scope / testIntegrity / verificationResults 等事实）。两种形态的取舍见 §3 O4。

---

## 2. DoD (b)：九项 gate 逐项盘点

可消费性：**是** = 现有产物可直接消费；**部分** = 有执法但缺持久记录或需补参数；**否** = 按合同无天然事实，需先定性。

| #   | alias                               | 真实检查需要的输入                                                                                    | 现有数据 / 机制                                                                                                                                                                         | 可消费性     | 形态约束                                                                                             | 成本                         |
| --- | ----------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------- |
| 1   | `baseline-safety-writable-scope`    | 合同 `file_system_scope`、Worktree 候选变更（相对 base_branch）、网关越权记录                         | `enforceCandidateScope` PRE/POST（L1151、L1281）、`scope_audit` 进 Evidence、`loadCurrentGatewayViolation`（L1467）                                                                     | 是           | 子进程或进程内均可；进程内最简单（走到聚合即说明 POST 已过）                                         | **S**                        |
| 2   | `baseline-safety-test-integrity`    | base / candidate 测试文件、`allow_baseline_test_mutation`、基线重跑结果                               | `classifyTouchedTestPaths` + 隔离重跑 + `testIntegrityEvidence`（L1306–1435）；CLI `check test-integrity` 只比单文件                                                                    | 是（循环后） | **只能进程内、循环后**；子进程看不到本轮重跑结果，重做重跑则重复且昂贵                               | **S**（进程内）/ M（子进程） |
| 3   | `baseline-safety-secrets`           | 活跃保险库秘密值、本合同进入对话的文本（system prompt / 任务上下文 / 文件内容）、可选 diff 与证据文本 | `assertContextHasNoVaultSecrets` 已在 prompt-builder / session-task-injector / ai-worker / draft-generator / compile-loop 等构造点 fail-closed 抛错；**无「已对本合同跑过」的持久记录** | 部分         | **只能进程内**：秘密值不得经 argv / stdout 出进程（会落 Evidence）；需新增审计记录或对持久化文本重扫 | **M**                        |
| 4   | `baseline-rollback-auto`            | 发布记录（`.stagent/releases`）、目标 `rollback_supported`、探活结果                                  | `release-manager.ts` 真实回滚逻辑（L604–665）与其单测；**普通合同不产生发布**                                                                                                           | 否           | 需定性：按合同 = 多数不适用；或改为「回滚机制回归」（与合同无关的不变量）                            | **定性后 S–L**               |
| 5   | `baseline-rollback-manual`          | 同上 + 上一 LIVE `commit_sha`                                                                         | 同上                                                                                                                                                                                    | 否           | 同上                                                                                                 | **定性后 S–L**               |
| 6   | `baseline-rollback-no-live`         | 同上（无上一 LIVE 时必须失败告知）                                                                    | 同上                                                                                                                                                                                    | 否           | 同上                                                                                                 | **定性后 S–L**               |
| 7   | `baseline-path-exit-codes`          | 本轮全部 `verificationResults` 的真实子进程退出码、命令清单、`deriveCanMerge` 输入                    | 全部在 orchestrator 内存中（L1164–1268、L2900）                                                                                                                                         | 是（聚合时） | **只能进程内**：循环内子进程自证「退出码进 can_merge」是自指                                         | **S**                        |
| 8   | `baseline-path-mainline-regression` | 定义不明：Stagent 自身主线（`scripts/mainline-regression.mjs`，跑 vitest）还是目标项目回归套件        | 自检只查 Stagent 包根指纹文件；`test:mainline` 只适用于 Stagent 仓自身；目标项目的回归由方案生成的验证命令承担                                                                          | 否           | 需定性；若按「真跑主线」，60 s 超时不够，且在用户项目上无意义                                        | **定性后 M–L**               |
| 9   | `baseline-path-knowledge`           | base / candidate SHA、合同号、`modules.yaml`                                                          | `check-knowledge` 真命令已注入（`modules.yaml` 存在时）；结果在 `verificationResults`                                                                                                   | 是           | 进程内消费「`check-knowledge` 跑到且通过」；`modules.yaml` 不存在时需定义不适用还是失败              | **S**                        |

**附带发现（直读，不在本卡修）**：

- 主线回归指纹两份清单不一致：`daemon/pipeline/mainline-regression.ts` `REGRESSION_FINGERPRINT` 8 项，`scripts/mainline-regression.mjs` 9 项（多 `tests/e2e/golden-slice.test.ts`）。自检只看 TS 那份。属规范 / 实现一致性问题，可作为 Conformance Matrix 样本（§6），不在本卡处理。
- 退出码项文案写「V0～V3 必须以真实子进程退出码进入 deriveCanMerge」，而 `evaluateExitCodesCanMerge`（L373–392）用合成输入证明的是「底线评估函数 → deriveCanMerge」的连通性，不涉及 V0～V3 实际结果。

---

## 3. DoD (c)：过渡档设计选项

下列每个选项都**需要后续施工卡把 `orchestrator.ts`（以及视选项 `baseline-gates.ts` / `scope-plan-builder.ts` / `bin/stagent.ts`）转 writable**，并改变合并门禁逻辑——本卡不做。所有选项都不需要改 Evidence schema（真实检查结论可放在 `verification_results[].stdout` 的既有 JSON 里）。

### O1 全局三档开关 `baseline_gate_mode: self-check | real | mixed`

- **形态**：Daemon 配置级（不建议放进合同字段，会改合同 schema 与签名面）。`self-check` = 现状；`real` = 九项只认 `GATE_PASSED`；`mixed` = 已实现真实检查的项认 `GATE_PASSED`，其余项继续认自检退出码 0。
- **合并判定口径变化**：`self-check` 无变化；`real` 在九项补齐前等价于「所有新合同 FAILED」；`mixed` 每补一项，该项从「检查器可运行」升级为「本合同合规」。
- **门禁强度**：只升不降（`mixed` 不比现状弱）。
- **风险**：三档开关容易长期停在 `mixed`；`real` 档在补齐前不可用，实际只有两档有意义。
- **退出条件**：九项都有真实检查（或经 O5 明确不适用规则）→ 删除开关、固定为 `real`。

### O2 逐项登记、逐项切换

- **形态**：在 `baseline-gates.ts` 维护「已上线真实检查」登记表（类比 `DESTUBBED_BASELINE_GATE_ALIASES`）；登记的项走真实层，未登记的项走自检；无全局开关。
- **合并判定口径变化**：同 O1 `mixed`，但切换粒度是单项、每项一次施工 PR 一次审查。
- **门禁强度**：只升不降；每次切换只影响一项，回归面可控。
- **风险**：Evidence 中混合两种语义，必须靠 stdout 的 `semantic` / `verdict` 字段区分（P1.52 已具备）；需要在 summary / 报告里如实写「X/9 项真实」。
- **退出条件**：登记表 = 九项（或九项减去 O5 判为不适用的项）。

### O3 自检降为参考信号，不进 `allPassed`

- **形态**：自检结果仍跑、仍进 Evidence，但从 `evaluateBaselineGateResults` / `allPassed` 中移除；底线门禁只看已实现的真实项。
- **合并判定口径变化**：短期**放宽**——未实现真实检查的项不再有任何门禁作用（失去「检查器可运行」信号）。
- **门禁强度**：名义下降。实际影响有限：自检今天对合同合规本来几乎零约束，四项的真实执法另有来源（§1.4）。但「检查器代码坏了会挡合并」这一信号会消失，需要用单测 / CI 兜住。
- **风险**：对外口径容易被误读为「放松底线」，须在报告与 UI 文案明确。
- **退出条件**：同 O2；或与 O2 组合，作为「自检不再计分」的最终形态。

### O4 真实检查改为聚合阶段进程内评估（形态选项，可与 O1/O2/O3 叠加）

- **形态**：对 test-integrity、exit-codes、secrets（以及可选的 writable-scope、knowledge）在 orchestrator 聚合阶段直接消费已产出事实，产出 `REAL_CHECK` 结论条目；子进程命令保留为自检或移除。
- **合并判定口径变化**：底线结论来源从「子进程退出码」变为「进程内断言」。需注意 `evaluateBaselineGateResults` 今天要求每项在 `verification_results` 里有条目——进程内结论要么合成条目（须如实标注非子进程，避免与「真实子进程退出码」文案冲突），要么改评估函数输入（属合并门禁逻辑改动）。
- **门禁强度**：上升，且解决 §0 第 4 点时序问题；秘密值不出进程。
- **风险**：改动集中在 orchestrator（readonly 大文件，冲突面大）；合成条目的表述需谨慎，不能伪装成子进程结果。
- **退出条件**：不是过渡档本身，而是真实层的落地形态；与所选过渡档一同退出。

### O5 引入「不适用」结论（`GATE_NOT_APPLICABLE`）

- **形态**：对回滚三项（合同无发布）、知识库（无 `modules.yaml`）、主线回归（非 Stagent 自身仓）给出可审计的「不适用」结论及判定依据。
- **合并判定口径变化**：需 Tina 拍板「不适用」是否等同通过；若等同通过，必须有机器可判定、写进 Evidence 的依据，否则就是新的假绿通道。
- **门禁强度**：取决于不适用规则的严格程度；规则宽松则下降。
- **退出条件**：不适用规则本身成为长期口径，或回滚 / 主线回归被重新定义为机制回归后不再需要。

### 门禁强度一览

| 选项 | 过渡期相对现状                | 是否需先定性 rollback / mainline | 改动集中面                         |
| ---- | ----------------------------- | -------------------------------- | ---------------------------------- |
| O1   | 不降（`real` 档补齐前不可用） | 否（`mixed` 可先行）             | orchestrator + 配置                |
| O2   | 不降                          | 否（先做 S 项）                  | baseline-gates 登记 + orchestrator |
| O3   | 名义下降                      | 否                               | orchestrator 聚合                  |
| O4   | 上升                          | 否                               | orchestrator 聚合                  |
| O5   | 视规则而定                    | **是**                           | baseline-gates + orchestrator      |

---

## 4. DoD (d)：建议（只出不选定）

- **建议 A（分批补 + 逐项切换）**：O2 + O4。第一批做四个 S 项（写范围、测试完整性、退出码、知识库），进程内消费既有产物；凭据项第二批（需先定审计记录口径）；回滚三项与主线回归待定性后再排。过渡期门禁只升不降，每项一张小施工卡或一张卡分阶段。
- **建议 B（全局开关）**：O1（默认 `self-check`，可切 `mixed`）+ O4。适合希望一次性看到「真实层开关」并在试玩现场对比两档的情形；代价是多一层配置与长期停在 `mixed` 的风险。
- **建议 C（先定性再施工）**：先出一张纯 docs 定性卡，回答「回滚三项与主线回归对普通合同检查什么 / 何时不适用（O5 规则）」以及「凭据项的审计记录形态」，再决定 A 或 B。成本最低、不碰门禁，但真实层落地最晚。

我的倾向（仅供参考，不构成选定）：A 的回归面最小，且与现有主链真实执法天然对齐；C 中的定性问题无论选 A 还是 B 都绕不开。由 Tina 拍板，施工另立卡。

---

## 5. 改动面与 readonly 核对

| 文件                                              | 角色     | 本 PR          |
| ------------------------------------------------- | -------- | -------------- |
| `docs/ledger/p1-54-baseline-real-check-eval.md`   | writable | 新建（本报告） |
| `daemon/guard/baseline-gates.ts`                  | readonly | 零 diff        |
| `daemon/supervisor/scope-plan-builder.ts`         | readonly | 零 diff        |
| `daemon/pipeline/orchestrator.ts`                 | readonly | 零 diff        |
| `bin/stagent.ts`                                  | readonly | 零 diff        |
| `daemon/pipeline/evidence-signer.ts`              | readonly | 零 diff        |
| `daemon/http/contract-routes.ts`                  | readonly | 零 diff        |
| `docs/ledger/p1-52-baseline-gate-semantics.md`    | readonly | 零 diff        |
| `docs/ledger/external-arch-review-20261206-v2.md` | readonly | 零 diff        |

未建 `docs/ledger/p1-54-evidence/`（本卡无新实测、无证据文件）。停工点核对：未需改 readonly、未跑实测；与既有台账无冲突——P1.52 §5 第 2、3 点（「九项真实检查体全无实现」「回滚三项需单独定性」）本报告确认并细化，未推翻。

---

## 6. DoD Q3：与 Conformance Matrix / 独立审查机制挂账的关系（如实标注，不并入本卡）

- **Conformance Matrix（外部审查修正版 v2 报告 P3）**：baseline gate 条目文案与实现之间存在「规范要求 vs 实现事实」落差（退出码项文案、主线回归指纹两份清单不一致、「已去桩」措辞），属同一类一致性问题，可作为 Matrix 样本登记；本卡不建 Matrix、不修文案。
- **独立审查 / 层 3 缺口（P1.47 / P-468）**：即使九项真实检查全部上线，检查仍由同一 Daemon 在同一进程或同一 Worktree 内执行，**不是独立验收**；不得把真实检查层上线表述为独立验收已建立或升格独立证据。层 3 缺口维持挂账。

---

## 7. 事实边界

- 全部结论来自源码与台账直读（基线 `fa527243`）；未跑新测试、未真调、未触碰试玩目录、各 Daemon 与 `.stagent/`。
- 成本分级为工程估计，未经施工验证；「进程内形态可行」为直读推理，具体合成条目与评估函数改法留给施工卡。
- 合并门禁现状未改：Evidence 中九条底线 `PASSED` 仍是自检口径。五项事实边界保留：Gateway 权限模型未改、证据信任语义未改、合入对外契约未改、不宣称独立验收、P0 风险未宣称解除。
