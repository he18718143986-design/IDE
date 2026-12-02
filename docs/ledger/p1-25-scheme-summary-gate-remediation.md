# TASK-P1.25 专项报告：方案 summary 空门禁修证（提示词强化、展示层自动回填与判定收紧保护）

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.25`](../specs/development-tasks-completed.md#task-p1.25)（估算 M · 优先级 P1 · 施工型 · 施工 [#545](https://github.com/he18718143986-design/IDE/pull/545) squash `e6eda19fbc899b3e9ba036b698ab46d8b68d0d15`；立卡 P-409 / [#541](https://github.com/he18718143986-design/IDE/pull/541) squash `bb1017c4527a35ee87aca89d2204f171bb895317`；完工回写 P-412）
> - **授权**：Tina 点名开工 TASK-P1.25（本轮授权）。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写后正文迁至 completed。
> - **基线主线**：施工基线 `c8cfa245880aacbc39e367dd673b24b8ad8ed026`（P-411 / [#544](https://github.com/he18718143986-design/IDE/pull/544) squash）。
> - **操作者**：由我执行。
> - **施工时间**：2026-12-02，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **诚实口径（逐字保留）**：**方案 summary 空门禁三层修证已交付（编译器提示词强化 set_summary 必填/审查面板与意图序列化兜底回填保护/负向与回归测试全绿）；schema 校验本身未改、审查面板对外契约与状态机语义未改、宽容门禁其他用途未破坏，五项事实边界保留，P0 风险未宣称解除**。待设计项与 `P113-P1-不变量原因` 维持挂账。

---

## 1. 背景与两轮官方真实试玩实证

在官方真实试玩中，方案意图编译成功后 `summary=""` 空摘要被放行冻结的问题连续两轮复现：

1. **P-403 官方真实试玩**：意图编译成功时草案 `summary=""`，经 `evaluateSchemeConfirmation` 顺利冻结（见 `docs/ledger/p1-24-p403-playtest-seven-gaps-assessment.md` §2.3 / §3 唯一建议修证项）；
2. **P-406 官方真实试玩**：新绿场「周末徒步清单」意图编译一次成功时，草案 `summary=""` 再次复现（见台账 §3.1 / §6 缺口 5），审查面板渲染 `<p data-testid="scheme-summary"></p>` 出现明显空白空洞；
3. **根因定性**：
   - **机制原因**：`src/lib/journey/scheme-draft.ts:551–556` 中的 `isReviewableScheme` 包含宽容 OR 条件 `(draft.summary.trim().length >= 8 || draft.modules.length >= 1)`。只要模型产出了至少 1 个模块，即使 `summary` 为空字符串，也能通过可审阅门禁，`evaluateSchemeConfirmation` 不拦截；
   - **提示词引导缺失**：`daemon/supervisor/intent-compiler/system-prompt.ts` 强调了 quotes 摘录与墓地规则，未显式要求生成 `set_summary` 业务概述，导致模型倾向于只输出模块或漏发摘要；
   - **展示层裸渲无兜底**：`src/components/studio/SchemeReviewPane.tsx:464–468` 直接渲染 `{scheme.summary}`，空字符串直接导致段落空白。

---

## 2. 施工与落地细节

### 2.1 P125-P1 编译器提示词强化 summary 约束（`daemon/supervisor/intent-compiler/system-prompt.ts`）

在 `INTENT_COMPILER_SYSTEM_PROMPT_TEMPLATE` 的「五、操作怎么写」章节中明确追加第 10 条规则：

```text
10. 方案总览与摘要（set_summary）：
- 方案初建或发生实质性业务调整时，必须显式调用 set_summary 输出精炼、实质的业务概述（1-2 句话，涵盖核心业务目标与边界，禁止生成空字符串或纯无意义标点）。
- 摘要必须紧扣用户的核心诉求，让用户在审查面板能一目了然看懂本方案要做什么。严禁在输出结构化模块的同时留空 summary。
```

- **引导效果**：明确引导模型在输出结构化模块（`upsert_module`）的同时，显式生成 `set_summary` 操作，避免产出空摘要；
- **兼容性保障**：未修改 few-shot 例 1 内容，保持与 `docs/specs/intent-compiler-prompt.md` 及已有单测断言 100% 兼容。

### 2.2 P125-P2 门禁与展示层自动回填保护（`src/lib/journey/scheme-draft.ts` 与 `src/components/studio/SchemeReviewPane.tsx`）

针对空摘要方案，在保持契约稳定的前提下审定保护选型：

1. **`resolveSchemeSummaryFallback` 自动回填兜底函数（`src/lib/journey/scheme-draft.ts`）**：
   - 优先级 1：若 `draft.summary` 存在实质内容（`trim().length > 0`），直接使用原摘要；
   - 优先级 2：若 `summary` 为空但包含结构化模块，自动基于模块名称派生核心业务概述：`包含「${preview}」等 ${modules.length} 个核心模块的实施方案。`；
   - 优先级 3：若 `summary` 与模块均为空但包含验收条目，以首条验收派生：`以「${acceptance[0].text}」为核心验收目标的实施方案。`；
   - 优先级 4：若前述均为空但有标题，回退为以标题为主的概述：`围绕「${title}」展开的实施方案。`；
   - 优先级 5：全部为空时返回空字符串。
2. **展示层彻底消除空洞（`src/components/studio/SchemeReviewPane.tsx`）**：
   - 在审查面板渲染摘要时调用 `{resolveSchemeSummaryFallback(scheme)}`；
   - 即使模型输出空 `summary` 或历史草案摘要未填，审查面板仍呈现结构清晰、有业务意义的概述，彻底消除空白段落与内容空洞；
   - 当 `scheme === null` 时展示空态提示，保持对外交互契约不破裂。
3. **白话意图生成保护（`formatSchemeAsIntent`）**：
   - 方案格式化为旅程/合同意图文本时，自动应用 `resolveSchemeSummaryFallback(draft)`，确保后续规划与合同审阅链路不丢失核心业务概述。
4. **`isReviewableScheme` 宽容保护保留**：
   - 导出 `isReviewableScheme`，保留 `(draft.summary.trim().length >= 8 || draft.modules.length >= 1)` 条件，避免非预期阻断仅包含模块的早期草案推进，不破坏宽容条件的既有用途。

---

## 3. 测试覆盖矩阵（17 项新增测试通过，既有 42 项全绿）

### 3.1 本卡新增测试

| 测试文件 | 用例数 | 状态 | 覆盖关键点 |
| :--- | :---: | :---: | :--- |
| `tests/unit/scheme-draft.test.ts` | 12 | **PASSED** | ① 提示词明确要求 `set_summary` 且禁止空摘要输出；② `resolveSchemeSummaryFallback` 在显式摘要、模块回填、截断追加「等」、验收回填、标题回填与全空场景下的确定性表现；③ `isReviewableScheme` 门禁分支（标题过短拦截、合规通过、空摘要宽容放行、全空拒绝）；④ `formatSchemeAsIntent` 意图文本自动回填。 |
| `tests/ui/scheme-review-pane.test.tsx` | 5 | **PASSED** | ① 显式 summary 原样渲染；② 空 summary 模块方案（P-403/P-406 实证场景）自动回填概述且长度 >= 8；③ 空 summary 验收方案自动回填；④ 标题兜底方案回填；⑤ `scheme === null` 空态交互契约不变。 |

### 3.2 既有相关测试回归

- `tests/unit/scheme-confirmation-gate.test.ts`：29/29 全部通过（含 T-GATE-008 拒绝空标题/摘要/模块草案，T-GATE-001～026 门禁矩阵）；
- `tests/unit/task-c18-scheme-draft.test.ts`：5/5 全部通过；
- `tests/unit/compiler-empty-acceptance-fallback.test.ts`：3/3 全部通过；
- `tests/ui/task-c18-scheme-single-pane.test.tsx`：5/5 全部通过；
- `npm run typecheck`（`tsc --noEmit`）：0 error；
- `npm run lint`：0 error。

---

## 4. 边界与红线守则对照

| 约束项 | 执行事实 | 结论 |
| :--- | :--- | :---: |
| **可写路径（`writable_paths` 7 条）** | 仅修改/创建 7 条路径中的文件，无任何卡外文件变动 | **合规** |
| **只读路径（`readonly_paths` 4 条）** | `compiler-output-schema.ts`、`merger.ts`、`orchestrator.ts`、`development-tasks.md` 零 diff | **合规** |
| **不改 schema 校验本身** | 未修改编译输出对外 schema 契约，不放宽其它必填校验 | **合规** |
| **不改审查面板对外契约与状态机** | 冻结状态机语义未改，`onConfirmScheme` / `onGenerateDemo` 对外调用契约不变 | **合规** |
| **不破坏宽容条件既有用途** | `isReviewableScheme` 对包含结构化模块的草案维持放行，避免误阻断流程推进 | **合规** |
| **P0 风险未解除口径** | 明确注明 P0 风险未宣称解除，待设计项维持挂账 | **合规** |
