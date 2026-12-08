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

| 面                   | 结果                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| 基线 main `6855cc9c` | passed=4033 failed=5（存量：`create-empty-project-api` / `ws-security` / `git-cwd-isolation`×3） |
| 本分支               | passed=4037 failed=7                                                                             |
| **分支独有失败**     | **2**（仅 `p0-4`）                                                                               |

分支独有明细：

- `tests/daemon/p0-4-test-integrity-fail-closed.test.ts` › … › P04-I4: 合同显式声明 allow_baseline_test_mutation -> 豁免基线重跑阻断并留痕
- `tests/daemon/p0-4-test-integrity-fail-closed.test.ts` › … › P04-I6: Worker 仅新增测试与修改源码，未改动既有测试 -> 零阻断零回归放行

基线独有失败：0。

## 6. `p0-4` 命中与处置记录

- **拍板**：开工后命中即停工报审，不预先扩大 writable；`p0-4` 保持 readonly。
- **实况**：D-A 落地后 P04-I4 / P04-I6 变红（与修卡隔离核验一致）；其余 p0-4 用例仍过。
- **处置**：按停工点 **先推 WIP 再报审**；本报告记录命中，**不自行改写 `p0-4`、不弱化断言、不擅自扩 writable**。
- **待 Tina 定**：扩 writable 改夹具 / 调整断言语义 / 其它专项方案。

## 7. 范围核对

- **writable 内**：`orchestrator.ts` 限定段、3 豁免断言、18 夹具、新测、本报告。
- **readonly 零产品逻辑 diff**：`baseline-gates.ts` / `server.ts` / schema / merger 等未改。
- **未改**：F4 挂账核销、独立验收口径、凭据真实值。

## 8. 诚实口径

- 封堵实现已落代码与授权测试面；**F4 残余挂账不核销**。
- **不算独立验收**；不升格独立证据。
- 施工因 `p0-4` 命中停工点，**未宣称施工完成 / 未报合入授权**；待 `p0-4` 处置拍板后续工。
