# R-03–R-06 Normative Correction Design Review

**Review date:** 2026-12-28  
**Review type:** Independent technical / normative-design review; evidence mapping and recommendation only  
**Review baseline branch:** `r7/task-p0-identity-closure`  
**Branch baseline commit inspected:** `2e0d8e5590dd7c68d909b8a90ce6a5e702cb4bba`  
**Controlling review issue:** [Issue #811](https://github.com/he18718143986-design/IDE/issues/811)  
**Normative source baseline:** R2.2.5 Policy v1.1.0, fixed source commit `12f075be44200dba942164047848cbb2ecddda25`  
**Policy canonical SHA-256:** `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`  
**Domain-separated Policy digest:** `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`

**Status:** DESIGN REVIEW COMPLETE FOR R-03–R-06 — NO FORMAL DISPOSITION RECORDED — NO NORMATIVE CHANGE AUTHORIZED.

This report does not amend Policy, approve a candidate, establish an authority, create an E0, freeze a Policy, sign Genesis, establish a Trust Root, authorize implementation, or authorize candidate-package generation.

---

## 1. Executive determination

The current R2.2.5 Policy v1.1.0 provides identity and lifecycle contracts for the Policy object and selected Genesis records. It does not establish an exhaustive, cross-family normative-artifact inventory authority; it does not require a Candidate Identity Manifest; it does not make E0, Genesis Declaration and Initial Anchor bind a common complete-candidate Manifest; and it does not require a ZIP Archive Attestation as an E0/Genesis/Anchor input.

The Option C hybrid Candidate Identity Manifest described in WP-4 is the strongest of the three reviewed structural options for a multi-artifact governance package. It remains a design concept rather than an implementable normative contract. It needs explicit catalogue authority, exhaustive file-classification rules, a closed inventory model, dependency-closure semantics, self-reference exclusions, digest profiles, and cross-artifact equality rules.

The principal design recommendation is to separate four functions:

1. **NAC specification:** defines the Policy-authorized taxonomy, classification rules, inclusion/exclusion rules, closure rules and failure behavior for normative artifacts.
2. **Candidate Identity Manifest:** records the exact normative artifact set, each artifact's raw-byte identity, and its required dependencies for one candidate.
3. **E0 / Genesis / Initial Anchor:** bind the same Manifest identity through an explicit, mandatory and independently verifiable chain.
4. **ZIP Archive Attestation:** identifies a particular distribution archive's exact bytes. It should not be confused with normative payload identity. The technical recommendation is to make it a release/distribution attestation, not automatically a Genesis prerequisite, unless an authorized decision explicitly defines the ZIP bytes themselves as the adopted object.

No separate prior Product Owner, general reviewer, or pre-Genesis governance approver is introduced.

### 1.1 Recommended Issue #811 treatment

| Item | Primary classification | Technical finding | Recommended Issue #811 disposition (not recorded) |
|---|---|---|---|
| R-03 NAC | PROPOSED NORMATIVE CHANGE | A NAC is needed to define the normative artifact universe, but its authority source and closed classification rules are not sufficiently specified. | RETURN FOR REVISION |
| R-04 Option C Manifest | PROPOSED NORMATIVE CHANGE + DESIGN CHOICE | Option C is preferred in principle, but the present conceptual envelope does not yet prove package-member completeness, normative closure or safe self-reference handling. | RETURN FOR REVISION |
| R-05 common binding | PROPOSED NORMATIVE CHANGE | A common Manifest digest must be explicitly required and equality-checked in E0, Genesis and Initial Anchor. Existing contracts do not impose this. | RETURN FOR REVISION |
| R-06 ZIP Archive Attestation | PROPOSED NORMATIVE CHANGE + DESIGN CHOICE | ZIP attestation should be assessed separately from normative content identity. A release-level attestation is technically preferable to making ZIP bytes an automatic Genesis prerequisite. | RETURN FOR REVISION |

These are reviewer recommendations only. Issue #811 still requires a separate authorized disposition using exactly one of APPROVE, REJECT, RETURN FOR REVISION or NOT DECIDED for each row. This document does not change any row's current NOT DECIDED state.

---

## 2. Fixed evidence baseline and preserved R-01 / R-02 evidence

### 2.1 R2.2.5 historical archive evidence remains preserved

The historical archive verification report records three distinct immutable R2.2.5 archive states:

| Historical state | Fixed commit | Archive SHA-256 | Payload checks |
|---|---|---|---|
| Initial ingest | `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14` | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` | 151/151 |
| Regenerated / publication pending | `adcc45ec20253444be61c93415ffd4f04e09d054` | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` | 151/151 |
| Final published distribution | `b0cb1082578b0c8c210a53e602d5541f0c896c06` and fixed candidate source `12f075be44200dba942164047848cbb2ecddda25` | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` | 164/164 |

For each state, the archive report records 14/14 part Git Blob SHA-1 and size matches, reconstructed ZIP digest match, payload CRC validation and payload SHA-256 validation.

The initial-ingest archive contains a different Policy canonical identity from the regenerated and final-published states. The regenerated and final-published states share Policy bytes/digest but contain 151 versus 164 payload members. The thirteen-member difference has not been converted into a claim that every added file is non-normative.

**R-01 is not decided by this report.** The evidence supports reconstructability of the cited archive states, not an authorized selection of a correction baseline.

Source: [D0 R2.2.5 Historical Archive Verification](https://github.com/he18718143986-design/IDE/blob/e201d27e54f9c2bba7242706b89a0565de72aee9/governance/r7/adjudication/D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md).

### 2.2 R2.2.6 remains an immutable, non-selected proposal state

The Issue #811 evidence record identifies R2.2.6 at fixed commit `89154c84e5c93578d24ac89adf65d6ff4167c27c`. Its Model B Schema 2 requires `decision_time_precision`, although the Schema version label remains 2. Its Schema Version Matrix maps the unchanged (Policy 1.1.0, Document Schema 2, Predicate Schema 2) tuple to R2.2.6, while the Policy version matrix, required Genesis package and DAG P artifact declarations remain on R2.2.5.

This is a direct example of why version labels alone are insufficient to identify Schema bytes. A candidate inventory must bind actual bytes, and a normative correction must resolve version-matrix inconsistency instead of importing the new field silently.

**R-02 is not decided by this report.** R2.2.6 remains unchanged historical evidence. This report neither selects it nor reclassifies it as packaging-only.

Source: [Issue #811 archive and R2.2.6 evidence comment](https://github.com/he18718143986-design/IDE/issues/811#issuecomment-8140490863).

### 2.3 Controlling review and design files

| Evidence | Immutable identity / location | Scope used here |
|---|---|---|
| Issue #811 | [Formal review and disposition request](https://github.com/he18718143986-design/IDE/issues/811) | Requires explicit per-row dispositions; states GitHub actions do not confer Policy authority |
| R-01–R-10 Matrix | Blob SHA `2e142e68ac7475997a618542b5633f5830084091` on task branch | Existing evidence map and recommended, non-final dispositions |
| WP-3 Genesis/E0/Initial Anchor Trace | Blob SHA `f43806e08ad4048c8118ab27eacee825427d9383` | Existing binding-field analysis |
| WP-4 Candidate Identity Manifest Design | Blob SHA `6a15dda07fcdf55a0644f663648cb151671fca68` | Option A/B/C comparison and Option C proposal |
| P0-D Genesis Binding | Blob SHA `bce2fd02655ddc33278ac30a3a5cb34c9333688f` | Existing completeness-binding blocker |
| P0-B Pre-Genesis Freeze | Blob SHA `17bb2e770ac4622c9bf7e90d656364cce0a779e1` | Technical E0 Freeze interpretation and authority boundary |
| P0-E Post-Freeze Evolution | Blob SHA `ecc2ede87b056d9a0cdb48dd7cf9324670f7dc94` | Lifecycle scope boundary |

The Policy source is the R2.2.5 archive member:
`Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.json`,
at fixed source commit `12f075be44200dba942164047848cbb2ecddda25`.

---

## 3. R-03 — Normative Artifact Catalogue (NAC)

### 3.1 Existing normative source

The R2.2.5 Policy contains several relevant structures:

- **/record_schema_catalog** — enumerates Schema paths and the Document Schema / Predicate Schema version pairing.
- **/artifact_contracts/nodes** — identifies nodes in the existing bootstrap evidence contract.
- **/artifact_contracts/required_dependencies** — defines the current Genesis/bootstrap dependency relationships.
- **/registry_protocol** — defines Registry event, stream, writer and fork-recovery semantics.
- **/required_genesis_package** — enumerates required Genesis/evidence/anchor records.
- **/amendment_and_supersession/before_establishment** — provides the material-correction lifecycle before establishment.
- **/bootstrap/policy_adoption_rule** and related Model B terms — define the constitutive initial adoption path and the absence of prior Product Owner / prior governance authority requirements.

None of these is an existing complete, cross-family NAC mandate. The record Schema catalog is not an exhaustive list of Crosswalk, DAG, Registry/Fork, Policy-supporting or provenance artifacts. The bootstrap DAG is a runtime evidence-dependency graph, not a file inventory of the complete normative package. The Registry records lifecycle events; it does not create the authority to classify the normative universe.

**Classification:** PROPOSED NORMATIVE CHANGE.  
**Existing requirement:** exact Policy and current package records are bound as currently specified.  
**Not an existing requirement:** a NAC root that classifies every normative artifact family and defines completeness across the whole candidate.

### 3.2 NAC and Manifest must be separate concepts

The design must keep the following distinction:

**NAC specification (rule layer)** defines:
- the closed set of artifact classes;
- which classes are normative, evidentiary, provenance-only, generated, packaging-only or excluded;
- which artifact types are mandatory or conditionally required;
- the rules for identifying every required artifact in each class;
- the dependency semantics and closure rules;
- how unknown types, missing artifacts, unclassified files, duplicate paths and conflicting identities fail;
- the versioning and amendment mechanism for those rules.

**Candidate Identity Manifest (instance layer)** records:
- which exact files belong to one candidate;
- the classification of each file under the NAC rules;
- each file's immutable byte identity;
- the dependencies between the exact files;
- the candidate's normative inventory root and provenance.

A Manifest cannot define its own authority or prove its own completeness. The NAC rule layer must be authorized independently through the Policy/candidate adoption mechanism; the Manifest is an instance evaluated under those rules.

### 3.3 Required NAC classification model

The normative correction design should define an exhaustive, mutually exclusive classification for every file/member appearing in the candidate source/package. At minimum, review should consider:

| Class | Examples | Identity treatment |
|---|---|---|
| Normative policy | Policy JSON and any normative policy companion text | Included in normative inventory |
| Normative schema | Document, Predicate, E0, Genesis, Anchor, Registry and Fork Recovery Schemas | Included in normative inventory |
| Normative mapping and process | Crosswalk, bootstrap DAG, Registry protocol, Fork Recovery rules and other normative dependency documents | Included in normative inventory |
| Normative version/provenance contract | Schema version matrix and any source/lineage lock that is itself part of the normative contract | Included if NAC classifies it as normative; exact rule required |
| Evidence-only | Audit reports, validation logs, test outputs and review notes | Not a normative rule source; separately identifiable |
| Distribution/build metadata | ZIP parts, archive manifests, packaging scripts and build metadata | Separately identified; not silently treated as normative content |
| Historical reference | Prior immutable candidate archives and their provenance records | Referenced as history; never reclassified or overwritten |
| Downstream establishment evidence | E0, Genesis declaration/signature, Witness, Anchors and Registry recognition records | Downstream of candidate identity; excluded from its own pre-signature Manifest closure |

The final category list, inclusion rules and treatment of mixed-purpose files remain proposed. They must be made precise in the normative correction; this table does not enact a classification.

### 3.4 Completeness and fail-closed rules required

The NAC design should specify, at minimum:

1. Every candidate package member is either classified exactly once or rejected as unclassified.
2. Unknown artifact types and unknown normative directories do not default to non-normative.
3. Every mandatory artifact type has an explicit discovery rule or exact required path/type contract.
4. Every normative artifact has one normalized relative path, type, byte length and raw-byte digest.
5. Every required dependency reference resolves to exactly one inventory entry.
6. Every required Schema, Crosswalk, DAG, Registry and Fork Recovery contract is either mapped to its consumer/validator or explicitly excluded by an authorized scope rule.
7. Absence of a file from an existing list is not proof that it is non-normative.
8. Historical candidate files cannot be silently substituted for current candidate bytes.
9. Evidence-only files cannot carry hidden normative semantics; if a document contains a normative rule, it must be classified and inventoried as normative regardless of its filename or directory.
10. A verifier fails closed when classification or closure cannot be proved.

A catalogue should also define the distinction between a normative file's content identity and a record's runtime dependency. Not every Schema must become a bootstrap DAG node. Some are generic validators; some belong to a separate Registry/Lifecycle graph; others are bootstrap predicate evidence contracts.

### 3.5 Who defines the NAC under the current Model B path?

The current Model B terms do not establish a pre-existing Policy approver or a general independent reviewer. In particular, the Policy declares:

- **/bootstrap/prior_product_owner_required = false**
- **/bootstrap/prior_governance_authority_required = false**
- **/bootstrap/founder_claimant_has_no_authority_before_establishment = true**
- **/bootstrap/genesis_declaration_is_constitutive_instrument = true**
- **/bootstrap/policy_adoption_occurs_through_founder_genesis_declaration_signature = true**

The pre-establishment material-correction clause provides a lifecycle consequence: a material correction requires a new package version, a new signature and a new Initial Genesis Anchor; prior attempts remain historical and cannot be silently overwritten. It does not name a separate correction approver, correction initiator or materiality adjudicator.

The only source-supported initial adoption path under Model B is the first Founder Genesis Declaration's constitutive signature over the exact Policy identity and required references. This does not mean the Founder Claimant possesses governance authority before signature. The signature is constitutive; effective authority remains subject to the mandatory predicates, anchor verification and State Recognition rules.

Therefore the design must preserve these distinct functions:

| Function | Safe interpretation under existing Model B | Authority limit |
|---|---|---|
| Draft NAC rules and candidate classification | Candidate preparation / technical drafting | Does not approve or adopt the rules |
| Run deterministic completeness checks | Technical verification | Does not confer normative authority |
| Identify missing or disputed classification | Technical review finding | Does not appoint a decision-maker |
| Select and adopt the exact candidate under Model B | First valid constitutive Genesis Declaration, subject to Policy predicates and later establishment gates | Not prior or interim authority |
| Decide who may initiate a replacement after a signed but still pending attempt, or who decides disputed materiality | **NORMATIVE_GAP** | Current Policy does not name this actor/procedure |

A safe future specification can make the correction process objective: for example, define changes to Policy bytes, NAC rules, normative inventory membership, normative file bytes, dependency edges or digest profile as material by default; ambiguous changes fail closed and require treatment as material. This would be a proposed rule, not an existing Policy clause. It would reduce discretionary materiality disputes but would not itself answer who can initiate a replacement claim after a signed pending attempt.

No Product Owner, prior governance authority, general reviewer, repository administrator, Registry Writer, Witness, verifier or AI is appointed by this report.

### 3.6 R-03 finding

A NAC is a reasonable corrective design direction, but the current design does not yet specify its closed classification taxonomy, completeness oracle, failure model, versioning or exact adoption path sufficiently for implementation.

**Recommendation:** RETURN FOR REVISION.  
**Formal disposition:** NOT DECIDED.  
**P0-D / OM-02 / OM-08 / OM-12:** remain BLOCKED until a properly authorized rule defines the complete normative inventory and file-classification authority.

---

## 4. R-04 — Option C Candidate Identity Manifest

### 4.1 Existing contract boundary

The existing Policy and Schemas already bind important objects:
- Policy ID/version and Policy digest;
- Document Schema and Predicate Schema version labels;
- Scope Manifest;
- E0 and its named pre-signing evidence references;
- Genesis Declaration and detached signature;
- Initial Anchor's named Policy, Scope, E0, Declaration, Signature and E1 components.

However, the current contract does not mandate:
- a complete Candidate Identity Manifest;
- a full per-Schema raw-byte digest inventory;
- the complete normative dependency file set;
- Candidate Archive SHA-256 as a mandatory Genesis-bound identity;
- a closed classification of all candidate package members.

The P0-D adjudication and WP-3 trace explicitly record these absent mandatory bindings. Optional digest maps, sidecars or source locks do not become mandatory merely because they can carry extra values.

### 4.2 Option C assessment

WP-4 compares:
- Option A: one Manifest digest;
- Option B: explicit individual component digests in Genesis;
- Option C: hybrid Manifest plus critical direct roots.

**Option C is the preferred structural direction** because it combines a compact closed inventory with direct commitments to critical identities. It is more extensible than growing a new Genesis field for every artifact family and more auditable than a single unexplained digest.

But the current WP-4 document explicitly says its structure is illustrative, not a Schema. Its present design is not yet sufficient for a conformance implementation.

### 4.3 Required Manifest layers

A revised Option C should separate at least these identity dimensions:

| Dimension | Purpose | Must not be confused with |
|---|---|---|
| Policy identity | Policy ID/version, canonicalization profile, canonical Policy bytes digest and domain-separated Policy digest | Candidate archive digest |
| Schema inventory identity | Exact Document/Predicate and other normative Schema files, with per-file byte digests and inventory digest | Schema version label |
| Normative artifact inventory | Crosswalk, DAG, Registry, Fork Recovery and every other NAC-classified normative file | Schema-only catalog |
| Dependency closure | Typed references among required artifacts, schemas, validators and consumers | Mere file co-presence |
| Provenance identity | Fixed source commit(s), source locks, overlays/materialization and archive-part origin | Git branch name or a mutable URL |
| Distribution identity | Exact archive bytes, if separately attested | Normative content identity |
| Evidence identity | Audit/test/log bundles, kept distinct from normative content | Policy authority or Genesis adoption |

### 4.4 Minimum conceptual Manifest content

This is a design checklist, **not an adopted JSON Schema and not an authorized field list**.

**Manifest profile and identity**
- immutable Manifest profile identifier and version;
- candidate identity and parent/lineage reference, with actual future revision numbering deferred under R-09;
- NAC rule-set identity/digest;
- Policy identity and digest profile;
- explicit distinction between normative content identity and distribution/package identity.

**Normative artifact entries**
- stable artifact type;
- normalized relative path;
- raw byte length;
- raw SHA-256 over exact bytes;
- declared semantic/version metadata;
- canonicalization profile and canonical digest only where the artifact's semantics require it;
- typed dependency references.

**Schema inventory**
- separate Document Schema and Predicate Schema inventories;
- all Policy-catalogued Schemas and all additionally NAC-classified normative Schemas;
- per-file byte identity, not just a version number;
- exact mapping from each Schema to its producer/consumer/validator contract.

**Dependency and consumer closure**
- typed edges (for example schema-reference, produces-record, consumes-record, validates-record, policy-contract, lifecycle-protocol);
- distinction between mandatory and optional dependencies;
- required edge existence and endpoint resolution;
- no unresolved mandatory dependency;
- acyclic dependency closure where the relationship is a true dependency DAG;
- no false edge created merely to increase the number of DAG nodes.

**Package/member classification**
- exact treatment of every file in the candidate package;
- explicit normative versus evidence-only versus packaging/provenance classifications;
- one closed, versioned rule for excluded items;
- no unknown or unclassified package member may silently pass;
- a reserved, explicit treatment for the Manifest file itself so that it does not need to include its own digest inside its own content.

**Canonicalization and digest profile**
- named and versioned canonicalization profile;
- UTF-8 and Unicode normalization behavior;
- duplicate JSON member names rejected;
- deterministic object-key ordering and numeric constraints;
- deterministic array ordering where arrays represent sets;
- path normalization and case-collision rules;
- handling of null, absent, empty list and empty object;
- explicit SHA-256 input bytes and domain-separation tags;
- hash-algorithm migration rules;
- independent test vectors and cross-language verifier agreement.

**Provenance**
- immutable source commit identities;
- exact source file identities where upstream material is relied upon;
- ordered part-manifest identity;
- overlay/materialization identity;
- reproducible derivation rules where the candidate is assembled from historical source material.

A Git commit, branch, Policy digest, Schema version label or ZIP hash cannot substitute for the whole Manifest closure.

### 4.5 Self-reference and package closure

The Manifest must not contain the digest of a ZIP that contains the Manifest itself. Nor should it contain the digest of downstream E0, Genesis, Signature, Witness, Anchor or Registry records that are created only after the Manifest.

The safe conceptual ordering is:

1. NAC rules define the candidate's allowed inventory classes.
2. Exact normative file bytes are identified.
3. The Manifest lists and classifies those files and their dependencies.
4. The Manifest canonical bytes are hashed under a named profile.
5. E0, Genesis and Anchor bind the already-computed Manifest identity.
6. Downstream Genesis/Evidence/Anchor/Registry records remain outside the Manifest's pre-signature normative payload closure.

The Manifest itself should have a reserved identity rule: the verifier knows its required location/type, verifies there is exactly one, computes its digest directly, and verifies the archive/package contains that exact Manifest object. It must not attempt self-inclusion by recursively listing its own digest.

A separate package-member inventory or Archive Attestation can verify all distributed ZIP members against the Manifest plus the explicitly allowed Manifest/evidence/build entries. The final design must choose one deterministic approach and test it.

### 4.6 Crosswalk and DAG treatment

The current D0 reconciliation identified two Account-Control Schema files with narrative coverage in the Crosswalk Markdown and seven remaining file-level mapping gaps. One definite missing relationship is:

**MODEL_B_SELECTION_RECORD → E0**

E0 requires a Model B selection record reference, but the Crosswalk has no direct edge binding that record into E0.

The other six remaining files should not all be forced into the bootstrap DAG. The corrected design should classify them as follows, subject to final exact source mapping:

| Artifact | Likely contract layer | Required design treatment |
|---|---|---|
| BP-18 source query Schema | Genesis predicate-evidence subgraph / BP-18 evaluator | Map its record type to the predicate result and BPR consumer; confirm whether a separate DAG edge is required |
| Document Envelope Schema | Generic Document Schema 2 validation layer | Bind the Schema identity and universal envelope-validator contract; do not create a per-record runtime DAG edge merely for generic validation |
| Fork Recovery Schema | Separate Registry/Fork Recovery lifecycle graph | Inventory and identify its recovery consumers; do not silently add post-Genesis recovery nodes to the initial bootstrap DAG |
| Policy Registry Event Schema | Registry append-event protocol | Map event producer, validator, stream projector and authority boundary in the Registry/Lifecycle graph |
| Policy Registry Record Schema | Registry snapshot/state projection | Map snapshot producer/consumer and fork-state relationship in the Registry/Lifecycle graph |
| Predicate Schema 2 | Generic predicate-result validation contract | Bind exact Schema bytes and predicate validator profile; map predicate result consumers without fabricating a separate node for every predicate |

The Account-Control challenge and challenge-lifecycle-event Schemas retain their existing Markdown-level ACCTV mapping. If the normative correction requires machine-verifiable file-level mapping, the Crosswalk should encode it as explicit typed relations, not leave it only in prose.

**P0-E boundary:** Registry Event, Registry Record and Fork Recovery content may be identified by digest in the Manifest, but this does not mean P0-E's succession/revocation/handoff lifecycle semantics are complete. P0-E remains independently tracked unless formally included by an authorized scope decision.

### 4.7 R-04 finding

Option C is a sound design direction but not ready for implementation or formal adoption. It needs a normative inventory/classification contract, exact package member rules, a no-self-reference model, canonical digest profiles, dependency/consumer closure, and explicit handling of the seven remaining Crosswalk mappings.

**Recommendation:** RETURN FOR REVISION.  
**Formal disposition:** NOT DECIDED.  
**R-09:** no version number assigned.  
**R-10:** no candidate generation authorized.

---

## 5. R-05 — Same Manifest identity in E0, Genesis Declaration and Initial Anchor

### 5.1 Existing bindings

The current contracts already establish:
- Genesis Declaration requires exact Policy, Scope Manifest and E0 references.
- Policy and Schema version labels are bound under the existing BP-02 / Policy version contracts.
- Crosswalk R7E-010 and R7E-012 check exact Policy and E0 reference digest equality.
- Initial Anchor binds the Policy canonical bytes/digest, Scope Manifest, E0, Declaration, Signature and E1 as specified.
- The bootstrap dependency graph orders E0 before Genesis Declaration and signature, then subsequent Witness/E1/Initial Anchor evidence.

The contracts do not make a complete Candidate Identity Manifest mandatory. The E0 Schema, Founder Genesis Declaration Schema and Initial Anchor Payload Schema do not currently require the same Candidate Manifest identity/digest profile. The Initial Anchor's extensible E0 component digest set allows additional SHA-256 entries but does not require named Manifest or Schema inventory keys.

Source: WP-3 and P0-D above.

### 5.2 Required common identity rule

A future normative correction should require all three objects to carry and validate the same Manifest identity:

| Object | Proposed mandatory reference | Validation rule |
|---|---|---|
| E0 | Candidate Manifest identity, Manifest digest, NAC profile identity and digest profile | E0 freezes the exact already-computed Manifest; no alternate or missing identity is permitted |
| Genesis Declaration | Same Candidate Manifest identity and digest/profile, in addition to exact Policy, Scope and E0 references | Declaration Manifest digest must byte-for-byte equal the E0 Manifest digest |
| Initial Anchor | Same Manifest identity and digest/profile as E0 and Genesis, plus existing Declaration/Signature/E1 bindings | Anchor directly commits the exact same Manifest digest; it must not rely only on an optional extensible map |

Use unambiguous names for the proposed Candidate Identity Manifest digest. The existing E0 field named manifest_digest must not be silently repurposed if it already identifies the E0 manifest object itself. The Schema design must distinguish:
- E0's own record digest;
- Candidate Identity Manifest digest;
- Schema Inventory digest;
- Policy digest;
- Archive Attestation digest (only if R-06 selects that binding).

### 5.3 Cross-artifact equality checks

The revised Crosswalk/validator contract should enforce:

1. E0.Manifest identity = Genesis.Manifest identity = Initial Anchor.Manifest identity.
2. E0.NAC profile identity = Manifest.NAC profile identity.
3. Manifest.Policy identity/digest = Genesis Policy identity/digest = E0 Policy identity/digest = Initial Anchor Policy commitment.
4. Manifest Schema inventory identities match every declared schema version/content identity in the version matrix.
5. Every required dependency in Manifest resolves to the same digest in the candidate and validator runtime.
6. Any missing Manifest reference, changed digest, mismatched profile or alternate candidate lineage fails closed.
7. The signed Genesis bytes cover the declaration's Manifest identity and cannot be detached from a different Manifest.
8. Initial Anchor receipt and subsequent state recognition point to the same signed declaration and Manifest-bound identity.

### 5.4 Required DAG and Crosswalk updates

The proposed dependency direction is:

- Policy/NAC rules → Candidate Identity Manifest;
- Manifest → E0;
- Manifest → Genesis Declaration;
- E0 → Genesis Declaration;
- Genesis Declaration → detached signature;
- Manifest + Declaration/Signature + existing E1/Witness requirements → Initial Anchor;
- Initial Anchor receipt verification → later final predicate/anchor/state-recognition path under the existing Policy sequence.

The Manifest must not depend on E0, Genesis, Signature, Anchor or Registry State Recognition. Those are downstream records. This avoids a cycle and ensures E0 freezes an already-computed candidate identity.

The revised Crosswalk should add explicit producers/consumers for the Manifest identity, E0, Genesis and Initial Anchor, and separately map Registry/Fork/P0-E consumers. The revised DAG should include only actual prerequisite edges; generic Schema validation should be represented as a validation contract, not an invented runtime sequence.

### 5.5 Required versioning and compatibility consequences

Adding mandatory fields or changing Schema validation semantics is a substantive contract change, not a documentation-only clarification. The Schema version labels must not remain unchanged if the applicable versioning rules classify the change as incompatible or semantic. R2.2.6's required decision_time_precision field under Schema version 2 is the concrete counterexample.

No new Policy, Document Schema, Predicate Schema or candidate revision number is assigned in this report. R-09 remains untouched.

Legacy Genesis records cannot be represented as if they bound a Manifest they never referenced. Any common Manifest binding is prospective and must follow the applicable pre-establishment correction route for the current unsigned/unadopted baseline.

### 5.6 R-05 finding

The proposed common Manifest binding is necessary to close P0-D, but is not an existing Policy requirement. The actual schemas, Crosswalk, DAG and validator contracts need to encode it consistently and enforce equality across all three objects.

**Recommendation:** RETURN FOR REVISION.  
**Formal disposition:** NOT DECIDED.  
**P0-D:** remains BLOCKED until an authorized successor contract is created and independently verified.

---

## 6. R-06 — ZIP Archive Attestation

### 6.1 Existing Policy requirement

The current Policy's:
- **/required_genesis_package**
- **/artifact_contracts/nodes**
- **/artifact_contracts/required_dependencies**
- **/initial_genesis_anchor/must_bind**
- **/canonicalization_and_digests**

define the existing Genesis and Anchor object contracts. They do not list a ZIP Archive Attestation as a mandatory E0, Genesis Declaration or Initial Anchor input. E0's current included artifact types and explicit exclusions do not make the candidate ZIP a mandatory Genesis node. The current Anchor Schema likewise does not require a ZIP SHA-256 field.

The existence of distribution part manifests, ZIP SHA-256 sidecars or payload checksum files demonstrates that archive integrity can be checked. It does not establish that the ZIP itself has been normatively adopted or must be bound by Genesis.

**Classification:** PROPOSED NORMATIVE CHANGE if made mandatory in E0/Genesis/Anchor; otherwise a DESIGN CHOICE for release/distribution evidence.

### 6.2 Three distinct design options

| Option | E0 / Genesis / Anchor | Release/distribution | Advantages | Risks |
|---|---|---|---|---|
| A — ZIP is the adopted candidate object | Mandatory archive attestation and exact ZIP digest in the E0/Genesis/Anchor chain | Same exact ZIP is released | Exact archive bytes are directly adopted | Compression, timestamps, ordering and packaging-only changes alter candidate identity; ZIP must be built before E0; archive and normative content become coupled |
| B — Manifest is the adopted normative object; ZIP is a distribution container | No ZIP attestation required as a Genesis prerequisite; common Manifest digest is mandatory | Archive Attestation is required to verify every published distribution archive against that Manifest | Separates normative semantics from packaging; permits reproducible content identity across packaging changes | Requires a clear release-verification and archive-attestor trust model |
| C — Archive digest is optional everywhere | Optional E0/Genesis/Anchor digest; optional release sidecar | Optional | Minimal new contract | Does not provide a dependable release/distribution integrity gate |

### 6.3 Technical recommendation

**Prefer Option B**, subject to formal review.

The Candidate Identity Manifest should identify the normative content: exact file paths, types, raw bytes, schema inventory, dependency closure and the policy-authorized classification rules. The ZIP is a transport/container representation of that exact content.

If the ZIP is not itself declared to be the adopted normative object, requiring its exact SHA-256 as a Genesis prerequisite would couple governance identity to compression and packaging details that do not alter the normative file bytes. A ZIP can be rebuilt with different compression parameters or metadata while preserving every normative file's exact bytes. That should not silently create a different Policy meaning.

Under Option B:
- Genesis adopts the Manifest digest and the exact normative inventory it represents.
- Release/distribution produces a separate Archive Attestation for each published ZIP.
- An independent verifier recomputes the archive SHA-256 and byte length, extracts the package, and checks each member against the Manifest's normative inventory and the allowed evidence/build/package classes.
- The Archive Attestation references the Candidate Manifest digest and exact archive digest.
- If a published archive's bytes change, its Archive Attestation changes; the normative Manifest identity does not change unless normative payload bytes or classification rules change.

This does not weaken the need to verify the actual ZIP distribution. It separates distribution integrity from normative adoption.

### 6.4 Minimum Archive Attestation design questions

If an Archive Attestation is adopted for release/distribution, its proposed content should address:

- archive format/profile and media type;
- exact archive byte length;
- exact SHA-256 over the complete ZIP bytes;
- Candidate Identity Manifest identity/digest to which it claims correspondence;
- archive member listing or a deterministic derivation of all member paths, sizes and checksums;
- validation that the archive contains exactly the allowed candidate members, with no hidden or unclassified file;
- build/reassembly method, tool/version and relevant source provenance;
- creation timestamp and any required reproducibility evidence;
- whether the attestation is merely a checksum record, a signed build attestation, or externally anchored evidence;
- verification rules and failure/reissue behavior.

A ZIP checksum sidecar by itself is not an attestation of authority or provenance. If an attestation is signed by a build service, that signature proves only the claim within the defined build-attestation trust model; it does not grant Policy authority. If an external Anchor Provider records the digest/time/inclusion, that does not by itself prove source authenticity, ownership, or governance authorization.

The current Policy does not appoint an archive-attestation signer or trusted build service. The identity/trust model for any such signer remains a separate normative decision; do not infer that role from CI, a repository administrator, a GitHub collaborator or an AI.

### 6.5 Sequence impact

If Option B is adopted:

Policy/NAC → Manifest → E0 → Genesis Declaration/signature → Initial Anchor → release ZIP + Archive Attestation.

If Option A is adopted:

Policy/NAC → Manifest → build exact ZIP → Archive Attestation → E0 binds Manifest and Attestation → Genesis binds E0 and Manifest/Attestation → Initial Anchor binds the same identities.

This order is important. A ZIP attestation cannot be added to E0 after E0 has already frozen a different artifact set. The attestation should remain outside the ZIP it hashes, avoiding self-reference.

### 6.6 R-06 finding

The technical need for an exact normative Manifest does not prove that ZIP bytes must be adopted by Genesis. The preferred design is a Manifest-bound Genesis plus a separately verified, release-level Archive Attestation. Making the ZIP attestation a mandatory Genesis input should be approved only if an authorized decision intentionally chooses the ZIP as the adoption unit or establishes another explicit reason for pre-signature archive-byte fixation.

**Recommendation:** RETURN FOR REVISION of the mandatory-Genesis-attestation proposal; separately record the technical preference for release-level attestation under Option B.  
**Formal disposition:** NOT DECIDED.

---

## 7. Combined proposed architecture (design only)

The following is a conceptual, acyclic design. It is not the current Policy DAG and must not be implemented or treated as normative before authorization.

1. **Policy/NAC:** the Policy defines and authorizes artifact classes, inclusion/exclusion rules, closure conditions and verification requirements.
2. **Candidate Identity Manifest:** inventories exact normative artifact bytes and required dependencies; computes the Manifest identity under a named canonicalization/digest profile.
3. **E0:** freezes the already-computed Manifest identity together with the existing required Policy/Scope/IDV/ACCTV/KEYBIND evidence.
4. **Genesis Declaration:** declares adoption of the same exact Policy and Manifest identities and references the same E0.
5. **Signature and post-signature evidence:** the actual claimant signature, Witness and E1 evidence follow the Policy's order.
6. **Initial Anchor:** directly commits the same Manifest identity and the existing Declaration/Signature/E1 components.
7. **Final Anchor / State Recognition:** continue through the existing predicates and Registry state-recognition sequence.
8. **Archive Attestation:** under the recommended Option B, is generated for each released ZIP and references the Manifest digest, but is not a Genesis prerequisite.

The Candidate Identity Manifest excludes itself from its own payload inventory under a fixed reserved-object rule, and excludes downstream E0/Genesis/signature/Witness/Anchor/Registry records. Its digest is computed over its own canonical bytes and then referenced by E0, Genesis and Anchor. The archive digest is computed only after the ZIP has been assembled and is recorded outside the ZIP.

The five digest dimensions must remain distinct:
- Policy canonical/domain-separated digest;
- individual raw-file digests;
- Schema Inventory digest;
- Candidate Identity Manifest digest;
- distribution ZIP SHA-256.

No one of these may substitute for another.

---

## 8. Crosswalk closure required by the design

The seven remaining direct file-level mapping gaps should be resolved in a separate Crosswalk correction schedule. This review does not create those edges or alter the DAG.

| Item | Required disposition in a future authorized correction | Main graph placement |
|---|---|---|
| MODEL_B_SELECTION_RECORD → E0 | Add the definite missing producer/consumer relation and negative test | Bootstrap Genesis DAG |
| BP-18 source query | Map the query record, evaluator, predicate result and BPR consumers | Genesis predicate-evidence subgraph, subject to exact source confirmation |
| Document Envelope | State universal schema-validation coverage and file identity | Generic Schema/validator contract, not necessarily a runtime DAG node |
| Fork Recovery | Map the recovery Schema/rules to the recovery workflow and its evidence | Separate Registry/Fork Recovery lifecycle graph |
| Policy Registry Event | Map event producers, writer input, validation and projection | Separate Registry lifecycle graph |
| Policy Registry Record | Map snapshot/state projection and fork-state consumers | Separate Registry lifecycle graph |
| Predicate Schema 2 | Map predicate-result validation and the applicable BPR/BP consumers | Generic Predicate Schema/validator contract |

The two Account-Control Schema files retain their existing Crosswalk Markdown ACCTV narrative mapping; a future machine-verifiable Crosswalk should encode the relationship explicitly if the adopted mapping profile requires file-level edges.

Do not add every file as a bootstrap DAG node. Do not treat P0-E digest inclusion as P0-E semantic completion.

---

## 9. Authority, correction path and unresolved governance gaps

### 9.1 What the current Policy supports

The reviewed Model B clauses support:
- no prior Product Owner requirement;
- no prior governance authority requirement;
- no Founder Claimant authority before establishment;
- first Founder Genesis Declaration as the constitutive initial adoption instrument;
- adoption-pending after signature, followed by required predicates, anchor receipt verification and append-only State Recognition before effective authority.

P0-B's narrow interpretation supports E0 as the pre-signature technical/artifact Freeze mechanism. It does not name the physical E0 preparer as a governance authority or create a separate governance Freeze approver.

### 9.2 What the current Policy does not specify

The current source does not name:
- a separate pre-Genesis NAC approver;
- a prior Product Owner or general candidate reviewer;
- a correction initiator for a signed but still pending pre-establishment attempt;
- an independent materiality adjudicator for disputed pre-establishment corrections;
- a trusted archive-attestation signer/service or its authority model.

These are NOT SPECIFIED, not implied permissions.

A future normative correction should define objective criteria for materiality and preserve immutable prior attempts. For example, a change to Policy bytes, NAC rules, normative inventory membership, any normative artifact bytes, required dependency edges, or digest/canonicalization profile should be treated as material unless a precise authorized rule states otherwise. A disputed or unclassified change should fail closed. This is a proposed corrective rule, not an existing one.

Anyone may prepare technical evidence or propose a candidate correction as a non-authoritative act; preparation does not adopt the correction. The constitutive Genesis path remains the only identified Model B initial adoption mechanism. The still-unspecified replacement/initiator procedure after a signed-but-pending attempt remains a separate NORMATIVE_GAP.

### 9.3 Applicable version/correction path

The existing pre-establishment material-correction clause requires:
- a new package version;
- a new signature;
- a new Initial Genesis Anchor;
- preservation of prior attempts as history, without silent replacement.

The current after-establishment path instead relies on a decision by the currently established authority within scope, a new Policy version/digest, a supersession record, independent verification and applicable external anchoring.

This design report cannot authorize either path. No new version number is assigned. R2.2.5/R2.2.6 historical artifacts remain untouched.

---

## 10. Formal review recommendation and unresolved gates

| Gate | Finding | What is needed next |
|---|---|---|
| R-03 NAC | RETURN FOR REVISION recommended | Complete classification taxonomy, closure rules, fail-closed behavior, versioning and adoption/authority path |
| R-04 Option C Manifest | RETURN FOR REVISION recommended | Complete Manifest contract, package-member completeness, dependency model, self-reference treatment, digest profile and test vectors |
| R-05 same Manifest binding | RETURN FOR REVISION recommended | Mandatory E0/Genesis/Anchor fields, equality constraints, Crosswalk and DAG updates, compatible Schema/version plan |
| R-06 ZIP Attestation | RETURN FOR REVISION recommended | Decide whether ZIP is the adopted unit or distribution container; define attestor trust model and release verification |
| R-01 | NOT DECIDED | Separate authorized selection of exact R2.2.5 correction input; preserve all historical variants |
| R-02 | NOT DECIDED | Separate authorized handling of R2.2.6; do not import its Schema 2 semantic delta by implication |
| R-07 | NOT DECIDED | Keep P0-E lifecycle evolution separate absent an authorized scope decision |
| R-08 | NOT DECIDED | Preserve narrow Model B interpretation; do not create a prior approval role |
| R-09 | NOT DECIDED | No version number now |
| R-10 | NOT DECIDED | No candidate generation now |

### 10.1 Required gates before a new candidate can be considered

1. The proper authority path for the pre-establishment correction is confirmed from Policy, without creating an unprovided role.
2. The candidate input choice and R2.2.6 treatment have their own formal dispositions.
3. NAC rules are complete enough to define the normative universe and every file classification.
4. Option C Manifest semantics are complete and independently testable.
5. E0, Genesis and Initial Anchor contracts bind one identical Manifest identity.
6. R-06 Archive Attestation scope and trust model are separately decided.
7. Seven Crosswalk file-level gaps are explicitly dispositioned; no false DAG dependencies are introduced.
8. P0-E remains separately tracked and is not represented as semantically complete by digest-only inventory.
9. Only after applicable authorization may the project assign version identifiers and consider generating a successor immutable candidate.

No item above is satisfied merely by this report, a GitHub issue comment, a PR approval, a merge, CI or an AI recommendation.

---

## 11. Preservation confirmation

This design review:
- does not modify R2.2.5, R2.2.6, R2.2.3 or any historical archive;
- does not modify Policy v1.1.0, any Schema, Crosswalk, Registry, Fork Recovery contract or DAG;
- does not create NAC or Manifest normative files;
- does not assign R2.2.7 or any other candidate version;
- does not generate a new candidate archive;
- does not execute Policy Freeze, Adoption, Genesis signature, Trust Root establishment, implementation authorization or release;
- does not appoint a Product Owner, approver, reviewer, attestor or other governance role;
- does not change any Issue #811 R-01–R-10 formal disposition.

**Final technical conclusion:** Option C with a Policy-authorized NAC and explicit same-Manifest E0/Genesis/Initial Anchor binding is the preferred route to resolve the identity-closure design problem. ZIP byte attestation should, by default, verify released distributions rather than define the normative candidate identity. These remain proposed normative changes pending the applicable formal authority and disposition path.

**Current project conclusion:** P0-D remains BLOCKED; D0 remains NOT PASSED; R-01 through R-10 remain formally NOT DECIDED; no new candidate generation is authorized.
