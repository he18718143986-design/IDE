# P1.48 / P-470 · 阶段 1：OFFLINE 真实有效——无出站运行时实证

> **日期**：2026-12-06 Asia/Hong_Kong  
> **类型**：施工+实测专项报告（测试 + 脚本 + docs；**产品代码零 diff**——Key 门禁已由 P1.36 闭合，本卡直读确认无残余强制 Key；无出站为运行时实证）  
> **授权**：Tina t1726u / pt1726u 点名开工 TASK-P1.48。操作者由我执行。全绿后报授权普通 squash，**不自行合入、不用 `--admin`**。  
> **基线 official main**：`f8c9045c1ccdfec5c7c4acffc617468d997bf05a`（父 `0dcb23a5798298c3c067cf8931378ee98829f50c` / [#626](https://github.com/he18718143986-design/IDE/pull/626)；[#627](https://github.com/he18718143986-design/IDE/pull/627) / P-469 立卡已落地）  
> **编号**：施工报告预留 **P-470**；完工回写 live-check 确认采用 **P-470**（第 **454** 条 / 可见 **`285.`**；可见序号 ≠ 历史编号 P-285）。施工 [#628](https://github.com/he18718143986-design/IDE/pull/628) → main `901a9ba71fd4423645d581b1f68a0a9e774d06f9`。正式 ledger/changelog/卡面完工由 P-470 回写 docs PR 落盘。**P-285 未占用、不改号**。  
> **诚实口径**：**不**宣称运行态隔离已完全验证（P-447 900s 仍为缩短等价、非墙钟满跑；本卡只证 OFFLINE/DENY 无出站 + 无 Key 可进围栏跑预设命令）；**不**升格独立证据（第七次仍是 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；**不**推翻 P-392；**不**宣称产品验收或端到端闭环已稳定；**不**在施工 PR 提前核销 ledger（§5-1/§5-6/L171 正式处置由 P-470 回写落盘）；**不**实现阶段 2/3/4；**不**改 DENY 语义；**不**引入代理/sidecar。

## 1. 环境

| 项 | 值 |
| --- | --- |
| 机器 | Tina 本机 Darwin arm64，machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`，Docker Desktop **29.6.1** |
| IDE 源码 worktree | `/private/tmp/ide-worktrees/p148-offline-20261206`（detached tip `f8c9045c1ccdfec5c7c4acffc617468d997bf05a`；**未**拉/重置 `/Users/tina/IDE`） |
| 镜像 | `alpine:3.20`（`d9e853e87e55`；DNS/直连 IP/wget）+ OpenHands 钉死摘要 `ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`（字面 `curl` / python urllib） |
| 证据目录 | `/private/tmp/p148-measure-evidence-20261206`（本仓快照见 [`p1-48-evidence/`](./p1-48-evidence/)） |
| 脚本 | [`scripts/manual/p148-offline-no-egress-measure.mts`](../../scripts/manual/p148-offline-no-egress-measure.mts) |
| 现场 Daemon | 测量前/后 LISTEN 均为 **10**（3002/3003/3005–3012；**3004 保持已停**）；未占用 3020+；见 [`daemon-listen-ports-before.txt`](./p1-48-evidence/daemon-listen-ports-before.txt) / [`daemon-listen-ports-after.txt`](./p1-48-evidence/daemon-listen-ports-after.txt) |
| 密钥 | **未**读取、**未**拷离；本轮显式 `unset OPENAI_API_KEY LLM_API_KEY ANTHROPIC_API_KEY CURSOR_API_KEY`；不需要模型密钥 |

## 2. DoD (a) 直读结论（official tip `f8c9045c…`）

### 2.1 `daemon/pipeline/orchestrator.ts` · `runWorker` / `runWorkerInternal`

| 落点 | 行号 | 结论 |
| --- | --- | --- |
| P1.36 占位客户端装配 | **L1872–L1881** | 适配器登记 `control_mode === "SANDBOX_ENFORCED"` 时用 `createSandboxModelClientPlaceholder`，**不再**为装配上下文构造需 `OPENAI_API_KEY` 的 `OpenAiWorkerClient` |
| 占位实现 | **L3156–L3178** | `generateChanges` 立即抛 `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`，不发任何网络请求，不降级托管模型 |
| 派工工厂 | **L1886–L1890** | `requireControlledDispatch`；OpenHands 沙箱工厂不消费 `context.modelClient` |

**与 P-434 §5-1 关系**：§5-1 描述的「无条件 `new OpenAiWorkerClient` → 无 Key 连容器都进不去」已由 **TASK-P1.36** 修证；本卡当场复读确认该路径仍在，**无残余强制 Key 门禁**阻挡 `SANDBOX_ENFORCED`+DENY/OFFLINE 进入容器。其余档位（含未登记）仍原样构造 `OpenAiWorkerClient`，缺钥报错原文不变（解耦不解安全、不解 GATEWAY 档）。

### 2.2 `daemon/worker/sandbox/container-cli-executor.ts`

| 落点 | 行号 | 结论 |
| --- | --- | --- |
| 缺省网络策略 | **L232** | `networkPolicy: input.networkPolicy ?? "DENY"` |
| 密钥拆分 | **L62–L87** / `CONTAINER_SECRET_ENV_KEYS` | 四类 API key 只进 `secretFiles`；非白名单键拒绝；无 key 则 `secretFiles` 为空 |
| 执行桥 | **L224+** | 只经 `runInSandbox`；宣称 `SANDBOX_ENFORCED` 须有见证 |

**实路径确认**：文件在 `daemon/worker/sandbox/`（**不是** `cli-host/`）。卡面 writable；本卡未改此文件（缺省已是 DENY，无 Key 强制）。

### 2.3 `daemon/worker/cli-host/docker-container-host.ts`（readonly · 只读）

| 落点 | 行号 | 结论 |
| --- | --- | --- |
| `networkMode` | **L384–L390** | `DENY` → `"none"`；`EXPLICIT_TARGETS` / 其它策略 **拒绝**（不静默放行也不静默全禁） |
| `buildArgs` | **L312–L313** | `--network` + `this.networkMode(input)` |

本卡**未改**该文件（readonly）。无出站由运行时 `HostConfig.NetworkMode=none` 实证，而非只断言源码字符串。

### 2.4 剩余门禁清单（OFFLINE / 阶段 1 视角）

| 项 | 状态 |
| --- | --- |
| `SANDBOX_ENFORCED` 路径强制 `OPENAI_API_KEY` | **已解除**（P1.36；本卡复读确认） |
| `LLM_API_KEY` 作为进容器前置 | **非强制**（无 key → `secretFiles=[]`，仍可 `run`） |
| `DENY` → `NetworkMode=none` | **配置+运行时均成立**（本卡实证） |
| `EXPLICIT_TARGETS` 逐目标出站 | **仍拒绝**（属阶段 4 / P-434 §5-6；本卡不实现） |
| MODEL_GATEWAY / DEPENDENCY_FETCH | **未实现**（阶段 2/3；本卡排除） |

## 3. DoD (b) 修证内容

**产品代码**：**零 diff**。直读确认 P1.36 占位客户端已覆盖 §5-1 Key 门禁；`container-cli-executor` 缺省 DENY；无需再改 `orchestrator.ts` / `container-cli-executor.ts` 才能满足「无 Key 可进围栏」。  
**Q1 对齐**：解耦不解安全——OFFLINE/DENY 仍 `NetworkMode=none`；不改 DENY 语义；GATEWAY 档缺钥行为不变。  
**无隐式模型能力**：占位客户端调用即抛；无 Key 时 `secretFiles` 为空，容器内无模型密钥可读。  
**锁定面**：新增 `tests/daemon/p1-48-offline-no-egress.test.ts`（桩宿主：无 Key 到达宿主、DENY、占位无 fetch、`executeContainerCli` 缺省 DENY、secret 拆分）。

## 4. DoD (c) 实测无出站（运行时实证）

入口：产品 `DockerContainerHost.buildArgs(..., networkPolicy:"DENY")` 启 Running 容器 → `docker inspect` 读 `HostConfig.NetworkMode` → `docker exec` 探针。另：`executeContainerCli` / `runInSandbox` 无 Key 跑预设命令。

| 检查 | 结果 |
| --- | --- |
| 测量窗 | 2026-12-06 **06:21:48–06:22:05** Asia/Hong_Kong |
| `summary.overall_ok` | **true** |
| alpine `NetworkMode` | **none** |
| curl-openhands `NetworkMode` | **none** |
| 预设命令无 Key（`executeContainerCli` + `runInSandbox`） | **ok** |
| DNS `nslookup` / `getent hosts example.com` | **失败（应失败）** |
| 直连 IP `wget http://1.1.1.1` / `nc 8.8.8.8:53` / `ping 8.8.8.8` | **失败（应失败）** |
| 字面 `curl` https://example.com 与 http://1.1.1.1 | **失败（应失败）** |
| python `urllib` https://example.com | **失败（应失败）** |
| 围栏内预设 `echo` | **成功**（证明断网不等于不能跑命令） |

证据：[`summary.json`](./p1-48-evidence/summary.json) 及同目录 `egress-*-result.json` / `inspect-running-hostconfig-*.json` / `probe-raw-*.txt` / `preset-command-no-key.json`。

**非宣称**：本卡不宣称「运行态隔离已完全验证」；不覆盖 900s 满跑；不覆盖模型驱动端到端改文件（DENY 下模型 API 不可达，属设计限制 / 阶段 2+）。

## 5. DoD (d)(e) 报告与 ledger 建议（正式核销留回写）

本 PR **新建**本报告与 `docs/ledger/p1-48-evidence/`。  
**建议回写处置（勿在本 PR 改 README 核销行）**：

1. **P-434 §5-1（Key 门禁）**：建议 **修证核销**——P1.36 已改占位客户端；本卡复读 + 无 Key 预设命令实测闭合「官方派工进容器被 Key 挡住」阻塞项。  
2. **P-434 §5-6 / `EXPLICIT_TARGETS`**：建议 **阶段 1 部分核销注记**——`DENY`/`NetworkMode=none` 无出站已运行时实证；**`EXPLICIT_TARGETS` 兑现仍挂**（属阶段 4）。  
3. **阶段 2 MODEL_GATEWAY**：建议 **预留挂账注记**（本卡不立卡不开工）。  
4. **L171**（当场实读仍为「转立卡（P-469）」）：回写时改为按上列结果补记；**不**动 L153（已核销 P-466）/ L161（部分核销 P-449）/ L162（已核销 P-460）/ L163（已核销 P-462）/ L169（评估完成·层 3 缺口挂账 P-468）行位与正文。

## 6. writable / readonly 核对

| 路径 | 处置 |
| --- | --- |
| `daemon/pipeline/orchestrator.ts` | writable · **未改**（直读确认已满足） |
| `daemon/worker/sandbox/container-cli-executor.ts` | writable · **未改**（缺省 DENY 已满足） |
| `daemon/worker/cli-host/docker-container-host.ts` | readonly · **未改** |
| `tests/daemon/p1-48-offline-no-egress.test.ts` | writable · **新建** |
| `scripts/manual/p148-offline-no-egress-measure.mts` | writable · **新建** |
| `docs/ledger/p1-48-offline-no-egress.md` | writable · **新建** |
| `docs/ledger/p1-48-evidence/**` | writable · **新建** |
| changelog / 卡面 COMPLETED / ledger 正式核销 | **本 PR 不写**（回写另出） |

## 7. 状态与口径（未改写）

合同 `MERGED`；端到端闭环口径仍是第七次独立证据；CI.2 Hold（P-245）；活发送/§3.3/D.1e/S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；层 3 缺口/P2/P3 挂账；#344 不动。

