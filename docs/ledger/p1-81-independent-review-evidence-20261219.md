# P1.81 独立审查证据记录

- 日期：2026-12-19
- 仓库：`he18718143986-design/IDE`
- 基线：`main` @ `e6766e497d8ca3c8f438f35111f807fc5aad8ab6`
- 记录分支：`docs/p1-81-review-evidence-20261219`
- 范围：Design step、Gateway command execution、command runner 的静态代码审查
- 状态：**审查记录；不是修复提交，不代表 CI 或集成验收通过**

## 1. 证据等级与审查边界

本记录将结论分为三类：

1. **已确认事实**：能直接从所列源码实现观察到的行为。事实本身不自动等于规范违例。
2. **待定授权／设计边界**：实现事实已确认，但是否构成缺陷取决于尚未核实的正式规范、调用链或产品决策。
3. **修复要求／验证要求**：为消除已确认风险或关闭待定问题提出的工作要求；不是声称修复已经实施。

本次为静态审查。未运行测试、未执行命令、未修改业务源码、未创建或审批合同、未触发 admission、未启动 Worker。引用的行号以本记录对应的 `main` 源码为准；后续提交可能使行号变化，应以链接中的文件和代码为准。

## 2. 已确认事实

### F-01：Gateway 通过实例字段临时切换 command executor

源码：[`daemon/mcp/gateway.ts`](../../daemon/mcp/gateway.ts)，`withCommandExecutor()`、构造函数和 `handleExecCommand()`。

实现将 `commandExecutor` 保存为 `ScopedWorktreeGateway` 实例字段；`withCommandExecutor()` 保存旧值、设置新值、await 回调，最后在 `finally` 中恢复旧值。命令处理路径从该实例字段读取执行器。

**确认事实**：执行器选择是实例级可变状态，不是显式绑定到单次调用的局部参数。

**风险推论（有条件）**：如果同一 Gateway 实例上的多个 `withCommandExecutor()` 操作可重叠执行，保存／恢复顺序可能交错，导致某次命令读取到另一操作的执行器或默认执行器。该风险依赖于调用方是否允许并发重叠；本次没有运行并发复现测试，也没有据此断言生产环境已经发生串用。

### F-02：Gateway 内定义了 ExecToken 写校验，但命令执行片段没有调用它

源码：[`daemon/mcp/gateway.ts`](../../daemon/mcp/gateway.ts)，`assertExecTokenOrDeny()` 与 `handleExecCommand()`。

**确认事实**：Gateway 类中存在 `assertExecTokenOrDeny()`，其校验内容绑定合同 ID、Worktree 和有效 writable paths；命令执行路径在准备环境后调用 `this.commandExecutor(...)`。本次核对的 Gateway 命令分发／执行路径未见调用该校验函数。

**不作出的结论**：这不足以证明命令执行完全没有令牌保护，也不足以证明违反既定授权规则；还需核实 Gateway 外层调用链、ExecToken 的规范适用范围，以及命令可写副作用的授权模型。

### F-03：命令执行具备多层独立约束

源码：[`daemon/mcp/gateway.ts`](../../daemon/mcp/gateway.ts)；[`daemon/runner/command-runner.ts`](../../daemon/runner/command-runner.ts)。

已观察到的机制包括：Worker 使用合同命令别名；别名必须存在于合同验证命令；追加参数经过策略校验；拒绝 Shell 元字符；构建合同约束的命令白名单；命令执行使用任务剩余预算与命令自身超时的较小值；传递 AbortSignal、看门狗回调、环境变量策略和秘密脱敏。Runner 对命令进行精确白名单匹配，并以 `shell: false` 启动子进程。

**结论边界**：这些机制证明存在命令授权和执行约束，不等于证明 ExecToken 覆盖，也不等于完成了安全性测试。

### F-04：Design step 对设计结果进行校验、挂起或写入设计记录

源码：[`daemon/supervisor/design/design-step.ts`](../../daemon/supervisor/design/design-step.ts)。

已观察到：设计生成后执行校验；DN-2 路径会再次生成并在仍需依赖时挂起；无效设计写 suspension；检测到 escalation 时写入 suspension 并写设计产物；正常路径写入 design note 与 obligations 文件。

**结论边界**：这描述的是该步骤的可见实现，不代表整个 Supervisor 生命周期没有其他执行副作用。

### F-05：空的 escalation-missed 列表不会覆盖既有记录

源码：[`daemon/supervisor/design/design-step.ts`](../../daemon/supervisor/design/design-step.ts)，`writeEscalationMissed()`。

**确认事实**：当 `missed.length === 0` 时函数直接返回；非空时才创建目录并写入包含 `pending_resume` 的 JSON 记录。

**可能影响（尚未定性）**：若该文件被下游当作当前状态读取，先前的待恢复记录可能在后续无遗漏的运行中继续保留；若它是历史事件证据，则不覆盖可能是有意设计。需要核实读取方和状态语义，不能仅凭写入函数断言状态错误。

### F-06：依赖意外处理函数只从输入数组取第一个依赖

源码：[`daemon/supervisor/design/design-step.ts`](../../daemon/supervisor/design/design-step.ts)，`insertDependencyStubBeforeOriginal()`。

**确认事实**：输入类型允许多个依赖，但当前函数通过 `opts.dependencies[0]` 选取 `primary`，并据此构造一个 dependency stub。

**结论边界**：已确认本函数单次只构造一个依赖桩；是否是缺陷取决于上层是否保证每次只传一个依赖，或产品流程是否有意逐个处理。

### F-07：依赖批准的计划写入与原合同 abort 分属调用方步骤

源码：[`daemon/supervisor/design/design-step.ts`](../../daemon/supervisor/design/design-step.ts)，`applyDesignDependencyAllow()` 及其调用约定。

**确认事实**：注释明确说明该函数负责插入依赖桩／写入计划，原合同 abort 由调用方负责；二者不是本函数内部的单一原子操作。

**可能影响（尚未定性）**：若写计划成功而调用方 abort 失败，可能出现中间状态。是否可发生、是否已有恢复或幂等机制，需要继续检查调用方和持久化协议。

## 3. 待定授权边界与需补证问题

| ID | 待定问题 | 需要取得的证据 | 在补证前的定性 |
|---|---|---|---|
| U-01 | `withCommandExecutor` 的调用是否可能在同一 Gateway 实例上并发重叠？ | 全部调用点、调度／锁语义、并发测试 | 条件性竞态风险，不宣称已发生 |
| U-02 | ExecToken 是否必须约束 `stagent_exec_command`？ | ExecToken 正式规范、合同授权模型、Gateway 外层调用链及命令副作用边界 | 授权范围待定，不登记为已确认违规 |
| U-03 | `escalation-missed.json` 是当前状态还是不可变历史证据？ | 所有读取方、恢复流程、状态迁移规范 | 语义待定 |
| U-04 | 依赖审批入口是否保证一次仅传一个依赖？ | 全部调用点、输入 Schema、用户审批交互和任务约定 | 单次只插入首项是事实；产品缺陷待定 |
| U-05 | 计划持久化与合同 abort 是否有事务／补偿／恢复保障？ | 调用方完整流程、存储原子性、失败注入测试、恢复逻辑 | 跨步骤边界是事实；一致性缺陷待定 |

## 4. 修复要求与验收条件

以下为后续任务要求，**尚未实施**。

### R-01：隔离 command executor 的调用作用域（优先级：P1）

- 优先将 executor 显式传递到单次命令操作，避免依赖 Gateway 实例字段临时切换。
- 如架构上必须保留实例字段，必须证明同一实例的操作严格串行，并对嵌套调用、并发调用、异常和取消路径作出明确约束。
- 测试至少覆盖两个不同 executor 的并发交错、其中一个操作先完成、回调抛错和嵌套调用。
- 验收：每次命令只使用所属操作指定的 executor；失败和结束后不污染其他操作或默认执行器。

### R-02：先裁定 ExecToken 的规范适用范围，再决定是否改代码（优先级：P1，授权决策阻塞）

- 不得仅凭本次静态观察直接把命令执行纳入或排除 ExecToken。
- 先形成明确的授权决策：ExecToken 是文件写删专用，还是覆盖所有可能改变 Worktree 状态的工具／命令。
- 若命令执行应受令牌约束，令牌校验必须在执行副作用发生前完成，并验证合同 ID、Worktree、Scope digest 和令牌生命周期。
- 若命令执行不受该令牌约束，必须记录替代的命令执行授权依据及其边界。
- 验收：规范、实现、测试三者一致；正反向授权测试覆盖命令别名和命令可能产生的文件副作用。

### R-03：明确 escalation-missed 记录生命周期（优先级：P2）

- 明确文件是事件历史还是当前待恢复状态。
- 若为当前状态，必须定义无遗漏／已恢复时的显式清除或状态迁移，并保证崩溃恢复一致。
- 若为历史证据，采用追加事件或独立状态投影，不应把“空列表直接返回”误读为状态已清除。
- 验收：连续运行“有遗漏 → 无遗漏 → resume”的测试，状态和历史记录均符合规范。

### R-04：明确多依赖处理契约（优先级：P2）

- 核实调用方是否保证数组最多一项。
- 若允许多项，必须逐项创建依赖桩，保证 ID 唯一、排序稳定、计划 patch revision 连贯，并处理部分失败。
- 若产品明确逐项审批，则将输入约束、API 类型和测试改为显式单项语义，避免数组接口造成误解。
- 验收：零项、一项、多项、重复依赖和中途失败均有测试。

### R-05：保证依赖计划更新与合同 abort 可恢复（优先级：P2）

- 梳理完整调用方顺序和持久化边界。
- 设计事务、幂等补偿或可恢复状态机；不得假定两个独立写操作天然原子。
- 覆盖“计划写入失败”“计划成功但 abort 失败”“进程在两步之间退出”“重复恢复”等故障注入场景。
- 验收：任何中间状态可被检测并安全恢复；不得出现静默地让已批准依赖桩与原合同状态不一致。

## 5. 建议的后续执行顺序

1. 先完成 U-01 与 U-02 的调用链／规范补证；R-01 可独立建立修复任务。
2. 对 U-03、U-04、U-05 分别取得读取方、调用方和生命周期证据。
3. 将确认的缺陷与待定设计决策分开建立任务；不得把待定项直接升级为“已证实违规”。
4. 修复后执行针对性单测、并发／故障注入测试及相关完整 CI。
5. 只有在证据和 CI 均齐备后，才更新 P1.81 的验收状态。

## 6. 当前结论

本记录确认了若干源码行为和需要补证的风险，但**没有据此判定 P1.81 已通过，也没有将所有风险都认定为已证实缺陷**。当前阻塞重点是 executor 的并发作用域，以及 ExecToken 的正式授权边界。其余事项先按待核实语义和一致性风险管理。

---

## 7. U-01 / U-02 独立补证（2026-12-19）

本节基于 main 当前源码及正式运行时规范补证，是对 §3 中 U-01、U-02 的状态更新；若与前文“待补证”表述冲突，以本节为准。此次仍为静态核对，没有运行并发测试或执行实际命令。

### 7.1 U-01：executor 并发调用链

**已核实的调用链事实**

1. ScopedWorktreeGateway.withCommandExecutor()（daemon/mcp/gateway.ts）修改同一个 Gateway 实例的 commandExecutor 字段，等待传入 operation 完成后在 finally 恢复旧值。handleExecCommand() 在最终执行点读取 this.commandExecutor。因此“字段可被重叠调用交错”是一个真实的结构性风险条件。
2. 当前源码中发现的 Orchestrator 两处调用点：
   - 验证命令：executeWithSignal() 内调用 gateway.withCommandExecutor(..., invokeVerificationCommand)。
   - obligation 命令：runWorkerInternal() 内调用 gateway.withCommandExecutor(verificationRunner, invokeObligationCommand)。
3. 对应公开入口 Orchestrator.execute(contractId) 和 Orchestrator.runWorker(contractId, ...) 都以同一 contractLockPath(repoRoot, contractId) 进入 withContractLock()。execute() 内部验证命令循环和 runWorkerInternal() 中 obligation 调用均 await 当前 scoped operation 后才继续。
4. Daemon 的 McpHttpServer 通过 getActiveGateway() 取得活动 Gateway，但其构造默认 allowedTools 仅为 stagent_web_ingest；生产 DaemonServer 构造处未传入扩展工具清单。因此当前默认 HTTP MCP 路径没有把 stagent_exec_command 暴露为并行外部入口。
5. tests/daemon/p1-81-verification-in-container.test.ts 覆盖的是单次 scoped operation 后恢复旧 executor；没有覆盖两个不同 executor 并发重叠、嵌套或交错完成。

**补证结论**

- 对当前已发现的生产 Orchestrator 命令调用链，合同级互斥锁 + 顺序 await 为 executor scope 提供了串行化；未发现当前正常生产入口会使这两处 scoped executor 操作在同一合同 Gateway 上重叠。
- 因而，原先 U-01 的“生产路径是否并发重叠”已得到静态调用链层面的否定性证据，目前不能将 executor 串用登记为已发生缺陷。
- 但 withCommandExecutor() 本身仍是公开的实例字段切换 API，Gateway callTool() 本身没有在该层获取合同互斥锁。未来新增调用点、绕过 Orchestrator 的直接调用或测试／集成代码若并发使用同一 Gateway，仍可能触发交错。当前测试也未对此提供防回归保护。

**状态：U-01 部分关闭（当前受控生产调用链已补证；通用 API 的并发安全性仍未由实现本身保证）。**

建议：不把“已发生竞态”列为缺陷；R-01 降为防御性改进。优先考虑将 executor 作为单次执行参数传递，或增加明确的并发拒绝／串行化机制，并补充交错测试。若决定保留当前设计，应将“所有 scoped executor 调用必须处于合同锁内且不可并发重入”写成可测试不变量。

### 7.2 U-02：ExecToken 正式授权范围

**正式规范与实现证据**

1. docs/specs/runtime-contract-and-safety.md §5.1“双层 Token”将外部 session-token 与内部 exec_token 区分，说明 exec_token 绑定 contract_id + Worktree；§5.2 规定 PAUSED／越界时硬吊销，恢复使用一次性 resume_token + jti。
2. 同一规范 §2 的阶段表将签署后授权描述为 Worker 只能在该合同 Worktree 的 writable_paths 内施工；确认方案前禁止下发 exec_token。该段描述的是施工写范围，没有写明“每条验证命令执行前必须校验 exec_token”。
3. daemon/mcp/gateway.ts 的 ScopedGatewayOptions.execToken 注释明确写为“签署后施工写权”，并说明配置后写／删必须持有未吊销 token；assertExecTokenOrDeny() 实际只在 handleWriteFile() 和 handleDeleteFile() 的副作用前被调用。
4. handleExecCommand() 走的是另一套授权链：合同 verification_spec.commands 中的 alias/executable 匹配、追加参数策略、Shell 元字符拒绝、合同命令白名单和 command-runner 精确匹配；SANDBOX_ENFORCED 的 Orchestrator 路径再用 verification container runner 作为执行后端。
5. daemon/core/exec-token.ts 的 assertExecTokenForWrite() 方法注释本身定义为“Gateway 写路径校验”，检查 token 存在／有效、合同 ID、Worktree 和 writable_scope_digest。tests/daemon/p1-73-exec-token-scope-digest.test.ts 的 Gateway 集成用例验证的是 stagent_write_file 在 Scope digest 不匹配时被拒绝，并未把 stagent_exec_command 纳入 token 校验测试。

**补证结论**

- 当前可查的正式规范和实现共同支持：exec_token 的直接、明确适用范围是签署后的 Worktree 文件施工写权，在 Gateway 中落实为 stagent_write_file 与 stagent_delete_file 的写／删前校验；它不是当前命令别名／验证命令白名单的替代物。
- 当前未找到正式规范要求 stagent_exec_command 每次调用必须直接持有或校验 exec_token。因此，之前“命令路径未调用 ExecToken helper”这一源码观察不能被提升为授权违规；按现有规范文本，命令执行走合同命令授权与执行隔离机制。
- **仍保留一个更窄的边界问题**：命令进程可能产生文件系统副作用。SANDBOX_ENFORCED 下由容器挂载范围约束；非该模式的命令路径是否允许对合同 writable scope 以外的路径产生副作用，需按各 control_mode 的正式承诺和 runner/OS 隔离边界另行审查。这是命令副作用隔离问题，不应偷换成“ExecToken 必须加到命令入口”。

**状态：U-02 的直接令牌适用范围已补证；不构成缺陷。命令副作用与不同 control_mode 的文件系统隔离仍是独立审查项。**

### 7.3 补证后行动项调整

| 原 ID / 要求 | 补证后状态 | 后续处理 |
|---|---|---|
| U-01 | 当前 Orchestrator 生产路径串行化已获得源码证据；通用 Gateway API 仍非并发安全 | 不报告已发生竞态；R-01 作为防御性改进或调用约束，不阻断当前路径 |
| U-02 | ExecToken 适用范围为 Gateway 文件写／删；命令执行走独立合同命令授权链 | 撤销“exec 命令缺 token 校验即违规”的推断；单独检查命令副作用隔离 |
| R-02 | 原“决定是否将命令纳入 ExecToken”的前置决策已由现有规范基本回答 | 不把 exec_token 校验机械添加到命令入口；若要改变令牌范围，必须先修改规范并单独授权 |

**引用源码（main 当前版本）**

- daemon/mcp/gateway.ts：withCommandExecutor()、assertExecTokenOrDeny()、handleWriteFile()、handleDeleteFile()、handleExecCommand()、最终 this.commandExecutor(...) 调用。
- daemon/pipeline/orchestrator.ts：execute()、runWorker() 的 withContractLock()；两处 withCommandExecutor() 调用；Gateway 构建时注入 execToken。
- daemon/mcp/http-server.ts：默认 allowed tools 仅注册 stagent_web_ingest，JSON-RPC tool call 通过 Gateway dispatch。
- daemon/server.ts：MCP Server 构造绑定 orchestrator.getActiveGateway()，且未覆盖默认 allowed tools。
- daemon/core/exec-token.ts：ExecTokenClaims、issueExecToken()、assertExecTokenForWrite()。
- docs/specs/runtime-contract-and-safety.md：§2 阶段授权表、§5.1 双层 Token、§5.2 越界吊销。
- tests/daemon/p1-81-verification-in-container.test.ts：只验证 executor scope 正常恢复。
- tests/daemon/p1-73-exec-token-scope-digest.test.ts：Scope digest 对 Gateway 文件写入的拒绝测试。



## 8. U-03 命令副作用隔离专项审查（2026-12-19）

### 8.1 审查边界与方法

本节针对命令执行进程及其后代的文件系统副作用，区分 Gateway 受控路径与容器沙箱路径。审查依据当前 `main` 源码与既有测试；本轮没有在真实机器上执行命令、没有运行 CI，也没有修改业务源码。源码链接均指向审查时读取的 `main` 文件。

### 8.2 已确认事实

**U03-F01：GATEWAY_ENFORCED 的命令执行不是 OS 级 Worktree Scope 沙箱。**

- `daemon/pipeline/orchestrator.ts` 的验证命令路径（约 L1439-L1461）仅在 `worker_spec.control_mode === "SANDBOX_ENFORCED"` 时，通过 `gateway.withCommandExecutor(createVerificationContainerCommandRunner(...))` 替换命令执行后端；其他控制模式直接调用 `invokeVerificationCommand()`。
- 同文件 obligation 命令路径（约 L2139-L2154）采用相同分支：只有 `SANDBOX_ENFORCED` 进入容器 runner，其他模式直接调用 Gateway。
- `daemon/runner/command-runner.ts` 的 `runCommand()` 使用 `spawn(executable, args, { cwd: options.cwd, env, shell: false, detached: true })`。这里将 cwd 设置为调用方给定目录，但没有 OS 级文件系统 Scope 限制；`shell:false` 只约束 shell 解析，不限制进程通过绝对路径或父目录访问其他文件。
- `tests/daemon/p1-73-subprocess-scope-boundary.test.ts` 的 P173-D1 明确构造了“cwd 位于 Scope 内、普通子进程向 Scope 外绝对路径写入”的哨兵场景，并断言写入成功；测试标题和断言将结果标记为 `ARCHITECTURE_GAP_PENDING_DECISION`。
- `daemon/pipeline/orchestrator.ts` 的 RuntimeInterceptor 快照把 `filesystem_permissions` 设为 `GATEWAY_ONLY`、`command_permissions` 设为 `WHITELIST_ONLY`（约 L2724-L2735），但这两个字段本身没有给普通子进程增加 OS 文件系统隔离。

**结论：** Gateway 文件工具的 Scope 检查不能约束被允许启动的普通命令及其子进程。现有代码和哨兵测试共同证明：GATEWAY_ENFORCED 的“命令白名单 + Worktree cwd”不等同于“命令进程只能写合同 writable_paths”。这是明确的隔离能力缺口，不是 ExecToken 缺失问题；不得把它改写成“每次命令必须校验 exec_token”。

**U03-F02：SANDBOX_ENFORCED 的主要命令执行路径确实进入容器宿主，且验收阶段设置只读挂载。**

- Worker 派工的容器执行由 `daemon/worker/sandbox/container-cli-executor.ts` 走 `runInSandbox()`，该执行器拒绝 `GATEWAY_ENFORCED` / `UNCONTROLLED_EXTERNAL` 声明，只支持 `SANDBOX_ENFORCED`。
- `daemon/worker/cli-host/docker-container-host.ts` 构造 Docker 参数时包含 `--cap-drop ALL`、`--security-opt no-new-privileges`、资源限制及网络策略；`DENY` 映射到 Docker `--network none`。有 scope/mountMode 时使用 `resolveScopedMounts()` 产生 Worktree 根只读和授权路径细粒度读写挂载；没有 scope/mountMode 才会兼容回退全卷读写。
- `ContractOrchestrator.resolveContainerMountMode()` 将 acceptance/T 阶段映射为 `readonly_enforced`，construction/I 阶段映射为 `scoped`。验证命令路径显式传 `mountMode: "readonly_enforced"`；obligation runner 传入 `scoped` 并按 T/I 阶段提供可写和只读例外。
- Docker runner 把容器工作目录限制在 Worktree 内，并把取消信号传给 ManagedProcess；超时或客户端被信号终止时调用容器清理。

**结论：** SANDBOX_ENFORCED 的执行设计与 GATEWAY_ENFORCED 不同，不能把 P173-D1 的普通宿主子进程结果直接外推为容器内可越界。当前证据支持容器挂载层具备只读根／授权 rw 子挂载的设计，但本轮没有运行真实 Docker 对抗测试，不能宣称所有 symlink、bind mount 或宿主路径绕过都已被实测排除。

**U03-F03：超时与取消有进程树回收机制，但回收失败会被记录而非阻止结果返回。**

- `command-runner.ts` 使用独立进程组（`detached: true`），超时与 AbortSignal 共用 `killProcessTree()`；回收报告包含 `confirmed`，完成结果带回 `treeKill`。
- `process-tree.ts` 在 Unix 通过负 PID 对进程组发信号，在 Windows 通过 `taskkill /T`；先 SIGTERM，宽限后 SIGKILL，并在时限内确认进程组消失。
- `command-runner.ts` 的 `finish()` 等待 killPromise，但即使回收报告 `confirmed=false`，仍会 resolve 命令结果；源码注释也明确“回收失败不阻断结果返回，但 confirmed=false 会体现在报告中”。
- 既有 `tests/daemon/process-tree.test.ts` 覆盖三代忽略 SIGTERM 的进程在超时及 abort 后被 SIGKILL 回收，并断言心跳停止、进程组消失及无残留进程。

**结论：** 进程树清理具备实现和测试证据；但若某次回收最终 `confirmed=false`，调用方仍会收到失败命令结果而不是清理失败异常。是否必须进一步阻断后续状态推进，应结合 deadlock/PAUSED 与 evidence 消费链专项核对；本轮不据此直接认定可绕过门禁。

### 8.3 挂载路径与符号链接审查边界

- `resolveScopedMounts()` 对 Worktree root 做 `realpathSync`，对 readonly exception 明确拒绝 symlink 并核对真实路径仍在 Worktree 内。
- 对 writable_paths，当前代码在生成 rw bind mount 时按 `path.resolve(normalizedRoot, rel)` 形成宿主 source；该循环未像 readonly exception 一样对已存在的 writable source 做 `lstat` symlink 拒绝及 `realpath` containment 核验。
- 这构成需要单独验证的风险点，但仅凭 TypeScript 拼接路径尚不能断言 Docker daemon 对 symlink source 的最终解析行为或证明实际越界。故标记为 **待验证，不作为已确认缺陷**；应通过真实 Docker 集成测试验证目录 symlink、文件 symlink、dangling symlink、目标在 Worktree 外等情形。

### 8.4 缺陷与后续任务裁决

**已确认缺口：GATEWAY_ENFORCED 普通命令进程可写合同 Scope 外路径。** 证据不只是测试覆盖缺失：既有 P173-D1 已有可执行哨兵断言，且生产 `runCommand()` 只设 cwd、没有 OS Scope 限制。应建立独立架构修复任务，先明确产品/安全决策：是将此模式降级为“命令白名单但无文件系统隔离”，还是为命令进程增加可验证的 OS 级隔离；不得未经决策擅自改变控制模式语义。

**未确证项：**
- Docker writable bind mount 的 symlink 逃逸：需要真实 Docker 测试，暂不立缺陷。
- `treeKill.confirmed=false` 对后续状态推进的影响：需要追踪 deadlock、暂停及 evidence 门禁链，暂不立缺陷。
- 本轮未运行任何测试或 CI；既有测试源码只证明测试设计与断言，不代表本轮重新执行通过。

### 8.5 本节证据索引（审查时 main）

- `daemon/pipeline/orchestrator.ts`：验证命令控制模式分支约 L1439-L1461；obligation 命令分支约 L2115-L2154；RuntimeInterceptor 权限快照约 L2724-L2735。
- `daemon/runner/command-runner.ts`：CommandRunnerOptions 约 L125-L148；spawn / timeout / abort / finish 约 L545-L648。
- `daemon/runner/process-tree.ts`：进程组信号与确认逻辑约 L35-L151。
- `daemon/worker/sandbox/container-host.ts`：输入围栏约 L520-L635；挂载计算约 L837-L1205。
- `daemon/worker/cli-host/docker-container-host.ts`：Docker 参数与挂载执行约 L360-L470、L570-L814。
- `daemon/worker/sandbox/container-cli-executor.ts`：SANDBOX_ENFORCED 执行器与结果验证。
- `tests/daemon/p1-73-subprocess-scope-boundary.test.ts`：P173-D1 约 L1-L48。
- `tests/daemon/process-tree.test.ts`：多代子进程 timeout/abort 清理测试约 L14-L23、L117-L178。
- `tests/daemon/p0-3b-container-scope-fail-closed.test.ts`、`tests/unit/docker-container-host-mounts.test.ts`、`tests/daemon/p1-81-verification-in-container.test.ts`：容器挂载和只读模式测试。

**U-03 状态：** 普通 Gateway 命令进程的 Scope 外写入缺口已确认；SANDBOX_ENFORCED 容器挂载机制有静态与既有测试证据，但真实 Docker 对抗验证未执行；symlink bind source 与回收未确认分支仍待验证。此记录不代表修复或 CI 验收完成。


## 9. U-03 隔离语义决策与 Docker writable bind symlink 独立核查（2026-12-19）

### 9.1 Issue #772 隔离语义决策

**决策：采用方案 1。** `GATEWAY_ENFORCED` 保留为现有控制模式，但其保证边界明确限定为 Gateway 文件工具受控与命令白名单约束；它**不提供普通命令进程及其后代的 OS 级合同文件系统 Scope 隔离**。

理由：U-03 已有生产调用链和 P173-D1 哨兵测试证明，普通宿主命令可写入 Scope 外绝对路径。当前没有跨平台 OS 级隔离实现及真实对抗验证。继续将该模式描述为完整文件系统隔离会形成不实安全承诺。

该决策不改变当前执行行为、不扩大权限、不把 GATEWAY_ENFORCED 升级为 SANDBOX_ENFORCED。需要命令进程级 Scope 隔离的合同或任务，必须要求 SANDBOX_ENFORCED（并通过有效 SandboxWitness / merge gate），否则拒绝该保证。后续必须复核 RuntimeInterceptor、Evidence、控制模式说明及 deriveCanMerge / merger 的实际语义；仅改文案不能代替执行约束，也不得把 GATEWAY_ENFORCED 当成命令文件系统隔离证据。

Issue #772 已改名为“明确 GATEWAY_ENFORCED 的命令文件系统隔离保证边界”，并将此决策追加到 Issue body 与讨论评论。决策已确定，但代码／Schema／Evidence／merger 的一致性审查和修订仍未执行，Issue 保持 Open。

### 9.2 Docker writable bind source 符号链接独立审查

**代码事实：** `daemon/worker/sandbox/container-host.ts` 的 `resolveScopedMounts()` 对 Worktree root 解析 `realpathSync`；readonly exception 分支显式 `lstatSync` 拒绝 symlink，并用 `realpathSync` 检查目标仍在 Worktree 内。相对地，scoped writable mount 循环（约 L1088-L1104）仅执行 `path.resolve(normalizedRoot, rel)`，随后将该路径作为 `:rw` Docker bind source；该循环未对 writable source 或其现有父路径执行对应的 symlink / realpath containment 检查。

**外部行为依据：** Docker 官方 bind mounts 文档说明 bind source 是 Docker daemon host 上的路径，bind mount 默认可写，容器内写入会反映到宿主文件系统。Moby 历史 issue 记录了 Docker bind mount 处理 symlink 的具体情形（见下列外部参考）。这些资料说明一旦源路径解析到 Worktree 外，后果可能涉及宿主目录；但它们不能替代本仓库实际 Docker Engine / Docker Desktop 版本上的复现。

**定性：待验证的高风险实现缺口，不是已确认的可利用逃逸。** 代码差异足以证明 writable source 缺少显式 canonical containment validation；但本轮没有启动 Docker、没有运行 symlink 对抗测试，不能断言最终 Docker mount 一定越界，也不能推断所有平台一致。

独立任务已建立：Issue #773，要求在真实 Docker 环境中验证 symlink 作为 mount source、symlink 父组件、file/directory、dangling/cycle、目标内外 Worktree 等情况，并以唯一临时哨兵确认是否能改写 Worktree 外文件。若复现，再建立实现修复与回归测试；本项不与 #772 混合。

外部参考：
- Docker 官方 Bind mounts 文档：https://docs.docker.com/engine/storage/bind-mounts/ （bind source 位于 daemon host、默认 rw、写入会反映宿主；同时说明 recursive submount 的只读行为与内核版本有关）。
- Moby issue #42376：https://github.com/moby/moby/issues/42376 （记录 bind mount 与 symlink 组合的实际行为案例；不是本仓库复现）。
- Moby issue #14220：https://github.com/moby/moby/issues/14220 （维护者说明 mount 到 symlink path 时 symlink 会先被解析；属于特定目标路径情形，不应过度外推到所有 source-path 场景）。

### 9.3 任务边界与状态

- #772：语义决策已完成；后续控制模式 / Evidence / merge gate 一致性检查待执行。保持 Open。
- #773：真实 Docker symlink 验证待执行；当前风险不定性为已发生漏洞。保持 Open。
- 两项不得合并为未经验证的大规模修复。
- 本轮仅执行 GitHub 静态文件读取与 Issue 更新；未运行测试、未启动 Docker、未修改业务源码、未触发 CI。


## 10. #772 Evidence / merge gate 一致性复核及 #773 执行环境限制（2026-12-19）

### 10.1 #772 复核结论

对当前 `main` 进一步检查后确认：
- `src/lib/contract.schema.ts` 的 `worker_spec` 仅记录 `control_mode`，没有字段表达合同是否要求命令进程级文件系统 Scope 隔离。
- `src/lib/evidence.schema.ts` 的 Evidence 仅记录 `worker_control_mode` 与可选 `sandbox_witness`，没有独立字段记录命令文件系统隔离保证边界。
- `deriveCanMerge()` 与 `daemon/pipeline/merger.ts::assertEvidenceControlAndRevision()` 都将 GATEWAY_ENFORCED / SANDBOX_ENFORCED 作为可接受控制模式，未结合合同的命令文件系统隔离要求判断。
- `daemon/pipeline/orchestrator.ts` RuntimeInterceptor snapshot 使用 `filesystem_permissions: GATEWAY_ONLY` 与 `command_permissions: WHITELIST_ONLY`；这些字段并未声明普通命令进程 OS 文件系统 Scope 能力。

因此，单纯修改 RuntimeInterceptor 注释或规格文字不足以完成 #772 的 Evidence / merge gate 一致性。需要在合同中显式声明命令文件系统 Scope 要求，Evidence 记录实际执行事实，生成时 deriveCanMerge 与 merger 读取磁盘快照的二次门禁共同核验合同要求与执行事实一致。

已另立 Issue #774（TASK-P1.81-U03c）实现该闭环。#772 的语义决策完成，但实现闭环未完成，#772 保持 Open；#774 完成完整测试与 CI 后再复核关闭 #772。

### 10.2 #773 真实 Docker 对抗测试限制

已检查当前可用执行容器：没有 Docker CLI（`docker: command not found`），也没有挂载 IDE 仓库工作树。因此本轮无法启动 Docker Engine / Docker Desktop、创建真实 bind mount 或读取 `docker inspect`。不把静态代码读取或 mock spawn 测试描述成真实 Docker 对抗测试。

Issue #773 已追加环境限制说明，保持 Open。真实验证需在有 Docker daemon 的宿主机执行任务定义的 symlink 矩阵，保存宿主 OS、Docker Engine/Desktop 版本、inspect Mounts.Source/RW 和 Worktree 外唯一哨兵写入结果。Docker 官方资料只用于确认 bind mounts 的宿主文件系统影响，不作为本仓库漏洞复现证据。

### 10.3 本轮变更状态

- 新建 Issue #774：合同声明 + Evidence 事实字段 + deriveCanMerge + merger 二次门禁一致性实现。
- #772 已评论审查发现与 #774 依赖关系，仍 Open。
- #773 已评论当前执行环境没有 Docker daemon/CLI，真实测试未执行，仍 Open。
- 本轮没有修改业务源码，没有运行项目测试或 CI，也没有执行 Docker mount 对抗实验。
