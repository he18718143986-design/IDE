# TASK-P1.37 · 任务图页签日常打不开修证（施工专项报告）

> 状态：已交付（`COMPLETED`，完工回写 P-441）。卡面 [`development-tasks-completed.md` §3.4dz](../specs/development-tasks-completed.md#task-p1.37)（立卡 P-439 / [#585](https://github.com/he18718143986-design/IDE/pull/585)）。施工基线 official main `f0c787d19f147d5ede7b062b699933b0a6019e71`（P-439 squash，父 `f6fe3aed`）。操作者：由我执行。
>
> **交付锚点（P-441 完工回写补记）**：施工 PR [#587](https://github.com/he18718143986-design/IDE/pull/587)（head `cd8b2e9bc176013aab7651d1a61f0c3f83e69181`）squash **`93f017cf5ebc14564bbb300024fa826fc52da620`** 于 2026-12-04 23:08:50（香港时间，UTC+8） 合入 main，卡状态 `COMPLETED`。CI：必需面 12 项全绿（三平台 Lint / Typecheck + Ubuntu / macOS Unit + Detect / Docs / Knowledge / Perf 均 SUCCESS，macOS 当场跑完无排队无重跑）；Cursor Bugbot neutral——**Bugbot 未运行、无审查结论**（检查输出为 "Bugbot failed to run"，Request ID `39596043-f0e3-436a-a9c7-cc1a0d049925`，工具自身故障；施工阶段汇报曾写「本次有运行」，经直读检查输出更正），按先例不挡合并，不视为审查通过，未补跑；`mergeable_state=unstable` 仅由非必需 Windows Unit 存量失败导致——PR 作业 job 145131604133 共 25 例失败，与 main `f0c787d1` 同名作业 job 145102258776 的 26 例按「文件 › 用例全名」逐条比对 0 新增、PR 失败集合为基线子集（main 多出 1 条 `pre-merge-fingerprint-fallback` 计时抖动），本卡新增测试文件 Windows 全过（8/8），按先例不挡。
>
> **诚实口径**：本报告只记录本卡的直读、定性、处置与测试证据；不宣称产品验收或端到端闭环已稳定，P0 风险未宣称解除，五项事实边界保留。未做本会话 UI 实机试玩（不触碰试玩目录、Daemon、`.stagent/`），可见性结论来自源码直读与 jsdom 单测。施工 PR 已合入（#587），完工回写 P-441 另出 docs PR。

## §1 直读与定性（P137-P1，main `f0c787d1`）

任务图日常不可达是**设计如此**（C.10c 图谱单入口 + C.18 方案工作台单页），不是路由未挂载或入口条件不满足：

| # | 链路 | 代码路径与行号（直读） | 结论 |
|---|---|---|---|
| ① | 独立图谱页签注册 | `src/components/WorkspaceLayout.tsx` L35-36 `GRAPH_TAB_ID = "system:task-graph"`，标 `@deprecated C.10c`；`src/` 内仅 L36 定义、L445 排除出文件编辑器、L461 `isGraph` 判定三处引用，**无代码把它推入 `tabs`** | L681 `isGraph ? graphPane` 分支日常走不到 |
| ② | 图谱内容插槽 | `WorkspaceLayout.tsx` L91-92 `graphContent` 标 `@deprecated` | 仍接收，日常不渲染 |
| ③ | 左栏图谱入口 | `WorkspaceLayout.tsx` L278-282 以 `void props.onOpenStudioGraph` / `void props.studioGraphActive` 吞掉（ActivityBar 不再单独挂图谱图标） | 日常 UI 无入口 |
| ④ | 合同操作台图谱视口 | `src/components/studio/viewport-routing.ts` L9 `STUDIO_VIEWPORT_IDS = ["scheme"]`，`"graph"` 只在 L14-16 Legacy 类型；`resolveActiveViewport`（L35-50）除 `dispute` 外一律落 `scheme`；`StudioViewportShell.tsx` L33-40 只渲染 `dispute` 或 `scheme ?? contract ?? demo`，不渲染 `graph` 插槽 | C.18 收敛为单页 |
| ⑤ | 程序化设 `"graph"` | `src/routes/index.tsx` L2466（生成任务图后）、L3897-3899（`onOpenStudioGraph`） | 当前外壳下等同方案审阅页 |

**与 P1.34 / P1.35 的关系**：P1.34 把 SDK 交付说明 `deliveryNote` 只注入 `TaskGraphPane`（施工前 `index.tsx` L3936-3947，本卡未改）；P1.35 已批准偏离把「重新归档」入口放到方案工作台 `middleBanner` 首位，并在 `archive_ok === false` 时顺带展示交付说明。因此施工前 `archive_ok === true`（已交付归档）与缺失（无法确认）两态下，交付说明日常完全不可见——与 ledger L143 挂账描述一致，属实。

行号复核：施工时逐处复核，与卡面一致，无出入。

## §2 处置（P137-P2，Q1～Q4 全默认）

- **Q1**：不恢复图谱页签 / 视口；把交付说明迁到方案工作台中栏 `middleBanner`。
- **Q3 互斥**：`archive_ok === false` 仍由 P1.35 补偿横幅展示交付说明；新展示只在补偿横幅不显示时出现。三种状态下用户在方案工作台都能看到、且只看到一次交付说明：

| `archive_ok` | 施工前方案工作台 | 施工后方案工作台 |
|---|---|---|
| `true` | 不可见 | 新只读状态条：「本合同已合入（已交付归档）……」（SDK 原文） |
| 缺失 | 不可见 | 新只读状态条：「本合同已合入项目……」（SDK 原文，不误报已交付） |
| `false` | 补偿横幅内显示 | 不变（补偿横幅内显示，新状态条不出现） |
| 非 MERGED | 不显示 | 不显示 |

- **Q4**：`TaskGraphPane` 的 `deliveryNote` 传参原样保留（兼容旧会话 / 程序化入口）。
- **Q2**：文案原样取 SDK，不改 SDK（见 §5 挂账）。

## §3 实现（writable 内）

- `src/routes/index.tsx`（+41 / −0，纯新增）：
  - L312 `consoleSchemeDeliveryNote(contract, archiveOk)`：非 MERGED 返回 `null`；`consoleArchiveCompensationVisible` 为真（补偿横幅在显示）返回 `null`；否则返回 `projectContractState(consoleDeliverySource(contract, archiveOk)).ui_copy.deliveryNote ?? null`。只复用 P1.34 / P1.35 既有导出函数，不改它们。
  - L327 `SchemeDeliveryNoteBanner`：只读 `role="status"` 状态条，`data-testid="scheme-delivery-note"`，无按钮。
  - L4081-4089 挂载点：`middleBanner` 内 `<ArchiveCompensationBanner`（L4057）之后、`<CompilerStatusBanner`（L4090）之前；判据输入与补偿横幅同源（`selected` + `resolveConsoleArchiveOk(selectedId, presentationByContract)`）。
- 未改：`consoleDeliverySource`、`resolveConsoleArchiveOk`、`consoleArchiveCompensationVisible`、`ArchiveCompensationBanner`、`handleArchiveCompensation`、`presentationByContract` 写入路径、`TaskGraphPane`（L3968 起）全部传参。

## §4 测试证据（P137-P3）

- 新增 `tests/ui/p1-37-scheme-delivery-note.test.tsx`：8/8 通过——`true` 显示已交付归档 SDK 原文；缺失显示已合入项目 SDK 原文且不含「已交付归档」；`false` 返回 `null` 且补偿横幅可见（互斥）；非 MERGED（AUDITED / PROPOSED / ABORTED / 空 / 缺失）与无合同不显示；三态「恰好一处可见」；渲染为只读状态条无按钮；接线顺序（补偿横幅 → 交付说明 → CompilerStatusBanner）、`TaskGraphPane` 传参未改为新判据；helper 只取 SDK `ui_copy.deliveryNote`、不在控制台拼写文案。
- 卡面回归 7 份原样通过（零 diff）：`p1-34-console-archive-ok-delivery`（7）、`p1-35-console-archive-compensation`（5）、`index-route`（6）、`studio-lens-shell`、`task-graph-illumination`、`task-graph-delivery-projection`、`contract-state-projection`；连同新测试 8 文件 75/75。
- 全量同机比对（Linux 沙箱，两边 lockfile 一致、各自 `npm ci` 后顺序全量运行，本轮重跑不采信旧证据）：main `f0c787d1` 3860 用例 / 3815 passed / 10 failed / 35 skipped vs 施工分支 `cd8b2e9b` 3868 / 3824 passed / 9 failed / 35 skipped；**新增失败 0**；9 条共同失败为沙箱环境基线（git 脏仓 / 写保护 / 依赖软链计时类）；main 多出的 1 条为 `app-preview-runner` `timeoutMs:3000` 计时抖动、分支通过；新增 8 条 P1.37 用例 8/8 通过。（P-441 完工回写更正：施工 PR 合入时此行误留未替换的占位符 `FULL_RUN_PLACEHOLDER`，现以实测数字替换。）
- typecheck 0 error；lint 0 error / 23 warning（main `f0c787d1` 为 0 error / 22 warning，新增 1 条 `react-refresh/only-export-components`）；prettier 通过。
- **测试边界如实标注**：可见性由 jsdom 单测（纯函数 + 组件渲染）与源码接线断言锁定；未在整页 `index.tsx` 渲染中注入 `STATE_CHANGED.archive_ok` 端到端断言状态条出现（卡外 `index-route` 桩不改，避开停工点 3）；未做真机 UI 试玩。

## §5 偏离与挂账

1. **「下方施工图」文案失配（Q2，挂账）**：SDK `projectDeliveryNote`（`src/lib/state/contract-state-projection.ts` L212 / L216 / L218）三种文案都写「下方施工图是合入前的核销快照」，指代日常不可达的任务图；迁到方案工作台后无所指。按 Q2 默认不改 SDK，原样展示，转 ledger 挂账；如需改文案须修卡放开 SDK 三行字符串。
2. **任务图内其他按钮日常不可达（范围外观察，只记录）**：`TaskGraphPane` 上「确认原型并实施」`onConfirmPrototype`（L3981）、「开工 / 核验节点」`onStartNode` / `onVerifyNode`（L3985 / L3988）、「运行 Worker」`onRunWorker`（L3992）、「接受 / 重扫基线」`onAcceptBaseline` / `onRescanBaseline`（L4032 / L4035）随任务图一同日常不可达；是否另有可达入口本卡未核实，按排除边界不处理，转 ledger 挂账。
3. lint：`src/routes/index.tsx` 新增 1 条 `react-refresh/only-export-components` warning（导出组件与纯函数，与 P1.34 / P1.35 既有导出同类），0 error。
4. 施工过程中临时工作环境被重置一次，未推送的本地改动丢失后按同一内容重建（远端未受影响）；全量比对在重建后重跑。
5. 无其他偏离；四个停工点均未触发。

## §6 边界声明

交付判定语义（`archive_ok` / `delivery_complete` / `merged_ok` 取值与 lifecycle 判定）、`daemon/server.ts`、SDK（含文案）、导航面（`WorkspaceLayout` / `StudioViewportShell` / `viewport-routing` / ActivityBar）、`TaskGraphPane` 及其传参、P1.34 / P1.35 透传与补偿逻辑均未改；22 条 readonly 零 diff、卡外测试零 diff；不恢复页签可达性；五项事实边界保留，**P0 风险未宣称解除**。本报告不是合并批准。

## §7 完工回写补记（P-441）

- 代码审查：施工 PR #587 的 Cursor Bugbot **未运行**（"Bugbot failed to run"，Request ID `39596043-f0e3-436a-a9c7-cc1a0d049925`），**无审查结论**；不视为审查通过，未补跑。
- 挂账维持不立卡：「下方施工图」文案失配（Q2）、任务图内按钮日常不可达（只记录）。
