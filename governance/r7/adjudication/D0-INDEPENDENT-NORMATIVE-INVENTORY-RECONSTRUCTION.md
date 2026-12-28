# D0 — Independent Normative Inventory Reconstruction

**Task:** TASK-R7-D0-SOURCE-RECONSTRUCTION-CLOSURE  
**Status:** EXECUTION PARTIAL — D0 NOT PASSED — INDEPENDENT RE-ADJUDICATION NOT YET EARNED  
**Review branch:** r7/task-p0-identity-closure  
**Baseline D0 source-map commit:** 8b808af1c0bd206bee76a9bddc4821214efdc146  
**Register:** D0-RAW-SOURCE-VERIFICATION-REGISTER.json  
**Scope:** source reconstruction and inventory discovery only. No R2.2.5/R2.2.6 candidate mutation, no new normative authority rule, no Manifest adoption, no Freeze, Genesis, Anchor, implementation or release action.

## 1. Executive result

This task has produced the two requested records and established a reproducible distinction between (a) the Project Governance Scope Manifest and (b) a Candidate Normative Artifact Inventory.

The work is **not complete enough to pass D0**. Two original v1.0.0 Policy files were materialized from the Library and their exact byte lengths and SHA-256 values were recomputed in this task. Four immutable GitHub objects were re-fetched from fixed commits and their Git Blob SHA-1 identifiers were confirmed against the returned object metadata. However, the complete R2.2.5 and R2.2.6 ZIP payloads were not reassembled and extracted in this task; therefore most per-file SHA-256 values remain either inherited from prior audit records or declared by source manifests. They are explicitly labelled as such in the register.

Most importantly, the original Scope Manifest clauses do not, on the evidence currently extracted, authorize the Scope Manifest to define the exhaustive cross-domain set of normative Policy, Schema, Crosswalk, DAG, Registry, Fork Recovery, E0, Genesis, Anchor, provenance and lifecycle artifacts. That authority remains **NOT ESTABLISHED**.

## 2. Evidence collection protocol

The reconstruction separates four evidence classes:

1. **Normative authority sources** — Policy text and exact clauses that create obligations or delegate authority.
2. **Normative artifacts and dependencies** — Policy, Schema, Crosswalk contracts, DAG constraints, Registry/Fork Recovery contracts, and E0/Genesis/Anchor records or schemas where the source text makes them binding.
3. **Provenance/distribution artifacts** — source locks, candidate manifests, archive-parts manifests, checksums, archive bytes, commit identities and overlay records.
4. **Review/evidence artifacts** — audit reports, WP records, Issue #810, CI outputs and this adjudication record.

A provenance document can prove where a file came from. A checksum can prove the identity of bytes. A review record can report a conclusion. None of these alone grants normative classification authority.

### 2.1 Fixed-source rules

- A branch name is a locator, not an immutable identity. Every source assertion must use a fixed commit SHA or exact Library file version.
- Git Blob SHA-1 is recorded separately from raw-file SHA-256.
- Raw-file SHA-256 is computed over exact bytes without newline conversion, JSON parsing/re-serialization or Unicode normalization.
- Canonical JSON SHA-256 is computed over the exact canonical byte sequence and is not interchangeable with raw-file SHA-256.
- Domain-separated Policy Digest is a separate identity value and must not be substituted for either file hash.
- Archive SHA-256 identifies the complete ZIP byte stream, not the normative membership of its contents.
- Any source that was not re-opened and hashed in this task is explicitly labelled prior evidence, declared value, or not verified.

### 2.2 Recomputed original source bytes

| Source | Exact bytes | SHA-256 | Result |
|---|---:|---|---|
| v1.0.0 readable Policy JSON | 21,904 | 1ad0b69204aa587d5a087848ba4d3da04d47633178e2bbea70cbe73cee464370 | PASS — recomputed |
| v1.0.0 canonical Policy JSON | 20,411 | b147543a8dea0cfb86a524222643c6694341a43f296f9bfe6d238f0e0906e8c3 | PASS — recomputed |

The readable and canonical files are separate objects. Their different byte lengths are expected; their hashes must not be conflated.

### 2.3 Immutable GitHub objects re-fetched

| Object | Fixed source | Git Blob SHA-1 | What was established |
|---|---|---|---|
| R2.2.5 TRACEABILITY-DELTA.json | 12f075be44200dba942164047848cbb2ecddda25 | 62a71a613a135a5d6f713cf822521ba2e58a1666 | Exact repository object and declared invariants re-fetched |
| R2.2.5 ARCHIVE-PARTS.json | 12f075be44200dba942164047848cbb2ecddda25 | bb8ebc6c608d5820fdea2ef4ba4603c9ecad88c1 | Exact manifest and 14 part descriptors re-fetched |
| R2.2.6 CANDIDATE-SOURCE-MANIFEST.json | fa42515a798f4a6bf54b17364a293b09cc1e579f | 1c8523054a0d9cf4e62c0a69512896c7d084455e | Exact source manifest and declared overlay/archive values re-fetched |
| R2.2.6 schema-version-matrix.json | fa42515a798f4a6bf54b17364a293b09cc1e579f | 4b416e5cda5afc41d5607c879099f3985575bebc | Exact version matrix re-fetched |

The register contains the complete locators and separates the Git object identity from any SHA-256 declared inside the content.

## 3. Independent normative-file discovery

The discovery procedure must not begin by reading the Candidate Identity Manifest and accepting its file list as complete.

### Pass A — derive obligations from normative text

1. Acquire each applicable Policy version from its original immutable source.
2. Extract all normative clauses, including definitions, role/authority rules, artifact contracts, record/schema catalogs, state transitions, amendment/supersession, Registry, recovery, Freeze, Genesis, Anchor, retention and failure rules.
3. For each clause, record exact JSON Pointer or section locator and classify its normative effect.
4. Enumerate every artifact explicitly named or required by the clause.
5. Follow normative references and required dependencies transitively. A reference target does not become authoritative merely because a non-normative README mentions it.

### Pass B — discover actual files without Manifest guidance

Discover files from independent physical and source roots:

- immutable candidate archive member listing;
- fixed Git source commit tree;
- explicitly pinned upstream source commits;
- preserved parent archives and their own internal package indexes;
- normative Policy references and Schema $ref targets;
- Crosswalk source/consumer references;
- DAG node and edge references;
- Registry event/snapshot and Fork Recovery record contracts;
- E0, Genesis Declaration, signature and Anchor contracts;
- amendment, supersession and recovery instruments.

Each discovered file is recorded even if it is ultimately classified as non-normative. This prevents a candidate Manifest from hiding a file simply by omitting it.

### Pass C — classify, do not infer

Use the following audit classifications. These are **DESIGN CHOICE audit labels**, not a new Policy rule:

| Class | Meaning | What can establish the class |
|---|---|---|
| NORMATIVE | Directly imposes a governance obligation or rule | Exact authorized Policy clause or valid delegated normative instrument |
| NORMATIVE-DEPENDENCY | Exact bytes are required to interpret/validate a normative rule | Normative reference, contract, schema or binding requirement |
| IMPLEMENTATION | Executable implementation of a normative rule | Repository/code provenance; not itself authority unless Policy says so |
| EVIDENCE | Test, attestation, audit or verification result | Evidence contract and provenance |
| PROVENANCE | Source lock, parent record, commit locator or lineage proof | Source/lineage contract |
| DISTRIBUTION | ZIP, archive parts, checksum sidecar or packaging index | Distribution contract |
| CONTEXTUAL | Explanation or rationale only | Contextual-source designation; never silently promoted to normative |
| UNCLASSIFIED | No sufficient authority to decide | Must remain visible and block a completeness claim until resolved |

The classification decision must record: source clause, path, exact source commit/archive, version, raw byte length, raw SHA-256, any canonical or domain digest, dependency edges, downstream consumers, and the reason for inclusion/exclusion.

### Pass D — reconcile independent sets

Construct three independently obtained sets:

- **A — Authorized expected set:** artifact classes and dependencies derived from the normative authority sources.
- **B — Discovered actual set:** every file discovered in candidate archives, fixed Git trees and pinned upstream sources.
- **C — Candidate-declared set:** files and digests listed by the candidate's own Manifest/source locks.

Then compare:

- Missing normative files: A minus B must be empty.
- Undeclared normative files: (A intersect B) minus C must be empty.
- Unsupported declarations: C minus A must be classified and justified; it cannot become normative merely by declaration.
- Unclassified files: all remain visible; no silent exclusion.
- Dependency closure: every required reference from A/B resolves to a fixed source identity and exact bytes.
- Candidate completeness: only after the above can the candidate declaration be checked for exact equality with the independently derived set.

This is the central anti-circularity rule: **the Manifest is a comparison target, never the discovery oracle or the source of its own authority.**

## 4. Scope Manifest authority boundary — source-level result

The v1.0.0 original Policy was re-opened and its relevant JSON Pointers resolved. The source states:

- /scope_rules/manifest_is_deny_by_default_allow_list = true
- /scope_rules/manifest_expansion_requires_new_version_digest_review_and_anchor = true
- BP-14 requires a complete, versioned Project Governance Scope Manifest whose digest is consistently referenced through the Genesis package.
- BP-17 requires consistency among Policy, Declaration, Scope Manifest, pre-/post-signing evidence manifests, Signature, Witness and Initial Anchor digest/version references.
- The constitution's bounded-scope rule limits governance to Stagent and resources/actions individually identified in a versioned Project Governance Scope Manifest, with separate operational-control, rights and authority evidence.
- The required Genesis package includes a canonical Project Governance Scope Manifest and the Bootstrap Policy.

These clauses prove that the Project Governance Scope Manifest is mandatory and that it is deny-by-default, resource-scoped and digest-bound.

They do **not**, in the text re-extracted here, say that the Scope Manifest:
1. enumerates all normative Policy documents and their versions;
2. enumerates every Schema file and its exact content digest;
3. enumerates Crosswalk and DAG normative dependencies;
4. enumerates Registry and Fork Recovery contracts;
5. enumerates all E0, Genesis, signature, Anchor and lifecycle schemas/instruments;
6. defines the complete transitive normative dependency closure; or
7. has delegated authority to classify the complete Candidate Normative Artifact Inventory.

Therefore the Scope Manifest's authority is established for **project governance resource scope**, not for the **complete normative artifact universe**. The two objects may cross-reference each other, but they cannot be treated as identical absent an explicit authorized clause.

## 5. Inventory reconstruction findings by source family

| Family | Independent discovery source | Current classification | Completeness / digest state |
|---|---|---|---|
| Bootstrap Policy v1.0.0 | Original Library JSON + canonical JSON | NORMATIVE | Two raw/canonical byte digests recomputed |
| Policy v1.1.0 | R2.2.5 archive and R2.2.6 parent lineage | NORMATIVE | Values recorded in prior audits; archive member not re-extracted in this task |
| Candidate R2.2 Policy | Preserved parent archive, source lock references | NORMATIVE inherited contract | Exact archive member re-extraction outstanding |
| Document/Predicate Schemas | Policy record_schema_catalog, candidate schemas, $ref graph | NORMATIVE-DEPENDENCY where referenced by contract | Full file-by-file raw SHA-256 not recomputed |
| Schema Version Matrix | R2.2.6 fixed overlay commit | VERSION/PROVENANCE CONTROL | Fetched exact object; it declares tuple 1.1.0 / 2 / 2 |
| Crosswalk | Policy references, Crosswalk edges, consumer field paths | TRACEABILITY; individual clauses may be normative dependencies | 64 edges and 143 consumer paths are prior recorded invariants; full raw digest outstanding |
| DAG | Fixed upstream source commit and package copy | DEPENDENCY TOPOLOGY | 19 nodes / 64 edges / 3 forbidden edges are recorded; topology does not prove exhaustive node universe |
| Registry | Policy /registry_protocol, artifact contracts and event schemas | NORMATIVE family + Schema dependencies | Exact per-file inventory and hashes outstanding |
| Fork Recovery | Registry/recovery Policy provisions, Schema and validators | NORMATIVE family + Schema/validator dependencies | Exact per-file inventory and hashes outstanding |
| E0 / Genesis / Signature / Anchor | Policy artifact contracts and initial-anchor requirements | NORMATIVE contracts and record-schema dependencies | Full field-by-field digest binding and per-file hash register outstanding |
| Source locks / Candidate Source Manifest | Fixed Git objects and archive provenance | PROVENANCE | Exact manifests re-fetched; self-declared lists do not establish completeness |
| Archive parts / ZIP / checksum files | Distribution manifest and binary parts | DISTRIBUTION | R2.2.5 manifest fetched; full binary reassembly not performed in this task |
| Audits / WP / Issue #810 / CI | Review records | EVIDENCE | Cannot create normative authority |

### 5.1 R2.2.5 distribution identity

The fetched ARCHIVE-PARTS.json at commit 12f075be44200dba942164047848cbb2ecddda25 declares:

- ZIP size: 10,746,746 bytes.
- ZIP SHA-256: 271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c.
- Payload count: 164.
- Fourteen ordered parts with per-part sizes and Git Blob SHA-1 values.

This task re-fetched the manifest but did not download and concatenate all 14 binary objects. Therefore the declared ZIP digest is **not** reported as recomputed here.

Historical R2.2.5 audit and closeout materials also report other archive hashes and payload counts for distinct package states. These differences must be resolved against exact immutable commits and byte streams; no value is selected merely because it appears in a later report.

### 5.2 R2.2.6 parent and overlay identity

The re-fetched R2.2.6 Source Manifest at fixed overlay commit declares:

- parent R2.2.5 commit: 12f075be44200dba942164047848cbb2ecddda25;
- parent archive SHA-256: 271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c;
- 11 overlay files;
- overlay archive SHA-256: 73be98bc90262dc8869327d8322400b44c1d2764745cbddd34ed599a0ca237f1;
- output archive size: 13,528,825 bytes;
- output archive SHA-256: dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c;
- payload count: 159;
- Policy v1.1.0 and Schema tuple 2/2;
- Policy Digest 7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0.

These values were fetched as declarations in the source manifest. The 159-file archive and overlay were not reconstructed and rehashed in this task.

The same manifest lists the Model B Selection Schema SHA-256 as 44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69, while the matrix retains Schema version 2. The raw Schema bytes were not independently extracted here, so this register does not claim a fresh digest match. The version/content identity question remains P0-A.

## 6. Dependency closure and omission-test design

A complete reconstruction must check all of the following closures:

1. Policy clause → artifact contract → exact schema or record type.
2. Schema $ref → exact local target → target digest.
3. Crosswalk edge → exact source clause → consumer field/path → consumer schema.
4. DAG node/edge → exact artifact identity → Policy authority pointer.
5. Registry event → event schema → stream/state transition contract.
6. Fork Recovery mode → authority phase → typed evidence → stream identity effect.
7. E0 field → Genesis field → Signature bytes → Initial Anchor payload and receipt.
8. Amendment/Supersession instrument → current authority proof → Registry event → external anchor → successor effective state.
9. Candidate source lock → fixed source commit → exact source bytes → archive member.
10. Archive-parts manifest → ordered raw parts → reconstructed ZIP → internal checksum manifest → every payload byte.

The following tests are mandatory for a later full execution. This task defines the independent test oracle; it does not claim these tests were executed against the complete candidate archives.

| ID | Mutation / omission | Required outcome | Execution status |
|---|---|---|---|
| D0-OM-01 | Remove a Policy-required Schema from candidate archive | BLOCK | NOT RUN — archive unavailable |
| D0-OM-02 | Add a normative file outside Manifest-listed paths | Discover independently; BLOCK if omitted from declaration | NOT RUN |
| D0-OM-03 | Add a new $ref target not listed in source inventory | Discover and require exact identity | NOT RUN |
| D0-OM-04 | Leave an orphaned Schema referenced by Policy but absent from Crosswalk | BLOCK / unresolved dependency | NOT RUN |
| D0-OM-05 | Remove a Registry event or snapshot contract | BLOCK | NOT RUN |
| D0-OM-06 | Remove a Fork Recovery mode/schema/evidence contract | BLOCK | NOT RUN |
| D0-OM-07 | Omit E0/Genesis/Anchor schema from candidate commitment | BLOCK if contract requires it | NOT RUN |
| D0-OM-08 | Manifest self-labels a required normative artifact as non-normative | Ignore unsupported self-classification; BLOCK | NOT RUN |
| D0-OM-09 | Two files claim same path identity or case-collide | BLOCK | NOT RUN |
| D0-OM-10 | Source lock points to wrong commit/blob | BLOCK | NOT RUN |
| D0-OM-11 | Archive part is reordered, truncated or replaced | Reconstructed SHA-256 mismatch; BLOCK | NOT RUN |
| D0-OM-12 | Candidate contains unclassified file with normative effect | BLOCK pending adjudication | NOT RUN |
| D0-OM-13 | Dependency graph contains a cycle | BLOCK | NOT RUN |
| D0-OM-14 | Candidate inventory omits a transitively referenced normative dependency | BLOCK | NOT RUN |

## 7. Unresolved source and identity discrepancies

These are explicit open findings, not normalized away:

- **R2.2.4 lineage:** historical audits describe two materially different R2.2.4 archives: selected-parent SHA d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9 and alternate SHA 1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea. Their Registry/Fork Recovery contracts differ. The parent selection record must be verified from exact source bytes and authority, not inferred from timestamps or test counts.
- **R2.2.5 archive states:** current fetched archive-parts manifest declares 271f645f... / 10,746,746 bytes / 164 payloads. Prior audit snapshots record 16d478..., 40ae2e..., and 271f645f... in different remote/local or closeout states, with differing payload counts. Exact commit-to-archive correspondence must be resolved before any one archive is treated as the immutable candidate.
- **Schema count:** R2.2.5 evidence contains both 28 Schema documents and a 29/29 catalog-path match. The counting universe and extra item must be reconciled.
- **R2.2.6 schema identity:** Document Schema remains labelled 2 despite changed Model B required fields. A content digest, not the version label, is necessary to disambiguate the bytes; this task has not re-extracted the raw Schema.
- **Source-lock path:** the R2.2.5 Traceability Delta names package member crosswalk/upstream-source-lock.json; that exact member was not found as a standalone repository path at the tested refs. It must be extracted from the candidate ZIP rather than guessed as a repository path.
- **Crosswalk/DAG/Registry/Fork/E0/Genesis/Anchor digests:** several package member paths and exact raw SHA-256 values remain un-reopened in this task.

## 8. D0 adjudication recommendation

**D0 remains NOT PASSED.**

The task establishes:

- original v1.0.0 readable and canonical Policy bytes match their recorded SHA-256 values;
- the Project Scope Manifest's deny-by-default, resource-scope and digest-binding requirements are real and exact;
- the Scope Manifest is not proven to have authority to define the complete normative artifact universe;
- the R2.2.5/R2.2.6 source declarations and selected Git objects can be identified, but complete candidate archive reconstruction and per-file hashing remain outstanding;
- the independent discovery/classification method is now explicit and avoids using the Manifest as its own oracle.

The task does **not** establish:

- a complete exact list of every normative file in R2.2.5 or R2.2.6;
- a complete set of per-file raw SHA-256 values for schemas, Crosswalk, DAG, Registry, Fork Recovery, E0, Genesis and Anchor;
- a reconciled single R2.2.5 archive identity across the conflicting publication/audit records;
- an existing Policy-authorized root for the complete normative inventory;
- a passed omission/dependency-closure test suite.

Therefore an independent reviewer should **not** re-adjudicate D0 to PASS based solely on these two deliverables. The correct independent disposition is **D0 NOT PASSED — PARTIAL SOURCE RECONSTRUCTION; AUTHORITY ROOT AND COMPLETE INVENTORY STILL UNPROVEN**.

## 9. Preservation and authorization boundary

- R2.2.5 and R2.2.6 historical candidate bytes were not modified.
- No R2.2.7 candidate was created.
- No Policy, Schema, Crosswalk, Registry, Fork Recovery, DAG, E0, Genesis or Anchor normative contract was changed.
- No Policy Freeze, adoption, Genesis signature, Trust Root, Registry recognition, implementation, merge or release was performed or authorized by these documents.
- This work records evidence and audit methodology only; it does not appoint a normative authority or confer governance powers.

---


---

## 10. Superseding archive reconstruction update — 2026-12-28

This section supersedes the earlier statements in Sections 1, 5.1, 5.2 and 8 that the R2.2.5 / R2.2.6 distribution archives had not yet been reconstructed. Those statements accurately described the earlier 2026-12-27 pass; the following work was performed later against fixed immutable commits.

### 10.1 R2.2.5 fixed-commit reconstruction

At `12f075be44200dba942164047848cbb2ecddda25`, all fourteen archive parts were fetched from the paths in `governance/r7/candidates/R2.2.5/distribution/ARCHIVE-PARTS.json`.

- 14/14 returned Git Blob SHA-1 values and byte sizes match the manifest.
- The ordered concatenation is exactly 10,746,746 bytes.
- Recomputed SHA-256 is `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`, matching the manifest.
- ZIP EOCD was found and all 166 central-directory entries (23,021 central-directory bytes) were parsed.
- ZIP members use DEFLATE. This pass did not decompress the members or recompute the internal per-payload checksum file.

This confirms the distribution archive identity at that fixed commit. It does not reconcile the other historical R2.2.5 archive hash leads mentioned in Section 7.

### 10.2 R2.2.6 fixed-commit reconstruction and payload verification

At materialization commit `89154c84e5c93578d24ac89adf65d6ff4167c27c`, all fourteen archive parts were fetched and checked against the candidate's own distribution manifest.

- 14/14 part Git Blob SHA-1 values and byte sizes match.
- The ordered concatenation is exactly 13,528,825 bytes.
- Recomputed SHA-256 is `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`, matching the manifest.
- All 160 ZIP central-directory entries were parsed; all entries use stored method 0.
- Every local-header name matches its central-directory name; CRC-32 mismatch count is zero.
- The package contains 160 regular files, including `PACKAGE-SHA256SUMS.txt`; all 159 listed payload SHA-256 values were recomputed and match, with no missing or extra checksum rows.
- 28 Schema documents are present.

Fresh raw SHA-256 and byte lengths for the Crosswalk, DAG, source lock, Policy JSON/canonical bytes, Schema matrix, Model B Schema, Registry event/record Schemas, Fork Recovery Schema and E0 / Genesis / Initial Anchor Schemas are recorded in the companion [D0 archive reconstruction report](D0-ARCHIVE-RECONSTRUCTION-2026-12-28.md) and the updated raw-source register.

### 10.3 Directly confirmed candidate identity discrepancy

From the reconstructed R2.2.6 archive, the Policy JSON's version-matrix entry for `(Policy 1.1.0, Document Schema 2, Predicate Schema 2)` still interprets the tuple as **Candidate R2.2.5 only after explicit signed adoption and all activation gates**. The same package's `schemas/schema-version-matrix.json` labels that identical tuple `CANDIDATE_R2_2_6` with `candidate_revision: R2.2.6`.

The actual `schemas/model-b-selection-record.schema.json` bytes have `decision_time_precision` in the `required` array. Therefore the candidate's Schema 2 content/compatibility delta and Policy-vs-Schema candidate identity discrepancy are directly confirmed from package bytes. They remain P0-A blockers; this is not an adjudication of which interpretation should prevail.

### 10.4 What remains open

The archive reconstruction does not establish the completeness or normative authority of the candidate's own inventory declaration. Specifically:

- No existing Policy-authorized root for the exhaustive normative artifact inventory has been established.
- R2.2.5's DEFLATE payload members still need a fresh decompression/per-file checksum pass.
- The older R2.2.5 archive-variant evidence and the two R2.2.4 parent-lineage variants remain unresolved.
- The D0-OM-01 through D0-OM-14 adversarial omission/dependency tests remain **NOT RUN**.
- R2.2.5's 28-versus-29 Schema catalog/path count discrepancy remains unresolved.
- File hashes of R2.2.6 are integrity evidence only; they do not decide normative authority, role appointment, freeze, adoption, Witness status, Genesis, Anchor, Registry State Recognition, Trust Root or implementation authorization.

**D0 remains NOT PASSED. P0-A, P0-D and P0-E remain BLOCKED.** Issue #811 R-01 through R-10 remain formally NOT DECIDED. No candidate, Policy, Schema, Genesis, Trust Root or implementation artifact was changed by this evidence update.


---

## 11. Superseding R2.2.5 historical archive reconstruction and full payload verification — 2026-12-28

This section supersedes earlier statements in Sections 5.1, 7 and 10.1 that R2.2.5 DEFLATE members had not received a fresh per-file verification and that the historical `40ae2…` original bytes had not been obtained. Those statements accurately described earlier review passes; this later pass fetched and reconstructed all three exact immutable GitHub archive states.

See the full independently reproducible record: [D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md](D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md).

### 11.1 Three historical archive states, each independently reconstructed

| State | Fixed commit | Archive SHA-256 | Size | Payload members | Payload SHA-256 | CRC |
|---|---|---|---:|---:|---|---|
| Initial ingest | `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14` | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` | 7,148,994 | 151 | 151/151 PASS | all regular members PASS |
| Regenerated / publication pending | `adcc45ec20253444be61c93415ffd4f04e09d054` | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` | 10,643,009 | 151 | 151/151 PASS | all regular members PASS |
| Final published distribution | `b0cb1082578b0c8c210a53e602d5541f0c896c06` / fixed candidate ref `12f075be44200dba942164047848cbb2ecddda25` | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` | 10,746,746 | 164 | 164/164 PASS | all regular members PASS |

For each state, 14/14 part Git Blob SHA-1 values and declared byte sizes matched the same commit's `ARCHIVE-PARTS.json`; reassembled archive SHA-256 matched; all ZIP members were decompressed or read; CRC-32 matched; and every payload SHA-256 matched the embedded `PACKAGE-SHA256SUMS.txt` with no missing or extra entries.

### 11.2 Corrected interpretation of the historic 40ae2 lead

The `40ae2…` archive is no longer an unavailable local-byte lead. Its complete fourteen part objects are present in immutable GitHub history at `adcc45ec20253444be61c93415ffd4f04e09d054`; the reconstructed bytes and all 151 payload checks have passed.

The three digests correspond to distinct package states, not one ZIP that was accidentally described by three hashes:

- `16d478…` initial ingest: Policy canonical 128,743 bytes / SHA-256 `b9538c41d4fa741c07b7487f4a1943e76171d012ceb37c7a5ba2fc077bd06df8`; domain-separated Policy Digest `a73d3486fda4b0f7d31b8d864c3737757a0ecab303cf41c6e167ab27b8b62e1e`; its preserved R2.2.4 archive member is the alternate `1b026…`.
- `40ae2…` regenerated pre-publication state: Policy canonical 129,991 bytes / SHA-256 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`; domain-separated Policy Digest `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0` (see the companion report for the exact digest); selected R2.2.4 parent `d02b70…` and preserved alternate `1b026…` both appear as separately checksummed archive members.
- `271f645…` final published distribution: it carries the same Policy raw and canonical bytes/Digest as the `40ae2…` regenerated state, with 164 rather than 151 payload files. The archive-byte and checksum changes are real and reproducible.

The difference from 151 to 164 payload entries is therefore attributable to different immutable package states. This pass does **not** classify all thirteen additional payload entries as normative or non-normative; that file-level content delta remains a separate source-classification task. Same Policy bytes do not, by themselves, prove that every other normative package member is unchanged.

### 11.3 D0 / R-7 consequences

- The known archive digest leads `16d478…`, `40ae2…` and `271f645…` are mapped to fixed commits and verified bytes. The earlier “40ae2 original bytes unavailable” statement is superseded.
- Historical archive-byte reconciliation has materially improved; this does not select an adopted or authoritative normative candidate. R-01 remains formally `NOT DECIDED`.
- P0-A remains BLOCKED: the initial ingest has a different Policy canonical identity under the same R2.2.5 candidate label; the thirteen-payload delta between `40ae2…` and `271f645…` has not been fully classified; and the R2.2.6 Policy/Schema candidate identity conflict remains.
- P0-D remains BLOCKED because no Policy-authorized exhaustive normative inventory root and mandatory full Schema/dependency closure have been established.
- The R2.2.5 28-versus-29 Schema catalog/path-count discrepancy remains unresolved.
- D0-OM-01 through D0-OM-14 remain **NOT RUN**. Full archive reconstruction, decompression and internal checksum validation are not adversarial omission tests and do not prove the inventory is exhaustive.
- D0 remains **NOT PASSED**; P0-A, P0-D and P0-E remain BLOCKED. No formal R-01–R-10 disposition is changed.


---

## 12. D0 omission tests and normative dependency closure review — 2026-12-28

The test plan has now been exercised to the extent possible without an authoritative complete normative inventory root. See the full record: [D0-OMISSION-AND-DEPENDENCY-CLOSURE-REVIEW-2026-12-28.md](D0-OMISSION-AND-DEPENDENCY-CLOSURE-REVIEW-2026-12-28.md).

### 12.1 Baseline checks

| Baseline check | Result |
|---|---|
| Policy `record_schema_catalog.schemas` | 29 paths, all present in final R2.2.5 archive |
| Actual JSON Schema documents | 28 `*.schema.json` documents |
| Additional non-Schema catalog path | `schema-version-matrix.json` |
| Local Schema `$ref` occurrences | 382; unresolved local target/pointer count 0 |
| Crosswalk edges | 64 |
| Policy artifact-contract DAG / dependency graph | 19 nodes and 64 dependency edges; exact node/edge equality |
| Baseline graph cycles | 0 |
| Policy forbidden dependency pairs | 3 declared; 0 present in actual graph |
| Crosswalk direct Schema path coverage | Nine catalog Schema filenames do not appear in explicit `consumer_schema_file` / `producer_schema_files` fields; see §12.2 |

The 28-vs-29 count issue is resolved as a counting distinction, not a missing Schema: the 29th catalog path is the Schema version matrix JSON. All 29 catalog paths exist in the final archive. This does not prove the catalog is an exhaustive normative package inventory.

### 12.2 Crosswalk direct mapping coverage finding

The following nine Schema paths are in the Policy catalog but not directly named in Crosswalk `consumer_schema_file` / `producer_schema_files` fields:

- `account-control-challenge-lifecycle-event.schema.json`
- `account-control-challenge.schema.json`
- `bp18-source-query.schema.json`
- `document-envelope.schema.json`
- `fork-recovery.schema.json`
- `model-b-selection-record.schema.json`
- `policy-registry-event.schema.json`
- `policy-registry-record.schema.json`
- `predicate-schema-2.schema.json`

`common.schema.json` is not directly named in those two fields but is reached by local `$ref` from other Schema files. The nine-path result is a potential mapping coverage gap. The Crosswalk's other artifact/record-type fields must be examined before asserting that any specific file has no consumer at all. Current status is PARTIAL, not PASS and not a final claim that each of the nine is normatively required to be a direct consumer.

### 12.3 Negative test execution summary

- **Synthetic detector PASS (8):** D0-OM-01, OM-03, OM-05, OM-06, OM-07, OM-09, OM-13, OM-14. Each PASS means the specified in-memory mutation was detected by the corresponding catalog, reference, path, or DAG check. It does not certify the unmodified archive's full normative completeness.
- **PARTIAL / GAP (1):** D0-OM-04 Crosswalk direct Schema path coverage, as described above.
- **NOT RUN (2):** D0-OM-10 source-lock pinned target re-fetch/blob comparison; D0-OM-11 archive part reorder/truncate/byte-flip mutation against the archive manifest verifier.
- **BLOCKED (3):** D0-OM-02, OM-08 and OM-12 require a Policy-authorized exhaustive normative inventory root/classification rule, which is not established.

### 12.4 Resulting disposition

- The catalog count discrepancy is resolved.
- Local Schema reference integrity and Policy/DAG internal dependency consistency are verified for the fixed R2.2.5 archive.
- Crosswalk coverage remains PARTIAL because nine catalog Schema paths are not directly listed in the explicit Schema producer/consumer path fields and require record-type/contract mapping review.
- D0-OM-10 and D0-OM-11 remain NOT RUN.
- D0-OM-02/08/12 remain BLOCKED until an authorized completeness oracle exists.
- **D0 remains NOT PASSED. P0-A, P0-D and P0-E remain BLOCKED.** No R-01–R-10 formal disposition is changed.


---

## 13. Superseding OM-10 / OM-11, Crosswalk reconciliation and Policy inventory-authority review — 2026-12-28

Section 12's initial status for OM-10/11 and nine-file Crosswalk comparison is superseded by the detailed execution addendum in [D0-OMISSION-AND-DEPENDENCY-CLOSURE-REVIEW-2026-12-28.md](D0-OMISSION-AND-DEPENDENCY-CLOSURE-REVIEW-2026-12-28.md), §7.

### 13.1 Updated D0-OM execution state

- OM-10: PASS. All four Source Lock records verified: two PR #804 fixed-commit Git Blob SHA-1 values; preserved R2.2.4 ZIP SHA-256 and extracted Policy Markdown SHA-256/CRC; preserved v1.0.0 raw and canonical Policy SHA-256.
- OM-11: PASS. Baseline 14/14 part Git Blob SHA-1 and sizes match. Swapping parts 001/002, truncating part 014, and flipping a byte in part 001 are all rejected by part-position identity/size checks. All mutation copies were in-memory only.
- OM-04: PARTIAL / GAP. Two Account-Control schemas are explicitly described as challenge input and append-only lifecycle records in the Crosswalk Markdown ACCTV boundary. Seven other catalog Schemas have Policy-defined consumers but no direct Crosswalk JSON file-path mapping. One definite missing relationship is MODEL_B_SELECTION_RECORD -> E0 because E0 requires model_b_selection_record_ref and Policy defines the record but Crosswalk has no corresponding edge.
- Overall OM totals: 10 PASS, 1 PARTIAL/GAP, 3 BLOCKED (OM-02/08/12), 0 NOT RUN.

### 13.2 Existing Policy authority for a complete normative inventory

The current Policy does not authorize an exhaustive cross-family normative artifact inventory root. Its Schema Catalog lists Schema paths; required_genesis_package lists Genesis instruments; E0 binds specific evidence references but does not enumerate all candidate file paths and their raw/canonical digests; Scope Manifest controls included governance resources; BP-17 binds the named Genesis/evidence package chain; and upstream-source-lock pins four sources only.

OM-02, OM-08 and OM-12 therefore remain BLOCKED. No ordinary file list, auditor-created Manifest, issue comment, branch or review report can be promoted to normative authority.

The existing material-correction path remains:
- Before establishment: new package version, new signature and new Initial Genesis Anchor; adoption of the exact Policy ID/version/digest occurs through the first Founder Genesis Declaration.
- After establishment: explicit decision by the currently established authority within scope, new Policy version/digest, supersession record, independent verification and applicable external anchoring.

This records the existing Policy route; it does not claim that the current review is authorized to amend Policy. The candidate remains unsigned, unadopted and not frozen.

### 13.3 Disposition

Archive Source Lock verification and OM-11 part mutation testing are complete. The Crosswalk traceability gap is better classified but not closed. No complete inventory root is authorized. **D0 remains NOT PASSED; P0-A, P0-D and P0-E remain BLOCKED.** No R-01–R-10 formal disposition changes.
