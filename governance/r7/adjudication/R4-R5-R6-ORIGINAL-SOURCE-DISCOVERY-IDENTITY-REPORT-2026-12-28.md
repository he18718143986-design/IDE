# R4/R5/R6 原始来源发现与身份核验报告

**报告日期：** 2026-12-28  
**Repository：** `he18718143986-design/IDE`  
**调查类型：** 第一轮只读来源发现  
**报告状态：** `PARTIAL — INVESTIGATION INCOMPLETE`  
**规范状态：** 本报告不构成接受、拒绝、Freeze、Adoption 或任何规范裁决。

---

## 1. 执行结论

截至本轮检查，在下列已固定的 GitHub 对象和可检索记录中，**尚未定位到 Stagent Revision 4、Revision 5 或 Revision 6 的原始规范文件，也没有定位到可验证其设计接受或规范接受的原始接受记录**。

因此：

- R4、R5、R6 的原始来源身份均为 `NOT ESTABLISHED`。
- 三个 Revision 的原文、版本声明、Rule ID 目录、逐条款接受范围均不能在本轮建立。
- 不生成 R4→R5→R6 条款对应关系。
- 不将 R5 的继承描述或 R6 的后续文本存在性推定为接受。
- 不制作三份 Phase 0 正式交付物的内容性结论。
- 本轮结果不是对整个 GitHub 历史或所有外部介质的“不存在证明”。归档 ZIP 全量成员清单与成员文本搜索仍未完成；外部仓库、离线副本、附件和签署记录也未被本报告排除。

**总体判断：** `SOURCE IDENTIFICATION = BLOCKED / INVESTIGATION INCOMPLETE`。

## 2. 实时仓库基线

| 对象 | 本轮读取结果 | 说明 |
|---|---|---|
| Default branch | `main` | Repository API |
| main HEAD | `580aa56c75c6aeb6a9026bbba976424652720a19` | 本轮重新读取，不沿用过期 SHA |
| main tree | `6a3da94b19590c6746ac0fdc99e25f1198981a11` | 1,440 entries；recursive tree 未截断 |
| D0 task branch | `r7/task-p0-identity-closure` | 当前分支引用 |
| D0 branch HEAD | `f2186ee070d9d7d5ca049103caa2602b8cd76bbd` | 本轮重新读取 |
| D0 tree | `588d53502774c78fc9ed536a00d3208c12d57f21` | 1,474 entries；recursive tree 未截断 |
| R7 normative-adjudication branch | `19a5601b6dcd0d5e9c759cc5b2b11c40b05b270f` | tree `0a4969bafe83e5d7c79c9232d23e601274307f1e`；1,452 entries |
| R2.2.3 candidate branch | `f4b11dbef807e1e9183f915842c17f1bed7596c1` | tree `a005702237af7667bd86b7cfc50f434a4c0b8bff`；1,574 entries |
| R2.2.5 candidate branch | `12f075be44200dba942164047848cbb2ecddda25` | tree `d70a38b99fba0e4588d7cda6b1aef3bd8a21c9db`；1,607 entries |
| R2.2.6 materialized branch | `89154c84e5c93578d24ac89adf65d6ff4167c27c` | tree `dc8ea53cec8b79629b4dc5eda063dff145917320`；1,654 entries |
| R2.2.6 overlay branch | `fa42515a798f4a6bf54b17364a293b09cc1e579f` | tree `7e978dc2650691271a5627639f6cfb30518e0b6d`；1,629 entries |

R7 分支引用集合还包括上表所列的 D0、normative-adjudication、R2.2.3、R2.2.5、R2.2.6 materialized 和 R2.2.6 overlay 分支。本轮对这些固定树执行了路径名检查；未发现路径名明确指向 R4、R5、R6 或 Revision 4、5、6 的原始规范文件。

Repository 的 `git/matching-refs/tags/` 查询返回空数组；本轮没有发现可用于固定 R4/R5/R6 的 Tag 引用。

## 3. 原始来源身份矩阵

| Revision | 原始标题 | 原始仓库路径 / 归档成员 | Commit SHA | Blob SHA | 字节长度 | SHA-256 | 身份状态 |
|---|---|---|---|---|---:|---|---|
| R4 | NOT LOCATED | NOT LOCATED | NOT FOUND | NOT FOUND | N/A | N/A | `NOT ESTABLISHED` |
| R5 | NOT LOCATED | NOT LOCATED | NOT FOUND | NOT FOUND | N/A | N/A | `NOT ESTABLISHED` |
| R6 | NOT LOCATED | NOT LOCATED | NOT FOUND | NOT FOUND | N/A | N/A | `NOT ESTABLISHED` |

本表中的 `NOT FOUND` 仅表示本轮检查范围内没有取得可固定的对象；不是对未检查外部来源的否定。没有找到字节对象时，不计算或填造 Blob SHA、文件长度或 SHA-256。

## 4. 接受证据矩阵

| Revision | 接受记录 | 接受者身份 | 权限依据 | 接受范围 | 本轮状态 |
|---|---|---|---|---|---|
| R4 | 未定位到 | 未验证 | 未验证 | 未验证 | `ACCEPTANCE NOT VERIFIED` |
| R5 | 未定位到 | 未验证 | 未验证 | 未验证 | `ACCEPTANCE NOT VERIFIED` |
| R6 | 未定位到 | 未验证 | 未验证 | 未验证 | `ACCEPTANCE NOT VERIFIED` |

本轮没有找到能够把“文本存在”“设计审查”“设计接受”和“规范接受”区分开来的 R4/R5/R6 原始决定记录。不得由后续版本中的继承陈述、摘要、Issue 文字或文件存在性推定规范接受。

## 5. 已执行的来源发现范围

### 5.1 当前固定 Git 树

检查了 main、D0 task branch、R7 normative-adjudication branch，以及 R2.2.3、R2.2.5、R2.2.6 materialized 和 R2.2.6 overlay 的固定递归 Git trees。上述树均未截断。路径名检索未发现以 R4/R5/R6 或 Revision 4/5/6 标识的规范文件。

路径名检索不能排除“文件名不含 Revision 编号、但正文包含相应内容”的情况；因此它不是完整内容发现证明。

### 5.2 文件内容搜索

在 main 默认分支执行了以下关键词搜索：

- `Revision 4`
- `Revision 5`
- `Revision 6`
- `R4 acceptance`
- `R5 DESIGN ONLY`
- `R6-AC-10`
- `Stagent Revision 4`
- `Revision 7 Phase 0`

本轮代码搜索未返回可识别的 R4/R5/R6 原始规范来源。代码搜索覆盖的是默认分支索引；它不等价于对每个历史 Commit、每个分支和每个二进制归档成员的全文搜索。

### 5.3 Branch、Tag 与 Commit 搜索

- R7 固定分支集合已按第 2 节列出并检查其递归树。
- 分支名搜索中，R5、R6 未返回匹配分支；R4 返回两个名称含 R4 的非 R7 分支：`docs/l8-r4-code-facts`、`docs-l10-r4`。本轮未将它们作为 Stagent R4 来源；其内容是否与其他来源存在关系仍未验证。
- `Revision` 分支名搜索返回的匹配项是其他文档/任务修订分支，不能仅凭分支名认定为 Stagent Revision 4/5/6。
- Tag refs 查询为空。
- Commit message 搜索 R4、R5、R6 未返回匹配项。Revision 4 搜索返回的六条结果经提交信息与变更文件检查，属于一般产品任务、卡片文档或应用实现历史，不构成 Stagent R4 原始规范来源。

### 5.4 Issue 与 PR 记录

已读取 Issue #810 正文及其评论，并读取 Issue #811 的评论记录。与权限和接受边界直接相关的现有记录包括：

- [Issue #810 — R-7 end-to-end closure](https://github.com/he18718143986-design/IDE/issues/810)
- [Issue #811 — R-01–R-10 formal review and disposition](https://github.com/he18718143986-design/IDE/issues/811)
- [#810 comment 8117679180](https://github.com/he18718143986-design/IDE/issues/810#issuecomment-8117679180)：仅记录有边界的 GitHub 写入和 PR 执行授权；不构成规范接受、规范修改权或 Freeze/Adoption/Genesis 权限。
- [#810 comment 8142296781](https://github.com/he18718143986-design/IDE/issues/810#issuecomment-8142296781)：记录正式裁决权与成立前规范更正权的证据缺口。
- [#811 comment 8141936242](https://github.com/he18718143986-design/IDE/issues/811#issuecomment-8141936242)：Authority Evidence Gate 为 BLOCKED；此为证据状态，不是正式处置。
- [#811 comment 8142296000](https://github.com/he18718143986-design/IDE/issues/811#issuecomment-8142296000)：Authority Instrument Intake 为 BLOCKED；未验证到足以关闭既有授权缺口的文件。

本轮检索到的 PR 范围包括 #749、#803、#804、#805、#806、#808、#809。可识别的内容分别涉及历史阶段审查、治理任务登记、Policy BP20 依赖修复以及 R2.2.3/R2.2.5/R2.2.6 候选工作；没有一项 PR 元数据或已读取正文提供了 R4/R5/R6 原始规范及其接受记录。

Issue #771 的搜索匹配内容是 Contract initial-state guard 任务，与 Stagent Revision 4 原始规范身份无关，不计为 R4 来源。

### 5.5 候选归档范围与限制

仓库固定树中存在 R2.2.5 和 R2.2.6 的 distribution manifest、ZIP 或归档分片。已有 D0 归档记录提供了这些候选归档的重建与校验结果：

- [D0 Archive Reconstruction and Package-Byte Verification](https://github.com/he18718143986-design/IDE/blob/f2186ee070d9d7d5ca049103caa2602b8cd76bbd/governance/r7/adjudication/D0-ARCHIVE-RECONSTRUCTION-2026-12-28.md)
- [R2.2.5 Historical Archive Reconstruction and Payload Verification](https://github.com/he18718143986-design/IDE/blob/f2186ee070d9d7d5ca049103caa2602b8cd76bbd/governance/r7/adjudication/D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md)

这些报告证明其声明范围内的归档字节或 payload 校验结果，不证明 R4/R5/R6 原始来源完整，也不证明任何 R4/R5/R6 条款的接受状态。前述报告没有在本轮被用作 R4/R5/R6 接受记录。

**未完成项：** 本轮没有取得并展开所有候选 ZIP 的完整成员清单，也没有对全部历史归档成员执行 R4/R5/R6 全文搜索。因此不能声称已证明这些归档不包含相关原始文档。归档成员发现仍属于 `INVESTIGATION INCOMPLETE`。

## 6. Phase 0 门禁判断

| 门禁 | 本轮结果 | 原因 |
|---|---|---|
| R4 原始来源身份 | BLOCKED | 未取得可固定原始对象 |
| R5 原始来源身份 | BLOCKED | 未取得可固定原始对象 |
| R6 原始来源身份 | BLOCKED | 未取得可固定原始对象 |
| 原始版本声明与历史修改 | NOT VERIFIED | 无原始文件可核 |
| R4 接受范围 | NOT VERIFIED | 无原始接受记录 |
| R5 设计/规范接受区分 | NOT VERIFIED | 无原始接受记录 |
| R6 接受范围与 R6-AC-10 | NOT VERIFIED | 无原始文本和对应测试证据 |
| R4→R5→R6 条款映射 | NOT STARTED | 来源身份先决条件未满足 |
| 三份 Phase 0 核心交付物 | NOT STARTED | 不得制造缺失文本或接受证据 |
| 独立复核 | NOT STARTED | 尚无可复核的源文件集 |

**Phase 0 结果：** `BLOCKED`（来源调查尚未完成；不是 Phase 0 已完成）。  
**Phase 1：** 不得启动。  
**R-7 总体状态：** 继续保持 `NOT COMPLETE`。

## 7. 下一步所需证据

要继续关闭来源身份门禁，需要取得以下至少一种可追溯来源路径：

1. 原始 R4、R5、R6 文档本身，或可证明原始内容的不可变归档；
2. 对应的 Repository、Branch/Tag、Commit SHA、原始路径或归档成员路径；
3. 可验证的原始接受记录，包括接受者身份、身份验证材料、权限依据、接受时间、确切接受范围、条件/例外及撤销/替代记录；
4. 如果来源位于仓库外，提供其原始文件或准确的只读来源定位；不能以摘要或重建稿替代原文。

收到原始来源后，应先建立不可变身份并独立重算 SHA-256，再开展逐条款映射和接受状态核验。任何无法确认的项目继续标记 `UNVERIFIED`。

## 8. 本报告的操作与权限边界

本报告仅记录本轮已执行的来源发现和证据限制。它：

- 不判定 R4、R5 或 R6 已接受或未接受；
- 不创建或指定审查人、规范裁决人或更正发起人；
- 不修改 D0 原始登记表或 D0 重建报告；
- 不修改 Policy、Schema、Crosswalk、DAG、Registry、Fork Recovery 或任何候选归档；
- 不批准 R2.2.5/R2.2.6，不创建 R2.2.7；
- 不启动 Phase 1；
- 不将 D0 改为 PASS；
- 不构成 Policy Freeze、Adoption、Genesis、Trust Root、Release 或生产实施授权。

本报告的 GitHub 提交和 Issue #810 进度记录属于项目级证据归档，不构成规范性决定或阶段升级。
