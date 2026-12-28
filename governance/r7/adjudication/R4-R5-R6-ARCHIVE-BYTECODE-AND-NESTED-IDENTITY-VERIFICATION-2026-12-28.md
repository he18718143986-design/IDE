# R4/R5/R6 归档成员、嵌套 ZIP 与字节码检查补充报告

日期：2026-12-28
Repository：he18718143986-design/IDE
任务分支：r7/task-p0-identity-closure
本报告前分支 HEAD：80a9f016f1b611656ecd0daccb9ecd39bc26eb1d
范围：最终 R2.2.5/R2.2.6 候选归档直接复核；对 16d478/40ae2 历史归档的固定来源和既有成员索引作核对；对最终 R2.2.5 的 CPython 3.13 字节码常量作本地检查。
结果：PARTIAL — INVESTIGATION INCOMPLETE
规范效力：本报告仅为归档/来源发现技术证据，不构成 R4/R5/R6 接受、条款裁决、Phase 0 完成、D0 PASS 或 Phase 1 授权。

---

## 1. 执行结论

本轮直接从 GitHub Actions 下载并重新检查了 R2.2.5 final 和 R2.2.6 final 两份外层 artifact ZIP 与内层候选 ZIP；随后递归检查可取得的嵌套历史归档，并对最终 R2.2.5 中的 12 个 .pyc 文件进行 Python 3.13.5 marshal/code-object 常量检查。

直接复核的两个内层候选归档 SHA-256 与固定身份一致。递归扫描最终候选归档及可取得的嵌套归档后，覆盖 8 个不同 ZIP 内容身份、28 个 ZIP 出现位置、936 个文件成员出现记录和 898 个可读文本成员；指定 R4/R5/R6 关键词搜索为 0 命中。所有本轮取得的 ZIP 均通过 ZipFile.testzip()，文件成员解压读取未发现 CRC 错误。

最终 R2.2.5 中的 12 个 .pyc 使用 Python 3.13.5 解码，12/12 成功得到 Code Object，递归检查 2,026 个字符串/字节串常量，0 命中。本轮没有执行字节码，仅解析 marshal 结构和常量。

重要限制：上述 12 个最终版 .pyc 不是 16d478 初始归档中 13 个 .pyc 的字节对象。索引中 12 个同名初始成员与最终包相应成员 SHA-256 均不同；初始归档还有一个最终包不存在的 validate_source_traceability.cpython-313.pyc。因此，最终版字节码检查不能替代 16d478 初始归档的 13 项检查。

16d478 和 40ae2 两个外层历史 ZIP 的固定 Commit、14 个分片、重组 SHA-256 及 UTF-8 文本成员搜索数字，已在先前提交的补充报告和成员索引中记录。本轮重新读取并核对这些固定报告/索引，但没有在本轮本地重新取得和重组这两个外层 ZIP。四个历史嵌套 ZIP 仍未解压、未搜索；16d478 的 13 个原始 .pyc 仍未解码、未搜索。

因此，本轮结论为 PARTIAL — INVESTIGATION INCOMPLETE；R4/R5/R6 原始来源身份仍 NOT ESTABLISHED，接受状态仍 NOT VERIFIED，条款映射 NOT STARTED，Phase 0 BLOCKED，Phase 1 NOT STARTED。

## 2. 本轮 GitHub 基线

| 对象 | 本轮读取值 |
|---|---|
| Default branch | main |
| main HEAD | 580aa56c75c6aeb6a9026bbba976424652720a19 |
| Phase 0 task branch | r7/task-p0-identity-closure |
| Task branch HEAD（本报告写入前） | 80a9f016f1b611656ecd0daccb9ecd39bc26eb1d |
| Issue #810 | OPEN；updated_at 2026-12-28T10:23:07Z |
| Issue #811 | OPEN |
| PR #805 | OPEN，非 Draft；base main |
| PR #806 | OPEN / Draft；stacked on #805 |
| PR #808 | MERGED；merge commit 580aa56c75c6aeb6a9026bbba976424652720a19 |
| PR #809 | OPEN / Draft；stacked on #806 |
| main workflow 52090728322 | completed / success |
| PR #808 workflow 52081836626 | completed / success |
| PR #809 historical workflow 52081641940 | completed / failure |
| Tag refs | 本轮 GitHub API 查询为空 |

Issue #810 仍是唯一主治理台账。既有 comment 8117679180 只授予有边界的 GitHub 执行操作，不构成规范接受、Policy amendment、Freeze、Adoption、Genesis 或 Trust Root 权限。Issue #811 的 Authority Evidence Gate 仍未关闭，R-01–R-10 未取得正式 disposition。

## 3. 本轮直接取得的最终候选归档

| 对象 | 外层 artifact bytes | 外层 artifact SHA-256 | 内层候选 bytes | 内层候选 SHA-256 | 外层 ZIP integrity |
|---|---:|---|---:|---|---|
| R2.2.5 final，artifact 17961520682 | 10,703,253 | d06bf8b0011f1e78c1ad31477e41e803a98ddb3523e27b8cc441bbee1cd08dbc | 10,746,746 | 271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c | PASS |
| R2.2.6 final，artifact 17968284287 | 21,165,165 | eff4706078cc58a87703b225c7993e377d8ada2f3626479b12442ded0ddc14ac | 13,528,825 | dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c | PASS |

内层候选 ZIP 的 SHA-256 与其固定候选归档身份一致。外层 Actions artifact ZIP 身份和内层候选 ZIP 身份分别记录，不相互替代。

## 4. 最终候选及可取得嵌套归档的递归扫描

对内层候选 ZIP 与其中可取得的嵌套 ZIP 递归读取成员。每个已读取成员均实际解压/读取原始字节，记录长度、CRC-32、SHA-256；嵌套 ZIP 以精确成员字节 SHA-256 关联其内容身份，保留父归档成员路径作为来源出现记录。

| 指标 | 本轮实测 |
|---|---:|
| 不同 ZIP 内容身份（含递归嵌套包） | 8 |
| ZIP 出现位置 | 28 |
| 文件成员出现记录 | 936 |
| 可读文本成员 | 898 |
| 嵌套 ZIP 成员出现记录 | 26 |
| 不同嵌套 ZIP 内容身份 | 6 |
| R4/R5/R6 搜索命中 | 0 |
| 已取得 ZIP 的结构/CRC 错误 | 0 |

搜索词（大小写不敏感）：R4、R5、R6、Revision 4、Revision 5、Revision 6、Stagent Revision 4、Stagent Revision 5、Stagent Revision 6、R6-AC-10、Rev IV、Rev V、Rev VI。

六个不同嵌套 ZIP 内容身份：

| 嵌套归档 | bytes | SHA-256 | CRC-32 |
|---|---:|---|---|
| Preserved R2 | 201,625 | f366679cc12d74bb161944c6bc7c5fdb798143ed157dd7a08a291492e792a4ff | ae95ad8a |
| Preserved R2.1 | 437,220 | 61218cdfd9f49dd1fa8b640da48d4a25d0925b1d255d2f060c2ceac5e023ff28 | e04edb56 |
| Preserved R2.2 | 922,758 | d1aa5a6dc12d74bb161944c6bc7c5fdb798143ed157dd7a08a291492e792a4ff | 6bd3b6cc |
| Preserved R2.2.3 | 1,894,950 | b8a725971020f591087060c3d1e94acfb16c5178161b8271cccbe69b5bad50f3 | e122feb1 |
| R2.2.4 selected | 3,879,175 | d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9 | 148ff172 |
| R2.2.4 alternate | 3,804,599 | 1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea | 365c84d8 |

上述六个嵌套 ZIP 来自最终 R2.2.5/R2.2.6 候选包中的实际成员。它们不是 16d478 或 40ae2 中尚未解析成员的替代来源。

## 5. CPython 3.13 字节码常量检查

本轮从 R2.2.5 final（SHA-256 271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c）实际提取 12 个 .pyc：

- 解释器：Python 3.13.5；文件名标记 cpython-313；magic number f30d0d0a。
- marshal 解码：12/12 成功。
- 顶层对象：12/12 为 CodeType。
- 检查范围：递归遍历每个 Code Object 的 co_consts，包括嵌套 Code Object；未执行字节码。
- 字符串/字节串常量：2,026。
- R4/R5/R6 指定关键词命中：0。

16d478 初始归档固定成员索引 Blob 549071a2ff9437d70b25a53b3f5bf48c557b2b25 列出 13 个 .pyc。将其中 12 个同名文件与最终 R2.2.5 包中的对应成员比较，12/12 SHA-256 全部不同；validate_source_traceability.cpython-313.pyc 仅出现在初始归档索引，最终包不存在。因此本节结果不能推广到初始归档的 13 个原始字节码成员。

## 6. 16d478 / 40ae2 历史外层归档：既有记录与限制

以下为本轮重新读取的固定报告/索引所记录结果。本轮没有本地重新取得并重组这两个外层 ZIP 的确切字节，因此它们标记为既有已提交证据，不冒充本轮重新执行。

| 历史归档 | 固定来源 Commit | bytes | ZIP SHA-256 | 已记录文本成员搜索 | 命中 |
|---|---|---:|---|---:|---:|
| 16d478 initial ingest | 6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14 | 7,148,994 | 16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a | 362 | 0 |
| 40ae2 regenerated / publication pending | adcc45ec20253444be61c93415ffd4f04e09d054 | 10,643,009 | 40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812 | 625 | 0 |

对应固定索引：
- 16d478：R2.2.5-16D478-ARCHIVE-MEMBER-INDEX.json，Blob 549071a2ff9437d70b25a53b3f5bf48c557b2b25。
- 40ae2：R2.2.5-40AE2-ARCHIVE-MEMBER-INDEX-V2.json，Blob 361cf17d1f9e451bbec0ca941b710789ea6d13d4。
- 归档成员搜索补充报告（二）：Blob e07b39fb0accf22a71e28ead6e24a687a260772e。

两个历史归档各仍有两个嵌套 ZIP 成员未解压：

| 外层归档 | 嵌套成员 | 解压长度 | 预期 CRC-32 | 成员 SHA-256 | 状态 |
|---|---|---:|---|---|---|
| 16d478 | preservation/candidate-r2.2.3/...R2.2.3.zip | 1,894,950 | e122feb1 | 未取得 | NOT DECOMPRESSED / NOT SEARCHED |
| 16d478 | preservation/candidate-r2.2.4/...R2.2.4.zip | 3,804,599 | 365c84d8 | 未取得 | NOT DECOMPRESSED / NOT SEARCHED |
| 40ae2 | preservation/candidate-r2.2.3/...R2.2.3.zip | 1,894,950 | e122feb1 | 未取得 | NOT DECOMPRESSED / NOT SEARCHED |
| 40ae2 | preservation/candidate-r2.2.4-alternate/...R2.2.4.zip | 3,804,599 | 365c84d8 | 未取得 | NOT DECOMPRESSED / NOT SEARCHED |

最终候选包中存在相同代际、相同长度或相同 CRC 的 R2.2.3/R2.2.4 ZIP，但这不足以证明其与上述四个旧成员为同一字节对象。旧成员缺少已独立验证的成员 SHA-256；不得用同名或 CRC 相同的其他归档替代。

GitHub Actions artifact inventory 本轮分页读取到 165 个 artifact；其中大体积可下载候选归档只覆盖 R2.2.5 final 和 R2.2.6 归档变体。对 16d478 固定 Commit 6c2c1dcd 和 40ae2 固定 Commit adcc45ec 的 commit-workflow-run 查询没有返回对应 run。当前 GitHub 连接器的文本接口不能直接把二进制 Git Blob 交付给本地解压环境；因此这四个旧嵌套 ZIP 和 16d478 的 13 个原始 .pyc 继续保持未解压/未搜索，而不是用其他归档推断。

## 7. R4/R5/R6 原始来源发现结论

在本轮直接搜索的 898 个最终候选/可取得嵌套归档文本成员中，未发现 R4/R5/R6 指定关键词。此前固定报告还记录 16d478 的 362 个文本成员与 40ae2 的 625 个文本成员均为 0 命中；但两个历史外层 ZIP 和未解析成员的完整本地复现尚未完成。仓库外、Library、离线副本、其他仓库及未提供的接受签署文件亦未覆盖。

| 项目 | 状态 |
|---|---|
| R4 原始来源身份 | NOT ESTABLISHED |
| R5 原始来源身份 | NOT ESTABLISHED |
| R6 原始来源身份 | NOT ESTABLISHED |
| R4/R5/R6 原始接受记录 | NOT VERIFIED |
| 已搜索文本成员 | 0 命中（仅限所列范围） |
| 四个历史嵌套 ZIP | NOT DECOMPRESSED / NOT SEARCHED |
| 16d478 的 13 个原始 .pyc | NOT DECODED / NOT SEARCHED |
| R4→R5→R6 条款映射 | NOT STARTED |
| 三份 Phase 0 核心交付物 | NOT STARTED |

不能把限定范围的文本阴性搜索解释成 R4/R5/R6 在历史上不存在。也不能从 R2.2.5/R2.2.6 的候选名称、继承说明、PR 状态或 CI 结果推定任何 Revision 已获接受。

## 8. Phase 0 与 R-7 Gate

| Gate | 状态 | 说明 |
|---|---|---|
| R4/R5/R6 原始来源身份 | BLOCKED | 尚未定位原始 Revision 文档 |
| 接受者身份、权限和范围 | NOT VERIFIED | 未取得原始接受文书 |
| 历史归档成员搜索 | PARTIAL | 多组归档文本无命中；四个旧嵌套 ZIP 与 13 个初始 .pyc 未搜索 |
| R4→R5→R6 条款映射 | NOT STARTED | 来源身份准入条件未满足 |
| Phase 0 三份核心交付物 | NOT STARTED | 不编造条款和接受范围 |
| Phase 0 独立复核 | NOT STARTED | 原始来源集合尚未固定 |
| Phase 1 | NOT STARTED | Phase 0 未完成 |

R-7 继续 NOT COMPLETE；D0 继续 BLOCKED — NOT PASSED。

## 9. 操作与权限边界

本报告仅记录本轮实际复核和已提交历史索引的限制。没有修改 D0 原始 Register/Inventory、R2.2.3–R2.2.6 候选、历史归档分片、Policy、Schema、Crosswalk、DAG、Registry、Fork Recovery、PR、Genesis、Anchor 或 Trust Root。没有创建 R2.2.7，没有进行条款映射或接受裁决，没有启动 Phase 1。

**最终结果：PARTIAL — INVESTIGATION INCOMPLETE。**