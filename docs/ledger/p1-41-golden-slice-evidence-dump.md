# TASK-P1.41 · golden-slice 测试侧 Evidence dump 修证

> 基线 official main：`8b86b464ab159541ac886b2d8b391a6185ba98a8`（P-453 / #604；父 `5a79148b299b695b12ebbdfda189097b5a291de8` / #603）  
> 施工分支：`fix/p141-golden-slice-evidence-dump`  
> 操作者：由我执行  
> 日期：2026-12-05（Asia/Hong_Kong）  
> 口径：纯测试侧 dump；**不**改产品代码与状态机；**不**宣称 #6 已定性或已修好；**不**核销 ledger L162；dump 落地 ≠ #6 已定性。  
> 来源：P-452 归因报告 [`p1-41-golden-slice-audited-attribution.md`](./p1-41-golden-slice-audited-attribution.md)（**live 权威路径**；开单转述名未落盘，本卡不创建/不改名）。

## 0. 本 PR 范围

| 项 | 说明 |
| --- | --- |
| 施工 PR 写入 | `tests/e2e/golden-slice.test.ts`、本报告 |
| **不**写入（完工回写另出 docs PR） | `docs/ledger/README.md`、changelog、版本头、索引、active、completed |
| readonly 零 diff | `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `command-runner.ts` / `gateway.ts` / `scope-plan-builder.ts` / `obligations.ts` / 归因报告 / P1.39 报告 |

## 1. P141-P1 直读结论（基线 SHA `8b86b464…`）

源：`tests/e2e/golden-slice.test.ts`（修改前行号）。

### 1.1 断言顺序（修改前）

| 行号 | 行为 |
| --- | --- |
| L537–547 | 单次 `POST /api/contracts/:id/execute`；**无**轮询、**无**超时重试 |
| L548 | `expect(executed.status).toBe(200)` |
| L549 | `expect(executed.body.contract.lifecycle_state).toBe("AUDITED")` |
| L550–553 | `expect(executed.body.evidence.verdict).toMatchObject({ status: "PASSED", can_merge: true })` |
| L554–563 | 从 `verification_results` 取 alias，期望含 `obligation-tests` / `check-obligations` / `check-test-integrity` |
| L564–566 | 每条 `verification_results[].passed === true` |

**结论**：L549 先断言 lifecycle；失败即停时 L550+ 的 verdict / aliases 断言不可达 → CI 日志看不到归因字段（与 P-452 一致）。

### 1.2 execute 响应 shape（测试内泛型 + schema 实读）

测试内 `call<>` 泛型（修改前）已声明：

- `status`（HTTP，外层）
- `contract.lifecycle_state`
- `evidence.evidence_id`
- `evidence.verdict: { status, can_merge }`
- `evidence.verification_results?: Array<{ command_alias, passed }>`

`src/lib/evidence.schema.ts` 实读（只读，本 PR 零 diff）：

- `verdictSchema`（L142–153）：`status` / `can_merge` / `summary` / 可选 `reason_code` / 可选 `verification_retry_count`
- `verificationResultSchema`（L122–129）：`command_alias` / `exit_code` / `stdout_tail` / `stderr_tail` / `duration_ms` / `passed`

**Q3**：execute 响应 **有** `evidence.verdict` 字段（测试类型与 schema 均确认），**无需**另取来源、**未**扩大 writable。

### 1.3 已知事实（复核 P-452，不升格）

- L548 HTTP 200 已过时仍可能 `lifecycle_state='EXECUTING'` → 按状态机设计表示 `allPassed=false`
- 不是等待/轮询竞态（单次同步读响应）
- Windows 独有（ubuntu/mac Unit 同 tip 通过）
- **不得**在无 alias 证据下把 `npx`+`shell:false` 升格为已证实产品缺陷根因

## 2. P141-P2 修证（dump 放置与字段）

### 2.1 放置点

在 **HTTP 200 断言之后、lifecycle 断言之前**插入 dump（修改后：L558 `status` → L559–582 dump → L583 lifecycle）。

既有 expect **字符串与顺序未改**：仍为 status → lifecycle → verdict → aliases → each passed。

### 2.2 Q1–Q3（按卡面默认）

| Q | 默认 | 本 PR |
| --- | --- | --- |
| Q1 | `console.log` 序列化；不改既有 expect 消息 | ✅ 前缀 `[TASK-P1.41 evidence-dump]` + `JSON.stringify(...)`；未改任何 `expect(...)` 消息 |
| Q2 | 只加 dump；不改等待/轮询；不掩盖失败 | ✅ 无新增 wait/poll/retry；lifecycle 断言仍会在 `EXECUTING` 时失败 |
| Q3 | 无 verdict 字段需另取来源则报审 | ✅ 有 verdict；未扩 writable |

### 2.3 dump 字段

| 字段 | 说明 |
| --- | --- |
| `http_status` | 外层 HTTP status（与 L548 同源） |
| `lifecycle_state` | `contract.lifecycle_state`（缺省记 `null`） |
| `verdict` | 完整 `evidence.verdict` 对象；缺失时 `null` |
| `failed_aliases` | `verification_results` 中 `passed === false` 的 `command_alias` 列表 |
| `verification_results[]` | 每条含 `command_alias` / `passed` / `exit_code` / `duration_ms` / `stderr_tail` / `stdout_tail`（缺字段记 `null`） |

实现使用 optional chaining 与 `?? []` / `?? null`，**字段缺失不抛**，不掩盖后续断言失败。

类型注解仅放宽可选归因字段（`summary` / `reason_code` / `exit_code` 等），便于 dump 读取；**不改变** L583+ 既有断言语义。

## 3. P141-P3 回归说明（不改断言语义）

| 场景 | 期望 |
| --- | --- |
| 成功态（ubuntu/mac：`AUDITED`） | dump 先打印；随后 L583+ 既有断言路径不变，仍应通过 |
| 失败态（Windows #6：`EXECUTING`） | dump 先打印归因 JSON；随后 lifecycle 断言仍失败（与今日相同）；失败日志携带 verdict / failed_aliases |
| 掩盖风险 | dump 仅为 `console.log`，不 catch、不改 expect、不改返回值 → **不掩盖**真实失败 |

本施工 PR **未**新增测试文件（writable 不含新路径）。验证方式：代码审阅 + 分支 CI Unit 实跑；Windows 存量 #6 仍属挂账，本卡只加 dump **不修 #6**。

## 4. P141-P4 本报告

路径：`docs/ledger/p1-41-golden-slice-evidence-dump.md`（立卡阶段只定名、未预建；本施工阶段创建）。

## 5. P141-P5 ledger L162（当场实读 + 拟回写文案）

**当场实读** `docs/ledger/README.md` L162（基线 `8b86b464…`）：

> Windows CI #6 golden-slice 未定性（`TASK-P1.39` 转记 · P-449 / P-452 归因 / **`TASK-P1.41` · P-453**） | **转立卡注明、不提前核销（P-453）**：… **dump 落地 ≠ #6 已定性** … **不核销**本行。

**本施工 PR 不改 ledger。** 完工回写 docs PR 拟更新口径（仍 **不核销**）：

> …（P-453 立卡 → 施工 PR #N squash `…` 已落地测试侧 Evidence dump）… dump 已在 lifecycle 断言前打印 `evidence.verdict` / 失败 alias / `verification_results`；**dump 落地 ≠ #6 已定性**；需等下次 Windows CI 失败日志带出 Evidence 后再归因；**不核销**本行。

（具体 PR 号 / squash SHA 以合入后实读为准；回写时再填。）

## 6. writable / readonly 核对

| 路径 | 预期 |
| --- | --- |
| `tests/e2e/golden-slice.test.ts` | modify（dump + 类型可选字段放宽） |
| `docs/ledger/p1-41-golden-slice-evidence-dump.md` | create |
| 卡面所列 docs 回写路径 | **本 PR 不改** |
| 全部 readonly_paths | **零 diff** |

## 7. 停工点状态

| 停工条件 | 本 PR |
| --- | --- |
| 需动 writable 以外文件 | 未触发 |
| dump 需改 execute 响应结构 / schema | 未触发（只读响应字段） |
| 发现 #6 可归因到产品缺陷并动手修 | 未触发（本卡不加产品修） |
| 断言顺序调整影响其他用例 | 未触发（顺序未改，仅前插 dump） |

## 8. 明确排除（再确认）

- 不改产品代码与状态机
- 不宣称 #6 已定性 / 已修好
- 不核销 L162
- 不立其它候选（义务命令深挖、900s/tmpfs、DENY、OS 二层沙盒、Console、R23、CI.2、新卡）
- 不「修」存量 `check:docs` `[card-test-debt]` warn
- 不改 P-285 编号（未占用）
- 不宣称运行态隔离已完全验证、产品验收或端到端闭环已稳定；第七次独立证据仍为 P1.31（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`）；第六次仍为 P-427；不推翻 P-392

## 9. 本地/CI 验证记录

### 9.1 本地

工作树无 `node_modules`，未在本机跑完整 golden-slice e2e；依赖 CI Unit 实跑。

### 9.2 施工 tip CI（head `53611115b5b0a6dedcb79ae0d5632e3212fa63d2`）

| 项 | 值 |
| --- | --- |
| PR | [#605](https://github.com/he18718143986-design/IDE/pull/605) |
| run | `47508312756` |
| 时间 | 2026-12-05 **18:14:13–18:20:09** Asia/Hong_Kong |
| Detect | `decision: code=true (1 non-docs file(s))` → Unit **实跑**（非 docs-only 跳过） |
| Docs | 真跑 `check:docs` → **error 0 · warn 228**（卡头 126 张，含 TASK-P1.41）；未「修」存量 `[card-test-debt]` |
| Knowledge / Perf | SUCCESS |
| Lint ×3 / Typecheck ×3 | SUCCESS（实跑） |
| Unit ubuntu / macOS | SUCCESS（实跑）；macOS **0** 排队取消、**0** 重跑 |
| Unit Windows | job `145637626841` **FAILURE**：**1 failed / 3853 passed / 39 skipped**；仍仅 #6 golden-slice（修改后 L583 lifecycle） |
| Cursor Bugbot | NEUTRAL，不挡 |
| mergeable / mergeStateStatus | `MERGEABLE` / `UNSTABLE`（Windows Unit 存量失败） |

### 9.3 Windows 基线比对（0 新增失败）

| 来源 | Tests 汇总 | 失败用例 |
| --- | --- | --- |
| #602 → main `7f101328…` job `145622185489` | 1 failed / 3853 passed / 39 skipped | 仅 #6 `EXECUTING`≠`AUDITED` |
| #604 → main `8b86b464…` job `145634698999` | 1 failed / 3853 passed / 39 skipped | 同上 |
| 本 tip #605 job `145637626841` | 1 failed / 3853 passed / 39 skipped | 同上（断言行因 dump 前插变为 L583） |

**结论**：相对官方 main 基线 **0 新增失败**；Windows Unit 报 **UNSTABLE**（存量 #6）；本卡 **不修 #6**。

### 9.4 dump 观测（本卡交付验证；非正式归因定论）

Windows job `145637626841` 失败前 stdout 已打印：

```
[TASK-P1.41 evidence-dump] {
  "http_status": 200,
  "lifecycle_state": "EXECUTING",
  "verdict": {
    "status": "FAILED",
    "can_merge": false,
    "summary": "Verification failed (3 command(s))",
    "reason_code": "UNSAFE_EXECUTION",
    "verification_retry_count": 3
  },
  "failed_aliases": ["typecheck", "test", "obligation-tests"],
  "verification_results": [
    {"command_alias":"typecheck","passed":false,"exit_code":1,"stderr_tail":"spawn npm ENOENT", ...},
    {"command_alias":"test","passed":false,"exit_code":1,"stderr_tail":"spawn npm ENOENT", ...},
    {"command_alias":"obligation-tests","passed":false,"exit_code":1,"stderr_tail":"spawn npx ENOENT", ...},
    {"command_alias":"check-obligations","passed":true, ...},
    {"command_alias":"check-test-integrity","passed":true, ...},
    … baseline-safety / baseline-rollback / baseline-path* 均 passed …
  ]
}
```

**诚实口径**：dump 已兑现「下次失败自带归因字段」。上述 `spawn npm/npx ENOENT` 是 **dump 打出的观测**，可作后续产品侧义务命令/spawn 深挖的输入；**本卡不扩大 writable、不改产品、不宣称 #6 已正式定性/已修好、不核销 L162**。正式归因与是否立产品修证卡另待 Tina 点名。

