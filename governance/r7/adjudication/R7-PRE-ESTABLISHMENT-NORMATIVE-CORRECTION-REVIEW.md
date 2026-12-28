# R-7 成立前规范更正审查与授权方案

**文件性质：** 正式审查/授权提请稿（Proposal for Review and Authorization）  
**审查日期：** 2026-12-28  
**审查范围：** 现行 Policy v1.1.0 / 选定 R2.2.5 基线、R2.2.6 分歧、Candidate Identity Manifest、E0/Genesis/Initial Anchor 绑定、后续生命周期规范缺口  
**当前状态：** `PROPOSAL ONLY — NOT NORMATIVE — NOT AUTHORIZED — NO NEW CANDIDATE GENERATED`

---

## 1. 提请决定的结论

建议采用以下技术路线，但本文件本身不构成规范授权、Policy Freeze、Genesis adoption 或候选包生成授权：

1. **保留所选 R2.2.5 归档作为当前更正基线。** 继续使用当前仓库所指向、已从 14 个远程 Git Blob 重建并复核的 R2.2.5 归档身份：SHA-256 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`，大小 `10,746,746` bytes。它是本方案选定的修正输入，不宣称它消除了所有历史同名归档疑点。
2. **不把 R2.2.6 的新增 Schema 语义并入后继候选。** 明确排除新增必填字段 `decision_time_precision` 及其对 Model B Selection Record 验证语义的影响；后继候选应从选定 R2.2.5 的 Schema 内容和 2/2 版本基线开始，再只加入经授权的闭包更正。
3. **不把 R2.2.6 重新解释成“纯打包/证据子包”。** R2.2.6 的归档身份可以验证，但其 Model B Schema 确实改变了校验语义，且 Schema Version Matrix 与 Policy/Genesis lineage 对同一 `(1.1.0, 2, 2)` 元组的候选映射冲突。应将它保留为历史候选记录，并在正式决议中说明它不是本次拟采用的规范基线；不得抹去、覆盖或把其历史分类伪装成已经解决。
4. **准备一个新的、不可变的后继候选包，但暂不分配候选版本号。** 仅在本方案的规范决定和授权路径获确认后，才生成一个新的候选身份、新归档、新摘要和完整证据索引。不得推定该版本为 `R2.2.7`。
5. **采用 Option C 混合 Candidate Identity Manifest 作为推荐设计。** 但 Manifest 的完整性必须由 Policy 授权的封闭制品分类目录（Normative Artifact Catalogue，简称 NAC）定义；Manifest 不能自己证明自己列全了所有规范制品。
6. **把规范内容摘要与分发 ZIP 摘要分开。** Manifest 绑定规范文件集合；分发归档的 SHA-256/长度通过独立 Archive Attestation 记录，避免 ZIP 包含 Manifest、Manifest 又承诺 ZIP 所造成的自引用。
7. **P0-E 生命周期合约另列一条明确工作流。** 本次最小候选更正优先修复 P0-A/P0-D 的候选身份及 Genesis 绑定问题；P0-E 的签名继任/撤销/暂停工具、Registry 跨版本交接、生命周期 DAG 仍是完整 R-7 生命周期的阻塞项，不得因绑定了现存文件就宣称其语义缺口已经解决。若正式授权者决定将 P0-E 一并纳入同一候选，必须逐项授权并相应扩展审查/测试范围。

**当前建议：暂不生成新候选包。** 先对第 8 节的规范决定请求作出明确 disposition，并确认第 7 节所述的成立前授权路径。当前文档完成的是审查方案，不是授权决定。

---

## 2. 已核实的基线与问题

### 2.1 R2.2.5 基线

当前选定 R2.2.5 包声明：

- Policy ID：`STAGENT-R7-BOOTSTRAP-POLICY`
- Policy version：`1.1.0`
- Document Schema / Predicate Schema：`2 / 2`
- 候选状态：`DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`
- Trust Root：`NOT_ESTABLISHED`
- Implementation authorization：`NONE`

选定归档的 SHA-256 为 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`。其 Policy canonical bytes 为 129,991 bytes，canonical SHA-256 为 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`，domain-separated Policy Digest 为 `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`。

注意：历史记录中另有一份原始字节尚未取得的同名 R2.2.5 归档线索（摘要前缀 `40ae2…`），其报告的 payload 数量为 151，与当前选定归档的 164 项不一致。该历史线索仍未解决。本方案只能声称以当前选定、可重建且摘要已复核的 R2.2.5 归档为输入，不能声称所有历史同名 R2.2.5 归档已被统一或排除。

### 2.2 R2.2.6 不应进入本次采用基线

R2.2.6 的归档 SHA-256 为 `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`，大小 `13,528,825` bytes。Policy JSON/canonical bytes/Policy Digest 与 R2.2.5 相同，但：

- Schema Version Matrix 把 `(Policy 1.1.0, Document Schema 2, Predicate Schema 2)` 映射为 `R2.2.6`；
- Policy version matrix、required Genesis package 和 bootstrap DAG 的 P artifact lineage 仍指向 R2.2.5；
- `schemas/model-b-selection-record.schema.json` 新增必填 `decision_time_precision`，但仍标记 Schema version 2；
- 同一记录在 R2.2.5 与 R2.2.6 Schema 下的验证结果因该字段而不同。

因此，R2.2.6 不是可以在不作规范说明的情况下视作“只重新打包”的子包。拟议后继候选应排除该字段语义及该候选矩阵映射，同时保留 R2.2.6 的原始分支、提交、归档、摘要和审查记录。正式决议应表达“本次不选择 R2.2.6 作为 Genesis 采用基线”，而不应声称 R2.2.6 从未存在或其语义变化只是证据性变化。

### 2.3 P0-A 至 P0-E 当前结论

| 项目 | 当前裁定 | 对本方案的影响 |
|---|---|---|
| P0-A 候选身份 | **BLOCKED** | 需明确选定 R2.2.5 为更正输入，并在新候选中消除 Policy/Schema/Candidate 映射歧义 |
| P0-B 成立前 Freeze | **规范语义 PASS（范围有限）**；实际执行 NOT VERIFIED | E0 是技术性签名前冻结机制；不推定另有 PO 或通用审查审批门；实际 claimant-bound E0、IDV、ACCTV、KEYBIND 尚无证据 |
| P0-C 权限模型 | **内部 Model B 语义 PASS（范围有限）**；外部/现实建立 NOT VERIFIED | Founder Claimant 在建立前没有权力；仓库管理员、Registry Writer、AI、CI 均不因此取得规范权力 |
| P0-D Genesis 绑定 | **BLOCKED** | 目前强制绑定未覆盖完整 Schema inventory、每个 Schema 的字节身份、完整候选包及所有规范依赖 |
| P0-E 后续演进 | **BLOCKED** | 签名继任/撤销/暂停文书、Registry 跨版本交接和生命周期 DAG 尚不完整 |

上述 PASS 均为限定范围的规范解释，不代表实际身份验证、签名、Anchor、Registry State Recognition 或 Trust Root 已经完成。

---

## 3. 更正项目分类

所有更正必须带有唯一主分类，不得把设计偏好写成既有 Policy 要求：

- **EXISTING POLICY REQUIREMENT**：能指向现行 Policy 的确切条款。
- **EXISTING CONTRACT CLARIFICATION**：只把已有义务明确化，不增加主体、字段、状态、义务或拒绝条件。
- **PROPOSED NORMATIVE CHANGE**：新增或改变必填字段、规范制品类别、身份摘要、绑定关系、状态、转换、权力或拒绝条件。
- **DESIGN CHOICE**：Policy 未指定的技术实现选择；一经写成强制要求就可能成为规范变更。

| ID | 更正项 | 主分类 | 审查 disposition / 备注 |
|---|---|---|---|
| C-01 | 以选定 R2.2.5 归档为本次更正输入 | DESIGN CHOICE（与现行 Policy 的 R2.2.5 指向一致） | 需在正式决议中明确选择；不声称历史同名归档疑点已消失 |
| C-02 | R2.2.6 不作为本次 Genesis 采用基线；不导入 `decision_time_precision` 新语义 | PROPOSED NORMATIVE DISPOSITION | 需要正式记录候选选择结果；不把 R2.2.6 重标为纯打包子包 |
| C-03 | Policy 授权的封闭 Normative Artifact Catalogue（NAC）作为完整性根 | PROPOSED NORMATIVE CHANGE | 现有 Schema catalog 及合同引用未证明已形成完整、权威的规范制品闭包 |
| C-04 | Option C Candidate Identity Manifest | PROPOSED NORMATIVE CHANGE | 现行 Genesis/E0/Anchor 没有强制要求这一完整 Manifest 引用 |
| C-05 | Manifest 内的稳定 artifact ID、类型、版本、路径、字节长度、原始字节 SHA-256、依赖边及确定性排序 | DESIGN CHOICE（被采纳为必填后属于规范合同） | 必须有字段/规范、规范化和校验规则；路径和版本标签不能替代摘要 |
| C-06 | E0 必须引用 Candidate Identity Manifest 及其 digest profile | PROPOSED NORMATIVE CHANGE | 不能擅自复用现有 E0 `manifest_digest` 字段的含义；需新增明确、无歧义的引用字段 |
| C-07 | Genesis Declaration 必须引用同一 Manifest identity | PROPOSED NORMATIVE CHANGE | 必须能从签名 Genesis 唯一恢复候选及其规范文件闭包 |
| C-08 | Initial Anchor 必须强制承诺同一 Manifest identity | PROPOSED NORMATIVE CHANGE | 现有可扩展 digest map 不等于强制包含 Manifest key |
| C-09 | 分发 ZIP SHA-256/长度单独记录在 Archive Attestation | DESIGN CHOICE；若设为必须被 E0/Genesis/Anchor 承诺则相应字段为 PROPOSED NORMATIVE CHANGE | 分离 normative payload digest 与 archive digest，禁止循环摘要 |
| C-10 | 旧 Genesis 不回填新 Manifest，不追溯宣称已绑定新字段 | EXISTING CONTRACT CLARIFICATION | 维持历史记录原始含义；新绑定前瞻适用 |
| C-11 | P0-E typed lifecycle instruments、Registry handoff、lifecycle DAG | PROPOSED NORMATIVE CHANGE | 独立审查和授权范围；不得借由 Manifest 绑定现存文件而声称这些合同已完整 |

**分类纪律：** 除非能指出确切 JSON Pointer、Schema 字段或 Crosswalk/DAG 合同，否则不得将 C-03、C-04、C-06、C-07、C-08 或 C-11 标记为 EXISTING POLICY REQUIREMENT。

---

## 4. 推荐的规范设计

### 4.1 建立 Policy 授权的完整性根：NAC

Manifest 不能自己决定哪些文件算“全部规范文件”。建议在新 Policy 版本内增加一个受 Policy digest 保护的 Normative Artifact Catalogue（NAC），或者在 Policy 内以精确内容摘要引用一个独立、版本化的 NAC 文件。二者择一，且必须在规范中明确。

NAC 至少定义：

1. 规范制品类别及稳定的 artifact type / artifact ID 规则；
2. 必须纳入的 Policy、Document Schema、Predicate Schema、Crosswalk、Registry protocol/event/snapshot contracts、Fork Recovery contracts、bootstrap DAG，以及其他由 Policy 明确作为规范依赖的文件类别；
3. 每类制品的纳入规则、引用闭包规则、允许/禁止的外部引用；
4. 哪些文件属于规范内容，哪些属于 source/provenance 证据，哪些属于测试/验证结果，哪些只是分发包装；
5. 未分类但改变规范语义的文件、未知 artifact type、缺失制品、重复 identity、悬空引用和依赖环的 fail-closed 规则。

NAC 的授权来源必须是 Policy 本身或 Policy 明确承认的受摘要保护的规范目录。候选 Manifest 只能按 NAC 列出实例并承诺其字节，不能自行扩充或缩减 NAC 的范围。

### 4.2 Option C 混合 Manifest 的最小信息模型

以下为待审的概念结构，不是已采用 Schema：

- **Envelope**：manifest type、manifest schema version、digest profile、candidate ID、parent candidate identity、候选分类；
- **Policy identity**：Policy ID/version、canonicalization profile、canonical bytes SHA-256、domain-separated Policy Digest；
- **Inventory authority**：NAC ID/version/content digest；
- **Normative inventory**：每个规范文件的 stable artifact ID、artifact type、declared version、normalized relative path、byte length、raw-byte SHA-256；
- **Dependency graph**：artifact ID 之间的有向依赖边；每条边目标必须存在，图必须无环；
- **Schema inventory root**：Document Schema 与 Predicate Schema 分别有完整清单和独立 inventory digest；
- **Candidate lineage**：父候选身份、source commit、overlay/materialization lineage、source manifest、ordered parts、payload inventory 的精确身份；
- **Evidence/provenance references**：独立测试、日志、CI、重建记录等，和规范内容身份分区，不能把证据扩展伪装成规范文件；
- **Archive identity reference**：引用独立 Archive Attestation，而不是在 Manifest 内放入包含该 Manifest 的 ZIP digest。

规范化至少应规定：UTF-8/Unicode 处理、键和数组顺序、数字表示、重复 JSON key 拒绝、路径规范化、大小写冲突、符号链接和目录穿越处理、null/absent/empty 的不同含义、digest 算法与 domain separation、算法迁移规则。若采用 JCS 或其他 canonicalization，必须写明确切 profile 和跨语言测试向量，不能只写“canonical JSON”。

### 4.3 建议的无环绑定顺序

建议采用以下有向、无回边的身份链：

```text
Policy（授权 NAC / inventory rules）
               │
               ▼
NAC（规范制品类别与完整性规则）
               │
               ▼
精确规范文件字节 + 每文件 raw digest
               │
               ▼
Candidate Identity Manifest
               │
               ├── Schema Inventory Digest
               └── Normative Payload / Manifest Digest
                              │
                              ▼
分发 ZIP 构建 ──► Archive Attestation（ZIP SHA-256 + length + Manifest digest）
                              │
                              ▼
E0（冻结同一 Manifest digest；并按获准规则绑定 Archive Attestation）
                              │
                              ▼
Genesis Declaration + signature（引用同一 Manifest、E0、Policy）
                              │
                              ▼
Initial Anchor（对 Manifest、E0、Declaration、signature 作强制摘要承诺）
                              │
                              ▼
Registry append-only State Recognition
```

关键规则：

- Manifest 的 inventory 根由 NAC 授权，不由 Manifest 自己定义。
- Manifest 不包含自身 digest，也不包含“包含 Manifest 的 ZIP”的 digest。
- ZIP 归档 SHA-256 是分发字节身份，不等同于 normative payload digest。
- Archive Attestation 在 ZIP 构建后产生，位于 ZIP 之外；它引用 Manifest digest 和确切 ZIP SHA-256/长度。
- E0、Genesis、签名、Anchor、Registry 事件均是 Manifest 下游记录，不纳入 Manifest 的规范文件集合。
- E0、Genesis 和 Initial Anchor 对 Manifest 必须引用**同一** digest/profile；任何交叉候选身份替换均拒绝。
- Policy digest、Schema Inventory Digest、Manifest digest、Archive SHA-256、source commit 和 evidence-bundle digest 必须分别命名、分别验证，不能互相替代。

### 4.4 E0、Genesis、Initial Anchor 的建议绑定范围

| 对象 | 现有契约已覆盖 | 建议新增强制承诺（均属提案） |
|---|---|---|
| E0 | Policy ref/digest、Policy/Schema version tuple、冻结时间及既有 IDV/ACCTV/KEYBIND 顺序 | Manifest ref、Manifest digest、digest profile、NAC identity；若正式决定 ZIP 也是冻结对象，则再强制 Archive Attestation ref/digest |
| Genesis Declaration | Policy ref、Scope Manifest ref、E0 ref，以及 BP-02 所需 Policy identity/version 和 Schema version labels | Candidate ID、Manifest ref/digest/profile、Schema Inventory Digest；必要时引用 Archive Attestation |
| Initial Anchor | Policy canonical bytes/digest、Scope、E0、Declaration、signature、E1 等现有必需组件 | 具名且强制的 Manifest digest；与 E0/Genesis 相同的 Archive Attestation（若批准）；不得只依赖可选 digest map |

不要把现有 `e0_component_digest_set` 的任意键扩展能力解释为它已经强制绑定了 Schema/package。新字段、字段语义和强制性必须体现在相应 Schema、Crosswalk、BP/Predicate、DAG 和 Anchor 合同中，并交叉验证。

### 4.5 Schema 与版本兼容

- 本次不沿用 R2.2.6 新增的 `decision_time_precision` 语义。
- 一旦新 Manifest/E0/Genesis/Anchor 合同导致 Schema 校验语义变化，必须按版本规则发布新 Schema identity；不能在仍声明 Schema 2 时静默改变必填字段。
- Policy 版本、Document Schema 版本、Predicate Schema 版本和 Candidate revision 的具体新值全部留待正式授权决定；本提案不命名或预定任何版本号。
- Policy version matrix、Schema version matrix、required Genesis package、DAG P artifact、Crosswalk、Registry/Fork Recovery contracts 和 source locks 必须引用同一 candidate/Policy/Schema identity。
- 同一 `(Policy version, Document Schema version, Predicate Schema version)` 元组不能映射到两个互相矛盾的 Candidate ID；若设计上允许多个候选分支，必须以显式、被授权的 lineage/discriminator 区分。

---

## 5. P0-E 后续生命周期更正：单独决策，不隐式并入

P0-E 当前已有 append-only、no-history-rewrite、权限分离、外部 Anchor 原则和三种 Fork Recovery 路径，但尚未形成完整的签名继任/撤销/暂停合同、Registry 跨版本交接和生命周期 DAG。

建议将其列作独立的规范工作流，至少审查：

1. typed、signed supersession / revocation / suspension / resumption instrument 的字段、签名、权力依据、scope、前后 Policy identity、有效时间及外部 Anchor；
2. Registry event 必须核验被引用 instrument 内部的 predecessor/successor Policy ID/version/digest、authority decision、scope、effective time 和签名，而不只是核对 `artifact_type`；
3. Registry event/snapshot 对新 Policy/Schema 版本的跨版本读取、写入、迁移和 handoff；
4. 生命周期 DAG 的 proposal → authority decision → successor validation → independent verification → anchoring → append-only Registry event → effective-version recognition 转换；
5. suspension、revocation、supersession、fork conflict、rollback/recovery 的模式化证据和拒绝条件；
6. predecessor 不可变、历史签名不被追溯重解释、旧 Genesis 仍按其签署时的规则验证。

**推荐范围控制：** 不把 P0-E 的大量生命周期合同与最小身份闭包修复混成一个未经区分的“Manifest 补丁”。本次候选可以绑定现存 P0-E 文件的精确字节，但这只解决“知道绑定了哪个文件”，不解决“这些文件的生命周期语义已经完整”。若目标是宣布 R-7 全生命周期闭合，P0-E 必须在后续候选/授权工作中明确解决并通过验证；在此之前不得将整体标为 COMPLETE。

---

## 6. 既有要求、澄清与新增规范的边界

以下内容应原样保留其现有规范含义：

**现行要求/已 adjudicate 的解释：**

- Policy v1.1.0 的 Policy Digest 识别 canonical Policy object；不能把它说成自动覆盖 Schema、ZIP 或其他依赖文件。
- E0 是签名前的技术性 Freeze 机制；P0-B 没有建立独立的 prior Product Owner 或通用 candidate reviewer 审批门。
- Model B 是有边界的内部 Founder self-establishment 模型；Founder Claimant 在 establishment 前没有权力，第一次 Genesis Declaration 是构成性 adoption instrument。
- 身份、GitHub account-control、credential/key binding、Witness、scope-rights、final predicate verification 是不同事实/角色；不能合并或互相替代。
- Registry Writer 是记录者，不是治理权力来源；Repository admin、PR merge、CI、AI 结论均不授予 Policy authority。
- Genesis adoption、Initial/Final Anchor receipt、append-only State Recognition 和 Trust Root 状态是不同门槛。
- 历史候选、提交、归档和既有 Genesis（如存在）不得原地改写或追溯声称它们绑定了当时未引用的数据。

**本方案提出的新强制规范：**

- Policy 授权 NAC 作为完整规范制品分类/完整性根；
- 强制 Candidate Identity Manifest 及其闭包规则；
- 强制 E0/Genesis/Initial Anchor 对同一 Manifest identity 的绑定；
- 对 Schema inventory 和每个规范依赖实施内容寻址；
- 如批准，则强制 ZIP Archive Attestation 纳入 E0/Genesis/Anchor 证据链；
- P0-E 的新型生命周期文书、Registry handoff 和 DAG 合同。

这些新增项应依成立前更正规则通过新候选承载，并依该规则要求生成新的签名和新的 Initial Genesis Anchor。不得通过修改旧 R2.2.5/R2.2.6 文件、覆盖旧归档或回填历史 Genesis 达成。

---

## 7. 权限与正式授权路径

### 7.1 不能替代 Policy authority 的事项

现有 Issue #810 中的执行授权限于有边界的 GitHub 写入和 PR 操作。它不授予 AI、仓库管理员、PR reviewer、CI、Registry Writer 或普通执行者 Policy authority、身份验证权、Genesis 签署权或 Trust Root 建立权。

P0-C 的 Model B 结论同时明确：

- 不要求预先存在的 Product Owner 或既有治理 authority；
- Founder Claimant 在 establishment 前无权；
- 第一次 Genesis Declaration 是构成性 adoption；
- 权力仅在 BP-01..BP-20、Initial/Final Anchor receipts 核验及 append-only State Recognition 完成后生效。

### 7.2 本次审查暴露的授权边界

目前材料**没有证明**现行 Policy 指定了一个独立的成立前主体，可在 Genesis adoption 之前以治理 authority 身份批准这些新增规范。因而：

- 本文件可作为正式审查/决议的技术提请稿；
- 对本方案的“审查通过”可以表示技术意见或执行方向同意，但不得仅凭此称为 Policy amendment 已获规范授权；
- 不得自动设立 PO、一般候选审批人、PR reviewer、Registry Writer 或 AI 为新增规范的授权者；
- 若主张第一次 Genesis Declaration 本身就是对新候选及其规范更正的构成性 adoption，应在 Genesis 方案中明确该解释，并以真实、符合 Policy 的签名、谓词证据、Anchor 和 State Recognition 完成后，才记录有效 establishment；
- 若组织希望在 Genesis 前另设独立的规范批准者或强制审查门，这本身是新增 authority/transition，必须先作为 PROPOSED NORMATIVE CHANGE 明确提出并获得适当授权，不能从 Issue #810 的 GitHub 执行授权推导出来。

**授权停止条件：** 如果正式审查无法从现行 Policy 证明对新候选进行成立前更正的权限/构成性采用路径，则停在设计和候选准备阶段，不生成会被误称为“已获授权规范候选”的包，也不伪造授权人。

---

## 8. 提请正式审查和决定的事项

建议正式审查者逐项记录 `APPROVE / REJECT / RETURN FOR REVISION / NOT DECIDED`，并给出依据。以下均为待决，不因本提案写出即视为已通过。

| 决议 ID | 提请决定 | 本提案建议 | 通过后的后果 |
|---|---|---|---|
| R-01 | 是否选定当前可重建 R2.2.5 归档作为更正基线 | **建议 APPROVE** | 锁定输入 SHA/长度/源提交；历史 `40ae2…` 线索继续保留为未解决历史记录 |
| R-02 | R2.2.6 是否不作为本次 Genesis 采用基线，且不导入其 `decision_time_precision` 语义 | **建议 APPROVE** | 新候选从 R2.2.5 Schema 语义开始；R2.2.6 保持不可变历史记录，不称其为纯打包子包 |
| R-03 | 是否采用 Policy 授权的 NAC 作为 Manifest 完整性根 | **建议 APPROVE** | 明确封闭制品类别、完整性规则、遗漏拒绝条件 |
| R-04 | 是否采用 Option C 混合 Manifest 及其规范文件/依赖闭包 | **建议 APPROVE（作为规范变更）** | 允许起草完整 Schema、canonicalization profile、digest rules 和测试向量 |
| R-05 | 是否强制 E0、Genesis、Initial Anchor 绑定同一 Manifest digest/profile | **建议 APPROVE（作为规范变更）** | 允许同步修订对应 Schema、Crosswalk、BP/Predicate、DAG 和 Anchor contracts |
| R-06 | ZIP Archive Attestation 是否为 E0/Genesis/Anchor 的强制输入 | **建议单独决定** | 决定分发包精确字节身份是否成为 Freeze/Genesis 强制证据；不得与 Manifest digest 混同 |
| R-07 | P0-E 生命周期工具是否与身份闭包同包修订 | **建议分开审查** | 避免把大规模生命周期协议变更混入最小闭包更正；整体 R-7 COMPLETE 仍受 P0-E 阻塞 |
| R-08 | 是否接受“无独立 prior PO/general reviewer gate”的现行 Model B 解释 | **按 P0-B/P0-C 已 adjudicate 的窄范围保持** | 不从 GitHub 审查流程推导额外权力；实际权力仍依 Genesis 和全部 establishment gates |
| R-09 | 新候选和 Policy/Schema 的具体版本号 | **暂不决定** | 由正式版本规则和获授权的更正内容共同确定；不得预设 `R2.2.7` |
| R-10 | 是否授权进入新候选包生成阶段 | **当前建议 NOT YET** | 只有 R-01 至 R-06 的规范范围和 R-08 权限解释明确后才进入包生成；P0-E 仍单独跟踪 |

正式决议记录至少应保存：决议 ID、决定结果、依据的 Policy clause/JSON Pointer、作出决定的 authority evidence（如该决定需要规范 authority）、适用范围、版本影响、签名/Anchor 要求和未决事项。不得把普通 GitHub comment、PR approval、merge 或 CI run 自动当作规范决定。

---

## 9. 经授权后的执行顺序与验收门槛

| 阶段 | 工作 | 必须产出/验收条件 |
|---|---|---|
| A. 方案审查 | 决定 R-01 至 R-10；确认规范分类和权限路径 | 有明确 disposition 的决议记录；仍未决定的项继续 BLOCKED |
| B. 规范详细化 | 完成 NAC、Manifest Schema、digest profile、E0/Genesis/Anchor contracts、版本矩阵和兼容规则 | 每个字段/规则都有四类标签、精确来源或授权依据、正例、负例、兼容性说明 |
| C. 独立规范检查 | 独立检查完整性根是否外置于 Manifest、依赖图是否无环、是否遗漏规范依赖、是否错误继承 R2.2.6 语义 | 对 P0-A/P0-D 形成新裁定；不将技术审查结果称为治理 authority |
| D. 授权后生成候选 | 仅在规范更正路径获确认后，从选定 R2.2.5 基线创建一个新候选版本 | 新源提交、新 Policy/Schema identities、新 NAC/Manifest、新归档、新摘要、新 sidecar；旧 R2.2.5/R2.2.6 不变 |
| E. 独立重建和验证 | 从独立取得的源文件/parts 重建归档，重算每文件和 archive 摘要 | 独立重建一致；NAC/Manifest 完整性 PASS；Crosswalk/DAG/Registry/Fork Recovery 一致 |
| F. 对抗测试 | 在生产 Manifest Verifier 获授权实现后执行 T01–T22 和补充路径/重复 key/大小写碰撞/符号链接/未知 artifact 类别测试 | 每个测试从有效基线开始，保存精确输入、期望/实际结果、Verifier 版本和日志；不得把“测试计划存在”写成“测试已通过” |
| G. 候选冻结准备 | 依据最终候选准备真实 claimant-bound E0，执行 Policy 要求的 IDV/ACCTV/KEYBIND | 真实主体/账户/凭证证据由相应独立角色和服务产生；不得由 AI 或仓库元数据代替 |
| H. Genesis/Anchor/State Recognition | 由实际适格参与者完成 Genesis 签名、Witness、Initial/Final Anchor receipts、Registry 追加记录和 State Recognition | 所有谓词和收据按 Policy 验证；在全部成立条件完成前不声称 Trust Root established |
| I. P0-E 生命周期闭合 | 独立完成 typed instruments、Registry cross-version handoff、lifecycle DAG 和恢复测试 | P0-E 有自己的规范裁定、实现授权和真实/可重现证据；之前不宣称全生命周期 COMPLETE |

T01–T22 目前只是测试设计，尚未在获授权的生产 Manifest Verifier 上执行。CI 成功、静态 Schema meta-validation 或本地单元测试不能代替独立身份/权限/签名/Anchor/Registry 证据。

---

## 10. 明确不授权事项

本提案不授权、不执行：

- 创建或命名 R2.2.7 或任何其他新候选版本；
- 修改 R2.2.5、R2.2.6 或 R2.2.3 的任何历史文件、归档、提交、sidecar、source lock；
- 把 R2.2.6 定性为纯 evidence/package child；
- 将 Option C、NAC、Manifest、E0/Genesis/Anchor 新字段或 P0-E 生命周期提案直接写成现行规范；
- 生产级 Manifest Verifier、Registry、Witness、Anchor 或 Trust Root 服务的实现；
- 任何人的身份、GitHub account control、私钥持有、签名权限、法律权属、Witness 独立性或外部 authority 的推断；
- 真实 E0、Genesis 签名、Initial/Final Anchor、Registry State Recognition 或 Trust Root establishment；
- Policy Freeze、Genesis adoption、Implementation authorization、runtime acceptance 或正式 release。

---

## 11. 复核来源

本提案基于仓库现有审查材料，不以本文件取代它们：

- [Issue #810 — R-7 end-to-end closure ledger](https://github.com/he18718143986-design/IDE/issues/810)
- [Issue #810 checkpoint comment #8127478684](https://github.com/he18718143986-design/IDE/issues/810#issuecomment-8127478684)
- [P0-A — Candidate Identity](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/decisions/P0-A-candidate-identity.md)
- [P0-B — Pre-Genesis Freeze](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/decisions/P0-B-pre-genesis-freeze.md)
- [P0-C — Normative Source and Authority](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/decisions/P0-C-normative-authority.md)
- [P0-D — Genesis Binding](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/decisions/P0-D-genesis-binding.md)
- [P0-E — Post-Freeze Evolution](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/decisions/P0-E-post-freeze-evolution.md)
- [WP-3 — Genesis/E0/Initial Anchor Contract Trace](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/WP-3-GENESIS-E0-ANCHOR-TRACE.md)
- [WP-4 — Candidate Identity Manifest Design](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/WP-4-CANDIDATE-IDENTITY-MANIFEST-DESIGN.md)
- [WP-5 — Normative Authorization Matrix](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/WP-5-NORMATIVE-AUTHORIZATION-MATRIX.md)
- [WP-6 — Adversarial Verification Plan](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/WP-6-ADVERSARIAL-VERIFICATION-PLAN.md)
- [WP-7 — Independent Evidence Package](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/adjudication/WP-7-INDEPENDENT-EVIDENCE-PACKAGE.md)
- [TASK-R7-CANDIDATE-IDENTITY-CLOSURE-DESIGN](https://github.com/he18718143986-design/IDE/blob/r7/task-p0-identity-closure/governance/r7/design/TASK-R7-CANDIDATE-IDENTITY-CLOSURE-DESIGN.md)
- [Selected R2.2.5 candidate README](https://github.com/he18718143986-design/IDE/blob/r7/candidate-r2.2.5-normative-traceability/governance/r7/candidates/R2.2.5/README.md)

---

## 12. 提请 disposition

**本提案建议结论：RETURN FOR FORMAL REVIEW / NOT YET AUTHORIZED FOR CANDIDATE GENERATION。**

审查者应先就 R-01 至 R-10 形成明确决定，尤其是：

1. R2.2.5 更正基线与 R2.2.6 非采用 disposition；
2. NAC 的规范授权地位；
3. Option C Manifest 及 E0/Genesis/Initial Anchor 的新增强制绑定；
4. ZIP Archive Attestation 是否进入冻结/Genesis 强制证据；
5. 成立前规范更正的适用授权路径；
6. P0-E 是否分开完成。

在上述决定及授权路径确立前，保持“不生成新候选包”。这既不否定后续新候选路线，也不把本提案误报为规范已更正或 R-7 已完成。