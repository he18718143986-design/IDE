# Stagent 工程架构审查报告（修正版 v2 · 外部输入归档）

> **归档标注（本仓加注，非原报告文本）**
>
> - **性质**：外部输入、**非本仓产出**；只读归档，不改写原文主张与审查结论。
> - **审查基线**：official main `a74e6d21ad7b92700c3c9b292416b6a24dd37153`（报告正文自述；本立卡 PR 基线为合入 P-476/#636 后的 `3217967add203f1b34c22b40a85904d821154a3d`，父即该审查基线）。
> - **审查日期**：2026-12-06 · 修正版 v2。
> - **归档契机**：立卡 **TASK-P1.52** / changelog **P-477**（版本头第 **461** 条，可见 **`292.`**；**立卡 ≠ 开工**）。
> - **前序归档**：同日初版见 [`external-arch-review-20261206.md`](./external-arch-review-20261206.md)（P-467 / TASK-P1.47）；本文件为**修正版 v2**，定性分级已调整，不得与初版混读。
> - **不提前核销 / 不升格**：本归档**不**宣称独立验收已建立；**不**升格独立证据；**不**把阶段 2 / TASK-P1.51 写成已完整核销；**不**提前核销任何 ledger 行。

## 归档标注 · 属实点与待验证点（开写前直读 official main `3217967…` / 产品面相对 `a74e6d21…`）

### 属实点（本仓直读可核对）

| 报告主张 | 本仓直读落点 |
| --- | --- |
| Baseline Gate 自检用固定样本、默认 `self-check` | **路径更正**：报告写 `daemon/pipeline/baseline-gates.ts`，**实际文件为** `daemon/guard/baseline-gates.ts`（`daemon/pipeline/baseline-gates.ts` **不存在**）。`BaselineGateSample` 含 `"self-check"`（约 L172）；`pickSample` 在 self-check 下用 clean/violating 固定样本证明检查器可区分（约 L229–260）；`runBaselineGateBody` 默认 `options?.sample ?? "self-check"`（约 L394–398）；出口经 `bodyResult` → `ok`/`exitCode`（约 L211–220）。L188–194 一带为 `CLEAN_TEST_SOURCE` 等固定样本源。 |
| 自检结果易与真实验收共用语义出口 | CLI `bin/stagent.ts` 调用 `runBaselineGateBody` 并把 `ok`/`exitCode` 作为 check 输出；`daemon/pipeline/orchestrator.ts` 用 `evaluateBaselineGateResults` 消费 verification 命令结果并参与 `baselineBlocked` / `allPassed`（约 L1438–1460）。**立卡阶段只定 DoD，不在本 PR 改接线**。 |
| Ruleset 0 approving reviews | 既有 ledger **L170**「GitHub Ruleset 合并审批数」已挂账；本卡**不并入、不重立卡**。 |
| Windows `continue-on-error` 为已知限制 | 与既有 Windows CI / RadarGraph 抖动口径一致；**不重复立卡**。 |

### 待验证点（不当作已核事实）

| 报告主张 | 标注 |
| --- | --- |
| `server.ts` 约 222,000 字符 | **规模数字未验证**；本归档**不当作事实引用**；拆分方向与既有 Console/Daemon 拆分挂账同向，不重复立卡。 |
| 自检固定样本含 `contract_revision: "rev-test"`、`worktree HEAD`、合成 Evidence 等具体字面 | 立卡直读 `daemon/guard/baseline-gates.ts` **未见**字面 `"rev-test"`；见 `evaluateExitCodesCanMerge` 使用合成 `contractRevision: 1` 与固定样本路径（约 L319–337）。**具体样本字面留给 TASK-P1.52 开工直读落盘**，不在归档改写原文。 |
| 自检结果是否已进入 Merger 合并门禁语义 | `merger.ts` 本立卡列为 **readonly**；若开工直读发现自检结果被合并门禁消费且需改 `merger.ts` → **停工报审**。 |

### 本归档明确不做的事

- 不改任何产品 / 测试代码；不实现三层语义拆分（**立卡 ≠ 开工**）。
- 不预建 `docs/ledger/p1-52-baseline-gate-semantics.md`。
- 不为 Ruleset / Windows continue-on-error / worktree-seal §10.1 / OS 沙箱 fail-closed / `server.ts` 拆分单独立卡。
- 不宣称独立验收已建立；不升格独立证据；不提前核销；不改 TASK-P1.51 `NEW_TASK` / L172 阶段 2 未完整核销口径。

---

## 以下为外部报告原文（照录 · 修正版 v2）

# Stagent 工程架构审查报告（修正版 v2）

审查日期：2026-12-06 · 分支：main · 审查基线：`a74e6d21ad7b92700c3c9b292416b6a24dd37153`

**本报告为外部输入，非本仓产出。** 本版对 2026-12-06 第二版审查结论做了定性修正：原报告将五项发现并列，修正后区分为——**一个明确的新 P1、若干治理或规范问题、以及几项既有风险的强化要求**。本次审查只读，未修改仓库文件，未在本地重新执行构建或测试。

## 一、总体评价

Stagent 已经不是一个单纯的 SDD 文档生成器，而是一个具有合同授权、隔离施工、过程证据和受控合并机制的本地 AI 工程工作台。其最有辨识度的方向是从「规格驱动开发」向「合同驱动执行 + 证据驱动交付」迈进。

但它目前更适合定位为：**具备工程治理能力的 AI 软件开发工作台原型，而不是已经完成安全验证的生产级 AI 软件工厂。**

## 二、修正后的结论分级

| 项目 | 修正后的定性 | 处理建议 |
|---|---|---|
| `baseline-gates` 自检语义混淆 | **新发现，P1** | 优先立卡，明确拆分三层语义 |
| Ruleset 不强制人工审查 | 属实，治理缺口；不必然是代码缺陷 | 作为治理决策挂账，明确适用项目阶段 |
| Windows 检查 `continue-on-error` | 属实，但属于已知限制 | 不重复立新卡；确保 CI 状态不被误读为完整平台验证 |
| `worktree-seal` 规格漂移 | 属实，且是代码事实表陈旧 | 关联 TASK-A.7 与 Conformance Matrix 挂账，区分「当前实现事实 / 已关闭历史问题 / 尚未实现的规范要求」 |
| OS 沙箱 `logical_fallback` 降级 | 既有风险的强化要求 | 并入容器内 OS 级二次沙盒挂账：高风险模式在隔离不可用时必须 fail-closed 返回 BLOCKED，不得静默降级；仅明确允许降级的低风险模式可用逻辑隔离并记录降级事实 |
| `server.ts` 约 222,000 字符 | 规模数字未验证 | 不当作事实引用；拆分方向与既有 Daemon/Console 拆分挂账同向 |

## 三、新发现 P1：Baseline Gate 自检语义混淆

`daemon/pipeline/baseline-gates.ts` 中，多项「baseline gate」返回的是**固定样本的自检结果**，而非对当前合同、当前 Worktree、当前 Evidence 的真实检查（自检逻辑见 L188-194、L394-421 一带）。

风险：自检通过可能被误读为「本次交付通过了真实验收」，混淆三层本应分开的语义：

1. **Gate 自检**——检查门禁逻辑本身能运行（固定样本即可）；
2. **真实项目验收**——对当前合同/Worktree/Evidence 执行真实检查；
3. **无法执行时的裁决**——应返回 `BLOCKED`，而不是用固定样本 `PASSED` 顶替。

处理建议：三层语义拆分——自检保留但改名/标注语义；真实检查读当前合同、Worktree、Evidence；无法执行的项返回 `BLOCKED` 而非固定样本通过。

## 四、治理与规范问题

### 4.1 Ruleset 不强制人工审查（治理决策挂账）

当前 ruleset 要求 0 个 approving reviews，个人项目阶段可接受，但属治理决策而非代码缺陷。建议挂账并明确：个人项目与多人协作项目的验收标准差异，何时应开启强制审查。

### 4.2 Windows 检查 `continue-on-error`（已知限制，不重复立卡）

Windows Unit 失败可被整 run success 掩盖（`RadarGraph.perf.test.tsx` 抖动已实例化）。属已知限制，不重复立卡；要求是**确保 CI 状态不被误读为完整平台验证**。

### 4.3 `worktree-seal` 规格漂移（规范事实陈旧）

代码路径已随 TASK-A.7 修复，但规范 §10.1 L331 仍把旧状态写成当前代码事实。这是 Conformance Matrix 挂账的现成首个回归样本，需区分：当前实现事实 / 已关闭的历史问题 / 尚未实现的规范要求——否则规范本身会持续制造错误的工程判断。

## 五、既有风险的强化要求

### 5.1 高风险模式 fail-closed（并入二次沙盒挂账）

`SANDBOX_ENFORCED` 等高风险模式在运行环境无法提供该隔离时，必须**拒绝执行并返回 BLOCKED**，不得静默降级为 `logical_fallback`。只有明确允许降级的低风险模式才可使用逻辑隔离，并记录降级事实。这把「声明自己不是对抗性沙箱」推进到「系统知道何时不应该继续执行」。

### 5.2 Daemon 核心模块复杂度（既有挂账同向）

`server.ts` 规模数字未验证、不当作事实；拆分方向与既有 Console/Daemon 拆分挂账同向，不重复立卡。

## 六、修正后的风险排序

1. **先处理 Baseline Gate 语义分离**——避免自检结果被误当成项目验收（新 P1）；
2. **补上高风险模式 fail-closed 条件**——避免安全边界不可用时仍继续执行；
3. **修复 Conformance Matrix 中的事实漂移**——降低规范与实现相互矛盾的概率；
4. **把人工审查缺失登记为治理决策**——明确个人项目与多人协作项目的验收标准差异；
5. **继续沿既有任务处理 Windows CI 和 Daemon 拆分**——不重复立卡，不把未验证的精确规模当成事实。

## 七、与既有台账的映射

| 报告项 | 台账映射 |
|---|---|
| Baseline Gate 三层语义 | 新项 → TASK-P1.52（立卡） |
| Ruleset 人工审查 | 治理决策挂账（新行） |
| Windows `continue-on-error` | 已知限制，不重复立卡 |
| worktree-seal §10.1 L331 | Conformance Matrix 挂账首个回归样本（关联 TASK-A.7） |
| OS 沙箱 fail-closed | 并入容器内 OS 级二次沙盒挂账 |
| server.ts 拆分 | 与 Console/Daemon 拆分挂账同向 |

## 八、最终结论

本次对账最重要的修正是：**Baseline Gate 是新发现；Windows 和 OS 沙箱的基础风险是已有认知；Spec 漂移是已修复代码对应的规范事实未更新。** 三者应采用不同的追踪方式，避免 backlog 重复，也避免真正的新问题被已有挂账淹没。

Stagent 当前最需要的不是继续增加状态、检查项和任务卡，而是把已建立的工程纪律进一步收敛：**让每一个质量门禁都能证明它检查了真实对象；让每一份 Evidence 都能说明它对应哪个实际版本；让每一次交付都经过可信的独立验收。**
