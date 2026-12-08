# TASK-P1.69：F4 残余零底线豁免封堵（D-A + 附加 D-C）专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4ff  
> **基线 main**：`6855cc9cba2a660e4ce4172ab243ee57a279f14c`（[#698](https://github.com/he18718143986-design/IDE/pull/698) / P-522）  
> **施工分支**：`feat/p1-69-f4-baseline-exemption-closure`  
> **口径红线**：**封堵落地 ≠ F4 残余核销**（核销另评估）；**不算独立验收**；不升格独立证据；不读 `.stagent/`、不读取 / 拷贝 / 打印任何真实凭据值与名称。

## 1. 实现要点与行号（开工实读 main `6855cc9c` → 施工后）

| 锚点                              | 开工前（main）                      | 施工后                                                                              | 变更           |
| --------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------- | -------------- |
| 注入条件                          | L1287–1305 仅 `isBaselineGateAlias` | L1287–1314：另加 `effectiveCreationMode === "LEGACY_DIRECT" && commands.length > 0` | **D-A**        |
| `baselineRequired`                | L1611–1613                          | L1616–1618（语义未改，仍看底线 alias）                                              | 行号漂移       |
| 真实层分支                        | L1633–1638 `if (baselineRequired)`  | L1638–1645；注释改为 D-A 后 LEGACY_DIRECT 注入后进真实层                            | 注释 / **D-A** |
| `evaluateBaselineRealChecks` 调用 | L1660                               | L1667                                                                               | 行号漂移       |
| `baselineBlocked`                 | L1725                               | L1734–1741：并入 D-C `reservedAliasTakenOutsideBaseline`                            | **D-C**        |

**D-A**：仅 `LEGACY_DIRECT`（含缺 `creation_mode`）且命令非空时注入九条底线；零命令不注入（G1 / N-⑩）；`SEALED_SPEC` / `FAST_PATH` 不在注入条件新增分支。

**D-C**：非底线合同（`!baselineRequired`）若子进程结果占用 `BASELINE_REAL_CHECK_SYNTHETIC_ALIAS`（`baseline-real-check`），`baselineBlocked` 为真 → fail-closed。不改 `baseline-gates.ts`。

## 2. 三处豁免断言改写前后对照

| 用例              | 改写前                                                    | 改写后（D-A）                                                                                                                                        |
| ----------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `p1-57` P157-B8-2 | 零底线 PASSED / can_merge；summary 含豁免标注；结果条数 1 | LEGACY_DIRECT 零底线注入底线并进真实层；summary **不含**豁免标注；有合成条目与九条底线 alias；装测试内存库后 PASSED；Evidence 键集合仍无命令形状字段 |
| `p1-58` P158-I5   | 无合成条目、条数 1、summary 只写豁免                      | 有合成条目、条数 > 1、summary 含「已登记 n/9 项真实」、**不含**豁免标注；`initRepo(false)` 避免知识库项阻断                                          |
| `p1-63` P163-I6   | 无合成条目、PASSED（不进真实层）                          | 有合成条目；无活跃库 → 凭据项 BLOCKED；status ≠ PASSED；summary 含 `no_active_vault`                                                                 |

## 3. 18 夹具改写清单

限定方式：夹具合同构造加 `creation_mode: "SEALED_SPEC"`；**断言 / `expect` 零 diff**（25 处 parse 注入）。

1. `tests/daemon/ai-worker.test.ts`（2）
2. `tests/daemon/chaos-concurrency.test.ts`（2）
3. `tests/daemon/chaos-crash-recovery.test.ts`（1）
4. `tests/daemon/chaos-output-bomb.test.ts`（1）
5. `tests/daemon/chaos-toctou.test.ts`（1）
6. `tests/daemon/merger-d2b-gates.test.ts`（2）
7. `tests/daemon/merger.test.ts`（2）
8. `tests/daemon/orchestrator.test.ts`（3）
9. `tests/daemon/p0-1-evidence-merge-fail-closed.test.ts`（1）
10. `tests/daemon/p0-15-evidence-trust-root.test.ts`（1）
11. `tests/daemon/p0-2-pre-merge-branch-audit.test.ts`（1）
12. `tests/daemon/p0-3a-container-wiring-and-witness.test.ts`（1）
13. `tests/daemon/p1-10-persistence-production-wiring.test.ts`（1）
14. `tests/daemon/w4-orchestrator-guards.test.ts`（1）
15. `tests/e2e/circuit-breaker.spec.ts`（1）
16. `tests/integration/p1-evidence-signature-gate.test.ts`（1）
17. `tests/integration/playtest-gate-execution.test.ts`（2）
18. `tests/unit/untracked-scope-guard.test.ts`（1）

writable 包（18 夹具 + 3 豁免 + 新测）本地重跑：除偶发 `chaos-crash-recovery`「锁清理保守性」抖动外全绿；该抖动 3 次单测重跑均通过，非本卡回归。

## 4. 新增测试

文件：`tests/daemon/p1-69-zero-baseline-exemption-closure.test.ts`（6 例，全过）

| 用例      | 覆盖                                                  |
| --------- | ----------------------------------------------------- |
| P169-DA-1 | 缺 `creation_mode` 零底线 → 注入 + 真实层、无豁免标注 |
| P169-DA-2 | 显式 `LEGACY_DIRECT` 同 D-A                           |
| P169-DA-3 | `SEALED_SPEC` 带底线 → 正常真实层                     |
| P169-DA-4 | 零命令 LEGACY_DIRECT → 仍 BLOCKED，不注入             |
| P169-DA-5 | 既有底线合同不回归                                    |
| P169-DC-1 | `SEALED_SPEC` 非底线占用保留别名 → 非 PASSED          |

## 5. 本地全量比对（顺序：干净 main → 本分支）

### 5.1 首轮（p0-4 未改写，已停工）

| 面                   | 结果                 |
| -------------------- | -------------------- |
| 基线 main `6855cc9c` | passed=4033 failed=5 |
| 本分支               | passed=4037 failed=7 |
| 分支独有失败         | 2（P04-I4 / P04-I6） |

### 5.2 续工后（p0-4 I4/I6 已改写）

| 面                   | 结果                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| 基线 main `6855cc9c` | passed=4033 failed=5（存量：`create-empty-project-api` / `ws-security` / `git-cwd-isolation`×3） |
| 本分支               | passed=4039 failed=5                                                                             |
| **分支独有失败**     | **0**                                                                                            |

两边共有失败文件与基线一致；基线独有失败：0。

## 6. `p0-4` 命中与处置记录（Tina 拍板：扩 writable · 仅 P04-I4 / P04-I6）

### 6.1 命中（施工首轮）

- D-A 落地后分支独有失败仅 P04-I4 / P04-I6：`verdict.status` 期望 `PASSED`、实得 `FAILED`（`UNSAFE_EXECUTION` / `no_active_vault`）。
- 证据面：九条底线 alias + `baseline-real-check` 已出现；`test_integrity` 豁免 / 仅新增测试字段仍正确——失败点在真实层凭据项无活跃库，而非 test-integrity 门禁被绕过。
- 试 A（整夹具 SEALED_SPEC）/ 试 B（显式底线 alias）均无法在不弱化前提下转绿 → 首轮按停工点报审。

### 6.2 拍板处置

- **扩 writable**：`tests/daemon/p0-4-test-integrity-fail-closed.test.ts` 进 P1.69 writable，**仅**改写 P04-I4 / P04-I6。
- `admitLegacyDirectThenApprove` 及其它用例（含 I1–I3 / I5 / P013 / P014）**不动**；准入仍断言 `NEEDS_APPROVAL`。

### 6.3 改写前后对照

| 用例   | 改写前断言                                                                                | 改写后断言                                                                                                                                                         |
| ------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P04-I4 | `status=PASSED` / `can_merge` / `ti.exemption=true` / `baseline_rerun_passed=true`        | 保留上述正路径；**新增** D-A：九条底线 alias 均在结果中、含 `baseline-real-check`、summary **不含**零底线豁免标注；用例内装测试内存库（固定样本）使真实层可 PASSED |
| P04-I6 | `status=PASSED` / `can_merge` / 未改既有测试 / `added_tests=[b.test.js]` / 未触发基线重跑 | 同上：保留 test-integrity 正路径 + D-A 注入/真实层断言 + 测试内存库                                                                                                |

### 6.4 fail-closed 保持论证

- **负向用例未改**：P04-I1 / I2 / I3（回归 / 删除 / 不可用 → BLOCKED/FAILED）与 P013 / P014 merger 拦截仍全过，证明 test-integrity fail-closed 未静默放行。
- **正路径未降级**：I4 豁免留痕、I6 仅新增测试零阻断在 D-A + 真实层可过环境下仍要求 `PASSED` / `can_merge=true`，未改成接受 FAILED。
- **准入未绕过**：两例仍走 `admitLegacyDirectThenApprove`（`NEEDS_APPROVAL` → 显式批准），未改 `creation_mode` 为 SEALED_SPEC。
- **重跑**：`p0-4` 全文件 **10/10 通过**。

## 7. 范围核对

- **writable 内**：`orchestrator.ts` 限定段、3 豁免断言、18 夹具、`p0-4`（仅 I4/I6）、新测、本报告、台账同步；**P-522 后追加** 4 文件仅抬 timeout。
- **readonly 零产品逻辑 diff**：`baseline-gates.ts` / `server.ts` / schema / merger / `vitest.config.ts` 等未改。
- **未改**：F4 挂账核销、独立验收口径、凭据真实值。

## 8. CI timeout 与慢速套件拆分（Tina 拍板）

| 文件                                                 | 改动                                                                                                 | 断言                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------- |
| `tests/e2e/happy-path.spec.ts`                       | L13–15：注释 + `prettier-ignore` + describe `{ timeout: 120_000 }`                                   | 零 diff                     |
| `tests/integration/contract-api.test.ts`             | L13–14：注释 + describe `{ timeout: 120_000 }`                                                       | 零 diff                     |
| `tests/integration/merge-decision-d4.test.ts`        | L23–25：注释 + `prettier-ignore` + describe `{ timeout: 120_000 }`                                   | 零 diff                     |
| `tests/unit/task-c15b-rework-live-path.test.ts`      | L58–59 / L127–128：两处 describe `{ timeout: 120_000 }`；慢例自默认 Unit 文件移出                    | 零 diff                     |
| `tests/unit/task-c15b-rework-live-path.slow.test.ts` | 新增独立慢速文件；L74–107 为逐字搬迁的慢例；suite `{ timeout: 600_000 }`                             | 零 diff                     |
| `vitest.config.ts`                                   | node project `exclude` 追加 `**/*.slow.test.ts`                                                      | 默认 Unit 少 1 例，如实记录 |
| `.github/workflows/ci.yml`                           | Unit job 改跑 `--project node --project dom`；新增 `Slow tests (${{ matrix.os }})`，单 worker + 600s | 慢速 job 失败同样挡合入     |

根因：D-A 真实层执行变长（本地 7–18s、CI >30s），非挂死。不选全局抬 `vitest.config.ts`。120s 后仅 c15b 3 轮返工 it 仍超时，300s 后 macOS 仍超时；因此把该例拆到独立慢速套件，默认 Unit 不再被其挤压，slow job 独立计时并同样挡合入。

## 9. 诚实口径

- 封堵实现已落代码与授权测试面；**F4 残余挂账不核销**。
- **不算独立验收**；不升格独立证据。
- `p0-4` 已按拍板扩 writable 并改写 I4/I6；本地全量比对 **分支独有失败 = 0**。
- 4 文件 timeout 已按拍板追加；c15b 慢例已拆入独立慢速套件；CI 全绿后方报合入授权。
