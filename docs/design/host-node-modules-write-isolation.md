# Host Node Modules Write Isolation — Threat Boundary & Design Decision

> **文档性质：设计决策交付物 + A+B 组合方案实施设计（仅设计，不是实施计划，不含已实施的代码修改）。**
>
> 本文做威胁边界分析、方案比较、设计决策建议与仅设计的 A+B 实施设计。未授权也未进行任何生产代码修改、测试执行、worktree 创建、依赖安装、Daemon/进程/合同/密钥或 Git 写操作；本轮仅修改本设计文档。
>
> **本轮修订（A+B 设计更新）**：补充 §6.2 容器内 `node_modules` 穿透机制修正、§8 方案 D、§9 矩阵更新、§11 验收断言与 §12 风险清单；更新 §5-A 为“Worker 路径 overlay DISABLED 已 VERIFIED；Docker bind source symlink 运行时行为仍为残余 NEEDS VERIFICATION”，B/C/D 保持开放；新增 §15《A+B 组合方案实施设计（仅设计，不实施）》。
>
> **源码基线**：行号基于当前工作区 `/Users/tina/IDE-phase2-acceptance`（HEAD `cf54b07347771c18c87e57e2e90bd26468cb177a`）核对；相关文件与已合并的隔离验收仓库基线 `03ae9ea38e4d898f831c085f9f26791afe30829f` 在同一行号处一致（如逐项所列）。

## 分类图例

| 标签 | 含义 |
|---|---|
| **VERIFIED** | 已由本仓库源码具体文件/行号直接证实的事实 |
| **DESIGN PROPOSAL** | 本文提出的设计选项/决策建议，未实现、未获实施授权 |
| **NEEDS VERIFICATION** | 现有信息不足或需要独立运行/跨平台实测才能确定，保持开放 |
| **BLOCKED** | 当前实现/设计无法建立所需安全属性，不能作为已满足的安全边界 |

---

## 1. 背景与问题陈述

- **[VERIFIED]** 系统默认合同 Worker 档位为 `GATEWAY_ENFORCED`（`src/lib/contract.schema.ts:721-726`：`DEFAULT_WORKER_SPEC.control_mode = "GATEWAY_ENFORCED"`），合同工厂 `createContractDraft` 默认使用该集合（`src/lib/contract.schema.ts:813`）。
- **[VERIFIED]** `control_mode` 枚举为 `GATEWAY_ENFORCED | SANDBOX_ENFORCED | UNCONTROLLED_EXTERNAL`（`src/lib/contract.schema.ts:268-273`）；`UNCONTROLLED_EXTERNAL` 不得进入可执行生命周期（`src/lib/contract.schema.ts:617-629`）。
- **[VERIFIED]** `creation_mode` 由服务端在创建合同时写入：带 `confirmation_id` → `SEALED_SPEC`，否则 `LEGACY_DIRECT`（`daemon/http/contract-routes.ts:218-223`）；这不会改变默认合同工厂对 `worker_spec` 的默认值。
- **[VERIFIED]** 默认 `GATEWAY_ENFORCED` 的合同验证/T/I 义务命令在宿主通过 `ScopedWorktreeGateway → runCommand → spawn` 执行（见 §2 证据链），而依赖准备可能把 `worktree/node_modules` 建为指向 host `node_modules` 的普通 symlink（`daemon/deps/resolver.ts:29-33,79-81`）。
- **[VERIFIED]** 因此存在明确暴露点：worktree 内运行的宿主进程可沿 `node_modules` symlink 写入 host 仓库依赖目录；当前写保护探针只检查 `.stagent` 且只对临时子目录 chmod（`daemon/deps/write-protection-probe.ts:16-21,23-88`、`daemon/deps/strategy.ts:79-95`），不能证明 host `node_modules` 不可写。
- **[VERIFIED]** `approve()` 对真实 `worktreePath` 重新执行 `planDependencyStrategy`（`daemon/pipeline/orchestrator.ts:2649-2670`），预检无法约束实际执行阶段的依赖决策；上一轮 P2 设计已将其标记为 B1/B3 阻断（见同目录 `p2-evidence-trust-isolation-fixture-gate.md`）。
- **本文问题陈述（DESIGN PROPOSAL）**：确定“宿主依赖目录写隔离（Host Node Modules Write Isolation）”的威胁边界，比较强制容器、禁止 host symlink/独立副本、Host OS 级隔离等方案，并明确当前状态、验收断言与后续授权边界。本文不提供实施补丁。

---

## 2. 威胁模型（含证据链图）

### 2.1 威胁模型定义

- **资产**：host 仓库（`repoRoot`）的 `node_modules`（依赖完整性、供应链/构建产物）以及更一般的 host 工作区与凭据边界。
- **攻击面/威胁主体（DESIGN PROPOSAL / 边界假设）**：合同 `verification_spec.commands` 或 T/I 义务命令所执行的代码被视为不可信/不受完全信任的代码；在默认 `GATEWAY_ENFORCED` 模式下它由 Daemon 以宿主用户权限直接 spawn，具备该用户的文件系统写权限。
- **暴露前提（VERIFIED 部分）**：
  1. 合同默认 `GATEWAY_ENFORCED`（`src/lib/contract.schema.ts:721-726,813`）；
  2. 命令经 Gateway 传入 `runCommand`，`cwd = worktreeRoot`，`shell:false`，宿主直接 `spawn`（`daemon/mcp/gateway.ts:342,2191-2193`；`daemon/runner/command-runner.ts:548-556`）；
  3. 依赖策略若为 `SHARED_SYMLINK`，则 `worktree/node_modules` 为普通 symlink 指向 host `node_modules`（`daemon/deps/resolver.ts:29-33,79-81`）；
  4. 子进程写 `node_modules/...` 时由 OS 解析 symlink 到 host 目录，宿主用户对普通目录有写权限时可修改 host 依赖。
- **[BLOCKED] 当前结论**：在该威胁模型下，当前实现无法建立“worktree 内执行的进程不能写 host `node_modules`”这一安全属性；`GATEWAY_ENFORCED` 的白名单/环境过滤/scope 审计不能替代文件系统写隔离（见 §3、§4、§5）。

### 2.2 证据链图（VERIFIED 行号）

```text
合同默认档位
  DEFAULT_WORKER_SPEC.control_mode = "GATEWAY_ENFORCED"
    [src/lib/contract.schema.ts:721-726]
    createContractDraft -> worker_spec: {...DEFAULT_WORKER_SPEC, ...(params.workerSpec ?? {})}
    [src/lib/contract.schema.ts:770,813]
  control_mode 枚举 GATEWAY_ENFORCED/SANDBOX_ENFORCED/UNCONTROLLED_EXTERNAL
    [src/lib/contract.schema.ts:268-273]
  UNCONTROLLED_EXTERNAL 不得进入执行状态（schema 不变式）
    [src/lib/contract.schema.ts:617-629]
  creation_mode 由服务端判定（LEGACY_DIRECT / SEALED_SPEC）
    [daemon/http/contract-routes.ts:218-223]
        │
        ▼
依赖准备（approve 内，真实 worktreePath）
  approve: createTaskWorktree -> prepareDependencies
    [daemon/pipeline/orchestrator.ts:795-806]
  prepareDependencies -> planDependencyStrategy({repoRoot, worktreePath})
    [daemon/pipeline/orchestrator.ts:2649-2670]
  probeWriteProtection 的目标是 repoRoot/.stagent（不是 node_modules）
    [daemon/deps/strategy.ts:79-95]
  probe 只对临时子目录 .stagent-wp-probe-* chmod 0555 并尝试写入
    [daemon/deps/write-protection-probe.ts:23-88]
  SHARED_SYMLINK -> mountDependencySymlink -> fs.symlinkSync(host/node_modules, worktree/node_modules)
    [daemon/deps/resolver.ts:29-33,79-81]
  （probe 不能证明 host node_modules 只读，也不限制 symlink 目标写入）
        │
        ▼
命令执行（默认 GATEWAY_ENFORCED）
  execute/verification loop: gateway.callTool("stagent_exec_command", {...}, {internal:true})
    [daemon/pipeline/orchestrator.ts:1439-1448]
  invokeObligationCommand -> gateway.callTool("stagent_exec_command", {...}, {internal:true})
    [daemon/pipeline/orchestrator.ts:2139-2147]
  仅当 control_mode === "SANDBOX_ENFORCED" 才包 verificationRunner
    [daemon/pipeline/orchestrator.ts:1449-1461,2148-2154]
  Gateway 默认 commandExecutor = runCommand
    [daemon/mcp/gateway.ts:342]
  allowedCommands 来自 contract.verification_spec.commands（约束命令字符串，不约束文件写入）
    [daemon/mcp/gateway.ts:2079-2088]
  commandExecutor(command, { cwd: this.worktreeRoot, ... })
    [daemon/mcp/gateway.ts:2189-2202]
  runCommand -> spawn(executable, args, { cwd: options.cwd, shell:false, detached:true, ... })
    [daemon/runner/command-runner.ts:545-556]
        │
        ▼
宿主机文件系统：`<worktree>/node_modules/<path>` 经 symlink 解析到 `<hostRepo>/node_modules/<path>`
  （宿主用户权限下可写；无 OS 级只读/挂载限制；probe 未覆盖该路径）
```

### 2.3 威胁模型边界说明

- **[DESIGN PROPOSAL] 本文聚焦**“contract execution（含 verification / T/I obligation / 默认 Worker 相关执行）是否能写 host `node_modules`”；不是对全部 host 文件系统、进程、网络、凭据的通用隔离认证。
- **[VERIFIED / 边界]** 当前 `GATEWAY_ENFORCED` 名称仅指 Tool/命令经 Gateway 做授权/白名单/审计，不等于 OS 级文件系统隔离：Gateway 将命令交 `runCommand` 直接 spawn（`daemon/mcp/gateway.ts:342,2191-2193`、`daemon/runner/command-runner.ts:548-556`）；`allowedCommands` 仅比对命令字符串（`daemon/mcp/gateway.ts:2079-2088`；精确匹配见 `daemon/runner/command-runner.ts:478-490`）。
- **[BLOCKED]** 因此若威胁模型要求“worktree 内命令不能修改 host 依赖目录”，当前 default + `SHARED_SYMLINK` 组合直接违反；不能把“`writable_paths` 仅含 `src/**`”或“命令白名单”视为文件系统写保护。

---

## 3. 执行边界分类：Host spawn / Gateway / Container 三层

| 层 | 代表机制与源码依据 | 能约束什么 | 不能约束什么 / 边界 |
|---|---|---|---|
| **Host spawn** | `runCommand`：`spawn(executable,args,{cwd, env, shell:false, detached:true})`（`daemon/runner/command-runner.ts:545-556`）；`spawnManaged`（`daemon/worker/cli-host/process-host.ts:44-57`）；Preview 使用 `spawnManaged`（`daemon/supervisor/preview/app-runner.ts:286-290`）；Graph verify 直接 `runCommand`（`daemon/server.ts:4198-4200,4236-4247`）；Release `runReleaseCommand` 经 `runCommand`（`daemon/release/step-runner.ts:54-77`）；Baseline rerun 经 Orchestrator 注入的 `runCommand`（`daemon/pipeline/orchestrator.ts:1598-1612`；`daemon/guard/test-integrity.ts:971-977,1181-1187`） | 进程执行、退出码、超时/进程树回收、环境白名单（在 `runCommand`/调用方层）；Gateway 前置命令白名单 | **无 OS 文件系统沙箱**；以宿主用户权限运行，可沿绝对/相对路径与 symlink 写宿主文件；`cwd` 只决定相对路径起点，不限制 `../`/绝对路径/`node_modules` 目标；无 seccomp/sandbox/bind mount |
| **Gateway** | `ScopedWorktreeGateway`：`commandExecutor = options.commandExecutor ?? runCommand`（`daemon/mcp/gateway.ts:342`）；`handleExecCommand` 白名单 `allowedCommands`（`:2079-2088`），`cwd:this.worktreeRoot`（`:2191-2192`）；文件工具/scope/shape 检查在 Gateway 工具层 | 命令可执行文件/argv 精确白名单、环境白名单、参数策略、工具调用的 scope 审计、输出脱敏、预算/循环守卫、审计日志 | 不能阻止已获准 spawn 的进程直接调用 OS 写文件；`verification_spec.commands` 可声明可执行任意白名单内命令/参数；不提供 host 文件系统隔离 |
| **Container** | `SANDBOX_ENFORCED` 分支才包装 `createVerificationContainerCommandRunner`（`daemon/pipeline/orchestrator.ts:1449-1461,2148-2154`）；容器 runner 四类 fail-closed（结构化 argv / DENY 网络 / host 不可用 / rejected & Docker 基础设施失败：`daemon/worker/sandbox/verification-container-runner.ts:59-82,235-267`）；容器 env `NODE_PATH=/opt/stagent-runtime/node_modules`、`PWD=/work`（`:188-197`）；唯一挂载根 worktree（`daemon/worker/worker-dispatch.ts:114-119`）；overlay 仅当 `verificationRuntimeNodeModulesOverlay===true` 时加 `/work/node_modules`、`/work/.tmp` tmpfs 并对 host 挂载点做非 symlink 目录检查（`daemon/worker/cli-host/docker-container-host.ts:445-452,626-642`） | 若正确启用并配置：命令在 Linux 容器内，依赖来自镜像 `/opt/stagent-runtime/node_modules`，worktree 挂载隔离，网络 DENY，容器不可用 fail-closed 不回落宿主；overlay 可遮蔽 `/work/node_modules` 并拒绝 host 挂载点为 symlink | **仅覆盖 `SANDBOX_ENFORCED` 路径**；默认 `GATEWAY_ENFORCED` 不走此层；**overlay 覆盖面已核实（§5-A）：verification 路径 ENABLED（`server.ts:791-797`），Worker SANDBOX_ENFORCED 生产默认路径 DISABLED（`server.ts:778`、`worker-registration-service.ts:182-183` 均无 overlay）**；容器自身安全/平台行为需实测；非 contract 的其他 host spawn 调用者不受此层保护 |

**分类结论（VERIFIED 层边界）**：只有 Container 层可能提供 host `node_modules` 写隔离；Gateway 层与默认 Host spawn 层不具备该属性。默认合同为 `GATEWAY_ENFORCED`（`src/lib/contract.schema.ts:721-726,813`），故当前默认路径处于 `BLOCKED` 暴露面。

---

## 4. 已核实事实清单（VERIFIED，附行号）

| # | 事实（VERIFIED） | 源码依据 |
|---|---|---|
| V1 | 默认 Worker 档位为 `GATEWAY_ENFORCED` | `src/lib/contract.schema.ts:721-726` |
| V2 | `createContractDraft` 默认写入 `DEFAULT_WORKER_SPEC`；合同工厂默认合同为 `GATEWAY_ENFORCED` | `src/lib/contract.schema.ts:770,813` |
| V3 | `control_mode` 三值枚举为 `GATEWAY_ENFORCED / SANDBOX_ENFORCED / UNCONTROLLED_EXTERNAL`；`UNCONTROLLED_EXTERNAL` 不得进入执行状态 | `src/lib/contract.schema.ts:268-273,617-629` |
| V4 | `creation_mode` 由服务端判定：`body.confirmation_id ? "SEALED_SPEC" : "LEGACY_DIRECT"`；两种模式均来自同一默认合同工厂/同一 schema 路径 | `daemon/http/contract-routes.ts:218-223`；`src/lib/contract.schema.ts:770,813` |
| V5 | 合同验证命令循环通过 `gateway.callTool("stagent_exec_command", {command_alias, executable, args}, {internal:true})`；T/I 义务命令 `invokeObligationCommand` 同样路径 | `daemon/pipeline/orchestrator.ts:1439-1448,2139-2147` |
| V6 | 仅 `control_mode === "SANDBOX_ENFORCED"` 时包装 `verificationRunner`；否则直接调用 `invokeObligationCommand`/Gateway 默认 executor | `daemon/pipeline/orchestrator.ts:1449-1461,2148-2154` |
| V7 | `ScopedWorktreeGateway.commandExecutor` 默认 `runCommand` | `daemon/mcp/gateway.ts:342` |
| V8 | `handleExecCommand` 以 `cwd: this.worktreeRoot` 调 `commandExecutor` | `daemon/mcp/gateway.ts:2189-2202` |
| V9 | `runCommand` 使用宿主 `spawn(executable,args,{cwd:options.cwd, env, shell:false, detached:true})` | `daemon/runner/command-runner.ts:545-556` |
| V10 | `allowedCommands` 由合同 `verification_spec.commands` 映射得到；仅精确命令字符串白名单，不包含文件系统写范围约束 | `daemon/mcp/gateway.ts:2076-2088`；`daemon/runner/command-runner.ts:478-490` |
| V11 | `approve()` 顺序：`createTaskWorktree` → `prepareDependencies` → transition `EXECUTING`；`prepareDependencies` 对实际 `worktreePath` 重新调用 `planDependencyStrategy` | `daemon/pipeline/orchestrator.ts:795-806,2649-2670` |
| V12 | `SHARED_SYMLINK` 通过 `fs.symlinkSync(hostNodeModules, worktreeNodeModules, ...)` 创建普通 symlink；`hostNodeModules=repoRoot/node_modules`、`worktreeNodeModules=worktreePath/node_modules` | `daemon/deps/resolver.ts:29-33,79-81` |
| V13 | `planDependencyStrategy` 对 `repoRoot/.stagent` 调 `probeWriteProtection`；`mountDependencySymlink` 也再次对 `repoRoot/.stagent` 调 probe；probe 目标不是 host `node_modules` | `daemon/deps/strategy.ts:79-95`；`daemon/deps/resolver.ts:47-63` |
| V14 | `probeWriteProtection` 仅对临时 `probeDir=.stagent-wp-probe-<pid>-<hex>` 执行 `chmodSync(probeDir,0o555)`，不 chmod `base`/`targetDir`；`proven=true` 仅表示该临时子目录内写入得到 `EACCES/EPERM` | `daemon/deps/write-protection-probe.ts:16-21,29-45,66,74-86` |
| V15 | 当前 `WriteProtectionProbe` 字段仅 `proven/method/checkedPath/reason?`；`DependencyPlan` 字段为 `strategy/reasons/probe/lockfile/hostNodeModulesExists/requiresAuthorization` | `daemon/deps/write-protection-probe.ts:16-21`；`daemon/deps/strategy.ts:15-31` |
| V16 | 验证容器 runner 的四类 fail-closed：缺结构化 argv、网络非 DENY、host 缺失/不可用、运行 rejected/Docker 基础设施失败均抛 `E_SANDBOX_CONTAINER_BLOCKED`，不回退 host | `daemon/worker/sandbox/verification-container-runner.ts:59-82,235-267` |
| V17 | 验证容器内环境 `PATH=/opt/stagent-runtime/node_modules/.bin:...`、`NODE_PATH=/opt/stagent-runtime/node_modules`、`PWD=/work`；实际执行 `runInSandbox(host,{worktreeRoot,cwd,argv,env,...})` | `daemon/worker/sandbox/verification-container-runner.ts:188-224` |
| V18 | DockerContainerHost 只在 `verificationRuntimeNodeModulesOverlay === true` 时添加 `/work/node_modules` 与 `/work/.tmp` tmpfs，并检查 host 挂载点必须是真实目录（symlink 抛 `MOUNT_SCOPE_INVALID`） | `daemon/worker/cli-host/docker-container-host.ts:445-452,625-642` |
| V19 | `SANDBOX_ENFORCED` 派工上下文 `worktreeRoot` 是唯一挂载根，`repoRoot` 不得挂入容器 | `daemon/worker/worker-dispatch.ts:103-128` |
| V20 | `server.ts` 构造 `verificationContainerHost` 时传 `verificationRuntimeNodeModulesOverlay: true`；默认 `containerHost` 构造 `new DockerContainerHost()` 未传该选项 | `daemon/server.ts:761-779,787-797` |
| V21 | `WorkerRegistrationService` 默认 `createContainerHost = () => new DockerContainerHost()`，未传 overlay 选项 | `daemon/worker/verify/worker-registration-service.ts:180-184` |
| V22 | Graph verify `POST /api/graph/verify` 的 COMMAND 节点直接调用 `runCommand`，cwd 为 `worktreePath` 或 `path.resolve(worktreePath, spec.working_directory)`；白名单来自 `contract.verification_spec.commands` | `daemon/server.ts:4146-4156,4187-4200,4236-4247` |
| V23 | `runReleaseCommand` 通过 `runCommand` 执行，cwd 由调用方传入；release targets 传入 `ctx.checkoutDir` | `daemon/release/step-runner.ts:54-77`；`daemon/release/targets/local-process.ts:47-63`；`daemon/release/targets/user-command.ts:40-55,90-108` |
| V24 | Preview `daemon/supervisor/preview/app-runner.ts` 不使用 `runCommand`，而是 `spawnManaged`（`cwd: worktreeDir`）直接启动宿主进程 | `daemon/supervisor/preview/app-runner.ts:5-10,286-290` |
| V25 | Baseline rerun 的 `runCommand` 回调由 `orchestrator.ts:1602-1612` 注入，cwd 为 `cmd.cwd ?? worktreePath`；`test-integrity.ts` 分别以 `shadowWorktreePath`/`worktreePath` 调用 | `daemon/pipeline/orchestrator.ts:1598-1612`；`daemon/guard/test-integrity.ts:769-790,963-977,1173-1187` |
| V26 | scheme freeze 路由接收客户端 `scheme` 与 `scope_plan`，经 `assertScopePlanFreshForFreeze` 用 `preflightScopePlan` 重算 fresh plan 后写入 snapshot | `daemon/server.ts:2939-3028,3104-3118`；`daemon/supervisor/scope-preflight.ts:78-115`；`daemon/supervisor/scope-plan.ts:404-409` |
| V27 | 带 `confirmation_id` 签署时合同 `verification_spec.commands` 必须与 snapshot ScopePlan 投影逐字匹配，否则 `SchemeSnapshotMismatchError` | `daemon/supervisor/scope-preflight.ts:118-158` |
| V28 | `os-sandbox.ts` 源码注释记录：macOS 26.6 上含 `deny` 子句的 sandbox-exec 配置会以 `sandbox_apply: Operation not permitted` 退出 71；`isOsSandboxApplicable()` 用 `/usr/bin/true` 探测并缓存结果 | `daemon/baseline/os-sandbox.ts:53-72` |
| V29 | Worker `SANDBOX_ENFORCED` 生产默认路径 overlay DISABLED：`server.ts:778` 默认 `new DockerContainerHost()` 未传 overlay；`WorkerRegistrationService` 默认 `new DockerContainerHost()` 未传 overlay；`overlay:true` 仅见 verification host | `daemon/server.ts:761-779,791-797`；`daemon/worker/verify/worker-registration-service.ts:182-183` |
| V30 | `STAGENT_DISABLE_CONTAINER=1` 同时使默认 Worker `containerHost=undefined`（`server.ts:763-774`）与 `verificationContainerHost=undefined`（`server.ts:783-784`）；当前源码不存在 `STAGENT_WORKER_CONTAINER_IMAGE` | `daemon/server.ts:763-784`；全仓 grep |
| V31 | 生产 Worker 注册探测路径构造 `SandboxRunInput` 时省略 `mountMode`/`scope`（仅 `worktreeRoot/argv/networkPolicy/timeoutMs`），可落入全量读写单挂载兼容分支 | `daemon/worker/verify/probe-execution-sandbox.ts:145-160`；`daemon/worker/cli-host/docker-container-host.ts:439-444` |
| V32 | `resolveScopedMounts` 对 writable bind source 直接用 `path.resolve(normalizedRoot, rel)` 生成 `-v hostSource:containerTarget:rw`，没有 `lstat`/symlink 拒绝；readonly 异常路径则有 symlink 拒绝与 realpath 包含性检查（`container-host.ts:1174-1192`） | `daemon/worker/sandbox/container-host.ts:1088-1099,1174-1192` |
| V33 | `ContainerCliAdapter` 无 `scope`/`mountMode` 字段，`run()` 调用 `executeContainerCli` 不传二者；`ContainerCliAdapter` 生产 HTTP 未接线（仅测试调用 `attachContainerCliExecutor`） | `daemon/worker/sandbox/container-cli-executor.ts:250-270,340-400`；`daemon/worker/verify/worker-registration-service.ts:218-328`；`tests/unit/worker-self-serve-verify.test.ts:825` |
| V34 | `OpenHandsSandboxAdapter` 在 `opts.mountMode` 未传且 `writable_paths` 未定义/为空时省略 `scope`/`mountMode`；单段 Worker 上下文未传播 `mountMode`，`readonly_enforced` 单段路径可落入兼容全量读写分支 | `daemon/worker/cli-host/openhands-adapter.ts:268-291`；`daemon/pipeline/orchestrator.ts:2337-2360` |

### 4.1 VERIFIED 源码行号核对表（逐项对照）

| 核对项 | 文件路径 | 行号 | 实际源码依据（关键 token/行为） | 状态 |
|---|---|---|---|---|
| 默认档位 | `src/lib/contract.schema.ts` | 721-726 | `DEFAULT_WORKER_SPEC` / `control_mode: "GATEWAY_ENFORCED"` | VERIFIED |
| 合同工厂默认 | `src/lib/contract.schema.ts` | 770,813 | `createContractDraft` / `worker_spec: { ...DEFAULT_WORKER_SPEC,... }` | VERIFIED |
| 档位枚举与不可执行约束 | `src/lib/contract.schema.ts` | 268-273,617-629 | `workerControlModeSchema` / `UNCONTROLLED_EXTERNAL cannot reach lifecycle_state` | VERIFIED |
| creation_mode 服务端判定 | `daemon/http/contract-routes.ts` | 218-223 | `creation_mode: body.confirmation_id ? "SEALED_SPEC" : "LEGACY_DIRECT"` | VERIFIED |
| 验证/义务命令调用 | `daemon/pipeline/orchestrator.ts` | 1439-1448,2139-2147 | `gateway.callTool("stagent_exec_command", ..., {internal:true})` | VERIFIED |
| SANDBOX 分支条件 | `daemon/pipeline/orchestrator.ts` | 1449-1461,2148-2154 | `control_mode === "SANDBOX_ENFORCED" ? withCommandExecutor(...) : invoke...` | VERIFIED |
| Gateway 默认 executor | `daemon/mcp/gateway.ts` | 342 | `this.commandExecutor = options.commandExecutor ?? runCommand` | VERIFIED |
| exec cwd | `daemon/mcp/gateway.ts` | 2189-2202 | `this.commandExecutor(command,{cwd:this.worktreeRoot,...})` | VERIFIED |
| 宿主 spawn | `daemon/runner/command-runner.ts` | 545-556 | `spawn(executable,args,{cwd:options.cwd,shell:false,detached:true})` | VERIFIED |
| 白名单仅命令 | `daemon/mcp/gateway.ts`；`daemon/runner/command-runner.ts` | 2076-2088；478-490 | `allowedCommands` from `verification_spec.commands`; exact string match | VERIFIED |
| approve 顺序/真实路径 | `daemon/pipeline/orchestrator.ts` | 795-806,2649-2670 | `createTaskWorktree` -> `prepareDependencies` -> `planDependencyStrategy({repoRoot,worktreePath})` | VERIFIED |
| symlink 目标 | `daemon/deps/resolver.ts` | 29-33,79-81 | `hostNodeModules=repoRoot/node_modules`; `worktreeNodeModules=worktree/node_modules`; `fs.symlinkSync(...)` | VERIFIED |
| probe 对象 | `daemon/deps/strategy.ts`；`daemon/deps/resolver.ts` | 79-95；47-63 | `probeWriteProtection(path.join(repoRoot, ".stagent"))` | VERIFIED |
| probe 实现 | `daemon/deps/write-protection-probe.ts` | 16-21,29-45,66,74-86 | 仅 `chmodSync(probeDir,0o555)`；`proven` 由 `probeDir/denied.txt` 写入错误判定 | VERIFIED |
| probe/DependencyPlan 字段 | `daemon/deps/write-protection-probe.ts`；`daemon/deps/strategy.ts` | 16-21；15-31 | 真实 TypeScript interface 字段列表 | VERIFIED |
| 容器 runner fail-closed | `daemon/worker/sandbox/verification-container-runner.ts` | 59-82,235-267 | structured argv/network/host/rejected/infra errors throw `E_SANDBOX_CONTAINER_BLOCKED` | VERIFIED |
| 容器环境 | `daemon/worker/sandbox/verification-container-runner.ts` | 188-224 | `NODE_PATH=/opt/stagent-runtime/node_modules`, `PWD=/work`, `runInSandbox(...)` | VERIFIED |
| overlay 开关 | `daemon/worker/cli-host/docker-container-host.ts` | 445-452,625-642 | `if (this.opts.verificationRuntimeNodeModulesOverlay === true)` tmpfs/symlink mountpoint check | VERIFIED |
| 主机构造 overlay 差异 | `daemon/server.ts`；`daemon/worker/verify/worker-registration-service.ts` | 761-779,787-797；180-184 | verification host `overlay:true`; default worker host `new DockerContainerHost()` | VERIFIED |
| SANDBOX 挂载根 | `daemon/worker/worker-dispatch.ts` | 103-128 | `worktreeRoot` 为唯一容器挂载根，repoRoot 不得挂入 | VERIFIED |
| 其他 host spawn 调用者 | `daemon/server.ts`；`daemon/release/step-runner.ts`；`daemon/supervisor/preview/app-runner.ts`；`daemon/pipeline/orchestrator.ts`；`daemon/guard/test-integrity.ts` | 4187-4247；54-77；5-10,286-290；1598-1612；769-790,971-977,1181-1187 | 各调用路径与 cwd 来源见 V22-V25 | VERIFIED |
| scheme freeze/commands | `daemon/server.ts`；`daemon/supervisor/scope-preflight.ts`；`daemon/supervisor/scope-plan.ts`；`src/lib/journey/confirm-scheme-contract.ts` | 2939-3028,3104-3118；78-158；404-409,505-529；56-78,125-133 | 冻结重算、合同命令与 snapshot 比对链路 | VERIFIED（仅代码存在性；编辑面见 §5-B） |
| OS sandbox 源码约束 | `daemon/baseline/os-sandbox.ts` | 53-72 | 注释与 `isOsSandboxApplicable()` 探测实现；实际 host 可用性未运行 | VERIFIED（源码事实）/ 运行时 NEEDS VERIFICATION |
| Worker/Verification overlay 覆盖面 | `daemon/server.ts`；`daemon/worker/verify/worker-registration-service.ts` | 761-779,791-797；182-183 | 默认 Worker host 与注册服务 host 均无 overlay；仅 verification host `overlay:true` | VERIFIED（Worker 路径 DISABLED） |
| 逃生舱双置空 | `daemon/server.ts` | 763-774,783-784 | `STAGENT_DISABLE_CONTAINER=1` 使 `containerHost` 与 `verificationContainerHost` 均为 `undefined` | VERIFIED |
| 探测路径省略挂载范围 | `daemon/worker/verify/probe-execution-sandbox.ts`；`daemon/worker/cli-host/docker-container-host.ts` | 145-160；439-444 | 探测输入不含 `mountMode`/`scope`；触发 `-v hostRoot:/work` 兼容分支 | VERIFIED |
| writable bind source 校验差异 | `daemon/worker/sandbox/container-host.ts` | 1088-1099；1174-1192 | writable 挂载无 symlink/realpath 拒绝；readonly 异常有 | VERIFIED |
| 单段 context 未传播 mountMode | `daemon/pipeline/orchestrator.ts`；`daemon/worker/cli-host/openhands-adapter.ts` | 2337-2360；268-291 | readonly_enforced 单段可落入省略 scope/mountMode 的适配器输入 | VERIFIED |

---

## 5. 待核实项清单（NEEDS VERIFICATION）

> B/C/D 保持**开放**（NEEDS VERIFICATION）；A 的 Worker 覆盖事实已核实为 **VERIFIED（Worker SANDBOX_ENFORCED 路径 overlay DISABLED）**，但 Docker bind source symlink 运行时行为保留为残余 **NEEDS VERIFICATION**。不得将下列源码观察当作最终结论，不得用推测填充缺失事实。

### A. overlay 启用覆盖面 — **VERIFIED（Worker 路径 DISABLED）；残余运行时 NEEDS VERIFICATION**

- **已核实源码事实（VERIFIED）**：
  - `server.ts:787-797` 构造 `verificationContainerHost` 时显式传 `verificationRuntimeNodeModulesOverlay: true`；该实例仅用于 verification 路径。
  - `server.ts:761-779` 默认 `containerHost` 使用 `new DockerContainerHost()`，未传该选项；`bin/stagent.ts:372-379` 启动 Daemon 未注入 `containerHost`，因此生产默认 Worker 宿主为无 overlay 实例。
  - `WorkerRegistrationService` 默认 `createContainerHost` 为 `() => new DockerContainerHost()`（`worker-registration-service.ts:182-183`），未传 overlay；server 构造该服务时未注入自定义 `createContainerHost`（`server.ts:2611-2614`）。
  - `overlay:true` 仅见于 `server.ts:791-797` 的 `verificationContainerHost`（全仓生产源码）；手工脚本与其余测试实例均未启用；测试中仅 `tests/daemon/p1-81-verification-in-container.test.ts:204` 与 `tests/daemon/p1-81b-probe-worker-sandbox-enforced.test.ts:245-246,651,707` 启用。
  - 当前源码中不存在 `STAGENT_WORKER_CONTAINER_IMAGE`；`server.ts:763-774` 是 `STAGENT_DISABLE_CONTAINER=1` 逃生口（`containerHost=undefined`），不是 Worker 镜像配置路径。
  - `DockerContainerHost` 只在 `verificationRuntimeNodeModulesOverlay === true` 时添加 `/work/node_modules`、`/work/.tmp` tmpfs 并做 host 挂载点非 symlink 检查（`docker-container-host.ts:445-452,625-642`）。
  - `SANDBOX_ENFORCED` Worker dispatch 使用 `context.containerHost`（`orchestrator.ts:2316-2320,2351-2360,2514-2527`）并由 `openhandsSandboxDispatchFactory` 传给 `OpenHandsSandboxAdapter.run()` → `runInSandbox`（`default-worker-registry.ts:184-245`）；默认 registry 中 OpenHands 档位取决于 `OPENHANDS_VERIFIED_ON`（`default-worker-registry.ts:167-173,282-288`）。
  - 生产 Worker 注册探测路径 `probe-execution-sandbox.ts:145-160` 省略 `mountMode`/`scope`，会在默认无 overlay 的 `DockerContainerHost` 上落入 `docker-container-host.ts:442-443` 全量读写单挂载兼容分支（探测工作区为临时目录，见 §12）。
  - **结论**：Worker `SANDBOX_ENFORCED` 生产默认路径 overlay = **DISABLED（VERIFIED）**；仅程序化注入带 overlay 的 `options.containerHost` 才为 CONDITIONAL；verification 路径 = **ENABLED**。
- **残余 NEEDS VERIFICATION**：
  1. **Docker bind source symlink 运行时行为**：独立 `-v <worktree>/node_modules:...` 挂载时 Docker 对 symlink source 的跟随/解析行为未经运行时实测。该残余仅涉及条件性路径（§6.2(b)），不得当作已确认漏洞，也不得因未证实而否定 §6.2(a)。
  2. 单段 `orchestrator.ts:2337-2360` 与 `ContainerCliAdapter` 等调用路径是否会在实际运行配置中触达兼容全量读写分支（源码路径已确认，运行时调用面见 §12/§15）。
  3. 启用 overlay 后 Worker OpenHands 容器的依赖来源（`/work/node_modules` 被 tmpfs 遮蔽后是否需改用镜像 `/opt/stagent-runtime/node_modules` 或其它只读来源）与兼容性需实现前验证。

### B. SEALED_SPEC 上游编辑面 — **NEEDS VERIFICATION**

- **已观察源码事实（VERIFIED，仅局部）**：
  - `POST /api/supervisor/scheme/freeze` 请求体包含客户端传入的 `scheme`、`scope_plan`（`server.ts:2939-3010`）；服务端用 `assertScopePlanFreshForFreeze` 重算 `freshPlan`（`:3022-3028`；`scope-preflight.ts:101-115`），`freshPlan` 来自 `preflightScopePlan`/`buildScopePlan`（`scope-preflight.ts:78-94`）；
  - `ScopePlan` 的 `verification.commands` 投影自 plan（`scope-plan.ts:404-409`），合同创建 `buildConfirmContractFromScopePlan` 将投影 commands 写入 `verification_spec.commands`（`confirm-scheme-contract.ts:56-78,125-133`）；带 `confirmation_id` 签署时与 snapshot ScopePlan 比对一致（`scope-preflight.ts:118-158`）；
  - `assertScopePlanFreshForFreeze` 比较提交 plan 与新算 plan 的 `plan_digest`（`scope-preflight.ts:101-115`）；`server.ts:3104-3118` 将 `freshPlan` 写入 snapshot。
- **仍待核实**：
  1. 上游方案确认 UI/API 是否允许用户编辑/新增 `verification_spec.commands`（或通过修改 `package.json` scripts、scheme 字段、stub/ledger draft 等间接影响）；
  2. 客户端提交的 `scheme` 是否完全绑定账本 draft/哈希，是否存在可伪造或绕过 revision/digest 的路径；
  3. `scope-plan-builder.ts` 生成 verification commands 的完整过滤/白名单规则（本项未完整审计）；
  4. 因此“SEALED_SPEC commands 是否可由不可信用户输入控制”保持 **NEEDS VERIFICATION**，本文不作结论。

### C. 其他 `command-runner.ts` 调用方 — **NEEDS VERIFICATION（整体穷尽性）**

- **已观察源码事实（VERIFIED，限于列出的文件）**：
  - `daemon/server.ts:239` 导入 `runCommand`；`:4236-4247` 在 Graph verify COMMAND 分支直接调用，cwd 为 `cmdCwd`（`:4198-4200`：`worktreePath` 或 `path.resolve(worktreePath, spec.working_directory)`），白名单来自 `contract.verification_spec.commands`（`:4152-4156`）；
  - `daemon/release/step-runner.ts:54-77` 提供 `runReleaseCommand` 调用 `runCommand`，cwd 为 `opts.cwd`；`targets/local-process.ts:47-63` 与 `targets/user-command.ts:40-55,90-108` 传入 `ctx.checkoutDir`；
  - `daemon/supervisor/preview/app-runner.ts` **未导入/调用 `runCommand`**；它使用 `spawnManaged`（`app-runner.ts:5-10,286-290`），cwd 为 `worktreeDir`；这是独立的 host spawn 路径；
  - `daemon/guard/test-integrity.ts` 不直接导入 `runCommand`；其 `runCommand` 是回调参数（`:769-790,971-977,1181-1187`），由 `orchestrator.ts:1598-1612` 注入并调用 `runCommand`，cwd 为 `cmd.cwd ?? worktreePath`（shadow 路径/工作树路径分别为 `:971-977` 的 `shadowWorktreePath` 与 `:1181-1187` 的 `worktreePath`）；
  - `daemon/pipeline/orchestrator.ts:92` 导入 `runCommand`，`:1606-1612` 为 baseline rerun 的调用点。
- **仍待核实**：
  1. 除上述静态 grep 路径外，是否存在动态导入、可选注入（如 `commandExecutor` 自定义实例）、测试/脚本/未来入口等未覆盖的 `runCommand` 或等价 `spawn` 路径；
  2. 每个调用方是否能指向任务 worktree、其 cwd 是否在具体调用时由用户/配置可控，以及是否可能受 symlink 影响；
  3. 因此调用方清单的**完整安全覆盖结论保持 NEEDS VERIFICATION**。

### D. macOS `sandbox-exec` 实际可用性 — **NEEDS VERIFICATION**

- **已观察源码事实（VERIFIED，源码层面）**：`daemon/baseline/os-sandbox.ts:53-72` 注释记录 macOS 26.6 上含 `deny` 子句的 sandbox-exec 配置出现 `sandbox-exec: sandbox_apply: Operation not permitted`、退出码 71；`isOsSandboxApplicable()` 通过 `runUnderDarwinSandbox(os.tmpdir(), ["/usr/bin/true"], ...)` 探测并缓存。
- **仍待核实**：目标 Mac 的实际 macOS 版本/平台策略下 `sandbox-exec` 是否可应用、对文件写入实际拒绝是否生效、是否存在平台弃用/权限限制。**本轮未执行任何探测命令，结果保持 NEEDS VERIFICATION**，不得将源码注释或配置声明当成本机实测结果。

---

## 6. 方案 A：强制 `SANDBOX_ENFORCED`

> **分类：DESIGN PROPOSAL（未实现，未授权）**

### 6.1 方案要点

- 要求所有可执行验证 / T/I 义务 / Worker 派工的合同必须使用 `SANDBOX_ENFORCED`，经现有容器 runner（`verification-container-runner.ts`）或 `SANDBOX_ENFORCED` Worker dispatch 执行；默认 `GATEWAY_ENFORCED` 宿主 spawn 不再允许作为合同执行后端。
- 容器 host 不可用、镜像缺失/不匹配、结构化 argv 不符、网络非 DENY、容器 rejected、Docker 基础设施失败等均 fail-closed，返回明确错误码，不回退 host（依据现有 `verification-container-runner.ts:59-82,235-267`；Worker 门禁 `worker-dispatch.ts:198-216`）。
- 容器内依赖使用容器镜像 `/opt/stagent-runtime/node_modules`（`verification-container-runner.ts:188-197`）与 worktree 唯一挂载根（`worker-dispatch.ts:114-119`）；**§5-A 已核实 Worker SANDBOX_ENFORCED 默认路径 overlay DISABLED，verification 路径 ENABLED**；因此方案 A 必须在实现阶段让 Worker 容器路径获得 overlay/等效防护（见 §15.2）。

### 6.2 穿透机制修正（容器内 host `node_modules`）

> 本节替换/修订原先笼统的“symlink 穿透”表述。容器内穿透 host `node_modules` 应区分两条机制不同的路径：

- **(a) 无条件路径 — VERIFIED**
  - `worktree/node_modules` 是指向 host 绝对路径的 symlink，随 worktree 根目录 bind mount 进入容器后，容器内 `/work/node_modules` 直接解析到 host 目标。
  - 依据：`daemon/worker/sandbox/container-host.ts:1088-1099` —— writable bind source 用 `path.resolve` 生成 `-v <hostSource>:<containerTarget>:rw`，对 source 无 `lstat`/symlink 校验。
  - 相关事实：symlink 由 `daemon/deps/resolver.ts:29-33,79-81` 创建，目标为 `path.resolve(repoRoot, "node_modules")`；writable 路径校验仅做字面路径/保护段检查（`container-host.ts:898-1001`），readonly 异常路径才有 symlink 拒绝（`container-host.ts:1174-1192`）。
- **(b) 条件性路径 — NEEDS VERIFICATION**
  - 独立 `-v <worktree>/node_modules:...` 挂载时，Docker 对 symlink bind source 的跟随行为未经运行时实测。
  - 不得将 (b) 当作已确认漏洞，也不得因 (b) 未证实而否定 (a)。

**与 overlay 的关系**：`verificationRuntimeNodeModulesOverlay === true` 时，`docker-container-host.ts:625-642` 会在启动前 `lstat` host 的 `worktree/node_modules`、`worktree/.tmp` 并拒绝 symlink，同时添加 `/work/node_modules`、`/work/.tmp` tmpfs（`:445-452`）；overlay DISABLED（Worker 默认路径，§5-A）时两层防护都不存在。方案 D 只能堵 (b) 路径，不能堵 (a) 路径。

### 6.3 P1.3 存量合同迁移分析（DESIGN PROPOSAL / 部分 NEEDS VERIFICATION）

- **现状（VERIFIED）**：存量/默认合同由 `createContractDraft` 生成，`worker_spec` 默认 `GATEWAY_ENFORCED`（`contract.schema.ts:721-726,813`）；`contract-routes.ts:218-223` 的 `LEGACY_DIRECT/SEALED_SPEC` 只决定 `creation_mode`，不自动升级 `worker_spec`；已有个别合同可能显式声明 `SANDBOX_ENFORCED`（schema enum `:268-273`）。
- **存量执行影响（DESIGN PROPOSAL / 需迁移策略验证）**：
  1. 若执行门禁直接拒绝 `GATEWAY_ENFORCED`：所有现有 `GATEWAY_ENFORCED` 合同（含已批准但未执行的合同）将无法执行/被阻塞，必须给出明确迁移/降级拒绝语义，不得静默改为 host 执行或自动改合同。
  2. 已完成/已归档/已合并合同（终态）不应被追溯改写；其历史证据保留；新策略只约束新的执行。
  3. 进行中（PREPARING/EXECUTING/PENDING_RESUME/AUDITED 未合并）的存量合同需要明确：冻结执行、要求重新审批/版本递增、或在容器可用时经显式迁移批准切换；不能未经授权自动改写合同或审批绑定（审批绑定依赖 `approved_revision`/`contract_revision`，见 P2 设计前文与 `state-machine`）。
  4. 合同升级可行路径（DESIGN PROPOSAL）：新建合同默认写 `SANDBOX_ENFORCED`；存量 `GATEWAY_ENFORCED` 合同通过显式 `contract_revision` 递增/重新审批/新合同替换；迁移必须保持 Evidence/审批链可审计，是否需要 schema/状态机辅助字段属于后续独立审查，本文不实施。
- **容器不可用行为（VERIFIED 机制 / DESIGN 要求）**：
  - 验证命令：容器 host 缺失/不可用或执行环境不满足 → `E_SANDBOX_CONTAINER_BLOCKED`（`verification-container-runner.ts:59-82,235-267`），不得回退宿主；
  - Worker 派工：`SANDBOX_ENFORCED` 无 `ContainerHostPort` 或 `isAvailable()!==true` → `E_ADAPTER_SANDBOX_LOCKED`（`worker-dispatch.ts:198-216`）；`OpenHandsSandboxAdapter.run` 无 witness/非 exit 也失败（`openhands-adapter.ts:293-320`）；默认 OpenHands 仅在有 `OPENHANDS_VERIFIED_ON` 时登记 `SANDBOX_ENFORCED`（`default-worker-registry.ts:167-173,282-288`）。
- **执行语义变化（DESIGN PROPOSAL / 需验证）**：命令执行从宿主直接进程转为容器 Linux 环境；PATH/NODE_PATH/PWD 改变（`verification-container-runner.ts:188-197`）；仅支持 DENY 网络（`:66-72`）；直接 Git 命令被阻断（`verification-container-runner.ts:175-186`）；依赖来自镜像/overlay；需要 Docker host 可用与镜像固定 digest；宿主工具/交互命令可能不再兼容。需要独立兼容性矩阵与实测（NEEDS VERIFICATION）。
- **方案 A 边界**：只有在容器路径覆盖所有合同执行调用点、overlay/挂载配置经 A 项验证、存量合同迁移策略明确后才可能建立 host 依赖写隔离；不能仅改默认值就宣称完成。

---

## 7. 方案 B：禁止 host symlink / 独立依赖副本

> **分类：DESIGN PROPOSAL（未实现，未授权）**

### 7.1 方案要点

- 在宿主执行模式下禁止 `SHARED_SYMLINK`（不再创建 `worktree/node_modules -> host/node_modules` 普通 symlink）；改为 worktree 隔离依赖视图/独立副本（例如随 worktree 内生成不可写回的依赖副本或由安全挂载提供的只读视图），无法提供满足安全证明的视图时 fail-closed，不回落 symlink。
- 依赖副本必须验证完整性（lockfile/包哈希/文件清单一致），并保证副本写入不会反射到 host `node_modules`；副本的生命周期、清理与权限模型需单独设计（NEEDS VERIFICATION）。
- 当前 `mountDependencySymlink` 在 worktree `node_modules` 存在时会 `unlink`/`rmSync`（`resolver.ts:66-77`）；B 方案必须重新定义冲突/幂等语义，不能删除未知现场。

### 7.2 明确修复范围边界（不得夸大）

- **只堵 `node_modules` 暴露点，不是通用 host 隔离**：即使去掉 symlink，默认 `GATEWAY_ENFORCED` 命令仍由宿主 `spawn` 以宿主用户权限运行（`gateway.ts:342,2191-2193`；`command-runner.ts:548-556`），仍可写 host 的其他路径（源码、`~/.stagent`、其他目录）；`allowedCommands` 仅命令字符串白名单，不限制文件写入（`gateway.ts:2079-2088`）；`writable_paths` 的 Gateway/scope 校验不等于 OS 写隔离。
- **B 单独不能解除威胁模型**：如果威胁模型包含“不可信命令不得写 host 任意文件”，B 不满足；若威胁模型暂时仅限“不得写 host `node_modules`”，B 可降低该单一暴露点，但必须同时考虑其他 host 写入路径（见 §9、§12）。
- **当前源码状态**：现有 `SHARED_SYMLINK` 是普通 symlink 且 probe 只检查 `.stagent` temp 子目录（V12-V14），**当前实现处于 `BLOCKED`**；B 为未来设计提案，不代表已修复。

---

## 8. 方案清单：方案 C 与方案 D

### 8.1 方案 C：Host 执行机制 OS 级隔离

> **分类：DESIGN PROPOSAL / NEEDS VERIFICATION（未实现，未授权）**

- **方案要点**：对保留在宿主执行的命令使用 OS 级沙箱强制限制文件系统写入（仅允许 worktree 内允许的路径；禁止写 host `node_modules`、host 源码及无关路径）；容器不可用/OS 沙箱不可用或不生效时 fail-closed，不回退无沙箱宿主执行。
- **平台约束（VERIFIED 源码事实）**：仓库现有 `daemon/baseline/os-sandbox.ts:53-72` 仅记录/检测 Darwin `sandbox-exec` 适用性；注释明确 macOS 26.6 上带 `deny` 规则的配置可能被内核拒绝（退出 71）；`isOsSandboxApplicable()` 用 `/usr/bin/true` 探测并缓存。`runCommand` 当前直接 `spawn`（`command-runner.ts:548-556`），未接入 OS 沙箱包装；方案 C 需要另行设计执行包装与证明（绝不代表已存在）。
- **平台可用性（NEEDS VERIFICATION）**：目标 Mac（含 macOS 版本差异）、`sandbox-exec` 是否弃用/受限、Linux 下可用机制（如 landlock/bubblewrap 等，未在本次源码核实范围内）与行为、进程树/子进程继承、symlink/相对路径绕过、网络与能力限制等，均需要后续独立验证；不得以配置声明替代实际写入被拒测试。
- **结论**：方案 C 在跨平台/macOS 26.6 等已知限制下不能单独作为默认保证；若采用，只能作为在已证明平台上与 A/B 组合的纵深防御，并需 fail-closed。

### 8.2 方案 D：writable bind source symlink 纵深防御（单行级）

> **分类：DESIGN PROPOSAL（未实现，未授权）**

- **方案要点**：`resolveScopedMounts` 对 writable bind source 增加 `lstat.isSymbolicLink()` 拒绝，与 readonly 路径已有的 symlink 校验（`daemon/worker/sandbox/container-host.ts:1174-1192` 附近）对齐；拒绝时抛 `SandboxRejectedError("MOUNT_SCOPE_INVALID", ...)`，不生成 `-v` 挂载。
- **能堵的路径**：能堵 §6.2 (b) 路径（独立 `-v <worktree>/node_modules:...` 的 symlink bind source），对其 runtime 实测前的未证实路径提供 fail-closed。
- **不能堵的路径**：不能堵 §6.2 (a) 路径（worktree 根目录 bind mount 携带的 symlink）。
- **组合定位**：**不能单独解除 B3**，仅作为 A+B 的纵深防御补充；不得以方案 D 替代 A/B 或改写当前 `BLOCKED` 状态。
- **实现注意（设计提案）**：仅检查最终路径 `lstat` 不足以覆盖 `node_modules/pkg`（中间段为 symlink）的情形；建议同时校验路径各段非 symlink、`realpathSync(hostSource)` 仍位于 `realWorktreeRoot` 内（与 readonly 路径检查同口径）。

---

## 9. Decision Matrix：单方案与组合方案

> 所有方案均为 DESIGN PROPOSAL；当前实现状态仍为 `BLOCKED`。表内“是否解决”针对不同安全属性，**不得把解决单一暴露点等同于威胁模型解除**。

| 方案 | 是否移除 host `node_modules` symlink 暴露点 | 是否阻止默认 GATEWAY_ENFORCED 宿主命令写 host `node_modules` | 是否提供通用 host 文件系统写隔离 | 依赖/可用性/迁移影响 | 残余风险与判定 |
|---|---|---|---|---|---|
| **A：强制 SANDBOX_ENFORCED** | 取决于容器宿主配置：**Worker SANDBOX_ENFORCED 路径 overlay DISABLED 已 VERIFIED**（`worker-registration-service.ts:182-183` 默认 `new DockerContainerHost()` 无 overlay；`server.ts:778` 默认路径同样无 overlay；`overlay:true` 仅见于 `server.ts:791-797` `verificationContainerHost`）。因此现状下 A 的“有条件”已坐实为 Worker 路径未获 overlay 防护 | 对 `SANDBOX_ENFORCED` 验证/Worker 路径：设计上由容器隔离阻断，但 Worker overlay 当前 DISABLED；必须按 §15.2 让 Worker 路径获得 overlay/等效防护，并处理 GATEWAY_ENFORCED 存量合同迁移 | 仅容器内契约执行；非容器其它 host spawn 路径不受保护 | 需要可用 Docker host、固定镜像、Worker overlay 配置；存量合同迁移/重新审批；命令兼容性变化；OS fallback 仍受平台限制 | **DESIGN PROPOSAL / 条件已核实；当前未实现，不能宣称已解决** |
| **B：禁止 host symlink / 独立副本** | 是（设计上不再暴露 host symlink） | 是（阻断最直接 symlink 写穿向量） | **否**（host spawn 仍可写其他 host 路径） | 依赖副本生成/完整性/磁盘/生命周期；可能无 Docker 依赖 | 仅单点防护；**不得将 B 表述为威胁模型解除**；当前未实现 |
| **C：Host OS 级隔离** | 仍需 Worktree 不暴露 host node_modules 或 OS 规则阻断 | 设计上可由 OS 写规则阻断，前提是沙箱实际生效 | 若验证通过可提供更广泛 host 写隔离；但平台受限 | macOS `sandbox-exec` 在源码注释环境下存在应用拒绝；OS 兼容/维护成本；需真实攻防测试 | **NEEDS VERIFICATION / 平台限制**；不可单独作为当前默认保证 |
| **D：writable bind source symlink 拒绝（纵深防御）** | 否（不移除 symlink，仅拒绝 symlink writable bind source） | 否（仅堵 §6.2(b) 条件性挂载路径，不堵 §6.2(a)，不覆盖 GATEWAY host spawn） | 否（只是挂载构造的 fail-closed 校验） | 单行级校验，与 readonly 路径行为对齐；需处理中间路径段 symlink/realpath | **DESIGN PROPOSAL；不单独解除 B3**；只能作为 A+B 的纵深防御补充 |
| **A + B** | 是（B 移除 symlink；A 移出默认宿主路径） | 设计上：A 阻断契约执行 host spawn，B 阻断残余宿主路径的 node_modules 写穿 | 仅 A 覆盖的容器执行 + B 的单点保护；非契约 host 调用者仍需评估 | 需 A 的 Worker overlay/容器/迁移 + B 的独立依赖机制 | **推荐目标组合（DESIGN PROPOSAL）**；**A 单独不成立已坐实**（Worker overlay DISABLED + 非容器 host spawn 仍存在），故需 A+B（可加 D 作为纵深防御）；仍需 B/C/D 等验证与独立授权 |
| **A + C** | A 使默认契约执行在容器；C 为 fallback/其他 host 调用提供 OS 规则（若平台验证） | 设计上较强，但依赖 A 全覆盖且 C 平台生效 | 潜在更广 host 写隔离；受 C 可用性限制 | 双重基础设施复杂度；C 在 macOS 26.6 存在已知拒绝案例，需实测；无 C 时必须 fail-closed | 可选纵深防御；**平台验证前为 NEEDS VERIFICATION**；不得依赖未验证 C 声称安全 |
| **A + B + D** | B 移除 host symlink；D 拒绝 symlink writable bind source；A 移出默认宿主路径并补齐 Worker overlay | 设计上较强：A 覆盖容器执行，B 消除 host symlink，D 对 §6.2(b) 纵深拒绝 | 仅 A 覆盖的容器执行 + B 单点 + D 挂载校验；非契约 host 仍不受保护 | 在 A+B 基础上增加 D 的低成本校验与测试 | 推荐作为 A+B 的可选同步纵深防御（DESIGN PROPOSAL）；D 不单独解除 B3，不能替代 A/B |

**Matrix 结论（DESIGN PROPOSAL / 当前 BLOCKED）**：没有单一选项能同时解除“默认 host spawn + 其他 host spawn 写穿”的威胁模型；B 仅解决 symlink 暴露点；**A 单独不成立已坐实**：Worker `SANDBOX_ENFORCED` 路径 overlay DISABLED 已 VERIFIED（`worker-registration-service.ts:182-183`；`server.ts:778`；`overlay:true` 仅 `server.ts:791-797`），且 `GATEWAY_ENFORCED` 宿主 spawn 及其他 host spawn 路径仍存在。D 不能单独解除 B3。当前实现无任一方案落地，整体状态仍 **BLOCKED**。

---

## 10. 推荐方案及理由

> **分类：DESIGN PROPOSAL（不构成实施授权）**

**推荐目标：A + B 作为核心要求，D 作为可选纵深防御同步/随 A+B 实施，C 仅作为经平台验证后的可选纵深防御。**

理由（按威胁模型分层）：

1. **A（强制 `SANDBOX_ENFORCED`）** 针对默认 `GATEWAY_ENFORCED` 宿主 spawn 这一主威胁面：由容器 runner/Worker sandbox 隔离验证与 T/I 命令，且现有容器路径已有 fail-closed 错误码与工作树唯一挂载根（V16-V20）；**A 单独不成立已坐实**：Worker `SANDBOX_ENFORCED` 默认路径 overlay DISABLED（§5-A，`worker-registration-service.ts:182-183`、`server.ts:778`；`overlay:true` 仅见 `server.ts:791-797`），必须先按 §15.2 补齐 Worker overlay 防护并处理存量合同迁移，否则无法声称完整覆盖。
2. **B（禁止 host symlink / 独立副本）** 作为独立于容器的单点防线，消除 worktree `node_modules -> host/node_modules` 的写穿路径，避免主机侧残余路径/回退路径直接修改 host 依赖；但**仅 B 不是通用 host 隔离**，不能据此宣称威胁模型解除。
3. **D（writable bind source symlink 拒绝）** 作为 A+B 的低成本纵深防御，与 readonly 路径已有校验对齐；只能堵 §6.2(b) 条件路径，不能堵 (a)，**不能单独解除 B3**，不得替代 A/B。
4. **C（OS 级隔离）** 作为未来在已验证平台上的增强/兜底，不推荐作为当前唯一方案：源码注释已揭示 macOS `sandbox-exec` deny 规则存在实际失败案例（V28/待核实 D）；必须通过真实写入攻击测试证明，而不能靠配置存在或 `isOsSandboxApplicable` 声明。
5. 对任何组合，规则均为 **fail-closed**：容器/依赖隔离/OS 沙箱任一不可用或不满足证明时停止，不回退到宿主无隔离执行，不以旧 `probeWriteProtection` 的 `proven=true` 或普通 symlink 作为安全证明。

推荐决策：**先以 A + B 作为目标威胁边界设计基线（可加 D 作为纵深防御），C 仅作为有条件增强；所有待核实项完成前，当前状态 `BLOCKED`，不得将本推荐视为已批准实现或许可执行真实合同。**

---

## 11. Security Properties and Acceptance Criteria

> 以下为 DESIGN PROPOSAL 验收断言（实现/验证前为 NEEDS VERIFICATION；不构成本轮实施授权）。每项必须用可观测行为证明，不接受仅配置/注释声明。

### 11.1 方案 A 验收断言

1. **容器不可用 fail-closed**：配置 `SANDBOX_ENFORCED` 合同，在容器宿主不可用/未注入、镜像缺失或不匹配、Docker 连接失败、网络策略非 DENY、argv 非结构化等场景执行验证/T/I 命令 → 返回 `E_SANDBOX_CONTAINER_BLOCKED` 或 `E_ADAPTER_SANDBOX_LOCKED`（按入口）；宿主 `runCommand`/`spawn` 调用计数为 0，宿主文件（含 host `node_modules` sentinel）无变化；不生成 host fallback 标记。
2. **容器内 symlink 不可穿透**：worktree 内预先放置 `node_modules` symlink 指向 host 路径（或 host 挂载点 symlink），在启用 `SANDBOX_ENFORCED` 路径执行写入测试 → 容器运行不得修改 host 目标文件/目录；`verificationRuntimeNodeModulesOverlay` 路径对 host 挂载点为 symlink 应触发 `MOUNT_SCOPE_INVALID`（`docker-container-host.ts:625-642`）；若 overlay 未启用，测试仍须证明 host 目标不可写（或按策略拒绝执行）。
3. **容器依赖独立**：验证容器进程内 `NODE_PATH=/opt/stagent-runtime/node_modules`、`PWD=/work`（`verification-container-runner.ts:188-197`），容器执行期间工作树挂载仅含 worktree 根（`worker-dispatch.ts:114-119`），host `repoRoot` 不在容器可见挂载内。
4. **存量合同迁移验收**：存量 `GATEWAY_ENFORCED` 合同在新策略下不能静默 host 执行；应产生明确拒绝/迁移/重新审批结果；终态历史合同不被改写；审计可追溯；容器不可用时不降级。
5. **A 项 overlay 覆盖验收**：verification runner 与 Worker `SANDBOX_ENFORCED` 两条路径在真实配置下均验证无 host `node_modules` 暴露；**已核实现状为 Worker 路径 overlay DISABLED（§5-A）**，实现 §15.2 的 Worker overlay 防护前该断言不得判 PASS。

### 11.2 方案 B 验收断言

1. **worktree 无 host node_modules symlink**：依赖准备后断言 `worktree/node_modules` 不存在指向 host `repoRoot/node_modules` 的 symlink；`lstat`/`readlink`/`realpath` 检查均可证明；若无法提供安全独立视图则 fail-closed。
2. **host node_modules 不被修改**：在 worktree 内执行写 `node_modules/...` 的测试命令，host `repoRoot/node_modules` sentinel/哈希不变；host 原文件内容与权限未变化。
3. **副本完整性验证**：独立依赖副本与 lockfile 的包版本/哈希/完整性一致；篡改副本或 hash 不符时拒绝使用并 fail-closed；副本不与 host 目录共享可写 inode/路径。
4. **范围边界断言（禁止误宣称）**：测试同时记录 B 方案下 host 其他路径仍可能被宿主 spawn 进程写入（除非叠加 A/C），文档/报告不得把 B 标为“通用 host 隔离通过”。

### 11.3 方案 C 验收断言

1. **实际写入测试而非配置声明**：在目标 OS/版本上对 `runCommand` 风格宿主进程实际尝试写 host `node_modules`、host 工作区外路径与允许路径；必须观测到禁止路径实际被拒绝（明确 EACCES/EPERM/沙箱拒绝证据），不能只断言“配置已启用”或 `isOsSandboxApplicable()===true`。
2. **失败 fail-closed**：OS 沙箱无法应用/探测失败/命中源码注释中的 `sandbox_apply: Operation not permitted` 类错误时，拒绝执行，不回退到无沙箱宿主 spawn。
3. **平台矩阵限制**：至少在目标 macOS 版本实测；若无法证明在实际目标平台生效，C 项保持 `NEEDS VERIFICATION`，不得作为验收通过依据；不得把 macOS 配置声明当作执行证明。

### 11.4 方案 D 验收断言（DESIGN PROPOSAL）

1. **writable bind source 为 symlink 时拒绝**：在 worktree 内构造 writable 路径为 symlink 的用例（至少包含 `node_modules` 本身及 `node_modules/<subpath>` 祖先 symlink 情形），执行 `resolveScopedMounts` / 容器挂载构造 → 断言抛出 `SandboxRejectedError("MOUNT_SCOPE_INVALID")` 并被拒绝，不生成对应 `-v ...:rw` 挂载；行为与 readonly 路径已有 symlink 校验（`container-host.ts:1174-1192` 附近）对齐。
2. **正常 writable 路径不误拒**：真实目录/文件的合法 writable bind source 仍可生成挂载并通过相关回归。
3. **边界**：断言测试只证明堵住 §6.2(b) 条件性路径，不得作为堵住 §6.2(a) 或单独解除 B3 的证据。

### 11.5 `STAGENT_DISABLE_CONTAINER=1` 逃生舱审计断言（DESIGN PROPOSAL）

1. **双置空行为**：验收前/测试中若设置 `STAGENT_DISABLE_CONTAINER=1`，断言 `containerHost=undefined`（`server.ts:763-774`）且 `verificationContainerHost=undefined`（`server.ts:783-784`）；不得存在由此静默回退宿主执行或产生通过结论的路径。
2. **验收记录证明**：正式验收记录必须包含其**未设置证明**（记录检查方式、环境快照/可观测输出），仅口头声明不算证明。
3. **与 fail-closed 联动**：设置该逃生舱时 `SANDBOX_ENFORCED` 验证/Worker 路径必须失败关闭（`E_SANDBOX_CONTAINER_BLOCKED` / `E_ADAPTER_SANDBOX_LOCKED`），不得参与通过验收。

### 11.6 A+B 实施后续验收（见 §15）

- 完整测试矩阵见 §15.6；包括 Worker overlay 启用、GATEWAY 迁移拒绝、B 无 host symlink/独立副本完整性、D symlink 拒绝、逃生舱双置空及 Phase 2A fixture 注入校验。

---

## 12. 风险与残余暴露

- **[BLOCKED]** 当前默认 `GATEWAY_ENFORCED` + `SHARED_SYMLINK` 允许宿主进程沿 symlink 写 host `node_modules`；当前 `probeWriteProtection` 只验证临时子目录 chmod 写入拒绝，不证明 `.stagent`/host `node_modules` 不可写（§2、§4 V12-V15）。
- **[BLOCKED]** `approve()` 对真实 worktree 重新调用 `planDependencyStrategy`（`orchestrator.ts:2649-2670`），外部预检对真实路径无约束；无独立安全证明机制前，依赖策略不能被视为可安全应用。
- **[VERIFIED / 残余 NEEDS VERIFICATION]** 待核实 A（overlay 覆盖面）：Worker `SANDBOX_ENFORCED` 默认路径 overlay DISABLED 已 VERIFIED（`worker-registration-service.ts:182-183`、`server.ts:778`；`overlay:true` 仅 `server.ts:791-797`）；verification 路径 ENABLED。残余：Docker bind source symlink 运行时行为未实测（§5-A、§6.2(b)），Worker overlay 启用后的依赖来源兼容性待验证。
- **[RISK / DESIGN]** `STAGENT_DISABLE_CONTAINER=1` 逃生舱风险：该 env 同时使 `containerHost=undefined`（`server.ts:763-774`）与 `verificationContainerHost=undefined`（`server.ts:783-784`）。若被误用或验收时未记录，容器隔离整体关闭（虽然 SANDBOX 路径应 fail-closed，但会阻断执行、影响验收结果，且可能掩盖配置漂移）；验收记录必须包含其未设置证明（§11.5），不得以逃生舱状态宣称通过。
- **[RISK / VERIFIED 源码路径]** 生产 Worker 注册探测路径 `probe-execution-sandbox.ts:149-159` 省略 `mountMode`/`scope`，会落入 `docker-container-host.ts:442-443` 全量读写单挂载分支；当前 `workspaceRoot` 是探测临时工作区而非任务 Worktree（`probe-execution-sandbox.ts:150` 注释），但该分支确为生产可达，且宿主为默认无 overlay 的 `WorkerRegistrationService` 容器宿主（`worker-registration-service.ts:182-183,515-532`）。另：单段 `orchestrator.ts:2337-2360` 未传播 `mountMode`、`ContainerCliAdapter`（`container-cli-executor.ts:340-400`，当前生产 HTTP 未接线）亦会触达该兼容分支。
- **[NEEDS VERIFICATION]** 待核实 B（SEALED_SPEC 上游编辑面）：若用户可编辑/间接影响 `verification_spec.commands`，不可信命令可声明任意白名单内可执行文件/参数（`allowedCommands` 只匹配字符串，不限制文件写入）；上游权限需核实。
- **[NEEDS VERIFICATION]** 待核实 C（其他 command-runner/宿主 spawn 调用方）：`server.ts` Graph verify、release step-runner、preview `spawnManaged`、baseline rerun 等均可能以宿主用户权限在 worktree 或 checkoutDir 运行；仅处理主验证路径不等于覆盖这些路径。
- **[NEEDS VERIFICATION]** 待核实 D（macOS `sandbox-exec`）：源码注释显示 macOS 26.6 上 deny 规则失败；实际机器可用性未实测，不能作为当前兜底。
- **宿主执行权限面**：`GATEWAY_ENFORCED` 下 `runCommand`/`spawnManaged` 以宿主用户身份运行，未提供通用文件系统/网络/进程隔离；Gateway 工具 scope 检查、命令白名单和环境过滤不能阻止子进程直接写文件。
- **容器风险**：依赖 Docker Desktop/Engine、固定镜像 digest/可用性、容器运行时/挂载配置、网络 DENY 兼容性；image/overlay 不匹配可能 fail-closed 导致可用性下降；容器自身漏洞/越权不在本设计认证范围。
- **迁移风险**：存量 `GATEWAY_ENFORCED` 合同/证据/审批绑定与工作流（Fast Path/批处理/人工审批）升级涉及状态机与审批重签；不能未经授权改写历史或自动迁移；默认值变化可能导致旧流程中断。
- **架构残余**：OS 沙箱/容器/路径检查无法消除所有 TOCTOU（外部并发替换 symlink/路径）、平台差异、容器宿主配置漂移；需持续 fail-closed 与审计。

---

## 13. 与 P1.81 阶段二验收的关系

- **[VERIFIED]** P1.81 阶段二验证容器执行路径以 `SANDBOX_ENFORCED` 验证 runner 为容器后端（`orchestrator.ts:1449-1461,2148-2154`；`verification-container-runner.ts`）；覆盖事实见 §5-A：verification 路径 overlay ENABLED，Worker SANDBOX_ENFORCED 默认路径 DISABLED；其余调用面/兼容性仍需核实。
- **[BLOCKED / 边界]** 在主机依赖写隔离未解决前，不能使用默认 `GATEWAY_ENFORCED` 宿主执行路径来宣称完成真实合同执行/T-I/负例验收：宿主路径可写 host `node_modules`，且当前 probe/依赖策略证明不足（与 P2 `P2-EVIDENCE-TRUST-ISOLATION-FIXTURE-GATE` 的 B1/B3 阻断一致）。
- **[DESIGN PROPOSAL]** P1.81 阶段二验收应在 A（强制 SANDBOX + Worker overlay/挂载证据）与/或 B（无 host symlink/独立副本）满足 §11 断言后，再以真实合同、真实容器/隔离环境、真实写入测试和清理证据推进；实施设计见 §15；本威胁边界文档不改变 P1.81 `IN_PROGRESS` 或验收状态，也不替代阶段二验收记录。

---

## 14. 结论与下一步授权建议

- **结论（BLOCKED）**：当前实现无法满足 Host Node Modules Write Isolation；默认 `GATEWAY_ENFORCED` 宿主 spawn 与 `SHARED_SYMLINK` 普通 symlink 组合存在 host `node_modules` 写穿路径；Worker `SANDBOX_ENFORCED` 默认路径 overlay DISABLED 已 VERIFIED（§5-A），`probeWriteProtection` 仅 chmod 临时 `.stagent` 子目录，不能证明 targetDir/host 依赖只读；故本威胁边界在当前基线为 **BLOCKED**。
- **设计建议（DESIGN PROPOSAL）**：以 **A + B** 作为目标架构基线（A 强制容器化执行、补齐 Worker overlay 并 fail-closed；B 禁止 host symlink/使用隔离依赖副本），D 作为可选纵深防御（不能单独解除 B3），C 仅在目标平台经真实写入测试验证后作为可选纵深防御；明确 B 只是单点暴露修复而不是通用 host 隔离。A+B 实施设计见 §15。
- **待核实项状态**：§5-A 的 Worker overlay 覆盖面事实已 **VERIFIED（Worker 路径 DISABLED）**，Docker bind source symlink 运行时行为保留残余 **NEEDS VERIFICATION**；§5 的 B（SEALED_SPEC 上游命令编辑面）、C（其他 command-runner/宿主 spawn 调用方穷尽性）、D（macOS sandbox-exec 实际可用性）保持开放 **NEEDS VERIFICATION**，不得在文档/验收中当作已解决。
- **下一步授权建议**：先由人工审阅并确认威胁模型、A/B/D 方案选择与待核实项验证范围；在任何实现、合同执行或 P1.81 阶段二验收前，需另行取得明确的代码修改/运行/验证授权。本轮未进行任何实施或运行操作；本轮只修改本设计文档并新增 §15 实施设计。

---

## 15. A+B 组合方案实施设计（仅设计，不实施）

> **分类：DESIGN PROPOSAL / NEEDS VERIFICATION — IMPLEMENTATION NOT AUTHORIZED**
>
> 本节为任务二的 A+B 组合方案实施设计，仅描述未来实施边界、文件/接口与测试/验收要求，不修改生产源码、不创建 worktree、不安装依赖、不运行测试、不操作 Daemon/进程/合同/密钥、不做 Git 写操作。放置选择：**写入本文同一文档的新章节**，而不是另建文件，原因是任务一授权仅修改本设计文档，且保持威胁边界与实施设计同一真相源（后续若需拆分独立实施文档，应另行授权）。

### 15.1 设计目标与非目标

- **目标 A**：让 Worker `SANDBOX_ENFORCED` 容器路径获得与 verification 同等的 `node_modules`/`.tmp` overlay 防护；显式处置默认 `GATEWAY_ENFORCED` 存量合同，禁止静默宿主执行；补齐会落入全量读写兼容分支的可达路径。
- **目标 B**：禁止 `worktree/node_modules -> host/node_modules` 普通 symlink；以独立依赖副本或最小 fail-closed 设计替代；plan 绑定真实 worktreePath、lockfile 与完整性证明。
- **目标 D（可选纵深防御）**：`resolveScopedMounts` 对 writable bind source 拒绝 symlink；不能单独解除 B3。
- **非目标**：通用宿主文件系统隔离（需要 A/C 之外的通用机制）；OS 级 sandbox（方案 C 仍为 NEEDS VERIFICATION）；不自动迁移/改写存量合同或审批绑定；不在本设计授权下实现或运行。

### 15.2 方案 A 实施设计

#### 15.2.1 Worker `SANDBOX_ENFORCED` 获得 overlay 防护

**设计选择**：复用现有 `DockerContainerHost` 的 `verificationRuntimeNodeModulesOverlay` 机制（不新建第二套挂载逻辑），抽出中性工厂 `createRuntimeNodeModulesOverlayHost`，同时用于默认 Worker 宿主与 `WorkerRegistrationService` 默认宿主；verification host 保持 `server.ts:791-797` 的独立实例与固定摘要镜像不变。

1. **`daemon/worker/cli-host/docker-container-host.ts`**
   - 新增导出工厂（签名见 §15.5）：
     `createRuntimeNodeModulesOverlayHost(options: Omit<DockerContainerHostOptions, "verificationRuntimeNodeModulesOverlay">): DockerContainerHost`
   - 内部固定设置 `verificationRuntimeNodeModulesOverlay: true`，复用 `:445-452` tmpfs 与 `:625-642` 的 symlink/非目录 mountpoint 拒绝。
   - `DockerContainerHost` 暴露只读能力标志（供派工 gate）：`readonly runtimeNodeModulesOverlay: boolean`（等于 `opts.verificationRuntimeNodeModulesOverlay === true`）。
2. **`daemon/server.ts:778`**
   - 默认 Worker 路径：`containerHost = createRuntimeNodeModulesOverlayHost({ repoRoot: this.repoRoot, namePrefix: "stagent-worker" })`；不改 Worker 默认镜像语义（不套用 verification 的固定镜像/digest；镜像兼容性见下）。
   - verification 路径 `:791-797` 保持 `verificationRuntimeNodeModulesOverlay: true`、`imagePullPolicy:"never"`、固定验证镜像。
3. **`daemon/worker/verify/worker-registration-service.ts:182-183`**
   - 默认 `createContainerHost = () => createRuntimeNodeModulesOverlayHost({ repoRoot: this.repoRoot, namePrefix: "stagent-worker-probe" })`；server 不注入非 overlay 宿主。
   - `resolveProbePort`（`:515-532`）获得的宿主同样具备 overlay；`server.ts:2611-2614` 的默认构造链不变。
4. **`daemon/worker/sandbox/container-host.ts` 与派工门禁**
   - 在 `ContainerHostPort` 增加可选能力字段 `readonly runtimeNodeModulesOverlay?: boolean`（设计提案；现有测试替身需同步声明）。
   - `daemon/worker/default-worker-registry.ts` 的 `openhandsSandboxDispatchFactory`（`:184-245`）与 `worker-registration-service.ts:createContainerCliDispatchFactory`（`:218-270`）在允许 SANDBOX 派工前检查：`host.runtimeNodeModulesOverlay === true`，否则抛出 `WorkerDispatchError(E_ADAPTER_SANDBOX_LOCKED, ...)`（或设计批准的新错误码 `E_SANDBOX_OVERLAY_REQUIRED`）；fail-closed，不降级到无 overlay 容器或宿主。
   - 测试注入必须显式提供该能力；生产 `options.containerHost` 若由外部注入但未声明 overlay，Worker SANDBOX 派工被拒绝（程序化注入的 CONDITIONAL 路径收敛为 fail-closed）。
5. **配套路径修正（A 范围内）**
   - `daemon/pipeline/orchestrator.ts:2337-2360`：单段 `WorkerDispatchContext` 补传 `effectiveMountMode`（与双段 `:2522-2524` 对齐），避免 `readonly_enforced` 单段合同因 `writable_paths=[]` + 无 `mountMode` 落入 `docker-container-host.ts:442-443` 全量读写分支。
   - `daemon/worker/verify/probe-execution-sandbox.ts:149-159`：显式传入 `mountMode` 与最小 `scope`（具体 writable 路径按 probe 脚本需求在实现阶段确定），避免省略两者落入全量读写分支；探测工作区不改用任务 Worktree。
   - `daemon/worker/sandbox/container-cli-executor.ts`：为 `ContainerCliAdapterOptions` 增加可选 `scope` / `mountMode` 并在 `run()` 透传；若生产 `attachContainerCliExecutor` 不接线，应保留 fail-closed/禁用默认全量读写；`cursor-agent-container-protocol.ts` 的非生产测试路径可同步补显式 scoped，避免误用兼容分支。
6. **容器依赖来源兼容性（NEEDS VERIFICATION）**
   - 启用 overlay 后 `/work/node_modules` 是空 tmpfs，Worker OpenHands 容器若需运行仓库测试，必须使用镜像内只读依赖（如 `/opt/stagent-runtime/node_modules`）或经另行验证的只读依赖视图，并在 `OpenHandsSandboxAdapter.containerEnv()` 中配置 `NODE_PATH`/`PATH`；当前 OpenHands 镜像是否提供完整运行时依赖、是否需要调整镜像 digest 属实现前独立验证，不得以回退 host symlink 解决。

#### 15.2.2 `GATEWAY_ENFORCED` 存量合同处置策略（回答 P1.3 迁移问题）

**设计原则**：A 一旦实施，合同执行入口必须 fail-closed，不得静默将 `GATEWAY_ENFORCED` 合同继续交给宿主 `runCommand`，也不得自动改写已有合同/审批绑定。

1. **集中执行门禁（DESIGN PROPOSAL）**
   - 新增/集中函数（例如 `assertContractExecutionModeAllowed(contract)`，可放在 `daemon/pipeline/execution-mode-gate.ts` 或既有执行门禁模块）：
     - 仅允许 `worker_spec.control_mode === "SANDBOX_ENFORCED"` 进入合同执行/验证/T-I/Worker 派工；`GATEWAY_ENFORCED` 抛明确错误 `E_GATEWAY_HOST_EXECUTION_DISABLED`；`UNCONTROLLED_EXTERNAL` 继续按 schema 不可执行拒绝。
     - 调用点：`ContractOrchestrator.approve()` 在 `createTaskWorktree`/进入 `EXECUTING` 前（推荐在创建 worktree 前即拒绝，避免半配置现场）；`orchestrator.ts` 验证/义务命令执行边界（`1439-1461,2139-2154` 附近）；`daemon/worker/worker-dispatch.ts` 的 `requireControlledDispatch`（`:198-216` 附近）或调用方；`daemon/server.ts` Graph verify COMMAND 分支（`:4236-4247`，若其属于合同执行调用面）按同一策略拒绝；错误经 HTTP 层映射为显式 409（或项目当时约定的动作错误映射）并携带错误码。
   - `GATEWAY_ENFORCED` 不再有生产 host 执行回退；`STAGENT_DISABLE_CONTAINER=1` 也不是放行路径（容器被置空时 SANDBOX 仍失败关闭）。
2. **新建合同默认值**
   - 设计建议在实现 A 时将 `DEFAULT_WORKER_SPEC.control_mode`（`src/lib/contract.schema.ts:721-726`）及合同工厂默认（`:770,813`）改为 `SANDBOX_ENFORCED`（或由产品确认的显式默认），避免新建默认合同立即被门禁拒绝；`LEGACY_DIRECT/SEALED_SPEC` 仍只决定 `creation_mode`。此项涉及前端/测试/产品流程，需单独确认。
3. **存量合同分类处置**

| 存量状态 | 处置策略（DESIGN PROPOSAL） | 是否改写合同/证据 |
|---|---|---|
| 终态 `MERGED` / `ABORTED` | 不追溯改写；历史 Evidence/审批记录保持原样；新策略仅约束未来执行 | 否 |
| `PENDING_APPROVAL` / `PENDING_REVIEW`（未批准/未执行） | `approve()` 前置门禁返回 `E_GATEWAY_HOST_EXECUTION_DISABLED`；不得创建 worktree/进入 EXECUTING；通过显式修订合同 `worker_spec.control_mode` 到 `SANDBOX_ENFORCED`（`contract_revision` 递增）并重新审批，或新建 SANDBOX 合同替换 | 不自动改写；由用户/调用方显式发起并重新审批 |
| `PREPARING` / `EXECUTING` / `PENDING_RESUME`（进行中） | 部署/升级前应无进行中的 GATEWAY 宿主执行；若存在，下一执行/验证/恢复检查点被门禁拒绝并保留证据；不得自动切换为 SANDBOX、不得自动改写审批绑定；建议人工记录后中止（`ABORTED`）并以新 SANDBOX 合同重新走审批（或经独立迁移授权设计） | 否；保留已产生 Evidence/worktree 现场，不自动清理 |
| `AUDITED` 未合并 | 不再执行新的宿主命令；合并/归档操作不因本次执行门禁被追溯篡改；后续若需重执行/返工，按新合同或显式修订+重新审批处理 | 否（按既有状态机与审计要求） |

4. **审批绑定**：`approved_revision === contract_revision` 的现有约束保持不变；任何把 `control_mode` 改为 `SANDBOX_ENFORCED` 的修订都会使旧审批失效，必须重新审批；不得自动修改 `approved_revision`/`approvedBy`/Evidence 签名。
5. **P1.81 阶段二衔接**：Demo/验收合同若为 `GATEWAY_ENFORCED`，在 A 实施后必须新建/修订为 `SANDBOX_ENFORCED` 合同并满足 §11/§15.6 断言；不得用旧 GATEWAY 合同宣称通过。

### 15.3 方案 B 实施设计

#### 15.3.1 最小实现与目标实现

- **B-min（先行的最小安全实现，推荐先落地安全边界）**：**禁止 host symlink + fail-closed**。
  - `planDependencyStrategy` 永不返回 `SHARED_SYMLINK`；不再以 `probeWriteProtection().proven` 作为任何共享视图授权依据。
  - 若不能构造/验证独立依赖副本或未提供经校验的依赖 plan → 返回/抛出 `E_DEPENDENCY_VIEW_BLOCKED`（或 `E_DEPENDENCY_PLAN_NOT_SHARABLE`），`approve` 失败关闭，不创建 symlink、不自动 `runIsolatedInstall`、不进入 `EXECUTING`。
  - `mountDependencySymlink` 从生产路径移除；为避免旧调用方误用，改为显式拒绝（抛 `E_DEPENDENCY_HOST_SYMLINK_FORBIDDEN`）或保留仅测试可见的弃用路径，且不得删除未知 `worktree/node_modules`。
- **B-copy（完整替代）**：以 worktree 内独立依赖副本替代共享 symlink。
  - **创建时机**：仅在 `approve` Phase 2 通过绑定/完整性验证后、Phase 3 应用阶段创建（`worktreePath/node_modules` 由 worktree 私有）；不得在预检/`planDependencyStrategy` 中写入。推荐由包管理器按 lockfile 在 worktree 内安装（隔离缓存/离线优先），或从已校验来源进行完整字节复制；禁止 hardlink/reflink/共享挂载产生可写共享 inode（除非有 CoW/只读证明）。
  - **完整性验证**：
    1. lockfile：host/worktree 文件均非 symlink、SHA-256 一致；缺失/不一致 fail-closed；
    2. 安装/复制结果：`worktreePath/node_modules` 必须为真实目录、`lstat` 非 symlink；
    3. 文件清单摘要（相对路径 + 内容 SHA-256/大小/权限 + symlink 目标）：内部 symlink 仅允许相对路径且解析后仍位于 `node_modules`/worktree 内；拒绝绝对路径或指向 host 的 symlink；摘要与 lockfile/integrity 元数据绑定（如 `node_modules/.package-lock.json` 对应校验）；
    4. 摘要保存在 `ValidatedDependencyPlan.binding`（内存单次消费），不以 worktree 内可被任务代码修改的文件单独作为信任源；可用清单文件仅作审计辅助，使用前重新计算。
  - **生命周期**：
    - 归属 worktree；Phase 3 创建一次，成功才 transition `EXECUTING`；
    - 已存在真实目录时仅当 manifest 完全匹配方可幂等复用；symlink/未知目录/摘要不符一律冲突 fail-closed（`E_DEPENDENCY_VIEW_CONFLICT`），不删除未知现场；
    - 随 worktree 清理流程释放（本设计不授权自动清理失败现场；沿用 P2 设计的半配置保留语义）；
    - host `repoRoot/node_modules` 仅作为可能的只读复制来源/锁文件参照，任何写入都不得落到 host；副本写入只影响 worktree。
  - **失败处理**：安装/复制/校验失败返回明确错误，不落 symlink、不自动重试、不自动 fallback 到 host。
- **与 P2 三阶段的衔接**：保留 `p2-evidence-trust-isolation-fixture-gate.md` 的 Phase 1/2/3、真实 worktreePath 绑定、失效检查与不自动清理；将 Phase 2 的“旧 probe 安全证明”替换为 B-copy 的 `securityProof.kind = "ISOLATED_COPY_MANIFEST"`（或 B-min 的显式 fail-closed），`SHARED_SYMLINK` 不再作为合法策略。

#### 15.3.2 `probeWriteProtection` 与旧策略处理

- `probeWriteProtection` 不再被 `planDependencyStrategy` / `mountDependencySymlink` 用作安全授权；可保留为诊断/兼容测试 API，但返回 `proven=true` 不得满足 `ValidatedDependencyPlan.securityProof`。
- 现有 `SHARED_SYMLINK` 枚举值/兼容分支应删除或标记为永不返回；所有相关测试（`tests/daemon/write-protection.test.ts`、`deps-reuse.test.ts` 等）在实现前逐项复核，更新为验证拒绝/无 symlink/独立副本语义，不盲目保留旧断言。

### 15.4 方案 D 是否纳入本次实施范围建议

**建议：纳入 A+B 同一实施批次（或紧随其后的独立小提交），作为纵深防御；但不得作为 B3 解除条件，也不得替代 A/B。**

- 理由：改动局部（`resolveScopedMounts` writable bind source 校验）、fail-closed、与 readonly 路径已有行为对齐；成本低，可关闭 §6.2(b) 条件路径的未证实风险；但只堵 (b) 不堵 (a)，不能单独解除 B3。
- 设计改动：`daemon/worker/sandbox/container-host.ts:1088-1099` 前对每个 writable `rel`/`hostSource` 做 `lstat`/路径各段 symlink 检查与 `realpathSync` containment（在 `realWorktreeRoot` 内），发现 symlink 或逃逸抛 `SandboxRejectedError("MOUNT_SCOPE_INVALID", ...)`；函数签名 `resolveScopedMounts(...)` 不变。
- 验收：新增 D 测试（§15.6 D1-D3）；若产品/实施范围紧张，可延后 D，但不得把 D 写成已实现或作为 A+B 的前置证明。

### 15.5 改动点文件清单、函数签名变化

> 以下均为设计提案，未实施；行号基于当前基线，具体实现时需再次核对。

| 部分 | 文件 | 改动点 | 函数/类型签名变化（设计提案） | 兼容性/备注 |
|---|---|---|---|---|
| A | `daemon/worker/cli-host/docker-container-host.ts` | 抽出 overlay 工厂；暴露能力标志 | `export function createRuntimeNodeModulesOverlayHost(options: Omit<DockerContainerHostOptions, "verificationRuntimeNodeModulesOverlay">): DockerContainerHost`；`DockerContainerHost.runtimeNodeModulesOverlay: boolean` | 复用现有 overlay 实现，不改变 verification 固定镜像配置 |
| A | `daemon/server.ts` | 默认 Worker host 改用 overlay 工厂；verification host 保持 | 无函数签名变化（构造参数新增选项） | `:778`、`:791-797`、`:2611-2614` 链路需测试 |
| A | `daemon/worker/verify/worker-registration-service.ts` | 默认 `createContainerHost` 改为 overlay 工厂；SANDBOX 派工能力校验 | 无公开签名变化；`createContainerHost` 默认实现变更；新增 gate 错误 | `:182-183`、`:218-270`、`:299-318`、`:515-532` |
| A | `daemon/worker/sandbox/container-host.ts` | `ContainerHostPort` 增加可选 overlay 能力；D 校验 writable bind source | `readonly runtimeNodeModulesOverlay?: boolean`；`resolveScopedMounts` 签名不变，行为增加 `MOUNT_SCOPE_INVALID` | 测试替身需声明能力；与 D 共用文件 |
| A | `daemon/worker/default-worker-registry.ts` | `openhandsSandboxDispatchFactory` 校验宿主 overlay 能力 | 无导出签名变化；新增 `WorkerDispatchError` 条件 | 测试需更新 fake host |
| A | `daemon/pipeline/orchestrator.ts` | 单段 context 传播 mountMode；执行门禁；依赖服务注入（B） | `ContractOrchestratorOptions.dependencyPreparation?: DependencyPreparationPort`（B）；`approve` 内部 Phase 1/2/3；新增 `assertContractExecutionModeAllowed(contract): void` 调用 | 保持外部 `approve` 调用形状，HTTP 不接受客户端注入 plan |
| A | `daemon/worker/verify/probe-execution-sandbox.ts` | 探测输入补 `mountMode`/`scope` | `SandboxRunInput` 构造新增字段（内部） | 具体最小 writable scope 需实现前核实 probe 脚本 |
| A | `daemon/worker/sandbox/container-cli-executor.ts` | `ContainerCliAdapterOptions` 支持 scope/mountMode 并透传；避免全量兼容分支 | `ContainerCliAdapterOptions` 新增可选 `scope?: SandboxRunInput["scope"]; mountMode?: SandboxRunInput["mountMode"]` | 若生产不接线 attach 路径，保持禁用/明确报错 |
| A | `daemon/http/contract-routes.ts` / `daemon/worker/worker-dispatch.ts` | 新错误码 HTTP 映射/派工拒绝 | 新增 `E_GATEWAY_HOST_EXECUTION_DISABLED`、`E_SANDBOX_OVERLAY_REQUIRED`（名称可按项目码表调整） | 同步前端/错误测试 |
| A | `src/lib/contract.schema.ts` | 新建合同默认档位（产品确认后） | `DEFAULT_WORKER_SPEC.control_mode` 默认值由 `GATEWAY_ENFORCED` 改为 `SANDBOX_ENFORCED`（DESIGN PROPOSAL） | 涉及 UI/测试/存量迁移；需单独确认 |
| B | `daemon/deps/strategy.ts` | 移除 `SHARED_SYMLINK` 生产返回；定义隔离副本策略与 proof | `DependencyStrategy` 设计提案改为 `"ISOLATED_COPY" | "BLOCKED"`（或兼容别名）；`DependencyPlan` 增加 `securityProof: DependencySecurityProof`（提案字段）；`planDependencyStrategy(options)` 保留入参但不再以 probe 授权 | 与 P2 `ValidatedDependencyPlan` 对齐；详情见 §15.3 |
| B | `daemon/deps/resolver.ts` | 禁止 symlink 创建/冲突安全处理 | `mountDependencySymlink` 标记弃用/fail-closed；新增 `assertNoNodeModulesSymlink(worktreePathReal: string): Promise<void>`（或同步） | 不删除未知 `node_modules`；旧测试更新 |
| B | 新文件 `daemon/deps/isolated-copy.ts`（提案） | 独立副本创建/完整性验证 | `prepareIsolatedDependencyCopy(...)`、`verifyIsolatedDependencyCopy(...)`、`assertNoNodeModulesSymlink(...)`（详见下方） | 实现阶段需确认包管理器/lockfile 细节 |
| B | `daemon/pipeline/orchestrator.ts` | Phase 1/2/3 接线、禁止 symlink/自动 install；依赖端口注入 | `ContractOrchestratorOptions.dependencyPreparation?: DependencyPreparationPort`；`approve` 使用端口校验/应用 | fixture 可直接实例化 orchestrator 注入已验证 plan；HTTP 不暴露注入 |
| B | `daemon/deps/write-protection-probe.ts` | 不再作为安全证明（保持诊断/兼容） | 无签名变化或标记 deprecated；`proven` 不进入 `securityProof` | 保留旧测试仅验证 probe 行为 |
| D | `daemon/worker/sandbox/container-host.ts` | writable bind source symlink 拒绝 | `resolveScopedMounts` 签名不变；新增 `MOUNT_SCOPE_INVALID` 分支 | 与 A 同文件；行为对齐 `:1174-1192` |
| 测试/fixture | `tests/...`、Phase 2A fixture 脚本（另授权） | 测试矩阵与验证 plan 注入 | `FixtureIsolatedCopyDependencyPreparation implements DependencyPreparationPort`（仅测试/fixture） | 禁止通过 HTTP 接受注入；记录 STAGENT_DISABLE_CONTAINER 未设置证明 |

**新增接口草案（DESIGN PROPOSAL，不是现有源码）**：

```ts
// daemon/worker/sandbox/container-host.ts（提案）
interface ContainerHostPort {
  // ...现有成员...
  readonly runtimeNodeModulesOverlay?: boolean;
}

// daemon/worker/cli-host/docker-container-host.ts（提案）
export function createRuntimeNodeModulesOverlayHost(
  options: Omit<DockerContainerHostOptions, "verificationRuntimeNodeModulesOverlay">,
): DockerContainerHost;

// daemon/deps/isolated-copy.ts（提案）
export interface IsolatedDependencyCopyPlan {
  strategy: "ISOLATED_COPY";
  lockfile: LockfileCheck;
  manifestDigest: string;
  createdAt: string;
}
export async function prepareIsolatedDependencyCopy(input: {
  repoRootReal: string;
  worktreePathReal: string;
  lockfile: LockfileCheck;
}): Promise<IsolatedDependencyCopyPlan>;
export async function verifyIsolatedDependencyCopy(input: {
  worktreePathReal: string;
  expectedManifestDigest: string;
}): Promise<void>;
export async function assertNoNodeModulesSymlink(
  worktreePathReal: string,
): Promise<void>;

// daemon/pipeline/orchestrator.ts（提案）
export interface DependencyPreparationPort {
  validateForWorktree(input: {
    repoRootReal: string;
    contractId: string;
    worktreePathReal: string;
    lockfile: LockfileCheck;
  }): Promise<ValidatedDependencyPlan>;
  applyValidated(validated: ValidatedDependencyPlan): Promise<void>;
}
// ContractOrchestratorOptions 新增：
// dependencyPreparation?: DependencyPreparationPort
```

### 15.6 测试矩阵（实现后执行；本轮未运行）

| # | 部分 | 场景 | 期望断言 |
|---|---|---|---|
| A-T1 | A | 默认 Daemon 启动构造 Worker `containerHost` | 实例 `runtimeNodeModulesOverlay === true`；`server.ts:778` 默认路径已用 overlay 工厂 |
| A-T2 | A | 构造 `WorkerRegistrationService` 默认宿主 | `createContainerHost()` 实例 overlay enabled；探测/自注册路径宿主一致 |
| A-T3 | A | Worker SANDBOX 派工使用非 overlay 注入宿主 | fail-closed `E_ADAPTER_SANDBOX_LOCKED`（或批准的新码），不启动容器，不降级宿主 |
| A-T4 | A | Worker、verification 容器 Docker args | 均含 `/work/node_modules:rw,noexec,nosuid,nodev` 与 `/work/.tmp:...` tmpfs；host `worktree/node_modules` 为 symlink 时触发 `MOUNT_SCOPE_INVALID` |
| A-T5 | A | 单段 readonly_enforced Worker 上下文 | `WorkerDispatchContext.mountMode === "readonly_enforced"`，不落入全量读写兼容分支 |
| A-T6 | A | `SandboxProbeExecutionPort.execContainer` | `mountMode`/`scope` 显式存在；不调用全量读写单挂载分支；探测工作区与任务 Worktree 分离 |
| A-T7 | A | 存量 GATEWAY_ENFORCED 合同 approve/execution | 返回 `E_GATEWAY_HOST_EXECUTION_DISABLED` 或明确迁移错误；`runCommand`/宿主 spawn 计数 0；不自动改写合同/审批；终态历史合同不变 |
| A-T8 | A | 新建合同默认策略（若采纳默认值改动） | 新合同为 `SANDBOX_ENFORCED`（或按确认的策略），旧合同不自动迁移 |
| B-T1 | B | `planDependencyStrategy` 在 lockfile 一致 + 旧 probe proven + host node_modules 存在 | 永不返回 `SHARED_SYMLINK`；返回 `ISOLATED_COPY` 仅当独立副本 proof 有效，否则 `BLOCKED`/fail-closed；不调用 `runIsolatedInstall` |
| B-T2 | B | 禁止 symlink + 无独立副本可用 | approve 失败关闭；`worktree/node_modules` 不存在 symlink；不自动安装/不删除未知现场 |
| B-T3 | B | 独立副本创建/复用 | 副本为真实目录非 symlink；仅当 manifest digest 匹配时允许复用；篡改/摘要不符拒绝 `E_DEPENDENCY_VIEW_CONFLICT`/fail-closed |
| B-T4 | B | host node_modules sentinel 哈希 | 在 worktree 内写 `node_modules/...` 后 host sentinel 哈希/内容/权限不变；副本不共享可写 inode/路径 |
| B-T5 | B | 副本含绝对/逃逸 symlink 或 lockfile 不一致 | 完整性校验失败，fail-closed；不进入 EXECUTING |
| B-T6 | B | 失败后 approve 重试/半配置 | 不静默清理；worktree/branch/现场保留并返回明确错误（衔接 P2 设计） |
| D-T1 | D | writable bind source 为 `node_modules` symlink | `resolveScopedMounts` 抛 `SandboxRejectedError("MOUNT_SCOPE_INVALID")`，不生成 `-v ...:rw` |
| D-T2 | D | writable path 为 `node_modules/<subpath>`（祖先 symlink） | 同上拒绝；不得仅检查最终组件而放过祖先 symlink |
| D-T3 | D | 合法真实目录/文件 writable path | 正常生成挂载；现有 readonly 校验回归通过 |
| E-T1 | 逃生舱 | `STAGENT_DISABLE_CONTAINER=1` | `containerHost === undefined` 且 `verificationContainerHost === undefined`；SANDBOX 验证/Worker fail-closed；验收记录含未设置证明 |
| F-T1 | Phase 2A fixture | 注入 `FixtureIsolatedCopyDependencyPreparation`（真实 worktreePath + 匹配 lockfile + 独立副本 manifest） | Phase 2 验证通过、Phase 3 应用后进入 EXECUTING；未创建 host symlink；不调用旧 probe 授权 |
| F-T2 | Phase 2A fixture | 注入过期/绑定不符/篡改 manifest/仅旧 probe `proven=true` 的 plan | Phase 2 拒绝并 fail-closed；不进入 EXECUTING；`runIsolatedInstall` 调用数 0 |
| F-T3 | Phase 2A fixture | 设置 `STAGENT_DISABLE_CONTAINER=1` 或缺少容器/密钥前置 | 验收 fail-closed；记录明确阻断原因；不以通过收尾 |

### 15.7 与 Phase 2A BLOCKED 的衔接：fixture 如何注入已验证的 dependency plan

Phase 2A 当前阻断根因（P2 文档 §0/§1.6）是：`approve()` 在真实 worktree 上重新执行私有 `planDependencyStrategy` → 旧 probe 不能证明 `.stagent`/host `node_modules` 只读；`SHARED_SYMLINK` 不安全；且预检/外部脚本无法约束 `approve` 内部实际依赖决策。修复后设计如下：

1. **生产路径**：B 实施后 `approve` 内置 Phase 2/3 只接受 `securityProof.kind === "ISOLATED_COPY_MANIFEST"`（或等价独立副本证明）；拒绝旧 `probeWriteProtection` 证明、拒绝任何 symlink；失败 fail-closed。HTTP `POST /api/contracts/:id/approve` 不接受客户端 dependency plan 参数。
2. **受控注入缝**：`ContractOrchestratorOptions.dependencyPreparation?: DependencyPreparationPort`（仅进程内构造注入）；P0-15/Phase 2A fixture 脚本通过直接构造 `ContractOrchestrator`（与现有 P0-15 直调 orchestrator 的 fixture 模式一致）注入 `FixtureIsolatedCopyDependencyPreparation`：
   - `validateForWorktree` 接收真实 `repoRootReal/contractId/worktreePathReal/lockfile`，验证 fixture 创建的独立副本目录（非 symlink、lockfile host/worktree 哈希一致、manifest digest 匹配）并返回带完整 `binding` 与 `securityProof` 的 `ValidatedDependencyPlan`；
   - orchestrator 仍执行真实 Phase 1 `createTaskWorktree`、绑定路径/状态、Phase 3 前复检；不绕过 `approve` 状态机或 Evidence 写入；
   - `applyValidated` 仅校验/确认独立副本，不创建 host symlink、不修改 host `node_modules`。
3. **fixture 前置与证明**：
   - fixture 记录 `STAGENT_DISABLE_CONTAINER` 未设置证明；若走 Worker/验证容器，确认 Worker/verification host overlay 已启用且镜像/digest 条件满足；
   - fixture 生成的合同必须是 `SANDBOX_ENFORCED` 或按 A 迁移后的合法档位，不使用将被子禁拒绝的 `GATEWAY_ENFORCED`；
   - 原有 P2 负例（strict trust 缺失根/旧密钥拒绝）保持不变，新增 F-T2/F-T3 负向断言；不得以 mock approve 或伪造 Evidence 通过；
   - 修复后仍需实现、测试并在独立授权下重跑 Phase 2A/B2/B3；本设计本身不解除 Phase 2A BLOCKED，也不改写 P2 文档的最终 `BLOCKED` 裁定。

### 15.8 建议实施顺序与退出条件（仅设计建议）

1. 先完成方案 D 与 A 的 Worker overlay 工厂/能力 gate 实现及测试（A-T1~A-T8、D-T1~D-T3、E-T1）。
2. 实现 A 的执行模式门禁与存量合同迁移错误语义（含新建合同默认值产品确认；A-T7/A-T8）。
3. 实现 B-min（禁止 symlink + fail-closed）并移除生产旧 probe 授权路径（B-T1/B-T2）。
4. 实现 B-copy 独立副本与完整性/manifest 校验（B-T3~B-T6），接入 `DependencyPreparationPort`。
5. 在独立授权下更新并运行 Phase 2A fixture（F-T1~F-T3）与 P1.81 阶段二验收；在此之前本文总体状态仍为 **BLOCKED / DESIGN PROPOSAL**，不得将设计完成表述为已实现或已验收。
