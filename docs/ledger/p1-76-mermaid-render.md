# TASK-P1.76：MermaidCard 源码→图形渲染专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fm（完工后迁 completed）  
> **基线 main**：`253cac1ccd20f7f05dedb0d598bd65e6d4c4a45d`（[#711](https://github.com/he18718143986-design/IDE/pull/711) / P-531）  
> **施工分支**：`cursor/p176-mermaid-render-9fa1`  
> **口径红线**：**图形落地 ≠ 独立验收**；不改 Daemon / 门禁；不核销任何挂账；不升格独立证据；不读 `.stagent/`、不读取 / 拷贝 / 打印任何真实凭据值与名称。操作者由我执行。

## 1. 依赖选型（已拍板）

| 选项 | 体积 / 可桩性 | 结论 |
| --- | --- | --- |
| **mermaid 官方库 `^12.4.1`** | npm 包约 28 MB tarball / ~131 MB unpacked（含类型与多图种 chunk）；运行时入口 `mermaid.min.js` ~5.5 MB，ESM core ~55 KB + 按需 chunk；`vi.mock("mermaid")` 可完全桩住 | **选用**。与方案字段（flowchart / mindmap 源码）语义一致；动态 `import("mermaid")`；测试零真实渲染。 |
| 自绘 SVG / 轻量转换 | 需自解析 flowchart/mindmap；S 卡面易漏图种；与源码方言漂移 | 不选 |
| 仅用既有 cytoscape | 仓内已有，但不解析 mermaid 方言；需另写转换层 | 不选 |

**停工点核对**：依赖可评估（体积、动态加载、测试可桩），**未**触发「重型依赖无法评估」停工。未改规范。

## 2. 实现落点

| 项 | 位置 |
| --- | --- |
| `renderMermaidSvg` | `SchemeReviewPane.tsx` ~L276：动态 import + `initialize({ startOnLoad:false, securityLevel:"strict", theme:"neutral" })` + `render` |
| `MermaidCard` | 同文件 ~L309 export：loading → 图形（`*-diagram`）或失败回退源码（`*-fallback` + `*-source`） |
| 调用点 | 架构示意 / 主流程 / 脑图三处（~L600+），`testId` 不变 |
| 依赖 | `package.json` / `package-lock.json` 增加 `mermaid@^12.4.1` |

失败路径：catch / 空 SVG → 明示「图表渲染失败，已回退源码展示（…）」并保留 `<pre>` 源码；**不得空白静默**。

## 3. 测试

| 文件 | 覆盖 |
| --- | --- |
| `tests/components/p1-76-mermaid-card.test.tsx` | P176-A 成功渲染出 diagram、源码非主视图；P176-B 失败回退 + 错误文案；空 SVG 降级；空源码不渲染 |
| 桩 | `vi.mock("mermaid")`；不跑真实布局引擎 |

本地：`npx vitest run tests/components/p1-76-mermaid-card.test.tsx` 4/4；`npx tsc --noEmit` 0；相关 UI 回归 `scheme-review-pane` / `task-c22-confirm-wiring` / `journey-handoff` 34/34。

## 4. readonly 核对

`daemon/**` / `baseline-gates.ts` / `orchestrator.ts` / `evidence.schema.ts` / `src/routes/index.tsx` / 方案字段定义 / P1.74·P1.75 卡面：**零 diff**。

## 5. 诚实边界

1. **不算独立验收**；浏览器真机视觉未实测。  
2. **不核销**任何挂账；不改门禁语义、不动 Daemon。  
3. mermaid 包体较大，靠动态 import 与测试桩隔离；若后续要砍体积可另卡评估「按图种分包 / 自绘」。
