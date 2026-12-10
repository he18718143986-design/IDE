# TASK-P1.75：四幕旅程可视化——消费 `journey_stage` 渲染进度条专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fl → 完工后迁 `development-tasks-completed.md` §3.4fl  
> **基线 main**：`253cac1ccd20f7f05dedb0d598bd65e6d4c4a45d`（[#711](https://github.com/he18718143986-design/IDE/pull/711) / P-531）  
> **施工分支**：`cursor/p175-journey-four-act-9fa1`（head 施工 tip 见 git；台账 COMPLETED / `delivered` 待开 PR 后回填）  
> **口径红线**：**不改 Daemon 投影字段 / 算法**；**不改门禁语义**；**不核销任何挂账**；**不算独立验收**；不升格独立证据；不读 `.stagent/`、不读取 / 拷贝 / 打印任何真实凭据值与名称。

## 1. 开放问题选型（开工默认）

| 开放问题          | 选型                                                  | 理由                                                                                                                           |
| ----------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Q1 进度条落点     | **Studio 中栏壳顶栏**（`StudioViewportShell` header） | 对齐 `supervisor.md` §16.1「中栏顶部常驻四步进度条」；与既有 presentation message 同壳；不挤占工作台全局顶栏（项目/分支/模式） |
| Q2 `aborted` 呈现 | **不占四幕步进位**；旁挂「已放弃」标记；四幕均不高亮  | 规范四幕为方案/施工/试玩/已合入；`aborted` 为表外终态，不宜挤进步进                                                            |
| 子态文案粒度      | §16.2 表行白话（如「Demo 试看」「等你决定」）         | 与投影子态一一对应；非法/缺省子态不展示标签                                                                                    |

## 2. 实现落点

| 项           | 路径 / 行号（施工 tip）                                                                                      | 说明                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 四幕组件     | `src/components/studio/JourneyFourActProgress.tsx`                                                           | 只消费 `journey_stage` / `journey_substate` / `journey_archived`；`resolveJourneyActPresentation` 做缺省/非法降级，**不**调用 `projectJourneyStage`、不读 lifecycle/delivery |
| 中栏壳挂载   | `src/components/studio/StudioViewportShell.tsx`（props + header）                                            | 顶栏首行挂进度条；次行保留「方案审阅 / 质疑自查」                                                                                                                            |
| Console 接入 | `src/routes/index.tsx`：状态注释约 L517；`onStateChanged` 约 L2676–2685；`StudioViewportShell` 传入约 L4279– | 仅把已存投影字段传入 UI；Daemon 字段形状零改                                                                                                                                 |
| 组件测试     | `tests/components/p1-75-journey-four-act.test.tsx`                                                           | 幕次高亮 / 缺省 / 非法 / aborted / archived / 壳层挂载                                                                                                                       |

## 3. 行为摘要

- **四幕**：① 方案 → ② 施工 → ③ 试玩 → ④ 已合入；当前幕 `data-current="true"` / `data-state="current"`；已过 `past`；未到 `future`。
- **缺省投影**（`undefined` / `null` / `""`）：`data-degrade="missing"`，文案「旅程投影未就绪」，四幕均不高亮。
- **非法 stage**：`data-degrade="invalid"`，文案「旅程投影异常」，四幕均不高亮（禁止前端猜测）。
- **aborted**：`data-aborted="true"` + 「已放弃」徽章；四幕不高亮。
- **merged + journey_archived**：显示「已归档」小标记（只认 Daemon 布尔，不自算）。
- **本卡不做**：幕次点击回看路由、Daemon 投影改字段、门禁/Evidence/编排改动。

## 4. 诚实边界（必须保留）

1. **纯前端消费**：不从 lifecycle / delivery / presentation 重算幕次。
2. **未做浏览器整页试玩 / 现场 Daemon 注入**：结论基于组件单测与源码接线。
3. **不算独立验收**；不核销任何挂账；不升格独立证据。
4. **J.8 口子补 UI**：投影存盘逻辑仍属 J.8；本卡只补渲染。

## 5. 测试

| 命令                                                              | 结果（本机施工环境）                                                                                                                                                    |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx vitest run tests/components/p1-75-journey-four-act.test.tsx` | 14 passed                                                                                                                                                               |
| `npx tsc --noEmit`                                                | 0 错                                                                                                                                                                    |
| `npm run check:docs`                                              | error 0 / warn 351（基线 main `253cac1c` 为 349；+2 均为「TASK-P1.75 声明新建的文件已经存在」——新测试与本报告，完工回写时消解）                                         |
| `npx eslint`（改动 4 个源/测试文件）                              | 0 error；JourneyFourActProgress 2 条 react-refresh warning，与 index.tsx 既有同类                                                                                       |
| 本地全量比对（同沙箱顺序跑：先分支、后干净 main）                 | 分支 4099 例 / 5 失败；main 4085 例 / 5 失败；两侧失败为同 5 条 dirty / 写保护类沙箱存量用例（逐条一致）；**分支独有失败 0**；分支多 14 例（本卡新测试，全过），少 0 例 |

## 6. readonly 核对

| 路径                                                                                                | 预期                                     |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `daemon/**`                                                                                         | 零 diff                                  |
| `src/lib/state/journey-stage.ts`                                                                    | 零 diff（仅 import 常量/类型，不改算法） |
| `daemon/state/presentation-projector.ts`                                                            | 零 diff                                  |
| `src/lib/evidence.schema.ts` / `daemon/guard/baseline-gates.ts` / `daemon/pipeline/orchestrator.ts` | 零 diff                                  |
| `docs/specs/supervisor.md`                                                                          | 零 diff                                  |
