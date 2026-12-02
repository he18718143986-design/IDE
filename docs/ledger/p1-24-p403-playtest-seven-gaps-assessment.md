# TASK-P1.24 评估报告：P-403 官方真实试玩七条新缺口审计与定性评估

> **状态**：评估已交付归档（TASK-P1.24 评估报告 #538 squash `60420eaa`，完工回写 P-408）  
> **依据**：[`docs/ledger/p403-official-playtest-20261202.md`](./p403-official-playtest-20261202.md) §6 L120–L126  
> **性质**：纯评估型任务卡，只评估不施工，零产品代码改动。  
> **诚实口径**：五项事实边界保留，P0 风险未宣称解除；合同 `MERGED`、端到端闭环走通一次口径不变（本轮为第三次独立证据）。

---

## 1. 评估背景与审计范围

2026-12-02 真实官方试玩（P-403，PR [#534](https://github.com/he18718143986-design/IDE/pull/534)）在验证 P1.22 证据修证的过程中，记录了 7 条现场真实缺口与观察项。依 Tina 指令立卡并开工 `TASK-P1.24`（P-403 试玩七条新缺口评估，估算 M，纯评估型），对这 7 条缺口进行全量源码直读、链路机理分析与定性归拢。

---

## 2. 七条缺口逐条深度审计与定性（DoD P124-P1 ~ P124-P4）

### 2.1 缺口一：未跟踪 `.tmp/` 环境符号链接致开工未自动批准（P124-P1）

- **现场现象**：绿场项目因本地存在未跟踪的 `.tmp/` 环境符号链接（未纳入项目 `.gitignore`），创建合同后出现 `AUTO_APPROVAL_FAILED` / `PENDING_APPROVAL`，初次尝试批准被 409 `E_WORKTREE_DIRTY` 阻断，需用户走官方「确认脏树 / acknowledgeDirty」流程方可进入 `EXECUTING`。
- **源码事实直读**：
  1. `daemon/git/worktree-manager.ts:326–336`（`ensureStagentExcluded`）：目前仅将运行时专用的 `.stagent/` 目录写入本地 `.git/info/exclude`，未包含任何其他临时路径；
  2. `daemon/git/worktree-manager.ts:273–302`（`inspectMainWorktree`）：通过 `git status --porcelain` 检查主工作区。任何未提交的变更（包括未跟踪文件 `??`）只要非空，均判定 `clean: false`；
  3. `daemon/git/worktree-manager.ts:360–367`：当 `!inspection.clean && !acknowledgeDirty` 时，抛出 `DirtyWorktreeConfirmationRequiredError`；
  4. `daemon/pipeline/orchestrator.ts:805–825`（`admit()`）：在尝试自动执行 `approve()` 时，捕获到任何错误均流转为 `decision: "AUTO_APPROVAL_FAILED"`，合同保持在 `PENDING_APPROVAL`，等待用户显式交互。
- **选型对比与定性**：
  - **方案 A（扩展环境 exclude 规则）**：在 `ensureStagentExcluded` 中把常用临时目录（如 `.tmp/`、`node_modules/`）全局加入 `.git/info/exclude`。
    - *利弊*：消除了常见环境脚手架引起的脏树打断，但存在掩盖用户实际未跟踪业务代码的风险，打破了 Git 排除的显式边界。
  - **方案 B（维持安全阻断底线，设计如此）**：
    - *规范依据*：规范 A.1 PASS-3 明确要求「脏工作区必须提示并等待用户确认，绝不静默复制或 reset」。未跟踪的 `.tmp/` 属于未经 `.gitignore` 显式声明的文件，被判定为脏树完全符合 A.1 PASS-3 的安全防御预期。
- **定性结论**：**设计如此（核心安全底线）**。
  - **建议优化方向（体验级修证候选）**：不放开全局静默排除，但在绿场初始化模板中预置 `.tmp/` 至 `.gitignore`；或在前端脏树弹窗中针对 `.tmp/` 等常见临时文件增加提示：「检测到临时目录，建议加入 .gitignore 或点击确认继续开工」。

---

### 2.2 缺口二：`E_TARGET_BRANCH_ADVANCED` 拦截与官方 `REPLAY_ON_CURRENT_BASELINE` 重演（P124-P2）

- **现场现象**：操作者为清理主树脏态在 main 提交 `.gitignore`（`bc078a97`），导致合入时目标分支前进，merger 返回 HTTP 409 `E_TARGET_BRANCH_ADVANCED`。操作者走官方决策 `REPLAY_ON_CURRENT_BASELINE`，HTTP 200，重新验收产生新证据 `evi_1796182932943_2yj1c`，随后顺利合入 `MERGED`。
- **源码事实直读**：
  1. `daemon/pipeline/merger.ts:620–648`：当目标分支当前 HEAD 与任务分支分叉基线不一致时，严格阻断并抛出 `TargetBranchAdvancedError`（携带二选一可执行选项 `REPLAY_ON_CURRENT_BASELINE` 与 `ABANDON_CANDIDATE`）；
  2. `daemon/http/contract-routes.ts` 与 `orchestrator.ts`：处理决策后重新检出当前最新基线 HEAD 重跑验收命令；
  3. **证据链核验（`evi_1796182932943_2yj1c`）**：
     - `verdict.status = PASSED`，`can_merge = true`，9 项命令全过；
     - `base_commit_sha` 正确更新为最新目标 HEAD `bc078a97725ecc729f3135cad7203953a4a096d6`；
     - `task_commit_sha` 为 `fc9d389e68ad649dafcd450eb397572fede8d9e6`；
     - `diff_stat` 与 `patch_fingerprint` 保持实值一致（`index.html` +208，`package.json` +12，fingerprint `13eb480db0...`）；
     - 最终顺利生成 main 提交 `b967880af2e18c627e690efb506108c550bebddb`，`lifecycle_state = MERGED`。
- **定性结论**：**设计如此（并发基线保护机制成功生效并闭环）**。
  - 这是 TASK-D.3 / D-4 规格的核心基线保护设计，实测证明重放路径的证据链完整、实值自洽、状态流转严密，无需代码修复。

---

### 2.3 缺口三：意图编译成功后方案 `summary` 为空但门禁放行（P124-P3）

- **现场现象**：意图编译在第 7 次成功生成方案时，草案 `summary` 为空字符串，但方案评估判定为通过并顺利冻结。
- **源码事实直读**：
  - `src/lib/scheme/scheme-draft.ts:551–556`（`isReviewableScheme`）：
    ```typescript
    function isReviewableScheme(draft: SchemeDraft): boolean {
      return (
        draft.title.trim().length >= 2 &&
        (draft.summary.trim().length >= 8 || draft.modules.length >= 1)
      );
    }
    ```
  - 条件为 `summary.length >= 8 || modules.length >= 1`。因此当模型输出至少 1 个结构化模块时，哪怕 `summary` 完全为空，该函数依然放行。
- **机制与体验影响分析**：
  - 早期设计采用宽容 OR 条件是为了防止模型偶发漏写简要总结时卡死主流程；
  - 但在 UI 呈现上，`summary` 是方案卡片与方案审查的核心概述，为空会导致审查面板出现明显的内容空洞。
- **定性结论**：**建议修证（可转立卡候选）**。
  - 建议在编译器提示词中强化必填约束，并在 `isReviewableScheme` 或 UI 适配层增加自动回填保护（如提取首个模块描述或默认填充「包含 N 个模块的方案草案」），消除空白摘要面板。

---

### 2.4 其余四项缺口盘点与代码对应（P124-P4）

#### ① 缺口四：意图编译器连续六次 schema 不匹配（L120）
- **事实与定性**：现场记录连续 6 次 schema 不匹配，第 7 次成功。
- **当前状态**：**已由 TASK-P1.23 修证闭环（已核销）**。
  - TASK-P1.23（施工 PR [#535](https://github.com/he18718143986-design/IDE/pull/535) squash `0b7f4b51`，完工回写 P-405）已交付失败脱敏日常日志、Schema 预处理容错（undefined 回填 null、兼容 string 数组包装、剥离无害说明字段）以及回合内带诊断单次微重试。本缺口已被后续施工闭环，无需另立新卡。

#### ② 缺口五：冻结回链 `item_quote_backlink_uncovered_count=1`（覆盖 6）（L123）
- **事实与定性**：**设计如此（审计统计指标）**。
  - 源码设计中（`evidence_sources` / `quote_backlinks`），该计数字段用于记录方案中非用户直白原话（如 AI 综合推断 `ai_inferred` 或架构衍生要求）的条目数量，属于审计留痕，非门禁阻断项。

#### ③ 缺口六：官方带钥匙 `launchUrl` 打开后首屏为最近项目列表（L125）
- **事实与定性**：**设计如此 / 待设计项挂账**。
  - 工作台全局入口在无特定项目激活上下文时，默认引导进入项目选择面板符合多项目工作台设计；
  - 但若重开由特定任务触发，可作为**待设计项（挂账）**：支持在 `launchUrl` 中追加 `contractId` / `projectId`，在前端加载后自动定位到对应合同。

#### ④ 缺口七：纯 HTML 任务未写出测试配置文件（L126）
- **事实与定性**：**场景未练到（如实挂账）**。
  - 本轮任务为极简单页 HTML（「周末野餐清单」），工人无需构建系统，因而未生成 `tsconfig.json` / `vitest.config.ts`。P1.20(a) 对绿场基础设施配置文件的豁免路径未被触发属于任务性质使然，测试套件内已有完整单元测试覆盖，此项维持如实挂账记录。

---

## 3. 三分类归拢结论（DoD P124-P5）

| 序号 | 缺口项 | 定性分类 | 核心依据与后续建议 |
| :--- | :--- | :--- | :--- |
| **1** | 未跟踪 `.tmp/` 环境符号链接致脏树开工阻断 | **设计如此**<br>*(附优化建议)* | 严格执行 A.1 PASS-3 脏树确认底线，防止非显式排除文件被静默复制或覆盖；建议在绿场模版预置 `.tmp/` 忽略或在弹窗文案引导说明。 |
| **2** | 目标分支前进拦截与 `REPLAY_ON_CURRENT_BASELINE` 重演 | **设计如此** | D-4 基线保护机制成功拦截陈旧基线合入，官方重演生成的证据 `evi_1796182932943_2yj1c` 实值自洽、顺利合入 `MERGED`，闭环良好。 |
| **3** | 方案草案 `summary` 为空但门禁放行 | **建议修证**<br>*(转立卡候选)* | `isReviewableScheme` 宽容 OR 条件导致空摘要卡片放行，影响审查体验；建议立卡对编译器 prompt 强化并在门禁或展示层做摘要自动填充。 |
| **4** | 意图编译器连续六次 schema 连败 | **已闭环核销** | 已由 TASK-P1.23（PR #535 / #536）三条鲁棒性修证彻底吸收解决，无需立卡。 |
| **5** | 冻结回链未覆盖数 1（覆盖 6） | **设计如此** | 审计留痕指标，反映 AI 推断需求条目，非门禁阻断项，无需变更。 |
| **6** | 带钥匙打开首屏为最近项目列表 | **设计如此**<br>*(待设计项挂账)* | 工作台默认全局多项目导航行为；作为 UX 待设计项挂账（deep link 参数直达）。 |
| **7** | 纯 HTML 任务未生成测试配置文件 | **场景未触发**<br>*(继续挂账)* | 单页任务特性使然，P1.20(a) 豁免逻辑由自动化单测覆盖，试玩实测场景维持如实记录。 |

---

## 4. 诚实口径与边界声明

1. 本报告为纯评估报告，零产品代码改动；
2. 缺口 3（方案 `summary` 为空门禁放行）作为建议修证项，后续须由 Tina 点名立卡，立卡 ≠ 开工；
3. 合同 `MERGED`、端到端闭环走通一次口径不变（本轮为第三次独立证据，P-403 已落盘）；
4. 硬件级 Attestation 缺失、Merger 不重跑全量测试等五项事实边界保留，**P0 风险未宣称解除**。
