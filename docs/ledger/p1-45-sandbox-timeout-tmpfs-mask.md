# P1.45 / P-464 · SANDBOX_ENFORCED 900s 超时路径与目录 `.git` tmpfs 遮蔽补测

> **日期**：2026-12-06 Asia/Hong_Kong  
> **类型**：实测专项报告（测试脚本 + docs；**零产品代码 diff**）  
> **授权**：Tina t1694u / pt1694u 点名开工 TASK-P1.45。操作者由我执行。全绿后报授权普通 squash，**不自行合入、不用 `--admin`**。  
> **基线 official main**：`433b61f871829a50790756fe2b803dc9a5b69ce0`（父 `dca969058b3c87567400b550f0750155950c10b0` / [#618](https://github.com/he18718143986-design/IDE/pull/618) / P-463）  
> **预留号**：标题用 **P-464**（第 **448** 条 / 可见 **`279.`** 预告）；**本施工 PR 不写 changelog/版本头/索引完工回写**（完工回写另出 docs PR）。**P-285 未占用、不改号**。  
> **诚实口径**：只补 P-447 台账两项缺口（缩短超时等价练到的超时回收路径 + 目录 `.git` tmpfs）。**不**宣称运行态隔离已完全验证；**不**升格独立证据（第七次仍是 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；**不**推翻 P-392；**不**宣称产品验收或端到端闭环已稳定；**不**提前核销 ledger L153（正式补记/核销留完工回写）。

## 1. 环境

| 项 | 值 |
| --- | --- |
| 机器 | Tina 本机 Darwin arm64，machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`，Docker Desktop **29.6.1** |
| IDE 源码 worktree | `/private/tmp/ide-worktrees/p145-timeout-tmpfs-20261206`（detached tip `433b61f871829a50790756fe2b803dc9a5b69ce0`；**未**拉/重置 `/Users/tina/IDE`） |
| 镜像 | `alpine:3.20`（`d9e853e87e55`；用于隔离宿主路径实测，不依赖 OpenHands 模型出站） |
| 证据目录 | `/private/tmp/p145-measure-evidence-20261206`（本仓快照见 [`p1-45-evidence/`](./p1-45-evidence/)） |
| 脚本 | [`scripts/manual/p145-sandbox-timeout-tmpfs-measure.mts`](../../scripts/manual/p145-sandbox-timeout-tmpfs-measure.mts) |
| 现场 Daemon | 3002/3003/3005–3012 **未停未改**（测量前后 LISTEN 计数均为 11）；未占用 3020–3030；3004 保持已停 |
| 密钥 | **未**读取、**未**拷离；本轮不需要模型密钥 |

## 2. DoD (a) 直读结论（official tip `433b61f8…`）

### 2.1 超时回收链路

| 落点 | 行号（tip `433b61f8`） | 结论 |
| --- | --- | --- |
| `OPENHANDS_DEFAULT_TIMEOUT_MS` | `daemon/worker/cli-host/openhands-adapter.ts` **L49** | 常量 **`900_000`**（900s） |
| 工厂注入 | `daemon/worker/default-worker-registry.ts` **L200** | OpenHands 适配器构造传入 `timeoutMs: OPENHANDS_DEFAULT_TIMEOUT_MS` |
| 输入字段 | `daemon/worker/sandbox/container-host.ts` **L122** / **L144** | `SandboxRunInput.timeoutMs?`；`via` 含 `"timeout"` |
| 透传 | `container-host.ts` `runInSandbox` **L595+** | 围栏后把 `timeoutMs` / `signal` 交给宿主；本模块**不**自己杀进程树 |
| 宿主竞态 | `daemon/worker/cli-host/docker-container-host.ts` **L491–L511** | `timeoutMs = input.timeoutMs ?? 60_000`；`Promise.race(proc.exited, setTimeout)`；先到 timeout → **`via = "timeout"`** → **`await proc.stop()`** → 非 exit 时 **`cleanupContainer(name)`**（`docker rm -f`，**L578+**） |

**直读结论**：官方 `SANDBOX_ENFORCED` + OpenHands 工厂默认 900s；超时熔断与容器回收实现在 `DockerContainerHost.run`，与具体数值无关——缩短 `timeoutMs` 走同一条代码路径。

### 2.2 目录 `.git` tmpfs 挂载链路

| 落点 | 行号 | 结论 |
| --- | --- | --- |
| `resolveScopedMounts` | `container-host.ts` **L803+** | 计算 scoped / readonly_enforced 挂载规格 |
| 形态探测 | **L959–L974** | `lstat(.git)`：`file` / `directory` / `absent`；**仅 `file` 跳过 tmpfs** |
| 跳过条件 | **L974**：`skipGitTmpfs = hostGitKind === "file"` | 目录或缺省 **不**跳过 |
| 挂载 | **L999–L1005** | `entries` 推入 `{type:"tmpfs", target:"/work/.git"}`；`dockerArgs` 推入 `--tmpfs /work/.git:rw,noexec,nosuid` |
| 宿主接线 | `docker-container-host.ts` **L440+** / **L344** | scoped 时调用 `resolveScopedMounts`，`buildArgs` 展开 `spec.dockerArgs` |

**直读结论**：`.git` 为**目录**时必须挂 `/work/.git` tmpfs；与 P-447 已练到的「`.git` 为文件 → Tmpfs=null 诚实降级」互补，本卡只补目录分支。

## 3. DoD (b) 超时路径实测（缩短等价）

| 项 | 值 |
| --- | --- |
| 口径 | **缩短超时等价**：`timeoutMs=5000`（产品支持的 `SandboxRunInput.timeoutMs` 配置）；**未**墙钟等待满 900s |
| 入口 | `runInSandbox(DockerContainerHost, { argv:["sleep","60"], mountMode:"scoped", networkPolicy:"DENY", timeoutMs:5000 })` |
| 结果 | **`via=timeout`**；`durationMs=6485`；见证 `via=timeout` |
| 回收 | 测量后 `docker ps --filter label=stagent.sandbox=1` **无**残留；leftover `[]` |
| 证据 | [`p1-45-evidence/timeout-result.json`](./p1-45-evidence/timeout-result.json) |

**判定：实测通过（缩短等价）。** 未宣称「本机真实等待满 900s 墙钟」；宣称的是与 900s 工厂配置共用的宿主超时回收路径已练到。

## 4. DoD (c) 目录 `.git` tmpfs 遮蔽实测

临时目录构造真实 `.git` **目录**（含 `HEAD` + `MARKER_HOST_ONLY`），不动试玩目录与 `/Users/tina/IDE`。

| 检查 | 结果 |
| --- | --- |
| `resolveScopedMounts` → `gitTmpfsSkippedDueToGitFile` | **`false`**（未走文件降级） |
| Running 时 `HostConfig.Tmpfs` | **`{"/work/.git":"rw,noexec,nosuid"}`** |
| 容器内 `cat /work/.git/MARKER_HOST_ONLY` | **No such file**（宿主 marker 不可见） |
| 容器内写 `/work/.git/FROM_CONTAINER` | 宿主**无**该文件（未写穿） |
| 宿主 `.git` 内容哈希 | 前后 **一致** |
| `DockerContainerHost.run` 路径 | `via=exit` / `exitCode=0` / stdout `MASK_OK`；`gitTmpfsSkippedDueToGitFile` 未置位；`mountCount=3` |

证据：[`dirgit-result.json`](./p1-45-evidence/dirgit-result.json)、[`dirgit-inspect-running.json`](./p1-45-evidence/dirgit-inspect-running.json)、[`dirgit-host-run-outcome.json`](./p1-45-evidence/dirgit-host-run-outcome.json)。

**判定：实测通过。**

## 5. 改动面与 readonly 核对

| 路径 | 角色 |
| --- | --- |
| `scripts/manual/p145-sandbox-timeout-tmpfs-measure.mts` | 新增实测脚本（writable） |
| `docs/ledger/p1-45-sandbox-timeout-tmpfs-mask.md` | 本专项报告（writable） |
| `docs/ledger/p1-45-evidence/*` | 证据快照（writable） |

**产品 / readonly 零 diff**：未改 `container-host.ts` / `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `command-runner.ts` / `gateway.ts` / `app-runner.ts` / `process-host.ts`；未改 P-447 / P-449 台账原文；未改 changelog / 版本头 / 索引 / active 完工状态 / ledger L153 正文（正式回写另 PR）。

## 6. 明确不宣称 / 仍挂

1. **未**墙钟满 900s（缩短等价，已注明）。  
2. **未**跑 OpenHands 模型驱动端到端派工（本轮用不依赖出站的 `alpine` + `DockerContainerHost` 隔离宿主路径；与 P-447 DENY 下 `exit=1` 场景正交）。  
3. **不**提前核销 L153；两项已练到，**整行核销仅可在后续完工回写中按拍板考虑**，且即使核销也**不得**宣称运行态隔离已完全验证。  
4. **不**升格独立证据；合同 `MERGED` 与第七次独立证据口径不变。

## 7. 复现

```bash
# 在 tip 433b61f8… 的隔离 worktree 上（勿用 /Users/tina/IDE）
export P145_EVIDENCE_DIR=/tmp/p145-evidence
export P145_SHORT_TIMEOUT_MS=5000
export P145_IMAGE=alpine:3.20
npx tsx scripts/manual/p145-sandbox-timeout-tmpfs-measure.mts
```
