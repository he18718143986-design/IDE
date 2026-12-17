# Stagent 阶段性代码与架构审查报告

> 审查日期：2026-12-13 UTC
> 审查基线：main @ d24944d615f7fc62c25c73677813c48280c4f6c2
> 本报告为阶段性审查，不构成第三方安全认证、完整红队测试或独立验收。
> 本轮文档只提交至独立分支，不修改 main。

## 1. 执行摘要

Stagent 已形成以 Daemon 为运行时控制中心、Gateway 执行授权与审计、Worker 执行施工、Git Worktree 隔离变更、Evidence 记录验证结果、人工批准控制合并的工程执行架构。近期 P1.81 将 SANDBOX_ENFORCED 合同的验证与 T/I 义务测试命令收窄接入独立 Linux ARM64 验证容器；P1.85 增加密封前验收质量预审；P1.86 增加弱验收提示；P1.87 增加非阻断式 RFI 后端骨架。

本轮核心结论：

1. 代码与 CI 进展高于任务台账状态：P1.81、P1.86、P1.87 的 PR 已实际合入 main，但相关任务卡仍有 IN_PROGRESS，P1.81 旧报告仍保留 PR open / CI pending 的历史表述。
2. CI 已成功不等于运行态验收完成：main CI run 49107777996 的 16 个 Job 全部成功；验证镜像工作流 run 49107778033 成功。仍缺 Mac Docker Desktop ARM64 现场运行证据，以及生产 Daemon 实际加载独立验证镜像配置的证据。
3. P1.81 合并授权记录存在治理差异：P-552 changelog 与 TASK-P1.81 卡面写明「未授权合并 / 合并须另行批准」，但 GitHub 显示 PR #748 已于 2026-12-13 12:09:50Z 合入。当前材料不足以证明合入前另有批准；本报告不推断批准存在，也不改写历史。
4. 关键安全与质量债仍未关闭：T1/T3 TOCTOU、DB-LAG-02 熔断状态持久化吞错、DB-Q-02 独立重做验证缺口仍然存在或未建立。
5. 本轮只归档审查与整改排序：不新建施工任务卡、不更改任务状态、不修改产品代码、不改变权限语义、不合并任何 PR。

## 2. 审查基线与范围

### 2.1 基线

- Repository：he18718143986-design/IDE
- Default branch：main
- Commit：d24944d615f7fc62c25c73677813c48280c4f6c2
- PR #748 已合入；merge commit 即上述 HEAD。
- 本轮未向 main 写入任何文件。

### 2.2 已读取范围

项目说明、开发规范、任务治理文件、development-tasks-active.md、development-tasks-index.md、development-tasks.md、development-tasks-changelog.md、decision-backlog.md、supervisor.md、P1.81 专项报告、P1.81 / P1.85 / P1.86 / P1.87 / P1.88 / P1.89 任务卡及对应 PR、daemon/guard/state-store.ts、验证镜像工作流，以及 P1.81 主 CI 和 ARM64 镜像构建工作流结果。

### 2.3 未完成的审查范围

- 未在本轮本地克隆后重跑完整测试套件。
- 未连接用户 Mac 的 Docker Desktop / 本机 Daemon 执行现场测试。
- 未取得生产环境 STAGENT_VERIFICATION_IMAGE 的实际运行配置与镜像 digest。
- 未对全部 Daemon、Gateway、Worker 源文件逐行完成审计。
- 未执行第三方独立安全审计、容器逃逸红队测试或 Windows/WSL2 真机验证。
- 未读取 .stagent/、用户凭据或密钥。

源码观察与动态证据分别标注；没有运行证据的项目不判定为 PASS。

## 3. 架构评估

### 3.1 当前主要控制链

用户交互与 Supervisor → Daemon / Orchestrator → Gateway（授权、Scope、命令白名单、环境变量授权、预算、LoopGuard、审计）→ Worker / Worktree → 验证执行器 → Evidence → 人工批准 → Merge。

P1.81 把验证命令的最终进程执行后端替换为独立容器执行器，而不是把 Gateway 的授权决策迁入容器，也不是把所有 Worker 派工容器化。

### 3.2 架构优点

- Gateway 仍是命令执行前的策略与审计边界。
- P1.81 只在 SANDBOX_ENFORCED 验证和 T/I 义务测试入口启用，不扩大到 GATEWAY_ENFORCED。
- 验证镜像与现有 Worker 镜像分离，镜像选择要求固定 GHCR SHA256 digest。
- 容器不可用、镜像不匹配、运行期依赖安装、受限 Git / Playtest 路径采取 BLOCKED，而不是静默回退宿主。
- T/I 阶段写范围与只读例外有明确传递，容器输出有界并脱敏，Docker 客户端 PID 可用于清理。
- Evidence / Contract Schema 未因 P1.81 改动。

### 3.3 重要边界

P1.81 是受限 Docker 执行路径，不应表述为完整生产级 OS 沙箱或容器逃逸安全认证。Docker daemon / Docker Desktop 仍属于高权限宿主边界；Git 元数据与 Playtest 路径被保守屏蔽；T1/T3 的宿主侧路径操作竞态不因容器化自动消失。

## 4. 当前实现与任务状态核对

| 任务 | PR / GitHub 事实 | 当前任务卡 | 本轮判断 |
|---|---|---|---|
| P1.81 | #748 已合入 main | IN_PROGRESS | 代码合入；Mac ARM64 现场验收与审批留痕核对未闭环 |
| P1.85 | #742 已合入 | COMPLETED | 代码状态已完成；Supervisor 验收矩阵仍有待核对项 |
| P1.86 | #744 已合入 | IN_PROGRESS | 代码已合入；须核验 DoD 与完工回写 |
| P1.87 | #745 已合入 | IN_PROGRESS | 后端代码已合入；须核验 DoD 与完工回写 |
| P1.88 | 无施工 PR | NEW_TASK | P1.87 依赖已满足；仍须单卡开工授权并拍板刷新策略 |
| P1.89 | 无施工 PR | NEW_TASK | 责任矩阵 Schema 仍未施工；遵守卡面开工审批与 open questions |

PR 合入事实不自动将任务卡改为 COMPLETED。必须逐项核验验收命令、DoD、证据、报告与台账同步。

## 5. CI 与运行态证据

### 5.1 GitHub Actions

- 主 CI：run 49107777996，completed / success。
- 主 CI Jobs：16 个，均为 completed / success，覆盖 Ubuntu、macOS、Windows 的 Unit、Lint、Typecheck、Slow Tests，以及 Docs / Knowledge / Perf gates。
- Verification Container Image：run 49107778033，build-linux-arm64 Job 为 completed / success。

这证明该 main commit 的 CI 工作流成功，不证明用户 Mac 上的 Docker Desktop 运行路径成功，也不证明 Daemon 生产进程已配置正确的镜像 digest。

### 5.2 P1.81 运行态待验证项

- 在 Tina 的 Mac Docker Desktop ARM64 环境中启动实际 Daemon，并确认 Docker context / socket / registry 权限可用。
- 确认 STAGENT_VERIFICATION_IMAGE 指向已发布的不可变 digest，而非 tag。
- 验证配置缺失、digest 不合法、镜像缺失、Docker 不可用、镜像架构或 lockfile digest 不匹配均为 BLOCKED。
- 验证没有宿主执行回退。
- 验证 stdout / stderr 脱敏、有界输出、PID / 容器清理。
- 验证 T/I 写入范围、只读重挂载和既有 Gateway 授权 / 审计不变量。
- 按任务卡运行 P0.3a、P0.3b、P1.36 回归和完整跨平台测试；GitHub CI 全绿可作为 CI 证据，但不替代本机 Docker 现场证据。

### 5.3 合并授权差异

P-552 changelog 与 TASK-P1.81 审批边界均记录「未授权合并 / PR 合入须另行批准」。GitHub 当前却显示 #748 已合入。需查验合入前是否存在独立、明确的 Tina 批准记录；在取得记录前标记为「授权证据待核对」，不回填推断、不撤销已发生的合入事实。

## 6. 已确认的技术风险与债务

### 6.1 DB-LAG-02：熔断状态持久化失败被静默吞掉

文件：daemon/guard/state-store.ts。

writeStateFile 捕获 writeJsonAtomic 异常后空 catch 返回，注释称内存计数仍生效。该行为意味着持久化失败不可见，Daemon 重启后可能丢失熔断计数 / 累计费用状态。该项已登记在 decision-backlog.md DB-LAG-02，当前仍挂账。本轮不改代码。

### 6.2 T1 / T3：宿主文件操作 TOCTOU

P1.81 把验证子进程限制在容器挂载视图内，但不使 Daemon / Gateway 宿主文件操作变为 descriptor-relative 或原子操作，也不消除 pre-check-to-open 竞态。T1 fd 级写入、T3 inode 身份复核仍须独立评估 / 施工授权；不得记为 P1.81 已解决。

### 6.3 DB-Q-02：独立重做验证尚未建立

完整 Evidence 与独立重做验证是两种不同能力。当前决策挂账明确为「层 3 未建立、未立卡、不催」。本轮将其列为质量风险，不擅自立卡或启动实现。

### 6.4 文档与状态同步

- P1.81 专项报告原文仍写 implementation PR open 及 CI pending，与 PR #748 已合入、当前 CI 成功的事实不一致。
- P1.81 索引与卡面仍需完工状态核验。
- P1.86 / P1.87 PR 已合入，但 active card 仍为 IN_PROGRESS。
- Supervisor §18 的自动化验收矩阵仍显示 47 条、0 条已标自动化证据完成、47 条待补；须逐条核对，不可仅因 PR 合入批量改绿。

## 7. P1 整改优先级

详细队列见 stagent-p1-remediation-queue-20261213.md。

排序原则：先完成已经授权且仍未闭环的验收；再做已有代码的任务 DoD / 台账对账；然后处理已登记的 P1 风险。凡超出当前任务卡授权的代码施工，先取得 Tina 单卡授权。

## 8. 授权与变更控制

本轮授权仅用于形成正式审查报告与整改队列，并在独立分支提交文档供审阅。未获得新授权的工作不得施工。

- 不直接修改 main。
- 不自动合并 PR。
- 不擅自创建新的施工任务卡或改变现有任务状态。
- 不改 Evidence / Contract Schema、Gateway 权限语义或 Worker 派工边界。
- 不读取 .stagent/、密钥或用户凭据。
- 施工发现超出任务卡 writable paths、需要扩接口、需要新增依赖或影响既有不变量时，停工报审。
- PR 全绿不等于合并授权；合并须另行明确批准。

## 9. 总结

Stagent 的控制面与受限执行路径已经具备清晰的架构分层，近期 P1.81 / P1.85 / P1.86 / P1.87 的代码交付也已进入 main。当前主要风险不在于继续扩充功能，而在于把已合入实现转化为可复核的运行态证据、修正任务与文档状态滞后，并按独立授权处理仍未关闭的宿主安全与持久化问题。

本报告不宣称 P1 风险全部解除、不宣称端到端生产验收完成、不升格独立验收证据。
