# Stagent 工程架构审查报告（外部输入归档）

> **归档标注（本仓加注，非原报告文本）**
>
> - **性质**：外部输入、**非本仓产出**；只读归档，不改写原文主张。
> - **审查基线**：official main `a10095322af3ba49c798a74f452a5bb37a7dadd9`（父 `dbc9f0f8063bddf6698486a0a36fb259b1c8619b` / #622）。
> - **审查日期**：2026-12-06。
> - **归档契机**：立卡 **TASK-P1.47** / changelog **P-467**（版本头第 **451** 条，可见 **`282.`**；**立卡 ≠ 开工**）。
> - **外部附带物**：原文中的 ChatGPT / Repowire 插图与外链广告属于外部输出附带物，**非本仓资源**；归档照录，不视为本仓引用或背书。
> - **不提前核销 / 不升格**：本归档**不**宣称独立验收已建立；**不**升格独立证据；**不**改变 ledger **L153**（已核销 P-466）口径；**不**提前核销任何 ledger 行；900s 仍为缩短等价非满跑；**不**宣称运行态隔离已完全验证。

## 归档标注 · 与代码事实核对（开写前直读 official main `a1009532…`）

### 与代码事实一致的点

| 报告主张 | 本仓直读落点（行号当场核对） |
| --- | --- |
| Evidence **Ed25519** 签名 | `daemon/pipeline/evidence-signer.ts`：模块头注明 Ed25519；`algorithm: "Ed25519"`；`crypto.generateKeyPairSync("ed25519", …)`（约 L7 / L24 / L98）；Merger 验签门禁见 `daemon/pipeline/merger.ts`（Ed25519 签名与信任根 fail-closed）。 |
| **`mergeGate` 确定性裁决** | `daemon/pipeline/merger.ts`：`MergeGateError`（约 L116）及大量 PRE_MERGE / 门禁路径以抛错 Fail-Closed 阻断合并；裁决在 Daemon Merger，而非 Worker 自批。 |
| `--cap-drop ALL` + `DAC_OVERRIDE` + `no-new-privileges` + `NetworkMode=none` | **实现在** `daemon/worker/cli-host/docker-container-host.ts`：**L314–L321** 为 `--cap-drop` / `ALL`、默认 `--cap-add` / `DAC_OVERRIDE`、`--security-opt` / `no-new-privileges`；**L384–L386** `networkMode`：`DENY` → 返回 `"none"`（即 Docker `--network none`）。 |
| Token 经 URL Fragment | `README.md` 安全边界表：Token 经 URL `#token=` fragment 注入。 |
| `contract_revision` / `approved_revision` | `src/lib/contract.schema.ts`：`contract_revision` 与 `approval.approved_revision`（防 TOCTOU）；Merger 审批版本绑定（`merger.ts` 约 L1033）。 |

### 需修正的点（报告表述 vs 本仓事实）

1. **能力集配置挂点**：报告文件列表写 `daemon/worker/sandbox/container-host.ts`，易被读成 cap 配置接线处。**事实**：`daemon/worker/sandbox/container-host.ts` **不接线** CapDrop/CapAdd/SecurityOpt；实际接线在 **`daemon/worker/cli-host/docker-container-host.ts` L314–L321**（当场确认）。直读 `container-host.ts` 无 `cap-drop` / `cap-add` / `no-new-privileges` 匹配。
2. **「独立验收」状态**：报告建议的 Architecture Conformance Matrix 示例将「独立验收」写成 `NOT IMPLEMENTED` / 易被读成完全缺失。**本仓口径**：跨平台真机验收为 ledger **「部分核销」**（见 `docs/ledger/README.md` 跨平台真机验收行 / P-443），**不是完全缺失**；P0 独立动态验收矩阵等已有部分证据。另：**Merger 不重跑完整业务测试套件**这一点与源码一致（Merger 核验 Evidence / 提交绑定 / Scope / 签名等，而非重新执行完整业务测试），但**不得**把现状说成独立验收完全缺失。本卡 TASK-P1.47 评估的是比「跨平台真机验收部分核销」**更进一步**的信任模型变更（谁生成 Evidence、谁裁决），**立卡 ≠ 已建立独立 Verification Worker**。

### 本归档明确不做的事

- 不改任何产品 / 测试代码；不实现 Verification Worker。
- 不宣称独立验收已建立；不升格独立证据（第七次仍是 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427；不推翻 P-392）。
- 不提前核销任何 ledger 行；L153 / L161 / L162 / L163 行位与状态本 PR 不动。

---

## 以下为外部报告原文（照录）

# **Stagent 工程架构审查报告**

审查对象：he18718143986-design/IDE · Stagent

审查基线：main · commit `a10095322af3ba49c798a74f452a5bb37a7dadd9`

审查时间：2026-12-06

总体评价：架构方向成立，工程治理能力较强

**Stagent 已经不只是一个 AI 编程界面，而是一套具有明确授权边界、任务执行控制、证据管理和交付门禁的本地 AI 软件工程工作台。**

其最重要的架构优势，是把 AI 的「执行能力」与系统的「裁决权」分离。

但目前还不能认定它已经达到完整的生产级 AI 软件工厂标准。主要差距集中在独立验收、宿主信任边界、跨平台安全验证，以及规格与实现的持续一致性。

本次审查读取了当前仓库的 README、架构规范、Supervisor 规范、运行时安全规范、任务规范，以及关键实现文件，包括：

- `daemon/pipeline/merger.ts`
- `daemon/pipeline/orchestrator.ts`
- `daemon/pipeline/evidence-signer.ts`
- `daemon/pipeline/candidate-scope-audit.ts`
- `daemon/runner/command-runner.ts`
- `daemon/worker/sandbox/container-host.ts`
- `src/lib/contract.schema.ts`
- `src/lib/state-machine.ts`

同时核对了 P0 独立动态验收矩阵、P1.45、P1.46 安全验证记录和 GitHub Actions 配置。

\*\*审查范围说明：\*\*这是基于当前仓库源码、规范和已有实测报告的静态架构审查。我没有在本地克隆仓库执行完整构建，也没有重新运行 Docker 渗透测试。因此，以下结论区分源码事实、已有测试证据和仍待实测的风险。

## **一、架构设计：最值得肯定的部分**

### **1. Daemon 是真正的工程裁判，而不是另一个 Agent**

[Repowire — Coordinate AI coding agents on one local mesh](https://images.openai.com/static-rsc-4/41ELJzSH5xCDEPlbfBH-wJqwcNQJpDndyyfIibMKMbGE8AVUCn1MmIohdfoNz3k4iSBARY9IC6-rj3r1wC8p-uG5v2p5mefwzeUkrw3e9On6P-4i2oYgYYXMGZXtnaIGbCOrPATw97bkjg5YKEleP9qnSmaWmHm8BWX7W4jXl6w?purpose=inline)

[repowire.io](https://repowire.io/?utm_source=chatgpt.com)

Stagent 的核心架构可以概括为：

**Supervisor**

理解意图、编译方案、生成合同提案

**Daemon**

确定性授权、状态机、Scope、执行、Evidence、合并裁决

**Worker**

在授权范围内执行代码修改和验证任务

**Merger**

重新核验交付条件，执行受控合并

这是 Stagent 最正确的架构决策之一。

它避免了普通 AI 编程工具中常见的问题：

- AI 自己决定修改范围。
- AI 自己执行任意命令。
- AI 自己宣布任务完成。
- AI 自己批准自己的代码进入主干。

Stagent 的规范明确规定，Daemon 才是确定性宿主程序，三个 Agent 均无权自批、自判、自合。

这对应了工程中的 **Separation of Duties（职责分离）** 和 **Policy Enforcement Point（策略执行点）**。

参考：

[system-architecture.md](https://github.com/he18718143986-design/IDE/blob/main/docs/specs/system-architecture.md?utm_source=chatgpt.com)[ADR-0007：双 Agent 与 Daemon 权限分离](https://github.com/he18718143986-design/IDE/blob/main/docs/adr/0007-dual-agent-daemon-authority.md?utm_source=chatgpt.com)

### **2. 合同不是普通任务描述，而是执行授权**

Stagent 的 `SoftwareContract` 包含：

- 用户意图。
- 文件系统 Scope。
- Git 操作授权。
- 验证命令。
- 预算与执行约束。
- 审批状态。
- 合同版本。

这使得合同不仅描述「要做什么」，还决定「允许做什么」。

运行时规范中的关键原则是：

> 合同是护照，不是愿望清单。

这一点非常重要。

传统 AI 编程工具的任务通常只是 Prompt，而 Stagent 尝试将 Prompt 编译为可由 Daemon 强制执行的授权对象。

尤其是 `contract_revision` 与 `approval.approved_revision`，可以避免用户批准一个版本后，AI 悄悄修改范围却继续沿用旧批准。

这属于典型的 **TOCTOU（Time-of-Check to Time-of-Use）风险控制**。

参考：

[runtime-contract-and-safety.md](https://github.com/he18718143986-design/IDE/blob/main/docs/specs/runtime-contract-and-safety.md?utm_source=chatgpt.com)

### **3. Worktree + Scope + 真实命令验证，构成了工程执行闭环**

Stagent 不是仅靠模型声称「我已经完成」。

从源码中可以看到，它已经建立了多层控制：

| 控制层   | 实现机制                    |
| ----- | ----------------------- |
| 工作区隔离 | Git Worktree            |
| 文件权限  | 合同 `writable_paths`     |
| 命令权限  | 命令白名单与参数策略              |
| 执行方式  | 结构化 argv、`shell: false` |
| 执行限制  | 超时、预算、进程中止              |
| 变更检查  | Candidate Scope Audit   |
| 验收证据  | 真实子进程退出码                |
| 交付验证  | Merger PRE_MERGE 门禁     |

其中 `candidate-scope-audit.ts` 的设计尤其值得肯定。

它不只是检查新增文件，还覆盖：

- 修改。
- 删除。
- 重命名。
- 复制。
- 类型变更。
- 未合并冲突。
- 未跟踪文件。

并且在重命名场景中同时检查源路径和目标路径。

这能够防止 Worker 利用文件重命名绕过路径授权。

参考：

[candidate-scope-audit.ts](https://github.com/he18718143986-design/IDE/blob/main/daemon/pipeline/candidate-scope-audit.ts?utm_source=chatgpt.com)

## **二、质量保证：Stagent 已经具备较完整的工程纪律**

### **1. Evidence 不只是日志，而是交付凭证**

Stagent 的 Evidence 设计已经包含：

- 合同版本。
- 任务分支提交 SHA。
- Worktree 指纹。
- 验证命令结果。
- 测试完整性记录。
- Worker 控制模式。
- 沙箱执行见证。
- Evidence 数字签名。

Merger 在合并前会检查多个关键条件。

例如：

- Evidence 是否绑定当前合同版本。
- 任务分支是否仍然是验收过的提交。
- Worktree 是否在验证后发生变化。
- 变更是否越出合同 Scope。
- Worker 是否属于允许合并的控制模式。
- Evidence 签名是否有效。
- 测试完整性记录是否存在。

这已经形成了比较成熟的 **Evidence-Based Delivery（基于证据的交付）** 机制。

### **2. 合并门禁采用 Fail-Closed**

在工程安全领域，Fail-Closed 的含义是：

如果系统无法确认某项安全条件成立，就拒绝执行，而不是默认放行。

Stagent 在多个关键路径上贯彻了这一原则。

例如：

- 缺少 Evidence 签名，拒绝合并。
- 缺少测试完整性记录，拒绝合并。
- 合同版本不一致，拒绝合并。
- 任务分支提交发生变化，拒绝合并。
- Scope 审计失败，拒绝合并。
- 沙箱控制模式缺少必要见证，拒绝合并。

这比单纯让 AI 自己决定「是否完成」可靠得多。

参考：

[merger.ts](https://github.com/he18718143986-design/IDE/blob/main/daemon/pipeline/merger.ts?utm_source=chatgpt.com)[evidence-signer.ts](https://github.com/he18718143986-design/IDE/blob/main/daemon/pipeline/evidence-signer.ts?utm_source=chatgpt.com)

# **三、关键审查发现**

下面是我认为真正需要关注的问题。

严重程度定义：

- **P1：重要风险**，影响安全边界或交付可信度。
- **P2：中等风险**，影响成熟度、维护性或适用范围。
- **P3：改进项**，不会直接破坏核心架构，但值得优化。

## **P1-1：Evidence 已有密码学保护，但信任根仍处于本机信任域**

P1 · 信任边界

Stagent 已经实现 Ed25519 Evidence 签名，这比普通 JSON Evidence 强得多。

但需要理解数字签名的实际保证：

**数字签名能够证明某份 Evidence 与签名时的内容一致，并证明它由持有对应私钥的一方签署。它不能单独证明签署者本身没有被攻陷。**

当前默认密钥机制包括：

- 本地生成 Ed25519 密钥对。
- 私钥存放于本机用户目录。
- POSIX 权限限制为 `0400`。
- 公钥作为本机可信公钥来源之一。
- Merger 根据配置的可信公钥进行验签。

这对于防止普通文件被意外修改、Evidence 被随手编辑，已经有实际价值。

但如果威胁模型包含同一操作系统用户权限下的恶意代码，那么：

- 恶意进程可能访问本地用户密钥。
- 恶意进程可能替换本地可信公钥文件。
- 被完全控制的 Daemon 可以生成错误的 Evidence。
- 被攻陷的宿主进程可能伪造沙箱执行记录。

因此，Stagent 当前的 Evidence 信任链更准确地说是：

**针对本地文件篡改和非授权修改的工程完整性机制，而不是针对完全控制宿主用户权限的攻击者的不可伪造证明。**

这与 README 中「本地子进程与路径白名单不是对抗性沙箱」的声明一致。

### **建议**

将 Evidence 信任模型明确分为三层：

| 信任等级   | 适用场景                         |
| ------ | ---------------------------- |
| 本机完整性  | 防止普通文件修改、误操作和非授权变更           |
| 受控执行   | Worker 在独立容器、受限权限下运行         |
| 独立可信验证 | 外部验证器或 CI 使用独立信任根验证 Evidence |

不要把第一层直接描述为第三层。

## **P1-2：Merger 主要验证 Evidence，而不是重新执行完整验收**

P1 · 独立验收

这是 Stagent 最值得继续加强的地方。

当前架构中：

- Orchestrator 执行验证命令。
- Orchestrator 收集测试结果。
- Orchestrator 生成 Evidence。
- Evidence 由签名机制保护。
- Merger 在 PRE_MERGE 阶段核验 Evidence、提交绑定、Scope 和其他门禁。

但 Merger **不会重新执行完整的业务测试套件**。

这意味着，Merger 的交付判断依赖于：

1. Evidence 生成阶段确实执行了正确的测试。
2. 测试命令与批准的合同一致。
3. Evidence 生成主体没有被攻陷。
4. 验收测试本身足够覆盖需求。

这不是错误设计，但它决定了 Stagent 的独立验收程度。

目前更接近：

> 一个具有强完整性检查的工程验收流水线。

还不是：

> 一个能够独立重新证明交付物满足需求的验证系统。

### **建议**

未来可以增加一个独立 Verification Worker：

- 输入：冻结的合同、候选提交 SHA、验收标准。
- 环境：全新、只读候选代码环境。
- 权限：不能修改候选代码或 Evidence。
- 输出：独立验证报告。
- 交付：验证报告与候选 SHA 绑定。

这样才能进一步实现：

**开发者负责构建，独立验证器负责证明，Daemon 负责裁决。**

这会是 Stagent 从「受控 AI 编程」走向「可信 AI 软件工程」的重要升级。

## **P1-3：跨平台安全验证尚未形成完整的阻断性证据**

P1 · 跨平台安全验证

仓库中的 P0 独立动态验收矩阵记录了：

- 10 项核心负向场景动态实跑通过。
- 4 项跨平台判据通过。
- 总计 14 项 PASSED。

但矩阵也明确说明：

- 规格断言通过不等于在 Linux、macOS、Windows 上真实运行过容器。
- 跨平台容器运行验收尚未完成。

最近的 P1.45 和 P1.46 记录进一步补充了真实 Docker 环境验证：

- `.git` 目录 tmpfs 遮蔽已实测。
- 超时回收路径已通过缩短等价验证。
- 容器 CapEff 能力集已实测。

这些都是有效的工程证据。

不过，P1.45 的 900 秒超时采用的是 5 秒缩短等价验证，而不是完整墙钟运行；P1.46 也明确表示不因此宣称运行时隔离已完全验证。

因此，目前不能把这些验证合并成「所有平台的生产级安全隔离已通过」。

### **建议**

建立一个明确的安全验证矩阵：

| 环境               | 必须验证的内容                          |
| ---------------- | -------------------------------- |
| macOS + Docker   | 文件隔离、命令执行、超时回收、凭据隔离              |
| Linux + Docker   | Namespace、Capabilities、只读挂载、网络隔离 |
| Windows + Docker | 路径、权限、挂载、进程回收                    |
| CI               | 每次代码变更自动执行关键安全回归                 |

同时，Windows 当前 CI 中的 `continue-on-error` 仍然允许部分失败不阻断。这适合开发阶段，但在正式宣布 Windows 生产支持之前，应逐步收紧。

参考：

[P0 独立动态验收矩阵](https://github.com/he18718143986-design/IDE/blob/main/docs/ledger/p0-independent-verification-matrix.md?utm_source=chatgpt.com)[P1.45：超时回收与 tmpfs 验证](https://github.com/he18718143986-design/IDE/blob/main/docs/ledger/p1-45-sandbox-timeout-tmpfs-mask.md?utm_source=chatgpt.com)[P1.46：容器 CapEff 能力集验证](https://github.com/he18718143986-design/IDE/blob/main/docs/ledger/p1-46-proc-capeff.md?utm_source=chatgpt.com)

## **P2-1：规格体系很完整，但规范与实现的同步成本正在上升**

P2 · 规格治理

Stagent 的文档治理是其优势之一。

它有：

- 架构规范。
- Supervisor SSOT。
- Runtime Contract。
- Development Tasks。
- ADR。
- Evidence Ledger。
- Changelog。
- 规格与代码差异记录。

但从当前仓库也能看到一个维护风险：

**规范体系已经大到需要专门的规范治理系统来管理规范本身。**

例如：

- `system-architecture.md` 包含历史产品流程和现行架构指针。
- `runtime-contract-and-safety.md` 明确取代了多个旧规范中的部分条款。
- `development-tasks-active.md` 与 `development-tasks-completed.md` 非常庞大。
- 部分任务卡明确指出规格与代码仍存在差异。

这并不意味着文档质量差。相反，Stagent 已经在认真处理规格漂移。

但随着项目规模继续扩大，人工维护规范的一致性会成为实际成本。

### **建议**

建立一份机器可读的 **Architecture Conformance Matrix**：

| 规范条款        | 实现锚点                       | 自动化测试                  | 当前状态            |
| ----------- | -------------------------- | ---------------------- | --------------- |
| 合同版本绑定      | `merger.ts`                | revision mismatch test | VERIFIED        |
| Scope 审计    | `candidate-scope-audit.ts` | rename escape test     | VERIFIED        |
| Evidence 签名 | `evidence-signer.ts`       | tamper test            | VERIFIED        |
| 沙箱能力限制      | `docker-container-host.ts` | CapEff live test       | PARTIAL         |
| 独立验收        | Verification Worker        | independent replay     | NOT IMPLEMENTED |

这样，AI 或开发者修改代码时，不仅能知道要改哪些文件，还能知道哪些工程不变量必须保持。

## **P2-2：本地 Token 通过 URL Fragment 传递，仍是值得收敛的安全边界**

README 明确记录：

- Daemon 仅监听 `127.0.0.1`。
- WebSocket 握手需要 AUTH。
- Origin 受到校验。
- Token 经 URL Fragment 传递。
- 用户不得公开分享带 Token 的链接。

这些控制能够降低网络暴露风险。

但 URL Fragment 仍然可能通过用户复制链接、浏览器扩展、调试工具或其他客户端行为暴露。

这不是当前架构的致命缺陷，因为 README 已经明确承认该限制。

不过，如果 Stagent 未来面向非技术用户，建议逐步转向：

- 一次性启动授权码。
- 本地桌面 IPC。
- 短生命周期 Session Token。
- 与项目绑定的认证会话。

参考：

[README.md · 安全边界](https://github.com/he18718143986-design/IDE/blob/main/README.md?utm_source=chatgpt.com)

# **四、Stagent 与 SDD 的关系：它已经超越了普通规格驱动开发**

你前面讨论的 SDD，核心是：

**规格 → 计划 → 实现 → 验证。**

而 Stagent 的实际设计已经进一步扩展为：

**Intent**

用户意图与业务目标

**Scheme / ScopePlan**

方案、范围、验收方式

**Contract**

正式授权与执行约束

**Execution**

受控 Worker 与 Worktree

**Evidence**

真实执行结果与验证凭证

**Audit / Merge**

验收、核销与受控交付

这意味着 Stagent 不只是 SDD。

它更接近：

**Specification-Driven Development + Contract-Based Execution + Evidence-Based Delivery + Engineering Governance**

中文可以概括为：

**规格驱动、合同授权、证据验收、受控交付。**

这也是我认为 Stagent 最有潜力的产品定位。

# **五、建议的下一阶段优先级**

如果我是这个项目的架构负责人，我不会优先继续增加更多 Agent 功能或界面能力。

我会把下一阶段集中在三个方向。

优先级 1

## **独立验收体系**

建立独立 Verification Worker 或外部验证器。

目标：让交付判断不完全依赖代码生成者和 Evidence 生成者。

验收标准：同一候选 SHA 在独立、只读、可重复环境中重新验证，并生成独立报告。

优先级 2

## **安全信任根与执行隔离**

明确本地用户权限、Daemon、Worker、Evidence 签名者之间的信任关系。

目标：让「受控执行」与「独立可信证明」成为不同等级，而不是混用。

验收标准：不可信仓库中的脚本无法访问 Evidence 签名私钥、宿主凭据或主工作区。

优先级 3

## **规格与实现一致性自动化**

建立 Architecture Conformance Matrix。

目标：每个重要架构不变量都有实现锚点、自动化测试和明确状态。

验收标准：代码变更触及关键架构文件时，CI 自动检查对应不变量是否仍成立。

## **六、最终结论**

Stagent 当前最重要的成果，不是它能否让 AI 写出更多代码，而是它已经开始建立一套机制：

- AI 可以提出方案，但不能自行扩大授权。
- AI 可以执行任务，但不能直接修改主干。
- AI 可以生成 Evidence，但交付必须经过确定性门禁。
- AI 可以提出验收结论，但最终合并由 Daemon 和用户控制。
- 代码完成不等于安全验证完成。

这与我们最初讨论的建筑工程纪律高度一致。

我的最终判断是：

**Stagent 已经具备比较扎实的 AI 工程治理架构，设计先行、过程留证和受控交付这三条纪律，在系统结构和多个关键实现中都不是空洞概念。**

下一步真正需要突破的，是把「受控执行」进一步升级为「独立可信验证」。

一旦这一层建立起来，Stagent 就会从一个有工程纪律的 AI 编程工作台，向一个更完整的 AI 软件工程系统迈进。
