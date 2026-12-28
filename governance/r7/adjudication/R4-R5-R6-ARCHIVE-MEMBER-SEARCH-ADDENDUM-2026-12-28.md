# R4/R5/R6 历史归档成员级搜索补充报告

**日期：** 2026-12-28  
**仓库：** `he18718143986-design/IDE`  
**任务分支：** `r7/task-p0-identity-closure`  
**本报告前分支 HEAD：** `3c1322c1c5783bc416dbdcd5e6abc6e3599c770d`  
**调查阶段：** Revision 7 Phase 0 — Immutable Baseline Reconstruction  
**报告状态：** `PARTIAL — INVESTIGATION INCOMPLETE`  
**性质：** 只读归档检查与进度证据；不构成原始 Revision 接受、规范裁决或 Phase 0 完成。

---

## 1. 执行结论

本补充报告扩大了第一轮 R4/R5/R6 来源发现的范围：不再只检查 Git 文件路径，而是实际取得 R2.2.5 最终发布候选 ZIP、R2.2.6 候选 ZIP，并递归展开其中嵌套保存的历史归档。

在本轮实际取得并展开的 **8 个不同归档 SHA-256 对象**中：

- 898 个可读文本归档成员完成正文搜索；
- 26 个嵌套 ZIP 成员出现记录被展开并与 8 个不同归档身份去重；
- 12 个 `.pyc` 编译缓存成员被识别为非文档二进制对象，不作为文本全文检索对象；
- 对可读文本成员搜索 `Revision 4`、`Revision 5`、`Revision 6`、`Stagent Revision 4/5/6`、`R4`、`R5`、`R6`、`R6-AC-10`、`Rev IV/V/VI`，均为 **0 命中**；
- 8 个归档的 ZIP 完整性测试均通过（`ZipFile.testzip() = None`）。

**不能据此声称整个历史归档全集已完成搜索。** R2.2.5 的两个早期历史归档变体 `16d478…`、`40ae2…` 已经取得固定 Commit、Archive-PARTS manifest、14 个分片身份、字节长度及目标 SHA-256，但本轮未能从 GitHub API 下载其二进制 Git Blob 以重组和展开。因此这两个归档的成员级正文搜索状态仍是 `NOT SEARCHED`。

据此，本轮仅能作出：

- 已展开归档范围内的 R4/R5/R6 原始文件发现：**未发现文本命中**；
- 完整历史归档全集的阴性证明：**尚未建立**；
- R4/R5/R6 原始来源身份：`NOT ESTABLISHED`；
- R4/R5/R6 接受状态：`NOT VERIFIED`；
- Phase 0：`BLOCKED — INVESTIGATION INCOMPLETE`；
- Phase 1：保持未启动。

---

## 2. 本轮 GitHub 基线复核

| 对象 | 本轮读取结果 |
|---|---|
| Default branch | `main` |
| main HEAD | `580aa56c75c6aeb6a9026bbba976424652720a19` |
| Task branch | `r7/task-p0-identity-closure` |
| Task branch HEAD（本补充报告提交前） | `3c1322c1c5783bc416dbdcd5e6abc6e3599c770d` |
| Issue #810 | OPEN；更新于 `2026-12-28T08:50:03Z`；本次检查时 14 条评论 |
| Issue #811 | OPEN；未取得任何 R4/R5/R6 原始接受文件 |
| PR #805 | OPEN，非 Draft |
| PR #806 | OPEN / Draft |
| PR #808 | MERGED |
| PR #809 | OPEN / Draft |
| Tag refs | 本轮查询返回空集合 |

PR #809 的 Candidate R2.2.6 标题或版本号不能被解释成 Stagent Revision 6 原始规范证据。

项目级授权仍以 #810 的既有授权评论为限。该授权允许有边界的 GitHub 执行操作，不授予 Revision 接受、Policy amendment、Freeze、Adoption、Genesis 或 Trust Root 权限。

---

## 3. 已取得的顶层候选归档

### 3.1 R2.2.5 最终发布归档

| 字段 | 值 |
|---|---|
| 候选来源 Commit | `12f075be44200dba942164047848cbb2ecddda25` |
| 原始分发路径 | `governance/r7/candidates/R2.2.5/distribution/` |
| Archive-PARTS Git Blob SHA-1 | `bb8ebc6c608d5820fdea2ef4ba4603c9ecad88c1` |
| 分片数 | 14 |
| 内部 ZIP 字节长度 | 10,746,746 |
| 内部 ZIP SHA-256 | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` |
| Actions artifact | `17961520682` |
| Actions workflow run | `52072386613` |
| 外层 Actions artifact ZIP 字节长度 | 10,703,253 |
| 外层 Actions artifact ZIP SHA-256 | `d06bf8b0011f1e78c1ad31477e41e803a98ddb3523e27b8cc441bbee1cd08dbc` |

本轮从 Actions artifact 实际提取内层候选 ZIP，重新计算的 SHA-256 与最终发布归档身份一致。内层 ZIP 有 166 个 central-directory entries、165 个非目录文件成员，其中包含 package checksum 清单；D0 历史验证报告记录 164 个 payload 文件。

### 3.2 R2.2.6 候选归档

| 字段 | 值 |
|---|---|
| R2.2.5 父 Commit | `12f075be44200dba942164047848cbb2ecddda25` |
| R2.2.6 overlay Commit | `fa42515a798f4a6bf54b17364a293b09cc1e579f` |
| Materialization/closeout Commit | `89154c84e5c93578d24ac89adf65d6ff4167c27c` |
| 内部 ZIP 字节长度 | 13,528,825 |
| 内部 ZIP SHA-256 | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |
| Actions artifact（早期） | `17964317412`，run `52080995565` |
| Actions artifact（main） | `17968284287`，run `52090728322` |
| 早期外层 artifact ZIP SHA-256 | `d80fd1075fd86eb767d2caea4477448591b552e5280558b5efc863339f3f8341` |
| main 外层 artifact ZIP SHA-256 | `eff4706078cc58a87703b225c7993e377d8ada2f3626479b12442ded0ddc14ac` |

两个 Actions artifacts 中内层候选 ZIP 的 SHA-256 相同。实际展开的候选 ZIP 有 160 个文件成员，其中 154 个为 UTF-8 可读文本成员，6 个为嵌套 ZIP 成员。

---

## 4. 递归历史归档身份清单

下表列出本轮从 R2.2.5 最终归档和 R2.2.6 归档递归发现的 8 个不同 ZIP 字节身份。历史归档在父候选中可能重复出现；表中按不同 ZIP SHA-256 去重，不将重复分发位置合并为同一个来源出现记录。

| 归档 | 字节长度 | ZIP SHA-256 | 本轮成员搜索 |
|---|---:|---|---|
| R2.2.5 final | 10,746,746 | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` | 完成 |
| Preserved R2 | 201,625 | `f366679cc12d74bb161944c6bc7c5fdb798143ed157dd7a08a291492e792a4ff` | 完成 |
| Preserved R2.1 | 437,220 | `61218cdfd9f49dd1fa8b640da48d4a25d0925b1d255d2f060c2ceac5e023ff28` | 完成 |
| Preserved R2.2 | 922,758 | `d1aa5a6dc29876fbc741a30ecb2f4c129f173db54843cdd60521c495497d7343` | 完成 |
| Preserved R2.2.3 | 1,894,950 | `b8a725971020f591087060c3d1e94acfb16c5178161b8271cccbe69b5bad50f3` | 完成 |
| R2.2.4 selected | 3,879,175 | `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9` | 完成 |
| R2.2.4 alternate | 3,804,599 | `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea` | 完成 |
| R2.2.6 | 13,528,825 | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` | 完成 |

已确认的典型嵌套成员定位包括：

- `preservation/candidate-r2/Stagent_R7_Policy_v1.1.0_Candidate_R2.zip`
- `preservation/candidate-r2.1/Stagent_R7_Policy_v1.1.0_Candidate_R2.1.zip`
- `preservation/candidate-r2.2/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.zip`
- `preservation/candidate-r2.2.3/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.3.zip`
- `preservation/candidate-r2.2.4/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.4.zip`
- `preservation/candidate-r2.2.4-alternate/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.4.zip`

R2.2.5 与 R2.2.6 都保存了部分上述历史归档；父包中的重复成员保留为不同来源出现位置，但其内容身份按 SHA-256 关联。

---

## 5. 成员级搜索执行情况

### 5.1 逐归档成员覆盖

| ZIP 身份 | ZIP 条目数 | 非目录文件数 | 可读文本成员 | 嵌套 ZIP 成员 | `.pyc` 非文本成员 |
|---|---:|---:|---:|---:|---:|
| R2.2.5 final | 166 | 165 | 147 | 6 | 12 |
| R2 | 72 | 63 | 63 | 0 | 0 |
| R2.1 | 86 | 73 | 72 | 1 | 0 |
| R2.2 | 110 | 95 | 93 | 2 | 0 |
| R2.2.3 | 133 | 117 | 114 | 3 | 0 |
| R2.2.4 selected | 160 | 141 | 137 | 4 | 0 |
| R2.2.4 alternate | 139 | 122 | 118 | 4 | 0 |
| R2.2.6 | 160 | 160 | 154 | 6 | 0 |
| **合计成员出现次数** | **1,026** | **936** | **898** | **26** | **12** |

以上合计按归档上下文中的成员出现次数计算，不代表 936 个全球唯一文件；相同内容可能出现在不同归档或路径中。8 个 ZIP 对象按 Archive SHA-256 去重。

对每个归档均执行 ZIP 读取/CRC 完整性检查，结果为通过。对每个实际解压的文件成员提取原始字节并计算长度与 SHA-256；对嵌套 ZIP 成员同时计算其原始成员字节摘要，并以该摘要与递归归档对象身份关联。12 个 `.pyc` 被保留为二进制缓存成员，不作为文档全文搜索对象。

归档成员中未发现 PDF、DOCX 等需要单独 OCR 或 Office 文档提取的规范文档类型。可读文本成员均按 UTF-8 文本搜索。没有使用 OCR。

### 5.2 搜索词与结果

对 898 个可读文本成员执行大小写不敏感的正文搜索：

- `Revision 4`
- `Revision 5`
- `Revision 6`
- `Stagent Revision 4`
- `Stagent Revision 5`
- `Stagent Revision 6`
- `R4`
- `R5`
- `R6`
- `R6-AC-10`
- `Rev IV`
- `Rev V`
- `Rev VI`

结果：所有上述检索式均为 **0 个文本成员命中**。

本结果仅适用于第 4 节列明的 8 个已取得 ZIP 字节对象。它不覆盖不可读的外部 Artifact、尚未取得的二进制归档或仓库外部来源。

### 5.3 全文件成员身份记录的保存限制

本轮实际计算了被扫描成员的文件长度与 SHA-256，并在执行环境中保留了逐成员检索记录；本 GitHub 补充报告保存归档级身份、成员数量、搜索词和阴性结果摘要，但**没有把全部 936 条成员出现记录逐行嵌入本 Markdown**。因此，本报告可复核归档级覆盖与搜索结果；逐成员身份表仍应作为单独的机器可读证据归档后，才算形成完整的持久化成员级证据账本。

此限制不影响本轮“已展开文本成员中的零命中”这一有限发现，但限制了第三方仅凭本 Markdown 逐成员复现所有文件摘要的能力。

---

## 6. 两个 R2.2.5 历史变体：已固定身份，但未完成成员搜索

D0 历史归档核验报告在固定 Commit 中记录了另外两个 R2.2.5 ZIP 状态。它们与最终发布归档不是同一字节对象，必须分别保留。

| 历史变体 | 固定来源 Commit | Archive-PARTS Blob SHA-1 | 字节长度 | Archive SHA-256 | 分片身份 | 本轮成员搜索 |
|---|---|---|---:|---|---|---|
| Initial ingest | `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14` | `efc02cd08b2551a99dfc1148bcb0b00563e5f426` | 7,148,994 | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` | 14 个固定 Git Blob，manifest 记录逐片尺寸和 SHA-1 | `NOT SEARCHED` |
| Regenerated / publication pending | `adcc45ec20253444be61c93415ffd4f04e09d054` | `5cad085f2f7201e22d53328e5ea9414233505f6f` | 10,643,009 | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` | 14 个固定 Git Blob，manifest 记录逐片尺寸和 SHA-1 | `NOT SEARCHED` |

本轮已核对这两个固定 Commit 的递归 Git tree、`ARCHIVE-PARTS.json` 及 14 个分片的 SHA-1/长度声明。对应 Commit 没有找到可下载的 GitHub Actions workflow run/artifact；GitHub Fetch 文本接口不能直接解码这些二进制 Git Blob，当前环境也未能通过原始 URL 将它们下载成可本地拼接的字节流。

因此：

- 两份 archive 的固定身份和分片声明是 `VERIFIED`（依据固定 Git tree、manifest 和既有历史重建报告）；
- 本轮没有重新取得其 14 个分片字节；
- 本轮没有重新拼接这两个 ZIP；
- 本轮没有展开其成员；
- 本轮没有对这两个 ZIP 执行成员级正文搜索。

不能用 R2.2.5 final 的相同标签或相似成员内容替代这两个历史 ZIP 的独立搜索。历史归档核验报告记录它们此前曾经完成字节级重建和校验，但这不等价于本轮对其成员进行 R4/R5/R6 全文检索。

参考：[R2.2.5 Historical Archive Reconstruction and Payload Verification](https://github.com/he18718143986-design/IDE/blob/e201d27e54f9c2bba7242706b89a0565de72aee9/governance/r7/adjudication/D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md)。

---

## 7. GitHub 分支、Issue、PR 与接受记录搜索

### 7.1 Branch 搜索

- 分支名搜索 `R4` 返回 `docs/l8-r4-code-facts` 和 `docs-l10-r4`。
- 分支名搜索 `R5`、`R6` 没有返回匹配分支。
- 通用 `revision` 搜索返回的是普通产品文档/任务卡修订分支，没有发现明确的 Stagent R7 Revision 4/5/6 源分支。

对两个名称含 R4 的分支进行了内容排除检查：其 README 标识为 Stagent v0.1 本地受控编程工作台，`docs/` 树分别有 67 个条目，路径未发现 R7、Policy、Revision 4 或接受决议原文。它们是普通产品文档分支，不计为 Stagent R7 Revision 4 原始规范来源。

### 7.2 Issue / PR / Code search

- Issue 搜索 `R4`、`R5`、`R6`、`Revision 4/5/6` 的匹配集中在 #810、#811 和少量无关的 TASK-P1.81 Issue #771；未取得 R4/R5/R6 原始规范或接受文件。
- PR 搜索出现的 R4 结果包括无关 P-495 PR #663；Revision 4/5/6 搜索中的 PR #809 是 R2.2.6 候选，不是独立的 Stagent Revision 6 原始规范。
- 默认分支代码搜索的 Revision 4、Revision 5、Revision 6、R6-AC-10、Stagent Revision 等查询没有返回可识别的原始 R4/R5/R6 规范文件。
- Issue #810 的既有评论 #8144793260 记录第一轮来源搜索；本补充报告不将既有评论或摘要当作接受证据。
- Issue #811 仍 OPEN。其现有评论没有提供 R4/R5/R6 原始接受文书，也未改变 R-01–R-10 的正式处置状态。

以上是所检索对象和当前可访问 GitHub 搜索索引中的结果，不是对所有私有、离线或仓库外来源的不存在证明。

---

## 8. R4/R5/R6 原始来源与接受状态

| Revision | 当前结论 | 依据 |
|---|---|---|
| R4 | `NOT ESTABLISHED` | 8 个已展开归档文本搜索无命中；两个名称含 R4 的非 R7 分支已排除；无原始文件身份 |
| R5 | `NOT ESTABLISHED` | 已展开归档文本搜索无命中；无 R5 专属来源分支或原始文件身份 |
| R6 | `NOT ESTABLISHED` | 已展开归档文本搜索无命中；`R6-AC-10` 无命中；无原始文件身份 |
| R4/R5/R6 接受状态 | `NOT VERIFIED` | 未定位到原始接受记录、接受者身份、授权来源及精确接受范围 |
| R4→R5→R6 条款映射 | `NOT STARTED` | 原始来源身份未满足准入条件 |

不因后续文件中的“继承”字样、Issue 摘要、候选文档的版本名称或 CI 通过推定任何 Revision 已被接受。

---

## 9. Phase 0 门禁与未覆盖范围

| 门禁/范围 | 状态 | 说明 |
|---|---|---|
| R2.2.5 final 成员搜索 | VERIFIED（限定范围） | 166 条目已读，147 文本文件已搜索 |
| R2.2.6 成员搜索 | VERIFIED（限定范围） | 160 个文件成员，154 文本文件已搜索 |
| 嵌套 R2/R2.1/R2.2/R2.2.3/R2.2.4 selected/alternate | VERIFIED（限定范围） | 6 个不同历史 ZIP SHA 身份已展开并搜索 |
| R2.2.5 `16d478…` 成员搜索 | BLOCKED / NOT SEARCHED | 二进制分片未能本轮取得 |
| R2.2.5 `40ae2…` 成员搜索 | BLOCKED / NOT SEARCHED | 二进制分片未能本轮取得 |
| 其它未发现的历史 Actions artifacts | NOT VERIFIED | 两个旧 Commit 没有可用 run/artifact；已检索可访问 artifact 页 |
| GitHub 仓库外/本地 Library/离线副本 | NOT VERIFIED | 未提供原始定位或文件 |
| R4/R5/R6 接受证据 | NOT VERIFIED | 尚无原始接受记录 |
| 正式条款映射 | NOT STARTED | 不满足来源准入条件 |
| 三份 Phase 0 核心交付物 | NOT STARTED | 不编造缺失条款或接受状态 |

### 下一步需要的具体输入/工具

1. 提供可直接下载的 `16d478…` 与 `40ae2…` 原始 ZIP 文件，或允许取得对应 14 个分片二进制字节的可用只读路径/Artifact。
2. 如原始 R4/R5/R6 文件存放于仓库外、Library、离线归档或其他 repo，提供原始定位或原件。
3. 如存在接受记录，提供原始文件、签署/验证材料及其不可变来源位置。

取得之后，必须分别重建两个旧 ZIP、复算 SHA-256、解压成员并搜索正文；不能以最终 R2.2.5 包或先前报告替代。

---

## 10. 保护与治理边界

本轮没有修改以下对象：

- R2.2.3、R2.2.4 selected、R2.2.4 alternate、R2.2.5 的三个历史归档状态、R2.2.6；
- 历史归档分片、Policy、Schema、Crosswalk、DAG、Registry、Fork Recovery；
- D0 原始 Register 与 Inventory；
- PR #805、#806、#808、#809；
- Genesis、Anchor、Trust Root 对象。

本报告和 Issue #810 的进度评论只用于记录 Phase 0 来源发现证据，不构成原始 Revision 接受、正式 R-01–R-10 disposition、Policy amendment、Freeze、Adoption、Phase 1 授权、Genesis、Trust Root 或实施授权。

**最终结果：** `PARTIAL — INVESTIGATION INCOMPLETE`。已展开归档中的文本成员未发现 R4/R5/R6 原文；两个旧 R2.2.5 变体以及仓库外部来源仍未完成成员级搜索。Phase 0 继续 BLOCKED，Phase 1 不启动。
