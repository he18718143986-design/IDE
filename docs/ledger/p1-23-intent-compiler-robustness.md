# TASK-P1.23 专项报告：意图编译器鲁棒性三条（Schema 连败根因修证）

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.23`](../specs/development-tasks-completed.md#task-p1.23)（估算 M · 优先级 P1 · 施工型 · 立卡 P-404 / [#533](https://github.com/he18718143986-design/IDE/pull/533) squash `35ee56655c58e1347a1e2fb9213b34e8996bf6d2`；施工 [#535](https://github.com/he18718143986-design/IDE/pull/535) squash `0b7f4b511d079e93b4297f9b8d1b460a3d6aae39`；完工回写 P-405）
> - **授权**：Tina 点名立卡（t1542u）、点名开工 TASK-P1.23（t1543u）及按先例授权合并 #535（本轮授权）。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写（P-405）后正文迁至 completed。
> - **基线主线**：施工基线 `35ee56655c58e1347a1e2fb9213b34e8996bf6d2`（P-404 / #533 squash）；施工合入后 official main `0b7f4b511d079e93b4297f9b8d1b460a3d6aae39`。
> - **操作者**：由我执行。
> - **施工 / 合入时间**：2026-12-02，时间均标注 Asia/Hong_Kong（UTC+8）；#535 squash 合入于 2026-12-02 12:38:29。
> - **诚实口径（逐字保留）**：**意图编译器鲁棒性三条修证已交付（脱敏失败日志/Schema 预处理容错/限 1 次带反馈微重试）；编译循环对外契约未改、游标未盲推、严格业务 Schema fail-closed 保留，五项事实边界保留，P0 风险未宣称解除**。待设计项与 `P113-P1-不变量原因` 维持挂账。

---

## 1. 背景与根因定性

P-398 试玩意图编译出现三连败（第四次重试才成功），P-400 评估列为待查证项。经并行查证与源码直读定性为**复合根因**：

1. **机制问题（主因）**：编译器客户端零重试、零失败修正反馈；且编译循环在模型失败时不推进游标，导致 `pendingTurnIds` 积压滚雪球，单次 schema 抖动容易演变成多轮连续失败。
2. **Schema 过严（次因）**：为了适配 DeepSeek，所有字段被要求 required 并用 `.nullable()` 替代 `.optional()`，模型一旦漏输出 key（如 `revival: null`）即报 `Missing required field`；`evidence` 设为对象数组导致字符串数组报错；14 分支扁平 union 与 `.strict()` 零容错，模型附带无害思考/说明字段直接被拒。
3. **模型抖动（诱因）**：模型在不同轮次下格式微小波动。

---

## 2. 施工与落地细节

### 2.1 P123-P1 可观测性：校验失败脱敏落盘（`daemon/supervisor/intent-compiler/openai-compiler-client.ts` 与 `daemon/core/debug-log.ts`）

- **失败特征提取**：在捕获 `generateObject` 异常时，通过 `extractSchemaFailureInfo` 提取原始输出（`err.text` / `err.rawText`）与结构化 Zod issues（`path`, `message`, `code`, `expected`, `received`）。
- **脱敏落盘**：通过 `appendCompilerSchemaFailureDebugLog` 写入 `.stagent/logs/daemon.jsonl`（`kind: "compiler_schema_failure_debug"`，`level: "warn"`）。
- **安全红线**：
  - 密钥严格脱敏：所有字段均经过 `redactSecrets` 过滤，连字符形态密钥（`sk-[A-Za-z0-9._-]{8,}`）与 `Bearer ...` 均抹除为 `[REDACTED]`；
  - 原始文本长度截断：`raw_text_summary` 严格截断（最多 2000 字符），防止泄露未经脱敏的超长用户隐私文本；
  - 异常静默保护：可观测性日志写失败绝不改变原模型调用错误。

### 2.2 P123-P2 Schema 预处理容错与验收语义对齐（`src/lib/journey/compiler-output-schema.ts`）

在 `buildCompilerOutputSchema` 构造的 Zod Schema 顶层接入 `preprocessCompilerRawOutput` 预处理层：

- **`undefined` 回填 `null`**：对齐 `.nullable()` 与 `.optional()` 语义。当模型输出的 op 中省略了 `revival` 或 `project_anchor` 或 `reject_item.reason` 时，预处理自动补齐为 `null`，不再报 `Missing required field`。
- **`evidence` 字符串数组包装**：当模型输出 `evidence: ["q1"]` 时，自动装箱为 `[{ qid: "q1" }]`。
- **剥离无害多余字段**：自动过滤顶层与各层级中模型输出的无害说明字段（如 `thinking`, `thoughts`, `explanation`, `notes`, `comments` 等），避免 `.strict()` 误报 `Unrecognized key`。
- **验收语义不变量**：
  - 严禁剥离禁忌字段：`partner_hint`、`base_revision`、`compiled_from_turns` 以及 `evidence` 中的 `occurrence` / `anchor` 等保留原样，确保组装层二道门禁依然能够 fail-closed 拦截；
  - 必填业务字段缺失（如缺少 `name` 或非法 `source`）依然报错，不放宽真实业务约束。

### 2.3 P123-P3 回合内带反馈微重试机制（`daemon/supervisor/intent-compiler/openai-compiler-client.ts`）

- **微重试触发条件**：仅在初次调用抛出且分类为 `schema` 错误（非 `network` / `timeout` / `canceled` / `invalid`）时触发。
- **诊断反馈注入**：提取失败字段诊断（如 `Missing required field: revival` 或 `Schema issues: ops.0.revival: Required`），作为反馈追加至提示词末尾：
  `[Previous attempt failed schema validation: <diagnostic>. Please strictly output valid JSON matching the schema without omitting required fields.]`
- **重试范围与契约**：
  - 硬编码限 1 次微重试，绝不做成通用重试框架；
  - 对外暴露签名与返回类型 `IntentCompilerModelResult` 完全不变；
  - `compile-loop.ts` 零盲推游标，保持意图不丢失。

---

## 3. 测试覆盖矩阵（36 项测试通过）

| 测试文件                                                | 用例数 |  状态  | 覆盖关键点                                                                                             |
| :------------------------------------------------------ | :----: | :----: | :----------------------------------------------------------------------------------------------------- |
| `tests/unit/compiler-output-schema.test.ts`             |   17   | PASSED | 预处理容错（undefined 回填 null、evidence 包装、多余字段剥离）、禁忌字段拦截、required 覆盖 properties |
| `tests/unit/intent-compiler-openai-client.test.ts`      |   6    | PASSED | 生产客户端钥匙读写、网络错误不重试（调 1 次）、微重试自愈成功（调 2 次）、连续失败落盘                 |
| `tests/unit/intent-compiler-model-failure-log.test.ts`  |   3    | PASSED | 失败日志脱敏（密钥抹除、长度截断）、network 与 schema 分类清晰                                         |
| `tests/daemon/p1-23-intent-compiler-robustness.test.ts` |   10   | PASSED | **新建专项测试**：预处理容错与不变量、回合内微重试自愈与网络错误拦截、彻底失败脱敏落盘端到端           |

---

## 4. 边界与事实保留声明

1. **五项事实边界保留**：P0 风险未宣称解除；端到端闭环走通一次口径不变（本轮为第三次独立证据（P-403 已落盘），不推翻 P-392 未走通记录）。
2. **挂账项不销账**：
   - 不销账 `P113-P1-不变量原因`；
   - 待设计项（带钥匙是否恢复中栏、首次失败即提示）维持挂账；
   - P1.20(a) 豁免路径未练到维持如实标注。
3. **施工面严格受限**：仅修改卡面 10 条 `writable_paths`，readonly 7 文件零 diff，未触碰任何受限路径。
