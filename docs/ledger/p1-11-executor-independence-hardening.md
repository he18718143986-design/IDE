# 执行器独立性修证专项报告（TASK-P1.11）

> **生成流水**：P-376（2026-11-29 · 执行器独立性修证交付）
> **任务卡**：[`TASK-P1.11 · 执行器独立性修证`](../specs/development-tasks-completed.md#task-p1.11)（估算 M，优先级 P1-High，`COMPLETED`）
> **修证对象**：基线重跑测试环境隔离性、CLI 进程环境透传契约、受管 MCP 服务双轨鉴权与工具白名单
> **对比与参考基线**：仓库 `main` 分支最新 HEAD（commit `edf26266`，含 TASK-P1.11 立卡 #494）
> **审计与修证纪律**：**严格限定在卡片指定的 14 条 writable_paths 内施工；readonly 文件保持零 diff；影子工作树确定性销毁 fail-closed；环境变量逐调用点显式声明白名单，禁止隐式回退至 process.env**。
> **诚实口径（逐字保留）**：**执行器独立性修证已交付（影子基线工作树检出与确定性销毁、spawnManaged 强制白名单 env 契约、MCP 双轨鉴权矩阵核实与收敛、4 项负向拦截测试）；不可篡改验收与环境独立性仍受宿主 OS 与容器底层能力约束，硬件级 Attestation 缺失、Merger PRE_MERGE 阶段不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 存储仍为内存型、真实容器运行时 3/10 测试跳过项等五项事实边界保留，P0 风险未宣称解除**。

---

## 1. 架构背景与修证目标

在前期 P0/P1 系列安全与完整性加固中，系统确立了“测试完整性防护（TASK-P0.4 / TASK-P0.13 / TASK-P0.14）”与“受控 CLI/容器宿主（TASK-W.5a / TASK-P0.3a）”等多层防线。但在前序审计与代码排查中，仍存在三项潜在的环境逃逸与权限穿透隐患：

1. **原位测试篡改恢复机制存在嗅探风险**：旧版 `executeBaselineRerun` 在候选任务工作树原位执行 `restoreBaselineTestFiles` 与 `hideWorkerAddedTests`，候选工作树内残留的构建产物、临时文件或未纳入测试文件分类的脚本仍可能对基线测试执行造成环境污染或逃逸；
2. **进程环境变量存在隐式回退漏洞**：`daemon/worker/cli-host/process-host.ts` 中的 `spawnManaged` 支持 `opts.env ?? process.env`，当调用方未显式传递环境变量时，将静默全量透传 Daemon 宿主进程的全部敏感环境变量（包括宿主 API 密钥、系统凭证等）；
3. **MCP 双轨鉴权与工具面边界需要形式化收敛**：Daemon MCP HTTP 服务同时服务于受限 Worker 与控制台会话，需要对 `mcpToken` 的最小权限边界与 `McpHttpServer` 的默认白名单（严格限制在 `stagent_web_ingest`）进行静态与动态双重固化，杜绝 Worker 借助 MCP 渠道越权触达非授权控制面。

本专项任务依据 TASK-P1.11 条款，彻底落地执行器独立性修证，筑牢隔离环境防线。

---

## 2. 核心修证内容逐项交付（P111-P1 ~ P111-P5）

### 2.1 P111-P1: 影子基线验收环境（Shadow Baseline Worktree）

- **独立检出机制**：
  在 `daemon/guard/test-integrity.ts` 中彻底重构 `executeBaselineRerun`。不再对候选工作树执行原位文件覆盖与隐藏，而是通过 `git worktree add --detach <shadowPath> <baseRef>` 在受控隔离目录（`.stagent/tmp/shadow-baselines/shadow-<id>`）中检出干净的基准分支代码。
- **安全依赖挂载**：
  若候选工作树存在已安装的 `node_modules` 依赖，以只读符号链接（Windows 上 junction，Unix 上 dir）方式链接至影子工作树，执行完毕后优先安全解绑，既保证基线测试运行速度与依赖完备性，又杜绝在影子环境中执行任意全局安装命令。
- **受控最小环境注入**：
  实现并导出 `getMinimalBaselineEnv()`，基线测试命令仅注入 `PATH`, `HOME`, `NODE_ENV=test`, `LANG`, `TMPDIR` 等受控基础变量，严格剔除所有外部未受控的凭据与脏环境变量。
- **确定性销毁与 Fail-Closed**：
  在 `finally` 块中执行 4 重清理保障：解除 `node_modules` 软链 → `git worktree remove --force` → `fs.rmSync` 物理残留删除 → `git worktree prune`。若清理阶段出现任何异常且原测试通过，系统坚定秉持 Fail-Closed 原则，将结果判为不可用（`E_TEST_BASELINE_UNAVAILABLE`）并阻断合流。
- **编排器透传对齐**：
  在 `daemon/pipeline/orchestrator.ts` 的 `executeBaselineRerun` 调用点中，完整接收并透传 `cmd.cwd`（影子工作树路径）与 `cmd.env`（受控最小环境），保证真实执行环境与规范完全一致。

### 2.2 P111-P2: spawnManaged 环境变量契约收紧

- **契约重构与类型约束**：
  在 `daemon/worker/cli-host/process-host.ts` 中，将 `ManagedProcessOptions.env` 从可选类型 `env?: NodeJS.ProcessEnv` 提升为**绝对必填类型** `env: NodeJS.ProcessEnv`。
- **双重拦截防守**：
  - **静态类型安全**：调用方未传 `env` 将直接引发 TypeScript 编译期类型报错；
  - **运行期强校验**：`spawnManaged` 内部增加前置守卫，若 `opts.env` 缺失或非对象，直接抛出 `[E_PROCESS_HOST_ENV_REQUIRED]` 异常，彻底杜绝 `opts.env ?? process.env` 隐式继承宿主全量环境变量。
- **调用方全量盘点与适配**：
  逐一盘点并固化 4 处生产调用点：
  1. `daemon/release/targets/local-process.ts`：通过 `hostEnvAllowlist` 注入受限发布环境变量；
  2. `daemon/supervisor/preview/app-runner.ts`：通过 `sanitizeEnvironment` 注入净化后的预览环境；
  3. `daemon/worker/cli-host/docker-container-host.ts`：通过 `clientEnv()` 仅透传 Docker Client 必须白名单；
  4. `daemon/worker/cli-host/claude-code-adapter.ts`：在 `buildLaunch` 中由白名单严格构造 `launch.env` 透传。

### 2.3 P111-P3: MCP 双轨授权矩阵核实与收敛

- **双轨认证模型**：
  在 `daemon/server.ts` 中固化 `isMcpAuthorized` 与 `isAuthorized` 的隔离矩阵：
  - **Worker 专用受限轨 (`mcpToken`)**：由 Daemon 启动时随机生成 32 字节高熵令牌，仅注入 Worker 运行配置中。持有 `mcpToken` 的客户端**仅能访问 `/api/mcp` 端点**；若尝试访问 `/api/contracts`、`/api/supervisor` 等控制台管理接口，将被通用鉴权函数 `isAuthorized` 直接返回 401 Unauthorized 阻断；
  - **控制台主会话轨 (`sessionToken`)**：管理员与前端控制台持有的主凭据，具备访问控制面及受管 MCP 服务的全量权限。
- **工具白名单收敛**：
  在 `daemon/mcp/http-server.ts` 中，`allowedTools` 默认且严格收敛为 `[STAGENT_WEB_INGEST_TOOL_NAME]`（`stagent_web_ingest`）。任何未经声明的工具调用（如 Worker 尝试调用任意系统级工具或假冒管理工具）均被 JSON-RPC 方法派发层以 `-32601` `[E_MCP_UNAUTHORIZED_TOOL]` 强制拒绝。

### 2.4 P111-P4: 负向测试覆盖网

在 `tests/daemon/p1-11-executor-independence.test.ts` 中新增 4 组集成与单元用例：

1. **影子工作树隔离验证**：验证在候选工作树被篡改时，基线测试仍只在影子工作树的干净 baseRef 中执行，测试结束后影子目录被彻底物理清除，候选工作树代码不受任何破坏；
2. **spawnManaged 环境变量防穿透验证**：验证缺省 `env` 时抛出 `[E_PROCESS_HOST_ENV_REQUIRED]`；验证外部注入的未声明敏感环境变量（`STAGENT_TEST_SECRET_LEAK`）无法被子进程感知；
3. **MCP 双轨鉴权与未授权工具拦截验证**：验证 `mcpToken` 仅能通行 `/api/mcp` 而被管理控制台拒绝；验证未授权工具调用被 `E_MCP_UNAUTHORIZED_TOOL` 拦截；
4. **影子环境异常 Fail-Closed 验证**：覆盖影子工作树创建失败（`E_TEST_BASELINE_UNAVAILABLE`）以及影子环境清理销毁异常时的 Fail-Closed 阻断逻辑。

---

## 3. 修证文件与影响面清单

| 文件路径                                               | 变更性质     | 核心修改说明                                                                          |
| :----------------------------------------------------- | :----------- | :------------------------------------------------------------------------------------ |
| `daemon/guard/test-integrity.ts`                       | 核心防护     | 增加影子基线工作树检出、最小环境构造 `getMinimalBaselineEnv()` 与确定性销毁机制       |
| `daemon/pipeline/orchestrator.ts`                      | 流程编排     | `executeBaselineRerun` 调用点透传影子工作树路径 `cmd.cwd` 与白名单环境变量 `cmd.env`  |
| `daemon/worker/cli-host/process-host.ts`               | 契约收紧     | `ManagedProcessOptions.env` 设为必填，`spawnManaged` 运行期校验禁止继承 `process.env` |
| `daemon/release/targets/local-process.ts`              | 规范调用     | 显式注入白名单最小发布环境，附 P1.11 约束说明                                         |
| `daemon/supervisor/preview/app-runner.ts`              | 规范调用     | 显式注入净化环境变量，附 P1.11 约束说明                                               |
| `daemon/worker/cli-host/docker-container-host.ts`      | 规范调用     | 仅透传 `clientEnv()` 白名单，附 P1.11 约束说明                                        |
| `daemon/worker/cli-host/claude-code-adapter.ts`        | 规范调用     | 仅透传白名单 `launch.env`，附 P1.11 约束说明                                          |
| `daemon/server.ts`                                     | 鉴权固化     | 固化双轨鉴权规范注释与 `mcpToken` 权限隔离边界                                        |
| `daemon/mcp/http-server.ts`                            | 工具收敛     | 固化 MCP 工具白名单注册与未授权调用拦截声明                                           |
| `tests/daemon/p1-11-executor-independence.test.ts`     | 新增集成用例 | 覆盖影子基线隔离、env 强制校验、MCP 双轨矩阵与负向拦截                                |
| `tests/unit/test-integrity-guard.test.ts`              | 单测适配     | 适配影子工作树环境运行器与清理故障注入验证                                            |
| `tests/unit/cli-host-claude-code.test.ts`              | 单测补充     | 新增 `spawnManaged` 缺省 `env` 时的防守用例                                           |
| `docs/ledger/p1-11-executor-independence-hardening.md` | 新增专项报告 | 本报告，记录修证内容、鉴权矩阵与未解除风险声明                                        |
| `docs/ledger/README.md`                                | 台账同步     | 同步登记 TASK-P1.11 执行器独立性修证完成项                                            |

---

## 4. 诚实口径与五项既有事实边界保留

本卡完成执行器独立性修证，进一步加固了测试执行隔离与进程环境防线。但遵循仓库一贯严谨、诚实、失败关闭的工程纪律，系统仍存在以下底层客观约束，特此明确保留：

1. **硬件级 Attestation 缺失**：当前隔离与防篡改依托于操作系统进程与 Git Worktree 软件边界，尚不具备硬件级机密计算或远程硬件背书能力；
2. **Merger PRE_MERGE 阶段不重跑全量测试**：合流门禁侧重于静态验证证据包完整性、签名与作用域审计，不对历史全量用例进行全局重编译与运行；
3. **容器内无 OS 级二次沙盒**：受管容器内 Worker 进程由容器自身命名空间与 cgroups 约束，容器内部未进一步嵌套 seccomp/apparmor 二次微沙盒；
4. **跨进程 Nonce 存储仍为内存型**：防重放 Nonce 守卫依赖 Daemon 进程内存集合，Daemon 重启后内存 Nonce 状态重建依赖日志回放而非硬件不可篡改持久介质；
5. **真实容器运行时 3/10 测试跳过项**：在缺省 Docker Daemon 或未开启宿主权限的环境下，涉及真实容器下发的用例保持既有跳过策略。

**结论**：上述五项事实边界如实保留，**P0 风险未宣称解除**。
