# Pre-Genesis Authority and Freeze Determination

**独立规范溯源判定**  
**审查日期：** 2026-12-28  
**审查性质：** 只读；不构成 Policy amendment、approval、Freeze、Adoption、Genesis、Trust Root 或候选生成授权。  
**结论状态：** `DETERMINATION COMPLETE FOR LIMITED SCOPE — P0-D REMAINS BLOCKED`

---

## 1. 执行结论

本次限定审查的核心结论如下：

1. **R2.2.5 Policy v1.1.0 没有规定一个独立的 Genesis 前治理审批者，也没有要求事前 Product Owner 或单独 Policy Approver。** `bootstrap` 明确选用 Model B，Founder Claimant 在正式建立前没有治理权；首次 Founder Genesis Declaration 是构成性采用工具。
2. **Policy 的 `policy_v1_frozen_before_genesis_declaration_signature = true` 应与 E0 的明文合同结合解释为签名前的技术/制品冻结，而不是另一个独立的治理批准事件。** E0 在 Policy、Scope Manifest、IDV、ACCTV、KEYBIND 可用后冻结，记录精确 Policy identity/digest 和 Schema 版本组合；Genesis Declaration 随后绑定 P、S、E0 的确切摘要。
3. **谁有权“批准”该 Freeze？现行 Policy 没有授予任何角色这种独立治理审批权，也没有要求此种审批。** E0 是有摘要和时间戳的 pre-signing evidence manifest，不是治理权力授予书。其物理编制者/技术操作者没有被单独指定为规范权威；不能由此推导出 Product Owner、仓库管理员、Registry Writer、Witness、Verifier 或 AI 拥有 Policy authority。
4. **初始候选选择/采用由 Founder Claimant 在首次 Genesis Declaration 中以构成性签署完成，但这不是签署人此前已经拥有的治理权。** 声明必须绑定精确 Policy ID、版本、Document Schema 版本、Predicate Schema 版本、Policy digest、Scope Manifest digest 和 E0 digest。有效签名首先产生 `adoption-pending`，并不立即激活政策或授予已建立的治理权。
5. **成立前重大更正条款规定了更正的生命周期后果，却没有另设一个更正批准人。** 它要求新的 package version、新签名、新 Initial Genesis Anchor，并保留旧尝试；它没有定义一个独立的 pre-Genesis amendment authority 或材料性争议裁决机构。首次构成性 Genesis 路径是现有文本明确给出的初始采用路径；对于已签名但尚未最终建立的尝试之后如何认定“material correction”、谁发起 replacement claim，文本仍有有限的程序细节未明确。不得把该缺口填成新角色或普通 GitHub 审查门。
6. **P0-D 仍然 BLOCKED。** 现有 E0、Genesis Declaration 和 Initial Anchor 能精确绑定 Policy、Scope、E0、Declaration、Signature、E1 等对象，但不能强制证明完整 Schema inventory、每份 Schema 的具体字节、整个候选 ZIP、Crosswalk、Registry/Fork Recovery/DAG 等规范依赖的完整字节集合。可选 digest map 或 sidecar 不等于强制的 Genesis 绑定。

因此，回答 Issue #811 的核心问题：**没有“成立前的规范审批者”被现行 Policy 授权或要求；E0 执行技术性 Freeze；首次 Founder Genesis Declaration 才是对精确 Policy identity 的构成性初始采用。** 这不能解决 P0-D 的完整候选身份闭包问题，也不意味着当前已经发生任何实际 Freeze、Genesis 或 Authority Establishment。

---

## 2. 审查基线与证据来源

### 2.1 Policy 来源

本次使用的 R2.2.5 固定源提交：

`12f075be44200dba942164047848cbb2ecddda25`

R2.2.5 ZIP 由 14 个 GitHub archive-part 文件重建。归档身份：

- ZIP size：`10,746,746` bytes
- ZIP SHA-256：`271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`
- ZIP central-directory entries：166（包含根目录及校验清单；payload 校验清单记录 164 个 payload 文件）
- Policy JSON archive member：`Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.json`，156,754 bytes
- Policy Markdown archive member：`Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.md`，36,151 bytes
- Policy canonical bytes：129,991 bytes
- Policy canonical SHA-256：`9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`
- Domain-separated Policy digest：`7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`

Policy identity：

- `policy_id`: `STAGENT-R7-BOOTSTRAP-POLICY`
- `policy_version`: `1.1.0`
- `document_schema_version`: `2`
- `predicate_schema_version`: `2`

Policy 本体未包含可变 `policy_status` 字段；正文 §1.1 说明候选/生命周期状态由 append-only Registry 记录。

R2.2.5 的候选状态为 `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`。Policy 正文 §1.1 明确该文件及其 JSON companion 是 unsigned、unadopted local candidate，而非已接受的 repository Policy、appointment instrument、Genesis Declaration、external anchor、authority certificate 或 implementation authorization。

### 2.2 当前正式审查入口

[Issue #811 — R-7 Pre-Establishment Normative Correction — Formal Review and Disposition (R-01–R-10)](https://github.com/he18718143986-design/IDE/issues/811)

核验状态（本报告形成时）：

- Issue #811：`OPEN`
- 创建时间：`2026-12-28T04:34:27Z`
- 评论数：0
- R-01 至 R-10 初始 disposition 全为 `NOT DECIDED`
- Issue 正文明确指出：Issue 创建、评论、PR approval/merge、CI、仓库管理和 AI 输出本身均不建立 Policy authority。
- Issue #811 本身不是授权文书；本报告同样不是授权文书。

### 2.3 既有 P0 决议（作为审查记录，不替代 Policy 原文）

| 文件 | Git Blob SHA | 相关结论 |
|---|---|---|
| `governance/r7/adjudication/decisions/P0-B-pre-genesis-freeze.md` | `17bb2e770ac4622c9bf7e90d656364cce0a779e1` | 第 53–79 行：技术 Freeze 语义 PASS；无独立治理 Freeze 批准门；实际 E0 未验证 |
| `governance/r7/adjudication/decisions/P0-C-normative-authority.md` | `becad208cad20651bf42e710988db2c79fb4c127` | 第 61–71 行：内部 Model B 权限模型 PASS；实际建立与外部/法律权利未验证 |
| `governance/r7/adjudication/decisions/P0-D-genesis-binding.md` | `bce2fd02655ddc33278ac30a3a5cb34c9333688f` | 第 58–68 行：Genesis 不强制绑定完整 Schema/package 闭包，P0-D BLOCKED |

这些文件位于任务分支的审查记录中。它们是对规范的 adjudication/evidence，不是 Policy 本身，也不能单独授予权限。

---

## 3. Policy v1.1.0 逐项规范溯源

以下 JSON Pointer 均相对于归档内上述 Policy JSON 根对象。Policy 正文章节号相对于同一归档内的 `.md` 文件。

### 3.1 Model B 与事前权力边界

| JSON Pointer / 正文 | 原文要点 | 规范效果 | 判定 |
|---|---|---|---|
| `/bootstrap/selected_model` | `MODEL_B_FOUNDER_GOVERNED_GENESIS` | 选择 Founder-Governed Genesis 路径 | `VERIFIED` |
| `/bootstrap/authority_basis` | `BOUNDED_FOUNDER_SELF_ESTABLISHMENT_ASSUMPTION` | 权力来源为有边界的自我建立假设，不是外部任命 | `VERIFIED` |
| `/bootstrap/genesis_declaration_is_constitutive_instrument` | `true` | 首次 Genesis Declaration 是构成性工具 | `VERIFIED` |
| `/bootstrap/prior_product_owner_required` | `false` | 不要求事前 PO | `VERIFIED` |
| `/bootstrap/prior_governance_authority_required` | `false` | 不要求事前治理权威 | `VERIFIED` |
| `/bootstrap/founder_claimant_has_no_authority_before_establishment` | `true` | Founder Claimant 在 Establishment 前没有临时治理权 | `VERIFIED` |
| `/bootstrap/policy_adoption_occurs_through_founder_genesis_declaration_signature` | `true` | 初始采用通过 Founder Genesis Declaration 的签名发生 | `VERIFIED` |
| `/bootstrap/policy_adoption_rule` | 首次声明绑定精确 Policy ID/version、Document/Predicate Schema versions、Policy digest、Scope Manifest digest、E0 digest；无 prior PO 或单独 Policy Approver | 唯一明确的初始采用路径 | `VERIFIED` |
| `/constitution/assumption` | Founder Claimant 通过已签署的 Genesis Declaration 构成初始、有边界的内部治理主体；这不是外部证明的 appointment | 构成性行为，不是事前既得权力 | `VERIFIED` |
| `/constitution/bounded_scope` | 仅限 Stagent 及具备独立控制/权利/authority 证据并列入 Scope Manifest 的资源和操作 | 不能扩大到第三方、雇主、客户或贡献者权利 | `VERIFIED` |

Policy 正文 §1.2–1.4（归档 Markdown 第 23–37 行）进一步说明：首次 Model B Declaration 可由没有先验认证 PO 的 Founder Claimant 提交；该人没有 interim PO authority；签名采用精确的 Policy identity；Registry 只是记录该签名事件，并不创建或授予 authority。

**解释：** 现行 Policy 没有一个“先存在、再授权 Founder”的审批主体。首次 Genesis 声明不是在行使已经存在的 Founder 治理权，而是构成性初始采用行为。签名发生时记录 `POLICY_ADOPTED_PENDING_ACTIVATION`，并不等同于最终治理权已生效。

### 3.2 验证角色不具有任命/批准权

| JSON Pointer | 规定 | 判定 |
|---|---|---|
| `/roles/identity_verifier` | 仅验证自然人身份，不能授予项目权力 | `VERIFIED` |
| `/roles/account_verifier` | 仅验证 GitHub numeric ID 和新鲜账号控制，不能授予项目权力 | `VERIFIED` |
| `/roles/credential_verifier` | 仅验证签名密钥控制及签名有效性，不能授予项目权力 | `VERIFIED` |
| `/roles/scope_reviewer` | 检查资源控制、权利、authority 和排除项，不能创造权利 | `VERIFIED` |
| `/roles/bootstrap_predicate_verifier` | 检查固定 Predicate 和证据，不能任命 Founder 或豁免 Predicate | `VERIFIED` |
| `/roles/witness` | 仅证明观察/独立核验事实，不具有 appointment 或 approval authority | `VERIFIED` |
| `/registry_protocol/writer_authority/writer_is_recorder_not_governance_authority` | Registry Writer 是 Recorder，不是治理权威 | `VERIFIED` |
| `/registry_protocol/writer_authority/registry_writer_cannot_select_bootstrap_model_appoint_founder_or_activate_policy` | Writer 不能选择 Bootstrap Model、任命 Founder 或激活 Policy | `VERIFIED` |
| `/service_engagement/claimant_may_engage_independent_evidence_services` | Claimant 可以聘用/委托独立证据服务；委托不等于治理任命 | `VERIFIED` |
| `/service_engagement/no_verifier_may_appoint_founder_grant_authority_or_waive_mandatory_predicates` | 任何 verifier 均不得任命 Founder、授予 authority 或豁免强制 Predicate | `VERIFIED` |

Policy 正文 §2.2（约第 70–84 行）将上述角色限制明确化。仓库管理员、PR reviewer、CI、AI 和 Registry Writer 均不能因为技术权限或流程参与而获得 Policy authority。

### 3.3 Freeze 与 Adoption 条款

| JSON Pointer / 正文 | 现行内容 | 解释 |
|---|---|---|
| `/amendment_and_supersession/policy_v1_frozen_before_genesis_declaration_signature` | `true` | 明确时间顺序不变量：Policy v1 必须在 Genesis Declaration 签名前被冻结 |
| `/amendment_and_supersession/initial_v1_adoption` | 首次 Founder Genesis Declaration 在同一签署性构成包中采用精确 Policy ID/version/digest；不要求 prior PO/authority | 初始 Adoption 路径，不是独立先验审批 |
| `/bootstrap/policy_activation_rule` | 签名仅产生 adoption-pending；只有 BP-01..BP-20、Initial Anchor receipt、Final Anchor receipt 和 append-only State Recognition Event 均验证后，Policy 才 operational | Adoption 与 Activation 分离 |
| `/state_model` | 包含 `POLICY_CANDIDATE_UNADOPTED`、`GENESIS_DECLARATION_SIGNED`、`POLICY_ADOPTED_PENDING_ACTIVATION`、`BLOCKED`、Anchor verified、`AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION` 等状态 | 没有单独的 `POLICY_FROZEN_BY_APPROVER` 状态 |

Policy 正文 §6.3（第 189–200 行）规定：E0 是 Pre-Signing Evidence Manifest，只能在 P、S、IDV、ACCTV、KEYBIND 可用后冻结；其内容包括精确 Policy ID/version/Schema pair/digest、Scope Manifest identity/digest、Model B Selection Record、IDV、ACCTV 和 KEYBIND 的引用/摘要。E0 明确排除 D、SIG、Witness、E1、Initial Anchor、BPR、T 和 Final Anchor。E0 的任何组成项发生更正，都必须产生新的 E0 version 和 digest。

**关键判定：** 将 `/amendment_and_supersession/policy_v1_frozen_before_genesis_declaration_signature = true` 与 E0 合同合读，现有 Policy 支持的是**签名前的技术/制品 Freeze**。它没有另行规定由一个治理主体投票、批准或签署一份独立的“Policy Freeze Decision”。P0-B 第 53–79 行已经作出同方向的窄范围 adjudication：E0 是 technical/artifact Freeze；独立治理 Freeze approval 不被规定，也不被要求。

这不是说“任何人都取得治理冻结权”。其含义是：**没有独立的治理 Freeze authority 门；执行的是已定义的 E0 制品固定及下游精确引用链。** E0 Schema 要求 `frozen_at`、`manifest_digest` 和固定的 `included_artifact_types`，但没有 `frozen_by_authority`、`freeze_approval_ref` 或 E0 的独立治理批准签名字段。E0 的物理编制/技术操作者没有被单独命名为治理角色；这不能被扩大解释为某个角色拥有规范批准权。

### 3.4 Genesis Declaration、Signature 与 Initial Anchor

**Policy JSON：**

- `/required_genesis_package` 要求 canonical Founder Genesis Declaration、精确 Policy v1.1.0 digest/schema pair、Scope Manifest、Candidate R2.2.5 Policy、E0、IDV/ACCTV/KEYBIND、E1、Witness、Initial Anchor、BPR_PRE20、T、BP20_RESULT、BPR_FINAL、Final Anchor 和 State Recognition Event。
- `/artifact_contracts/nodes` 定义 P、S、IDV、ACCTV、KEYBIND、E0、D、SIG、WITNESS、E1、Initial/Final Anchor、BPR、T、State Recognition 等节点。
- `/artifact_contracts/required_dependencies` 明确 E0 依赖 P/S/IDV/ACCTV/KEYBIND；D 依赖 P/S/E0；SIG 依赖 D/KEYBIND；WITNESS 依赖 D/SIG；E1 依赖 P/S/E0/D/SIG/WITNESS；Initial Anchor 依赖 P/S/E0/D/SIG/E1，后续依赖按 BPR 和 Final Anchor 顺序推进。
- `/initial_genesis_anchor/must_bind` 要求绑定精确 signed declaration bytes/signature、Policy v1 canonical bytes/digest、Scope Manifest canonical bytes/digest、E0 及其 included evidence digests、E1/Witness 等。
- `/initial_genesis_anchor/payload_freeze_rule` 要求 E1 frozen 后才创建 Initial Anchor payload；payload binds P/S/E0/D/SIG/E1；receipt 和 receipt verification event 在 payload 外单独保存。
- `/final_establishment_anchor/must_bind` 要求最终 BPR、T、Policy/Declaration/Scope/E0/E1/Initial Anchor 等引用与摘要。

**Policy 正文：**

- §6.4（第 202–206 行）：D 是 canonical declaration，绑定 P、S、E0 的 exact digests；SIG 是对 D canonical bytes 的 detached signature，必须使用已独立绑定的签名密钥。
- §7.1（第 214–220 行）：Initial Anchor payload 直接绑定 P、S、E0、D、SIG、E1 的 exact digests。
- §9.3（第 294–296 行）：只有 Final Anchor receipt 验证通过后，才可记录 append-only State Recognition；`authority_effective_at` 等于已验证 Final Anchor 的认证时间，不能回溯到候选选择、提交或签名时间。

这条链证明：首次声明签名采用的是被明确引用的 Policy、Scope 和 E0；随后 Anchor 验证和 State Recognition 才建立有效状态。它不证明候选 ZIP 中所有文件都被引用。

### 3.5 成立前更正与分叉恢复

| JSON Pointer | 内容 | 判定 |
|---|---|---|
| `/amendment_and_supersession/before_establishment` | 任何 material correction 要求 new package version、new signature、new Initial Genesis Anchor；此前尝试保留历史，不得静默覆盖 | 更正的**程序后果**已规定；独立更正批准人没有被指定 |
| `/amendment_and_supersession/no_in_place_mutation` | `true` | 不得原地修改已冻结对象 |
| `/amendment_and_supersession/no_retroactive_loosening_of_failed_predicates` | `true` | 不得追溯放宽失败 Predicate |
| `/amendment_and_supersession/after_establishment` | 由当前已建立且在 scope 内的 authority 作明确决定；新 Policy version/digest、supersession record、independent verification、适用的 external anchoring 后才生效 | 仅在建立后，现行文本才明确命名决策权来源 |
| `/registry_protocol/fork_recovery/pre_establishment` | 唯一加密链可由独立 verifier 证明重建；若 constitutive claims 冲突，verifier 不得选权威，要求 fresh Genesis claim 或有效 Model A appointment | 仅针对 Registry fork/recovery；不是普遍的 Policy 更正裁决权 |

**解释限制：** `before_establishment` 确实规定了 material correction 的不可变更正路径，但它没有单独命名“谁批准更正”或“谁裁定何为 material”。结合首次声明无需 prior PO/approver，最符合 Model B 的解释是：候选更正作为新的、尚未采用的 package 被准备，最终由新的构成性 Genesis Declaration 对精确 Policy identity 作采用；这不产生一个签署前已经拥有权力的审批者。然而，条款没有详细说明已签署但仍处于 adoption-pending 状态的 attempt 应如何由同一 claimant 或新的 claimant 发起 replacement。这一有限程序细节应标记为 `NOT SPECIFIED`，不能补造一个审批人。

分叉恢复条款只处理 Registry 中 competing event/tip 的恢复。它不能被扩大为一个对所有候选文本争议拥有普遍裁决权的独立委员会。

---

## 4. E0 / Genesis / Initial Anchor 的实际字段核验

从 R2.2.5 ZIP 内 Draft 2020-12 Schema 读取：

### 4.1 E0 Schema

路径：`schemas/e0-pre-signing-evidence-manifest.schema.json`  
Schema title：`E0 Pre-Signing Evidence Manifest Schema 2`

Required fields 包含：`policy_ref`、`scope_manifest_ref`、`model_b_selection_record_ref`、`identity_verification_ref`、`account_control_verification_ref`、`signing_key_binding_ref`、`frozen_at`、`manifest_digest`、`included_artifact_types`、`explicit_exclusions` 以及 Policy/Schema/Scope version fields。

`included_artifact_types` 被 Schema 固定为：`POLICY`、`SCOPE_MANIFEST`、`MODEL_B_SELECTION_RECORD`、`IDENTITY_VERIFICATION`、`ACCOUNT_CONTROL_VERIFICATION`、`SIGNING_KEY_BINDING`。

`explicit_exclusions` 固定排除：`DECLARATION`、`DECLARATION_SIGNATURE`、`WITNESS_ATTESTATION`、`E1`、`INITIAL_ANCHOR_PAYLOAD`、`INITIAL_ANCHOR_RECEIPT`、`BPR_PRE20`、`TERMINAL_INTENT`、`FINAL_ANCHOR`。

E0 schema 没有 Candidate Archive SHA、完整 Schema Inventory Digest、每个 Schema 的内容 SHA、Crosswalk/Registry/Fork Recovery/DAG 的完整文件摘要，也没有单独的治理 Freeze approval 字段。

### 4.2 Founder Genesis Declaration Schema

路径：`schemas/founder-genesis-declaration.schema.json`  
Schema title：`Founder Genesis Declaration Schema 2`

Required fields 包含：`bootstrap_policy_ref`、`scope_manifest_ref`、`e0_ref`、`founder_claimant`、`constitutive_assumption`、`role_binding`、`rights_boundary` 等。

`constitutive_assumption` 明确要求：`accepted = true`、`external_appointment_claimed = false`、`prior_product_owner_required = false`、`no_authority_before_establishment = true`。

Schema 没有 `candidate_archive_digest`、`schema_inventory_digest`、独立 NAC identity 或逐 Schema bytes inventory 字段。

### 4.3 Initial Anchor Payload Schema

路径：`schemas/initial-anchor-payload.schema.json`  
Schema title：`Initial Genesis Anchor Payload Schema 2`

Required fields 包含：`policy_ref`、`scope_manifest_ref`、`e0_ref`、`declaration_ref`、`signature_ref`、`e1_ref`、`policy_canonical_bytes_digest`、`scope_canonical_bytes_digest`、`e0_component_digest_set`、`declaration_bytes_digest`、`signature_digest`、`signed_bytes_digest`、`e1_component_digest_set`。

`e0_component_digest_set` 的 Schema 定义为 object，`minProperties = 1`，`additionalProperties` 的值类型是 SHA-256。**它没有要求必须出现 Schema inventory、每份 Schema、Candidate ZIP、Crosswalk、Registry 或 DAG 等特定键。** 可扩展对象允许提交者放入额外摘要，但不保证必然提交，也不构成强制 Genesis 绑定规则。

### 4.4 完整性闭包结果

Policy `record_schema_catalog` 列出 Schema 文件名及版本信息，但未形成完整的逐文件内容 digest 闭包。 `artifact_contracts` DAG 描述 Genesis 运行期记录依赖（P/S/IDV/ACCTV/KEYBIND/E0/D/SIG/Witness/E1/Anchors/BPR/T/State Recognition），不是对 R2.2.5 ZIP 中所有规范文件的 inventory DAG。

因此：

- Genesis 能证明精确 Policy JSON/canonical bytes identity 以及 P/S/E0/D/SIG/E1/Anchor 等记录链。
- Genesis 不能仅凭现有强制字段证明所有 Schema 的具体字节或整个候选 ZIP 的唯一身份。
- Optional E0 digest map 或 ZIP sidecar 不自动成为 mandatory policy contract。

这与 P0-D 既有 adjudication 第 58–68 行一致：Policy identity 绑定 PASS；complete Schema inventory/package binding 缺失，P0-D BLOCKED。

---

## 5. 权限与事件矩阵

| 主体/事件 | 现行 Policy 明确允许/要求 | 不能推导的权力 |
|---|---|---|
| Candidate preparer/editor | 准备候选文件和证据材料（作为技术活动） | 不能凭提交动作批准、冻结或采用 Policy |
| Founder Claimant | 通过首次签署 Genesis Declaration 作构成性初始采用；权力有 Scope 边界 | 签名前并无既得 governance authority；不能将账号所有权等同 Founder 身份 |
| IDV / ACCTV / KEYBIND verifiers | 分别验证身份、账号控制、签名凭证绑定 | 不能任命 Founder、批准 Policy、豁免 Predicate |
| Scope Reviewer | 检查资源控制、权利、范围排除 | 不能创造资源权利或授予治理权 |
| Witness | 签署声明后对指定事实作证明并披露冲突 | 不能任命或批准 Founder；不能事前替代后置 Witness attestation |
| Bootstrap Predicate Verifier | 按固定 Predicate 验证证据 | 不能授予权力或豁免失败 Predicate |
| Registry Writer | 记录已签署、已验证的生命周期事件 | 不能选择 Bootstrap Model、任命 Founder、激活 Policy |
| Anchor Provider | 证明指定摘要/时间/包含性 | 不能证明真实性、身份、所有权或治理权限 |
| Repository admin / GitHub collaborator | 按 GitHub 权限管理仓库、PR、分支 | 不因此拥有 Policy amendment/Freeze/Adoption/Genesis authority |
| AI / CI | 做技术分析、Schema/摘要/测试验证 | 不具人类身份、私钥、Witness 或治理决定权 |
| Policy Freeze | E0 对精确前置制品进行技术固定 | 没有独立 Freeze approval actor/event 被赋予或要求 |
| Initial Adoption | Founder Genesis Declaration 的精确签名 | 不等于 activation 或 Authority Establishment |
| Activation / Authority Establishment | BP-01..BP-20、Initial/Final Anchor verification、State Recognition 全部满足 | 不得将权力回溯到 candidate creation、submission 或 signature |

---

## 6. 对 Issue #811 的有限范围 Determination

本文件只处理 Issue #811 要求的 **pre-establishment authority / Freeze path**，不代替 R-01 至 R-10 的完整正式 disposition。

建议记录的窄范围结论：

| 问题 | Determination | 证据状态 |
|---|---|---|
| 是否需要 prior Product Owner？ | `NO`，现行 Model B 明确不要求 | `VERIFIED` |
| 是否需要 separate policy approver？ | `NO`，首次 Model B declaration 明确不要求 | `VERIFIED` |
| 是否存在独立 normative Freeze approver？ | 未规定，也不应从 Freeze-before-signature 推导出来 | `VERIFIED — NOT SPECIFIED` |
| E0 是什么？ | 签名前技术/制品 Freeze manifest，固定 P/S/IDV/ACCTV/KEYBIND 的精确身份与摘要 | `VERIFIED` |
| 谁签署初始采用？ | Founder Claimant 作为首次构成性 Genesis Declaration 的签署者 | `VERIFIED`（签署机制）；实际自然人仍 `NOT VERIFIED` |
| 签名后是否立即建立治理权？ | 否；仅 adoption-pending，待全部 Predicate、Anchor、State Recognition | `VERIFIED` |
| 成立前重大更正怎么办？ | 新 package version、新 signature、新 Initial Genesis Anchor，历史尝试不可覆盖 | `VERIFIED`（更正后果） |
| 成立前更正的独立批准主体是谁？ | 未指定；现行文本没有成立前独立批准者 | `NOT SPECIFIED` |
| 能否由 Registry Writer / Witness / Verifier / AI / GitHub admin 补位？ | 不能 | `VERIFIED` |
| 当前 Genesis 是否绑定整个候选包？ | 否；完整 Schema/archive/normative dependency closure 非强制 | `VERIFIED — P0-D BLOCKED` |

### 最终判定

**Pre-Genesis Governance Freeze Authority：`NO SEPARATE GOVERNANCE APPROVER IS SPECIFIED OR REQUIRED UNDER THE CURRENT MODEL B PATH`.**

**Pre-Genesis Technical Freeze Mechanism：`E0`, subject to its exact preconditions and digest/reference contract.**

**Initial Policy Adoption：`FOUNDER GENESIS DECLARATION SIGNATURE`, constitutive and adoption-pending; not a prior grant of authority.**

**Authority Effectiveness：only after all mandatory predicates, Initial/Final Anchor receipt verification and append-only State Recognition.**

**Pre-establishment material correction:** the correction mechanics are specified, but a standalone correction approver is not. The corrected package must not be silently substituted; it must be a new package/version, newly signed, and receive a new Initial Genesis Anchor. If competing constitutive claims/forked Registry tips remain, the verifier cannot choose an authority; only the narrowly specified fresh Genesis claim or valid Model A appointment path applies to that fork-recovery case.

**P0-B:** normative interpretation `PASS` (narrowly); actual E0/IDV/ACCTV/KEYBIND `NOT VERIFIED`.  
**P0-C:** internal Model B authority model `PASS` (narrowly); actual subject, external rights, and establishment `NOT VERIFIED`.  
**P0-D:** `BLOCKED`, because exact Genesis-bound identity does not close over every Schema byte and the complete normative package.

---

## 7. What this determination does not authorize

- It does not create or appoint a pre-Genesis reviewer, Product Owner, Policy approver, Registry authority or correction authority.
- It does not formally approve R-01–R-10 in Issue #811.
- It does not select or generate R2.2.7 or any other successor candidate.
- It does not modify R2.2.5, R2.2.6, their ZIP parts, Git commits, source locks, schemas or Policy files.
- It does not produce E0, IDV, ACCTV, KEYBIND, Genesis Declaration, signature, Witness attestation, Initial/Final Anchor, Registry State Recognition or Trust Root.
- It does not authorize Policy Freeze, Adoption, Activation, implementation, PR merge or release.

## 8. Evidence references

### Normative source

- R2.2.5 source commit: [12f075be44200dba942164047848cbb2ecddda25](https://github.com/he18718143986-design/IDE/commit/12f075be44200dba942164047848cbb2ecddda25)
- R2.2.5 archive parts: [distribution/archive-parts at fixed source commit](https://github.com/he18718143986-design/IDE/tree/12f075be44200dba942164047848cbb2ecddda25/governance/r7/candidates/R2.2.5/distribution/archive-parts)
- Candidate/Policy PR: [PR #806](https://github.com/he18718143986-design/IDE/pull/806)
- Policy archive member: `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.json`
- Policy text archive member: `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.md`

### Existing adjudications

- [P0-B Pre-Genesis Freeze, lines 53–79](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-B-pre-genesis-freeze.md#L53-L79) — Blob `17bb2e770ac4622c9bf7e90d656364cce0a779e1`.
- [P0-C Normative Authority, lines 61–71](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-C-normative-authority.md#L61-L71) — Blob `becad208cad20651bf42e710988db2c79fb4c127`.
- [P0-D Genesis Binding, lines 58–68](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8c8/governance/r7/adjudication/decisions/P0-D-genesis-binding.md#L58-L68) — Blob `bce2fd02655ddc33278ac30a3a5cb34c9333688f`.
- [WP-3 Genesis/E0/Initial Anchor Trace](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/WP-3-GENESIS-E0-ANCHOR-TRACE.md) — Blob `f43806e08ad4048c8118ab27eacee825427d9383`.
- [WP-5 Normative Authorization Matrix](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/WP-5-NORMATIVE-AUTHORIZATION-MATRIX.md) — Blob `a569742b29a752940006ef13769c89af1e622ffd`.
- [Issue #811 formal review](https://github.com/he18718143986-design/IDE/issues/811) — currently OPEN; no comments; R-01..R-10 remain `NOT DECIDED`.

---

## 9. Final status

`PRE-GENESIS AUTHORITY / FREEZE DETERMINATION: COMPLETE FOR THE REQUESTED SOURCE-TRACE SCOPE.`

`SEPARATE GOVERNANCE FREEZE APPROVER: NOT SPECIFIED / NOT REQUIRED BY THE NARROW MODEL B INTERPRETATION.`

`TECHNICAL E0 FREEZE: DEFINED; REAL EXECUTION NOT VERIFIED.`

`INITIAL ADOPTION: CONSTITUTIVE FOUNDER GENESIS DECLARATION SIGNATURE; ACTUAL SIGNATURE NOT PRESENT.`

`P0-D: BLOCKED.`

`R-7 STAGE 1: BLOCKED.`

No repository or GitHub object was modified in this review.
