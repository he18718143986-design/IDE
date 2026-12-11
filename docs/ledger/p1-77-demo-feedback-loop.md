# TASK-P1.77：方案页 Demo「修改原型」回流专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fn（完工后迁 `development-tasks-completed.md`）  
> **基线 main**：`ddf2422731129d8e0e7600a10f50d377185393d5`（[#724](https://github.com/he18718143986-design/IDE/pull/724) / P-540）  
> **施工分支**：`wip/p1-77-demo-feedback-loop`（新开，基于基线 main）  
> **编号**：按 #710 / #713 / P1.76 先例，施工 PR **不改 changelog、版本头与台账**；changelog 条目由完工回写 docs PR 当场实读核号登记（Tina 口径 P-541 起、按出 PR 顺序；P-285 不改号）。  
> **口径红线**：不改 Daemon、Demo 生成 / 确认接口、确认谓词、Demo 门禁、视口、`demo_origin`；不核销任何挂账（G3 收窄另评）；**不算独立验收**、不升格独立证据；不读 `.stagent/`，不读取 / 拷贝 / 打印任何真实凭据值与名称；未做真实浏览器试玩、未动现场 Daemon。

## 1. 开放问题落定（Tina 拍板）

| 问题        | 落定                                                                                                                                                                                                          | 依据                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Q1 方向     | **(A) 增强现有 `scheme-demo-embed`**：Demo 区段加「修改原型」入口 + 可选回调 prop；iframe 维持现行写法（`src={props.demoUrl}` + `sandbox="allow-scripts"`）；`DemoPreviewPane` 保持零挂载、**不删文件、不改** | 卡面默认倾向；(B) 需动 `scheme-demo-embed` testid 与布局，碰 c18 / c22 风险高，收益不成比例，排除                          |
| Q2 自动聚焦 | **不自动聚焦**                                                                                                                                                                                                | 右栏 `AgentChatPane` 无聚焦接口（无 ref / autoFocus prop）且不在 writable 内，做聚焦即触停工点；改为在 Demo 区显示白话引导 |
| 语义        | 「回流生成新版本」= 点「修改原型」只回到右栏对话改方案，**本身不调 Daemon、不直接生成**；新版本仍由现有「重新生成 Demo」按钮生成，`demoStale` 过期提示不变                                                    | 与卡面 DoD (b)(c) 一致；如日后要自动触发生成，须先修卡                                                                     |

## 2. 实现落点（施工 tip 行号）

| 项                    | 路径 / 行号                                                                                  | 说明                                                                                                                                                                                                                                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 回调 prop             | `src/components/studio/SchemeReviewPane.tsx` L97–98（紧接原 L93–96 Demo 回调 props）         | 新增可选 `onReviseDemo?: (() => void) \| undefined`                                                                                                                                                                                                                                                                     |
| 回流入口              | 同文件 L798–822（插在原 L795 内嵌区段之后、原 L797 失败区段之前，属卡面 L780–881 Demo 区段） | 条件 `!frozen && props.demoUrl`；原生 `<details data-testid="scheme-demo-revise">`，`<summary data-testid="scheme-demo-revise-toggle">修改原型</summary>`，展开后显示 `scheme-demo-revise-guide`：「在右栏说想怎么改；方案改完后点「重新生成 Demo」生成新版本，再试玩确认。」；`onToggle` 仅在展开时回调 `onReviseDemo` |
| 不新建状态            | —                                                                                            | 展开 / 收起由原生 `<details>` 自管，组件不新增 `useState`（hook 区在限定行段之外）                                                                                                                                                                                                                                      |
| 路由接线              | `src/routes/index.tsx`                                                                       | **零 diff**：现有右栏没有可传入的回流能力（无聚焦接口），按「只传已有右栏能力、不新建状态机」不接线；prop 可选，缺省时入口仍给引导                                                                                                                                                                                      |
| `DemoPreviewPane.tsx` | —                                                                                            | 零 diff，仍零挂载（全库仅 `index.tsx` L152 import）                                                                                                                                                                                                                                                                     |
| 测试                  | `tests/components/p1-77-demo-feedback-loop.test.tsx`（新建，12 例）                          | 见 §4                                                                                                                                                                                                                                                                                                                   |

既有区段（内嵌 iframe、失败重试 / 显式降级、确认 / 过期提示、已确认、生成 / 重新生成）**一行未改**，`data-testid` 不变；确认谓词 `demoConfirmed` / `demoStale`（L504–517 附近，readonly）未改；方案页仍只有一个 iframe。

## 3. 停工点核对

| 停工点                          | 结果                                                            |
| ------------------------------- | --------------------------------------------------------------- |
| Q1 未拍板即写码                 | 未触发：Q1 / Q2 拍板后才建分支写码                              |
| 改 Daemon / Demo 生成或确认接口 | 未触发：`daemon/**` 与 `index.tsx` 零 diff                      |
| 改确认谓词或 Demo 门禁          | 未触发                                                          |
| 新增视口 / 改 `demo_origin`     | 未触发：`viewport-routing.ts`、`demo-origin.ts` 零 diff         |
| readonly 测试变红               | 未触发：c18 / c22 21/21 通过；全量比对见 §5                     |
| 动 readonly                     | 未触发：diff 仅 `SchemeReviewPane.tsx` 限定行段、新测试、本报告 |

## 4. 测试（12 例）

回流入口：夹具达 `demoReady`；无 Demo 地址不出现；冻结不出现；有地址时出现且默认收起、引导不可见；点击展开后引导可见、回调 `onReviseDemo` 一次且**不触发** `onGenerateDemo` / `onRetryDemo` / `onConfirmDemo`；收起不回调、未传回调不抛错。

既有闭环回归：内嵌 iframe `src` / `sandbox="allow-scripts"` 不变、全页仅 1 个 iframe、`demo-preview-pane` / `demo-revise` 不出现（单一 Demo 面）；就绪未确认可确认；过期提示与确认禁用不变、按钮文案「重新生成 Demo」；失败重试与显式降级不变；已确认提示不变；生成中禁用。

**测试局限**：jsdom 中点击 `<summary>` 会切换 `open` 属性但不派发 `toggle` 事件，测试中手动派发 `toggle` 验证回调；真实浏览器中的 `toggle` 派发未实测。

## 5. 验证

见施工 PR 正文（专项 / 回归 / typecheck / lint / prettier / check:docs 与同沙箱顺序全量比对明细）。

## 6. 口径

- 只补回流入口与引导，不交付自动生成；不核销 G3（收窄另评）；不算独立验收；不升格独立证据。
- 确认后右栏锁定属 L-05，不在本卡。
