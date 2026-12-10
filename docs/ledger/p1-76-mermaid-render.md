# TASK-P1.76：方案页三图数据接线 + Mermaid 图形渲染专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fm（完工后迁 `development-tasks-completed.md`）  
> **基线 main**：`a11fad9b3cfbfe5d778460567456804516dab050`（[#716](https://github.com/he18718143986-design/IDE/pull/716) / P-535）  
> **施工分支**：`cursor/p176-mermaid-wire-a11f`（新开，基于基线 main）；旧分支 `cursor/p176-mermaid-render-9fa1`（`4550c27e`）**保留不删**，只取其 `MermaidCard` 渲染部分，**不带**其提前迁 completed 的回写。  
> **编号**：施工期卡面修订标 **P-536**（随本施工 PR）；按 #710 / #713 先例施工 PR **不改 changelog、版本头**，changelog 条目由完工回写 docs PR 当场核号登记。  
> **口径红线**：不改 Daemon 中栏投影 / `SchemeMidpaneView` 字段 / 门禁语义；`buildMermaid*`（`scheme-draft.ts` L386–424 区段）**只调用不改**；不核销任何挂账；**不算独立验收**、不升格独立证据；不读 `.stagent/`，不读取 / 拷贝 / 打印任何真实凭据值与名称；未做浏览器整页试玩、未动现场 Daemon。

## 1. 开放问题落定

| 问题        | 落定                                                                                   | 依据                                                                                             |
| ----------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Q1 渲染方案 | `mermaid@12.4.1` 官方库，**动态导入**按需加载                                          | 三图源码本身即 Mermaid 语法（flowchart / mindmap）；自绘需重写布局，超出 S/M 估算；体积评估见 §5 |
| Q2 数据源   | **(A)** 同文件 `buildMermaidArchitecture` / `buildMermaidFlow` / `buildMermaidMindmap` | Tina 拍板 (A)；(A) 可行，未触发停工，未转 (B) `renderSchemeDiagrams`                             |
| Q3 J22A-P1  | 仅 L57–59 限定改写                                                                     | Tina 拍板放开，按 P-522 `p0-4` 先例留痕，前后对照见 §4                                           |

## 2. 实现落点（施工 tip 行号）

| 项           | 路径 / 行号                                                                                  | 说明                                                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) 数据接线 | `src/lib/journey/scheme-draft.ts` L168（注释）、L250–267（原 L250–252 三行经 Prettier 展开） | 三图字段调用 `buildMermaid*`，入参只有中栏投影 `view.title` 与 `view.modules[].name`；**`view.modules` 为空时三图留空串**                                                                                                         |
| (b) 图形渲染 | `src/components/studio/SchemeReviewPane.tsx` L269–423（原 `MermaidCard` 定义 L269–287 区段） | 新增 `renderMermaidSvg`（动态导入 + 单次 `initialize({ startOnLoad:false, securityLevel:"strict", theme:"neutral" })`）；三卡共用同一次模块加载（加载失败不缓存、下次重试）；`MermaidCard` 改为加载中 → 成功出 SVG / 失败回退源码 |
| (c) 失败降级 | 同上                                                                                         | `mermaid.render` 抛错或返回空 SVG → 显示「图表渲染失败，已回退源码展示（原因）」（`role="status"`）+ 源码 `<pre>`；不空白静默；空源码仍不出卡                                                                                     |
| 调用点       | `SchemeReviewPane.tsx` 三处 `<MermaidCard …>`（施工 tip L636–652，对应基线 L499–515）        | **零改动**（行号后移仅因上方定义扩展）                                                                                                                                                                                            |
| 依赖         | `package.json` L81 `"mermaid": "^12.4.1"`；`package-lock.json`                               | 评估见 §5                                                                                                                                                                                                                         |
| 测试         | `tests/components/p1-76-mermaid-card.test.tsx`（新建，9 例）                                 | 见 §6                                                                                                                                                                                                                             |

**环境能力检测（施工期修复，Tina 选 A）**：首推 `575e3b3d` 的 CI run `48480410648` 中，readonly 测试 `confirm-scheme-starts-planning`（macOS 1 例、Windows 2 例）与 `p1-15-freeze-projection-and-repeat-approve`（Windows 1 例）超时变红。根因：这些测试渲染 `SchemeReviewPane` 时，三图卡在 jsdom 中真实加载 `mermaid`，而 jsdom 无 SVG `getBBox`，加载与渲染必然失败回退，却拖慢了整条路径。修复在 `MermaidCard` 定义区段内新增 `mermaidEnvSupported()`（施工 tip L280 起）：缺 `getBBox` 时**不加载 mermaid**，直接回退源码，并显示「当前环境不支持图形渲染，已回退源码展示」。检测方式是建一个 SVG `<g>` 实例查 `getBBox`。原因是浏览器把 `getBBox` 定义在 `SVGGraphicsElement.prototype` 上，只查 `SVGElement.prototype` 会把真实浏览器误判为不支持；测试在 `SVGElement.prototype` 上补的桩可通过原型继承被实例检查看到。readonly 测试一行未改。

**空模块留空串的理由**：`buildMermaidFlow` 在模块列表为空时会生成「说出需求 → 方案审阅」一类默认流程，这些内容不来自中栏投影，属编造；因此空模块时三图一律为 `""`，`MermaidCard` 空源不出卡（空态合法）。`buildMermaid*` 本身未改，只在调用侧判空。

**施工中修正的问题**：三卡同时首次渲染时，各自并发 `import("mermaid")`，测试中只有第一处拿到桩模块、另两处加载了真实库（jsdom 下 `getBBox` 不存在而失败）。改为模块级共享同一个加载 Promise 后消除；该修正同时减少生产环境的重复加载。

## 3. 渲染安全

- `securityLevel: "strict"`：Mermaid 对标签做内置 sanitize（依赖 `dompurify`），禁用点击回调与 HTML 标签。
- SVG 通过 `dangerouslySetInnerHTML` 注入；源码只来自 `buildMermaid*` 由中栏投影标题 / 模块名受控生成。
- 未接入外部网络资源；Mermaid 渲染全部在浏览器本地完成。

## 4. J22A-P1 限定改写前后对照（`tests/ui/scheme-source-unification.test.tsx`）

| 行  | 改写前（基线 `a11fad9b`）                      | 改写后（施工 tip）                                          |
| --- | ---------------------------------------------- | ----------------------------------------------------------- |
| L57 | `expect(draft!.mermaidArchitecture).toBe("");` | `expect(draft!.mermaidArchitecture).toContain("首页看板");` |
| L58 | `expect(draft!.mermaidFlow).toBe("");`         | `expect(draft!.mermaidFlow).toContain("首页看板");`         |
| L59 | `expect(draft!.mermaidMindmap).toBe("");`      | `expect(draft!.mermaidMindmap).toContain("首页看板");`      |

- 「首页看板」是该用例夹具 `midpane()` 中栏投影的模块名，因此新断言证明三图数据来自中栏投影、不是语料图。
- **口径偏差（如实披露，按拍板不改）**：L48 用例标题仍为「J22A-P1：中栏内容来自台账投影（标题、目标、验收），mermaid 留空」，与 L57–59 新断言不一致；拍板只放开三行，标题与该文件其余行一字未动（`git diff -U0` 仅 `@@ -57,3 +57,3 @@` 一个块）。
- 留痕先例：P-522 `p0-4`（只在拍板范围内扩 writable，改写前后对照写进专报）。

## 5. 依赖评估（mermaid@12.4.1）

**引入方式**：生产依赖；代码中只有 `SchemeReviewPane.tsx` 内的 `import("mermaid")` 动态导入，类型引用 `typeof import("mermaid")` 不产生运行时导入。

**lock 变化**（直接比对基线与施工 tip 的 `package-lock.json` `packages`）：

- 新增 93 个包，删除 0 个；新增包无 `hasInstallScript`。
- 9 个既有 d3 子包补丁级升级，均由 mermaid 依赖 `d3@^7.9.0` 的语义化版本范围解析带出，无主/次版本变化：`d3-color` 3.1.0→3.1.1、`d3-ease` 3.0.1→3.0.2、`d3-format` 3.1.2→3.1.3、`d3-interpolate` 3.0.1→3.0.2、`d3-path` 3.1.0→3.1.1、`d3-scale` 4.0.2→4.0.3、`d3-time` 3.1.0→3.1.1、`d3-time-format` 4.1.0→4.1.1、`d3-timer` 3.0.1→3.0.2。
- mermaid 直接依赖：`@braintree/sanitize-url`、`@iconify/utils`、`@mermaid-js/parser`、`@types/d3`、`@upsetjs/venn.js`、`chevrotain`、`cytoscape`（含 `cose-bilkent` / `fcose`）、`d3`、`d3-sankey`、`dagre-d3-es`、`dayjs`、`dompurify`、`elkjs`、`es-toolkit`、`katex`、`khroma`、`marked`、`roughjs`、`stylis`、`ts-dedent`。

**许可证**（新增 93 包）：MIT 54、ISC 24、Apache-2.0 6、BSD-3-Clause 5、Unlicense 1（`robust-predicates`）、`(MPL-2.0 OR Apache-2.0)` 1（`dompurify`）、lock 未标注 1（`khroma`，包内 license 文件为 MIT）、**`EPL-2.0 OR GPL-3.0-or-later` 1（`elkjs@0.12.2`）**——二选一许可，可按 EPL-2.0 使用；列为**待 Tina 知悉项**，本卡不做法务结论。

**漏洞**：`npm audit --omit=dev` 施工 tip 与基线 main 结果一致，均为存量 1 个 high（`ws`），**本次新增 0**。

**体积**（同沙箱 `vite build`，基线 main vs 施工 tip，客户端 JS 合计，单位 kB，raw / gzip）：

| 项               | 基线 main        | 施工 tip        | 变化                              |
| ---------------- | ---------------- | --------------- | --------------------------------- |
| 客户端 JS 文件数 | 4                | 116             | +112（mermaid 各图种懒加载分块）  |
| 客户端 JS 合计   | 1731 / 541       | 6689 / 1989     | +4958 / +1448（全部为懒加载分块） |
| `routes` 分块    | 1361.98 / 422.00 | 929.20 / 285.24 | −432.78 / −136.76                 |
| `index` 分块     | 339.26 / 107.49  | 339.26 / 107.48 | 持平                              |

- 首屏相关分块（`index` + `routes`）未增大，`routes` 反而变小：原先打进 `routes` 的 d3 等共享代码被拆进独立分块（推断：由 Rolldown 分块策略重排所致，未逐模块核对）。
- 新增分块中最大的是 `elk`（1505 kB / gzip 468 kB）、`cytoscape.esm`（435 / 138）、`katex`（259 / 78）。本卡三图只用 `flowchart` 与 `mindmap`，按 Mermaid 按图种懒加载的设计，这些分块**预期不会在方案页加载**（推断，未在浏览器网络面板实测）。
- `node_modules/mermaid` 安装体积 126M（磁盘占用，不进客户端包）。

**结论**：体积增量全部在懒加载分块，首屏不增；新增漏洞 0；无安装脚本；许可证除 `elkjs` 双许可需知悉外均为宽松许可。评估可完成，**不触发「重型依赖无法评估」停工点**；是否接受由 Tina 拍板。

## 6. 测试与验证

**专项** `tests/components/p1-76-mermaid-card.test.tsx`（9 例，`mermaid` 模块以 `vi.mock` 桩替代；文件内 `beforeAll` 为 `SVGElement.prototype` 补 `getBBox` 桩、`afterAll` 撤桩）：

| 用例    | 覆盖                                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------------------- |
| P176-A1 | 中栏投影 title / modules → 三图非空，分别对应架构示意 / 主流程 / 脑图                                               |
| P176-A2 | 中栏投影无模块 → 三图为空串，不编造默认流程                                                                         |
| P176-A3 | 三图只含中栏投影内容，不含其他来源文本                                                                              |
| P176-B0 | 方案页主路径（`schemeDraftFromMidpane` → `SchemeReviewPane`）出三张图卡并渲染为图形；`mermaid` 以 strict 初始化一次 |
| P176-B1 | 成功渲染展示图形，不再以源码为主视图                                                                                |
| P176-C1 | 渲染抛错 → 回退源码并明示失败                                                                                       |
| P176-C2 | 渲染返回空 SVG → 同样降级                                                                                           |
| P176-C3 | 环境缺 `getBBox`（临时撤桩）→ 不初始化、不调用 mermaid，回退源码并写明「当前环境不支持图形渲染」                    |
| 空源码  | 空源码不出卡                                                                                                        |

- 卡面回归：`p1-76-mermaid-card` + `scheme-source-unification` + `task-c18-scheme-draft` + `scheme-diagrams` 4 文件 24/24 通过（环境检测修复后）。
- `npx tsc --noEmit` 0 错；`npx eslint .` 0 error / 25 warning，与基线 main 持平。
- **同沙箱顺序全量比对**（`npx vitest run --reporter=json`）：

| 侧                   | 文件 | 用例 | 通过 | 失败 | 跳过 |
| -------------------- | ---- | ---- | ---- | ---- | ---- |
| 基线 main `a11fad9b` | 434  | 4112 | 4068 | 9    | 35   |
| 施工 tip             | 435  | 4120 | 4077 | 8    | 35   |

按「文件 › 用例全名」逐条比对：**分支独有失败 0**。两侧共有的 8 例为沙箱环境类存量失败：`approve-acknowledge-dirty`、`baseline-c14`（dirty）、`baseline-c14d`（dirty_exclusions）、`write-protection` 探针、`task-h6-dirty-guidance` 各 1 例，`git-cwd-isolation` 3 例。仅基线侧失败 1 例：`app-preview-runner`「不监听时外来 HTTP 监听不得判为 ready」，在施工 tip 通过，属环境相关偶发（推断，未逐条诊断）。分支净增 8 例即本卡专项，全部通过。

**环境检测修复后第二轮同沙箱顺序全量比对**（先跑施工工作树、后跑基线 main，`npx vitest run --reporter=json`）：

| 侧                   | 用例 | 通过 | 失败 | 跳过 | 用时   |
| -------------------- | ---- | ---- | ---- | ---- | ------ |
| 施工（修复后工作树） | 4121 | 4079 | 7    | 35   | 13m08s |
| 基线 main `a11fad9b` | 4112 | 4068 | 9    | 35   | 9m42s  |

- 两侧共有失败 6 例（沙箱环境类存量）：`approve-acknowledge-dirty`、`baseline-c14`、`baseline-c14d`、`write-protection`、`app-preview-runner`、`task-h6-dirty-guidance`。
- 仅基线侧失败 3 例：`git-cwd-isolation` 中 3 个 execGit 宿主 `.git/config` 用例。
- 仅施工侧失败 1 例：`tests/unit/pre-merge-fingerprint-fallback.test.ts`「性能门禁③：合并前全量指纹复核耗时中位数 ≤ 80ms」，实测中位数 101.6ms（同用例基线侧通过）。按停工点停工报审，未重跑、未改测试；Tina 拍板选 A 做单核交替计时取证。
- readonly 文件 `confirm-scheme-starts-planning`、`p1-15-freeze-projection-and-repeat-approve` 在施工侧均通过。

**单核交替计时比对**（同沙箱，`--maxWorkers=1 --no-file-parallelism`，施工→main 交替各 3 轮，文件串行）：

| 文件                                                         | 施工 3 轮                | main 3 轮               | 结论                                               |
| ------------------------------------------------------------ | ------------------------ | ----------------------- | -------------------------------------------------- |
| `confirm-scheme-starts-planning`                             | 3.37 / 3.51 / 3.61 s     | 2.81 / 3.38 / 3.69 s    | 持平                                               |
| `p1-15-freeze-projection-and-repeat-approve`                 | 2.25 / 2.39 / 2.36 s     | 2.18 / 2.32 / 2.33 s    | 持平                                               |
| `pre-merge-fingerprint-fallback` 性能门禁③中位数             | 11.99 / 12.70 / 15.99 ms | 9.69 / 15.37 / 15.21 ms | 持平（均值 13.56 vs 13.42 ms，均远低于 80ms 门禁） |
| `pre-merge-fingerprint-fallback` 文件用时（Vitest Duration） | 1.54 / 1.90 / 2.74 s     | 1.28 / 2.75 / 2.57 s    | 持平                                               |

判定：施工侧指纹复核中位数落在基线波动范围附近、无稳定偏高；全量比对中的 101.6ms 判为全量并发负载下的计时抖动（施工侧全量总用时较基线多约 3.5 分钟，负载更重），按环境抖动登记，非功能回归。本卡改动与 Daemon 指纹复核路径无代码交集。

## 7. 未做 / 不宣称

- 未在真实浏览器整页试玩、未截图核对图形样式；jsdom 测试中 Mermaid 为桩，真实渲染结果未经浏览器实测。
- 未在浏览器网络面板实测方案页实际加载了哪些分块。
- 不核销 P1.74 G2 或任何挂账；G2 收窄与否待 Tina 拍板。
- 不算独立验收、不升格独立证据；合同 `MERGED`、第七次独立证据口径不变。
