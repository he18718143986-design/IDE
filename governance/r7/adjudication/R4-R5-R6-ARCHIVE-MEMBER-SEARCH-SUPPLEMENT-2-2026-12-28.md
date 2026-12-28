# R4/R5/R6 历史归档成员级搜索补充报告（二）

**日期：** 2026-12-28  
**仓库：** `he18718143986-design/IDE`  
**主治理台账：** Issue #810  
**任务分支：** `r7/task-p0-identity-closure`  
**本报告前任务分支 HEAD：** `3417cdc5971045c203659b004763818d6e2edf77`  
**阶段：** Revision 7 Phase 0 — Immutable Baseline Reconstruction  
**结果：** `PARTIAL — INVESTIGATION INCOMPLETE`  
**规范效力：** 本报告和成员索引均为来源发现/技术证据，不构成 R4/R5/R6 接受、规范裁决、Phase 0 完成或 Phase 1 授权。

---

## 1. 执行摘要

本轮补齐了第一份历史归档成员级搜索补充报告留下的两个 R2.2.5 历史归档变体：

1. Initial ingest：`16d478…`，固定来源 Commit `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14`。
2. Regenerated / publication pending：`40ae2…`，固定来源 Commit `adcc45ec20253444be61c93415ffd4f04e09d054`。

两份归档均从各自固定 Commit 的 14 个二进制 Git Blob 分片重新取得；每个分片均重新检查原始字节长度及 Git Blob SHA-1；按 `ARCHIVE-PARTS.json` 的顺序拼接后，独立重算完整 ZIP SHA-256，两个结果均与各自 Manifest 声明一致。

随后执行 ZIP 成员解压、CRC-32、成员 SHA-256、嵌套 ZIP 递归发现和文本正文/文件名搜索：

| 历史归档 | ZIP SHA-256 | 字节数 | 顶层 ZIP 成员 | 递归成员出现次数 | 文本成员已搜索 | 文本命中 |
|---|---|---:|---:|---:|---:|---:|
| R2.2.5 initial ingest | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` | 7,148,994 | 152 | 383 | 362 | 0 |
| R2.2.5 regenerated pre-publication | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` | 10,643,009 | 153 | 641 | 625 | 0 |

对两份归档使用相同的大小写不敏感检索词：

- `R4`、`R5`、`R6`
- `Revision 4`、`Revision 5`、`Revision 6`
- `Stagent Revision 4`、`Stagent Revision 5`、`Stagent Revision 6`
- `R6-AC-10`
- `Rev IV`、`Rev V`、`Rev VI`

**结果：两份归档本轮实际搜索到的 987 个 UTF-8 文本成员出现记录均为 0 命中。**

这只证明上述两个固定归档中已成功解压并读取的文本成员未命中这些搜索词。不能据此证明归档全集、仓库外部、Library、离线介质或签署记录中不存在 R4/R5/R6。

## 2. 归档身份和分片核验

### 2.1 R2.2.5 initial ingest — 16d478

| 字段 | 实际核验值 |
|---|---|
| Source Commit | `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14` |
| Manifest path | `governance/r7/candidates/R2.2.5/distribution/ARCHIVE-PARTS.json` |
| Manifest Git Blob SHA-1 | `efc02cd08b2551a99dfc1148bcb0b00563e5f426` |
| 分片数 | 14 |
| 各分片长度 | 13 × 513,000 bytes；末片 479,994 bytes |
| 拼接字节长度 | 7,148,994 |
| Manifest 声明 Archive SHA-256 | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` |
| 本轮重算 Archive SHA-256 | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` |
| 14/14 Git Blob SHA-1 与长度 | PASS |

### 2.2 R2.2.5 regenerated / publication pending — 40ae2

| 字段 | 实际核验值 |
|---|---|
| Source Commit | `adcc45ec20253444be61c93415ffd4f04e09d054` |
| Manifest path | `governance/r7/candidates/R2.2.5/distribution/ARCHIVE-PARTS.json` |
| Manifest Git Blob SHA-1 | `5cad085f2f7201e22d53328e5ea9414233505f6f` |
| 分片数 | 14 |
| 各分片长度 | 13 × 760,215 bytes；末片 760,214 bytes |
| 拼接字节长度 | 10,643,009 |
| Manifest 声明 Archive SHA-256 | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` |
| 本轮重算 Archive SHA-256 | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` |
| 14/14 Git Blob SHA-1 与长度 | PASS |

Git Blob SHA-1 仅用于验证分片对象身份；Archive SHA-256 是对重组后的 ZIP 原始字节独立计算。两者没有互相替代。

## 3. 成员级解压和搜索结果

### 3.1 16d478

成员索引：

`governance/r7/adjudication/phase0-archive-member-index/R2.2.5-16D478-ARCHIVE-MEMBER-INDEX.json`

- Blob SHA：`549071a2ff9437d70b25a53b3f5bf48c557b2b25`
- 归档成员索引记录 383 个成员出现记录（包括已递归展开的嵌套成员）。
- 362 个 UTF-8 文本成员完成正文/文件名搜索；0 命中。
- 6 个嵌套 ZIP 成员被发现。
- 其中 2 个嵌套 ZIP 未由本轮 DEFLATE 解析器成功解压：
  - `preservation/candidate-r2.2.3/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.3.zip`
  - `preservation/candidate-r2.2.4/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.4.zip`
- 13 个 `.pyc` 编译缓存被识别为二进制/非文档成员，未作正文文本搜索。
- 对成功提取的成员，索引保存长度、SHA-256、CRC-32 预期/实际值及搜索状态。

### 3.2 40ae2

成员索引：

`governance/r7/adjudication/phase0-archive-member-index/R2.2.5-40AE2-ARCHIVE-MEMBER-INDEX-V2.json`

- Blob SHA：`361cf17d1f9e451bbec0ca941b710789ea6d13d4`
- 归档成员索引记录 641 个成员出现记录（包括已递归展开的嵌套成员）。
- 625 个 UTF-8 文本成员完成正文/文件名搜索；0 命中。
- 14 个嵌套 ZIP 成员出现记录。
- 其中 2 个嵌套 ZIP 未由本轮 DEFLATE 解析器成功解压：
  - `preservation/candidate-r2.2.3/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.3.zip`
  - `preservation/candidate-r2.2.4-alternate/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.4.zip`
- 其余已成功提取的成员均在索引中记录长度、SHA-256、CRC-32 和搜索状态。
- 旧版 `R2.2.5-40AE2-ARCHIVE-MEMBER-INDEX.json` 仍保留，V2 是本轮重新提取的独立补充；未覆盖旧索引。

### 3.3 搜索规则和限制

搜索词按 UTF-8 可读文本成员的文件名和正文进行大小写不敏感匹配。ZIP 嵌套归档递归处理，保留父归档成员路径。对于解压失败的成员，不继承其他归档中相同文件名或校验清单中的摘要来冒充本次直接字节验证；这些成员保持未搜索/未解压状态。

本轮两个归档的可读文本成员合计为 987 个成员出现记录，0 命中。相同内容可能在不同归档出现，因此该数不是全球唯一文件数。

## 4. 与此前归档搜索覆盖的关系

此前的第一份补充报告已记录 8 个不同 ZIP SHA-256 身份的限定成员搜索结果：898 个文本成员出现记录，0 命中。当前报告另补充 16d478 和 40ae2 两个独立历史归档身份：

- 16d478：362 个可读文本成员，0 命中；
- 40ae2：625 个可读文本成员，0 命中。

各报告保留各自归档和成员路径的上下文；不能把总数简单视为唯一文件数，也不能把两个补充索引之外的来源视为已经搜索。

## 5. R4/R5/R6 来源发现结论

| 问题 | 当前结果 |
|---|---|
| R4 原始文件身份 | `NOT ESTABLISHED` |
| R5 原始文件身份 | `NOT ESTABLISHED` |
| R6 原始文件身份 | `NOT ESTABLISHED` |
| R4/R5/R6 原始接受记录 | `NOT VERIFIED` |
| 已搜索归档文本成员中的 R4/R5/R6 命中 | 0 |
| 两个本轮新增历史归档成员搜索 | 已完成可读文本部分；仍有未解压/未搜索成员 |
| 逐条款映射 | `NOT STARTED` |
| 三份 Phase 0 核心交付物 | `NOT STARTED` |

不根据后续候选中的摘要、继承描述、PR 状态或 CI 结果推定任何 Revision 的设计接受或规范接受。

## 6. 未覆盖范围和后续证据请求

以下事项仍未完成：

1. 每个归档均有 2 个嵌套 ZIP 成员未由当前解析器解压。需要对这些确切成员字节使用独立、兼容的 ZIP/DEFLATE 实现再提取、重新计算 SHA-256/CRC 并搜索。
2. 16d478 的 13 个 `.pyc` 未作文本搜索；它们是编译缓存，不是已确认的规范文本，但仍应保留在成员清单并记录不搜索理由。
3. 仍未覆盖仓库外部、Library 原始对象、离线介质、其他仓库、未提供的附件和原始签署接受记录。
4. 本轮搜索为指定关键词全文搜索，不替代未来对原始 R4/R5/R6 文件的结构化来源身份核验。

如果后续工具不能解压某成员，必须维持 `NOT DECOMPRESSED / NOT SEARCHED`，不能把未命中写成已验证的阴性结果。

## 7. 阶段与权限状态

- Phase 0：`BLOCKED — INVESTIGATION INCOMPLETE`。
- Phase 1：`NOT STARTED`。
- R4/R5/R6 原始来源：`NOT ESTABLISHED`。
- R4/R5/R6 接受状态：`NOT VERIFIED`。
- D0：`BLOCKED — NOT PASSED`。
- P0-A / P0-D：保持 `BLOCKED`。
- R-7：`NOT COMPLETE`。

本轮仅新增两份归档成员身份索引和本补充报告至既有任务分支，并更新 #810 的事实进度。没有修改 R2.2.3/R2.2.4/R2.2.5/R2.2.6 历史候选、归档分片、Policy、Schema、Crosswalk、DAG、Registry、Fork Recovery 或 D0 原始交付物。没有创建 R2.2.7，没有进行条款映射、规范接受、Freeze、Genesis、Trust Root 或 Phase 1。

**最终结果：** `PARTIAL — INVESTIGATION INCOMPLETE`。
