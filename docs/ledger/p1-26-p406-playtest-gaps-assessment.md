# TASK-P1.26 评估报告：P-406 官方真实试玩新缺口定性与三分类归拢评估

> **状态**：已交付并归档（TASK-P1.26 完工回写，立卡 P-410 · 完工回写 P-411 · #543 squash 5eb8261）  
> **任务卡**：[`TASK-P1.26 · P-406 官方真实试玩新缺口定性与归拢评估`](../specs/development-tasks-completed.md#task-p1.26)（估算 M，优先级 P1，`COMPLETED`）  
> **依据**：[`docs/ledger/p406-official-playtest-20261202.md`](./p406-official-playtest-20261202.md) §6 + [`docs/ledger/p403-official-playtest-20261202.md`](./p403-official-playtest-20261202.md) §6  
> **现场源码基线**：main `42f0a2c94632d0d01d9bbba889b31e3f47d47732`，官方 Daemon 3008，绿场项目「周末徒步清单」，合同 `contract_1796187863941_miusc` 官方路径到达 `MERGED`（提交 `b54f2b26576c5d900fb13f078047ffb65d184d9f`）  
> **性质**：纯评估型任务卡，只评估不施工，零产品代码改动。  
> **诚实口径**：五项事实边界保留，P0 风险未宣称解除；合同 `MERGED`、端到端闭环走通一次口径不变（本轮为第四次独立证据，P-406 已落盘）。

---

## 1. 评估背景与审计范围

2026-12-02 官方真实试玩（P-406，PR [#539](https://github.com/he18718143986-design/IDE/pull/539)）在全新目录及官方 Daemon 3008 上验证了 TASK-P1.23 的 Schema 预处理容错与限 1 次微重试修证。在完成「周末徒步清单」绿场单页应用、合同 `contract_1796187863941_miusc` 顺利合入 `MERGED`（第四次独立证据）的过程中，台账 §6 记录了现场缺口清单以及对 P-403 缺口 2–6 的复现情况。

依 Tina 拍板与任务卡 `TASK-P1.26`（P-410）授权，开工执行纯评估工作，覆盖以下八项条目的代码级深度定性与三分类归拢：
1. 缺口 1（未复现）：意图编译 schema 连败 + 中栏长时间空白（一次成功，未触发微重试自愈）；
2. 缺口 2（复现）：未跟踪 `.tmp/` 环境符号链接致 `AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`，需 `acknowledgeDirty`；
3. 缺口 3（复现）：提交 `.gitignore` 清脏树后 `E_TARGET_BRANCH_ADVANCED` 拦截与官方 `REPLAY_ON_CURRENT_BASELINE` 重演闭环；
4. 缺口 4（复现）：冻结回链未覆盖计数（本轮为 3）；
5. 缺口 5（复现）：方案 `summary=""` 依然放行冻结（已由待施工卡 TASK-P1.25 覆盖施工修证）；
6. 缺口 6（复现）：带钥匙 relaunch 中栏首屏为「最近项目」列表；
7. 缺口 7（仍未练到）：Worker 未写测试配置，P1.20(a) 豁免路径未练到；
8. 补充项：驱动脚本任务图 `node.id` 为空报 `E_GRAPH_UNKNOWN_NODE`。

---

## 2. 八项条目逐条深度代码定性与现场重现依据（DoD P126-P1）

### 2.1 缺口一：schema 连败 + 中栏长时间空白本轮一次成功（未复现），微重试自愈路径未练到

- **现场重现依据**：
  - P-406 §3 / §6 明确记录：「一次成功（14308ms，schema 失败 0 次）」。与 P-403 的六次失败后第七次成功相比，本轮直接一次成功生成方案草案并渲染中栏，没有出现长时间空白与连败。
  - 但由于首次调用即成功解析，TASK-P1.23 中新增的「带错误诊断的 1 次客户端快速微重试」自愈分支在真实试玩现场未被触发。
- **源码事实直读**：
  - `src/lib/scheme/openai-compiler-client.ts`：P1.23 引入的 Schema 预处理容错函数在 `buildCompilerOutputSchema` 中对 AI 返回的 JSON 做了预先规整（undefined 回填 null、数组包装兼容、剥离无害额外说明字段），显著降低了格式抖动导致的失败率；
  - `daemon/supervisor/intent-compiler/scheme-runner.ts`：微重试逻辑在 `attempt === 0` 且捕获到 schema 错误时才会构造带 diagnostics 的 retry payload。本轮未进 catch 块。
- **定性结论**：**已闭环（一次成功） / 微重试路径未练到（如实挂账）**。
  - P1.23 交付的 Schema 预处理已在现场有效消除连败；微重试机制在测试套件中已有单元测试覆盖，但在生产真实交互链路中仍属「未练到」，依纪律维持如实挂账，不虚报已现场演练。

---

### 2.2 缺口二：未跟踪 `.tmp/` 环境符号链接致开工阻断（复现）

- **现场重现依据**：
  - P-406 §2 / §3 / §6 记录：绿场项目由于本地环境存在未跟踪的 `.tmp/` 环境符号链接（未写入 `.gitignore`），创建合同后自动批准失败（`decision: "AUTO_APPROVAL_FAILED"`，停在 `PENDING_APPROVAL`），初次尝试手动批准被 409 `E_WORKTREE_DIRTY` 拦截；操作者通过显式传入 `acknowledgeDirty: true` 确认脏树后方顺利流转至 `EXECUTING`。
- **源码事实直读**：
  1. `daemon/git/worktree-manager.ts:326–336`（`ensureStagentExcluded`）：Daemon 仅将自身运行时的 `.stagent/` 写入主工作区 `.git/info/exclude`，不排除任何其它环境或临时文件；
  2. `daemon/git/worktree-manager.ts:273–302`（`inspectMainWorktree`）：通过 `git status --porcelain` 检查主工作区。任何未跟踪（`??`）文件或符号链接只要存在，`clean` 即被判定为 `false`；
  3. `daemon/git/worktree-manager.ts:360–367`：当 `!inspection.clean && !acknowledgeDirty` 时，抛出 `DirtyWorktreeConfirmationRequiredError`（返回 409 `E_WORKTREE_DIRTY`）；
  4. `daemon/pipeline/orchestrator.ts:805–825`（`admit()`）：自动批准捕获到脏树异常后降级至 `AUTO_APPROVAL_FAILED`，等待用户确认。
- **选型分析与定性**：
  - **规范底线**：规范 A.1 PASS-3 明确要求「脏工作区必须提示并等待用户确认，绝不静默复制或 reset」。未跟踪的 `.tmp/` 本质上是未经版本控制忽略声明的本地实体，若平台静默排除或自动重置，极易造成用户未暂存代码或外部挂载资产丢失。
  - **定性结论**：**设计如此（核心安全底线）**。
  - **体验级修证候选（转立卡候选方向）**：
    - 不放宽 `inspectMainWorktree` 的安全底线；
    - 建议在项目初始化脚手架中（如 `stagent init` 或默认模板）将 `.tmp/` 预置入默认 `.gitignore`；或在前端脏树提示弹窗中针对 `.tmp/` 等高频临时路径给出「检测到未跟踪临时目录，建议写入 .gitignore 或点击确认继续」的白话引导。

---

### 2.3 缺口三：`gitignore` 提交清脏树后 `E_TARGET_BRANCH_ADVANCED` 拦截与重演闭环（复现）

- **现场重现依据**：
  - P-406 §3 / §6 记录：操作者为彻底解决脏树问题，在主分支提交了 `.gitignore`（`e0b8a1c9`），导致任务分支的基线落后于目标分支 HEAD。在任务完成发起合并时，Daemon 返回 HTTP 409 `E_TARGET_BRANCH_ADVANCED`；操作者调用官方决策 `REPLAY_ON_CURRENT_BASELINE`，在新基线 `e0b8a1c9` 上自动重演验收命令通过，生成有效证据包，顺利完成合入 `MERGED`（提交 `b54f2b26`）。
- **源码事实直读**：
  1. `daemon/pipeline/merger.ts:620–648`：`checkBranchBaseline` 严格核验目标分支当前 HEAD 是否与任务分支的分叉点一致。若目标分支发生前移，为防止陈旧基准合并产生静默覆盖，严格抛出 `TargetBranchAdvancedError`，并提供 `REPLAY_ON_CURRENT_BASELINE` 和 `ABANDON_CANDIDATE` 两种显式裁决动作；
  2. `daemon/pipeline/orchestrator.ts:1080–1140`：重演决策触发后，Daemon 重新在目标分支最新 HEAD 上创建重演环境并重跑全量验证命令，重新签发证据并驱动合并。
- **定性结论**：**设计如此（并发基线保护与自动化重演闭环成功生效）**。
  - D-4 基线保护机制正向防御成功，拦截了脏树清理提交造成的并发基线漂移；重演链路逻辑严密、状态自洽、证据完备，无需进行代码修改。

---

### 2.4 缺口四：冻结回链未覆盖计数 3（复现）

- **现场重现依据**：
  - P-406 §4 / §6 记录：方案在完成用户确认并冻结时，方案元数据与快照记录 `item_quote_backlink_uncovered_count=3`（总条目 9 项，覆盖 6 项，未覆盖 3 项）。
- **源码事实直读**：
  - `docs/specs/supervisor.md`「密封前原话回链」与 `src/lib/journey/scheme-item-projection.ts`：方案回链机制用于追踪方案条目是否由用户对话原话（`user_said`）直接支撑；
  - 当条目属于大模型依据上下文衍生的架构设计、脚手架依赖或工程约束时，其来源被如实标记为 `ai_inferred`，并在统计中计入 `item_quote_backlink_uncovered_count`；
  - 源码与状态机并未将未覆盖计数设为禁止冻结的强制门禁（只要关键验收项具备溯源即可）。
- **定性结论**：**设计如此（审计留痕指标）**。
  - 该计数属于防篡改与争议追溯的审计观测事实，用于如实反映方案中 AI 衍生建议的比重，并非阻断流程的异常报错，无需修改。

---

### 2.5 缺口五：方案 `summary=""` 依然放行冻结（复现）

- **现场重现依据**：
  - P-406 §3 / §6 记录：意图编译器输出的方案草案中，`summary` 字段为空字符串 `""`，但工作台未拦截，依然允许用户进入审查并完成冻结。
- **源码事实直读**：
  - `src/lib/journey/scheme-draft.ts:551–556`（`isReviewableScheme`）：
    ```typescript
    function isReviewableScheme(draft: SchemeDraft): boolean {
      return (
        draft.title.trim().length >= 2 &&
        (draft.summary.trim().length >= 8 || draft.modules.length >= 1)
      );
    }
    ```
  - 判定条件采用了宽容的 OR 逻辑 `(summary.length >= 8 || modules.length >= 1)`。当编译器输出了至少 1 个结构化模块时，即便 `summary` 为空，函数依然返回 `true`，导致前端审查面板出现「摘要空白」的体验缺陷。
- **边界归拢与处理结论**：**建议修证（已由待施工卡 TASK-P1.25 覆盖修证，不重复立卡）**。
  - 此项在 P1.24 中被定性为建议修证项，经 P-406 二次实证后，已由 Tina 拍板并在主线创建了专门的施工任务卡 [`TASK-P1.25`](../specs/development-tasks-active.md#task-p1.25)（P-409，估算 S）；
  - `TASK-P1.25` 的 DoD 已明确覆盖：（1）编译器提示词必填强化；（2）门禁或展示层自动回填兜底；（3）负向单测覆盖；
  - 本评估完成对该缺口的边界归拢，确认其已被后续主线施工卡完整吸收，**无需也绝不重复立卡**。

---

### 2.6 缺口六：官方带钥匙 relaunch 中栏首屏为「最近项目」（复现）

- **现场重现依据**：
  - P-406 §5 / §6 记录：在合同合入 `MERGED` 后，通过 `POST /api/session/relaunch` 换取带钥匙 URL 并重新在浏览器中打开，工作台连接正常，左栏与右栏状态完备，但中栏首屏呈现的是「最近项目」欢迎列表，并未自动恢复聚焦到已完成的合同卡片或冻结方案视图。
- **源码事实直读**：
  - `src/components/layout/WorkspaceLayout.tsx:463–464`：
    ```typescript
    const showWelcome = forceProjectWelcome || tabs.length === 0 || activeTab === null;
    ```
  - 当通过带 `#token=` 的全局 `launchUrl` 重新打开工作台时，由于 URL 仅包含会话鉴权令牌，未携带特定的深度路由参数（如 `contractId` 或 `tabId`），工作台在初始化时 `tabs` 数组为空，状态机自然走入 `showWelcome` 分支，渲染 `ProjectWelcomePage` / `OpenProjectEntry`（最近项目列表）。
- **定性结论**：**设计如此 / 待设计项挂账**。
  - 对于通用工作台生命周期而言，「无打开标签即展示最近项目欢迎页」属于合理的默认防御布局；
  - 若需支持「带钥匙重开自动恢复上次活跃合同或方案」，属于深层链接恢复（Deep Link Session Restoration）体验增强，登记为**待设计项维持挂账**，不作为当前版本的实现缺陷。

---

### 2.7 缺口七：纯 HTML 任务未写测试配置致 P1.20(a) 豁免未练到（仍未练到）

- **现场重现依据**：
  - P-406 §5 / §6 记录：本次试玩任务为「周末徒步清单」，属于极简前端纯 HTML/JS 单页任务，Worker 在编码交付时没有编写或修改 `tsconfig.json` / `vitest.config.ts` 等基础设施配置文件。
- **源码事实直读**：
  - `daemon/pipeline/merger.ts: assertTestConfigIntegrity`：P1.20(a) 交付了针对绿场从零项目新增测试配置时的白名单豁免规则；
  - 但当 Worker 根本未生成任何测试配置文件时，该豁免分支在真实运行时中未被走到。
- **定性结论**：**场景未练到（如实挂账）**。
  - 该现象由任务本身的技术栈规模决定，属于真实试玩场景的自然表现。P1.20(a) 的豁免逻辑已在自动化测试 `tests/daemon/p1-20a-test-config-exemption.test.ts` 中完成正负向用例闭环。试玩现场继续如实记录未练到事实，绝不夸大或虚构实测证据。

---

### 2.8 补充项：驱动脚本任务图 `node.id` 为空报 `E_GRAPH_UNKNOWN_NODE`

- **现场重现依据**：
  - P-406 §3 / §6 记录：自动化测试驱动脚本在推动任务图节点流转时，传参中任务节点的 `id` 字段为空字符串或未填充，被 Daemon 严格校验拦截，返回 HTTP 400 `E_GRAPH_UNKNOWN_NODE`。
- **源码事实直读**：
  - `daemon/server.ts` 与任务图校验逻辑：Daemon 在处理节点状态推进时，要求节点 ID 必须精确匹配当前合同任务图中的已声明节点；空 ID 或未识别 ID 触发 fail-closed 拦截并抛出 `E_GRAPH_UNKNOWN_NODE`。
- **定性结论**：**驱动脚本用法问题（非产品代码缺口，不另立卡）**。
  - Daemon 接口的防御性校验完全符合强契约设计，拦截行为正确无误。该问题的根因在于测试驱动脚本未正确传递已编译任务图的节点 ID，属于测试辅助工具层面的调用姿势问题，非系统产品代码缺陷，不立卡。

---

## 3. 三分类归拢体系与挂账边界（DoD P126-P2）

依据上述代码直读与事实核查，八项条目的三分类归拢结果如下表所示：

| 序号 | 条目名称 | 定性分类 | 核心依据与后续处置边界 |
| :---: | :--- | :---: | :--- |
| **1** | schema 连败 + 中栏长时间空白 | **已闭环 / 未练到挂账** | P1.23 Schema 预处理已在现场有效消除连败（一次成功）；带诊断微重试自愈现场未练到，如实挂账。 |
| **2** | 未跟踪 `.tmp/` 环境符号链接致脏树开工阻断 | **设计如此**<br>*(附优化候选)* | A.1 PASS-3 安全底线不可放宽（绝不静默操作未忽略资产）；建议将脚手架模板预置 `.tmp/` 或弹窗引导作为体验优化候选。 |
| **3** | `gitignore` 提交清除主树脏态后 `E_TARGET_BRANCH_ADVANCED` 与重演 | **设计如此** | D-4 基线保护机制正向防御成功；`REPLAY_ON_CURRENT_BASELINE` 官方决策生成有效新证据并闭环合入，无代码缺陷。 |
| **4** | 冻结回链未覆盖计数 3 | **设计如此** | 审计留痕指标，客观记录 AI 衍生架构要求（`ai_inferred`），非阻断门禁，无需代码变动。 |
| **5** | 方案 `summary=""` 依然放行冻结 | **建议修证**<br>*(已由 TASK-P1.25 吸收)* | `isReviewableScheme` 宽容 OR 条件导致空摘要卡片放行；**已由主线已立卡 `TASK-P1.25` 覆盖修证，本评估明确归拢，不重复立卡**。 |
| **6** | 官方带钥匙 relaunch 中栏首屏为最近项目 | **设计如此**<br>*(待设计项挂账)* | 工作台无激活标签展示欢迎页属现行默认布局；带钥匙深层会话恢复（Deep Link）登记为体验增强待设计项挂账。 |
| **7** | 纯 HTML 任务未写测试配置致 P1.20(a) 豁免未练到 | **场景未触发**<br>*(继续挂账)* | 任务规模使然，豁免逻辑由自动化单测守住；真实试玩未练到事实如实挂账，不作虚假宣称。 |
| **8** | 驱动脚本任务图 `node.id` 为空报 `E_GRAPH_UNKNOWN_NODE` | **用法问题** | Daemon 强契约校验符合预期，拦截正确；属于测试脚本入参构造错误，不属于产品缺陷。 |

---

## 4. 诚实口径与边界声明（DoD P126-P3）

1. **纯评估零改动**：本报告为纯评估报告，仅新增专项报告与更新 ledger 记录，**零产品代码改动**；
2. **修证边界清晰**：核心修证项（方案 `summary=""` 放行）已完全由主线已立卡 `TASK-P1.25` 覆盖，本评估不造成任何卡片重复或范围重叠；
3. **安全底线严守**：脏树检查（A.1 PASS-3）与基线保护（D-4）定性为核心安全设计底线，绝不因现场操作便利而破坏防御不变量；
4. **独立证据口径**：P-406 真实试玩到达 `MERGED` 记为系统第四次端到端独立证据，不推翻历史未走通记录，不宣称产品全功能验收或风险完全解除；
5. **红线边界保留**：硬件级 Attestation 缺失、Merger PRE_MERGE 阶段不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 存储仍为内存型、真实容器运行时 3/10 测试跳过项等五项事实边界完整保留，**P0 风险未宣称解除**。
