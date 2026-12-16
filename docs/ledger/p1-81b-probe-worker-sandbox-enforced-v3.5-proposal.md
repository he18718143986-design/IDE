# TASK-P1.81b v3.5：Probe Worker SANDBOX_ENFORCED 集成测试提案

> **状态：PROPOSED（仅供审查；未获施工准入）**
>
> **基线：** `main` @ `fe9c157129022d5984e79d16220876c03ea876fa`（2026-12-15）
>
> **父任务：** TASK-P1.81（IN_PROGRESS）
>
> **范围冻结：** 仅五项集成测试 R1 / R2 / R3 / R4A / R4B；测试层与测试专用夹具；不改生产代码、合同/Evidence Schema、生产权限语义、默认 Worker Registry、默认 T/I/report hooks。
>
> 本文是设计提案和施工准入评估，不是测试执行记录、独立验收或安全认证。本文未运行 Docker、Vitest 或 CI；所有待执行验证均明确标记为 PENDING。

---

## 0. 决策摘要

v3.5 保留 v3.1 冻结的五项测试，不增加测试数量，不把单元测试或注入桩当作真实集成证据。

本轮只读核查确认：当前 main 已具备合同 Schema / 生命周期、Worktree、真实 Worker Host、独立 Verification Host、默认两段式 hooks、固定摘要验证镜像和报告分类等必要接口。但**当前生产控制流仍有一个实质性 T 阶段挂载缺口**：

- Orchestrator 的 T 阶段把 Worker 合同副本的 `writable_paths` 清空；
- OpenHands 默认派工工厂没有显式传入 `mountMode`；
- OpenHands Adapter 在可写路径为空时也不设置 `mountMode`；
- `runInSandbox()` 只校验并转发输入，不会把缺省挂载模式改成 `readonly_enforced`；
- Docker Host 在 `mountMode` 和 `scope` 都缺省时仍采用兼容的全 Worktree 读写挂载。

因此，**合同副本 `writable_paths: []` 不能证明 T Worker 容器只读**。R2 必须通过真实 Docker inspect 发现并阻断该缺口；v3.5 不得用测试桩把它伪装成 PASS。若 R2 在现有 main 上失败，测试结果应如实为 FAIL，并另行请求生产修复授权；本提案不包含该修复。

另一个施工前约束是 R3 的 I 阶段写入目标：义务测试路径必须保持不变，I 只能修改合同精确授权的非测试实现夹具。为避免与 I 阶段禁止测试文件写入的规则冲突，提议使用根目录 `fixtures/` 下的测试专用实现夹具，不把实现夹具放在 `tests/` 下。

## 1. 核查基线与证据等级

### 1.1 本轮直接读取的代码与文档

| 主题 | 当前 main 文件 | 核查事实 |
|---|---|---|
| 合同 Schema | `src/lib/contract.schema.ts` | 当前签发版本 1.3.2；接受 1.2.0 / 1.3.0 / 1.3.1 / 1.3.2；Worker 档位含 SANDBOX_ENFORCED |
| 生命周期 | `src/lib/state-machine.ts` | 双状态矩阵；标准路径必须经过 PENDING_APPROVAL；PREPARING → EXECUTING 合法 |
| 合同存储 | `daemon/pipeline/contract-store.ts` | save() 执行 Schema parse；transition() 执行 validateTransition()；getWithMigration() 按需内存迁移 |
| 迁移 | `src/lib/migration.ts` | v1.2.0 → 当前 SOFTWARE_CONTRACT_SCHEMA_VERSION；迁移不写盘；DRAFT / PENDING_APPROVAL 不静默提升为 APPROVED |
| Worktree | `daemon/git/worktree-manager.ts` | createTaskWorktree() 真实调用 git worktree add；检查主工作区 dirty 状态；不会复制主工作区未提交改动 |
| 编排入口 | `daemon/pipeline/orchestrator.ts` | runWorker() 真实入口；两段式时组装默认 runT/runI 和默认报告物化逻辑 |
| 两段式 | `daemon/pipeline/two-phase-runner.ts` | T → 报告判红 → I → 报告判绿；未传自定义 hooks 时使用默认报告读取路径 |
| 阶段策略 | `daemon/pipeline/two-phase.ts` | T overlay 与 I overlay 分离；I 阶段禁止测试路径写入 |
| Worker 派工 | `daemon/worker/worker-dispatch.ts` | SANDBOX_ENFORCED 依据 Worker Host 可用性 fail-closed；不可用错误码 E_ADAPTER_SANDBOX_LOCKED |
| 默认 Registry | `daemon/worker/default-worker-registry.ts` | OpenHands 注册为 SANDBOX_ENFORCED 时通过派工工厂进入容器；无本地 fallback |
| OpenHands Adapter | `daemon/worker/cli-host/openhands-adapter.ts` | run() 调用 runInSandbox()；mountMode 由 adapter option 或非空 writable_paths 推导 |
| 容器执行 | `daemon/worker/sandbox/container-host.ts` | runInSandbox(host, input, signal?, callbacks?) 只校验并转发，不替调用方补默认只读模式 |
| Docker Host | `daemon/worker/cli-host/docker-container-host.ts` | image / imagePullPolicy 属于 Host options；网络来自 SandboxRunInput.networkPolicy；spawn 可由构造器注入 |
| 验证执行 | `daemon/worker/sandbox/verification-container-runner.ts` | 独立验证命令执行器；T / I 报告命令使用 Verification Host |
| 验证镜像 | `Dockerfile.verification`、`docker/verification/entrypoint.sh` | Node 22.24.0、锁文件摘要校验、镜像预装依赖 |
| 镜像 CI | `.github/workflows/verification-image.yml` | PR 构建 linux/arm64 并 smoke-test；main push 才发布 digest |
| 通用 CI | `.github/workflows/ci.yml` | PR 全触发；非 docs 改动触发三平台 lint/typecheck/unit/slow jobs |

### 1.2 四层证据必须分开

1. **接口事实**：源代码中的函数签名、Schema 字段、构造器选项、错误类型和配置值。
2. **控制流证据**：从 runWorker → Registry → Worker factory → runInSandbox → ContainerHost，以及默认 T/I → Verification Runner 的实际调用关系。
3. **测试设计**：本提案规定的夹具、断言、Docker inspect 记录和报告判定。
4. **待执行验证**：必须等施工授权后，才可由真实 Docker、Vitest、GitHub Actions 和 Mac Docker Desktop ARM64 运行产生。

不得把第 3 层写成第 4 层。

## 2. 已核实接口事实

### 2.1 合同 Schema、生命周期与迁移

- `SOFTWARE_CONTRACT_SCHEMA_VERSION` 当前为 `1.3.2`。
- `SUPPORTED_CONTRACT_SCHEMA_VERSIONS` 接受 `1.2.0`、`1.3.0`、`1.3.1`、`1.3.2`。
- `worker_spec.control_mode` 可为 `GATEWAY_ENFORCED`、`SANDBOX_ENFORCED`、`UNCONTROLLED_EXTERNAL`。
- `supervisor_metadata.acceptance_refs[]` 的每项要求 `id`、`text`、`check`；`check` 为 auto / playtest / both。
- obligation path 由 acceptance ref 的 id 推导为 `tests/stagent/<id>.test.ts`（Vitest）。
- `ContractStore.save()` 会执行 `softwareContractSchema.parse()`。
- 标准生命周期是 DRAFT → PENDING_APPROVAL → PREPARING → EXECUTING。DRAFT → PREPARING 不是普通路径，不能在 R1 夹具里绕过 Fast Path guard。
- `PREPARING × APPROVED` 与 `EXECUTING × APPROVED` 均为合法状态组合；PREPARING → EXECUTING 是合法边。
- v1.2.0 的迁移由 `migrateContractToV13()` 执行，实际目标版本取当前 `SOFTWARE_CONTRACT_SCHEMA_VERSION`（当前 1.3.2）。`getWithMigration()` 仅返回内存迁移结果，不自动写盘。
- 迁移对 DRAFT / PENDING_APPROVAL 不授予 APPROVED；执行态白名单按历史事实回填；迁移后仍由当前 Schema 校验。

**R1 准入要求：** 合同必须由当前 Schema 接受；审批字段与 lifecycle 必须成对合法；必须经过标准 PENDING_APPROVAL → PREPARING → EXECUTING，不得伪造只含 contract_id 的对象，也不得直接 DRAFT → EXECUTING。

### 2.2 Worktree 初始化

`createTaskWorktree()` 的真实行为：

- 根据 contract id 生成任务 Worktree 路径与 `task/<contractId>` 分支；
- 先登记 `.stagent/` 排除规则；
- 检查主 Worktree dirty 状态；未获确认时拒绝继续；
- 调用 `git worktree prune`；
- 检查既有路径 / 分支；
- 最终调用 `git worktree add` 创建或检出任务分支。

集成测试必须使用真实 Git Worktree，不得把临时普通目录冒充 Worktree。

测试运行时应先把当前测试 PR checkout 克隆到独立临时 repoRoot，再在该临时仓库中建立 Worktree。这样 `.stagent/contracts`、`.stagent/worktrees`、报告文件和 Git 排除规则都落在测试临时仓库中，不触碰用户真实项目的 `.stagent/**`。临时仓库的 HEAD 必须包含本 PR 的测试与夹具；合同 base_branch 使用该临时仓库当前 HEAD，而不是旧 main。

### 2.3 默认 T/I hooks 与报告路径

`ContractOrchestrator.runWorker()` 在有未豁免 obligations 时：

- 根据 `supervisor_metadata.acceptance_refs` 派生义务；
- 由 Registry 解析真实 Worker dispatch factory；
- 默认组装 `runT` / `runI`；
- Worker 每阶段执行后调用 `materializeObligationReport()`；
- 未注入 `readObligationReport` 时，TwoPhaseRunner 从默认报告路径读取报告。

报告落点：

`.stagent/records/<contractId>/obligation-report-t.json`

`.stagent/records/<contractId>/obligation-report-i.json`

Vitest 命令由 `obligationCommand()` 生成，使用 `npx vitest run --reporter=json <testPath>`。报告文件保存的是运行器 JSON，不是强制重写后的 Stagent 专用 schema。现有 `normalizeRunReport()` 可识别 Vitest/Jest 的 `numTotalTests`、`numFailedTests`、`success`、`numRuntimeErrorTestSuites` 字段；无法识别或 collection/compile error 必须判为 red_invalid。

**测试不得：**
- 注入 `runT`、`runI`；
- 注入 `readObligationReport`；
- 注入 `afterGatewayBuilt` 或 `afterIVerify`；
- 直接调用 `runTwoPhaseConstruction()` 冒充真实 Orchestrator 集成；
- 把 raw Vitest JSON 断言为已规范化的 `schema: stagent-obligation-report-v1`。

测试可使用真实 runWorker 的既有测试选项跳过与本项无关的设计步骤；该选项不得改变 T/I 或报告 hook。

### 2.4 Worker Host 与 Verification Host

生产 Daemon 分别创建：

**Worker Host**
- 默认 `DockerContainerHost()`；
- OpenHands 镜像由 `OPENHANDS_IMAGE` 固定 sha256 digest；
- 负责 SANDBOX_ENFORCED Worker 派工；
- Worker witness 必须来自 Worker Host。

**Verification Host**
- 读取 `STAGENT_VERIFICATION_IMAGE`；
- 严格接受 `ghcr.io/he18718143986-design/ide-verification@sha256:<64 lowercase hex>`；
- `imagePullPolicy: "never"`；
- `verificationRuntimeNodeModulesOverlay: true`；
- 独立 namePrefix `stagent-verify`；
- 缺失或格式错误时保持 undefined，fail-closed。

当前已记录发布 digest：

```text
ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead
```

该 digest 来自历史 main 镜像发布 workflow run `49107778033`，对应 main 实现基线 `d24944d615f7fc62c25c73677813c48280c4f6c2`。当前 main 后续变化未改动 package manifest 或镜像构建输入，因此提案将它作为**候选固定镜像**；施工前仍需在实际 Docker 环境执行 `docker image inspect`，核对 RepoDigests、linux/arm64 与本地存在性。不得把 PR 的 load-only digest 当成已发布 digest。

当前 Worker OpenHands 镜像常量为：

```text
ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6
```

两者不可互换。SandboxRunInput 不含 image 字段；镜像属于 DockerContainerHostOptions。网络字段是 `networkPolicy`，不是 `network`。

### 2.5 Docker Host 构造器与证据接口

当前构造器可用的测试注入：

- `DockerContainerHostOptions.spawn?: typeof spawnManaged`
- `DockerContainerHostOptions.cleanup?: (name: string) => void`
- `DockerContainerHostOptions.image`
- `DockerContainerHostOptions.imagePullPolicy`
- `DockerContainerHostOptions.verificationRuntimeNodeModulesOverlay`

不要引用过期的 `SpawnOptions` 类型，不要向 SandboxRunInput 填写不存在的 image/network 字段，不得反射访问 `DockerContainerHost.opts` 私有成员。

Docker Host 当前 `buildArgs()` 使用 `docker run --rm --name <name>`。为了在容器结束后仍可 inspect，测试专用 SpawnWrapper 应：

1. 通过构造器 `spawn` 接收真实 docker argv；
2. 精确捕获同一次 run 的 `--name`；
3. 仅在测试包装层移除 `--rm`，其余 argv 原样传给真实 `spawnManaged`；
4. 等待真实 run 进程结束；
5. 使用捕获的容器名执行真实 `docker inspect`；
6. 将 inspect 结果与本次 Host、阶段、合同和运行记录绑定；
7. inspect 失败必须令测试失败；
8. 使用同一个幂等 `cleanupOnce` 作为 Host 的 cleanup 注入与测试 `finally` 清理入口：正常退出由 finally 清理；Host 因 timeout / signal 触发内部清理时复用同一 guard；真实 `docker rm -f` 最多调用一次，清理失败必须传播。

不要使用全局 `_lastProc`、容器名占位符、未关联本次 run 的 inspect 输出或吞错清理。对每个 Host / 每次容器执行建立独立记录，不能把 Worker Host 的挂载证据错记为 Verification Host 证据。

## 3. 控制流证据与当前阻断

### 3.1 R1 合同创建与状态推进

真实控制流：

`createContractDraft / schema-valid fixture → ContractStore.save() → PENDING_APPROVAL → PREPARING + APPROVED → createTaskWorktree() → EXECUTING`

R1 的最小状态断言应使用真实 ContractStore 和状态机。PREPARING → EXECUTING 之前必须有 Worktree 创建事实；不得只在对象上改 lifecycle 字段。

### 3.2 R2 T Worker 只读挂载：当前 main 的阻断事实

当前代码链：

1. Orchestrator 的 `runPhaseWorker(..., "t")` 计算 `effectiveMountMode` 为 `readonly_enforced`；
2. 但实际传给 Worker factory 的只是 `phaseContract`，其 `file_system_scope.writable_paths` 被清空；
3. WorkerDispatchContext 没有 mountMode 字段；
4. 默认 `openhandsSandboxDispatchFactory` 创建 `OpenHandsSandboxAdapter` 时没有传 `mountMode`；
5. Adapter 只在 writable_paths 非空时推导 `scoped`，空数组时结果为 undefined；
6. `runInSandbox()` 不会补只读默认值；
7. Docker Host 在 mountMode / scope 都 undefined 时走兼容全量 bind mount。

所以当前代码的 `effectiveMountMode` 局部变量**没有进入真实 Worker 容器输入**。T 阶段可能得到 `legacy_full_rw`，不能宣称 readonly_enforced。

**准入结论：R2 是当前生产缺口探测测试，不是已满足项。** 测试必须使用实际 Worker Host 和 Docker inspect 检查真实 Bind Mount 的 RW；如果看到根挂载 RW=true 或见证报告 legacy_full_rw，R2 FAIL。v3.5 不授权修生产代码，命中后暂停并另立最小生产修复范围。

### 3.3 I 阶段写入目标与 T/I 策略

`buildIPhaseOverlay()` 将 T 阶段写过的文件列入 extraForbidden，并令 testWriteAllowlist 为空；I 阶段禁止测试文件写入。

R3 因此使用：
- obligation test：`tests/stagent/A-P181B-R3.test.ts`；
- implementation fixture：`fixtures/p181b-r3-subject.ts`；
- 合同 writable_paths：仅 `fixtures/p181b-r3-subject.ts`；
- 合同 readonly_paths 至少包含义务测试路径（即使根只读挂载已经覆盖，也要让授权意图显式可审计）；
- 不把 `tests/**`、`tests/fixtures/**` 或测试路径通配符加入 I writable_paths。

根目录 `fixtures/` 不属于 isTestPath() 命中的 tests / test / __tests__ 路径，可作为测试专用实现夹具。I 只能修改这一精确文件，不能修改义务测试本身或任何 Stagent 生产源文件。

### 3.4 R4A / R4B 的错误边界

**R4A：Worker Host 不可用**
- Orchestrator 仍进入真实 `runWorker()`；
- SANDBOX_ENFORCED 派工门禁调用 `isAvailable()`；
- 缺失 / 不可用返回 `E_ADAPTER_SANDBOX_LOCKED`；
- dispatch factory / Worker.run 调用次数必须为 0；
- 不允许宿主本地 fallback；
- Verification Host 是否可用不能改变 Worker 派工结论。

**R4B：Worker Host 可用、Verification Host 缺失**
- Orchestrator 必须显式传入 `verificationContainerHost: undefined`，避免构造器测试回退把 Worker Host 当作 Verification Host；
- Worker Host 应完成真实容器派工并产生 Worker witness；
- 默认 T hook 随后执行默认 obligation report 物化；
- Verification Runner 缺 Host 时返回 `E_SANDBOX_CONTAINER_BLOCKED`；
- Orchestrator 抛出名称为 `VerificationContainerBlockedError` 的阻断错误；
- Worker 已执行次数为 1；Verification 容器 spawn 次数为 0；
- 不得将 Worker Host 的成功当作 Verification Host 成功，也不得回落宿主跑 Vitest。

## 4. 五项冻结测试设计

测试文件建议：`tests/daemon/p1-81b-probe-worker-sandbox-enforced.test.ts`。

仅五个顶层测试：R1、R2、R3、R4A、R4B。可有共享 fixture/helper，但不增加第六个测试。测试注册表可提供一个确定性、可执行的 test-only SANDBOX_ENFORCED adapter/factory，避免真实供应商请求；该 factory 必须经过生产 `requireControlledDispatch()`、真实 `runWorker()`、真实 `runInSandbox()`、真实 Docker Host。它不能伪造 SandboxWitness。T/I/report hooks 一律使用生产默认组装。 R2 的 test-only adapter 必须逐项镜像当前 `OpenHandsSandboxAdapter.run()` 的挂载模式推导：非空 writable_paths 才传 `mountMode: "scoped"` 与 scope；空 writable_paths 时不得自行补 `readonly_enforced`。否则测试桩会掩盖当前生产控制流缺口。

| ID | 真实入口 / 行为 | 关键断言 | 容器证据来源 |
|---|---|---|---|
| R1 | ContractStore + Schema + 生命周期 | Schema-valid；标准 PENDING_APPROVAL → PREPARING/APPROVED → Worktree 创建 → EXECUTING；迁移不静默授权且读取迁移不自动写盘 | 不要求容器 |
| R2 | 真实 runWorker() 的 T Worker dispatch | T Worker 确实进入 Worker Host；Docker inspect 的真实 Worktree bind 全部只读；不能只断言 phaseContract 或 mountMode 局部值 | Worker Host |
| R3 | 真实 runWorker() + 默认 T/I hooks + 默认报告物化 | T 对既有义务测试产生真实 red；I 仅修改授权实现夹具；义务测试 SHA 前后不变；I 报告真实 green；T/I 报告均由 Verification Host 产生 | Worker Host + Verification Host 分别记录 |
| R4A | Worker Host isAvailable=false | E_ADAPTER_SANDBOX_LOCKED；factory/Worker 执行次数 0；无容器 spawn；无本地 fallback | Worker Host 门禁记录 |
| R4B | Worker Host 可用，Verification Host 显式 undefined | Worker 实际执行；随后 E_SANDBOX_CONTAINER_BLOCKED / VerificationContainerBlockedError；Verification spawn 0；不借用 Worker Host | Worker Host 与 Verification Host 分开记录 |

### 4.1 R1：Schema 与生命周期

- 通过当前 `createContractDraft()` 或完整 schema fixture 创建合同，显式设置 `worker_spec.control_mode = SANDBOX_ENFORCED`。
- 先保存合法 DRAFT，再按标准状态机迁移到 PENDING_APPROVAL / PENDING_REVIEW。
- 使用真实审批字段迁移到 PREPARING / APPROVED，approved_revision 绑定 contract_revision。
- 调用真实 `createTaskWorktree()` 创建任务 Worktree。
- 再调用 `ContractStore.transition()` 完成 PREPARING → EXECUTING。
- 在同一测试中覆盖 v1.2.0 → 1.3.2 迁移：DRAFT / PENDING_APPROVAL 不得静默变成 APPROVED；getWithMigration() 读取不得写盘。
- 不允许直接构造类型断言绕过 Schema，也不允许直接把 DRAFT 改成 PREPARING。

### 4.2 R2：真实 T Worker 挂载

- 使用真实 `ContractOrchestrator.runWorker()`。
- 使用 test-only 可执行 Worker registry/factory，但保留生产 SANDBOX_ENFORCED 派工门禁。
- 使用独立 Worker Host；不把 Verification Host 的挂载证据用于 R2。
- T Worker 的确定性命令只读，不写任何文件。
- SpawnWrapper 捕获真实容器名，inspect 后核对镜像、Worktree 源路径、`/work` 目标、NetworkMode=none 和所有 bind mount 的 RW=false。
- 若 Docker inspect 显示根挂载 RW=true、或 witness mount_mode 为 legacy_full_rw，则 R2 必须失败并记录为生产缺口。
- 当前 main 的控制流推断预期会命中上述缺口；未有运行证据前不得把预期写成执行结果。

### 4.3 R3：真实 T-red / I-green

测试专用 fixture：

`fixtures/p181b-r3-subject.ts` 初始返回错误结果。

`tests/stagent/A-P181B-R3.test.ts` 预先存在，断言 subject 的正确结果。该测试文件不得由 T 或 I 修改。

合同 acceptance ref：

```ts
{
  id: "A-P181B-R3",
  text: "I 阶段只修复授权实现夹具，义务测试保持不变",
  check: "auto",
}
```

合同 writable_paths 仅包含：

```text
fixtures/p181b-r3-subject.ts
```

执行顺序：

1. T Worker 通过真实 Worker Host 运行；不得写义务测试或实现夹具。
2. 默认 materializeObligationReport() 经 Verification Host 运行 Vitest。
3. T raw JSON 必须归一为 test_count > 0、assertion_failures > 0、collection_or_compile_errors = 0；分类为 red。
4. I Worker 仅修改 `fixtures/p181b-r3-subject.ts`。
5. I 默认报告经独立 Verification Host 再次运行。
6. I raw JSON 必须归一为 test_count > 0、assertion_failures = 0、collection_or_compile_errors = 0；分类为 green。
7. 义务测试文件 SHA 前后完全一致。
8. Verification Host 的 inspect 必须证明 `/work` 根 bind 为只读，授权 fixture 是唯一预期可写 bind，义务测试没有可写 bind。
9. Worker witness 只能归入 Worker Host；报告和 Verification mounts 只能归入 Verification Host。

不得通过自定义 report hook 直接返回 red/green，不得伪造 JSON，也不得把 fixture 修改写到 `tests/` 路径。

### 4.4 R4A：Worker Host 缺失

- 构造真实 Orchestrator 与 SANDBOX_ENFORCED 测试 Registry。
- Worker Host 的 `isAvailable()` 返回 false。
- 调用真实 runWorker()（跳过无关设计步骤）。
- 断言抛出 / 返回的机器错误码为 `E_ADAPTER_SANDBOX_LOCKED`。
- Worker dispatch factory 和 Worker.run 计数均为 0。
- 不产生 Docker spawn；不得调用 Verification Host 代替 Worker Host。

### 4.5 R4B：Verification Host 缺失

- Worker Host 为真实可用 Docker Host；Verification Host 属性显式传 undefined。
- test-only Worker factory 通过真实 Worker Host 容器执行一次确定性命令。
- 不注入任何 T/I/report hook；让默认 T hook 调用默认报告物化。
- 断言 Worker Host 执行一次且产生真实 witness。
- 断言 Verification Runner 返回 `E_SANDBOX_CONTAINER_BLOCKED`，最终错误名称为 `VerificationContainerBlockedError`。
- 断言 Verification Host spawn 计数为 0；不允许借用 Worker Host；不允许本机直接运行 Vitest。

## 5. B1–B7 修订对照

| 项 | v3.4 问题 | v3.5 处理 |
|---|---|---|
| B1 | 类型导入 / SandboxRunInput 声明不完整 | 测试源码显式从 `daemon/worker/sandbox/container-host` 导入 SandboxRunInput、ContainerHostPort、SandboxRunOutcome；不复制接口 |
| B2 | T 空 writable_paths 被误当作只读；I 授权路径与阶段策略冲突 | T 必须用 Docker inspect 实证；R3 I writable 仅为根目录 `fixtures/p181b-r3-subject.ts`；测试文件只读。当前 T 生产控制流仍有阻断，不在本提案修复 |
| B3 | Worker 与 Verification 记录归属混淆 | 两个独立 Host 实例、独立 SpawnWrapper、独立 inspect 记录；Worker witness 归 WorkerHost，义务报告归 VerificationHost |
| B4 | Verification 镜像 / 依赖未闭合 | 使用历史已发布固定 digest；核对本地 RepoDigests / linux/arm64；imagePullPolicy never；镜像预装 Node/Vitest；锁文件摘要必须一致 |
| B5 | 过期 SpawnOptions 与错误的 network/image 字段 | spawn 类型取 `typeof spawnManaged`；image 放 Host options；网络字段使用 SandboxRunInput.networkPolicy |
| B6 | 伪造 declaration-only / has_executor=false 造成派工门禁拒绝 | test-only adapter 必须是可执行实现；不得标记 `has_executor:false` 或 `is_declaration_only:true`；真实经过 Registry factory |
| B7 | spawn 进程与容器名记录错配、私有反射、清理重复/吞错 | 构造器 spawn 注入；捕获本次 --name；测试包装层移除 --rm；真实 inspect；inspect 错误失败；单一 finally cleanup 且失败传播 |

## 6. 施工分支与 CI 计划（仅在另行批准施工后）

### 6.1 测试专用变更范围

允许提议的后续测试 PR 文件：

- `tests/daemon/p1-81b-probe-worker-sandbox-enforced.test.ts`
- `tests/stagent/A-P181B-R3.test.ts`
- `fixtures/p181b-r3-subject.ts`
- `.github/workflows/ci.yml`（仅增加 Linux Docker 集成 job / 必需环境变量；不得改生产工作流语义）
- 本提案后续批准后才可新增的测试证据报告

不得改：
- `daemon/**` 生产代码；
- `src/lib/contract.schema.ts` / Evidence schema；
- `daemon/worker/default-worker-registry.ts`；
- Gateway 授权 / Scope / 网络策略；
- Dockerfile.verification、镜像 entrypoint 或已发布镜像；
- 用户真实 `.stagent/**` 或本机 Worktree。

如果 R2 失败，停止该测试 PR 的通过声明；另立最小生产修复提案，取得授权后再实施，不得在测试 PR 偷带生产改动。

### 6.2 CI 触发与运行条件

当前 CI 行为：

- `pull_request` 无 paths-ignore，所有 PR 触发 CI。
- `changes` 将 `tests/`、`fixtures/`、workflow 改动判为 code=true，触发 Ubuntu/macOS/Windows lint、typecheck、unit 和 slow jobs。
- Windows 的部分矩阵 job 为 continue-on-error；Ubuntu/macOS 结果仍须审查。
- Docs、Knowledge、Perf jobs 独立运行。
- `verification-image.yml` 不因单纯测试文件变化触发；它只监听 Dockerfile、docker/verification、package manifests、.npmrc 和自身 workflow。
- 因而测试 PR 必须在 Linux Docker job 显式准备两个固定摘要镜像；Worker 与 Verification 容器内部仍 network=none。镜像 pull 只在宿主测试准备阶段执行，不允许容器内出网。
- 非 Docker 的常规平台矩阵不得假称已运行真实容器集成；五项集成测试应由明确的 Linux Docker job 和 Mac Docker Desktop ARM64 现场运行提供实际证据。
- 建议用明确环境开关只在专用 Docker job 启用五项真实容器测试；其他矩阵只执行普通测试，不得将 skip 记为 PASS。
- Linux job 必须输出每项测试的实际结果、Worker / Verification inspect JSON 的脱敏副本、镜像 digest、架构、报告摘要和清理结果。

### 6.3 当前 CI 基线

当前 main 为 `fe9c157129022d5984e79d16220876c03ea876fa`。

当前 main CI run：

- Run `49640307736`：失败；
- Docs check 的实际错误：`docs/specs/development-tasks-active.md:3695`，TASK-P1.90 的 `design.test_plan.4.level` 使用了非法值；
- 该 run 的 Ubuntu/macOS/Windows unit 与多数 lint/typecheck/slow jobs 已返回成功；macOS typecheck / slow 出现 cancelled；
- 不得把该 run 写成全绿。

PR #757 是独立 Docs 修复 Draft，Docs check run `49657373521` 已有成功记录，但 PR 尚未合入，且其余 CI 仍需审查。本提案不修改 #757，不依赖其未合入内容。

历史 main 实现 CI run `49107777996` 的 16 个 job 曾全部成功；历史镜像发布 run `49107778033` 成功。它们是历史基线，不代表当前 main 的 CI 状态。

## 7. 施工准入门槛

以下条件全部满足前，状态保持 PROPOSED：

1. 审阅者确认五项测试的边界和 R1–R4B 断言；
2. 审阅者接受 R2 当前 main 可能失败、且失败必须触发停工的处理方式；
3. 审阅者确认 R3 的 `fixtures/p181b-r3-subject.ts` 是唯一 I writable path；
4. Worker / Verification 两个镜像在真实 Docker 环境可按 digest inspect，且 Verification 镜像锁文件摘要匹配；
5. SpawnWrapper 的真实 inspect、容器名关联、清理责任和失败传播设计经审查；
6. CI 的 Linux Docker job 和 Mac ARM64 现场执行条件明确；
7. 用户另行明确授权建立测试专用分支并执行五项集成测试。

本提案不要求也不暗示生产修复授权。若 R2 证实当前 T Worker 实际挂载为 legacy_full_rw，必须先停止并提交独立最小生产修复方案供审批。

## 8. 待执行验证清单

| 验证 | 当前状态 | 通过证据要求 |
|---|---|---|
| 合同 Schema / lifecycle fixture | NOT RUN | 真实 ContractStore.save + transition 结果 |
| v1.2.0 迁移与零静默授权 | NOT RUN | getWithMigration 结果及迁移前后磁盘字节对照 |
| Worktree 初始化 | NOT RUN | git worktree list / 分支 / 路径原始输出 |
| R2 T Worker 真实只读挂载 | NOT RUN；源代码控制流存在阻断 | Worker Host 同次 docker inspect 的实际 Mounts / RW |
| R3 T-red / I-green | NOT RUN | 两份 raw Vitest JSON、归一化结果、测试 SHA 前后对照 |
| R4A Worker Host fail-closed | NOT RUN | 错误码、factory 0 次、spawn 0 次 |
| R4B Verification Host fail-closed | NOT RUN | Worker 1 次真实执行、Verification spawn 0 次、阻断错误 |
| Worker 镜像 digest / platform | NOT RUN | docker image inspect 原始 JSON |
| Verification 镜像 digest / platform | NOT RUN | docker image inspect 原始 JSON、lock digest 匹配 |
| GitHub CI | NOT RUN | 新测试 PR 的完整 workflow run / jobs / logs |
| Mac Docker Desktop ARM64 | NOT RUN | 现场命令、脱敏 Daemon 日志、inspect 记录 |

## 9. 最终状态

- TASK-P1.81：保持 IN_PROGRESS。
- TASK-P1.81b v3.5：PROPOSED。
- 五项测试：设计冻结，未执行。
- 生产代码：本提案零修改。
- 默认 T/I/report hooks：设计要求使用生产默认路径，未运行。
- Docker / Vitest / CI：未执行。
- R2：已发现源代码控制流缺口，必须由真实 inspect 验证；如属实，停工另立生产修复范围。
- 合并：不在本提案授权范围内。

**审查请求：** 请审查 v3.5 的五项测试设计、R2 阻断处理、R3 精确写入范围、Docker inspect/cleanup 证据链和 CI 运行条件。只有明确批准后，才进入测试专用施工分支。
