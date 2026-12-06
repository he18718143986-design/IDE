# TASK-P1.51 · 真容器 NetworkMode/exec 补测报告

- **卡**：TASK-P1.51（阶段 2 残留；实测型；估算 S · P1）
- **测量时间**：2026-12-06 19:26:13–19:26:36 Asia/Hong_Kong
- **基线 official main**：`3e5baf7749c30adc96421371537675d86d7cfaf2`（P-477/#637 已合入；产品面相对 P-475/`a74e6d21…` 未改网关接线）
- **测量 tip**：`0a3704a74c1df2d1686b62892aeb51cf475e3549`（本测量脚本 WIP）
- **环境**：Tina 本机 Darwin arm64 · Docker Engine **29.6.1** / Desktop 4.80.0 · 隔离 worktree `/private/tmp/ide-worktrees/p151-real-container-20261206`
- **Q1**：mock 上游（**未**真调供应商）；不读 `.stagent` / `deepseek.env`
- **Q2**：未动现场 Daemon 3002–3012；未 pull/reset `/Users/tina/IDE`
- **证据**：[`p1-51-evidence/`](./p1-51-evidence/)（Mac 短暂断连后部分文件由会话落盘重构；数值与当场 console/probe 一致）
- **rebase 基线（Tina t1760u）**：official main `221046eecc1d845bc942e5a95bc447751c6ac23e`（P-478/#640 完工回写已合入）。预占 **P-479**（版本头第 **463** 条，可见 **`294.`**；当场核对 changelog 顶仍为 `## P-478`、无 `## P-479`；**P-285 未占用不改号**）。本测量 PR **仍不写**正式 changelog `## P-479`、**不**改卡面 COMPLETED、**不**改 ledger L172/L173；正式闭卡/L172「补测未过、缺陷转卡」留给合入后回写 PR。
- **预占编号**：测量 PR **不写**正式 changelog 条目、**不**改卡面 COMPLETED（对齐 #634 施工/证据 PR 口径）；正式闭卡/L172 核销留给回写 PR

## 1. 直读结论（DoD a）

### 1.1 `daemon/worker/cli-host/model-gateway-proxy.ts`（readonly）

| 点 | 行号（当场） | 结论 |
| --- | --- | --- |
| 容器内约定 socket | L27 `MODEL_GATEWAY_CONTAINER_SOCKET_PATH = "/run/model-gateway/sock"` | 容器侧网关地址为该路径 |
| Env 指针键 | L30 `MODEL_GATEWAY_SOCKET_ENV_KEY = "STAGENT_MODEL_GATEWAY_SOCKET"` | 只传路径指针，不是 Key |
| 见证 `network_mode_effective` | L78 / L248 | 固定记 `"none"`（与 Docker DENY 一致） |
| Unix listen | L260–L277 `start()`：`listen.kind === "unix"` → `server.listen(socketPath)` | G2 宿主 Node `http.Server` 听 Unix socket |
| W1 拒绝 | handle 非白名单 → HTTP **403** `E_MODEL_GATEWAY_TARGET_DENIED` | 与 mock/host 实测一致 |

### 1.2 `daemon/worker/cli-host/docker-container-host.ts`（readonly）

| 点 | 行号（当场） | 结论 |
| --- | --- | --- |
| `modelGateway` 选项 | L119 / L125–138 `DockerModelGatewayOptions` | `hostSocketPath` + 可选 `containerSocketPath` / `llmBaseUrl` / `stripVendorSecrets` |
| 挂载接线 | L404–428：`-v ${hostSocket}:${containerSocket}`，并 `-e STAGENT_MODEL_GATEWAY_SOCKET=…`、可选 `LLM_BASE_URL` | **容器如何拿到网关地址**：Unix socket 挂载 + Env 指针（非供应商 URL/Key） |
| C1 剥离 | L447–`applyModelGatewaySecrets` / L469–`withModelGatewayEnv` | 供应商 `secretFiles` 在 gateway 模式剥离 |
| **网关档 `networkMode`** | L490–492：`policy === "DENY"` → **`"none"`**；注释 L487–488：即使配置了 `modelGateway` **仍只兑现 DENY→none** | **网关档下 `networkMode` 取值仍为 `none`**；可达性靠 socket IPC，**不等于** `EXPLICIT_TARGETS` |

### 1.3 对照

- `container-cli-executor.ts`（活路径 `daemon/worker/sandbox/…`）SAFE env 含网关指针键；本卡未改。
- 本卡**未改**任何产品文件。

## 2. 真容器实测结果（DoD b）

入口：产品 `DockerContainerHost({ modelGateway })` → `buildArgs(networkPolicy:"DENY")` → 强制 `--entrypoint sleep` 保持 Running → `docker inspect` / `docker exec`（同 P-148 先例）。镜像：OpenHands 钉死摘要（curl）+ `alpine:3.20`（wget/DNS）。

| 项 | 结果 | 证据 |
| --- | --- | --- |
| Docker 版本 | **29.6.1** | `p1-51-evidence/docker-version.json` |
| `HostConfig.NetworkMode` | **`none`** | `inspect-running-hostconfig.json` |
| 直连 https://example.com | **失败**（curl 6 DNS） | `probes.json` `direct-curl-https-example` |
| 直连 http://1.1.1.1 | **失败**（curl 7） | `direct-curl-http-1.1.1.1` |
| DNS getent example.com | **失败** | `direct-getent-example.com` |
| alpine wget/DNS/IP | **失败（应失败）** / NetworkMode none | `alpine-direct-egress.json` `ok=true` |
| 经网关白名单（容器→unix socket→mock） | **未通过**：curl **28 timeout** 8s | `gateway-allow-unix-socket` |
| 非白名单 403（容器→unix socket） | **未通过**：同样 timeout（未拿到 403 体） | `gateway-deny-unix-socket` |
| 宿主侧网关 allow/deny（同 Node socket，宿主机客户端） | **200 / 403** | `host-gateway-*-result.json`；见证 allow=1/deny=1 |
| 容器无供应商凭据 | **通过**：无 `LLM_API_KEY`/`OPENAI_*`；mock key 不在 env/values；`/run/secrets` 无 mock key | `container-env-credential-scan.json` / env probe |
| argv | `--network none` + socket 挂载；**无** mock key 明文 | `docker-run-argv-gateway.json` / summary |
| `EXPLICIT_TARGETS` | 仍抛 `NETWORK_TARGET_NOT_ALLOWED` | summary |
| Daemon 端口 | 测量前后 Listen 集合未增删（hint） | `daemon-ports-*.txt`（Mac 原件；重构包可能缺全文） |
| **`overall_ok`** | **`false`** | `summary.json` |

### 2.1 与 P-475 mock 对照（Q3）

| P-475 mock | 本卡真容器 |
| --- | --- |
| 宿主网关 allow 200 / deny 403 | **一致**（宿主侧） |
| 见证 allow/deny 计数 | **一致**（宿主侧请求） |
| argv `none` + socket 挂载 + 无 Key | **一致**（真 inspect/env） |
| 真容器经网关可达 | P-475 **未跑**；本卡 **失败（timeout）** |
| overall_ok | P-475 true（跳过真容器）→ 本卡 **false**（不强行核销） |

### 2.2 IPC 刻画（停工报审点）

见 [`p1-51-evidence/ipc-characterization.json`](./p1-51-evidence/ipc-characterization.json)：

- 产品路径：Node `http.Server.listen(unix socket)`（`ModelGatewayProxy`）。
- 容器访问该挂载 socket：**超时**。
- **对照**：同机同挂载模式下，**Python** `http.server` 绑 AF_UNIX → 容器 curl **200**。
- **对照**：裸 Node `http.createServer().listen(unix)` → 容器同样 **timeout**。
- 结论倾向：**Docker Desktop 29.6.1 上 Node listen(unix) 的跨边界 IPC 不可用**，不是 curl  alone 问题；属授权环境上的 **产品 G2 IPC 缺陷迹象**。
- **本卡未改产品代码**（readonly）；按停工点：**报审**，不自行修。

## 3. 建议的 L172 补记口径（本测量 PR **不改** ledger README）

> 真容器补测（TASK-P1.51 测量）：Docker 29.6.1 下 `NetworkMode=none`、直连/DNS 失败、容器无凭据、宿主侧网关 mock 200/403 已实证；**容器内经 Node unix socket 网关 allow/deny 超时未通过**（IPC 刻画见 p1-51-evidence）。**阶段 2 未完整核销**；阶段 3/4 继续挂账。不宣称 MODEL_GATEWAY 超出最小切片已完全建立。

正式写入留给回写 PR（且须当场重读行号——P1.52 回写可能先合入）。

## 4. 诚实口径

- **不**宣称阶段 2 完整核销；**不**提前核销。
- **不**兑现 `EXPLICIT_TARGETS`；**不**改 DENY 默认。
- **不**升格独立证据（第七次仍 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c4…` / tip `94882522…`；第六次仍 P-427）；不推翻 P-392。
- **不**自行修复 `model-gateway-proxy.ts` / `docker-container-host.ts`。
- 测量 PR **无**正式 `## P-478`、**无**卡面 COMPLETED。

## 5. 后续

1. Tina/母代理授权是否开修 IPC（或改 listen 实现）——超出本实测卡 writable。
2. 修复或改方案后重跑本脚本；`overall_ok=true` 再写出回写 PR 正式核销 L172。
3. Mac 恢复后可用隔离目录原件覆盖 `p1-51-evidence/` 全量文件。
