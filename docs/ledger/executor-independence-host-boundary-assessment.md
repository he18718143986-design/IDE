# 执行器独立性深化：Worker 与宿主进程边界评估（P-374）

> **报告元信息**
>
> - **类型**：评估型 docs 落盘，只出结论不施工；不改产品代码，不新建施工卡。
> - **授权来源**：Tina 点名「执行器独立性深化评估」，Scope C 残余挂账的宿主进程通信与特权最小化评估，估算 S~M。
> - **基线**：main `2e0be73e0727f37ad63419c369b77ac1e79a660d`（#492 squash 后）；以下代码结论均按该基线直读。
> - **操作者**：由我执行。
> - **范围**：只读 `daemon/worker/`、Daemon/MCP 与既有 Scope C 评估材料；报告、ledger 清单、changelog 和版本头为本次文档落点。

---

## 1. 结论摘要

**评估结论：Scope C 的“独立验收执行器”仍是残余挂账；当前代码已形成多种不同信任边界，不能概括为“Worker 都在宿主进程”或“Worker 已整体进程隔离”。**

- 内置 Managed AI Worker 是 Daemon 内的 TypeScript 对象，由派工工厂直接注入 `ScopedWorktreeGateway`、`CostMonitor`、模型客户端等对象；没有独立 Worker OS 进程或专用 IPC。
- OpenHands 受控执行路径由 Daemon 调用 Docker CLI，再由 Docker Engine 启动容器；经 `runInSandbox()` 进入容器、携带 `SandboxWitness`，不是与 Daemon 分离的独立宿主服务。该路径有明确挂载、网络、能力与资源围栏，但 Docker Engine/宿主仍属于可信计算基。
- Claude Code 与 cursor-agent 属宿主 CLI 适配器，不等同于受控派工执行器：默认注册表将它们登记为 `UNCONTROLLED_EXTERNAL` 且不挂受控派工工厂；不能把它们的存在写成 `SANDBOX_ENFORCED` 或受控 Worker 已落地。
- 因此，Scope C 原评估中“基线重跑与候选工作树共享上下文”的判断仍成立；但“命令执行器继承当前进程环境”不应无差别外推到全部现行 Worker 路径：受控命令、CLI 与 Docker 调用存在不同的环境组装方式。仍有通用 `spawnManaged()` 缺省继承 `process.env` 的接口后备行为，宜继续收紧调用契约。

**总判断：不建议将当前系统描述为具备物理独立验收或宿主特权隔离能力。** 受控 MCP/Gateway 和容器路径提供了有价值的应用层约束，但都不等同于独立进程信任边界；本报告不表示 P0/P1 风险解除，也不授权施工。

## 2. Scope C 挂账描述与现状漂移核对

既有 `docs/ledger/p0-13-baseline-acceptance-independence-and-recovery.md:110-145` 的 Scope C 聚焦 `executeBaselineRerun` 在候选工作树原位还原并运行、依赖 `node_modules`、环境变量共享，以及“零测试命令”错误；零命令放行已由 `daemon/guard/test-integrity.ts` 最小修补，影子基线工作树仍是中长期建议。这个范围不是对 Worker/Daemon 通信面或宿主权限的完整盘点。

本次按代码将旧口径拆开校正：

1. **仍成立的残余**：基线验收与候选改动仍存在共享执行上下文；既有报告提出 `shadow-baseline-worktree`，但本轮没有把该架构建议误写为已交付。
2. **需修正的概括**：`spawnManaged()` 的缺省 `env ?? process.env` 是通用回退（`daemon/worker/cli-host/process-host.ts:38-45`），但当前主要适配器会显式构造环境；Docker 客户端也通过白名单组装环境。故“所有 Worker 命令均继承完整 Daemon 环境”不是当前代码事实。
3. **新增评估面**：Managed AI 的进程内对象注入、Worker 工具经 Gateway 的函数调用、`/api/mcp` Loopback HTTP 鉴权、宿主 CLI 子进程与 Docker Engine/容器边界，均须分别评估，不能统称为 IPC。

## 3. 现状枚举（按实际执行形态）

### 3.1 Managed AI：同进程、受限对象接口，而非独立执行进程

- `daemon/worker/default-worker-registry.ts:59-76` 的 `managedAiDispatchFactory` 在进程内构造 `AiWorker`，直接注入 `gateway`、`costMonitor`、`modelClient` 与 `repoRoot`；`ai-worker.ts:25-40` 明确为 Daemon 侧模块且不引入子进程/原生 Shell 能力。
- `ai-worker.ts:196-203` 按合同授权挂载 Worker 工具；`worker-toolset.ts:69-121` 将读、写、列目录等调用转发到 `ScopedWorktreeGateway.callTool()`；其余 Worker 工具与分派定义见 `daemon/mcp/gateway.ts:681-799`。网关执行路径再做工作树/路径/工具授权、预算、运行时拦截与审计；这是一层应用内能力裁剪，不是 OS 身份隔离。
- 派工上下文类型 `daemon/worker/worker-dispatch.ts:104-127` 还包含合同、仓库根、Worktree 根、设计说明与可选 `ContainerHostPort`。这些是 TypeScript 对象引用，并非经过网络或进程间鉴权的消息边界。

### 3.2 宿主 CLI：Daemon 启动的子进程与管道

- `daemon/worker/cli-host/process-host.ts:38-45` 使用 `spawn()`，传结构化 `argv`、`shell:false`、工作目录、env 与 stdout/stderr 管道；`55-80` 通过分级信号终止进程。这里未使用 `fork()`、Node `child_process` IPC channel 或独立 Worker 服务协议。
- Claude Code 的启动环境由适配器显式重建：`daemon/worker/cli-host/claude-code-adapter.ts:343-371` 仅设置 PATH/HOME/LANG、Stagent Hook 配置及按需密钥/少量 provider 白名单变量；cursor-agent 同样重建专用 HOME 与有限 env（`cursor-agent-adapter.ts:382-389`）。这些 CLI 本身仍以 Daemon 用户权限运行，MCP/CLI 权限不自动构成 OS 级隔离。
- 默认注册表将 Claude Code 和 cursor-agent 标记为 `UNCONTROLLED_EXTERNAL`，不挂受控派工工厂（`default-worker-registry.ts:263-271`）。这条现状是重要安全降级边界，不代表已通过宿主执行器独立性验收。

### 3.3 Worker 与宿主通信通道、接口面

| 通道 | 当前实现 | 暴露能力与边界 |
| :--- | :--- | :--- |
| Managed AI → Gateway | 同进程函数调用；`mountWorkerTools()` 转 `ScopedWorktreeGateway.callTool()` | 合同授权的读写/删文件/目录/命令/完成声明等；网关按授权路径、命令别名、预算及运行时守卫检查。无独立 IPC 身份边界。 |
| 外部 CLI → Daemon MCP | 默认 Daemon host 为 `127.0.0.1`（`server.ts:657-664`），`/api/mcp` 接受 Bearer token；Worker 创建器注入随机 `mcpToken`（`server.ts:1140-1164`） | `mcpToken` 用于 `/api/mcp`，但 `isMcpAuthorized()` 也接受主 `sessionToken`（`server.ts:569-586`）；二者授权语义并非完全分离。`McpHttpServer` 默认 `allowedTools` 只有 `stagent_web_ingest`（`http-server.ts:76-86`），且按 allowlist 拒绝其他工具（`:189-199`）。需把当前默认 HTTP 暴露面与同进程 Gateway 的完整 Worker 工具集区分；本报告未把两者等同，也未声称 HTTP MCP 已接通写入工具。 |
| Daemon → 宿主 CLI | `spawnManaged()` → stdout/stderr/退出状态与进程信号 | 结构化 argv、`shell:false`、进程树回收有约束；通道本身不提供跨进程 Worker 身份认证或文件/网络权限隔离。 |
| Daemon → Docker Engine → 容器 | `DockerContainerHost` 经受控 `docker run` argv 调用宿主 Docker 客户端；容器 stdin/stdout/stderr/退出码 | 不挂宿主仓库根，只以任务 Worktree 为工作根；网络 `DENY` 使用 `--network none`；`--cap-drop ALL`、`no-new-privileges`、PID/内存/CPU 限额；密钥经短时 mode 0600 文件只读挂载而非普通 env。Docker 客户端 env 有白名单，但包含 Docker 连接配置。宿主 Docker Engine 仍是可信/高权限边界。 |

### 3.4 特权面（文件系统、网络、进程、密钥）

- **文件系统**：Managed AI 工具面由合同及 `ScopedWorktreeGateway` 裁剪；容器路径的挂载规格以 Worktree 为根，可将根只读、仅授权路径读写或设只读验收模式（`container-host.ts:598-640`）。`DockerContainerHost` 对输入再次验证后才创建容器（`docker-container-host.ts:406-437`）。然而 Daemon 本身仍能读写仓库、worktree、保险库及临时文件；同进程对象边界不隔绝这些宿主权限。
- **网络**：容器默认 `DENY`，Docker 实现明确指出逐目标 `EXPLICIT_TARGETS` / `USER_APPROVED` 无法由现有 `docker run` 路径兑现并会拒绝（`docker-container-host.ts:30-39`）。宿主 CLI 适配器并非由该容器网络围栏包裹；当前默认不进入受控派工面。
- **进程**：Daemon 可启动外部 CLI、Docker 客户端和受授权验证命令。受控命令经网关别名与策略组装；宿主 CLI 仍具有运行 Daemon 用户可用的本地进程/文件能力。Docker 容器路径使用结构化 argv，不走本地回退。
- **密钥**：Daemon 持有运行时模型密钥/保险库能力。Claude/Cursor 外部 CLI 仅按各自适配器配置注入所需密钥；OpenHands 模型密钥经短时 secret 文件进入容器，普通容器 env 只留白名单变量（`openhands-adapter.ts:191-208`、`docker-container-host.ts:93-109,114-124`）。被注入容器的密钥在容器生命周期内仍对容器内 Worker 可读；这属于显式授权，不应表述为 Worker 完全无密钥权限。

## 4. 缺口分析与三分类结论

### A. 建议修证项（记录挂账，后续须另行点名；本 PR 不施工）

1. **基线验收执行环境继续独立化**：保留 Scope C 原建议，评估并另立卡实现影子基线 Worktree/可复现依赖快照与最小 env，避免在可变候选目录原位还原后执行。此项解决验收与被验收变更共享执行上下文，不等同于把所有 Worker 都移出 Daemon。
2. **固化子进程环境的最小权限契约**：`spawnManaged()` 允许未传 env 时继承完整 `process.env`；当前主要适配器显式传 env，但通用入口应由后续卡核查全部调用者并考虑强制显式/白名单输入。现有证据不足以断言当前这些调用已泄漏密钥，故定性为防回归修证建议，不是已证实泄漏。
3. **核实 MCP Worker 授权矩阵**：Worker Token 与主 Session Token 都能访问 `/api/mcp`；同时默认 HTTP MCP allowlist 仅含 `stagent_web_ingest`。应明确外部 CLI Worker 的实际目标工具集、鉴权主体与按任务/合同授权的粒度，再决定是否拆分操作员与 Worker 授权、调整逐会话 allowlist。当前是权限策略/接口一致性待核，不将它直接写成未授权访问漏洞。

### B. 可接受项（按现行边界维持，不视为独立执行器交付）

1. **Managed AI 进程内工具封装**：用于受控派工时，模型产物经合同授权的工具面进入 Gateway，且有范围、预算和运行时守卫；应用层限制与信任边界相符。它不是对任意恶意宿主代码的安全隔离，不需假称为子进程。
2. **容器路径的 fail-closed 围栏**：`SANDBOX_ENFORCED` 要求可用 `ContainerHostPort`、唯一 `runInSandbox()` 执行路径与见证；宿主不可用不回退本地执行。容器挂载/网络/能力/资源围栏是有效纵深防御；其可信前提仍是 Daemon 与 Docker Engine/内核，不扩张为“完整合同级宿主特权隔离”。
3. **宿主 CLI 不作受控 Worker 证据**：Claude Code 与 cursor-agent 当前标为 `UNCONTROLLED_EXTERNAL` 且无默认受控派工工厂，维持该限制可避免将“能启动 CLI”误记为“受控执行”。

### C. 待设计项（先定信任模型，不直接修证）

1. **真正独立执行器的边界与协议**：若需要抵御候选代码或 Worker 对 Daemon 宿主的影响，应设计独立 OS 进程/用户、工作目录与只读依赖快照、最小化环境/密钥、会话级认证 IPC/RPC、取消与超时、输出大小/审计、崩溃清理及 fail-closed 行为。需比较进程隔离、容器执行验收、独立 VM/远端执行服务的成本；本报告不指定其中任一为已拍板实现方案。
2. **容器引擎宿主信任与二次隔离**：决定威胁模型是否覆盖 Docker Engine socket/daemon、宿主内核、运行时逃逸与临时密钥。若覆盖，需另评估无特权运行时、专用 VM 或隔离执行节点；现状 `SANDBOX_ENFORCED` 容器约束不能自动证明这些风险已消除。
3. **统一 Worker/管理员凭证模型**：为主会话、Worker 会话及每个合同定义不同身份、可调用工具、工作树、有效期与撤销语义，并核对 `/api/mcp` 默认 allowlist 与同进程 Gateway 工具目录的一致性。

## 5. 范围边界、验证与状态

- 本报告为**源码静态评估**：前置直读了 `daemon/worker/` 结构、Worker 适配器、派工、MCP/Gateway、宿主进程及 Docker 容器路径，并对照既有 Scope C 文档；未做运行时进程跟踪、MCP 实际请求捕获、Docker 真机测试或密钥注入测试。运行时行为不得由静态类型/注释代替证明。
- 只改本报告、`docs/ledger/README.md`、`docs/specs/development-tasks-changelog.md`、`docs/specs/development-tasks.md` 的文档登记；无产品代码、无 active 卡/施工卡更改。
- P-374 顺延，P-285 未占用、不改号；版本头条数沿用 changelog 的“第 358 条”，可见编号 `189.`。既有两套编号口径差异仍按 P-373 裁定登记为低优先级，不在本 PR 修正。
- **状态维持**：合同 `MERGED`、端到端闭环走通一次口径不变；P0/P1 仍为专项收敛、剩余项挂账，不宣称风险完全解除；CI.2 Hold（P-245）；活发送/§3.3/D.1e/S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；`multi-worktree-cross-talk` 挂账不动；J.53–J.62 保持关闭；J.22 无可开工对象；#344 遗留分支不动；本评估不产生施工卡或施工授权。

### 主要源码与既有记录锚点

- `daemon/worker/ai-worker.ts:25-40,172-203`；`daemon/worker/default-worker-registry.ts:59-76,174-283`；`daemon/worker/worker-dispatch.ts:104-127`。
- `daemon/worker/worker-toolset.ts:69-121`；`daemon/mcp/gateway.ts:681-803`。
- `daemon/worker/cli-host/process-host.ts:38-45,67-118`；`daemon/worker/cli-host/claude-code-adapter.ts:343-371,380-385`；`daemon/worker/cli-host/cursor-agent-adapter.ts:382-389`。
- `daemon/server.ts:657-680,949-951,1140-1165,6156-6165`；`daemon/mcp/http-server.ts:70-107,189-216`。
- `daemon/worker/cli-host/docker-container-host.ts:22-39,93-145,255-355,400-454`；`daemon/worker/cli-host/openhands-adapter.ts:191-245`；`daemon/worker/sandbox/container-host.ts:154-199,572-592,598-640`。
- 既有 Scope C 记录：`docs/ledger/p0-13-baseline-acceptance-independence-and-recovery.md:110-145`；总账现状：`docs/ledger/p0-closure-audit.md:36,79`。
