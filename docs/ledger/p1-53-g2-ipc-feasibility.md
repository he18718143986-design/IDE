# TASK-P1.53 评估报告：G2 IPC 修复可行性（只读直读不施工）

> **卡**：TASK-P1.53 · 评估型（只读直读不施工）· 估算 M · P1
> **基线 official main**：`b9bb5487`（[#641](https://github.com/he18718143986-design/IDE/pull/641) / P-479 完工回写 + P-480 立卡）
> **本 PR 角色**：只落本专项报告（对齐 #625 / #631 评估 PR「只交报告、不正式闭卡」）。
> **P 号**：标题/提交预占 **P-481**。当场实读：changelog 首条为 `## P-480`；版本头最新条为可见 `295.` / P-480（第 464 条，见 `development-tasks.md` L216）；全仓 `docs/` 无 `P-481`。故 P-481 对应版本头第 **465** 条、可见编号 **`296.`**（可见序号 `296.` ≠ 历史编号 P-296）。**P-285 未占用、不改号**。changelog / 版本头 / 矩阵 / 索引 / Sprint / ledger L172 正式条**留给完工回写 PR**（同 #631→#632 先例）。
> **操作者**：由我执行。
> **开放问题默认**：Q1 不跑新实测（本报告全部为直读与推理，**无新容器实验**）；Q2 Linux 原生 Docker 行为**未验证**；Q3 方案由 Tina 拍板，施工另立卡。
> **诚实口径**：不施工；不改产品代码与测试；不选定方案；不改 DENY 默认；不宣称阶段 2 已核销或 MODEL_GATEWAY 已建立；不真调供应商；不升格独立证据（第七次仍 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍 P-427）；不推翻 P-392；不提前核销。

---

## 0. 结论摘要

1. **产品接线现状（直读确认）**：`ModelGatewayProxy` 在 unix 档用 Node `http.Server.listen(socketPath)`（`model-gateway-proxy.ts` L269–279）；`DockerContainerHost` 在网关档把宿主 socket `-v` 挂到 `/run/model-gateway/sock` 并注入 `STAGENT_MODEL_GATEWAY_SOCKET`（`docker-container-host.ts` L404–430）；`networkMode()` 只兑现 `DENY→none`，网关档不例外（L483–497），非 DENY 直接拒绝。
2. **新发现（直读推断，待实测确认）**：P1.51 测量脚本把网关**起在脚本自身的 Node 进程内**（`p151-…-measure.mts` L202–241 `gateway.start()`），而容器内 curl 探针经 **`spawnSync("docker", ["exec", …])`** 同步执行（L75–86 `dockerOut`、L561–562 探针循环）。`spawnSync` 在子进程结束前**阻塞整个 Node 事件循环**，同进程内的网关在 curl 的 8 s `--max-time` 内无法 accept/读请求/回包，curl 恰好表现为 **`(28) … with 0 bytes received`**。这一解释与全部已记录观测一致：
   - 宿主侧 allow/deny 200/403 成功——`hostHit()` 走异步 `http.request`（L251–281），事件循环未被阻塞；
   - Python AF_UNIX 对照 200——Python 服务器是**独立进程**，不受脚本事件循环阻塞影响；
   - curl 报 28（超时）而不是 7（连不上）——内核/转发层已完成 connect，只是用户态服务端没处理；
   - 「裸 Node 同样超时」——`ipc-characterization.json` 未记录裸 Node 对照的运行方式（证据为 Mac 断连后会话重构），若同样是「同进程起服务 + `spawnSync` 跑 `docker exec`」，则是同一线束假象。
   **因此「Node `listen(unix)` 经 Docker Desktop bind mount 从容器不可达」在现有证据下不能成立为已确认的产品缺陷**；它可能是测量线束假象。本结论只来自直读，**须一次新实测才能确认或推翻**（Q1 下本卡不跑）。
3. **产品路径本身**：`DockerContainerHost.run()` 用异步 `spawnManaged` 起 `docker run`（L580），不会长时间阻塞事件循环；但 `probe()`（L269，`docker info`，≤5 s）与 `cleanupContainer()`（L694，`docker rm -f`，≤5 s）仍是 `spawnSync`。另外，**当前产品代码里没有任何 Daemon 装配实例化 `ModelGatewayProxy`**（全仓只有 `scripts/manual/p150-…`、`p151-…` 与 `tests/daemon/p1-50-model-gateway.test.ts` 引用），G2 网关尚未接进真实派工链。日后若网关与这些同步调用同进程运行，会出现最长约 5 s 的服务停顿（潜在风险，非本次超时主因）。
4. **候选方案在 `NetworkMode=none` 下的核对**（§3 详表）：O0 根因定位**与 none 完全兼容**、改动最小；O1 TCP 经 `host.docker.internal` **与 none 冲突**（none 下容器只有 loopback）；O2 sidecar 中继**可保持 agent 容器 none**，但改动面大；O3 网关进容器网络命名空间**会破坏 none 或 C1**；其它候选（stdio 管道、Docker Desktop host-services 套接字）如实列出，均不推荐或未验证。
5. **建议（只出不选定）**：见 §4。核心是先用一次低成本判别实测分清「线束假象」还是「平台缺陷」，再决定是否需要 O2 这类结构性方案。由 Tina 拍板。

---

## 1. DoD (a)：直读结论（基线 `b9bb5487`，行号当场实读）

### 1.1 `daemon/worker/cli-host/model-gateway-proxy.ts`（readonly）

| 点 | 行号 | 结论 |
| --- | --- | --- |
| 容器内 socket 约定 | L27 `MODEL_GATEWAY_CONTAINER_SOCKET_PATH = "/run/model-gateway/sock"` | 容器侧网关地址 |
| Env 指针键 | L30 `MODEL_GATEWAY_SOCKET_ENV_KEY = "STAGENT_MODEL_GATEWAY_SOCKET"` | 只传路径，不是 Key |
| 监听类型 | L32–34 `ModelGatewayListen = tcp \| unix` | 产品同时支持 loopback TCP 与 unix |
| 默认监听 | L240 `listen ?? { kind: "tcp", host: "127.0.0.1", port: 0 }` | 未指定时为宿主 loopback TCP（容器在 none 下不可达） |
| 见证网络模式 | L78 类型字面量 `"none"`；L248 `network_mode_effective: "none"` | **硬编码** `none`；任何放宽网络档的方案都须改见证 |
| unix 启动 | L260–293 `start()`；L269–279：存在旧文件则 `unlinkSync`（L272），再 `server.listen(socketPath)`（L276） | 每次启动新建 socket inode；未设权限位（沿用进程 umask） |
| 停止 | L295–311 `stop()`：`close` 后 `unlinkSync` socket | 重启网关会替换 inode |
| 请求处理 | L263–265 `http.createServer` → `handle()`（L327 起） | 单进程事件循环处理；同进程同步阻塞会令其停摆 |

### 1.2 `daemon/worker/cli-host/docker-container-host.ts`（readonly）

| 点 | 行号 | 结论 |
| --- | --- | --- |
| 选项 | L119 `modelGateway?`；L125 起 `DockerModelGatewayOptions`（`hostSocketPath` 等） | 宿主 socket 路径由调用方给出 |
| `--network` | L345–346 `"--network", this.networkMode(input)` | 网络档统一经 `networkMode()` |
| 挂载接线 | L404–430：L407 `path.resolve(gw.hostSocketPath)`（**不做 realpath**）；L416 `-v ${hostSocket}:${containerSocket}`（无 `:ro`）；L420–422 `-e STAGENT_MODEL_GATEWAY_SOCKET=…`；L423–429 可选 `LLM_BASE_URL` | 容器拿到网关的唯一途径是这条 bind mount |
| C1 剥离 | L447–466 `applyModelGatewaySecrets` | 网关档剥离供应商 `secretFiles` |
| Env 指针 | L469–481 `withModelGatewayEnv` | 只写指针 |
| **网络模式** | L483–497：L490–492 `DENY → "none"`；L493–496 非 DENY 抛 `NETWORK_TARGET_NOT_ALLOWED` | **网关档下 `networkMode` 仍为 `none`**；不存在「网关档放宽网络」的代码路径 |
| 运行 | L580 `spawnManaged`（异步） | 产品 `docker run` 不阻塞事件循环 |
| 同步调用 | L269 `probe()` `spawnSync docker info`（默认 5 s 超时）；L694 `cleanupContainer()` `spawnSync docker rm -f`（5 s 超时） | 若网关与之同进程，存在短时停顿风险 |

### 1.3 其它 readonly 对照

- `daemon/worker/sandbox/container-cli-executor.ts` L63：SAFE env 白名单含 `STAGENT_MODEL_GATEWAY_SOCKET`；L69/L77/L138：`omitVendorSecrets` 使 Key 不进容器。未改。
- `daemon/pipeline/orchestrator.ts` L352–353 网关见证快照字段；L1081–1087 注入入口；L2860–2865 合并进 `sandbox_witness`；L3210–3230 `createSandboxModelGatewayClient` 宿主侧仍失败关闭（`E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`）。未改。
- **装配缺口**：`ModelGatewayProxy` 只被 `scripts/manual/p150-model-gateway-measure.mts`、`scripts/manual/p151-model-gateway-real-container-measure.mts`、`tests/daemon/p1-50-model-gateway.test.ts` 引用，Daemon 未装配。

### 1.4 P1.51 测量线束（readonly：`scripts/manual/p151-model-gateway-real-container-measure.mts`）

| 点 | 行号 | 结论 |
| --- | --- | --- |
| 导入 | L17 `import { spawn, spawnSync } from "node:child_process"` | 两种都用 |
| 同步 docker 封装 | L75–86 `dockerOut()` = `spawnSync("docker", args, { timeout: 120_000 })` | 阻塞事件循环直到 docker 客户端退出 |
| socket 位置 | L202–203 `mkdtempSync(os.tmpdir()/p151-measure-)` + `gw.sock` | macOS 下为 `/var/folders/…`（真实路径 `/private/var/folders/…`） |
| 网关同进程 | L205–241 `new ModelGatewayProxy({ listen: unix })` + `await gateway.start()`；mock 上游 L197–200 亦同进程 | 网关与 mock 上游都在脚本进程 |
| 宿主侧对照 | L251–281 `hostHit()` 异步 `http.request({ socketPath })` | 事件循环空闲 → 200/403 |
| 容器探针 | L492–535 `curl --unix-socket … --max-time 8`；L561–562 `dockerOut(["exec", name, ...probe.argv])` | 探针执行期间事件循环被阻塞 → 网关无法服务 |
| 结果 | `probe-raw.txt`：`gateway-allow/deny-unix-socket` status 28，`0 bytes received` | 与「事件循环阻塞」预期完全一致 |

对照 P1.51 报告 `p1-51-model-gateway-real-container.md` L71–79（§2.2 IPC 刻画）：该节把超时归因于「Docker Desktop 29.6.1 上 Node listen(unix) 跨边界不可用」，但未考虑同进程同步阻塞；裸 Node 对照（L78）的运行方式未入证据。**本报告不改 P1.51 报告与证据原文**（readonly），只给出替代解释与判别建议。

---

## 2. 根因假设清单（O0 展开）

| # | 假设 | 与现有观测的吻合度 | 判别方式（需另授权实测） |
| --- | --- | --- | --- |
| H1 | **测量线束假象**：网关同进程 + `spawnSync docker exec` 阻塞事件循环 | **完全吻合**（28 而非 7、0 字节、宿主异步 200/403、Python 独立进程 200） | 把探针改为异步 `spawn`，或把网关放到独立子进程，其余不变重跑 |
| H2 | Docker Desktop 文件共享层（VirtioFS 等）对 Node 创建的 socket 转发异常 | 部分吻合；但难以解释 Python 同模式 200（两者都是普通 AF_UNIX `bind+listen`） | H1 排除后，同目录分别用 Node/Python 独立进程监听对照 |
| H3 | 路径差异：`/var/folders` 符号链接 vs Python 对照所用目录（未记录） | 无法评估（对照路径未入证据） | 记录并统一路径（含 `fs.realpathSync` 后路径）对照 |
| H4 | socket 权限/umask 差异 | 弱：curl 已 connect，权限问题通常表现为 EACCES 而非超时 | 对照 `ls -l` 权限位 |
| H5 | inode 替换（容器启动后网关重建 socket） | 不适用于本次（L241 先 start，后 `docker run`）；但对产品「网关重启而容器仍在跑」场景是真实风险 | 产品设计时考虑挂目录而非挂文件 |

---

## 3. DoD (b)：候选方案 × `NetworkMode=none` 约束逐项核对

约束口径：DENY 默认（Docker 只兑现 `DENY→none`）、C1（供应商 Key 只在宿主进程）、W1（精确域名白名单）、E1（见证记 `egress_via=model_gateway`、`network_mode_effective=none`）。

| 方案 | 做法 | `none` 下可行性 | C1 / W1 / E1 | 改动面（readonly 命中） | Linux 原生 vs Docker Desktop | 风险 | 粗估 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **O0a** 线束修正（若 H1 成立） | 测量脚本改异步 `spawn` 或网关独立进程后重跑 | **完全兼容**，拓扑不变 | 全不变 | 仅 `scripts/manual/` 新脚本或修订版（P1.51 脚本本卡 readonly → 另立卡 writable）；**产品零 diff** | 两边都应可用；Linux 原生**未验证** | 若 H1 不成立则只是排除一项 | S |
| **O0b** 产品侧加固（与 O0a 可并行） | 网关跑独立子进程 / worker，或把 `probe()`、`cleanupContainer()` 改异步；socket 改挂**目录**而非文件；`realpath` 化宿主路径 | **完全兼容** | 不变 | `model-gateway-proxy.ts` / `docker-container-host.ts`（**均 readonly，须另立施工卡**）+ Daemon 装配 | 同上 | 低；增加进程管理 | M |
| **O1** TCP 经 `host.docker.internal` | 网关听宿主 TCP，容器经 `host.docker.internal:port` 访问 | **冲突**：`none` 下容器只有 loopback，无路由、无 DNS，`host.docker.internal` 不可解析不可达；必须改 bridge/自定义网络，而 `networkMode()` L493–496 对非 DENY 直接拒绝 | 放宽后容器获得**通用出站**（Docker 无按目标过滤），W1 只能约束经网关的流量、约束不了绕行；E1 硬编码 `none`（L78/L248）变为失真 | `docker-container-host.ts`（readonly）+ 见证 schema + 外部出口防火墙 | Linux 原生需 `--add-host host.docker.internal:host-gateway` | **高**：打破 DENY 默认，任意出站 | M–L（含出口防火墙则 L） |
| **O2** sidecar 中继容器 | agent 容器保持 `none`，与 sidecar 共享**命名卷**；sidecar 在卷内（Docker VM 内部，不跨宿主文件共享层）监听 unix socket，再转发到宿主网关（sidecar 用 bridge + `host.docker.internal`，或挂宿主 socket） | **agent 侧兼容**：agent 仍 `none`，只见卷内 socket | C1：Key 仍在宿主网关，sidecar 不持 Key 可保持；W1 仍在宿主网关执行；E1 需新增中继跳点字段；sidecar 自身有出站面（应限定只达宿主网关，但 Docker 不能按目标限制，须靠 sidecar 代码 + 防火墙） | `docker-container-host.ts`（readonly）新增 sidecar 生命周期、卷管理；新镜像；见证 schema | 两边架构一致；若 sidecar→宿主仍走挂载 socket，则跨边界问题未消失（依赖 H1/H2 结论） | 中：组件变多、生命周期与清理复杂 | L |
| **O3** 网关在容器网络命名空间内 | (i) `--network container:<gw>` 让 agent 共享网关容器 netns；或 (ii) 网关容器化，agent 与网关同在 `--internal` 网络 | **冲突**：(i) agent 继承网关容器全部网络能力（网关要出站 → agent 也能出站），实质不是 none；(ii) 网络档变成自定义 internal 网络而非 none，`networkMode()` 现拒绝 | C1：Key 须进网关容器 → 违背「Key 只在宿主进程」；E1 `none` 失真 | `docker-container-host.ts`（readonly）+ 网关容器化 + 见证 | 两边一致 | **高**：破坏 none 或 C1 | L |
| **O4** stdio / 管道 IPC | 网关经 `docker run -i` 的 stdin/stdout 帧协议与容器通信，容器内 shim 把 HTTP 转成帧 | **兼容**（不用网络） | C1/W1 不变；E1 需记新通道 | 产品 + 容器内 shim + OpenHands 适配；与现有 stdout 采集冲突 | 两边一致 | 中：协议自研、与日志流复用冲突 | L |
| **O5** Docker Desktop host-services 特殊套接字 | 借用 Desktop 提供的特殊转发路径 | **未验证**；Docker Desktop 公开文档只提供 ssh-agent 等特定套接字，不是通用机制 | — | — | 仅 Desktop，Linux 不适用 | 依赖未公开行为 | 不推荐 |

**`none` 约束结论**：保持 agent 容器 `none` 的方案只有 O0a、O0b、O2、O4；O1、O3 与 `none` 或 C1 直接冲突，只有在 Tina 明确放宽网络档或凭据边界时才可考虑。

**Linux 原生 Docker（Q2）**：bind mount 的 unix socket 在原生 Linux 与容器同内核，通常可直接连通，但**本仓未验证**，如实标为未验证；Docker Desktop 下的结论同样以 H1 判别实测为前提。

---

## 4. DoD (c)：建议（只出不选定，由 Tina 拍板）

供 Tina 选择的路径（按成本从低到高，不代表已选定）：

- **路径 A：先判别（O0a）**。另立实测卡，授权一次小范围重跑：探针改异步 `spawn`（或网关放独立子进程），其余与 P1.51 相同，并补记裸 Node / Python 对照的完整运行方式与路径。若通过，说明 G2 IPC 产品接线本身可用，阶段 2 可按新证据另行回写（届时才谈核销，本报告不预判）；若仍超时，再按 H2–H4 继续定位。
- **路径 B：直接产品加固（O0b）**。不论 H1 是否成立，网关将来接入 Daemon 时都应避免与同步 `spawnSync` 同进程，并考虑挂目录、`realpath` 化路径；须另立施工卡（命中 readonly）。可与 A 并行或在 A 之后。
- **路径 C：结构性方案（O2）**。仅在 A 证明 Docker Desktop 跨边界 unix socket 确实不可用时才值得投入；保持 agent `none` 与 C1，但改动面 L。
- **不建议在当前约束下采用 O1 / O3**：两者需放宽 DENY/`none` 或把 Key 放进容器，与阶段 2 的设计前提冲突。

---

## 5. DoD (e)：ledger L172 补记建议口径（本 PR **不改** ledger README，正式写入留给完工回写 PR，行号届时当场重读）

> TASK-P1.53 评估完成（P-481）：直读确认网关档仍 `DENY→none`、容器经 bind mount unix socket 访问宿主网关；**P1.51 超时可能为测量线束假象**（网关与 `spawnSync docker exec` 同进程，事件循环阻塞），未经实测确认；候选 O0/O1/O2/O3 等已逐项核对 `none` 约束，建议只出不选定。阶段 2 **仍不核销**；Linux 原生 Docker 未验证；阶段 3/4 继续挂账。

---

## 6. 停工点核对

- 本报告**未改产品代码**、未跑新实测、未命中 readonly 写入。
- §0-2 / §2 H1 的结论属「须新实测才能成立」类：按卡面停工点，本报告以 docs PR 形式推送并**报审**，由 Tina 决定是否授权判别实测（路径 A）或其它路径；本卡不自行推进。
- 与既有台账的关系：L172 现记「G2 IPC 缺陷：Node `listen(unix)` 经 Docker Desktop bind mount 从容器不可达」，本报告提出替代解释但**不改写**该行；是否修订表述留给完工回写并由 Tina 确认。
