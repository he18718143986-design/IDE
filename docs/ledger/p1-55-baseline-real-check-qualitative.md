# TASK-P1.55 定性报告：Baseline Gate 真实检查层定性——回滚三项 / 主线回归 / 「不适用」结论语义（只读直读不施工）

> **卡**：TASK-P1.55 · 纯 docs 定性卡（只读直读不施工）· 估算 S · P1
> **基线 official main**：`36baa474e6e8ba54376ea8aaef065954661e7bb6`（[#647](https://github.com/he18718143986-design/IDE/pull/647) / P-484 立卡）
> **本 PR 角色**：只落本专项报告（对齐 #645 评估 PR「只交报告、不正式闭卡」先例）。ledger README「Baseline Gate 三层语义拆分」行补记、changelog / 版本头 / 矩阵 / 索引 / Sprint / active→completed 迁档**留给完工回写 PR**（同 #645→#646 先例；ledger 行号届时当场实读）。
> **P 号**：标题/提交预占 **P-485**。当场实读：changelog 首条为 `## P-484`（版本头第 468 条、可见 `299.`）；全仓 `docs/` 无 `P-485`。故 P-485 对应版本头第 **469** 条、可见编号 **`300.`**（可见序号 `300.` ≠ 历史编号 P-300）。**P-285 未占用、不改号**。
> **操作者**：由我执行。
> **开放问题默认**：Q1 不跑新实测、不真调（本报告全部为源码与台账直读和推理）；Q2 定性结论只出不选定，§5 给出建议由 Tina 拍板；Q3 与 Conformance Matrix（外部审查修正版 v2 报告 P3）/ 独立审查机制挂账的关系如实标注，不并入本卡（§6）。
> **诚实口径**：不实现真实检查体；不改合并门禁逻辑；不改 Evidence schema；不修主线回归指纹漂移；不改产品代码与测试；readonly 六文件与三份台账原文零 diff；不宣称独立验收已建立；不升格独立证据（第七次仍 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c4` / tip `94882522`；第六次仍 P-427）；不推翻 P-392；不提前核销。

---

## 0. 结论摘要

1. **回滚三项在合并门禁时刻没有「本合同」的事实可查**（直读推断）：发布记录只在合并之后、由用户手动触发时创建（`release.ts` L58 `triggered_by: "USER"`），合同与发布的绑定靠合并提交里的 `Stagent-Contract-ID` trailer（`merger.ts` L744）在 `createDraft` 时回溯 git log 收集（`release-manager.ts` L161–181 / L556）；orchestrator 全文没有发布调用。因此在验证循环里，**不存在任何引用当前合同的发布记录**——「本合同可回滚」在门禁时刻结构上不可观测，只能退化为「目标环境的回滚前提」或「本合同是否触及发布面」。
2. **现有回滚自检连「回滚机制本身有效」也没证明**（直读）：三个自检体 `evaluateRollbackAuto/Manual/NoLive`（`baseline-gates.ts` L331–371）是对决策规则的**本地重写**，只引入 `canTransition`，没有调用 `release-manager.ts` 的真实路径（部署失败恢复 L608 起、探活失败分支 L881 起、`rollback()` L1005 起）。所以今天这三项 PASSED 证明的只是「重写的判定函数 + 状态迁移表」自洽。
3. **主线回归项检查的是 Stagent 自身的指纹文件存在性，不跑任何回归**（直读）：自检体 `evaluateMainlineRegression(stagentPackageRoot())`（L398–414 / L545–553）只查 `MAINLINE_NODES` 含 `merged`/`verify` 与 TS 指纹 8 个文件存在。漂移不止 8 vs 9：**有三份清单彼此不一致**——TS 指纹 8 项、`.mjs` 指纹 9 项（多 `tests/e2e/golden-slice.test.ts`）、`.mjs` 真正交给 vitest 执行的 6 个文件（含指纹外的 h5/h6/h8，不含指纹内的 h1–h4/c15b/dispute-gray）。`ci.yml` 不调用 `test:mainline`（只跑 `npm test` 全量）。
4. **「不适用」能否不挡合并，取决于三件事同时成立**：判定谓词登记在代码里且只吃机器事实；结论与输入摘要写进 Evidence 并可由审计方重算；聚合端能把「不适用」和「通过」区分开。今天 `evaluateBaselineGateResults`（L153–167）**只看别名 + 退出码**，所以「子进程退出 0 + stdout 里写不适用」这种形态在聚合端与通过不可区分——**按卡面 fail 条判为不可接受**（§4 NA-γ）。
5. **附带发现（直读推断，未实测，不在本卡修）**：聚合端按 `alias` 匹配结果，不核对 `executable`/`args`；`injectBaselineGateCommands` 也按 alias 去重、不覆盖已有同名命令；CLI 另有 `--exit <n>` 强制退出码路径（`bin/stagent.ts` L741–759，`semantic: "FORCED"`）。三者叠加，理论上一条带底线别名但参数为 `--exit 0`（或换了可执行文件）的命令也能满足聚合判定。这是否会被合同生成 / 签署流程挡住，本卡未核实。任何真实检查层设计都应把结论绑定到命令身份或改为进程内产出，见 §4 条件 ⑥。
6. **对建议 A 的影响**：P1.54 建议 A 第一批的四个 S 项（写范围、测试完整性、退出码、知识库）不依赖本卡三项结论，可独立推进；本卡结论只决定回滚三项、主线回归与「不适用」规则的后续施工形态。

---

## 1. DoD (a)：直读结论（基线 `36baa474`，行号当场实读）

### 1.1 登记与检查体（`daemon/guard/baseline-gates.ts`，readonly）

| 落点                                     | 行号                      | 直读结论                                                                                                              |
| ---------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `baseline-rollback-auto` 登记            | L68–73                    | 「发布探活失败且存在上一个 LIVE 时，自动回滚到上一个 LIVE」                                                           |
| `baseline-rollback-manual` 登记          | L74–79                    | 「手动回滚 = 以上一个 LIVE 的 commit_sha 新建一次发布」                                                               |
| `baseline-rollback-no-live` 登记         | L80–85                    | 「没有上一个 LIVE 时必须失败并告知，不得假装回滚成功」                                                                |
| `baseline-path-mainline-regression` 登记 | L92–97                    | 「主线回归必须跑到」——文案没有指明「谁的主线」                                                                        |
| `evaluateRollbackAuto`                   | L331–346                  | 本地重写判定：`healthFailed` 且有上一 LIVE 且 `rollbackSupported`，再查 `canTransition("ROLLING_BACK","ROLLED_BACK")` |
| `evaluateRollbackManual`                 | L348–361                  | 本地重写判定：状态须为 LIVE/FAILED、须有上一 LIVE commit_sha                                                          |
| `evaluateRollbackNoLive`                 | L363–371                  | 无上一 LIVE → `E_RELEASE_NO_PREVIOUS`                                                                                 |
| `evaluateMainlineRegression`             | L398–414                  | `MAINLINE_NODES` 含 merged/verify + TS 指纹文件存在；参数是 `stagentPackageRoot()`（L394–396），不是目标 Worktree     |
| 自检 `case` 分支                         | L489 / L504 / L521 / L545 | 四项均走 `pickSample`：clean 样本须过、violating 样本须挂                                                             |
| 聚合函数 `evaluateBaselineGateResults`   | L153–167                  | 九项每项须按 **alias** 出现且 `exitCode===0 && passed!==false`；不看 executable / args / stdout                       |
| 真实层 `realCheckBlocked`                | L265–281                  | `--layer real` 一律 BLOCKED（退出码 2）                                                                               |

### 1.2 orchestrator 链路（`daemon/pipeline/orchestrator.ts`，readonly）

| 阶段                 | 行号       | 直读结论                                                                                                                                                                                                                                                                              |
| -------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 已登记底线时补齐缺项 | L1124–1137 | 合同含任一底线 alias → `injectBaselineGateCommands` 按 alias 去重补齐                                                                                                                                                                                                                 |
| 验证循环             | L1170–1268 | 逐条子进程真跑；`check-knowledge`（L1185–1208）与 playtest（L1210–1222）有「把合同上下文注入命令参数」的先例；底线命令不注入任何上下文                                                                                                                                                |
| 测试完整性           | L1306–1435 | 晚于循环                                                                                                                                                                                                                                                                              |
| 底线聚合             | L1436–1453 | `baselineRequired` → `evaluateBaselineGateResults` → `baselineBlocked` → `allPassed`                                                                                                                                                                                                  |
| Evidence 落盘        | L2943–2961 | `verification_results` 取最后 `MAX_EVIDENCE_VERIFICATION_RESULTS`（L3073，=20）条；每条 `stdout_tail` 截 `MAX_EVIDENCE_TAIL_CHARS`（L3071，=2000）字符；schema 字段仅 `command_alias / exit_code / stdout_tail / stderr_tail / duration_ms / passed`（`evidence.schema.ts` L122–129） |

### 1.3 发布侧参考（`daemon/release/release-manager.ts` 等，只读参考，不在 readonly 清单内亦不改）

- `createDraft`（L514 起）：`previous_live_release_id` 取同目标最新 LIVE；`contract_ids` 由 `collectContractIds`（L161–181）在 `previousLive.commit_sha..commit_sha` 区间扫 `Stagent-Contract-ID:` trailer 得到。
- trailer 由合并写入（`daemon/pipeline/merger.ts` L744）。发布记录 `triggered_by` 类型固定为 `"USER"`（`src/lib/release/release.ts` L58）。
- 真实回滚路径：部署失败恢复 `recoverPreviousAfterDeployFailure`（L608 起，读 `rollback_supported !== false`，L618）、探活失败分支（L881 起，L883 同口径）、手动 `rollback()`（L1005 起，新建草稿并立即执行）。
- 目标配置在 `.stagent/release-targets.json`（`daemon/release/targets-store.ts` L13）；`rollback_supported` 为可选字段（`release.ts` L175）。

### 1.4 主线回归三份清单（只读，不修）

| 清单          | 位置                                                    | 内容                                                                       |
| ------------- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| TS 指纹       | `daemon/pipeline/mainline-regression.ts` L20–29         | 8 项：porcelain-leading-space、h1、h2、h3、h4、c15b、dispute-gray、h7      |
| `.mjs` 指纹   | `scripts/mainline-regression.mjs` L26–36                | 9 项：TS 8 项 + `tests/e2e/golden-slice.test.ts`；缺任一退出 2             |
| `.mjs` 执行集 | 同文件 L50–62                                           | 6 个文件交给 vitest：h7、porcelain-leading-space、h5、h6、h8、golden-slice |
| 单测锁        | `tests/unit/task-h7-mainline-regression.test.ts` L27–29 | 断言 TS 指纹 8 个文件存在                                                  |
| CI            | `.github/workflows/ci.yml`                              | 未调用 `test:mainline`（`package.json` L24），Unit job 跑 `npm test`       |

---

## 2. DoD (b)：定性问题一——回滚三项的真实检查语义

**前提事实**：门禁时刻（验证循环内）没有引用本合同的发布记录（§0 第 1 点）；现有自检未调用真实回滚代码（§0 第 2 点）。

### 2.1 候选语义

| 候选                                 | 语义                                                          | 机器可判依据（输入）                                                                                                                                                                  | 适用面                   | 代价 / 风险                                                                                                                                                                                        |
| ------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-α 目标环境回滚前提**             | 「若本合同被发布，目标环境具备回滚条件」                      | `.stagent/release-targets.json` 是否存在、目标 `rollback_supported`、同目标是否有 LIVE 记录                                                                                           | 只有配置了发布目标的仓库 | 检查的是**环境**而非合同改动，合同改不改代码结论都一样；没有上一 LIVE 时 auto/manual 会挡合并，与 no-live 项「无 LIVE 应失败告知」的语义互相打架；首次发布的仓库永远过不了。**不建议作为合并门禁** |
| **R-β 回滚机制本身有效（机制回归）** | 「当前 Daemon 构建的真实回滚代码路径按 R-INV 行为」           | 对 `release-manager.ts` 真实路径跑桩适配器回归（类比既有发布单测），绑定 Daemon 构建 SHA                                                                                              | 与合同无关               | 结论按构建一次即可，每份合同重跑是重复；本质仍是 `validates_current_contract=false`。更合适的落点是 CI / 发版前检查，而不是逐合同门禁                                                              |
| **R-γ 按改动面条件适用**             | 「本合同触及发布 / 回滚面时，必须跑回滚回归；未触及则不适用」 | 候选 diff 路径集（base..candidate，写范围审计已有同源数据）∩ 登记在代码里的发布面 glob（如 `daemon/release/**`、`src/lib/release/**`、`.stagent/release-targets.json`、目标部署配置） | 逐合同                   | 唯一真正「按本合同」的候选；需要一份固定 glob 登记表；命中时要在 Worktree 内跑回滚回归，60 s 超时可能不够；未命中时依赖 §4 的「不适用」规则                                                        |
| **R-δ 移出合并门禁、归发布时刻**     | 回滚语义由发布流程自己执行（它已经执行）                      | 发布记录本身                                                                                                                                                                          | 发布时刻                 | 九项变六项，属合并门禁逻辑与登记表改动；与 J.27 §2.1 三类细项的原始登记口径冲突，需 Tina 拍板                                                                                                      |

### 2.2 逐项判定依据

| alias                       | R-α 判定                                                | R-β 判定                                                                                                               | R-γ 判定                                 |
| --------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `baseline-rollback-auto`    | 目标存在且 `rollback_supported !== false` 且有上一 LIVE | 桩适配器下：新版探活失败 + 有上一 LIVE → 上一版回到 LIVE、新版 ROLLED_BACK；`rollback_supported:false` → 只记 incident | diff 命中发布面 → 跑上述回归；否则不适用 |
| `baseline-rollback-manual`  | 上一 LIVE 的 `commit_sha` 在仓库中可解析                | `rollback(id)` 以上一 LIVE commit_sha 新建发布并执行；非 LIVE/FAILED 拒绝                                              | 同上                                     |
| `baseline-rollback-no-live` | 合同层面恒真（无合同事实）                              | 无上一 LIVE 时 `rollback()` 抛 `E_RELEASE_NO_PREVIOUS`，记录不出现 ROLLED_BACK                                         | 同上                                     |

**本卡定性**：「本合同可回滚」在门禁时刻不可直接观测，按合同能成立的只有 R-γ；「回滚机制本身有效」（R-β）是构建级不变量。两者不是二选一，可以组合（R-γ 逐合同 + R-β 归 CI）。选定由 Tina 拍板（§5）。

---

## 3. DoD (c)：定性问题二——主线回归项的真实检查对象

### 3.1 候选对象

| 候选                                        | 检查对象                                   | 机器可判依据                                                                                                                                                                        | 适用面              | 代价 / 风险                                                                                                                                                  |
| ------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **M-α Stagent 自身主线**                    | 在 Worktree 内真跑主线回归入口             | 目标仓是否是 Stagent 仓：Worktree 根同时存在 `scripts/mainline-regression.mjs` 与 `daemon/pipeline/mainline-regression.ts`（或 `package.json` `name` 固定值）；其余仓库走「不适用」 | 只对 Stagent 自身仓 | 6 个文件含 e2e，60 s 超时大概率不够（未实测，推断）；需先解决 §3.2 三份清单的口径                                                                            |
| **M-β 目标项目回归 = 本合同非底线验证命令** | 「除底线外至少一条验证命令跑到且全部通过」 | `verificationResults` 中非底线 alias 条数 ≥ 1 且 `passed`                                                                                                                           | 所有合同            | 与 `baseline-path-exit-codes` 和零命令兜底高度重叠；要区分「回归命令」与普通命令需新增标记，属合同 schema 改动（本卡排除）。**重复计分风险，不建议单独成立** |
| **M-γ 保持机制自检，不计真实层**            | 指纹文件存在性作为 Stagent 构建级不变量    | 现有自检体                                                                                                                                                                          | 与合同无关          | 需把「主线回归必须跑到」改口径为「主线回归清单未被静默删除」，并把真跑挪到 CI（`ci.yml` 今天没有调用 `test:mainline`）                                       |

### 3.2 指纹漂移对齐口径（只给口径，不修）

| 口径                                        | 做法                                                                                                                                                   | 影响                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| **对齐-1 TS 为单一来源，补入 golden-slice** | TS `REGRESSION_FINGERPRINT` 8→9（加 `tests/e2e/golden-slice.test.ts`）；`.mjs` 改为读取同一份清单（共享 JSON 或经 tsx 导入），不再手抄                 | 文件今天存在，`.mjs` 也在执行它，补入不改变实际行为；h7 单测随之覆盖 9 项                   |
| **对齐-2 `.mjs` 删去 golden-slice**         | `.mjs` 指纹 9→8                                                                                                                                        | 失去对 golden-slice 的「不得静默删除」锁；执行集仍跑它，概念更乱                            |
| **对齐-3 区分「存在性锁」与「执行集」**     | 明确两份清单的定义：指纹 = 不得静默删除的文件；执行集 = 入口实际跑的文件；规定执行集与指纹的关系（例如执行集必须覆盖指纹，或在清单旁写明不覆盖的理由） | 解决今天执行集与指纹互不包含的问题（h5/h6/h8 只在执行集，h1–h4/c15b/dispute-gray 只在指纹） |

对齐-1 与对齐-3 可以叠加；三种口径都要改 `daemon/pipeline/mainline-regression.ts` / `scripts/mainline-regression.mjs` / h7 单测，属后续施工卡范围，同时是 Conformance Matrix 的现成样本（§6）。

**本卡定性**：现有「主线回归」项检查的对象是 Stagent 构建自身，不是目标项目；按合同成立的候选只有 M-α（仅 Stagent 自身仓，其余不适用）；M-β 与退出码项重叠；M-γ 等于承认它不是合同级检查。选定由 Tina 拍板（§5）。

---

## 4. DoD (d)：定性问题三——「不适用」结论是否算通过

### 4.1 判定原则

「不适用」**默认不等于通过**。它只在同时满足下列六条时才可以不挡合并；任一条不满足，结论应为 `BLOCKED`（fail-closed）。

| #   | 条件                                                           | 机器可判方式                                                                                                                                                                                                                           |
| --- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ①   | **谓词登记在代码里**，按 alias 一一对应，不接受 LLM 或人工评语 | 与 `evaluateBaselineGateResults` 注释「不接受 LLM 或人工评语」同口径；谓词表随代码审查变更                                                                                                                                             |
| ②   | **输入只来自机器事实**                                         | diff 路径集（base/candidate SHA）、`.stagent/release-targets.json` 存在性、Worktree 根标识文件、`modules.yaml` 存在性                                                                                                                  |
| ③   | **允许「不适用」的 alias 有白名单**                            | 只允许 rollback×3、mainline-regression、knowledge；safety×3 与 exit-codes **永不允许**「不适用」                                                                                                                                       |
| ④   | **写进 Evidence 并可重算**                                     | 记录 `verdict: GATE_NOT_APPLICABLE`、`na_rule_id`、输入摘要（如 diff 路径条数与路径集摘要、命中 glob 为空）、`validates_current_contract: false`；审计方可凭 Evidence `git_info.base_commit_sha / task_commit_sha` 重算，不一致即 fail |
| ⑤   | **输入读不到时不得判不适用**                                   | 读取失败 → `BLOCKED`，不得降级为不适用或通过                                                                                                                                                                                           |
| ⑥   | **聚合端能区分「不适用」与「通过」，且结论绑定命令身份**       | 见 §4.2；summary 分开计数「真实通过 / 不适用 / 自检」，不适用永不抬升 `validates_current_contract`                                                                                                                                     |

### 4.2 写进 Evidence 的形态候选（不改 Evidence schema 的前提下）

| 候选                                    | 形态                                                                                                                                        | 是否满足条件 ⑥                                                                                                      | 判定                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **NA-α 子进程 + 专用退出码**            | CLI 输出专用退出码（区别于 0/1/2），聚合端对白名单 alias 接受该码并解析 stdout `verdict`；Evidence 靠 `exit_code` + `stdout_tail` JSON 承载 | 满足（聚合端可区分）                                                                                                | 可行；需改聚合函数（合并门禁逻辑）与 CLI；`stdout_tail` 2000 字符上限要求 JSON 紧凑；`verification_results` 只保留最后 20 条，底线命令追加在末尾一般能保留，但仍需在施工卡里锁住 |
| **NA-β 进程内产出（O4）**               | orchestrator 聚合阶段直接计算谓词，产出结构化结论条目                                                                                       | 满足                                                                                                                | 可行；与 P1.54 O4 同一落点；合成条目必须如实标注「非子进程」，不得伪装成子进程退出码                                                                                             |
| **NA-γ 子进程退出 0 + stdout 写不适用** | 沿用现有聚合函数，不改门禁                                                                                                                  | **不满足**：`evaluateBaselineGateResults` 只看 alias + 退出码，聚合端对「不适用」与「通过」不可区分，等于无条件通过 | **按卡面 fail 条判为不可接受**（新的假绿通道）                                                                                                                                   |

**附带风险（§0 第 5 点）**：无论选 NA-α 还是 NA-β，都应顺带让聚合结论绑定命令身份（`executable` + `args` 与 `baselineGateCommand(alias)` 一致，或由进程内产出），否则「alias 匹配即算数」本身就是独立于「不适用」的旁路。是否立卡由 Tina 定，本卡不处理。

**本卡定性**：「不适用」可以存在，但只能作为**有登记谓词、有可重算输入、聚合端可区分**的独立结论；NA-γ 不可接受。本定性不把「不适用」定为无条件通过，不触发卡面 fail 条。

---

## 5. DoD (e)：建议（只出不选定，由 Tina 拍板）

| 问题              | 候选                        | 我的倾向（仅供参考，不构成选定）                                 | 理由                                                                                                                              |
| ----------------- | --------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 定性一 回滚三项   | R-α / R-β / R-γ / R-δ       | **R-γ（逐合同，按改动面条件适用）+ R-β（机制回归归 CI）**        | R-γ 是唯一按本合同成立的语义；R-β 补上「自检没调真实代码」的缺口；R-α 检查环境不检查合同且与 no-live 打架；R-δ 改登记口径代价最大 |
| 定性二 主线回归   | M-α / M-β / M-γ；对齐-1/2/3 | **M-α（仅 Stagent 自身仓，其余不适用）+ 对齐-1 与对齐-3**        | 主线回归入口只对 Stagent 仓有意义；M-β 与退出码项重复计分；对齐-1 不改变实际行为，对齐-3 消除执行集与指纹互不包含                 |
| 定性三 「不适用」 | NA-α / NA-β / NA-γ          | **NA-β（与建议 A 的 O4 同一落点），条件 ①–⑥ 全部写进施工卡 DoD** | NA-β 不必新增退出码约定、秘密值与上下文不出进程；NA-γ 不可接受                                                                    |

后续施工顺序参考（不构成选定）：建议 A 第一批四个 S 项不受本卡影响可先行；本卡三项定性拍板后，回滚三项与主线回归按所选候选另立施工卡；「alias 匹配即算数」旁路是否单独立卡，由 Tina 定。

---

## 6. DoD Q3：与 Conformance Matrix / 独立审查机制挂账的关系（如实标注，不并入本卡）

- **Conformance Matrix（外部审查修正版 v2 报告 P3）**：主线回归三份清单不一致、回滚自检重写判定而非调用真实代码、主线回归登记文案未指明对象，都属「规范要求 vs 实现事实」落差，可作为 Matrix 样本登记；本卡不建 Matrix、不修文案、不修清单。
- **独立审查 / 层 3 缺口（P1.47 / P-468）**：即使回滚三项、主线回归按任一候选落地，检查仍由同一 Daemon 在同一进程或同一 Worktree 内执行，**不是独立验收**；「不适用」结论更不构成任何验收。不得表述为独立验收已建立，不升格独立证据。层 3 缺口维持挂账。

---

## 7. 改动面、停工点与事实边界

| 文件                                                   | 角色     | 本 PR          |
| ------------------------------------------------------ | -------- | -------------- |
| `docs/ledger/p1-55-baseline-real-check-qualitative.md` | writable | 新建（本报告） |
| `daemon/guard/baseline-gates.ts`                       | readonly | 零 diff        |
| `daemon/supervisor/scope-plan-builder.ts`              | readonly | 零 diff        |
| `daemon/pipeline/orchestrator.ts`                      | readonly | 零 diff        |
| `bin/stagent.ts`                                       | readonly | 零 diff        |
| `daemon/pipeline/evidence-signer.ts`                   | readonly | 零 diff        |
| `daemon/http/contract-routes.ts`                       | readonly | 零 diff        |
| `docs/ledger/p1-54-baseline-real-check-eval.md`        | readonly | 零 diff        |
| `docs/ledger/p1-52-baseline-gate-semantics.md`         | readonly | 零 diff        |
| `docs/ledger/external-arch-review-20261206-v2.md`      | readonly | 零 diff        |

- 只读参考未改：`daemon/release/release-manager.ts`、`daemon/release/targets-store.ts`、`src/lib/release/release.ts`、`daemon/pipeline/merger.ts`、`daemon/pipeline/mainline-regression.ts`、`scripts/mainline-regression.mjs`、`tests/unit/task-h7-mainline-regression.test.ts`、`src/lib/evidence.schema.ts`、`.github/workflows/ci.yml`。
- **停工点核对**：未需改 readonly；未跑实测、未真调；与既有台账无冲突——P1.54 §2「回滚三项多数合同不产生发布记录」本报告细化为「门禁时刻结构上不存在」，「主线回归自检看 Stagent 包根」本报告确认并补充三份清单不一致，均未推翻。
- 全部结论来自源码与台账直读（基线 `36baa474`）；§0 第 1、5 点与 §3.1 超时判断为直读推断，未实测确认，须另行授权实测才能确认或推翻。
- 合并门禁现状未改：Evidence 中九条底线 `PASSED` 仍是自检口径。五项事实边界保留：Gateway 权限模型未改、证据信任语义未改、合入对外契约未改、不宣称独立验收、P0 风险未宣称解除。
