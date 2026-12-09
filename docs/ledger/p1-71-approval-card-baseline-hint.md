# TASK-P1.71：F6 残余 Console 批准卡提示（零底线 + 非标准形状）专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fh  
> **基线 main**：`aeee34acec4cff493c59f483a21083eccfc56c60`（[#702](https://github.com/he18718143986-design/IDE/pull/702) / P-524）  
> **施工分支**：`feat/p1-71-approval-card-baseline-hint`  
> **口径红线**：**提示落地 ≠ F6 残余核销**；提示**不封 B3**；**B4 人工兜底有效性不确定**；**未实测**；不算独立验收；不升格独立证据；不读 `.stagent/`、不读取 / 拷贝 / 打印任何真实凭据值与名称。

## 1. 实现方式（已拍板）

| 项 | 落点 |
| --- | --- |
| 门禁文件 | `daemon/guard/baseline-gates.ts` **readonly**（不改、不抽共享、渲染端不 import） |
| 前端镜像 | `src/lib/baseline-gate-display.ts`：九 alias + 标准形状 `stagent check baseline-gate --id <alias>` + 纯判定 |
| 一致性测试 | `tests/unit/p1-71-baseline-gate-mirror-parity.test.ts`：测试侧 import `REQUIRED_BASELINE_GATES` / `baselineGateCommand` 与镜像逐项比对 |
| 批准卡 | `src/components/contract/ContractCard.tsx`：可批准且零底线 → 必显；非标准形状 → 逐条标注；`canApprove` / `onApprove` 零 diff 语义 |

## 2. 镜像常量字段子集

| 导出 | 语义 |
| --- | --- |
| `DISPLAY_BASELINE_GATE_ALIASES` | 与 `REQUIRED_BASELINE_GATES` 同序九 alias |
| `displayBaselineGateCommand(alias)` | 标准形状 `{ executable, args }` |
| `isDisplayBaselineGateAlias` / `isDisplayBaselineGateCommandShape` | 纯判定 |
| `isZeroBaselineCommands` | 无任何底线 alias |
| `listNonStandardBaselineCommands` | 底线 alias 且形状不符 |
| `ZERO_BASELINE_APPROVAL_HINT` / `nonStandardShapeHint` | 文案 |

未镜像：`category` / `title` / `item`（本卡提示不需要）。

## 3. 批准卡提示位置（施工后）

| 行为 | 位置 |
| --- | --- |
| 计算 `showZeroBaselineHint` / `nonStandardCommands` | `ContractCard.tsx`（`canApprove` 之后） |
| 非标准形状列表 | 验证命令 `<dd>` 下，`data-testid="baseline-nonstandard-hints"` |
| 零底线提示 | 批准按钮区上方，`data-testid="zero-baseline-approval-hint"`；仅 `canApprove === true` 时显示 |

## 4. 诚实边界（必须保留）

1. **不封 B3**：非底线命令任意形状不提示、不拦截；批准仍可走。  
2. **B4 不确定**：提示是可见性补偿，不宣称审阅者一定读到或一定据此拒绝。  
3. **未实测**：结论基于组件 / 一致性单测与直读，未经浏览器试玩 / Daemon 现场实测。  
4. **不核销 F6**：提示面落地后核销另评估；本卡不算独立验收。

## 5. 测试

| 文件 | 覆盖 |
| --- | --- |
| `tests/components/p1-71-contract-card-baseline-hint.test.tsx` | 零底线必显 / 底线合同不显 / 不可批准不显；非标准逐条 / 标准不标；提示下按钮与 `onApprove` 不变 |
| `tests/unit/p1-71-baseline-gate-mirror-parity.test.ts` | alias 集合、标准形状、判定函数与 `baseline-gates.ts` 逐项相等 |
| `tests/components/ContractCard.test.tsx` | readonly 回归（本卡不改） |

## 6. readonly 核对

`baseline-gates.ts` / `orchestrator.ts` / `server.ts` / `contract-routes.ts` / `evidence.schema.ts` / `contract.schema.ts` / `contract-state-projection.ts` / `routes/index.tsx` / `ContractCard.test.tsx` / 其他既有测试：**零 diff**（一致性测试仅 import 只读比对）。
