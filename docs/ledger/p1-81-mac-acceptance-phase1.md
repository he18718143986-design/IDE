# TASK-P1.81 Mac 现场验收 — 阶段一记录

> **记录日期**：2026-12-16  
> **现场执行日期**：2026-12-15（用户报告本地时间 18:46–18:52）  
> **阶段结论**：**阶段一（主线构建、镜像配置、单元 / 回归与独立容器能力探针）已记录完成；TASK-P1.81 总体仍为 `IN_PROGRESS`。** 本文不是完整端到端验收、独立复核或安全认证。

## 1. 验收边界与基线

本阶段只记录可由当前主线实现、Mac 本地单元 / 回归测试及直接 Docker 探针支持的结果。它不把 Docker 手工探针等同于 Stagent 的合同执行链，也不将单元测试中的 BLOCKED 结果提升为真实 Daemon 现场负例。

- 仓库：`he18718143986-design/IDE`
- 分支 / 基线：`main` @ `d24944d615f7fc62c25c73677813c48280c4f6c2`（PR [#748](https://github.com/he18718143986-design/IDE/pull/748) 合入）
- 主线 CI：[run 49107777996](https://github.com/he18718143986-design/IDE/actions/runs/49107777996)，16 个 Job 全部成功（记录来自 GitHub Actions）
- 发布镜像：[workflow 49107778033](https://github.com/he18718143986-design/IDE/actions/runs/49107778033)
- 镜像引用：

```text
ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead
```

- 宿主：macOS `27.2.0`
- Docker Desktop：`29.6.1`；Engine：`29.0.1`
- 用户报告：镜像 inspect 平台为 `linux/arm64`，digest 与上述主线发布摘要匹配。

## 2. Mac Daemon 启动与配置（用户报告）

旧进程 PID `84046` 被定向停止。第一次重启后发现环境变量没有进入新 Daemon，随后改用显式 `env` 注入方式重新启动。

最终用户报告的新实例：
- PID：`78691`
- 监听端口：`3001`
- `stagent status`：运行中
- 进程环境：`STAGENT_VERIFICATION_IMAGE` 包含上文完整 digest
- 仓库路径：`/Users/tina/IDE/IDE`

该项证明的是 Daemon 进程启动配置与镜像引用可达性，不单独证明 Orchestrator 已为真实合同选择该容器宿主。

## 3. 自动化测试结果（用户报告）

| 检查 | 用户报告结果 | 解释 |
|---|---:|---|
| `tests/daemon/p1-81-verification-in-container.test.ts` | 14/14 PASS | P1.81 容器执行器单元覆盖 |
| P0.3a 容器接线 / witness 回归 | 10/10 PASS | 回归覆盖 |
| P0.3b 容器作用域 / fail-closed 回归 | 6/6 PASS | 回归覆盖 |
| P1.36 sandbox dispatch 回归 | 8/8 PASS | 回归覆盖 |
| 三组回归合计 | 24/24 PASS | 用户报告 Vitest 输出 |

以上数字来自 Tina 在现场执行后的结果汇报；本 PR 未附原始终端 transcript、Vitest 原始日志或脱敏 Daemon 日志，因此按**用户报告现场证据**登记，不声称本审查方已独立重放。

P1.81a 的 Mac ARM64 13/13 结果属于独立 entrypoint NUL 修复（TASK-P1.81a / PR #750）证据，不计入 P1.81 本阶段的 14/14 或 24/24，也不替代 P1.81 T/I 验收。

## 4. 独立 Docker 能力探针（用户报告）

Tina 报告使用已发布镜像进行了以下直接 Docker 探针：

| 探针 | 报告结果 | 证据边界 |
|---|---|---|
| 容器内平台 | `linux/arm64`，区别于宿主 `darwin/arm64` | 直接 Docker 平台探针；未由 Stagent 合同触发 |
| 网络策略 | `--network none` 下网络探测被阻断 | 验证 Docker 网络隔离能力；不是 Gateway 合同调用记录 |
| 只读挂载 | 对只读挂载写入被拒绝 | 验证 Docker 只读 bind mount 能力；不是 I 阶段 T 文件精确只读重挂载证明 |

这些探针支持“Mac 上可使用该 Linux ARM64 镜像、且 Docker 的基础平台 / 网络 / 只读挂载能力符合预期”，不证明完整 Stagent 路由、合同范围计算或 I 阶段重挂载路径。

## 5. 已验证项与仍未验证项

### 阶段一已记录

1. PR #748 的实现已在 `main@d24944d6`。
2. 主线 16-job CI 全绿，ARM64 验证镜像已发布为不可变 digest。
3. Mac Daemon 进程配置了该镜像 digest，且用户报告 `stagent status` 可识别 PID `78691`。
4. P1.81 专项单测 14/14、相关回归 24/24 通过（用户报告）。
5. 直接 Docker 平台、网络 DENY、只读挂载能力探针通过（用户报告）。
6. 缺镜像时 BLOCKED 的 P1.81 单元覆盖通过（用户报告）。

### 阶段二仍未验证

1. 当前 Daemon 的 `GET /api/contracts` 返回空数组；没有可复用的、符合 P1.81 条件的真实合同。
2. 没有通过真实 `SANDBOX_ENFORCED` 合同触发 `POST /api/contracts/:id/run-worker`，因此没有证明 Orchestrator → Gateway → verification-container 的真实调用链。
3. T 阶段测试生成 / 执行，以及 I 阶段复用该测试并把 T 写入文件精确重挂载为只读，尚无真实合同报告和容器执行证据。
4. 没有在移除 `STAGENT_VERIFICATION_IMAGE` 的真实 Daemon 上提交合同命令并观察到现场 `BLOCKED`；目前只有单元测试层面的 fail-closed 证据。
5. 尚无真实合同调用路径中输出有界 / 脱敏、Docker client 与容器清理、合同挂载范围的完整现场证据。
6. OpenHands Worker 的模型 Gateway 接线尚未完成验证。该接线涉及 `daemon/worker/default-worker-registry.ts`，该文件在 P1.81 任务卡中为只读；不得把它并入 P1.81 原授权范围。需要另立任务、评估并取得单独授权。

## 6. 阶段结论与任务状态

**阶段一验收记录完成；P1.81 总体保持 `IN_PROGRESS`，不得标记 `COMPLETED`。**

阶段一证明了镜像与本地 Daemon 配置、容器基础能力和自动化回归有可用证据；但 P1.81 的核心目标是让 `SANDBOX_ENFORCED` 合同的验证 / T-I 义务测试命令实际经容器宿主执行。缺少真实合同与 T/I 报告意味着该核心端到端条件尚未完成。

本阶段记录不：
- 代表独立复核或第三方验收；
- 证明完整 Worker 派工已容器化；
- 关闭 P1.73 T1 / T3；
- 解决 #748 合并授权证据缺口；
- 批准或暗示 OpenHands 模型 Gateway 改造；
- 提供追溯合并授权。

## 7. 后续行动（另行授权）

| 行动 | 归属 | 完成条件 |
|---|---|---|
| 明确可创建 `SANDBOX_ENFORCED` 合同的受支持入口与最小合同字段 | 后续运行链路验收准备 | 合同 schema、准入、审批、状态和验收引用均合法 |
| OpenHands 模型 Gateway 接线评估与实现 | 独立任务，不属于 P1.81 当前范围 | 单独任务卡、范围审查与 Tina 授权 |
| 真实 T/I 合同运行 | P1.81 阶段二 | `run-worker` 真实触发，T RED / I GREEN，容器元数据与报告可追溯 |
| 无镜像真实 Daemon 负例 | P1.81 阶段二 | 无镜像 Daemon 上实际命令返回 BLOCKED，证明未回退宿主 |
| 实际合同路径日志与清理证据 | P1.81 阶段二 | 脱敏输出、PID / 容器清理、只读挂载范围及退出状态可核验 |
| #748 授权治理例外 | DB-GOV-01 | 提供同期授权证据，或由 Tina 单独决定治理处置；不追溯补造 |

---

**证据采信说明**：本报告忠实记录 Tina 现场汇报与 GitHub 已可查记录。除 GitHub 主线 CI / 镜像发布记录外，Mac 本地结果未附原始日志，均标注为用户报告；不得将其改写成由审查方独立执行的结果。
