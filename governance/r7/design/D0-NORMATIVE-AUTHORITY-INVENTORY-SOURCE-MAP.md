# D0 — Normative Authority & Inventory Source Map

**Task:** TASK-R7-CANDIDATE-IDENTITY-CLOSURE-DESIGN  
**Status:** SOURCE MAP DRAFT — D0 NOT PASSED — D4 NOT FROZEN — D5–D8 NOT FINAL  
**Review branch:** `r7/task-p0-identity-closure`  
**Candidate source references:** R2.2.5 branch head `12f075be44200dba942164047848cbb2ecddda25`; R2.2.6 materialization head `89154c84e5c93578d24ac89adf65d6ff4167c27c`; R2.2.6 overlay `fa42515a798f4a6bf54b17364a293b09cc1e579f`.  
**Purpose:** trace each relevant source's exact locator, version/identity, digest evidence, authority clause, coverage, exclusions, and independent verification method. This is an adjudication/design aid, not a Policy amendment, adopted inventory, Manifest, Freeze, Genesis, Anchor, or implementation authorization.

## 1. Controlling D0 question

Can an independent verifier derive the complete set of normative artifacts from an authorized source that is independent of the proposed Candidate Identity Manifest, then prove that the Manifest contains exactly that set?

D0 has two separate obligations:

1. **Classification authority:** an applicable normative source must authorize a source/rule to classify artifact types and define the complete normative inventory. A source that merely lists paths, references other documents, validates relationships, or records package provenance is not automatically such an authority.
2. **Inventory completeness:** after the authority is established, an independent process must discover and classify every applicable artifact, close all required references, and compare the result with the candidate's actual bytes.

A digest of a self-declared Manifest proves only the identity of that Manifest. It does not prove either obligation above.

## 2. Evidence and digest conventions

- GitHub branch names are locators, not immutable identities. Commit SHAs below are fixed source references.
- Git blob SHA-1 values shown for repository files are Git object identifiers, **not** SHA-256 normative content digests.
- SHA-256 values are labelled by the object they identify: raw Policy JSON, canonical Policy bytes, domain-separated Policy Digest, Schema file, archive, or payload checksum. These are not interchangeable.
- A package-internal path is not a repository path. Where the exact package member was not re-opened in this D0 pass, it is marked **member locator inherited from prior evidence / re-open required**.
- A source's version label does not establish immutable byte identity.
- “Authority clause” means the exact normative clause that could support classification or lifecycle authority. A project ledger, README, PR, test, source lock, or audit record is not itself a Policy authority unless the Policy expressly gives it that role.
- Unknown, unavailable, ambiguous, or not independently re-opened data is recorded as **NOT VERIFIED**, not inferred.

## 3. Source register

### D0-S01 — Policy v1.1.0 candidate Policy JSON and canonical bytes

- **Locator:** candidate archive R2.2.6, package member under `policy/`; candidate source manifest identifies Policy ID/version but does not expose the full member path in its top-level JSON. R2.2.5 README says package `policy/` contains Policy JSON, canonical JSON, digest manifest, and readable Policy. Candidate lineage: R2.2.5 `12f075be44200dba942164047848cbb2ecddda25`; R2.2.6 materialization `89154c84e5c93578d24ac89adf65d6ff4167c27c`.
- **Version:** Policy ID `STAGENT-R7-BOOTSTRAP-POLICY`, version `1.1.0`.
- **Identity evidence:** raw JSON 156,754 bytes, SHA-256 `c57a333d5b69255f869edbefb0d09116d92669e3b402c5d4158e664dcaa32d22`; canonical bytes 129,991 bytes, SHA-256 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`; recomputed domain-separated Policy Digest `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`. Values recorded in WP-1/WP-2 and source-inventory evidence. R2.2.5 and selected R2.2.6 Policy bytes were reported byte-identical.
- **Authority clauses / pointers:** inspect the actual v1.1.0 Policy at `/bootstrap`, `/constitution`, `/roles`, `/amendment_and_supersession`, `/registry_protocol`, `/state_model`, `/record_schema_catalog`, `/artifact_contracts`, `/initial_genesis_anchor`, and applicable BP predicates. These define governance/record obligations; **no inspected pointer has yet been shown to expressly designate a complete Candidate Normative Artifact Inventory authority**.
- **Coverage:** Policy rules, role/authority model, lifecycle, record contracts, schema catalog references, Genesis/Anchor and Registry requirements to the extent actually present in the Policy bytes.
- **Exclusions / limits:** a Policy Digest does not by itself bind separate Schema bytes, Crosswalk, DAG, Registry/Fork Recovery schemas, archive bytes, source overlay, or every normative dependency. The unchanged Policy Digest across R2.2.5/R2.2.6 does not resolve the candidate/Schema identity contradiction.
- **Independent verification:** retrieve exact archive bytes from immutable candidate ref; extract raw Policy member; compare raw SHA-256 and byte length; reproduce canonicalization using the Policy-declared profile; recompute domain-separated Policy Digest; compare R2.2.5 and R2.2.6 raw/canonical bytes; verify every cited JSON Pointer against those exact bytes.
- **Status:** Policy byte identity recorded PASS for the selected archives; authority as a complete inventory-classification root **NOT ESTABLISHED**.

### D0-S02 — Inherited Bootstrap Policy v1.0.0 JSON and scope rules

- **Locator:** R2.2.5 source lock identifies preserved archive member `preservation/v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.json` and canonical companion `preservation/v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json`. Source lock path within R2.2.5 package: `crosswalk/upstream-source-lock.json`.
- **Version:** Bootstrap Policy v1.0.0 (inherited normative source as cited by R2.2.5 Crosswalk).
- **Identity evidence:** raw SHA-256 `1ad0b69204aa587d5a087848ba4d3da04d47633178e2bbea70cbe73cee464370`; canonical SHA-256 `b147543a8dea0cfb86a524222643c6694341a43f296f9bfe6d238f0e0906e8c3`. Source-lock Git blob at R2.2.5 branch: `9bdff4b484e45895885985ab661eb177ef8d0f08` (Git SHA-1, not Policy content SHA-256).
- **Authority clauses / pointers:** `/scope_rules/manifest_is_deny_by_default_allow_list`; `/scope_rules/manifest_expansion_requires_new_version_digest_review_and_anchor`; `/predicate_schema/acceptance_conditions/BP-14_SCOPE_MANIFEST_COMPLETE_AND_DIGEST_BOUND`; `/predicate_schema/acceptance_conditions/BP-17_ALL_PACKAGE_DIGESTS_AND_VERSIONS_CONSISTENT`.
- **Coverage:** the *Project Scope Manifest* is deny-by-default; scope expansion requires a new version, digest review and anchor; BP-14 requires a complete, digest-bound Scope Manifest; BP-17 checks package digests/version consistency.
- **Exclusions / limits:** this is authority for the Scope Manifest and bounded project scope as written. It does **not yet prove** that the Scope Manifest is the Candidate Normative Artifact Inventory, nor that its allow-list classifies every Policy, Schema, Crosswalk, Registry, Fork Recovery, DAG, source-lock and lifecycle artifact. Scope inclusion and normative artifact classification are related but not identical questions.
- **Independent verification:** re-extract the exact v1.0.0 member from the selected archive; verify raw/canonical SHA-256; resolve the four JSON Pointers; trace BP-14/BP-17 consumers through Crosswalk and DAG; demonstrate whether those clauses enumerate the complete normative artifact classes or only scope resources.
- **Status:** exact source pointers and digest evidence recorded; potential inventory-authority relevance **PARTIAL**; equivalence to a complete normative inventory root **NOT VERIFIED**.

### D0-S03 — R2.2 Policy source text (inherited contract source)

- **Locator:** R2.2.5 source lock: archive `preservation/candidate-r2.2/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.zip`; member `Stagent_R7_Policy_v1.1.0_Candidate_R2.2/policy/Policy-v1.1.0-Candidate-R2.2.md`.
- **Version:** Candidate R2.2 Policy v1.1.0 (source contract cited by R2.2.5).
- **Identity evidence:** archive SHA-256 `d1aa5a6dc29876fbc741a30ecb2f4c129f173db54843cdd60521c495497d7343`; member SHA-256 `96087d4c66c292f3b1e077bb195946d95866a3b8e29ca7c64c22c68a16d9f745`.
- **Authority clauses:** sections `2.1 Bounded scope`, `6.2 Identity and signing credential`, `6.3 E0 — Pre-Signing Evidence Manifest`, `6.4 D and SIG`, as recorded in source lock.
- **Coverage:** explicit R2 scope, E0, declaration/signature and Policy-to-Genesis contracts referenced by Crosswalk edges R7E-001, R7E-008, R7E-010–R7E-014.
- **Exclusions / limits:** this predecessor source is not a substitute for the full v1.1.0 Policy JSON or the full Schema/Registry/Fork Recovery/DAG inventory. The PR #804 README is contextual rationale only, not normative Policy text.
- **Independent verification:** re-extract exact member from exact archive; verify archive/member SHA-256; check each Crosswalk edge against the cited section and its inherited v1.0.0 pointer.
- **Status:** source-lock trace is recorded; fresh re-extraction is required before final D0 pass.

### D0-S04 — Policy record_schema_catalog and Document/Predicate Schemas

- **Locator:** Policy JSON pointer `/record_schema_catalog`; package members under `schemas/`; R2.2.6 overlay additionally supplies `governance/r7/candidates/R2.2.6/post-overlay/schemas/schema-version-matrix.json`.
- **Version:** Policy v1.1.0; declared Document Schema / Predicate Schema pair `2 / 2`. R2.2.6 Model B Selection Record Schema remains labelled version 2.
- **Identity evidence:** Schema Version Matrix SHA-256 `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`; Model B Selection Record Schema SHA-256 `44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69`. The R2.2.6 post-overlay matrix Git blob is `4b416e5cda5afc41d5607c879099f3985575bebc` (Git SHA-1). WP-2 records 29/29 catalogued Schema path matches for the inspected package; package-level source inventory reports 28 schema documents for the R2.2.5 package, so the differing counts must be reconciled by scope/version rather than silently combined.
- **Authority clauses / pointers:** Policy `/record_schema_catalog`; Schema Version Matrix; applicable `/artifact_contracts/records/*` and `/predicate_schema/acceptance_conditions/*`. Exact per-Schema authority pointers and the complete matrix contents must be re-opened and enumerated in the final source register.
- **Coverage:** Schema names/paths and version labels in the catalog; validation contracts and referenced record/predicate shapes; local `$ref` closure.
- **Exclusions / limits:** the catalog's existence does not prove that every catalogued file's bytes are committed by Genesis/E0; nor does a catalog of record Schemas automatically include Crosswalk, DAG, Registry protocol, Fork Recovery rules, source locks or amendment instruments. R2.2.6 changes a Model B Schema's required field while retaining Schema version 2; this is part of P0-A's unresolved identity conflict.
- **Independent verification:** extract every Schema member; produce a path/type/version/length/raw-SHA-256 table; resolve every local `$ref`; reject missing, duplicate, dangling and case-colliding paths; validate each schema; compare exact catalog paths and matrix tuple; diff R2.2.5 vs R2.2.6 bytes; reproduce the recorded 29/29 and package-local tests.
- **Status:** per-file content evidence exists for named examples; complete immutable Schema inventory and its authority binding **BLOCKED / NOT VERIFIED**.

### D0-S05 — Crosswalk

- **Locator:** R2.2.5 package member under `crosswalk/`; R2.2.5 `TRACEABILITY-DELTA.json` points to `crosswalk/upstream-source-lock.json`; candidate README identifies `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json` and readable Crosswalk Markdown.
- **Version:** R2.2.5 Crosswalk; 64 edges; 143 consumer field paths in the recorded package checks.
- **Identity evidence:** R2.2.5 traceability delta Git blob SHA-1 `62a71a613a135a5d6f713cf822521ba2e58a1666`; candidate README Git blob SHA-1 `d8a84e2c72ab27d384bb0f6bcc4276831ba0694c`. These are Git blob IDs, not Crosswalk SHA-256. Exact Crosswalk member SHA-256 is **NOT RECORDED IN THIS D0 PASS**.
- **Authority clauses:** Crosswalk edge IDs R7E-001, R7E-005, R7E-008, R7E-010–R7E-014 cite Policy and Schema sources. The Crosswalk is a traceability/validation map; no clause yet proves it has authority to define the exhaustive normative artifact class set.
- **Coverage:** source-to-contract/schema/record mappings, consumer field paths, and explicit references between Policy, E0, Genesis and related contracts.
- **Exclusions / limits:** Crosswalk consistency does not establish that the Crosswalk itself is the authority root; nor does a set of 64 edges prove that no normative source/artifact class was omitted from the Crosswalk.
- **Independent verification:** re-extract Crosswalk and source lock; calculate SHA-256; validate all edge source pointers against exact Policy bytes; enumerate every consumer field path; compare edge coverage against all Policy artifact contracts and all schema/catalog entries; run omission mutation tests.
- **Status:** strong traceability evidence; completeness authority **NOT ESTABLISHED**.

### D0-S06 — Bootstrap DAG

- **Locator:** R2.2.5 package member under `crosswalk/`; upstream source lock identifies upstream DAG at `docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/bp20-dag/r7-bootstrap-dependency-graph.json`, source commit `a0dfb46419c17d3a5e8646c22896c7282ba7b87a`, Git blob `be70578bb7b89b965e867e96db664eda9f7e9631`.
- **Version:** DAG v2; 19 nodes, 64 edges, 3 forbidden edges in R2.2.5 traceability delta.
- **Identity evidence:** upstream Git blob SHA-1 above; exact package DAG SHA-256 **NOT RECORDED IN THIS D0 PASS**.
- **Authority clauses:** DAG topology source and Policy bootstrap/Freeze/Genesis/amendment provisions; exact Policy pointers must be attached edge-by-edge. R2.2.5 source lock expressly says DAG JSON is the topology source.
- **Coverage:** allowed/forbidden dependency ordering, including P/S/IDV/ACCTV/KEYBIND → E0 → Declaration → Signature as recorded in P0-B.
- **Exclusions / limits:** topology does not, by itself, authorize artifact classes or prove that all normative files appear as nodes. A DAG can be complete only relative to an independently authorized node inventory.
- **Independent verification:** fetch exact DAG blob at fixed commit; hash raw bytes; parse nodes/edges; check acyclicity and forbidden edges; reconcile every node with Policy contracts, Crosswalk, Schema catalog, Registry and Fork Recovery sources; test an omitted normative node.
- **Status:** topology source identified; inventory completeness authority **NOT ESTABLISHED**.

### D0-S07 — Registry protocol, event schemas and snapshots

- **Locator:** Policy `/registry_protocol` and `/artifact_contracts`; package schemas under `schemas/`; source inventory and WP-3 identify Registry event/snapshot Schemas. Exact package member paths and schema list must be re-opened.
- **Version:** Policy v1.1.0 Registry protocol and associated Schema versions; exact per-file version list **NOT VERIFIED IN THIS PASS**.
- **Identity evidence:** individual Registry schema SHA-256 values **NOT RECORDED IN THIS D0 PASS**. Candidate package checksum file exists for R2.2.3; R2.2.6 payload checksums 159/159 were verified in prior evidence, but the package checksum file is not itself proof of classification authority.
- **Authority clauses:** Policy `/registry_protocol`, relevant `/artifact_contracts`, state model, BP-01..BP-20 and Registry event/snapshot schema contracts. P0-C adjudication states Registry writer is recorder, not governance authority.
- **Coverage:** append-only event integrity, stream identity, sequence/state transitions, writer/recorder constraints, snapshots and State Recognition conditions.
- **Exclusions / limits:** Registry integrity and event schemas do not automatically define the complete normative artifact set; a Registry writer cannot create normative authority by recording an event.
- **Independent verification:** extract all Registry schemas; hash and validate; trace each event type to Policy clauses and Crosswalk consumers; verify append-only/sequence/fork constraints; prove each Registry contract is included by an independent inventory rule.
- **Status:** normative dependencies identified; complete per-file register and completeness authority **NOT VERIFIED**.

### D0-S08 — Fork Recovery rules and Schema

- **Locator:** Policy `/artifact_contracts`, `/registry_protocol`, amendment/recovery provisions; package member under `schemas/` and associated rules/contracts. Exact path list to be re-opened.
- **Version:** R2.2.5 strict phase-bound, typed and mutually exclusive Fork Recovery modes inherited from selected R2.2.4 parent; exact Schema version **NOT VERIFIED IN THIS PASS**.
- **Identity evidence:** per-file SHA-256 **NOT RECORDED IN THIS D0 PASS**. R2.2.5 README documents the inherited strict contracts; it is descriptive candidate metadata, not the normative authority.
- **Authority clauses:** Policy recovery/amendment/supersession and Registry fork provisions; exact JSON pointers/sections remain to be attached.
- **Coverage:** fork detection, mode-specific evidence, mutually exclusive recovery modes, stream identity and history-preserving recovery.
- **Exclusions / limits:** recovery mode completeness does not classify every normative artifact; no recovery record or README can expand its own authority.
- **Independent verification:** extract exact rules and schemas; hash; trace every mode to Policy and DAG; run mode exclusivity, phase binding, identity, conflict and recovery negative tests; reconcile against Registry event contracts.
- **Status:** family identified; exact artifact inventory and authority closure **NOT VERIFIED**.

### D0-S09 — E0, Genesis Declaration, signature, Initial/Final Anchor contracts

- **Locator:** Policy `/artifact_contracts/records/E0`, Genesis/Declaration records, `/initial_genesis_anchor`; package schemas include E0/E1, Founder Genesis Declaration, Initial/Final Anchor. WP-3 records the existing binding trace.
- **Version:** Policy v1.1.0; schema version pair 2/2 as declared; exact per-record Schema version and raw digest table **NOT VERIFIED IN THIS PASS**.
- **Identity evidence:** individual schema SHA-256 values **NOT RECORDED IN THIS D0 PASS**. P0-B records E0 `policy_ref`, Policy/schema version tuple, `frozen_at`, and `manifest_digest`; the semantics of `manifest_digest` must be read from the exact E0 contract and must not be presumed to mean Candidate Identity Manifest.
- **Authority clauses:** E0 artifact contract, Crosswalk R7E-005/R7E-010/R7E-012, Genesis Declaration contract, signature rules, Anchor `must_bind`, and `e0_component_digest_set`.
- **Coverage:** current mandatory Policy/E0/Scope/Declaration/Signature/Anchor references and their exact contract-defined commitments.
- **Exclusions / limits:** current WP-3 finding says the mandatory chain does not require complete Schema byte inventory, complete candidate archive or all normative dependency bytes; optional Anchor digest-map entries do not establish mandatory component binding. No live claimant-bound E0, signed Genesis, Anchor receipt or State Recognition event is evidenced.
- **Independent verification:** extract every record Schema and contract; hash; trace E0 fields through Crosswalk and DAG; build field-by-field required/optional matrix; verify exact digest input semantics; test cross-candidate substitution and missing-component cases. Keep normative contract review separate from actual identity/key/Witness/receipt execution.
- **Status:** existing limited binding chain documented; complete candidate identity closure **BLOCKED**; operational execution **NOT VERIFIED**.

### D0-S10 — Candidate source locks, revision/provenance, archive-parts and package checksums

- **Locator:** R2.2.5 `governance/r7/candidates/R2.2.5/upstream-source-lock.json`, `TRACEABILITY-DELTA.json`, `distribution/ARCHIVE-PARTS.json`, `distribution/*.zip.sha256`; R2.2.6 `governance/r7/candidates/R2.2.6/CANDIDATE-SOURCE-MANIFEST.json`, `overlay/`, `post-overlay/`, `distribution/ARCHIVE-PARTS.json`, `distribution/materialization-audit.json`.
- **Versions:** source lock version 2; Candidate R2.2.5; Candidate R2.2.6.
- **Identity evidence:** R2.2.5 parent archive SHA-256 `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9`; R2.2.4 alternate archive `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea`; R2.2.6 parent archive SHA-256 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`; R2.2.6 final archive SHA-256 `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`; R2.2.6 overlay SHA-256 `73be98bc90262dc8869327d8322400b44c1d2764745cbddd34ed599a0ca237f1`; output archive 13,528,825 bytes, 159 payload files. R2.2.5 source-lock Git blob SHA-1 `9bdff4b484e45895885985ab661eb177ef8d0f08`; R2.2.6 source-manifest Git blob SHA-1 `1c8523054a0d9cf4e62c0a69512896c7d084455e`.
- **Authority clauses:** provenance and archive manifests establish derivation/reconstruction evidence; they are not normative authority for deciding what must be normative. Policy source-lock requirements, if any, must be located in the exact Policy clauses.
- **Coverage:** source commits, parent lineage, overlay files, archive parts, output archive identity, payload checksums, materialization reproducibility.
- **Exclusions / limits:** a source manifest or archive-parts manifest describes what its author packaged; it cannot independently prove that every normative artifact was included. ZIP SHA-256 identifies exact ZIP bytes, not the normative candidate adopted by Genesis. Earlier R2.2.5 variant `40ae2…` remains unavailable as original bytes and the reported 151→164 payload-count discrepancy remains unexplained.
- **Independent verification:** fetch immutable source refs; recompute Git blob and SHA-256 values; reconstruct parent + overlay; compare archive bytes; verify every payload checksum; compare archive member list to the independent normative inventory produced under D4; keep provenance identity distinct from normative identity and distribution identity.
- **Status:** selected archive identities and 159/159 R2.2.6 payload checksums recorded PASS; complete normative membership **NOT PROVEN**.

### D0-S11 — P0 adjudication, WP records, Issue #810 and design artifacts

- **Locator:** `governance/r7/adjudication/decisions/P0-A…P0-E.md`, `WP-1…WP-7`, `evidence/source-inventory.md`, `governance/r7/design/TASK-R7-CANDIDATE-IDENTITY-CLOSURE-DESIGN.md`, Issue #810.
- **Version:** review artifacts on branch `r7/task-p0-identity-closure`; current fetched blob IDs include source inventory `65065cd762f6bc97261b30638ad7a1e0780b5aee`, P0-A `d4713bd94e8694ec3c142b3bdf3cbb2dbbe9ad1f`, P0-C `becad208cad20651bf42e710988db2c79fb4c127`, P0-D `bce2fd02655ddc33278ac30a3a5cb34c9333688f`, design spec `6cbb7662bebb027c199508cbf67472a4faec9f99` (all Git SHA-1 blob IDs).
- **Authority clauses:** these are review/evidence records, not Policy authority. They must not be cited as the source of a normative obligation.
- **Coverage:** source extraction results, interpretations, evidence quality, blockers, and proposed next work.
- **Exclusions / limits:** Issue #810, PR descriptions, CI, audit notes and this D0 document cannot elevate an artifact into the normative set unless an applicable Policy clause authorizes that role.
- **Independent verification:** re-fetch each immutable review ref; reproduce cited source checks against candidate source bytes; preserve counter-interpretations; distinguish claims from normative text.
- **Status:** useful review evidence only; no normative classification authority.

## 4. Critical distinction: Project Scope Manifest is not yet Candidate Normative Inventory

The v1.0.0 Policy pointers in D0-S02 establish a deny-by-default, digest-bound **Project Scope Manifest** and controlled scope expansion. This is relevant and may constrain what a candidate can include. It does not automatically answer the different question: “Which Policy, Schema, Crosswalk, Registry, Fork Recovery, DAG, source-lock, record-contract and lifecycle files constitute the complete normative artifact set whose bytes Genesis adopts?”

Before treating the Scope Manifest as D4's authority root, the reviewer must prove from exact Policy text that:
1. its defined subject includes normative governance artifacts, not only bounded project resources;
2. its inventory semantics enumerate all normative artifact classes and their transitive dependencies;
3. its expansion and omission rules cover every source family listed in this map;
4. its digest is required to be bound by the relevant E0/Genesis/Anchor chain for this purpose; and
5. the authority to classify and maintain that complete set is specified.

Absent these proofs, Scope Manifest authority is **PARTIAL**, not a pass for D4.

## 5. Authority and coverage matrix

| Source family | Authority to define complete normative inventory? | Current coverage conclusion |
|---|---|---|
| Policy v1.1.0 | Not yet shown by exact clause | Governing Policy source; likely highest-level source, but no complete inventory-root clause identified |
| Inherited v1.0.0 Scope Manifest rules | Proven for bounded scope Manifest only | Relevant but not proven equivalent to candidate normative inventory |
| R2.2 predecessor Policy | Source for explicit inherited contracts | Limited contract authority; not full inventory proof |
| Schema catalog / Schema matrix | Enumerates schema paths/types/versions | Schema-family coverage only; not all normative dependencies |
| Crosswalk | Maps source-to-contract and consumer fields | Traceability, not proven exhaustive classification authority |
| DAG | Defines dependency topology | Topology, not proven exhaustive node universe |
| Registry protocol/event schemas | Defines Registry lifecycle and event contracts | Registry family only |
| Fork Recovery | Defines recovery modes and evidence | Recovery family only |
| E0/Genesis/Anchor contracts | Define bootstrap binding and evidence | Current binding is incomplete for candidate identity |
| Source lock/archive manifest/checksum | Provenance and packaging evidence | Cannot self-authorize normative membership |
| P0/WP/Issue/CI records | Adjudication and evidence | Non-normative review evidence |

## 6. Independent D0 verification protocol

The independent reviewer must execute the following without treating the proposed Manifest as an input authority:

1. Acquire the exact Policy v1.1.0 source bytes and inherited Policy sources from immutable archives/commits. Verify raw bytes, canonical bytes, Policy Digest and every referenced JSON Pointer.
2. Extract the complete `record_schema_catalog`, every Document/Predicate Schema, all local/external references, artifact contracts, Crosswalk, DAG, Registry schemas, Fork Recovery schemas, Genesis/E0/Anchor schemas, source locks and lifecycle instruments from the exact candidate.
3. Build a source-to-artifact matrix: every source clause → required artifact class → exact artifact(s) → downstream consumer(s) → binding point(s). Do not use the Manifest to discover or justify its own membership.
4. Determine whether an existing Policy clause expressly authorizes one source to define the complete normative inventory. If yes, demonstrate its scope covers every class and transitive dependency. If not, record **NOT SPECIFIED** and classify any proposed new authority rule as **PROPOSED NORMATIVE CHANGE**.
5. Independently discover all files in the candidate and classify them using only the established authority. Treat unclassified or semantically normative files as REJECT/BLOCKED, never as silently excluded.
6. Reconcile all catalogues and graphs: Policy catalog ↔ Schema files ↔ Crosswalk ↔ DAG ↔ Registry ↔ Fork Recovery ↔ E0/Genesis/Anchor ↔ source lock/archive members.
7. Verify each artifact's exact raw bytes and digest; validate schemas and all local references; identify external references and require pinned content or a source-authorized resolution method.
8. Run omission and adversarial tests: omitted normative file; new normative file outside a declared directory; orphaned schema; dangling reference; duplicate identity; case/path collision; source-lock mismatch; archive payload mismatch; unclassified normative file.
9. Have an independent reviewer reproduce the inventory from source clauses and candidate bytes without using the proposed Manifest as the classification oracle.

## 7. D0 blockers and decision

**D0 result: NOT PASSED — AUTHORITY ROOT NOT ESTABLISHED.**

Blocking findings:
- The Policy v1.0.0 Scope Manifest rules are exact and material, but the current evidence does not prove they define the complete Candidate Normative Artifact Inventory rather than the bounded project scope.
- The Policy v1.1.0 `record_schema_catalog` is a schema catalogue, not by itself a complete catalogue of Crosswalk, DAG, Registry, Fork Recovery, source-lock and lifecycle normative dependencies.
- Crosswalk and DAG provide mappings/topology, but neither has been shown to authorize or enumerate the complete normative source universe.
- Registry and Fork Recovery contracts define their own domains, not the complete cross-domain inventory.
- E0/Genesis/Anchor currently fail to mandatorily bind the full Schema/dependency closure (P0-D BLOCKED).
- Candidate source locks, archive parts and package checksums prove provenance/package integrity only; they cannot certify normative completeness.
- R2.2.6's Policy/Schema/Candidate identity conflict (P0-A BLOCKED) and unresolved R2.2.5 `40ae2…` historical archive variant remain open.
- Exact per-file SHA-256 values and exact package member paths for several families (Crosswalk, DAG, Registry, Fork Recovery, E0/Genesis/Anchor) have not yet been fully re-opened and recorded in this pass.

**D0 cannot pass by design assertion.** It requires the independent source-to-artifact reconstruction in Section 6 and exact source-level authority proof. Until then:
- D4 remains OPEN / NOT FROZEN.
- D5 remains conditional design only.
- D6–D8 remain conditional design only.
- P0-A and P0-D remain BLOCKED.
- P0-B remains PASS for narrow E0 technical-Freeze semantics / actual execution NOT VERIFIED.
- No new normative field, classification authority, Manifest contract, Freeze, Genesis, Anchor, Registry recognition, or implementation is authorized by this document.

## 8. Provenance labels for D0 propositions

- Existing Scope Manifest deny-by-default and expansion requirements: **EXISTING POLICY REQUIREMENT**, limited to the subject and scope established by the cited v1.0.0 clauses.
- Existing Policy Schema catalog and E0/Genesis/Anchor contract references: **EXISTING POLICY REQUIREMENT**, limited to their exact text and current coverage.
- Treating the Scope Manifest as a complete Candidate Normative Inventory: **NOT ESTABLISHED**; cannot be labelled existing requirement.
- Treating Crosswalk or DAG as the complete inventory authority: **NOT ESTABLISHED**.
- Building an independent source-to-artifact reconciliation table: **DESIGN CHOICE** as an audit method.
- Requiring a new explicit authoritative normative inventory root if no existing clause supplies one: **PROPOSED NORMATIVE CHANGE**.
- Distinguishing Scope Manifest, Candidate Normative Inventory, Normative Payload Digest and Distribution Archive Identity: **EXISTING CONTRACT CLARIFICATION** where it only separates already distinct objects; any new mandatory bindings remain **PROPOSED NORMATIVE CHANGE**.

## 9. Next evidence required to re-open D0

1. Re-open exact Policy v1.1.0 and v1.0.0 source members from the fixed candidate archives and record full member paths, byte lengths, SHA-256, canonicalization profile and exact clause text.
2. Re-open and hash every file in the 28/29 Schema catalog scope; resolve the count discrepancy and R2.2.6 delta.
3. Re-open and hash the exact Crosswalk, DAG, Registry, Fork Recovery, source-lock, E0/Genesis/Anchor contracts and all relevant schemas.
4. Build the complete clause-to-artifact and artifact-to-consumer graph; explicitly identify normative artifacts that are not listed in the Policy catalog.
5. Prove whether the existing Scope Manifest clauses authorize this full inventory. If not, stop at NOT SPECIFIED and prepare a separately authorized normative-change proposal—do not silently upgrade the Scope Manifest.
6. Re-run independent inventory reconstruction and omission tests; only then adjudicate D0.

---
This file records a bounded source-map finding. It does not change any historical candidate bytes, the Policy, Schema, Crosswalk, Registry, DAG, Fork Recovery, or any E0/Genesis/Anchor record.
