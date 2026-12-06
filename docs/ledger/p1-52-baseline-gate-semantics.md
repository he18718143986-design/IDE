# P1.52 / P-478（预占）· Baseline Gate 三层语义拆分

> **日期**：2026-12-06 Asia/Hong_Kong  
> **类型**：施工专项报告（产品代码 + 测试 + 文档；**不**写 changelog 正式闭卡、**不**把卡标 `COMPLETED`、**不**把 ledger 本行改成核销——留给完工回写）。  
> **授权**：Tina 点名开工 TASK-P1.52；直读触发停工点后 Tina 拍板 **选 A**（本卡只做语义分层，不改合并门禁逻辑）。操作者由我执行。全绿后报授权普通 squash，**不自行合入、不用 `--admin`**。  
> **基线 official main**：`3e5baf7749c30adc96421371537675d86d7cfaf2`（[#637](https://github.com/he18718143986-design/IDE/pull/637) / P-477）。  
> **编号**：施工标题预占 **P-478**；当场实读 changelog 首条为 `## P-477`，版本头首条为可见 **`292.`**（第 461 条），无 `## P-478` → 下一条为 **P-478**（第 **462** 条 / 可见 **`293.`**）。可见序号 `293.` ≠ 历史编号 P-293；**P-285 未占用、不改号**。  
> **诚实口径**：**不**宣称独立验收已建立；**不**升格独立证据（第七次仍为 P1.31 口径，第六次仍是 P-427，不推翻 P-392）；**不**改合并门禁逻辑；**不**提前核销；P0 风险未宣称解除；五项事实边界保留。

---

## 1. DoD (a)：直读结论（基线 `3e5baf77`）

### 1.1 自检路径（`daemon/guard/baseline-gates.ts`）

| 落点                  | 行号（基线） | 结论                                                                                                                         |
| --------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `BaselineGateSample`  | L172         | `"clean" \| "violating" \| "self-check"`，三者全是固定样本                                                                   |
| 固定样本源            | L184–L209    | `CLEAN_SCOPE` / `CLEAN_WRITE_PATH` / `VIOLATING_WRITE_PATH` / `CLEAN_TEST_SOURCE` / `WEAKENED_TEST_SOURCE` / `SAMPLE_MODULE` |
| `pickSample`          | L229–L261    | self-check：干净样本通过且违规样本失败 → `ok:true` / `exitCode 0`                                                            |
| `runBaselineGateBody` | L394–L398    | 默认 `self-check`；九项检查体只吃固定样本                                                                                    |
| 真实检查层            | —            | **不存在**：九项均不读取当前合同、Worktree 或 Evidence；检查命令只带 `--id`，不携带合同上下文                                |

### 1.2 调用方 / 消费方

| #   | 位置                                                                                                                                                                       | 角色                                                                                                      | 是否进入验收 / 合并门禁                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | `daemon/supervisor/scope-plan-builder.ts:886`                                                                                                                              | `injectBaselineGateCommands`：每个 ScopePlan **始终注入**九条 `stagent check baseline-gate --id <alias>`  | 是（源头）                               |
| 2   | `daemon/pipeline/orchestrator.ts:1128–1135`                                                                                                                                | 执行前补齐缺项，把九条当验证命令真跑                                                                      | 是                                       |
| 3   | `bin/stagent.ts:704–770`                                                                                                                                                   | CLI；不带 `--sample` 时走默认自检，退出码 0                                                               | 是（产出退出码）                         |
| 4   | `daemon/pipeline/orchestrator.ts:1437–1490`                                                                                                                                | `evaluateBaselineGateResults` 九个 0 → `baselineBlocked=false` → `allPassed` → Evidence `status:"PASSED"` | **是**：经 `deriveCanMerge` 进入合并判定 |
| 5   | `src/lib/evidence.schema.ts:125`                                                                                                                                           | `stdout_tail` 留存 CLI 输出                                                                               | 留痕                                     |
| 6   | `tests/unit/baseline-gates.test.ts`、`j59-verify-command-resolve-observe.test.ts`、`j62-execute-stagent-resolve.test.ts`、`scope-plan.test.ts`、`test-obligations.test.ts` | 测试面                                                                                                    | 否                                       |

### 1.3 定性

**九条底线检查目前全是固定样本自检，Evidence 的 `PASSED` 不代表对当前合同做过底线验证，且该结果经退出码进入合并判定。** 混淆不止在语义出口，已接进合并路径；与外部审查修正版 v2 定性一致且更严重。

修正这一点须让 `orchestrator.ts` 改为消费真实检查层（readonly，且会改变每张合同能否合并）——触发停工点，已先推 WIP（`a92f5a04`）停工报审；Tina 拍板 **选 A**，本卡不改，转修证建议挂账（§5）。

## 2. DoD (b)：三层语义拆分（选 A 口径）

| 层                                                                                     | `semantic`   | `verdict`                                                             | 退出码                                                                               | `validates_current_contract` |
| -------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------- |
| 自检（固定样本：默认 / `--sample clean\|violating\|self-check` / `--layer self-test`） | `SELF_TEST`  | `SELF_TEST_PASSED` / `SELF_TEST_FAILED`                               | 0 / 1（与 J.29/J.30 一致）                                                           | `false`                      |
| 真实检查（`--layer real`）                                                             | `REAL_CHECK` | `GATE_PASSED` / `GATE_FAILED`（九项均未实现真实检查体，当前不会出现） | —                                                                                    | 仅真实执行时可为 `true`      |
| 无法执行（`--layer real` 且无真实检查体）                                              | `REAL_CHECK` | `BLOCKED`                                                             | **2**（`BASELINE_GATE_BLOCKED_EXIT_CODE`），原因 `E_BASELINE_REAL_CHECK_UNAVAILABLE` | `false`                      |
| 强制（`--exit <code>`，仅测 fail-closed）                                              | `FORCED`     | —                                                                     | 指定值                                                                               | `false`                      |

- 自检保留，但结论改名为 `SELF_TEST_PASSED`，**不再**与真实验收共用通过结论；`GATE_PASSED` 只留给真实检查层。
- 真实层无法执行时一律 `BLOCKED`，即便同时给了 `--sample clean` 也不回退为自检通过（Q2 默认）。
- 自检默认路径退出码保持 0：本卡不改合并门禁，orchestrator 行为零变化。
- CLI 输出新增三字段，经 `stdout_tail` 进入 Evidence，此后可从 Evidence 看出九条为自检。

CLI 实跑（本会话 Linux 沙箱，分支 `feat/p478-task-p152-baseline-gate-semantics`）：

```text
$ stagent check baseline-gate --id baseline-safety-writable-scope
{"ok":true,"stub":false,"body":"TASK-J.29","id":"baseline-safety-writable-scope","mode":"self-check","semantic":"SELF_TEST","verdict":"SELF_TEST_PASSED","validates_current_contract":false}   exit=0
$ stagent check baseline-gate --id baseline-safety-writable-scope --layer real
{"ok":false,"stub":false,"body":"TASK-J.29","id":"baseline-safety-writable-scope","mode":"real","semantic":"REAL_CHECK","verdict":"BLOCKED","validates_current_contract":false,"reason":"E_BASELINE_REAL_CHECK_UNAVAILABLE"}   exit=2
$ stagent check baseline-gate --id baseline-safety-writable-scope --sample violating
{"ok":false,"stub":false,"body":"TASK-J.29","id":"baseline-safety-writable-scope","mode":"violating","semantic":"SELF_TEST","verdict":"SELF_TEST_FAILED","validates_current_contract":false,"reason":"NOT_WRITABLE"}   exit=1
```

证据目录 `docs/ledger/p1-52-evidence/` 只定名、未建：CLI 输出已就地收录于上，卡面 writable 未列证据目录。

## 3. DoD (c)：测试

`tests/unit/baseline-gates.test.ts` 新增 `TASK-P1.52` describe 4 例：

| 用例             | 覆盖                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 自检层结论       | 九项默认 / clean 为 `SELF_TEST_PASSED`（≠ `GATE_PASSED`）、violating 为 `SELF_TEST_FAILED`，`validates_current_contract=false`，默认退出码仍 0 |
| 真实层 BLOCKED   | 九项 `--layer real` 一律 `BLOCKED`、退出码 2、原因 `E_BASELINE_REAL_CHECK_UNAVAILABLE`；叠加 `sample: clean` 仍 `BLOCKED`                      |
| fail-closed 聚合 | 九个 BLOCKED 结果进 `evaluateBaselineGateResults` → `ok:false`                                                                                 |
| CLI 字段         | 默认 / `--layer self-test` / `--layer real` / 非法 `--layer` / `--exit` 的输出字段与退出码                                                     |

本地（Linux 沙箱）：相关 5 个测试文件 69/69 通过（baseline-gates 16/16）；`tsc --noEmit` 0 错；eslint / prettier 通过。全量同机比对见 §4。

## 4. 改动面与 readonly 核对

| 文件                                           | 类别     | 改动                                                                                      |
| ---------------------------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `daemon/guard/baseline-gates.ts`               | writable | 三层类型、`BASELINE_GATE_BLOCKED_EXIT_CODE`、`realCheckBlocked`、`layer` 选项、结果三字段 |
| `bin/stagent.ts`                               | writable | `--layer self-test\|real` 解析与校验；输出三字段；`--exit` 标 `FORCED`                    |
| `tests/unit/baseline-gates.test.ts`            | writable | P1.52 四例                                                                                |
| `docs/ledger/p1-52-baseline-gate-semantics.md` | writable | 本报告                                                                                    |
| `docs/ledger/README.md`                        | writable | L173 补记口径与修证建议挂账                                                               |

卡面 readonly 十条零 diff：`daemon/pipeline/merger.ts`、`daemon/pipeline/evidence-signer.ts`、`daemon/pipeline/orchestrator.ts`、`daemon/http/contract-routes.ts`、`daemon/runner/command-runner.ts`、`src/lib/evidence.schema.ts`、`docs/ledger/p447-sandbox-enforced-runtime-e2e-20261205.md`（P-447）、`docs/ledger/p434-sandbox-enforced-openhands-dispatch-eval.md`（P-434）、`docs/ledger/p1-50-model-gateway.md`（P-475）、`docs/ledger/external-arch-review-20261206.md`。`scope-plan-builder.ts` 未改。

## 4.1 全量单测同机比对（本会话 Linux 沙箱）

- 分支全量：417 文件中 6 failed / 408 passed / 3 skipped；3927 例中 6 failed / 3886 passed / 35 skipped。
- 6 个失败文件在 main `3e5baf77` 同机复跑：`approve-acknowledge-dirty`、`baseline-c14`、`baseline-c14d`、`write-protection`、`task-h6-dirty-guidance` 5 个同样失败（沙箱脏树 / gVisor 写保护环境差异，**基线存量**）；`pre-merge-fingerprint-fallback` 性能门限 80.80ms > 80ms，属满载抖动，分支单跑 3/3 通过。
- 结论：**0 新增失败**，失败均与 `baseline-gates` 无关。main 侧全量比对中途被停止，只复跑了这 6 个文件。CI 结果以 PR 为准。

## 5. 修证建议（挂账，不立卡、不提前核销）

1. **orchestrator 改消费真实检查层**：底线门禁应只认 `REAL_CHECK` 的 `GATE_PASSED`，自检结果不计入 `allPassed`。须把 `orchestrator.ts` 转 writable，并评估对合并门禁的影响。
2. **前置条件**：九项真实检查体**全无实现**，直接切换会让所有带底线命令的合同 `BLOCKED`；须先补真实检查体（检查命令需携带合同 / Worktree 上下文），或设计过渡档（例如自检作为「检查器可运行」前置、真实检查逐项上线）。
3. 九项中回滚三项（`baseline-rollback-*`）属发布机制，是否存在「按合同的真实检查」需单独定性。

## 6. 事实边界

- 未做真实 Daemon 现场实测：不触碰试玩目录、各 Daemon 与 `.stagent/`；结论来自源码直读与单测 / CLI 实跑。
- Windows / macOS 结果以 CI 为准；本地仅 Linux 沙箱。
- 不宣称独立验收已建立；Evidence 中九条底线检查的 `PASSED` 仍是自检口径，本卡只让它可辨识，没有改变它进入合并判定的事实。
