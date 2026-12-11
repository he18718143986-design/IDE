# TASK-P1.78：施工幕任务图收口——四处并列面收进「② 施工」幕位专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fo（L2869–3007，`status: NEW_TASK` L2900）→ 完工后迁 `development-tasks-completed.md` §3.4fo
> **基线 main**：`ddf2422731129d8e0e7600a10f50d377185393d5`（[#724](https://github.com/he18718143986-design/IDE/pull/724) / P-540）；卡面立卡基线 `81c2af82` 与本基线之间三可写文件零差异，卡面行号有效
> **施工分支**：`wip/p1-78-construction-act`
> **口径红线**：不改 Daemon；不改门禁语义；不做 L-06 自动推进；不做 G6 编排；不核销任何挂账（G4 收窄另评）；不算独立验收；不升格独立证据；不读 `.stagent/`、不读取 / 拷贝 / 打印任何真实凭据值与名称。

## 1. 开放问题拍板（Tina · 开工前）

| 问题                     | 拍板                                                                                                                                     | 理由 / 代价                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1 收口形态              | **A′**：施工幕激活 `StudioViewportShell` `graph` 插槽，中栏直呈 `TaskGraphPane`；`ProjectMapPane` / `SystemMapPane` **原位保留**在方案页 | 卡面默认 A 的「地图随幕位迁入」会令只读测试变红（`tests/ui/project-map-pane.test.tsx` L155–171 断言地图嵌在 `SchemeReviewPane`；`tests/ui/system-map-pane.test.tsx` 经 `SchemeReviewPane` 断言 `system-map-*`），且与 `SchemeReviewPane.tsx` L587 L.18 注释 / `supervisor.md`（只读）冲突，属停工点。A″（修卡改顶栏标签）、B（只做入口聚合）排除 |
| Q2 `graphContent` 旧 Tab | **保留**                                                                                                                                 | `WorkspaceLayout` 只读、C.16 单门不动；`index.tsx` L3963–4049 零 diff                                                                                                                                                                                                                                                                            |
| Q3 施工幕内回看方案      | **允许**：内容区内组件本地「查看方案」切换，默认任务图                                                                                   | 非视口 ID、非 ActivityBar Tab、无 `role="tab"`；不建状态机、不动 `activeViewport`、`JourneyFourActProgress` 零 diff                                                                                                                                                                                                                              |
| 已知体验瑕疵             | **接受并挂账**                                                                                                                           | 施工幕显示任务图时顶栏仍写「方案审阅」（L80–81 在只读顶栏 L58–92）、`data-active-viewport` 仍为 `scheme`（L55 不在可写行段）；不为此修卡，日后统一修顶栏标签可另立小卡                                                                                                                                                                           |

## 2. 限定放开留痕（越出限定行段 1 行）

- **位置**：`src/components/studio/StudioViewportShell.tsx` **L1**（卡面可写行段仅 props L22–36、内容区 L43–49 / L94–110）。
- **改动前**：`import type { ReactNode } from "react";`
- **改动后**：`import { useEffect, useState, type ReactNode } from "react";`
- **理由**：Q3 拍板的「组件本地 state」必须导入 `useState` / `useEffect`；模块顶层无其他可写位置可放导入。
- **处置**：施工中命中即推 WIP（`0d0fed7b`）停工报审；Tina 拍板**选 1——仅限此一行**纳入本卡 writable，按 P-522 `p0-4` 先例拍板留痕（与 J22A-P1 L57–59 限定改写同型处置），**不出修卡 docs PR**；除 L1 外其余行段仍按卡面。无状态替代（`<details>` + `peer-open:`）因双挂载致 `SystemMapPane` 多发请求、jsdom 验不了默认可见性、偏离 Q3 口径而排除。

## 3. 实现落点（施工 tip 行号）

| 项                   | 路径 / 行号                                                           | 说明                                                                                                                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 导入                 | `StudioViewportShell.tsx` L1                                          | 见 §2                                                                                                                                                                                                                                                                  |
| graph 插槽注释       | `StudioViewportShell.tsx` L33–37（原 L33）                            | 仅注释；prop 早已声明                                                                                                                                                                                                                                                  |
| 施工幕判定与优先级   | `StudioViewportShell.tsx` L47–54（插入于原 L43 前）                   | `isConstructionAct = !isDispute && journeyStage === "construction" && graph 非 undefined/null/false`；只认 Daemon 已存精确值，缺省 / 非法 / 大小写不符一律不进施工幕                                                                                                   |
| 本地切换             | `StudioViewportShell.tsx` L55–60                                      | `useState(false)` 默认任务图；`useEffect` 离开施工幕即复位；不调 `onViewportChange`                                                                                                                                                                                    |
| 主内容链             | `StudioViewportShell.tsx` L62–70（原 L43–49）                         | dispute → 施工幕且有 graph（未切回看）→ 现行 scheme → contract → demo → 占位                                                                                                                                                                                           |
| 内容区 testid / aria | `StudioViewportShell.tsx` L120–132（原 L100–108）                     | 施工幕显示任务图时 `studio-viewport-panel-construction` / aria-label「施工」；其余原样                                                                                                                                                                                 |
| 入口行               | `StudioViewportShell.tsx` L136–155（原 L110 后插入）                  | 仅施工幕：`studio-construction-entry`；提示 `studio-construction-hint`「② 施工：任务图为主视图。项目地图与系统地图在方案页，规范与资产在左栏。」；按钮 `studio-construction-toggle`（`type="button"`、`aria-pressed`、文案「查看方案 / 回到任务图」，无 `role="tab"`） |
| Console 接线         | `src/routes/index.tsx` L4296–4390（插入于 shell props 段原 L4295 后） | `graph={<TaskGraphPane …/>}`                                                                                                                                                                                                                                           |

**JSX 复制取舍**：shell 的 `graph` 插槽内容为 `graphContent`（L3968–4049）`TaskGraphPane` JSX 的原样复制，props 与回调逐字一致——点亮 / 开工 / 核验语义不变。未提常量是因为提常量需改限定行段外代码；`WorkspaceLayout.tsx` L652–683 中栏 `isStudio` / `isGraph` 二选一渲染，两份不会同时挂载。代价：同一段代码两份，日后改 `TaskGraphPane` 接线须两处同步。

**零 diff 核对**：`SchemeReviewPane.tsx`、`JourneyFourActProgress.tsx`、`journey-stage.ts`、`TaskGraphPane.tsx`、`TaskGraphPanel.tsx`、`FileTreeSpecsSection.tsx`、`ProjectMapPane.tsx`、`SystemMapPane.tsx`、`WorkspaceLayout.tsx`、`viewport-routing.ts`、`daemon/**`、`supervisor.md`、全部既有测试；`StudioViewportShell.tsx` 顶栏 L58–92（施工 tip L79–113）零改动。

## 4. 测试

- **新测试** `tests/components/p1-78-construction-act.test.tsx` **8 例**：P178-A 施工幕呈任务图与提示文案；P178-B 非施工幕（scheme / demo / merged）不变；缺省 / 非法 / 大小写不符 stage（`undefined` / `null` / `""` / `CONSTRUCTION` / `EXECUTING` / `bogus`）降级；施工幕未传 graph 回退；dispute 优先；Q3 切换往返且不调 `onViewportChange`；离幕复位；P178-C `STUDIO_VIEWPORT_IDS` 仍 `["scheme"]`、无 `role="tab"`、四幕条标施工幕、`data-active-viewport` 保持 `scheme`（瑕疵挂账的现状断言）。
- **卡面 p178-regress + 卡面点名只读测试**：11 文件 74/74 通过（新测试 8 + `p1-75-journey-four-act`、`studio-viewport-switching`、`task-c18-scheme-single-pane`、`system-map-pane`、`project-map-pane`、`task-c16-single-door`、`left-boss-path`、`scheme-review-playtest`、`task-graph-illumination`、`studio-lens-shell`）。
- `npx tsc --noEmit` 通过；ESLint 0 error，改动两产品文件 9 条 warning 与干净 main 逐条相同；Prettier 通过。
- jsdom 局限：未做浏览器整页试玩 / 现场 Daemon 注入；结论基于组件单测与源码接线。

## 5. 全量比对

> **最终口径**：本节为同一沙箱顺序全量数据（2026-12-11，分支先、干净 main 后，不并行，期间无其他重任务）。PR #727 描述中基线 `ddf24227` 的旧沙箱比对仅作参考。

- **分支**：`762a3707b2c4bd3381c0b8cec71c2486c0a1297f`（`12b4ca28` 合入 main `e8ed6a31` 后），12:40:02–13:02:35Z
- **干净 main**：`e8ed6a31eec5805aec1f956834ab43bf492717c5`（#725 / P-541），13:02:35–13:30:50Z
- 命令：`CI=true npx vitest run --reporter=json`

|      | 文件 | 用例 | 通过 | 失败 | 跳过 |
| ---- | ---- | ---- | ---- | ---- | ---- |
| 分支 | 436  | 4129 | 4076 | 18   | 35   |
| main | 435  | 4121 | 4045 | 41   | 35   |

- **用例增减**：分支多出 8 例，均为 `tests/components/p1-78-construction-act.test.tsx`，全过；无用例消失。
- **共同失败 17 项**（存量 / 计时 / 超时类）：`approve-acknowledge-dirty`、`baseline-c14`、`baseline-c14d`、`write-protection`、`task-h6-dirty-guidance`；`arch-graph` 冷启动、`pre-merge-fingerprint-fallback` 性能门禁③、`p1-66-model-gateway-child-host`、`app-preview-runner` 外来监听；`openhands-sandbox` 记实不记名 ×2、`merge-decision-d4` ×3（REPLAY、REPLAY 冲突、Bearer）、`p1-69` DA-2、`e2e/happy-path`、`partner-readonly` 既有文件不许改。
- **main 独有失败 24 项**：几乎都是约 120s 的超时（`p0-4`、`p1-57`、`p1-58`、`p1-63` ×3、`p1-69` ×2、`contract-api` ×2、`chaos-concurrency`、`merge-decision-d4` ×3、`partner-readonly` ×2、`task-c15b`、`j62`、`create-empty-project-api` 等），另有 `RadarGraph.perf`、`arch-graph-benchmark`、`watcher-invalidation`、`multi-worktree-cross-talk` 收紧点 1。这些在分支轮都通过，属 main 那一轮负载更重的环境噪声。
- **分支独有失败 1 项**：`tests/e2e/golden-slice.test.ts` L348（预算 180s）。分支 195.8s 超时，main 165.4s 通过；属计时门禁形态，非断言失败。
- **P1.76 先例单核交替取证**（`taskset -c 0`，分支 / main 交替 5 轮，仅跑该用例）：

| 轮次 | 分支       | main       |
| ---- | ---------- | ---------- |
| r1   | 通过 78.6s | 通过 70.3s |
| r2   | 通过 73.0s | 通过 78.6s |
| r3   | 通过 64.1s | 通过 55.4s |
| r4   | 通过 54.0s | 通过 61.5s |
| r5   | 通过 50.3s | 通过 51.0s |

两边各 5/5 通过，区间重叠（分支 50.3–78.6s、main 51.0–78.6s），远低于 180s 预算。同一 head 在 CI 三平台也都通过（run `48777005527`：Ubuntu 74.7s、macOS 72.3s、Windows 106.9s）。判为满并发负载抖动，登记为环境抖动。**交替取证后分支独有失败为 0**。

- **CI 存量记录**（run `48777005527`）：attempt 1 macOS `merge-decision-d4` REPLAY 超时（128s），attempt 2 归零；Windows Unit（continue-on-error）`openhands-sandbox` L755 两次超时（64.4s / 61.9s，预算 60s），按存量照记（Tina 拍板）。

## 6. 诚实边界

1. 纯前端壳层呈现；施工幕判定只消费 Daemon 已存 `journey_stage`，不重算。
2. 不算独立验收；不核销任何挂账（G4 收窄另评）；不升格独立证据。
3. 顶栏「方案审阅」标签 / `data-active-viewport` 瑕疵已登记挂账，本卡不处理。
4. `FileTreeSpecsSection` 留左栏，施工幕内仅文字指引，未加跳转。
