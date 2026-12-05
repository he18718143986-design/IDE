# TASK-P1.40 · gitTmpfsSkipped 降级落日志/见证修证

> 基线 official main：`7ee32cb38a3235ccd84225cfb6df9425aa0ddbba`（P-450 / #600）  
> 施工分支：`fix/p140-git-tmpfs-skip-witness`  
> 操作者：由我执行  
> 日期：2026-12-05（Asia/Hong_Kong）  
> 口径：诚实降级可审计；**不**改降级判定；**不**挂真实 gitdir；**不**动 `SANDBOX_ENFORCED`/`DENY`；**不**宣称与目录场景等价；**不**宣称运行态隔离已完全验证；**不**升格独立证据。

## 0. 路径冲突说明

- 开工令点名报告：`docs/ledger/p1-40-git-tmpfs-skip-witness-remediation.md`
- 卡面 yaml `writable_paths` 实读报告路径：`docs/ledger/p1-40-git-tmpfs-skip-witness.md`
- **处置**：只写 yaml 列出的路径；不开工令文件名（避免越权写盘）。

## 1. P140-P1 直读结论（基线 SHA `7ee32cb38a3235ccd84225cfb6df9425aa0ddbba`）

### 1.1 降级判定链路（`daemon/worker/sandbox/container-host.ts`）

| 项 | 行号（基线实读） | 摘录/结论 |
| --- | --- | --- |
| `ScopedMountSpec.gitTmpfsSkippedDueToGitFile` | L646 | 规格已带降级布尔 |
| `ScopedMountSpec.gitTmpfsSkipReason?` | L650 | 规格已带原因字符串 |
| `resolveScopedMounts` 入口 | L712 | 纯函数计算挂载规格 |
| `.git` tmpfs 目标 | L868 | `path.posix.join(containerWorkRoot, ".git")` |
| `hostGitKind` / `skipGitTmpfs` | L883–L884 | `hostGitKind === "file"` → 跳过 tmpfs |
| 原因字符串赋值 | L885–L887 | 固定 honest-downgrade 说明（P1.38 已交付） |
| 条件跳过 tmpfs 写入 | L893–L901 | `if (!skipGitTmpfs) { entries.push(tmpfs…); dockerArgs.push(--tmpfs…) }` |

**结论**：P1.38 降级判定已在规格层诚实记录；**判定本身本卡不改**。

### 1.2 见证写入点（同文件）

| 项 | 行号（基线实读） | 摘录/结论 |
| --- | --- | --- |
| `SandboxWitness` 接口 | L182–L199 | 含 `host_kind`/`via`/`mount_mode`/`mount_count`/nonce 等；**无** `gitTmpfsSkipped*` |
| `sandboxWitness()` 唯一产出点 | L211–L227 | 只从 `outcome`/`input` 取 mount_mode/count；**不读**降级字段 |
| 消费方 | `openhands-adapter.ts` L292、`container-cli-executor.ts` L299 等 | 调用 `sandboxWitness(host, input, outcome)` |

**结论**：见证写入点 **在** yaml `writable_paths` 的 `container-host.ts` 内（与立卡预估一致）。

### 1.3 持久化证据 schema（停工相关）

| 项 | 路径 | 行号 | 结论 |
| --- | --- | --- | --- |
| `sandboxWitnessSchema` | `src/lib/evidence.schema.ts` | L166–L181 | zod object，**无**降级字段；默认 strip 未知键 |
| 证据落盘 | `daemon/pipeline/orchestrator.ts` | L2845 写入 raw → L2960 `evidenceBundleSchema.parse` → 写盘 | 未进 schema 的字段会被 strip；若先签名再 strip，有签名不一致风险 |
| 是否在 writable | — | — | **否**（未列入卡面 writable；亦非 readonly 明示，属未授权路径） |

### 1.4 运行期日志通道（停工相关）

| 项 | 结论 |
| --- | --- |
| P-447 期望 | `daemon.jsonl` 见到字段原文（§5 L72） |
| 通道 API | `daemon/core/debug-log.ts` `appendDaemonLog(repoRoot, …)` |
| 容器启动调用点 | `docker-container-host.ts` `run()` L425 调 `resolveScopedMounts`，**当前无** `appendDaemonLog`；该文件为卡面 **readonly** |
| `resolveScopedMounts` 入参 | 仅有 `worktreeRoot`，**无** daemon `repoRoot`，无法在纯函数内正确写仓库级 `daemon.jsonl` |

### 1.5 readonly 宿主对规格的消费

`docker-container-host.ts` L495–L508：只把 `mountSpec.mode` / `entries.length` 写入 `SandboxRunOutcome.mountMode`/`mountCount`；**不**透传 `gitTmpfsSkipped*`。只读，本 PR 零 diff。

## 2. 停工点（Q1）

触发条件（任一即停）：

1. **见证 schema 加字段超范围**：要把降级字段落入派工证据/`delivery-summary` 同层持久化，必须改 `src/lib/evidence.schema.ts` 的 `sandboxWitnessSchema`（并同步 `SandboxWitness` 字段）。该文件**不在** writable → 按 Q1：**只写日志并报审**。
2. **daemon.jsonl 同通道接线**：要在容器启动路径写 `appendDaemonLog`，需改 readonly `docker-container-host.ts`（或 readonly `orchestrator.ts`/`server.ts`）并持有 daemon `repoRoot` → 停工报审扩权。
3. **不可在未改 schema 时先改 in-memory `SandboxWitness`**：orchestrator 先 `signEvidencePayload(bundle)` 再 `parse`；多出来的键被 strip 后会导致签名与落盘不一致。

**初版（de46a69）曾按 Q1 只交付日志侧并停工报审；t1640u 扩权后已在同 PR 续完见证 schema 与 appendDaemonLog 接线（见 §7）。**

## 3. 本 PR 已做（writable 内）

| 文件 | 变更 |
| --- | --- |
| `daemon/worker/sandbox/container-host.ts` | 新增 `GIT_TMPFS_SKIP_LOG_KIND` / `emitGitTmpfsSkipLog` / `setGitTmpfsSkipLogSink` / `GIT_TMPFS_SKIP_REASON_GIT_FILE`；`resolveScopedMounts` 在 `skipGitTmpfs` 时发结构化运行期日志（默认 `console.info` 一行 JSON；可注入 sink）。**不改** `skipGitTmpfs` 判定。 |
| `tests/unit/p1-40-git-tmpfs-skip-witness.test.ts` | 新建：文件场景日志含字段；目录/缺省不含；默认 emit kind 断言 |
| `tests/unit/p1-38-git-file-tmpfs.test.ts` | 不改语义；回归仍由既有用例锁定挂载规格 |
| `docs/ledger/p1-40-git-tmpfs-skip-witness.md` | 本报告 |

readonly 路径预期 **零 diff**。

## 4. 报审请求（扩权后继续）

请拍板是否将下列路径纳入本卡（或后续子卡）writable：

1. `src/lib/evidence.schema.ts` — `sandboxWitnessSchema` 增加可选  
   `gitTmpfsSkippedDueToGitFile: z.boolean().optional()`、  
   `gitTmpfsSkipReason: z.string().optional()`（字段名不改名，Q2）。
2. `daemon/worker/cli-host/docker-container-host.ts` — 在 `resolveScopedMounts` 之后若 `gitTmpfsSkippedDueToGitFile`，调用 `appendDaemonLog(repoRoot, { kind: GIT_TMPFS_SKIP_LOG_KIND, detail: … })`；并视需要把字段写入 `SandboxRunOutcome` 供 `sandboxWitness()` 透出。
3. （可选）`daemon/worker/sandbox/container-host.ts` `SandboxWitness` / `sandboxWitness()` — 与 schema 同步增加可选字段。

扩权前：**不**自行改 readonly / 未列路径。

## 5. 验收对照（本 PR 范围）

| DoD | 本 PR |
| --- | --- |
| P140-P1 直读落盘 | ✅ 见 §1 |
| P140-P2 日志 | ✅ 结构化运行期日志（同进程容器启动路径可观测）；❌ 尚未进 `daemon.jsonl`（待扩权） |
| P140-P2 见证/evidence | ❌ 待扩权 evidence schema + witness 字段 |
| P140-P3 负向/回归 | ✅ 单测覆盖日志含/不含；P1.38 挂载规格不回退 |
| P140-P4 专项报告 | ✅ 本文件（yaml 路径） |
| P140-P5 ledger 核销 | ⛔ 另出 docs 回写 PR（按开工令） |

## 6. 非宣称

- 不宣称运行态隔离已完全验证  
- 不升格独立证据  
- 不宣称与目录 `.git` + tmpfs 遮蔽场景等价  
- 不推翻 P-392；端到端闭环口径仍为第七次独立证据（P1.31）

## 7. 扩权续工（Tina t1640u · 2026-12-05）

### 7.1 批准纳入 writable
- `src/lib/evidence.schema.ts`：`sandboxWitnessSchema` 增加可选  
  `gitTmpfsSkippedDueToGitFile` / `gitTmpfsSkipReason`（不改名、optional）。
- `daemon/worker/cli-host/docker-container-host.ts`：`appendDaemonLog` 接线 + outcome 透传。
- `container-host.ts` 内 `SandboxWitness` / `SandboxRunOutcome` / `sandboxWitness()` 同步（本已 writable）。

### 7.2 最终接线
1. **先扩 schema**，再写入 in-memory 见证，避免 `evidenceBundleSchema.parse` strip。
2. `DockerContainerHost.run` 在 `resolveScopedMounts` 时注入 `gitTmpfsSkipLogSink` → `logGitTmpfsSkip`：  
   `opts.repoRoot` → `inferDaemonRepoRootFromWorktree(worktree)`（`<repo>/.stagent/worktrees/...`）→ `appendDaemonLog(repoRoot, { kind: sandbox.git_tmpfs_skipped, detail })`；仍无 repoRoot 则回退 `emitGitTmpfsSkipLog`。  
   **不改** readonly `server.ts`：生产路径可靠 worktree 约定反推 repoRoot。
3. outcome 在降级时带 `gitTmpfsSkippedDueToGitFile`/`gitTmpfsSkipReason`；`sandboxWitness()` 原样拷入见证；目录/缺省场景不写入这些字段。

### 7.3 停工点解除情况
- 见证 schema：已扩权并落地。  
- daemon.jsonl：已在 `docker-container-host.ts` 接线（授权文件）。  
- 未再请求其它 readonly；`orchestrator.ts` 零 diff（消费侧透传 raw witness，无需改）。

### 7.4 验收对照（扩权后）
| DoD | 状态 |
| --- | --- |
| P140-P1 直读 | ✅ |
| P140-P2 日志 | ✅ `appendDaemonLog` / daemon.jsonl 通道（可注入测） |
| P140-P2 见证/evidence | ✅ schema + witness + outcome 同步；parse 不剥字段 |
| P140-P3 负向/回归 | ✅ 单测覆盖 |
| P140-P4 专项报告 | ✅ 本文件（含扩权经过） |
| P140-P5 ledger 核销 | ⛔ 另出 docs 回写 PR |
