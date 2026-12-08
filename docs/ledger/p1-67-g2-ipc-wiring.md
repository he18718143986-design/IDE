# TASK-P1.67 · G2 IPC 接线——`server.ts` 接入网关独立子进程 + Docker 复测

> **基线**：official main `a3580fada27d5c619c17494d2e27764fab7030be`（[#688](https://github.com/he18718143986-design/IDE/pull/688) / P-514 立卡）。  
> **操作者**：由我执行。Tina 点名开工。  
> **口径**：本卡交付 Daemon 启停接线 + 测试 + 本报告；**Docker 复测标「待本机复测」**；**不算独立验收、不升格独立证据**；**G2 IPC 挂账与阶段 2 不核销**（核销待复测后评估）。

## 1. 衔接 P1.66

| 项 | 落点 |
| --- | --- |
| 宿主模块（readonly，只调用不改） | `daemon/worker/cli-host/model-gateway-child-host.ts`（`ModelGatewayChildHost` L222；`start` L311；`stop` L472；SIGTERM L482；超时 SIGKILL L491；`onExit` L152） |
| 子进程入口（readonly） | `daemon/worker/cli-host/model-gateway-child-entry.ts`（stdin 配置；READY / SNAPSHOT；信号与 stdin 关闭自回收） |
| 专项报告 | [`p1-66-g2-ipc-gateway-child-host.md`](./p1-66-g2-ipc-gateway-child-host.md)（未接线、运行时零变化） |
| 本卡 | 在 `daemon/server.ts` 启停生命周期 **opt-in** 接入宿主：`DaemonServerOptions.modelGatewayChild` 有值时 `start()` 拉起、`stop()` 回收 |

## 2. 接线方式（关键行号 · 施工分支）

### 2.1 配置面

- `DaemonServerOptions.modelGatewayChild?: ModelGatewayChildWiringOptions | null`（`daemon/server.ts` ≈ L490）
- `ModelGatewayChildWiringOptions`（≈ L497）：`socketPath` / `apiKey` / `allowlist` / 可选 `upstream`（**缺省 `inline-mock`**）等
- **缺省不启用**：既有 `createDaemon({...})` 不传该字段 → 启停路径与接线前一致（防启停回归）

### 2.2 启停

- `start()` 在 HTTP listen / 心跳等就绪后，若已配置则 `await startModelGatewayChild()`（≈ L1132–1175）；拉起失败则回滚 HTTP / PID 锁并抛错（fail-closed）
- `stop()` 在撤扫描后优先 `await stopModelGatewayChild()`（≈ L1199）——宿主 `stop()`：SIGTERM → 超时 SIGKILL
- 私有实现：`startModelGatewayChild`（≈ L7232）、`stopModelGatewayChild`（≈ L7303）

### 2.3 传参与密钥通道

- 构造 `ModelGatewayChildHost` 时传入 socket / allowlist / apiKey / upstream；**实际下发由宿主经 stdin 一行 JSON 写入**（宿主模块纪律：密钥不进 argv / 子进程 env）
- Daemon 侧 `describeModelGatewayChildSpawn()` 仅暴露可执行文件 + argv（审计用，不含密钥）

### 2.4 异常回收 · fail-closed（不静默降级）

- 宿主 `onExit` 包装（≈ L7260–7290）：`info.unexpected === true` 时写入 `modelGatewayChildFault`（`E_MODEL_GATEWAY_CHILD_EXITED`），并 `appendDaemonLog(kind: model_gateway_child_unexpected_exit)`
- `assertModelGatewayChildReady()` / `getModelGatewayChildSocketPath()`（≈ L1295–1330）：故障态或未就绪时抛 `E_MODEL_GATEWAY_CHILD_UNAVAILABLE`——**拒绝在无健康子进程时继续假绿使用模型出站**
- 不自动「降级回同进程网关」；不清除故障事实直至下次成功 `startModelGatewayChild`（会先 `fault = null`）

## 3. 测试

文件：`tests/unit/p1-67-model-gateway-wiring.test.ts`（端口段 **5301–5360**，与登记表无重叠）

| 用例 | 结果 |
| --- | --- |
| starts the gateway child with Daemon.start and stops it on Daemon.stop | passed |
| serves allow=200 / deny=403 on the wired socket (stdin allowlist takes effect) | passed |
| fail-closes when the child exits unexpectedly (no silent degrade) | passed |
| never puts the API key into argv (describeSpawn) or minimal child env | passed |
| after start, describeSpawn argv does not contain the mock key | passed |
| leaves default Daemon start/stop unchanged when modelGatewayChild is omitted | passed |

本地：`npx vitest run tests/unit/p1-67-model-gateway-wiring.test.ts` → **6/6 passed**。  
回归：`p1-66-model-gateway-child-host` + `p1-50-model-gateway` + `daemon/server` → 通过；`npx tsc --noEmit` → 通过。

## 4. 本地全量比对（分支 → 干净 main，串行）

方法：`vitest run --reporter=json`；键 = `文件 › 用例全名`；先分支 `feat/p1-67-g2-ipc-wiring`、后干净 main worktree `a3580fada27d5c619c17494d2e27764fab7030be`，**不并行**。

| 侧 | numTotal | numPassed | numFailed |
| --- | ---: | ---: | ---: |
| 分支 | 4063 | 4036 | 2 |
| 干净 main | 4057 | 4026 | 6 |

- **分支独有用例**：6（全部为 P1.67 新测试，**全过**）。
- **两边都失败（2，环境性）**：
  - `tests/daemon/ws-security.test.ts › … 缺省配置在 3001~3010 内分配端口`——`PortAllocationError: No available ports…`（现场 Daemon 占 3002–3012，按指示保留）；
  - `tests/daemon/create-empty-project-api.test.ts › …鉴权后创建成功可走 recent-projects/open…`。
- **main 独有失败（4）**：`chaos-crash-recovery` 锁清理保守性 ×1；`git-cwd-isolation` ×3（main worktree 路径环境性）。
- **分支独有失败**：0 —— **不停工**。
- 端口登记：初稿 3610–3670 与既有套件重叠致 `test-port-map` 红；已改 **5301–5360**，port-map 绿。

## 5. Docker 复测

**待本机复测**。本会话在 Cursor 沙箱施工，未在 Tina 本机 Docker Desktop 重跑 O0a（容器经网关 unix socket allow/deny）。  
**不宣称已实测、不宣称超时已消失**。按卡面：**复测未做 → G2 IPC 挂账与阶段 2 继续挂账、不核销**。

## 6. writable / readonly 核对

| 路径 | 预期 | 实际 |
| --- | --- | --- |
| `daemon/server.ts` | writable | 修改（接线） |
| `tests/unit/p1-67-model-gateway-wiring.test.ts` | writable（新增） | 新增 |
| `docs/ledger/p1-67-g2-ipc-wiring.md` | writable（新增） | 本文件 |
| `model-gateway-child-host.ts` / `model-gateway-child-entry.ts` | readonly | 零 diff |
| `model-gateway-proxy.ts` / `contract-routes.ts` / `pipeline/**` / `baseline-gates.ts` / schema | readonly | 零 diff |
| 既有 `tests/**`（除本卡新文件） | readonly | 零 diff |
| 台账五文件 + `development-tasks-completed.md` | 完工回写 PR（预占 P-515） | 本施工 PR **不改** |

## 7. 明确排除（本卡遵守）

不改宿主/网关实现；不异步化 Daemon 内同步调用；不做 O0b/O1–O4；不改门禁；不核销 G2 IPC/阶段 2；不宣称独立验收；不读 `.stagent/` / 真实凭据；密钥不经命令行参数；上游 mock、容器不出站。

## 8. 状态

- 卡面状态由完工回写 docs PR（预占 **P-515**，第 499 条 / 可见 `330.`，当场实读；P-285 不改号）处理。
- **G2 IPC 挂账与阶段 2 不核销**。
- 不算修复已完全「现场生效证明」（缺 Docker 复测）；接线与单测已落地。
