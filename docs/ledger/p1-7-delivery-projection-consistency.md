# TASK-P1.7 专项修证报告：交付状态投影一致性修证

## 1. 背景与修证目标

在 TASK-P1.6 跨层不变量审计（`docs/ledger/p1-6-cross-layer-invariants-audit.md`）中，系统梳理并揭示了交付生命周期状态在跨层投射过程中的语义裂缝与风险面：

1. **矛盾面 1（高风险 · ISSUE-P16-01 / ISSUE-P16-02）**：
   - `src/lib/contract-selection.ts` 中的 `isDeliveredLifecycle` 将 `AUDITED` 和 `MERGED` 状态无差别视为已交付（`state === "MERGED" || state === "AUDITED"`）；
   - `src/routes/index.tsx` 的三处投射点（试玩挂载、自动加载、TaskGraphPane 横条提示）直接或间接消费该逻辑，导致处于「施工门禁已通过、等待合并」的 `AUDITED` 合同被呈现层误标为已合入/已交付；
   - TaskGraphPane 的 `deliveryNote` 存在硬编码提示文案，脱离了权威规范 `terminal-delivery-closure.ts` 中基于 `publicDeliveryCopy` 的判定。
2. **矛盾面 2（中风险 · ACCEPT-P16-01）**：
   - `src/components/workspace-adapters.ts` 中的 `toExecutionStatus` 将 `AUDITED` 态映射为 `DONE`；经架构核准，该函数属于底层 Worker 编码/测试执行视角（worker-only），不可与端到端对外交付终态混淆，需补齐强规范约束。
3. **矛盾面 3（中风险 · ACCEPT-P16-02）**：
   - `src/routes/index.tsx` 中各处状态判断缺乏收口与统一语义出口。

本卡（TASK-P1.7）严格按照任务卡 DoD（P17-P1 ~ P17-P5）及 readonly 边界，完成交付投影一致性修证。

---

## 2. 修证落点与具体改动

### 2.1 P17-P1: 严格交付判定与排序辅助函数拆分

修改文件：`src/lib/contract-selection.ts`

- **拆分职责**：
  - 新增 `isPublicDeliveredLifecycle(state)`：严格判定函数，仅当 `state === "MERGED"` 时返回 `true`，`AUDITED` 及其他一切中间态严格返回 `false`。
  - 新增 `isAuditedOrBeyond(state)`：控制台默认选中优先级的排序辅助函数，判定 `state === "MERGED" || state === "AUDITED"`（rank 0）。保留原控制台刷新时不丢选中合同的体验，但明确标注其仅供排序，绝不作为交付判定。
  - 纠偏 `isDeliveredLifecycle(state)`：标记为 `@deprecated`，内部直接重定向至 `isPublicDeliveredLifecycle`，确保存量未直接重构的引用点不会发生 `AUDITED` 误判为已交付的回归。
  - 新增统一包装函数 `resolveDeliveryProjection(input)` 与 `resolveDeliveryNote(input)`：统一包装消费 `publicDeliveryCopy`，由单点输出权威交付文案与布尔标志。

### 2.2 P17-P2: UI 呈现层三处统一消费 `publicDeliveryCopy`

修改文件：`src/routes/index.tsx`

- **投射点 1（`handlePlaytestWithContract` L2014）**：
  - 改为使用 `resolveDeliveryProjection` 统一解析 `delivery_complete`；
  - 仅在确认交付完成时挂业务成品 Vite，否则挂真机试玩桩。
- **投射点 2（自动试玩加载回调 L2573）**：
  - 改为使用 `resolveDeliveryProjection` 统一解析 `delivery_complete`，消除原 `isDeliveredLifecycle` 带来的 `AUDITED` 误触发。
- **投射点 3（`TaskGraphPane` 横条提示 L3692）**：
  - 改用 `resolveDeliveryNote` 动态计算：
    - `AUDITED` 态：返回 `null`，严禁渲染交付横条；
    - `MERGED` 且 `archive_ok: true`：渲染「本合同已合入（已交付归档）... 归档在 .stagent/records/」；
    - `MERGED` 且 `archive_ok: false`：渲染降级文案「本合同已合入（归档未完成，尚未标交付完成）...」，绝不虚标归档成功；
    - `MERGED` 且 `archive_ok: undefined`：渲染保守文案「本合同已合入项目...」。

### 2.3 P17-P3: Worker-only 语义核准与收口

修改文件：`src/components/workspace-adapters.ts`

- 为 `toExecutionStatus` 增加严格的 JSDoc 注释与架构不变量声明：
  - 明确标注本函数为 Worker 施工执行视角专用映射（worker-only）；
  - `AUDITED` 映射为 `DONE` 仅代表当前轮次施工与门禁通过；
  - 严禁 UI 呈现层将其误用为端到端交付终态判定（Delivery Terminal）。

### 2.4 P17-P4: 负向测试覆盖与组件渲染断言

修改/新增测试文件：
- `tests/lib/contract-selection.test.ts`：
  - 覆盖 `isPublicDeliveredLifecycle` 对 `MERGED` 的严格判定与对 `AUDITED` 的负向拦截；
  - 覆盖 `isAuditedOrBeyond` 的排序辅助功能；
  - 覆盖 `resolveDeliveryProjection` 与 `resolveDeliveryNote` 在各状态分支下的输出。
- `tests/unit/task-graph-delivery-projection.test.ts`：
  - 借助 React DOM 测试工具验证 `TaskGraphPane` 组件真实渲染表现；
  - 断言 `AUDITED` 态下 `data-testid="task-graph-delivery-note"` 绝不出现在 DOM 中；
  - 断言 `MERGED` 态在不同 `archive_ok` 标志下的文本投影正确性与降级安全性；
  - 断言状态回滚（如退回 `REPAIRING`）时交付提示即时消除；
  - 断言 `toExecutionStatus` 的 worker 视角 `DONE` 与交付终态的严格隔离。

---

## 3. 测试与验证数据

本地在最新 main（`5c572f2`）上执行以下验证，全部通过：

1. **类型检查**：
   ```bash
   npm run typecheck
   # 输出：typecheck returncode: 0，无任何类型报错
   ```
2. **代码风格与规范**：
   ```bash
   npm run lint
   # 输出：lint returncode: 0，无任何 ESLint / Prettier 错误
   ```
3. **针对性单元与组件测试**：
   ```bash
   npm test tests/lib/contract-selection.test.ts
   # 12/12 passed (100%)

   npm test tests/unit/task-graph-delivery-projection.test.ts
   # 11/11 passed (100%)
   ```
4. **文档与治理检查**：
   ```bash
   npm run check:docs
   # 输出：0 error，治理规范保持合规
   ```

---

## 4. 边界与诚实声明

1. **审批与风险边界**：
   - 本次修证为纯 UI/Presentation 投影层语义纠偏，未修改底层 Lifecycle 状态机，未触碰只读合同 Schema 及 `terminal-delivery-closure.ts` 规范；
   - 本次修证绝不代表 P0 风险完全解除，亦不宣称端到端闭环已全场景无条件成立；
   - 前端当前尚未由 Daemon 端全面透传 `archive_ok` 字段，本修证采用保守的类型安全防御处理，未凭空构造虚假成功信号。
