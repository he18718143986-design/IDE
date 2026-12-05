# P-452 · Windows CI #6 golden-slice `EXECUTING`→`AUDITED` 归因（只读深挖）

- **授权**：Tina t1644u / pt1644u — 评估型、先直读归因、**不动代码**；即使结论为测试问题也不在本 PR 修证；若需碰 readonly 另报扩权。
- **基线 main**：`7f10132833f00ecef8aac9b36c310ec1942e4ee5`（父 `72e8f87a845abbbef5f1dcfe3fe3349a47aa50dc` / #601；#602 P-451 完工回写已落）
- **编号**：本条 docs 流水 **P-452**（第 436 条 / 可见 `267.`）；**不立** `TASK-P1.41` 施工卡；**P-285 未占用、不改号**
- **诚实口径**：不宣称 Windows 真机验收；不升格独立证据（第七次仍是 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；不推翻 P-392；不宣称本条已修好 #6

---

## 1. 失败现场（当场复核）

| 项 | 值 |
|----|-----|
| 用例 | `tests/e2e/golden-slice.test.ts` › `TASK-L.6 黄金切片 E2E（一句需求 → 合入）` › 「一句需求 → 方案 → 确认开工 → 红绿施工 → 真预览 → 合入」 |
| 断言 | L549：`expect(executed.body.contract.lifecycle_state).toBe("AUDITED")` |
| 现象 | `AssertionError: expected 'EXECUTING' to be 'AUDITED'` |
| 前置 | L547–548：`POST /api/contracts/:id/execute` 返回 **HTTP 200** 后，响应体内 `lifecycle_state` 仍为 `EXECUTING` |

### 1.1 Windows CI 日志（live 拉）

| 来源 | run | Windows Unit job | head / 说明 | 汇总 |
|------|-----|------------------|-------------|------|
| TASK-P1.39 Batch B tip | `47456260133` | `145470425933` | `54f328bc…` | 1 failed / 3839 passed / 39 skipped |
| #601 施工 PR tip | `47465754741` | `145502045220` | `a20f32ee…` | 1 failed / 3853 passed / 39 skipped；断言栈 `golden-slice.test.ts:549` |
| #601 squash → main 推送 | `47501786920` | `145617276522` | `72e8f87a…` | Windows Unit **failure**（整 run success 因非必需）；仍 `expected 'EXECUTING' to be 'AUDITED'` @ L549 |
| #602 docs → main 推送 | `47503376969` | `145622185489` | `7f101328…` | 同上 1 failed / 3853 passed / 39 skipped |

**#602 docs-only 跳过单测 ≠ 本用例已绿。** 推 main 后的 Windows Unit 实跑仍失败，证明缺口未随 P1.40 / P-451 消失。

对照同 tip **ubuntu / macOS Unit = success**，且 ubuntu 日志可见本用例通过（例：run `47465754741` ubuntu 于约 38.9s 打勾「一句需求 → … → 合入」）。**Windows 独有。**

日志原文（#601 job `145502045220` 失败摘要）：

```
FAIL  tests/e2e/golden-slice.test.ts > TASK-L.6 … > 一句需求 → 方案 → 确认开工 → 红绿施工 → 真预览 → 合入
AssertionError: expected 'EXECUTING' to be 'AUDITED' // Object.is equality
Expected: "AUDITED"
Received: "EXECUTING"
 ❯ tests/e2e/golden-slice.test.ts:549:52
```

**CI 日志未打印** `evidence.verdict` / `verification_results[]` / 失败 alias / stderr。用例在 L549 先断言 lifecycle，失败即停，L550+ 的 verdict/aliases 断言未执行，故日志看不到是哪条验证命令未过。

---

## 2. 用例直读（等待策略）

源：`tests/e2e/golden-slice.test.ts`（main `7f101328…`）

| 步骤 | 行号 | 行为 |
|------|------|------|
| 登记原话 + journey | L350–367 | HTTP；`flushIntentCompilerForTest` |
| freeze + create | L391–429 | 合同创建后即 `lifecycle_state === "EXECUTING"`（L427） |
| 两段式 Worker | L485–514 | `orchestrator.runWorker` + **注入** `twoPhase.readObligationReport`（跳过真实义务命令物化） |
| 种植验收文件 | L516–534 | worktree 内写 `.stagent/records/obligation-report.json`、`test-baseline`、`test-candidate`（内容相同） |
| **execute** | L537–549 | **单次** `POST …/execute`；**无轮询、无超时重试、无二次读取** |
| 期望 AUDITED | L549 | 直接读 **本次响应体** 的 `contract.lifecycle_state` |

结论：**不是「等待不足 / 轮询不适配」类测试问题。** 推进结果以 execute 同步返回值为准；收到 200 + `EXECUTING` 表示产品已跑完 `execute` 并选定下一态为 `EXECUTING`，而非「断言时尚未推进」。

---

## 3. 产品链路直读（`EXECUTING`→`AUDITED`）

### 3.1 HTTP

`daemon/http/contract-routes.ts` L1094–1118：`POST …/execute` → `orchestrator.execute`；成功路径 **恒 200** 返回 `{ contract, evidence, … }`（不论最终 lifecycle 是否 `AUDITED`）。故「200 + EXECUTING」符合实现，不代表 HTTP 层异常。

### 3.2 Orchestrator

`daemon/pipeline/orchestrator.ts`：

| 环节 | 行号 | 说明 |
|------|------|------|
| 入口锁 | L1082–1085 | `withContractLock` → `executeInternal` |
| 前置态 | L1101–1108 | 必须已是 `EXECUTING` |
| 进入验证 | L1129 | `transition → VERIFYING` |
| 提交 worktree | L1149 | `commitWorktree`（Evidence 对齐真实任务提交） |
| 跑验证命令 | L1157–1255 | 经 gateway `stagent_exec_command`；`passed: !res.isError` |
| `allPassed` | L1437–1440 | 非空结果且 **每条** `passed` 且未 `baselineBlocked` |
| **下一态** | L1582–1598 | `allPassed ? "AUDITED" : (tripped\|\|escalated\|\|zeroCommands → PENDING_RESUME) : "EXECUTING"` |

因此：**响应为 `EXECUTING` ⇒ 本轮 `allPassed === false`（且未走熔断/零命令挂起分支）。** 状态机按设计回到 `EXECUTING`；「迁移没发生」不成立——发生了，只是未升到 `AUDITED`。

同 Windows job 内大量其它用例可进入 `AUDITED`（例：闭环 / 验证通过进 AUDITED 等打勾），说明 **通用 `execute→AUDITED` 路径在 Windows 上并非整体瘫痪**；缺口集中在本黄金切片装配的验证集。

### 3.3 本用例验证命令从何而来

`daemon/supervisor/scope-plan-builder.ts` L765–804 为自动验收追加：

1. **`obligation-tests`**：`obligationCommand` → vitest 时为 `executable: "npx"`, `args: ["vitest","run","--reporter=json", …]`（`src/lib/verification/obligations.ts` L130–134）
2. **`check-obligations`**：`stagent check obligations --report .stagent/records/obligation-report.json`
3. **`check-test-integrity`**：`stagent check test-integrity --base/--candidate …`

Worker 阶段因测试注入 `readObligationReport`，**不会**走真实 `npx vitest` 物化（`orchestrator.ts` materializeObligationReport 可被跳过）；**首次**经 gateway 跑 `obligation-tests` 发生在 **execute**。`stagent` 裸名在 gateway 内解析到 Daemon 入口（`gateway.ts` ~L1922–1947）；`npx` **无** Windows `npx.cmd` 改写（`command-runner.ts` L454–457 固定 `shell: false`）。P1.39 已挂账同类 **`npm.cmd` + `shell:false` → spawn EINVAL**（产品面 #8–#11），与 `npx` 同属进程孵化风险，但 **本卡 CI 日志未检出 EINVAL 原文**，不得升格为已证实根因。

### 3.4 Evidence / AUDITED 依赖

- Evidence 在 `writeEvidence`（调用于 L1511+）落盘；`can_merge` 另经 `deriveCanMerge` / 控制档位校正。
- **lifecycle → AUDITED 只看 `allPassed`**（L1582–1584），不直接看 `can_merge`。
- `assertCandidateScope` 失败会写 BLOCKED Evidence、转 `EXECUTING` 并 **throw**（L2543–2570）→ HTTP 应走错误分支而非 200。本失败为 **200**，故 **不像** PRE/POST 范围守卫抛错路径；更符合「验证命令有未通过项、execute 正常收尾」。

---

## 4. 归因结论（三选一）

### **仍无法定性**

| 已能排除 / 已证实 | 仍缺证据 |
|------------------|----------|
| ❌ 等待/轮询不足（单次同步读响应；非超时竞态） | 失败的 **command alias**（obligation-tests / check-obligations / check-test-integrity / 其它底线） |
| ✅ execute 已跑完并选 `EXECUTING`（`allPassed=false`） | `evidence.verdict.status/reason`、各命令 `exitCode`/`stderr` |
| ✅ Windows 独有；ubuntu/mac 同 tip 通过 | Windows 真机或 CI 复现时的完整 Evidence 响应 |
| ✅ 其它 Windows 用例可进 AUDITED | 证实或证伪 `npx`+`shell:false` spawn、CRLF、路径、义务报告种植等假说 |
| ❌ 不能声称「迁移根本没发生」 | — |
| ❌ 不能在无 alias 证据下单挂「产品缺陷=orchestrator 状态机坏了」或「测试问题=等待」 | — |

**维持 ledger 挂账（未定性）**；本 PR **只**把深挖结论与日志锚点写回，**不核销**、不宣称已修复。

---

## 5. 建议下一步（待 Tina 点名；本 PR 不施工）

1. **诊断向（优先、可只改测试）**：在 L549 失败前（或 `expect` 的自定义消息）dump `executed.body.evidence`（verdict + `verification_results`）；再跑 Windows CI。属测试可观测性，**仍不是对本根因的修证授权**。
2. **若 dump 显示 `npx`/spawn EINVAL**：产品侧候选只读文件（施工需另扩权，本 PR **未改**）：
   - `src/lib/verification/obligations.ts`（`obligationCommand` 的 `npx`）
   - `daemon/runner/command-runner.ts`（`shell: false` spawn；或 win32 可执行名解析）
   - `daemon/mcp/gateway.ts`（`stagent_exec_command` / 解析顺序）
   - 视需要：`daemon/pipeline/orchestrator.ts`（execute 验证循环；**readonly，需扩权**）
3. **若 dump 显示某 check-\* 失败**：沿对应 CLI / 报告种植路径继续只读归因，再报 writable。
4. **Windows 真机复现**：当前无；不宣称真机验收。

---

## 6. 状态维持（照抄授权）

合同 `MERGED` 口径；第七次独立证据仍为 P1.31；第六次 P-427；不推翻 P-392；CI.2 Hold（P-245）；活发送/§3.3/D.1e/S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工；#344 不动；SDK 剩余面挂账；本线无 active 施工卡；不立 TASK-P1.41。
