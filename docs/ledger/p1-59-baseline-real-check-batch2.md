# TASK-P1.59 底线真实检查层第二批：回滚三项 + 主线回归登记（施工）

> **性质**：施工型专项报告，随施工 PR 提交。按卡 §3.4ev（含 P-495 修卡注记，Tina 拍板「选 A」）施工。
> **基线**：official main `17131ff9c4c6e60be2d65beb52143cabb6672859`（#663 / P-495 合入后）。下文行号均为本施工分支直读。
> **WIP 说明**：远端 `wip/p1-59-rollback-mainline`（`15adedf5`）只含停工报审稿；原 `/mnt/scratchpad/p159/` 探针补丁所在沙箱已回收、**未恢复、不沿用**。本报告数字均为本沙箱从新 main 施工后重跑所得。
> **明确排除**：不做凭据项（P1.60 已评估，施工卡待五件前置事项）；不施工三份主线回归清单对齐（只记录，§4）；不改 Evidence schema、不改 readonly（release-manager.ts / release.ts / targets-store.ts / merger.ts / evidence-signer / contract-routes / scope-plan-builder / bin/stagent.ts 零改动，仅 import 既有导出）；不伪造门禁时刻本合同发布记录可达性；不宣称独立验收已建立；不升格独立证据（第七次口径不变，不推翻 P-392，第六次仍 P-427）；不提前核销 ledger README L173（完工回写处理）。
> **实测口径**：未跑真机实测、未真调供应商；结论以单元 / 集成测试与直读为据，不等于现场实测复现。

操作者：由我执行。

---

## 1. 登记切换（P159-P3 / P159-P5）

`daemon/guard/baseline-gates.ts`：

| 符号                                                            | 行          | 变化                                                                                                                                     |
| :-------------------------------------------------------------- | :---------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `REAL_CHECK_BASELINE_GATE_ALIASES`                              | L308        | 第一批四个 S 项 + 第二批 `baseline-rollback-auto` / `-manual` / `-no-live` / `baseline-path-mainline-regression`，共 8/9；凭据项仍未登记 |
| `NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES`                     | L325        | 知识库 + 第二批四项（P1.55 条件 ③）；safety×3 与 exit-codes 仍永不允许不适用（单测钉死）                                                 |
| `BASELINE_ROLLBACK_NA_RULE_ID` / `BASELINE_MAINLINE_NA_RULE_ID` | L343 / L346 | `NA-RB-1` / `NA-ML-1`                                                                                                                    |

只升不降：九条自检子进程照常注入、执行、进 `evaluateBaselineGateResults`；CLI `--layer real` 对第二批同样一律 BLOCKED（batch2 测试钉死）。

## 2. 回滚三项：R-γ 决定适用 + R-β 机制回归须真跑（P159-P1）

- **发布面**（`BASELINE_ROLLBACK_RELEASE_SURFACE` L353）：`daemon/release/**`（含 release-manager.ts L608 部署失败恢复 / L881 探活失败回滚 / L1005 `rollback()`）、`src/lib/release/**`（发布记录与状态机）、`RELEASE_TARGETS_REL`（readonly `targets-store.ts` 既有导出，即 `.stagent/release-targets.json`）。`x/**` 按目录前缀匹配，`daemon/release-notes/…`、`src/lib/releases.ts` 等相近路径不命中。
- **候选 diff**（orchestrator L1644 起）：`base_branch` 解析 SHA → `collectRangeFactsForEvidence(base..candidate)`（与 Evidence `scope_audit.files_changed` 同源）∪ 验证后工作树改动。任一 SHA 解析失败或 diff 读不到 → `paths: null` → **BLOCKED**（`diff_unreadable`），不降级为不适用。
- **判定**（`makeRollbackEvaluator` L685）：diff ∩ 发布面为空 → `GATE_NOT_APPLICABLE`（`NA-RB-1`，basis `{hits:0, n, base}` 可凭 base / task SHA 重算）；命中 → 须有本合同子进程以 `npx vitest run … <登记回归文件>` 形态跑过且全部通过 → `GATE_PASSED`；未跑 → `rollback_regression_not_run`；失败 → `rollback_regression_failed`；登记回归文件本身出现在 diff → `rollback_regression_modified`（防改回归自证）。别名冒充、非 `vitest run`、跑别的文件、缺命令形状一律不算跑过。
- **登记回归文件**（`BASELINE_ROLLBACK_REGRESSION_FILES` L364）：auto → `tests/integration/release-local-process.test.ts`（RO-02 / RO-03 / 部署失败恢复）；manual / no-live → `tests/daemon/p1-59-baseline-real-check-batch2.test.ts`（Tina 已批准放卡号测试）。本卡在该文件内补了全仓此前缺失的 `ReleaseManager.rollback()` 与 `E_RELEASE_NO_PREVIOUS` 回归：v1→v2 后手动回滚以 v1 `commit_sha` 新建发布并 LIVE；仅一个 LIVE / 首发 FAILED 时回滚抛 `E_RELEASE_NO_PREVIOUS` 且不新建发布记录。
- **发布记录 / trailer 的消费方式**：门禁时刻本合同尚未合并、结构上不存在其发布记录；本检查**不读取、不伪造**其可达性，basis 如实写 `rec: "none_at_gate"`。`src/lib/release/release.ts` 记录模型与 `merger.ts` L744 `Stagent-Contract-ID` trailer（release-manager.ts L177 据此回填 `contract_ids`）由登记回归在候选代码上真跑覆盖（manual 用例提交信息带 trailer），而不是在门禁时刻旁路读取。

## 3. 主线回归 M-α（P159-P2）

- **Stagent 仓判定**（`readMainlineMarkersFact`，orchestrator L304）：base **或** candidate 提交内 `git ls-tree` 同时列出 `scripts/mainline-regression.mjs` 与 `daemon/pipeline/mainline-regression.ts` → present（取 base 防删标识逃逸，测试钉死）；两提交均确认不同时存在 → absent；无 present 且任一 SHA 非法 / 读不到 → unreadable。
- **判定**（`realCheckMainlineRegression` L745）：absent → `GATE_NOT_APPLICABLE`（`NA-ML-1`）；unreadable → BLOCKED；present 时须有本合同子进程以 `node scripts/mainline-regression.mjs`（恰一个参数）或 `npm run test:mainline` 跑过且通过；未跑 / 失败 → GATE_FAILED；入口 `.mjs`（npm 形态另加 `package.json`）在 diff 中 → `mainline_entry_modified`；present 但 diff 读不到 → BLOCKED。
- **对齐口径**：只消费 `.mjs` 入口实际执行，不依赖三清单对齐；basis 一律 `alignment: "pending"`。

## 4. 主线回归三清单漂移（只记录，不施工）

TS 指纹 8 项 / `.mjs` 指纹 9 项（多 `tests/e2e/golden-slice.test.ts`）/ `.mjs` 实跑 6 文件——与 P-485 及停工报审稿一致，本卡未改动三处任一；对齐评估卡仍为候选未立。

## 5. O4 合成条目（P159-P4）

沿用 `baseline-real-check`、`subprocess:false`，不改 `zeroCommands`、不放宽 F1、不改 status / reasonCode 优先级。新增命令形状透传：`subprocessResults` 增可选 `executable` / `args`，取自真实网关子进程条目（P159-I3 集成钉死）。`formatBaselineRealCheckOutput`（L899）超长分级：先丢 `GATE_PASSED` 项 basis、保留不适用 / 失败项 basis，再不行全丢；单行 ≤ 1800 字符。

## 6. 影响面（只升不降，需知会）

登记生效后：所有带底线命令、且 base 或 candidate 含两标识文件的合同（即 Stagent 自身仓），须自带主线回归命令；触及发布面的合同须自带登记回滚回归命令；否则真实层 GATE_FAILED、`can_merge=false`。`scope-plan-builder.ts` 为 readonly，本卡不做自动注入；非 Stagent 仓且未触及发布面的合同四项均为不适用、不受影响。现场 Daemon 与试玩目录未触碰。

## 7. P-495 修卡范围自查（P159-P6）

`tests/daemon/p1-58-baseline-real-check-batch1.test.ts` 只改两类：

1. 8 处批次状态断言（R1 / R2 / R4 / NA ①②④⑥ / ③ / O4 `registered` / summary / I1）改为包含关系或下限；R2 与 ③ 顺带补钉「safety×3 与 exit-codes 不在白名单 / 永不 NA」（加强，非放宽）；
2. `cleanFacts` 夹具补 `candidateDiff` / `mainline` 字段（未触及发布面、非 Stagent 仓）。

反例与失败路径用例零删除、零弱化；p1-58 用例数不变。`tests/unit/baseline-gates.test.ts`（writable）登记表断言同样改为 ⊇。

## 8. 验证

见施工 PR 描述（测试命令、全量同沙箱比对与 CI 结论以 PR 为准）。
