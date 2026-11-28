# 跨层状态一致性与状态投影专项盘点评估报告（TASK-P1.6）

> **生成流水**：P-362（2026-11-29 · 审计型任务卡施工交付）  
> **任务卡**：[`TASK-P1.6 · 跨层状态一致性盘点评估`](../specs/development-tasks-active.md#task-p1.6)（估算 S，优先级 P2-Medium，`NEW_TASK`）  
> **审计对象**：系统内部三大核心状态层（Lifecycle 权威状态机 / Delivery 交付主流程 / Presentation 前端呈现层）的代码实现、投影转换与测试断言  
> **对比与参考基线**：仓库 `main` 分支最新 HEAD（commit `369a2e9c`，含 TASK-P1.6 立卡与去重对照报告 #476）  
> **审计纪律与边界**：**本卡为纯审计型任务卡，只盘点不修证，严禁修改任何产品代码与测试代码；本报告为源码路径与架构规范静态审计，非全量动态运行时插桩验证**。  
> **诚实口径（逐字保留）**：**跨层状态一致性盘点评估已完成并落盘本报告；发现的缺口如实记录挂账，严禁擅自修改产品代码；硬件级 Attestation 缺失、Merger PRE_MERGE 阶段不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 存储仍为内存型、真实容器运行时 3/10 测试跳过项等五项事实边界保留，P0 风险未宣称解除**。

---

## 1. 审计背景与架构分层目标

在 Stagent 架构演进中，为满足不同系统维度的控制与展示需求，逐步形成了三层状态表示体系：
1. **Lifecycle 权威层**：以 `src/lib/contract.schema.ts`、`src/lib/state-machine.ts` 与 `daemon/pipeline/contract-store.ts` 为核心，维护合同核心生命周期与审批状态的二元强约束矩阵，为系统权限控制、执行编排与受控合流提供唯一权威依据（SSOT）；
2. **Delivery 交付层**：以 `src/lib/state/delivery-state.ts`、`src/lib/state/terminal-delivery-closure.ts` 与 `daemon/pipeline/merger.ts` 为核心，跟踪业务交付主流程（EO-01 规范轨 A 14 态）、终态收敛（H.2 方案 B）及归档补偿（TASK-P0.16）；
3. **Presentation 呈现层**：以 `src/routes/index.tsx`、`src/lib/state/presentation-state.ts`、`src/lib/contract-selection.ts` 与 `src/components/workspace-adapters.ts` 为核心，将系统状态降维投影为用户界面可见的卡片、指示器与按钮交互。

本专项审计旨在全面枚举三层状态投影点、识别代码中理论可达但在业务语义上互相矛盾的非法状态面、盘点当前测试防护覆盖盲区，并形成标准三分类（需修证项 / 可接受项 / 待设计项）为后续系统硬化提供精准输入。

---

## 2. 三层状态投影点全量枚举（P16-P1）

### 2.1 Lifecycle 权威状态层

| 源码位置 | 核心类型 / 常量 / 函数 | 状态空间 | 职责与驱动入口 |
| :--- | :--- | :--- | :--- |
| `src/lib/contract.schema.ts` | `lifecycleStateSchema`<br>`approvalStatusSchema` | `LifecycleState` (9 态): `DRAFT`, `PENDING_APPROVAL`, `PREPARING`, `EXECUTING`, `VERIFYING`, `PENDING_RESUME`, `AUDITED`, `MERGED`, `ABORTED`<br>`ApprovalStatus` (4 态): `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `REJECTED` | 合同 Schema 规范核心定义；确立 `(lifecycle_state, approval.status)` 双状态对。 |
| `src/lib/state-machine.ts` | `STATE_MATRIX`<br>`LIFECYCLE_TRANSITIONS`<br>`validateTransition`<br>`validateStatePair`<br>`assertApprovalBinding` | 状态对空间 36 组合（其中合法行 4 类，严禁脱靶组合）；跃迁边有向图严格限定 | 实现规范 §9.1.1 机器可读校验；4 维跃迁（from 组合 → to 组合）强校验；Fast Path / 自愈 / 降级等附加守卫（`EDGE_GUARDS`）Fail-Closed。 |
| `daemon/pipeline/contract-store.ts` | `ContractStore.updateLifecycle`<br>`ContractStore.saveContract`<br>`writeJsonAtomic` | 受控跃迁边驱动 | Daemon 侧合同权威持久化入口；每次状态变更必须先过 `validateTransition`，再经 `.tmp-*` + `fsync` + `rename` 原子刷盘。 |

### 2.2 Delivery 交付主流程层

| 源码位置 | 核心类型 / 常量 / 函数 | 状态空间 | 职责与驱动入口 |
| :--- | :--- | :--- | :--- |
| `src/lib/state/delivery-state.ts` | `DELIVERY_STATES`<br>`DELIVERY_TRANSITIONS`<br>`projectDeliveryState`<br>`canSign` | `DeliveryState` (14 态): `PLAN_DRAFTING`, `PLAN_READY`, `PLAN_CONFIRMED`, `DEMO_READY`, `CONTRACT_SIGNED`, `IMPLEMENTING`, `PAUSED`, `VERIFYING`, `REWORK_REQUIRED`, `CANDIDATE_VERIFIED`, `MERGED`, `DELIVERED`, `ABORTED`, `ESCALATED_HUMAN`<br>瞬态: `DEMO_BUILDING`, `CONTRACT_SIGNING`, `MERGING` | 轨 A 交付主流程；严格禁止资产态（DocGov 轨 B）冒充交付主态；单向 DAG 跃迁校验（`canTransitionDelivery`）；提供由 `LifecycleState` 派生 `DeliveryState` 的投影函数。 |
| `src/lib/state/terminal-delivery-closure.ts` | `PUBLIC_DELIVERY_TERMINAL`<br>`publicDeliveryCopy`<br>`collapseDeliveredAlias` | 终态对齐为 `MERGED`；`publicDeliveryCopy` 返回 `{ terminal, label, delivery_complete, compensated }` | H.2 终态收口（方案 B）：对外交付终态统一以 `MERGED` 为准，消除独立运行时 `DELIVERED` 名；根据 `archive_ok` 严格裁决 `delivery_complete`，防止归档未完成时谎报交付完成。 |
| `daemon/pipeline/merger.ts` | `mergeContract`<br>`compensateMergeRecordsArchive`<br>`assertRecordsReadyForDelivered` | PRE_MERGE 8 门禁 → Squash 合流 → 辅助归档 → 状态收敛 | 交付合流中枢：执行 Git 合并，捕获辅助归档异常（不阻塞合流但阻断交付完成），并通过补偿入口收敛 `delivery_complete: true`。 |

### 2.3 Presentation 前端呈现层

| 源码位置 | 核心类型 / 常量 / 函数 | 状态空间 | 职责与驱动入口 |
| :--- | :--- | :--- | :--- |
| `src/routes/index.tsx` | 视图装配与交互守卫 | UI 交互分支 (`selected.lifecycle_state`) | 前端主路由视图：消费合同生命周期状态，驱动中栏图谱点亮、右栏控制台按钮使能、顶部提示条与交付说明文案。 |
| `src/lib/contract-selection.ts` | `pickDefaultContractId`<br>`isDeliveredLifecycle` | 默认选中策略、交付判定 (`state === "MERGED" \|\| state === "AUDITED"`) | 控制台刷新与多合同加载时的默认选中降级算法；判定合同是否处于已完成/交付阶段。 |
| `src/components/workspace-adapters.ts` | `toExecutionStatus` | `ExecutionStatus` (4 态): `IDLE`, `EXECUTING`, `PAUSED`, `DONE` | 将合同 `LifecycleState` 降维映射为简单工作区执行状态，供通用状态芯片与图标展示。 |
| `src/lib/in-progress-lifecycle.ts` | `resolveActiveInProgress`<br>`resolveInProgressCta` | `boolean` 进行中判定、CTA 路由 | 区分历史卡堆叠与真实进行中任务，防止空壳挂载和指挥面粘连。 |

---

## 3. 非法转换面识别与矛盾组合深度分析（P16-P2）

通过静态调用图与数据流走查，识别出 4 处跨层状态在代码逻辑上理论可达、但在业务语义上存在脱节或矛盾的风险面：

### 3.1 矛盾面 1：Presentation 交付判定过于宽泛（`isDeliveredLifecycle` 越权）
- **代码位置**：`src/lib/contract-selection.ts:46–48`
  ```typescript
  export function isDeliveredLifecycle(state: string | null | undefined): boolean {
    return state === "MERGED" || state === "AUDITED";
  }
  ```
- **消费点**：`src/routes/index.tsx:2014, 2573, 3692` 处：
  `const delivered = isDeliveredLifecycle(selected?.lifecycle_state);`
- **矛盾与风险分析**：
  - `AUDITED` 仅代表 Worker 编码与门禁测试通过、Evidence Bundle 生成完毕，**尚未经过用户审批核销合流，更未执行任何 Git Squash 操作**；
  - 但在 UI 呈现层，变量 `delivered` 将直接被判定为 `true`，导致操作栏部分文案被投射为「已交付」，造成用户端语义误解；
  - **严重度**：高（语义混淆与事实背离）。

### 3.2 矛盾面 2：ExecutionStatus 将 AUDITED 提前归入 DONE
- **代码位置**：`src/components/workspace-adapters.ts:25–34`
  ```typescript
  export function toExecutionStatus(state: LifecycleState): ExecutionStatus {
    switch (state) {
      case "AUDITED":
      case "MERGED":
        return "DONE";
      ...
    }
  }
  ```
- **矛盾与风险分析**：
  - 站在底层 Worker 视角，AUDITED 确实意味着编码与测试执行结束；
  - 但站在端到端合同交付视角，AUDITED 的工作树与分支仍处于待合流状态，若上层组件将 `DONE` 误当成「流程全部闭环」，容易诱导过早清理或误导外部自动化管道。
  - **严重度**：中（适配器局部语义放大风险）。

### 3.3 矛盾面 3：Presentation 视图组件对 `publicDeliveryCopy` 消费不统一
- **代码位置**：`src/routes/index.tsx` 与相关 Pane 组件
- **矛盾与风险分析**：
  - H.2 方案 B 与 TASK-P0.16 专门设计了 `publicDeliveryCopy`，通过参数 `archive_ok` 严格区分「已交付归档」（`delivery_complete: true`）与「已合入（归档未完成）」（`delivery_complete: false`）；
  - 然而在 UI 部分次要面板中，存在直接通过 `selected.lifecycle_state === "MERGED"` 判断并向用户提示「任务完成」的硬编码分支，绕过了对 `delivery_complete` 属性的检查，破坏了 P0.16 幂等补偿的状态防御屏障。
  - **严重度**：中（防御机制被绕过）。

### 3.4 矛盾面 4：反向跃迁或非原子直接篡改的只读还原盲区
- **代码位置**：`src/lib/contract.schema.ts` 之 `softwareContractSchema`
- **矛盾与风险分析**：
  - `ContractStore.updateLifecycle` 严格受 `validateTransition` 门禁保护，任何非法跃迁（如 `MERGED -> EXECUTING`）均会被抛出 `E_INVALID_STATE_TRANSITION`；
  - 但是，当应用通过 `ContractStore.loadContract` 或 `GET /api/contracts` 从磁盘反序列化已有合同文件时，执行的是 Zod Schema 解析。Schema 内部调用 `validateStatePair` 校验当前点是否合法，**但不校验历史状态转移边是否合法**；
  - 若外部有离线篡改或异常工具写入了看似合法的成对状态（如跳过审批直接造出 APPROVED 的 EXECUTING），从只读还原路径无法检出跃迁溯源非法。
  - **严重度**：低~中（冷启动只读防伪盲区）。

---

## 4. 现有测试覆盖缺口盘点（P16-P3）

### 4.1 已有完备测试防护的不变量
1. **§9.1.1 状态对合法性（36 组合穷举）**：`tests/unit/state-machine-matrix.test.ts` 完整断言所有 `ALL_LIFECYCLE_STATES` × `ALL_APPROVAL_STATUSES`，非法组合严格拒绝；
2. **终态单向性断言**：`state-machine-matrix.test.ts` 明确断言 `MERGED` 与 `ABORTED` 为终态，不可再迁出任何状态；
3. **审批版本强绑定（防 TOCTOU）**：`state-machine-matrix.test.ts` 断言 `approved_revision === contract_revision` 不一致时抛出 `APPROVAL_REVISION_STALE`；
4. **H.2 终态收敛与方案 B 规约**：`tests/unit/task-h2-terminal-state-closure.test.ts` 覆盖 `publicDeliveryCopy` 在 `archive_ok` 为 true/false/undefined 时的文案与布尔值；
5. **P0.16 幂等补偿与断点续拷**：`tests/daemon/p0-16-records-archive-compensation.test.ts` 7/7 用例覆盖重试成功、防重复写入与一致性恢复；
6. **DeliveryState DAG 单向转移**：`tests/unit/task-c15a-delivery-state-complete.test.ts` 断言非合法路径转移抛出 `E_ILLEGAL_DELIVERY_TRANSITION`。

### 4.2 现有测试盲区与缺口清单

| 缺口编号 | 涉及不变量 / 跨层链路 | 现状与盲区表现 | 建议防护手段 |
| :--- | :--- | :--- | :--- |
| **GAP-01** | `isDeliveredLifecycle` 语义防伪 | 当前没有任何测试用例断言「`isDeliveredLifecycle("AUDITED")` 是否应该为 false」，或者断言「UI 在 AUDITED 时绝对不得显示 delivered 态」。 | 新增单测核定 `isDeliveredLifecycle` 与 UI 呈现的契约绑定。 |
| **GAP-02** | UI 视图组件对 `publicDeliveryCopy` 的强绑定 | 现有测试集中在 `terminal-delivery-closure.test.ts` 纯函数测试，缺少 `index-route.test.tsx` 中针对「归档失败（archive_ok=false）时 UI 界面不得渲染已交付归档文案」的 DOM 断言。 | 新增 UI 级集成测试，模拟归档失败场景下的界面文案。 |
| **GAP-03** | 跨层状态事件端到端投影联动 | 缺少「ContractStore 变更 → Daemon 广播 STATE_CHANGED → 前端 WebSocket 接收 → Index 路由与 TaskGraph 状态同步点亮」的完整闭环集成测试。 | 在 `tests/integration/presentation-state-wiring.test.ts` 基础上扩展 UI 状态联动的断言。 |
| **GAP-04** | 合流过程中断状态不变量 | 缺少当 `merger.ts` 执行中途遭遇不可逆异常时，前端与 Delivery 状态是否能够干净地停留在 `AUDITED` / `CANDIDATE_VERIFIED` 且无脏瞬态泄漏的测试用例。 | 在 `merger.test.ts` 中增加异常中断分支的瞬态清理断言。 |

---

## 5. 发现项三分类归拢与挂账登记（P16-P4）

遵循卡面明确排除原则（**本卡纯审计只盘点不修证，发现的缺口如实记录挂账，严禁修改任何产品代码**），对上述发现项做标准化三分类归拢：

### 5.1 【需修证项】（Need Remediation · 建议后续立卡施工）

1. **`ISSUE-P16-01`：重构 `src/lib/contract-selection.ts` 中的交付判定函数**
   - **内容**：将现有的 `isDeliveredLifecycle` 拆分为 `isAuditedOrBeyond`（用于默认选中排序优先级）与严格的 `isPublicDeliveredLifecycle`（仅当 `state === "MERGED"` 时返回 true）；
   - **影响面**：`src/lib/contract-selection.ts`、`src/routes/index.tsx`；
   - **处置方式**：登记挂账，建议后续单独立卡（如 `TASK-P1.6a`）修复。
2. **`ISSUE-P16-02`：统一 Presentation 层对 `publicDeliveryCopy` 的单一事实源引用**
   - **内容**：全面审查前端所有呈现「已完成 / 已交付」的组件，消除直接 `state === "MERGED"` 的硬编码判断，统一通过 `publicDeliveryCopy({ lifecycle_state, archive_ok })` 取用 `delivery_complete` 字段作为渲染开关；
   - **影响面**：`src/routes/index.tsx`、`src/components/Console.tsx`；
   - **处置方式**：登记挂账，待后续前端状态一致性专项立卡施工。

### 5.2 【可接受项】（Acceptable & By Design · 维持现状）

1. **`ACCEPT-P16-01`：`toExecutionStatus` 将 `AUDITED` 映射为 `DONE`**
   - **裁定理由**：该适配器专属于底层 Worker 编码执行维度，在进入 AUDITED 时 Worker 施工确实已交付 Evidence 并停止，语义自洽。只要 Presentation 层不将该状态冒充整个合同流程终态，即可接受；
2. **`ACCEPT-P16-02`：H.2 方案 B 将对外终态锁定为 `MERGED` 并消除独立 `DELIVERED` 运行时态**
   - **裁定理由**：这是经过 Tina 与系统架构多次裁决的权威定论，有效消除了规范与代码两层皮。内部归档逻辑通过 `collapseDeliveredAlias` 处理，架构设计一致可靠；
3. **`ACCEPT-P16-03`：双状态成对校验（`ContractStatePair`）与四维跃迁表驱动设计**
   - **裁定理由**：`src/lib/state-machine.ts` 已经实现对非法状态对与非法跃迁边的全面拦截，Fail-Closed 特性完备。

### 5.3 【待设计项】（Pending Architecture Design · 架构演进方案）

1. **`DESIGN-P16-01`：跨层统一只读状态上下文 SDK（Unified State Context SDK）**
   - **架构构想**：设计统一的状态投影单例 `useContractStateProjection(contract)`，在一个收口模块中同时输出 `lifecycle`、`delivery`、`execution`、`ui_copy` 且保证单向派生，彻底杜绝各 UI 组件私自转换状态带来的不一致隐患；
2. **`DESIGN-P16-02`：状态迁移全周期防伪审计链（State Transition Audit Trail）**
   - **架构构想**：在合同内维护 `transition_log: Array<{ from, to, timestamp, operator, evidence_digest }>`，在反序列化加载时校验整条链的连续性，防御磁盘文件的离线篡改攻击。

---

## 6. 审计结论与诚实口径

1. **盘点总结**：
   - 现网状态机核心底座（`state-machine.ts` / `ContractStore` / `merger.ts`）具备强健的表驱动校验与原子落盘能力，终态与单向性受控；
   - 状态不一致隐患主要存在于 **Presentation 呈现层的过度宽泛派生**（如 `AUDITED` 状态被判定为 `delivered`）以及 **UI 视图对 `publicDeliveryCopy` 消费不统一**；
   - 本报告梳理出的 2 项需修证项、3 项可接受项与 2 项待设计项，已全部如实登记入台账。
2. **纪律核验**：
   - 本次施工为纯文档落盘，改动严格局限在卡面授权的 2 个 `writable_paths`（`docs/ledger/p1-6-cross-layer-invariants-audit.md` 与 `docs/ledger/README.md`），零产品代码与测试代码变动；
   - 遵循「只盘点不修证」原则，未私自修改任何产品逻辑。
3. **诚实口径（逐字写入）**：
   **跨层状态一致性盘点评估已完成并落盘本报告；发现的缺口如实记录挂账，严禁擅自修改产品代码；硬件级 Attestation 缺失、Merger PRE_MERGE 阶段不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 存储仍为内存型、真实容器运行时 3/10 测试跳过项等五项事实边界保留，P0 风险未宣称解除**。
