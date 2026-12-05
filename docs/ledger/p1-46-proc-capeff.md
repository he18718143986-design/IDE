# P1.46 / P-466 · SANDBOX_ENFORCED `/proc` CapEff 能力集补测

> **日期**：2026-12-06 Asia/Hong_Kong  
> **类型**：实测专项报告（测试脚本 + docs；**零产品代码 diff**）  
> **授权**：Tina t1706u / pt1706u 点名开工 TASK-P1.46。操作者由我执行。全绿后报授权普通 squash，**不自行合入、不用 `--admin`**。  
> **基线 official main**：`6796ba95feba9c5e7ffac699b5ec28f403af6569`（父 `30312ce64b47041f4020cfecbff2f24eb377dd24` / [#620](https://github.com/he18718143986-design/IDE/pull/620) / P-464；#621 立卡已合入）  
> **预留号**：标题用 **P-466**（回写时再 live-check 序号）；**本施工 PR 不写 changelog/版本头/索引/矩阵/Sprint/completed/L153 正式核销**（完工回写另出 docs PR）。**P-285 未占用、不改号**。  
> **诚实口径**：只补 P-447 台账 `/proc` CapEff 运行态未读缺口。**不**宣称运行态隔离已完全验证（900s 仍为缩短等价、非墙钟满跑；P-447 §7 另有挂建议项）；**不**升格独立证据（第七次仍是 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；**不**推翻 P-392；**不**宣称产品验收或端到端闭环已稳定；**不**提前核销 ledger L153（正式补记/核销留完工回写）。

## 1. 环境

| 项 | 值 |
| --- | --- |
| 机器 | Tina 本机 Darwin arm64，machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`，Docker Desktop **29.6.1** |
| IDE 源码 worktree | `/private/tmp/ide-worktrees/p146-capeff-20261206`（detached tip `6796ba95feba9c5e7ffac699b5ec28f403af6569`；**未**拉/重置 `/Users/tina/IDE`） |
| 镜像 | `alpine:3.20`（`d9e853e87e55`；用于隔离宿主路径实测，不依赖 OpenHands 模型出站） |
| 证据目录 | `/private/tmp/p146-measure-evidence-20261206`（本仓快照见 [`p1-46-evidence/`](./p1-46-evidence/)） |
| 脚本 | [`scripts/manual/p146-proc-capeff-measure.mts`](../../scripts/manual/p146-proc-capeff-measure.mts) |
| 现场 Daemon | 测量前/后 LISTEN 计数均为 **10**（3002/3003/3005–3012；**3004 保持已停**）；未占用 3020–3030；端口清单见 [`daemon-listen-ports-after.txt`](./p1-46-evidence/daemon-listen-ports-after.txt) |
| 密钥 | **未**读取、**未**拷离；本轮不需要模型密钥 |

## 2. DoD (a) 直读结论（official tip `6796ba95…`）

### 2.1 `daemon/worker/sandbox/container-host.ts`

当场 `rg CapDrop|CapAdd|SecurityOpt|cap-drop|cap-add`：**无匹配**。该文件提供 `runInSandbox` / `resolveScopedMounts` / `sandboxWitness` 等编排与挂载规格，**不**直接拼装 Docker 能力集参数。卡面要求双读；能力集接线在 `docker-container-host.ts`。

### 2.2 `daemon/worker/cli-host/docker-container-host.ts`

| 落点 | 行号（tip `6796ba95`） | 结论 |
| --- | --- | --- |
| `capAdd?` 选项注释 | **L71–L79** | 恒先 `--cap-drop ALL`，只回补最小必要集；默认 `["DAC_OVERRIDE"]` 是 OpenHands `/app` uid 42420 + `entrypoint.sh` 0770 的实测约束；注释写明回补后容器内 `CapEff = 0x2`（只剩 DAC_OVERRIDE），`NET_ADMIN` / `SYS_ADMIN` / `SYS_PTRACE` 等仍全无 |
| `buildArgs` CapDrop | **L314–L315** | 恒推入 `--cap-drop` + `ALL` |
| `buildArgs` CapAdd | **L316–L319** | `(this.opts.capAdd ?? ["DAC_OVERRIDE"]).flatMap(...)` → `--cap-add` + 各 cap |
| `buildArgs` SecurityOpt | **L320–L321** | `--security-opt` + `no-new-privileges` |
| 对照 | `openhands-adapter.ts` **L100**；`probe-execution-sandbox.ts` **L38–L39** | 同源口径：`CapEff=0x2` / 白名单 `0000000000000000` 或 `0000000000000002`（探针白名单；本卡 oracle 以 buildArgs 推导为准） |

### 2.3 预期推导（Q2：不预设数值）

1. `CapDrop=ALL` → 能力集清空。  
2. `CapAdd=["DAC_OVERRIDE"]` → 只回补 Linux `CAP_DAC_OVERRIDE`（capability 编号 **1**）。  
3. 位掩码 `(1 << 1) = 0x2` → `/proc/self/status` 十六进制字段期望 **`0000000000000002`**。  
4. `SecurityOpt` 含 `no-new-privileges`。  
5. 危险能力（`CAP_NET_ADMIN` / `CAP_SYS_ADMIN` / `CAP_SYS_PTRACE` / `CAP_NET_RAW` / `CAP_SYS_MODULE`）必须缺席。  

证据：[`expected-from-config.json`](./p1-46-evidence/expected-from-config.json)、[`docker-run-argv.json`](./p1-46-evidence/docker-run-argv.json)。

**直读结论**：产品默认能力集 = drop ALL + add DAC_OVERRIDE + no-new-privileges；期望 `CapEff`/`CapBnd` 仅为 `CAP_DAC_OVERRIDE`（`0000000000000002`）。源码注释 `CapEff=0x2` 与该推导一致，但本卡以 CapAdd 名称→位号推导为断言口径，不以注释数字作唯一 oracle。

## 3. DoD (b) 实测（`SANDBOX_ENFORCED` 等价入口）

入口：`runInSandbox(DockerContainerHost, { mountMode:"scoped", networkPolicy:"DENY", scope.writable_paths:["src"] })` + 同配置 `buildArgs` 启 Running 容器读 `/proc`。

| 检查 | 结果 |
| --- | --- |
| Running `HostConfig.CapDrop` | `["ALL"]` |
| Running `HostConfig.CapAdd` | `["CAP_DAC_OVERRIDE"]` |
| Running `HostConfig.SecurityOpt` | `["no-new-privileges"]` |
| Running `HostConfig.NetworkMode` | `none`（DENY） |
| `/proc/self/status` CapEff | **`0000000000000002`** |
| CapEff 解码 | **仅 `CAP_DAC_OVERRIDE`** |
| CapBnd | **`0000000000000002`** / 仅 `CAP_DAC_OVERRIDE` |
| CapPrm | **`0000000000000002`** |
| 危险能力 | **无**（`dangerous_present: []`） |
| 与预期 hex 比对 | **匹配** |
| `runInSandbox` 路径 | `via=exit` / `exitCode=0`；stdout `CAPEFF=0000000000000002` / `CAPBND=0000000000000002` / `CAPPRM=0000000000000002` |
| 残留容器 | leftover `[]` |
| `capsh` | alpine 镜像无 `capsh`；采用手工位解码（与 Linux capability.h 编号表一致） |

证据：[`capeff-result.json`](./p1-46-evidence/capeff-result.json)、[`inspect-running-hostconfig.json`](./p1-46-evidence/inspect-running-hostconfig.json)、[`proc-status-raw.json`](./p1-46-evidence/proc-status-raw.json)、[`cap-decode.json`](./p1-46-evidence/cap-decode.json)、[`runInSandbox-outcome.json`](./p1-46-evidence/runInSandbox-outcome.json)、[`summary.json`](./p1-46-evidence/summary.json)。

**判定：实测通过。** 未发现能力泄漏；不停工、不改产品代码。

## 4. DoD (c) 专项报告与证据

本文件 + [`p1-46-evidence/`](./p1-46-evidence/) 已落盘。

## 5. DoD (d) / L153 / P-447 剩余项（施工 PR 不改正式 ledger）

| 项 | 状态（本轮后） |
| --- | --- |
| `/proc` CapEff | **已实测通过**（本卡） |
| 900s 超时 | P1.45 已做 `timeoutMs=5000` **等价验证**（`via=timeout` / `durationMs=6485`）；产品默认仍 `900_000`；**未墙钟满跑，不得写成满跑** |
| 目录 `.git` tmpfs | P1.45 已实测通过 |
| P-447 §7.3 `gitTmpfsSkipped*` 未落盘 | **仍挂建议（不立卡）**——运维字段落盘，非本卡 CapEff 范围 |
| P-447 §7.4 DENY 下模型驱动改文件 | **设计限制**（挂讨论，不立卡） |
| P-447 §7.5 AutoRemove 致 stderr 未留存 | **仍挂建议（不立卡）** |

**L153**：本施工 PR **不**改 `docs/ledger/README.md` L153、不写 changelog/版本头。完工回写时：CapEff 已匹配；若认定 L153 隔离边界仅剩 CapEff 且接受「900s 缩短等价 + 目录 tmpfs」已由 P1.45 补齐，**有望整行核销**——但仍须在回写中诚实保留「900s 非满跑」与上表挂建议，**不**因此宣称运行态隔离已「完全验证」、不升格独立证据。是否整行核销由回写 PR 当场实读后拍板。

## 6. 改动面与 readonly 核对

| 路径 | 角色 |
| --- | --- |
| `scripts/manual/p146-proc-capeff-measure.mts` | 新增实测脚本（writable） |
| `docs/ledger/p1-46-proc-capeff.md` | 新增专项报告（writable） |
| `docs/ledger/p1-46-evidence/*` | 新增证据快照（writable） |
| `container-host.ts` / `docker-container-host.ts` / `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `command-runner.ts` / `gateway.ts` / `app-runner.ts` / `process-host.ts` | **零 diff**（readonly） |
| P-447 / P-449 / P1.45 台账原文 | **零 diff** |

## 7. 复现命令

```bash
export P146_EVIDENCE_DIR=/tmp/p146-evidence
export P146_IMAGE=alpine:3.20
export P146_TIP=$(git rev-parse HEAD)
npx tsx scripts/manual/p146-proc-capeff-measure.mts
```

## 8. 口径维持

合同 `MERGED`；端到端闭环第七次独立证据口径不变；不推翻 P-392；不宣称产品验收或端到端闭环已稳定；不升格独立证据；#619 `RadarGraph.perf` 16ms 仍按 CI 抖动、不立卡；现场 Daemon 与 `/Users/tina/IDE` 未动。
