# TASK-P1.73 专项报告：P0 安全路径闭环（Nonce 顺序 + Scope Digest + PASSED 负向 + 子进程边界 + TOCTOU）

> **报告元信息**
>
> - **任务**：[`TASK-P1.73`](../specs/development-tasks-active.md#task-p1.73)（估算 L · P0 · 施工型 · 立卡 P-530 / [#709](https://github.com/he18718143986-design/IDE/pull/709) → main `6b3a5a05`）
> - **基线**：official main `6b3a5a058eb80817d13b8ef416e5c52eaa49659c`
> - **操作者**：由我执行（Tina 点名开工）
> - **时间**：2026-12-10 Asia/Hong_Kong
> - **诚实口径**：**修复落地 ≠ 安全认证**；不算独立验收；不升格独立证据（第七次仍 `contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；第六次仍 P-427；不推翻 P-392）；不核销任何挂账；未读凭据。

---

## 0. 结论摘要

| DoD | 结论 |
| :--- | :--- |
| (a) Nonce 消费顺序 | **已修复**：前置校验 `consumeNonce: false`（`merger.ts` L1091–1101）；锁内原子消费（L1225–1237）。测试 3/3。 |
| (b) Scope Digest | **已修复**：`assertExecTokenForWrite` 必传 `writable_paths` 并比对 digest（`exec-token.ts` L226–267）；gateway L443–448 传入。测试 3/3。 |
| (c) PASSED 负向 | **已覆盖**：零命令/ENOENT/非零/超时/拦截五路径 → `deriveCanMerge` 不得 true。测试 5/5。 |
| (d) 子进程边界 | **已实测**：普通子进程可写 Scope 外哨兵文件 → **架构缺口待拍板**（强制容器 vs 文档声明边界）。本卡不定方向。 |
| (e) TOCTOU | **已实测**：`resolveSafeWorktreePath`→`writeFile` **窗口存在**；本机尽力复现结果见 §5。 |

---

## 1. DoD-(a) Nonce 消费顺序

### 1.1 调整前（main `6b3a5a05` 实读）

- `mergeInternal` 在签名门禁之前调用 `assertEvidenceControlAndRevision(..., { consumeNonce: Boolean(nonce) })`（原 L1091–1099）。
- 其后才是 `assertEvidenceSignatureGate`（原 L1124）、Scope/指纹/候选提交，以及 `withTargetBranchLock`。
- **问题**：签名/Scope 等失败时 Nonce 可能已被消费，合法重试被误伤；亦放大重放窗口语义混乱。

### 1.2 调整后

| 步骤 | 位置 | 行为 |
| :--- | :--- | :--- |
| 非破坏性校验 | `merger.ts` L1091–1101 | `consumeNonce: false`：控制模式/版本/见证/Nonce 格式与绑定仍核，**不消费** |
| 签名 / Scope / 指纹 / 候选提交 / 已合并检查 | L1103–L1205 一带 | 失败则抛错返回，Nonce 仍可用 |
| 锁内基线重核 | `withTargetBranchLock` 内 | `assertMainTreeClean` / `assertTargetBranchNotAdvanced` |
| **原子消费** | L1225–1237 | 仅当仍有 `sandbox_witness.nonce` 时 `consumeNonce: true` |
| squash merge | 其后 | 消费成功后才进入 Git 写路径 |

### 1.3 测试对照

| 用例 | 结果 |
| :--- | :--- |
| P173-A1 校验失败（错误 revision）不消耗，随后仍可消费 | PASS |
| P173-A2 重放同一 Nonce 被拒 | PASS |
| P173-A3 绑定错配（consumeNonce=false）不消耗 | PASS |

文件：`tests/daemon/p1-73-nonce-consume-order.test.ts`

---

## 2. DoD-(b) Scope Digest

### 2.1 落点

- `daemon/core/exec-token.ts` L226–267：`assertExecTokenForWrite` 新增必填 `writable_paths`，用 `digestWritableScope` 与 `claims.writable_scope_digest` 做 timing-safe 比对；不一致抛 `E_EXEC_TOKEN_MISMATCH`。
- `daemon/mcp/gateway.ts` L443–448：`assertExecTokenOrDeny` 传入 `this.effectiveWriteScope().writable_paths`。

### 2.2 测试对照

| 用例 | 结果 |
| :--- | :--- |
| P173-B1 一致放行 | PASS |
| P173-B2 Scope 变更拒写 | PASS |
| P173-B3 Gateway 路径拒写且文件未落盘 | PASS |

文件：`tests/daemon/p1-73-exec-token-scope-digest.test.ts`

---

## 3. DoD-(c) PASSED 负向

| 路径 | 编排侧语义（readonly 直读） | 本测断言 |
| :--- | :--- | :--- |
| 零命令 | `zeroCommands` → `status=BLOCKED`（G1/N-⑩） | `deriveCanMerge(BLOCKED)=false` |
| ENOENT | 子进程缺失 → `passed:false` → `FAILED` | `deriveCanMerge(FAILED)=false` |
| 非零退出 | 同上 | 同上 |
| 超时 | `timedOut` → 非 PASSED | `FAILED`/`BLOCKED` → false |
| 拦截 | `interceptorBlocked` → `BLOCKED` + 常降 `UNCONTROLLED_EXTERNAL` | 不受控/BLOCKED → false |

文件：`tests/daemon/p1-73-passed-negative.test.ts`（5/5）

未改 `orchestrator.ts` / `baseline-gates.ts` / Evidence 既有字段。

---

## 4. DoD-(d) 子进程边界哨兵

- **方法**：在 Scope 内 `cwd` 启动普通 Node 子进程，向 Scope 外哨兵路径 `writeFileSync`。
- **结果**：**可越界写入成功**。
- **结论标号**：`ARCHITECTURE_GAP_PENDING_DECISION`——普通子进程无 OS 级 Scope 强制隔离。
- **开放问题默认**：强制容器 vs 文档声明边界——**本卡不定方向**，不停工改隔离模型。

文件：`tests/daemon/p1-73-subprocess-scope-boundary.test.ts`

---

## 5. DoD-(e) TOCTOU

- **窗口上沿**：`daemon/mcp/path-resolver.ts` `resolveSafeWorktreePath` realpath 检查（约 L109–132）。
- **窗口下沿**：`gateway.ts` 写路径 `resolveSafeWorktreePath` 之后 `writeFile`（约 L1434 起）。
- **事实**：解析与写入非原子 → **窗口存在**（`window_exists=true`）。
- **复现**：测试尽力在解析后、写入前做目录 symlink 调换；`reproduced` 按当次运行布尔记录（见测试输出）。不能稳定复现时不假装已稳定利用。

文件：`tests/daemon/p1-73-toctou-worktree-path.test.ts`  
`path-resolver.ts` 保持 **readonly**（本卡不改）。

---

## 6. 改动文件与范围核对

| 路径 | 角色 |
| :--- | :--- |
| `daemon/pipeline/merger.ts` | writable · Nonce 顺序 |
| `daemon/core/exec-token.ts` | writable · Scope Digest |
| `daemon/mcp/gateway.ts` | writable · 传入 digest 用 paths |
| `tests/daemon/p1-73-*.test.ts`（5） | writable · 新测 |
| `docs/ledger/p1-73-p0-security-path-closure.md` | writable · 本报告 |
| `baseline-gates.ts` / `orchestrator.ts` / `evidence.schema.ts` / `path-resolver.ts` | **readonly · 零 diff** |

---

## 7. 本地测试与全量比对

- 新测：5 files / 13 tests PASS。
- 回归：`task-c12-top5-delta` + `sandbox-witness-nonce` + `baseline-c14d`：31 PASS。
- **全量（分支）**：Test Files 4 failed / 426 passed / 3 skipped（433）；Tests 6 failed / 4067 passed / 25 skipped（4098）。
- **全量（基线 tip `6b3a5a05` 同形 worktree）**：Test Files 3 failed / 422 passed / 3 skipped（428）；Tests 5 failed / 4055 passed / 25 skipped（4085）。
- **共有失败（环境/存量，非本卡引入）**：`git-cwd-isolation`×3（worktree `.git` 为文件 → `ENOTDIR`）；`create-empty-project-api`×1；`ws-security` 端口范围×1。
- **分支独有一次**：`chaos-crash-recovery` 锁清理保守性×1——单独重跑分支/基线各 3/3 PASS，判偶发，**独有失败归零**。
- 新增 13 例计入分支通过增量（4067−4055=12；另有套件发现差异属文件计数口径），本卡测 13/13 全绿。

---

## 8. 非目标与红线（重申）

- 不核销；不算独立验收；不升格独立证据；不动真供应商；不读凭据。
- 不改隔离模型为强制容器；不改门禁逻辑 / Evidence 字段语义。
- **修复落地 ≠ 安全认证**。
