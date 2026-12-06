# TASK-P1.57 Baseline Gate alias 旁路最小修复——F1+F2+F3 + B8 豁免显式标注（施工）

> **性质**：施工型专项报告。修复方向由 Tina 拍板选定 **F1+F2+F3 + B8 豁免显式标注**；**F4 / F5 / F6 不做、继续挂账**。
> **基线**：official main `ccc32f1b1774e10977800a8fec7bfc185d0c9c2d`（[#653](https://github.com/he18718143986-design/IDE/pull/653) / P-488 立卡）。下文行号均为本施工分支直读。
> **来源**：P-487 / [#651](https://github.com/he18718143986-design/IDE/pull/651) [`p1-56-alias-bypass-eval.md`](./p1-56-alias-bypass-eval.md)（已挡 1 / 未挡 6 / 不确定 4，均直读推断、未实测）。
> **明确排除**：不实现 F4（取消零底线豁免）/ F5（Evidence 签名命令形状）/ F6（批准卡命令差异展示）；不改 Evidence schema；不宣称独立验收已建立；不升格独立证据（第七次仍 P1.31 `contract_1796382160293_2ujcu` / 项目 main `f82781c4` / tip `94882522`；第六次仍 P-427；不推翻 P-392）；不提前核销。
> **实测口径**：本卡未跑真机实测、未真调供应商（Q1）；以下「已封 / 收窄」均以单元 / 集成测试与直读为据，不等于现场实测复现。

操作者：由我执行。

---

## 1. 落地方式（DoD a–d）

### 1.1 F1 聚合判定核对命令形状

| 位置                                       | 改动                                                                                                                                                                                                                                                                                                                                                                 |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daemon/guard/baseline-gates.ts` L127–137  | 新增 `isBaselineGateCommandShape(alias, shape)`：形状 = `executable` + `args`，须与 `baselineGateCommand(alias)` 逐项一致；`timeout_seconds` 等执行参数不属于形状。                                                                                                                                                                                                  |
| 同文件 L193–205                            | `BaselineGateResultInput` 增可选 `executable` / `args` / `stdout`（内部判定输入）。                                                                                                                                                                                                                                                                                  |
| 同文件 L252–287                            | `evaluateBaselineGateResults(results, options = {})`：同一 alias 的**每条**结果都要过检（不再 `Map` 后者覆盖前者）；提供形状且不符，或 `requireCommandShape` 时缺形状 → `reason: "shape_mismatch"` 不通过。语义上按「标准底线检查体未跑」即缺项 fail-closed，单列 reason 便于诊断。`options` 用默认参数，`Function.length` 仍为 1（J.28 用例钉死的单入参签名不变）。 |
| `daemon/pipeline/orchestrator.ts` L274–287 | 内部 `VerificationResultInput` 增可选 `executable` / `args`（实际执行的形状），**不写入 Evidence**：`writeEvidence` 按字段显式映射 `command_alias / exit_code / stdout_tail / stderr_tail / duration_ms / passed`，形状字段不外流（集成测试 P157-B8-2 断言 Evidence 结果键集合不变）。                                                                               |
| 同文件 L1223、L1284、L1314                 | 三处结果写入（复检降级跳过 / 威胁守卫拒绝 / 正常执行）均记录形状；正常执行记改写后的 `commandArgs`。                                                                                                                                                                                                                                                                 |
| 同文件 L1488–1499                          | 聚合传入 `executable / args / stdout`，并开启 `requireCommandShape: true`。                                                                                                                                                                                                                                                                                          |

args 改写核对：L.12（check-knowledge）与 L.17f（playtest）改写条件分别为 alias `check-knowledge` / `stagent check knowledge` 与 playtest 命令，标准底线命令 `stagent check baseline-gate --id <alias>` 均不命中；冒用底线 alias 的改写命令即使被改写也只会形状不符而 fail-closed。

### 1.2 F2 注入同名同形幂等、同名异形显式覆盖

| 位置                                         | 改动                                                                                                                                                                                                                                                                             |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daemon/guard/baseline-gates.ts` L140–148    | 新增 `BaselineGateShapeOverride` 记录类型与 `InjectBaselineGateOptions.onShapeOverride` 回调。                                                                                                                                                                                   |
| 同文件 L159–191                              | `injectBaselineGateCommands(commands, options?)`：**同名同形**跳过并保留原条目（含其 `timeout_seconds`）；**同名异形**不再静默跳过，**覆盖**为 `baselineGateCommand(alias)` 并回调记录被替换的 `executable / args`；同名重复只保留一条；非底线命令原样、顺序不变；缺项照旧补齐。 |
| `daemon/pipeline/orchestrator.ts` L1163–1180 | 执行期注入收集覆盖记录 `baselineShapeOverrides`，经 `appendBaselineSummaryNotes` 记入 `verdict.summary`：「底线命令同名异形已覆盖为标准形状（alias…）」。                                                                                                                        |

**Q2 选定「覆盖」而非「拒绝 / 抛错」，理由（最小回归面）**：

1. readonly 调用方 `daemon/supervisor/scope-plan-builder.ts` L885–887 直接使用返回数组、不接错误。选抛错须改该文件接错误 → 停工点；覆盖不改函数签名与返回类型，readonly 零 diff。
2. 执行期 `orchestrator.ts` 选抛错会让 `EXECUTING` 合同中途异常、生命周期收尾需另设计；覆盖后照常执行标准底线命令，判定只取决于真实检查体结果。
3. 覆盖后网关白名单（`buildRuntime` 在注入之后构建）与执行清单一致。

**F2 幂等约束验证（未触发停工点）**：

- SEALED_SPEC 正常路径：ScopePlan 已在 `withSystemScope`（`scope-plan-builder.ts` L886）注入标准命令，执行期 `orchestrator.ts` L1163–1180 再注入时全部同名同形 → 跳过、无覆盖回调、数组不变（P157-F2-2：`inject(inject(x))` 深相等 `inject(x)`）。
- J.28 既有用例「已有同名标准命令 timeout 30 → 保留 30」原样通过。
- readonly 回归对照 `tests/unit/scope-plan.test.ts`、`tests/unit/test-obligations.test.ts` 不改、全部通过。
- `scope-plan-builder.ts` **无须改动**（零 diff）；未出现需要接住错误的路径。

**行为变化如实记录**：ScopePlan 生成路径中若草案自带同名异形底线命令，现在会被标准形状替换；该路径不传回调，覆盖本身不额外留痕（readonly 不改），但 ScopePlan / 合同里展示的已是标准命令。

### 1.3 F3 聚合层拒收 `FORCED`

| 位置                                      | 改动                                                                                                                        |
| :---------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| `daemon/guard/baseline-gates.ts` L227–242 | 新增 `isForcedBaselineGateOutput(stdout)`：逐行解析 JSON 对象，`semantic === "FORCED"` 即判强制退出码输出；非 JSON 行忽略。 |
| 同文件 L275–277                           | 聚合判定中底线结果 stdout 为 FORCED → `reason: "forced"` 不通过。                                                           |
| `bin/stagent.ts`                          | **未改**。                                                                                                                  |

**Q2 选定「聚合拒收」而非「CLI 禁用」，理由**：CLI 无可靠手段识别「合同执行上下文」，禁用须新增环境标记 / 显式标志并改测试调用；聚合拒收只动判定层，`--exit` 测试 / 人工调试通道原样保留、无需新标志（P157-F3-1/F3-2 用真实 CLI 输出验证）。另外 F1 下 `--exit 0` 追加参数本身即形状不符，F2 下执行期又会被覆盖，F3 是第三道防线。

### 1.4 B8 零底线豁免显式标注

| 位置                                       | 改动                                                                                                                          |
| :----------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `daemon/pipeline/orchestrator.ts` L245–270 | 新增常量 `BASELINE_EXEMPTION_SUMMARY_NOTE = "本合同无底线命令、底线判定未执行"` 与 `appendBaselineSummaryNotes`。             |
| 同文件 L1591–1608                          | `verdict.summary` 在原文案后追加标注：`baselineRequired=false` 时追加 B8 豁免标注（各分支均追加）；有 F2 覆盖时追加覆盖记录。 |

豁免语义不变：`baselineBlocked = baselineRequired && !baselineGate.ok`（L1503）未改，零底线合同不注入、不走底线 fail-closed（G1 / N-⑩ 不变，P157-B8-2 断言仍 PASSED / can_merge）。Evidence schema 未改（`verdict.summary` 本为自由字符串）。批准卡单独展示属 renderer、不在 writable，**未做**；如需做须另行报审。

---

## 2. 不确定项随施工直读核实（DoD e）

| #   | P1.56 结论               | 本卡直读核实                                                                                                                                                                                                                                                    |
| :-- | :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B4  | 有人工批准；有效性不确定 | 直读 `src/components/contract/ContractCard.tsx` L76–82：合同卡「验证命令」原样列出 `alias: executable args`，**无底线标准形状差异提示**（F6 范畴，未做）。人工兜底有效性仍取决于审阅者，维持**不确定**；P1.57 后同名异形在执行期被覆盖，人工漏看的后果收窄。    |
| B2  | 不确定                   | 直读 `scope-plan-builder.ts`：`buildScopePlan` 在 L498 合并 `extraSources` 之后、L594 才调 `withSystemScope`（含 L886 注入），故 `buildScopePlan` 产出的底线 alias 命令经 F2 一律为标准形状。冻结后路由是否另改 ScopePlan 未穷尽，维持**不确定（收窄）**。      |
| B10 | 不确定                   | 直读 `daemon/mcp/gateway.ts` L1909–1912：白名单由合同 `verification_spec.commands` 的 `executable + args` 拼串派生，伪造命令写进合同即在白名单内——**网关白名单不拦伪造命令（已核实）**。P1.57 后底线 alias 的伪造形状在注入阶段被覆盖，白名单随之只含标准命令。 |
| B11 | 不确定                   | 直读 `src/lib/evidence.schema.ts` L484 起 `deriveCanMerge` 入参无验证结果 / stdout——**下游不读 FORCED（已核实）**。P1.57 起由聚合层（F3）拒收。                                                                                                                 |

## 3. 残余风险与攻击面状态

| #                               | P1.56            | P1.57 后                                                                                                                    |
| :------------------------------ | :--------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| B5 `--exit 0` 写进合同          | 未挡             | **已封（底线 alias 面）**：F2 执行期覆盖 + F1 形状不符 + F3 拒收 FORCED 三道。非底线 alias 的 `--exit` 命令不影响底线判定。 |
| B6 alias 冲突合同优先           | 未挡             | **已封**：F2 同名异形覆盖为标准形状并记录。                                                                                 |
| B7 任意 exit 0 命令挂底线 alias | 未挡             | **已封（底线判定面）**：F2 覆盖 + F1 形状核对。                                                                             |
| B3 LEGACY_DIRECT 可提交任意命令 | 未挡             | **收窄未全封**：底线 alias 无法再被冒用；非底线命令仍只过 schema（机制层未改）。                                            |
| B9 Evidence 签名不核来源        | 未挡             | **收窄未全封**：执行期已保证底线 alias 跑的是标准命令，但 Evidence 不记形状（F5 挂账），事后仍无法从证据本身区分。          |
| B8 零底线豁免                   | 未挡（设计如此） | **未改语义，已显式标注**（F4 挂账）。                                                                                       |
| B1                              | 已挡             | 不回归（F2 幂等）。                                                                                                         |
| B2 / B4 / B10 / B11             | 不确定           | 见 §2。                                                                                                                     |

以上「已封」均为单元 / 集成测试与直读结论，**未经现场实测**。

## 4. 测试（DoD f）

新增 `tests/daemon/p1-57-alias-bypass-fix.test.ts`（16 例）：

- F1：P157-F1-1 九项标准形状通过；F1-2 alias 匹配形状不符（B7）→ `shape_mismatch`；F1-3 追加 `--exit 0`（B5）→ 不通过；F1-4 要求形状而缺形状 → fail-closed，不要求时 J.28 语义不变；F1-5 同 alias 多条任一不符即不通过；F1-6 形状只比 executable + args。
- F2：F2-1 同名同形幂等保留 timeout；F2-2 再注入幂等（SEALED_SPEC / B1 不回归）；F2-3 同名异形（任意命令 / `--exit 0`）覆盖并记录，不传回调也覆盖；F2-4 重复条目只留一条、非底线命令顺序不变；F2-5 集成：直签合同挂伪造底线命令 → 执行期覆盖、伪造命令未执行、summary 记录覆盖、九项各一条标准结果。
- F3：F3-1 真实 CLI `--exit 0` 输出 → `forced` 不通过且 CLI 仍退出 0；F3-2 `--exit 3` 通道照旧；F3-3 非 JSON stdout 不误判。
- B8：B8-1 标注函数；B8-2 集成：零底线合同仍 PASSED / can_merge、summary 含豁免标注、Evidence 结果键集合不变。

既有 `tests/unit/baseline-gates.test.ts`、`tests/daemon/orchestrator.test.ts` 未改；readonly 对照 `tests/unit/scope-plan.test.ts`、`tests/unit/test-obligations.test.ts` 未改。

### 4.1 本地验证结果（同一沙箱，PR 与干净 main 顺序跑、不并行）

| 项                                                                                                | 结果                                                                                  |
| :------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------ |
| 专项 `tests/daemon/p1-57-alias-bypass-fix.test.ts`                                                | 16/16                                                                                 |
| 相关回归（`baseline-gates` / `orchestrator` / `scope-plan` / `test-obligations` / `j59` / `j62`） | 81/81（含本卡前置修正后复跑 `baseline-gates` 16/16）                                  |
| `npx tsc --noEmit`                                                                                | 通过                                                                                  |
| `npx eslint .`                                                                                    | 0 error / 23 warnings，与 main `ccc32f1b` 一致；改动文件 warning 数与 main 同文件一致 |
| `npm run check:docs`                                                                              | error 0 / warn 304；main 302，多出 2 条为卡面声明新建的报告与测试文件已存在的提示     |
| `tests/unit/docs-check.test.ts`                                                                   | 34/34                                                                                 |
| 全量 `npx vitest run`                                                                             | PR 3903 passed / 5 failed / 35 skipped；干净 main 3885 passed / 7 failed / 35 skipped |

全量逐条比对：PR 5 例失败全部在 main 基线失败集合内（`approve-acknowledge-dirty`、`baseline-c14`、`baseline-c14d`、`write-protection`、`task-h6-dirty-guidance`，root 环境存量），**0 新增**；main 独有 2 例为性能计时门禁（`RadarGraph.perf`、`pre-merge-fingerprint-fallback`），属负载波动，不作为 PR 通过证据。PR 总数比 main 多 16 例，即本卡新增用例。

## 5. 与真实检查层的关系（Q3）

本卡解决「聚合判定是否确认跑的是标准检查体」；真实检查层（P1.54 建议 A/B/C 未选定、Baseline Gate 建议 A O2+O4 待本卡后定）解决「检查体是否验证当前合同」。两者正交，不并入。当前标准检查体默认仍为自检层（SELF_TEST），P1.57 不改变「自检通过 ≠ 当前合同已验证」的口径。

## 6. 停工点核对

- 需改 readonly：**否**（`scope-plan-builder.ts` / `evidence-signer.ts` / `contract-routes.ts` / `evidence.schema.ts` / 两个 readonly 测试 / 四份台账原文零 diff）。
- 需改 Evidence schema：**否**。
- 需跑实测：**否**。
- 改变 G1 / N-⑩ 以外合并判定：底线命令合同的判定收紧（形状不符 / FORCED 不再通过），属本卡 DoD 本身；零底线 / 零命令语义未变。
- 与既有台账冲突：**未发现**。

## 7. ledger 补记

按 P1.56 先例，施工 PR 只落产品代码、测试与本报告；ledger `README.md`「Baseline Gate 三层语义拆分」行补记留给完工回写 PR（预占 P-489，当场实读行号），**不核销**。
