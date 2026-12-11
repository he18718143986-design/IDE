# TASK-P1.84：AI 协作工程治理规范（三方分工正式化）专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fu（yaml `id: TASK-P1.84` / `status: NEW_TASK`）  
> **基线 main**：`4cff4a6de99a751f27053848c5cacc576fcb0bb7`（[#734](https://github.com/he18718143986-design/IDE/pull/734) / P-546）  
> **施工分支**：`docs/p547-task-p184-governance`（新开，基于基线 main）  
> **编号**：按 #732 / TASK-P1.83 施工先例，**施工 PR 不改 changelog、版本头与台账五文件 / 不标 COMPLETED**；预占 **P-547**（changelog 首条仍为 `## P-546`；P-285 不改号）。台账同步与 `COMPLETED` 留给完工回写 docs PR。  
> **口径红线**：纯 docs；不改产品代码与测试；不改 `task-card-standard.md`；不改 templates 00–05；不改 `docs/specs/README.md`；不改 `docs/ledger/README.md`；不算独立验收；不升格独立证据；不核销挂账；不读 `.stagent/` / 凭据；**CI 全绿 ≠ 产品验收**。

---

## 0. 指令与卡面差异处置

开工指令（t1795u）与已合入卡面冲突时，以卡面为准（Tina t1796u 裁定）。四项如下：

| # | 指令写法 | 卡面写法 | 采用 | 理由 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 六节：角色与权限 / 授权边界 / 证据采信规则 / 人工流程↔产品运行时映射 / **例外与豁免** / **变更管理** | L2953–2959：角色与权限 / 授权边界 / 证据采信规则 / **独立复核记录** / 人工流程与产品运行时映射 / **与现有规范的关系** | **卡面** | 指令系转述失真；Q3 倾向豁免规则本卡不写，故不写「例外与豁免」「变更管理」 |
| 2 | 文档地图改 `docs/README.md` **与** `docs/specs/README.md` | L2961 / writable L2966：只改 `docs/README.md` | **卡面** | `docs/specs/README.md` 不在 writable；未改。实读：specs/README「实施口径（附属）」行本可挂治理规范指针，登记为越界项报审，不自行扩权 |
| 3 | 专报 `docs/ledger/p1-84-ai-assisted-**development**-governance.md` | L2963 / L2966：`docs/ledger/p1-84-ai-assisted-governance.md` | **卡面** | 指令多带 `development`；文件名以卡面定名为准 |
| 4 | Q1「与方案 §七 一致」 | 开工时定；倾向列出五项 | **实读修正后采用倾向** | 见 §1；不沿用未核实的「方案 §七」引用 |

---

## 1. Q1 / Q2 / Q3 落定

### 1.1 Q1 出处核对（实读 main `4cff4a6d`）

| 对象 | 实读 |
| :--- | :--- |
| `docs/scheme.md` L119 | `## 7. 分歧（conflicts[]）`；正文已迁出 |
| `docs/ledger/scheme-settled-decisions.md` L68 | §7 标题同；**无**五项清单、**无**「三方分工」字样 |
| conf-5（同文件 L78） | 「不参与任何技术决策」与现行审批点；裁决分级委托 |
| `docs/specs/system-architecture.md` L240 | 「意图与授权分离原则」 |
| 同文件 L243–245 | 「用户责任边界原则」+ 用户责任边界释义块 |

**Q1 修正表述（写入规范 §1）**：与 conf-5 及 `system-architecture.md` L240 / L243–245 的授权分离原则一致。  
**五项清单**「产品目标 / 业务取舍 / 未决问题 / 风险接受 / 授权」：**本卡新增、仓库无既有出处**；按倾向**列出**。  
**不沿用**「与方案 §七 一致」作为已核实引用。

### 1.2 Q2 / Q3

| 问题 | 落定 | 依据 |
| :--- | :--- | :--- |
| Q2 独立复核是否强制每卡必填 | **本卡只定义模板与规则**；不纳入 DoD | 卡面倾向 |
| Q3 豁免规则是否本卡写 | **不写** | 卡面倾向；与六节裁定一致 |

---

## 2. 实现落点（施工 tip 行号；以 PR tip 为准）

| DoD | 路径 | 落点 |
| :--- | :--- | :--- |
| (a) 规范六节 | `docs/specs/ai-assisted-development-governance.md` | 文首三原则 L6；§1 L10（五项清单 L22–28）；§2 L32；§3 L46（三态表 L52 起；自报默认 INCONCLUSIVE L58；CI≠验收 L59；实跑/skipped L60）；§4 L65；§5 L81；§6 L95。**无**「例外与豁免」「变更管理」 |
| (b) 模板 | `docs/templates/06-independent-review.md` | 三态 L5；未验证项必填 L6 / 节标题 L31；复核方栏 L13；未改 00–05 |
| (c) 文档地图 | `docs/README.md` | L2 行 L33；Worker 指引 L60；§6 模板 L99 |
| (d) 指针 | `docs/specs/playtest-self-check.md` | §3 末尾新增 L198 扩展指针；L196 及以前既有行零改动 |
| (e) 附录 | 同规范 **附录 A** L106 起 | 五项映射表；出处见下表 |
| (f) 台账 | （施工 PR 不做） | 按 #732 先例留给回写；本 PR 不标 COMPLETED、不迁 completed |
| 专报 | 本文件 | `docs/ledger/p1-84-ai-assisted-governance.md`；§0「指令与卡面差异处置」L11 |

### 附录五项出处摘要

| # | 项 | 出处结论 |
| :---: | :--- | :--- |
| 1 | 独立复核 | **有**：P1.47 / 外部审查「独立 Verification Worker」与层 3 评估（`p1-47-verification-worker-eval.md`）；不宣称层 3 已建立 |
| 2 | 拍板留痕 | **待补**（R-10 / 合同审批为相关近似，非本项产品需求条目） |
| 3 | 停工报审 | 产品侧 §4.4 `PAUSED` 问人为近似；协作「停工报审」条目 **待补** |
| 4 | merge main 裁决 | 产品侧 Merger 门禁为近似；GitHub PR 人工授权合入条目 **待补** |
| 5 | failed-jobs 重跑取证 | **待补** |

---

## 3. 停工点核对

| 停工点 | 结果 |
| :--- | :--- |
| 需改代码 | 未触发 |
| 需改 `task-card-standard.md` 或 templates 00–05 | 未触发 |
| 需把规范写成 Daemon 强制 | 未触发 |
| Q1 出处不存在或表述相反 | 未触发：§7 存在但内容非五项清单；相近原则存在；已修正引用 |
| 需读凭据 / `.stagent/` | 未触发 |
| 规范与现有文件无法调和 | 未触发：证据三态命名与产品 PASS/FAIL/INCONCLUSIVE 不同名，已在 §3 声明相关不等同 |

### 越界项登记（不扩权）

- `docs/specs/README.md`「实施口径（附属）」行若要挂本规范指针，属 writable 外；**未改**，报审。

---

## 4. 验证

- 本地：`git diff --name-only` 仅限 writable 路径。  
- CI：待施工 PR；纯 docs 时 Unit/Lint/Typecheck/Slow 主步骤 skipped 须如实记录。  
- **不算独立验收**；不升格独立证据；不核销挂账。

---

## 5. 口径

- 立卡 P-546 已合入；本 PR 为施工交付，**≠ 回写完结**。  
- 状态维持 / 现场维持按主会话口径；#344 不动。  
- 操作者：由我执行。
