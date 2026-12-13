# Stagent P1 优先级整改队列

> 日期：2026-12-13
> 基线：main @ d24944d615f7fc62c25c73677813c48280c4f6c2
> 本文件是整改排序与授权登记，不是新增任务卡，不改变现有卡状态。
> 状态定义：READY-WITHIN-AUTH = 可在现有卡面授权范围内继续；WAITING-USER = 需要用户现场动作或明确授权；DOCS-RECONCILE = 已有代码 / PR，需验收与台账对账；BACKLOG = 仅登记，不施工。

## 1. 立即优先：已授权事项闭环

| 顺序 | 事项 | 依据 | 状态 | 下一步 / 完成条件 |
|---|---|---|---|---|
| P1-A | P1.81 Mac Docker Desktop ARM64 运行态验收 | TASK-P1.81 / P-552 / PR #748 | WAITING-USER | Tina 在本机启动当前 main 对应 Daemon，确认独立验证镜像 digest 与 Docker 连接；运行验证 / T-I 命令及缺镜像、Docker 不可用等 BLOCKED 负例；保留日志、镜像 digest、容器 inspect 与命令结果。不得回落宿主。 |
| P1-B | P1.81 回归与验收证据对账 | TASK-P1.81 验证命令：P0.3a、P0.3b、P1.36、typecheck、docs check；GitHub main CI #49107777996 | READY-WITHIN-AUTH（仅既有卡范围） | CI 已成功；仍需确认任务卡指定专项命令 / 完整跨平台证据已被实际执行并归档。GitHub CI 成功不替代 Mac 现场验收。 |
| P1-C | P1.81 合并授权留痕核对 | P-552 与 TASK-P1.81 明确记载「未授权合并」；PR #748 已合入 | WAITING-USER | 查验 PR #748 合入前是否存在 Tina 的单独明确批准。找到则引用原始记录；找不到则如实登记治理偏差，不补写推定批准。 |
| P1-D | P1.86 DoD / UI 验收与完工回写 | TASK-P1.86 / PR #744 已合入 | DOCS-RECONCILE | 逐项核验 P186-A～C、既有方案对话发送路径、测试与 UI 证据；完成后再由授权的 docs 回写流程同步 active / completed / index / matrix。当前不得仅因 PR 合入标 COMPLETED。 |
| P1-E | P1.87 DoD / API 与 RFI 验收、完工回写 | TASK-P1.87 / PR #745 已合入 | DOCS-RECONCILE | 逐项核验 P187-A～F：状态机、追加式 history、HTTP 鉴权、Gateway 工具、CLARIFICATION 非阻断、SCOPE_CHANGE 不授权；核验测试与 docs gate 后再完工回写。 |

## 2. 已登记 P1 风险：需单卡授权后施工

| 顺序 | 事项 | 依据 | 状态 | 授权 / 施工边界 |
|---|---|---|---|---|
| P1-F | D4 熔断状态持久化失败可观测性 | DB-LAG-02；daemon/guard/state-store.ts::writeStateFile | WAITING-USER | 当前空 catch 静默吞掉 writeJsonAtomic 异常。需要单独施工卡、writable paths、失败语义与恢复策略审批；本轮不改代码。 |
| P1-G | T1 fd 级安全写入 | P1.73 / P1.80 / P1.81 报告 §6 | BACKLOG | 容器边界不能替代宿主 descriptor-relative / 原子写入。需要独立评估与单卡授权；不得顺手改 Gateway 或 Merger。 |
| P1-H | T3 inode 身份复核 | P1.73 / P1.80 / P1.81 报告 §6 | BACKLOG | 需明确受保护路径与 pre-check/open 竞态处置；单独评估、单卡授权。 |
| P1-I | 独立重做验证（质量层 3） | DB-Q-02；TASK-P1.47 层 3 缺口 | BACKLOG | 当前 ledger 明确「未立卡、不催」。本队列只保留风险可见性，不立卡、不启动，不修改 Evidence Schema。 |

## 3. 依赖满足但仍需开工授权的后续卡

| 事项 | 当前卡状态 | 依赖 / 问题 | 施工前条件 |
|---|---|---|---|
| P1.88 RFI 中栏卡片与答复入口 | NEW_TASK | P1.87 已合入；Q1 列表刷新策略需开工报审 | Tina 单卡点名开工并确认 Q1；范围仅前端卡面，不提供一键改范围，不改变 RFI 授权语义。 |
| P1.89 责任矩阵 Schema | NEW_TASK | RFC §7.4 已获「只定义、不接门禁」方向授权；Q1 / Q2 仍需开工报审 | Tina 单卡点名开工并确认按需生成入口与 Authority ADR 字段；不得接入 Gateway / Supervisor / 自动触发。 |

## 4. 不进入本轮施工队列的挂账

以下项目继续保留在 decision backlog，不因本报告被提升为施工任务：

- DB-Q-01：验收标准对准真实使用 / 用户可见行为。
- DB-Q-03：局部通过不得显示成全面通过。
- DB-CI-01～03：CI 重跑、近超时用例预算、Bugbot 用量上限。
- DB-BIZ-01～04：复用率、端到端成本、真供应商、市场定位。
- DB-LT-01～09：Linux 原生 Docker、容器内二次沙箱等长期候选。
- DB-LAG-01、DB-LAG-03、DB-LAG-04 等其他滞后事项。

## 5. 执行顺序与停止条件

1. 先完成 P1-A / P1-B / P1-C 的 P1.81 现场验证、回归证据和授权留痕核对。
2. 再逐项核验 P1-D / P1-E 已合入任务的 DoD；只做证据核对与获授权的文档回写，不补做未经授权的代码改动。
3. D4、T1、T3、独立重做验证分别取得单卡授权后再开工。
4. P1.88 / P1.89 在用户单卡授权与 open questions 拍板前保持 NEW_TASK。
5. 任一工作要求越过卡面 writable paths、修改只读 / 禁止文件、扩大接口或权限、改变 Evidence / Contract Schema、读凭据或 .stagent/，立即停工报审。
6. 所有代码工作在独立分支进行；PR 通过后报告结果并等待明确合并授权。绝不直接推送 main 或自动合并。

当前可立即推进的下一件事：P1.81 Mac Docker Desktop ARM64 现场验收。该步骤需要 Tina 的本机 Docker / Daemon 环境，不能用 GitHub CI 替代。
