# TASK-P1.74：Stagent 交互全面审计复核与优化清单

> **性质**：评估型专项报告。只读直读，不施工；不改产品代码与测试；不核销任何挂账；不读 `.stagent/`；不读取 / 拷贝 / 打印任何真实凭据值与名称。处置选项**只列事实与倾向，不替 Tina 选定**。  
> **卡面**：`docs/specs/development-tasks-active.md` §3.4fk（开工时；完工后见 `development-tasks-completed.md` §3.4fk）  
> **基线 main**：`253cac1ccd20f7f05dedb0d598bd65e6d4c4a45d`（[#711](https://github.com/he18718143986-design/IDE/pull/711) / P-531）  
> **口径红线**：外部《Stagent 现行用户旅程审计》**只作底稿不作结论**；**规范目标 ≠ 已交付体验**；不算独立验收；不升格独立证据；第七次独立证据口径不变。

## 0. 底稿与分层方法

| 层 | 含义 | 本卡怎么用 |
| --- | --- | --- |
| **底稿** | 外部《Stagent 现行用户旅程审计》核心判断（主要构件已具备但未串成单页旅程；六条差距排序；§19 L-10 / §18 矩阵观察；三条建议与三阶段实施顺序） | 作核对清单，**不作结论** |
| **规范目标** | `docs/specs/supervisor.md` 第三部分 §13 / §16 / §18 / §19 + `docs/user-journey.md` | 记「应当怎样」；**禁止写成已接线体验** |
| **前端实态** | main tip 直读 `src/**` / `daemon/state/presentation-projector.ts` 等锚点 | 记「现在怎样」；只写源码事实 |

底稿三条建议（输入，非结论）：(1) 先把已有投影/构件消费到可感知主旅程；(2) 再收 Demo 反馈与任务图分散；(3) 元素级联动与认可/合入同页仪式后置。三阶段顺序同此。

## 1. 总判断（实读）

**维持底稿核心判断**：主要旅程构件（方案审阅、Demo 生成/确认入口、任务图、试玩认可、Evidence 合入、`JourneyStage` 投影算法与 Daemon 下发）**已具备**，但**尚未**按 `supervisor.md` §13.1 / §16.1 串成「一张页面、一条四幕进度、用户可见状态只消费 `JourneyStage`」的单页旅程。

**两层分开写死**：

| | 规范目标（≠ 已交付） | 前端实态（直读） |
| --- | --- | --- |
| 单页四幕 | §16.1 中栏顶常驻 ①方案→②施工→③试玩→④已合入；§16.2 / D8 前端只消费 Daemon 投影 | `journey_stage` **只存不渲染**（`index.tsx` L2676–2685）；全库无以 `journey_stage` 驱动 UI 的渲染消费 |
| 图表 | §3.2 / §14 业务图表流；V-07 三图由结构渲染 | **方案页主路径三图卡不出现**：前端 `SchemeDraft` 经 `schemeDraftFromMidpane` 生成时 `mermaid*` 三字段恒为空串（`scheme-draft.ts` L168 / L250–252），`MermaidCard` 遇空源 `return null`（`SchemeReviewPane.tsx` L270）；即便有源，`MermaidCard` 也**只展示源码文本**（L279–284，L283 明文「后续可接 Mermaid 渲染」）。`renderSchemeDiagrams` 已实现但只供 `PanoramaPane`（同样 `<pre>` 源码）；`package.json` **无** `mermaid` 依赖（续工修正，见 §9） |
| Demo | §3.4 Demo 在图表与决议下、主按钮上；可生成/确认/降级 | 方案页内嵌 iframe + 生成/确认/降级按钮**在**；独立 `DemoPreviewPane`（含「修改原型」）**已实现但未挂载**（仅 `index.tsx` L152 import，无 JSX 使用） |
| 验收矩阵 §18 | 接线并有测前不得 COMPLETED | **现行统计 `✅ 0` / `⏳ 39`**（`supervisor.md` L1786）——规范登记态，非本卡核销面 |
| §19 L-10 | 原文仍写「没有 `JourneyStage` 投影」（`supervisor.md` L1805） | **Daemon 投影已存在**（J.8 / `journey-stage.ts` / `presentation-projector.ts` L224–244）；落差主语已变为「前端未消费投影做 UI」——**§19 表文过时，本卡不改规范（readonly）** |

## 2. 六条差距逐项复核（DoD a + b）

排序列：底稿序 → 实读是否维持 → 规范锚点 → 前端锚点 → 处置选项与倾向（不选定）。

### G1 · 四幕进度未呈现（底稿 #1）

| 面 | 内容 |
| --- | --- |
| **规范目标** | §16.1 L1520–1528：中栏顶四步进度条；当前幕高亮；§16.2 L1533：按钮灰亮/右栏锁态/进度条一律以投影为准 |
| **前端实态** | `JOURNEY_STAGES` 枚举已在 `src/lib/state/journey-stage.ts` L16–22；Daemon `toStateChangedPayload` 下发 `journey_stage` / `journey_substate` / `journey_archived`（`presentation-projector.ts` L224–244）；前端 `onStateChanged` **注释「TASK-J.8：只存 Daemon 投影字段，本卡不改 UI」**（`index.tsx` L2676–2685）；`presentationByContract` 类型含三字段（L524–526）；**无**进度条组件、**无**读 `journey_stage` 的 JSX |
| **对底稿** | **维持**为首要差距；与 L-10 残余（投影有、UI 无）同指 |
| **处置选项** | 转施工卡（已立 **TASK-P1.75**） / 暂缓 / 不做 |
| **倾向（不选定）** | **转施工卡 · 走既有 P1.75**；不宜再并行另立同主题卡 |

### G2 · Mermaid 图形未渲染（底稿 #2 · 续工修正主语）

| 面 | 内容 |
| --- | --- |
| **规范目标** | §3.2 业务图表流；§18 V-07（⏳，`supervisor.md` L1752）三图由 `renderSchemeDiagrams` 从结构渲染 |
| **前端实态** | **数据面**：`renderSchemeDiagrams` 已实现（`src/lib/journey/render-scheme-diagrams.ts` L188），V-07 登记测试文件 `tests/unit/scheme-diagrams.test.ts` 存在；但其**唯一**产品调用方是 `src/lib/studio/panorama-projection.ts` L145 → `PanoramaPane`（挂在 `TaskGraphPane` L54），且以 `<pre>` 显示源码（`PanoramaPane.tsx` L406–412）。方案页主路径：`index.tsx` 只用 `schemeDraftFromMidpane`（L922 / L946）建 `SchemeDraft`，该函数把 `mermaidArchitecture` / `mermaidFlow` / `mermaidMindmap` 写成空串（`scheme-draft.ts` L168 注释、L250–252），Daemon 中栏投影亦声明「mermaid 三图不在此生成」（`scheme-midpane-projection.ts` L6）；`index.tsx` L1521 明文禁止 `rebuildSchemeFromCorpus` 作默认源（该函数仅 Daemon `compile-loop.ts` L1090 使用）。**呈现面**：`MermaidCard`（L269–286）空源即 `return null`（L270），非空时 `<pre>` 打源码（L279–284），调用点 L500–515；`package.json` 无 mermaid |
| **对底稿** | **维持差距、修正主语**：方案页主路径并非「展示 Mermaid 源码」，而是**三图卡整块不出现**；缺口 = 「方案页未接 `renderSchemeDiagrams` 数据」+「无图形渲染」两层。首轮报告「MermaidCard 只展示源码文本」只描述了组件能力，不是主路径体验 |
| **对既有 P1.76 的影响（事实）** | P1.76 卡面 writable 限 `MermaidCard` 及相关行段，readonly 含「方案数据字段定义」，明确排除「不改方案数据结构」；按现行卡面施工，`MermaidCard` 即便改为图形渲染，方案页主路径仍因空源 `return null` **看不到图**。是否把「给方案页喂 `renderSchemeDiagrams` 输出」纳入 P1.76，属卡面范围问题，本卡不改 P1.76（只读其卡面） |
| **处置选项** | (i) 修卡 P1.76：扩 writable 至方案页数据接线（不改字段定义，只填值），估算可能由 S 上调；(ii) 维持 P1.76 只做组件渲染 + 另立「方案页三图数据接线」卡，两卡串行；(iii) P1.76 改投 `PanoramaPane` 已有数据的位置先见效；(iv) 暂缓 / 不做 |
| **倾向（不选定）** | **倾向 (i) 修卡 P1.76 后再开工**——否则施工完成后主路径仍无可感知变化；次选 (ii)。排序仍维持 #2 |

### G3 · Demo 反馈环不完整（底稿 #3）

| 面 | 内容 |
| --- | --- |
| **规范目标** | §3.4 Demo 位置与 can_sign；§5.4.1 失败呈现；§16.1 方案幕含 Demo（可选） |
| **前端实态** | **在**：`SchemeReviewPane` 生成 Demo（L728–745）、内嵌 iframe（L644–658）、确认（L695–714）、失败重试/降级（L661–693）；路由侧 `handleGenerateSchemeDemo` / `handleConfirmSchemeDemo` 接线。**缺**：`DemoPreviewPane`（「修改原型」/「确认 Demo」完整条）**零挂载**；`viewport-routing.ts` 现行视口仅 `scheme` / `dispute`（`STUDIO_VIEWPORT_IDS = ["scheme"]` L9；旧 `demo`「原型试玩」等 legacy 值一律映射回 `scheme`，L16–20 / L51–56），无独立 Demo 视口 |
| **对底稿** | **部分维持**：生成→确认→降级闭环在方案页内存在；「改原型回流」专用面与独立 Demo 幕**未串上**；不宜写成「完全没有 Demo」 |
| **处置选项** | 转施工卡（挂载/合并 DemoPreviewPane 或增强内嵌反馈） / 暂缓（等四幕 UI 落点后再定） / 不做 |
| **倾向（不选定）** | **暂缓至 P1.75 幕次壳落地后再立卡**；先澄清「复活 DemoPreviewPane」vs「增强 scheme-demo-embed」二选一（本卡不选定） |

### G4 · 任务图分散（底稿 #4）

| 面 | 内容 |
| --- | --- |
| **规范目标** | §16.4 施工幕：步骤清单 +「正在做」一句话 + 自动推进，嵌在同一中栏旅程；§16.1 多合同同页项目地图条 |
| **前端实态** | 至少四处并列：`TaskGraphPane`（`index.tsx` `graphContent` ≈ L3968）；`FileTreeSpecsSection`（≈ L4338）；`ProjectMapPane` + `SystemMapPane` 同嵌 `SchemeReviewPane`（L440–452）。点亮/开工/核验仍经 TaskGraphPane 按钮面（与 §16.4「自动推进、按钮进技术细节」目标有落差，L-06 登记同源） |
| **对底稿** | **维持**「分散」事实；「分散」≠「无任务图」 |
| **处置选项** | 转施工卡（施工幕收口） / 暂缓 / 不做 |
| **倾向（不选定）** | **暂缓**：依赖四幕进度先把「② 施工」幕位立住（P1.75），再谈收口；不宜与 P1.75 抢同一壳层 |

### G5 · 元素级反馈不足（底稿 #5）

| 面 | 内容 |
| --- | --- |
| **规范目标** | §18 V-14（⏳）：点击中栏条目滚动并高亮对应右栏原话；无 evidence 不显示溯源入口；交互温度层「点击溯源双向联动」 |
| **前端实态** | **有**：`SchemeQuoteBacklinkBlock`（J.32b）——确认前「签字前对照 / 信任档」（`SchemeReviewPane` L773–776）。**无**：V-14 级中栏↔右栏点击深链（全库无 scheme-item → chat `scrollIntoView` 联动；`TaskGraphPanel` / Settings 的 `scrollIntoView` 属他域） |
| **对底稿** | **维持方向，收窄主语**：回链对照已有；元素级双向联动仍缺 |
| **处置选项** | 转施工卡（V-14） / 暂缓 / 不做 |
| **倾向（不选定）** | **暂缓 / 后置施工卡**；优先级低于 G1–G2，且 §18 仍全 ⏳、不借本卡改矩阵 |

### G6 · 认可 / 合入分离（底稿 #6）

| 面 | 内容 |
| --- | --- |
| **规范目标** | §16.7 试玩是对话式验收；合入条件 = 证据全绿 **且** 试玩条目确认（或显式「直接合入」记摘要）；§16.8 合入前摘要 + 已合入交付仪式卡 |
| **前端实态** | **认可**：`PlaytestAcceptBlock`「认可完成」→ `submitPlaytestEvidence`（组件 L204–214；可嵌 `SchemeReviewPane` L454–455）。**合入**：`EvidenceChecklist`「核准并合并至主分支」→ `mergeContract`（`EvidenceChecklist.tsx` L106–114；`index.tsx` ≈ L3577–3587）。两套 UI **物理分离**；未见按 `journey_stage===playtest|merged` 的同幕仪式编排 |
| **对底稿** | **维持**为旅程粘合缺口；分离本身部分符合「先认可再合入」门禁叙事，缺口是**未收进四幕主叙事** |
| **处置选项** | 转施工卡（试玩/已合入幕编排） / 暂缓 / 不做（保持两入口） |
| **倾向（不选定）** | **暂缓至四幕 UI 后**；倾向「编排进 ③试玩 / ④已合入」而非合并两个 API |

## 3. 底稿横切观察复核

| 底稿观察 | 实读 |
| --- | --- |
| §19 L-10 投影已存在但前端未消费 | **成立**（见 §1 / G1）；§19 表「没有投影」原文**过时**，属规范债，本卡不改 |
| §18 矩阵仍全 ⏳ | **成立**（L1740–1786，`✅ 0` / `⏳ 39`）。续工补：V-07 相关函数 `renderSchemeDiagrams` 与其登记测试文件已存在但未接到方案页，按「接线并有测前不得 COMPLETED」维持 ⏳ 有据；另 `supervisor.md` L1090「`renderSchemeDiagrams`（J.9b / V-07）未交付」字面已落后于源码（函数在、未接线），与 L-10 同属规范表文滞后，本卡不改规范 |
| §19 L-10 表文 | `supervisor.md` L1805「没有 `JourneyStage` 投影 / 前端自行组合」——投影已在 Daemon 下发；前端全库仅 `src/lib/ipc/frames.ts` L142 类型与 `index.tsx` L524 / L2677–2678 存取，无渲染消费（续工对 main 全量源码文本检索确认） |
| 用户旅程文档诚实口径 | `user-journey.md` L179–183「还没交付的能力」明文北极星等未交付——与「目标 ≠ 已交付」一致 |

## 4. 三阶段实施建议（对底稿：维持并微调 · 不选定）

| 阶段 | 底稿输入 | 实读后倾向（不选定） | 已有卡 / 建议 |
| --- | --- | --- | --- |
| **阶段 1** | 四幕进度 + Mermaid 图形 | **维持**为最先可感知主旅程缺口；两卡已立；**G2 须先解决 P1.76 范围（数据接线）否则阶段 1 对 G2 无可感知产出** | **P1.75**（G1）· **P1.76**（G2，倾向修卡后开工）；本卡不另立 |
| **阶段 2** | Demo 反馈环 + 任务图分散 | **维持顺序**；建议在阶段 1 幕次壳落地后点名 | 建议后续卡（未立）：Demo 反馈面澄清卡；施工幕任务图收口卡 |
| **阶段 3** | 元素级反馈 + 认可/合入同页仪式 | **维持后置**；依赖幕次与试玩/合入入口稳定 | 建议后续卡（未立）：V-14 深链；试玩/合入幕编排 |

**对底稿六条排序**：实读**维持** G1>G2>G3>G4>G5>G6；对 G3/G5 收窄主语，对 G2 修正主语（三图卡主路径不出现，缺口含数据接线），不改序。

## 5. 处置汇总表（DoD c · 只列不选定）

| ID | 转施工卡 | 暂缓 | 不做 | **倾向（不选定）** |
| --- | --- | --- | --- | --- |
| G1 四幕进度 | ✅ 已有 P1.75 | — | — | **走 P1.75** |
| G2 Mermaid 图形 | ✅ 已有 P1.76（范围不含数据接线）/ 修卡 / 另立接线卡 | 可 | 可 | **修卡 P1.76 后走 P1.76**（次选另立接线卡） |
| G3 Demo 反馈环 | 可新立 | ✅ 等幕次壳 | 可 | **暂缓后立卡** |
| G4 任务图分散 | 可新立 | ✅ 等施工幕位 | 可 | **暂缓后立卡** |
| G5 元素级反馈 | 可新立（V-14） | ✅ | 可 | **暂缓 / 后置** |
| G6 认可/合入编排 | 可新立 | ✅ | 可（保持双入口） | **暂缓后编排** |
| §19 L-10 表文过时 | 规范修订卡 | ✅ | — | **暂缓**（readonly；另点名） |
| §18 全 ⏳ | 按条接线销 ⏳ | ✅ 不在本卡 | — | **不在本评估核销/改矩阵** |

## 6. 明确排除与停工点核对

- 未改产品代码与测试；未核销任何挂账；未读 `.stagent/`；未读 / 拷 / 打印任何真实凭据值与名称。  
- 未把 `supervisor.md` / `user-journey.md` 目标写成已交付。  
- 未选定处置；未宣称独立验收；未升格独立证据。  
- 未命中「需改代码 / 需核销 / 需真凭据」停工点（评估结论均可在只读直读内给出）。  
- **ledger `README.md` 本卡未改**（评估期 readonly；无 Tina 另授权补记）。

## 7. 范围核对

| 面 | 结果 |
| --- | --- |
| writable | 本报告 + 台账五文件 + `development-tasks-completed.md` |
| readonly | `src/**` / `daemon/**` / `tests/**` / ledger README / 既有审计报告 / `supervisor.md` / `user-journey.md` —— **零 diff** |
| 并行 | TASK-P1.73（#710 施工中）· TASK-P1.75 / P1.76（仍 `NEW_TASK`，本卡不抢施工） |

## 8. 状态维持（回写同步口径）

合同 `MERGED`、第七次独立证据口径不变（`contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；不推翻 P-392、第六次仍是 P-427）；CI.2 Hold、活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED、R23 暂缓、Console 未立卡、J.53–J.62 关闭、#344 不动；层 3 / 报告 P2/P3 / 阶段 3/4、Baseline Gate 残余、G2 IPC 残余、F4/F5/F6 收窄后残余继续挂账；本线还有 TASK-P1.73（施工中·#710）与并行的 P1.75 / P1.76。

## 9. 续工复核修正（2026-12-10 · 同 P-532 · 同 PR #712）

续工会话按 Tina 指令对首轮报告逐项回读 main `253cac1c` 源码（只读；对 main 快照 `src/` / `daemon/` / `tests/` / `docs/` 做全文检索），结论：

| 项 | 首轮 | 续工实读 | 处理 |
| --- | --- | --- | --- |
| G1 / L-10 锚点 | 行号成立 | `index.tsx` L2676–2685 / L524–526、`journey-stage.ts` L16–22、`presentation-projector.ts` L224–244 逐条对上；补 L-10 原文行 `supervisor.md` L1805、`frames.ts` L142 | 维持 + 补锚 |
| **G2 前端实态** | 「`MermaidCard` 只展示源码文本」 | 方案页主路径 `mermaid*` 恒空 → `MermaidCard` `return null` → **三图卡不出现**；`renderSchemeDiagrams` 只供 `PanoramaPane` | **修正主语**；新增 P1.76 范围事实与处置选项 |
| G3 | `DemoPreviewPane` 仅 import 未挂载 | 全库仅 `index.tsx` L152 import；成立；补 `viewport-routing.ts` legacy `demo` 映射锚点 | 维持 + 补锚 |
| G4 | 四处并列 | `TaskGraphPane` L3968、`FileTreeSpecsSection` L4338、`ProjectMapPane` / `SystemMapPane` L440–452 成立 | 维持 |
| G5 | 回链在、V-14 深链无 | `SchemeQuoteBacklinkBlock` L775；`SchemeReviewPane` 无 `scrollIntoView`；V-14 登记测试 `tests/ui/scheme-evidence-deep-link.test.tsx` **不存在** | 维持 + 补事实 |
| G6 | 两入口物理分离 | `PlaytestAcceptBlock` L204–214「认可完成」、`EvidenceChecklist` L106–114「核准并合并至主分支」、`index.tsx` L3582 `mergeContract` 成立 | 维持 |
| §18 / L1090 | 全 ⏳ 成立 | 成立；补 L1090 表文滞后观察 | 维持 + 补观察（不改规范） |
| user-journey | L179–183 | 「还没交付的能力」段在 L179–181，成立 | 维持 |

**底稿口径**：本续工会话未再获外部《Stagent 现行用户旅程审计》全文，底稿各条以首轮报告 §0 摘录与卡面「开放问题默认」所列排序为准；与底稿原文的逐字对照未在本会话重做，如需须由主会话补发全文。实读结论不受影响（均为源码 / 规范直读事实）。

**红线不变**：不改产品代码与测试；不改 P1.75 / P1.76 卡面；不核销；不算独立验收；不升格独立证据；未读凭据；ledger README 未改。

## 10. 处置倾向拍板与 G1 / G2 收窄回写（2026-12-10 · P-537）

> **性质**：Tina 对本报告 §5 处置倾向逐项拍板后的**收窄回写**（按 P-529 先例：核销差距短语、残余继续挂账、**不整行核销**）。§0–§9 原文逐字保留不改；本节只追加。基线 main `81c2af82998e3b3bfb70a9fb541f41cc307a3ffe`（[#718](https://github.com/he18718143986-design/IDE/pull/718) / P-536）。ledger `README.md` 当场实读无「交互审计 / 四幕 / Mermaid / G1 / G2」对应行，本次**不新增行**：G1–G6 的挂账落点即本报告 §2 / §5，收窄回写同落本报告。

### 10.1 拍板结果（Tina · 本轮）

| ID | §5 倾向 | 拍板 | 落点 |
| --- | --- | --- | --- |
| G1 四幕进度 | 走 P1.75 | **核销收窄：采纳** | 本节 10.2 |
| G2 Mermaid 图形 | 修卡 P1.76 后走 P1.76 | **核销收窄：采纳** | 本节 10.2 |
| G3 Demo 反馈环 | 暂缓后立卡 | **立卡：采纳**（幕次壳已落地，阶段 2 条件成熟） | `TASK-P1.77`（`NEW_TASK`） |
| G4 任务图分散 | 暂缓后立卡 | **立卡：采纳** | `TASK-P1.78`（`NEW_TASK`） |
| G5 元素级反馈 | 暂缓 / 后置 | **暂缓：采纳**——优先级低于 G3 / G4；§18 仍全 ⏳，不借卡改矩阵 | 继续挂账 |
| G6 认可 / 合入编排 | 暂缓后编排 | **暂缓：采纳**——待 G3 / G4 落地后再立卡；倾向「编排进 ③试玩 / ④已合入」，不合并两个 API | 继续挂账 |
| §19 L-10 表文过时 | 规范修订卡（暂缓） | **立卡：采纳**——规范修订走独立 docs 卡，不与施工卡混；同卡顺带 L1090 | `TASK-P1.79`（`NEW_TASK`） |
| §18 全 ⏳ | 不在本评估改矩阵 | 维持 | 不动 |

### 10.2 G1 / G2 收窄前后对照

| ID | 收窄前（§2 / §5 原记） | 核销短语（本次） | 依据（已合入交付） | 残余（继续挂账） |
| --- | --- | --- | --- | --- |
| **G1** | 四幕进度未呈现（首要差距；`journey_stage` 只存不渲染） | 「四幕进度未呈现」 | `TASK-P1.75`：[#713](https://github.com/he18718143986-design/IDE/pull/713) squash `2caeeb2227f15f4580ad11b2afbe161bcb5a739d`；`JourneyFourActProgress` 消费已存 `journey_stage`，挂 `StudioViewportShell.tsx` L64–68 顶栏 | 四幕进度条已渲染，但「方案、Demo、施工、试玩同页连续呈现」的完整幕次编排未做（与 G3 / G4 / G6 同源） |
| **G2** | Mermaid 图形未渲染（方案页三图卡整块不出现；数据层 + 显示层两层缺口） | 「Mermaid 图形未渲染」 | `TASK-P1.76`：[#717](https://github.com/he18718143986-design/IDE/pull/717) squash `e1e283ae5f64255ff25ebb58ef1d1f6a8debb400`；`scheme-draft.ts` L250–267 三图经 `buildMermaid*` 由中栏投影生成，`MermaidCard` 动态导入 mermaid 渲染、失败回退源码 | 真实图形渲染路径无自动化覆盖（jsdom 缺 `getBBox` 走回退分支）、SVG 注入（`dangerouslySetInnerHTML` + mermaid `securityLevel: "strict"`）未实测、J22A-P1 L48 用例标题「mermaid 留空」与 L57–59 断言不一致留痕 |

**口径红线**：只核销上表两条差距短语，**G1 / G2 不整行核销**；不算独立验收；不升格独立证据；第七次独立证据口径不变。核销依据是「已交付并合入」，**不是**独立验收或浏览器实测。V-07 / J-01 等 §18 条目仍 ⏳，本节不改矩阵。另记事实（不改本节结论）：P1.76 按 Q2 (A) 采用同文件 `buildMermaid*`，**未**把 `renderSchemeDiagrams` 接到方案页——该函数现仍只供 `PanoramaPane`。

### 10.3 状态维持

合同 `MERGED`、第七次独立证据口径不变（`contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；不推翻 P-392、第六次仍是 P-427）；CI.2 Hold、活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED、R23 暂缓、Console 未立卡、J.53–J.62 关闭、#344 不动；层 3 缺口 / 报告 P2/P3 / 阶段 3/4 挂账维持；Baseline Gate 收窄后残余项与 G2 IPC 残余项继续挂账；F4 / F5 / F6 收窄后残余项继续挂账、不提前核销；G5 / G6 继续挂账；本报告 §0–§9 结论不变。

## 11. G3 / G4 收窄回写（2026-12-12 · P-549）

> **性质**：Tina 对本报告 G3 / G4 核销口径拍板后的**收窄回写**（按 §10 / P-537 G1 / G2 先例：核销差距短语、残余继续挂账、**不整行核销**）。§0–§10 原文逐字保留不改；本节只追加。基线 main `805093be4a5fe8d5e4a6b0e6261e997ac3111cca`（[#736](https://github.com/he18718143986-design/IDE/pull/736) / P-548）。

### 11.1 拍板结果（Tina · 本轮）

| ID | 拍板 | 落点 |
| --- | --- | --- |
| G3 Demo 反馈环 | **核销收窄：采纳**——只核销「Demo 区无回流入口」；不核销整个 G3 | 本节 11.2 |
| G4 任务图分散 | **核销收窄：采纳**——只核销「施工幕无任务图呈现」；不核销整个 G4 | 本节 11.2 |
| G5 / G6 | **维持暂缓不立卡** | 继续挂账 |

### 11.2 G3 / G4 收窄前后对照

| ID | 收窄前（§2 / §5 原记） | 核销短语（本次） | 依据（已合入交付） | 残余（继续挂账） |
| --- | --- | --- | --- | --- |
| **G3** | Demo 反馈环不完整（生成→确认→降级在方案页内存在；「改原型回流」专用面与独立 Demo 幕未串上） | 「Demo 区无回流入口」 | `TASK-P1.77`：[#726](https://github.com/he18718143986-design/IDE/pull/726) squash `1545aee1608fb6dd80144b26a712c3c3872398a0`；`SchemeReviewPane` 新增「修改原型」回流入口与白话引导 | 右栏聚焦 / 回流接口未实现（`onReviseDemo` 未接线至 `index.tsx`）；**日后右栏加聚焦/回流接口再评估接线** |
| **G4** | 任务图分散（至少四处并列；「分散」≠「无任务图」） | 「施工幕无任务图呈现」 | `TASK-P1.78`：[#727](https://github.com/he18718143986-design/IDE/pull/727) squash `75eb927bd20cf5a6fbc9a97f9e793b4963693d49`；A′ 方案 `graph` 插槽直呈任务图 + Q3 本地「查看方案」切换 | 施工幕顶栏「方案审阅」标签瑕疵等残余项继续挂账（中栏壳顶栏未分幕定制；见 `p1-78-construction-act-graph.md`） |

**口径红线**：只核销上表两条差距短语，**G3 / G4 不整行核销**；**核销 ≠ 交互审计缺口全清零**；G5 / G6 仍暂缓不立卡；不算独立验收；不升格独立证据；第七次独立证据口径不变。核销依据是「已交付并合入」，**不是**独立验收或浏览器实测。

### 11.3 状态维持

合同 `MERGED`、第七次独立证据口径不变（`contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；不推翻 P-392、第六次仍是 P-427）；CI.2 Hold、活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED、R23 暂缓、Console 未立卡、J.53–J.62 关闭、#344 不动；层 3 缺口 / 报告 P2/P3 / 阶段 3/4 挂账维持；Baseline Gate 收窄后残余项与 G2 IPC 残余项继续挂账；F4 / F5 / F6 收窄后残余项继续挂账、不提前核销；G5 / G6 继续挂账；本报告 §0–§10 结论不变。

