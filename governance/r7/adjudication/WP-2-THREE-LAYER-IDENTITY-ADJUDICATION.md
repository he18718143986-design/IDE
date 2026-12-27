# WP-2 — Three-Layer Identity Adjudication (P0-A)

**Task:** TASK-R7-P0-IDENTITY-CLOSURE  
**Adjudication:** **C — UNRESOLVED** for the normative classification of R2.2.6  
**P0-A overall:** **BLOCKED**  
**Review branch:** `r7/task-p0-identity-closure`  
**Evidence date:** 2026-12-27

## 1. Decision

The exact package bytes for the current R2.2.5 parent and R2.2.6 child are now independently identified. The three identity layers do not, however, resolve to one coherent normative identity:

| Layer | Finding | Reason |
|---|---|---|
| Policy Identity | **PASS — same Policy bytes and digest** | R2.2.6 inherits the R2.2.5 Policy canonical file and digest unchanged. |
| Schema Identity | **BLOCKED — content changed under the same declared Schema pair** | The Model B Selection Record Schema gains a required field while remaining Document Schema 2; the Schema Version Matrix is also changed. The Policy catalog names the files but supplies no per-file content digests or Schema Inventory Digest. |
| Candidate Archive Identity | **PASS — different exact package bytes** | R2.2.5 and R2.2.6 have distinct archive SHA-256 values, source inputs, payload manifests and candidate revision records. |
| Normative Candidate Identity | **BLOCKED** | The Policy's own matrix and required Genesis package still identify Candidate R2.2.5, while R2.2.6's Schema Version Matrix identifies the same tuple as Candidate R2.2.6. |

**Required classification:** **C — unresolved due to conflicting normative identity declarations and insufficient authorization evidence.**

R2.2.6 cannot be described as purely evidence-only packaging because its required Schema field changes validation semantics. It also cannot be accepted as an authorized distinct normative candidate under the unchanged Policy because the Policy itself still names R2.2.5 for the exact Policy/Schema tuple. This finding does not declare R2.2.6 invalid; it means its normative status and adoption eligibility are not established.

## 2. Policy Identity

The R2.2.5 branch's `policy/Policy-Identity.txt` and the R2.2.6 materialized package identify the same Policy:

- Policy ID: `STAGENT-R7-BOOTSTRAP-POLICY`
- Policy version: `1.1.0`
- Document Schema / Predicate Schema: `2 / 2`
- Canonicalization: RFC 8785 JCS constrained printable-ASCII/no-number profile
- Canonical bytes: 129,991
- Canonical Policy SHA-256: `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`
- Digest domain: `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0`
- Domain-separated Policy Digest: `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`

The canonical file was re-read from the R2.2.6 archive. Its length and SHA-256 were recomputed, and the declared formula `SHA-256(UTF8(domain) || 0x00 || canonical_policy_bytes)` was independently recomputed to the same Policy Digest.

The materializer starts with the exact R2.2.5 parent payload and replaces only paths declared in the overlay/post-overlay manifests. Neither the Policy JSON, canonical Policy JSON, nor Policy digest file appears in those replacement lists. Thus the R2.2.6 Policy bytes are inherited from the pinned parent, rather than independently reauthored in R2.2.6.

**Conclusion:** R2.2.5 and R2.2.6 have the same Policy Identity. This does not establish the identity of the Schema set or complete candidate package.

## 3. Schema Identity

### 3.1 Declared version identity

Both packages declare:

- Policy version `1.1.0`
- Document Schema version `2`
- Predicate Schema version `2`

The Policy JSON's `record_schema_catalog` declares the Document/Predicate Schema pair `2/2` and lists 29 schema-directory artifacts: 28 JSON Schema Draft 2020-12 documents plus the standalone `schema-version-matrix.json` data file. The catalog records file names and version labels, not per-file content digests or a digest of the complete Schema inventory.

### 3.2 Actual content change

The R2.2.6 source manifest explicitly includes `schemas/model-b-selection-record.schema.json` in its eleven-file overlay. The deterministic materializer loads the parent package into a path-keyed payload and applies each overlay member using `payload[member.name] = data`, replacing the prior path where it already exists. The Policy's schema catalog already lists this file.

The R2.2.6 file:

- SHA-256: `44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69`
- Retains the Schema 2 identity in its `document_schema_version` constraint.
- Adds `decision_time_precision` to the Schema's required-field list.
- Adds conditional validation requiring UTC midnight when the precision is date-only normalized.

The R2.2.6 `CANDIDATE-REVISION.json` explicitly describes this as a Schema change: `decision_time_precision` is added as required metadata to the Model B Selection Record Schema 2. This changes the set of accepted/rejected record instances; it is not merely a new record instance or a log addition.

The materializer separately replaces `schemas/schema-version-matrix.json` through a post-overlay input:

- SHA-256: `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`
- It assigns `(Policy 1.1.0, Document Schema 2, Predicate Schema 2)` to `CANDIDATE_R2_2_6`.

### 3.3 Internal contradiction

The Policy JSON still declares:

- `/registry_protocol/version_matrix/1/interpretation`: “Candidate R2.2.5 only after explicit signed adoption and all activation gates.”
- `/required_genesis_package`: “canonical Bootstrap Policy v1.1.0 Candidate R2.2.5.”
- `/artifact_contracts/nodes/P`: “Policy v1.1.0 Candidate R2.2.5 canonical artifact.”
- `/artifact_contracts/records/P`: “Candidate R2.2.5 Policy canonical bytes and digest.”

The R2.2.6 Schema Version Matrix assigns the same version tuple to Candidate R2.2.6. The Policy's own record-schema catalog includes the Schema Version Matrix as a catalogued artifact, so this is not an unrelated external report.

Policy BP-17 requires all artifacts, versions, schemas and digests to be internally consistent and form the specified acyclic evidence graph. The current Policy matrix and R2.2.6 Schema Version Matrix do not agree on the candidate represented by the same tuple.

**Conclusion:** the Schema version labels remain `2/2`, but Schema content identity has changed and the candidate mapping is contradictory. Schema Identity is not uniquely established.

## 4. Candidate Identity

### 4.1 Current R2.2.5 archive identity

- Candidate revision: R2.2.5
- Parent candidate selected in its lineage record: R2.2.4 archive SHA-256 `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9`
- Preserved alternate R2.2.4 archive SHA-256: `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea`
- Source branch head: `12f075be44200dba942164047848cbb2ecddda25`
- Current archive SHA-256: `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`
- Archive size: 10,746,746 bytes
- Payload files: 164

The current archive was reconstructed and verified in WP-1. This is the exact parent archive SHA pinned by the R2.2.6 source manifest and materializer.

### 4.2 R2.2.6 archive identity

- Candidate revision: R2.2.6
- Parent candidate revision: R2.2.5
- Parent source commit: `12f075be44200dba942164047848cbb2ecddda25`
- Parent archive SHA-256: `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`
- Candidate source commit (materialization audit): `fa42515a798f4a6bf54b17364a293b09cc1e579f`
- Overlay archive SHA-256: `73be98bc90262dc8869327d8322400b44c1d2764745cbddd34ed599a0ca237f1`
- Post-overlay Schema Version Matrix SHA-256: `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`
- Output archive SHA-256: `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`
- Archive size: 13,528,825 bytes
- Payload files: 159

The materialization audit confirms the fixed parent, candidate source commit, overlay digest, post-overlay output, and output archive digest. The source commit's Git parent is `3de66d33641a5389760ab70f4574f40ef3933e5d`, not the R2.2.5 branch head. The R2.2.5 parent relationship is instead explicitly established by the fixed `parent_source_commit`, `parent_archive_sha256`, and materializer inputs. Git commit ancestry alone is not the candidate-parent proof.

### 4.3 Candidate identity records are split

R2.2.6 has several useful, independently hashed identity/evidence records:

- In-package `CANDIDATE-REVISION.json`: SHA-256 `2601e3311d6a37f184743660d3720e506c96aa5c0dd56c9802fc0bcc0d1c7845`.
- In-package `PACKAGE-SHA256SUMS.txt`: SHA-256 `18961f1e8cdbee7241156db7cb1297f73e393fef6832c70e63ab8b8c289b122d`; lists all 159 payload file hashes.
- External `CANDIDATE-SOURCE-MANIFEST.json`: Git blob `1c8523054a0d9cf4e62c0a69512896c7d084455e`.
- External `distribution/materialization-audit.json`: Git blob `fa7fe1d69382ba85fccfe6338f1d73c0c28f352d`.
- External `distribution/ARCHIVE-PARTS.json`: Git blob `65ae0a2d67c4e145f2809910e37dc9234cbb5fc4`.
- Candidate archive SHA-256: `dedfdeb…38708ead`.

The source manifest records a mutable candidate source branch name but does not itself contain the immutable child `candidate_source_sha`; that SHA is supplied by the separate materialization audit. The in-package Candidate Revision record includes the parent commit/archive identity but not the child source commit, overlay digest, or output archive digest. The full payload inventory is in the package checksum manifest, while the source derivation is split across external records.

This is reproducible evidence, but it is not one canonical Candidate Identity Manifest with a single digest that closes over the candidate source commit, complete normative inventory, schema inventory, parent, overlay, and archive bytes.

## 5. Historical R2.2.5 archive variants

WP-1 identified three R2.2.5-labeled archive digests in preserved historical evidence:

- `16d478…`: earlier remote distribution, 7,148,994 bytes, 151 payload entries, at branch head `8c5526ff…`.
- `40ae2…`: locally regenerated archive, 10,643,009 bytes, 151 payload entries; its audit states the GitHub branch still held the older `16d478…` distribution.
- `271f645…`: current remote distribution, 10,746,746 bytes, 164 payload entries; this is the archive pinned by R2.2.6.

The current R2.2.5 archive is now unambiguously identified as the R2.2.6 parent. The earlier `40ae2…` ZIP bytes were not available for fresh reconstruction in WP-1, and the 151-to-164 payload-count change is not explained by the source materials inspected. This historical identity question remains recorded; no old archive was rewritten or silently reclassified.

## 6. Classification of R2.2.6

| Option | Result | Reason |
|---|---|---|
| **A — evidence/materialization child only** | **Not supported** | The package contains evidence additions and transient-file normalization, but it also changes a catalogued Schema's required validation contract and changes the Schema Version Matrix. |
| **B — distinct normative candidate** | **Not established under the existing Policy** | R2.2.6 declares itself a new candidate revision, but the unchanged Policy still names Candidate R2.2.5 in the version matrix, required Genesis package, and DAG P node/record. The candidate's self-declaration cannot override that conflict. The existing pre-establishment correction rule describes a new-package / new-signature / new-Initial-Anchor path, but no completed disposition maps this Schema delta coherently into that path. |
| **C — unresolved** | **SELECTED** | The package is byte-distinct and contains a substantive Schema contract change, but existing normative identity declarations conflict and no authorized resolution reconciles them. |

This is not a statement that the new Schema field is undesirable. It is a statement that its normative placement and authorization are unresolved.

## 7. Existing normative authorization — what is and is not established

Existing Policy text supplies a pre-establishment correction rule:

- `/amendment_and_supersession/before_establishment`: any material correction requires a new package version, new signature and new Initial Genesis Anchor; prior attempts remain historical and cannot be silently overwritten.
- `/amendment_and_supersession/no_in_place_mutation`: true.
- `/registry_protocol/version_matrix/1`: Candidate R2.2.5 only after explicit signed adoption and all activation gates.
- `/required_genesis_package`: exact Bootstrap Policy v1.1.0 Candidate R2.2.5.
- `/predicate_schema/acceptance_conditions/BP-17_ALL_PACKAGE_DIGESTS_AND_VERSIONS_CONSISTENT`: all artifacts, versions, schemas and digests must form one internally consistent evidence graph.

The pre-establishment rule is the applicable rule for this draft/unadopted state. It requires any material correction to be carried as a new package version, with a new signature and a new Initial Genesis Anchor; it does not state that a post-establishment supersession record is required before establishment. No signature or Initial Genesis Anchor exists yet, but their absence is not treated here as proof that the draft candidate is invalid. The unresolved issue is prior to signing: the unchanged Policy still identifies Candidate R2.2.5 for the 1.1.0/2/2 tuple, while R2.2.6's Schema Version Matrix assigns that same tuple to R2.2.6. Existing normative text does not itself reconcile this reassignment or state that a Schema 2 content change can retain the same Schema version. A future disposition must apply the pre-establishment correction rule and produce a coherent package/Schema identity. The post-establishment supersession rule is a separate lifecycle path and is not imported into this case.

GitHub commits, PR state, Actions job success, the candidate's own revision labels, and AI review are evidence only. They do not create the missing normative authorization.

## 8. Identity fields not currently closed (for WP-3/WP-4)

The Policy's `record_schema_catalog` lists Schema file names and version pair but no per-file Schema digest or complete Schema Inventory Digest. The package checksum manifest supplies per-file hashes for the package, but the Policy does not declare a canonical Schema Inventory Digest.

The Policy's Genesis adoption rule binds Policy ID/version, Document/Predicate Schema pair, Policy Digest, Scope Manifest digest, and E0 digest. The Initial Anchor `must_bind` list explicitly includes exact Policy canonical bytes/digest and the E0/E1 evidence manifests, but it does not explicitly name the complete candidate archive SHA-256 or a Schema Inventory Digest. The implications for E0 transitive binding are reserved for WP-3; no conclusion about the full Genesis contract is made here.

No Candidate Identity Manifest digest is presently declared in the candidate package or the Policy. The current source manifest, materialization audit, package checksum manifest and archive parts collectively support reconstruction, but they are separate objects and are not yet a single Genesis-bound identity object.

## 9. Final P0-A result

- Policy Identity: **PASS**
- Schema Identity: **BLOCKED**
- Candidate archive-byte identity: **PASS**
- Normative Candidate Identity: **BLOCKED**
- R2.2.6 classification: **C — UNRESOLVED**
- P0-A overall: **BLOCKED**
- Policy Freeze / Genesis signing / Trust Root: **NOT PERFORMED**

The current R2.2.5 and R2.2.6 archive bytes are preserved. No formal candidate specification was modified. This adjudication does not create a new Policy version, approve adoption, or authorize a new candidate.

## 10. Required next decision before identity can become unambiguous

An authorized normative resolution must choose and document one coherent path:

1. Keep R2.2.5 as the only candidate identified by Policy 1.1.0 / Schema 2/2, and establish whether the R2.2.6 Schema change is to be removed or treated only as a non-normative artifact outside that adopted contract; or
2. Treat the Schema change as a material normative correction and produce a coherent new package/Policy/Schema identity with the version matrix, required Genesis package, source lineage, and all relevant digests aligned under the existing pre-establishment correction rule.

This review does not choose either path and does not authorize implementation or publication of a new formal candidate.


## 11. Independent byte-comparison and schema-semantics follow-up — 2026-12-27

This section records a fresh direct comparison of the extracted R2.2.5 parent archive and R2.2.6 output archive after WP-1 was independently closed.

### 11.1 Exact Policy identity

The R2.2.5 and R2.2.6 packages contain byte-identical files:

- Policy JSON: 156,754 bytes; SHA-256 `c57a333d5b69255f869edbefb0d09116d92669e3b402c5d4158e664dcaa32d22`.
- Canonical Policy bytes: 129,991 bytes; SHA-256 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`.
- Policy Identity record and Policy digest sidecar are also byte-identical.
- Recomputed domain-separated digest, using `SHA-256(UTF8("STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0") || 0x00 || canonical_policy_bytes)`, is `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`.

This supports the same Policy Identity across the two selected archives; it does not imply the same Schema Identity.

### 11.2 Exact Schema inventory and changed validation semantics

The Policy `record_schema_catalog.schemas` list contains 29 filenames. In both extracted packages, the actual `schemas/` directory contains exactly those 29 files: 28 Draft 2020-12 JSON Schema documents plus `schema-version-matrix.json`; there are no missing or uncatalogued paths.

Across those 29 files:
- 27 are byte-identical.
- `schemas/model-b-selection-record.schema.json` changes from SHA-256 `07cc3d2e4d078e09166525626c847445b29589e6f17b94a2a0e105ac0a4f1886` to `44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69`.
- `schemas/schema-version-matrix.json` changes from SHA-256 `b4e00734c65341096c7f8e71b46e6c73a725826afe1ced7f4b3b51bbcf804301` to `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`.

The Model B Schema retains `document_schema_version: "2"` in both packages. The R2.2.5 Schema does not list `decision_time_precision` as required; R2.2.6 adds it to the `required` array and defines its enum plus a conditional UTC-midnight pattern for date-only normalized values.

A local Draft 2020-12 validation check was run with a registry populated from the package-local Schema files:
- The actual R2.2.6 Model B record validates against the R2.2.6 Schema and fails against the R2.2.5 Schema because the new field is an additional property.
- The same record with `decision_time_precision` removed validates against the R2.2.5 Schema and fails against the R2.2.6 Schema because the field is required.

This is a direct compatibility/validation-semantic difference, not merely an added record instance. The Schema Version Matrix independently changes from `CANDIDATE_R2_2_5` to `CANDIDATE_R2_2_6` for the same `(1.1.0, 2, 2)` tuple.

### 11.3 Package delta and dependency distinction

The extracted package comparison found 153 common paths, seven R2.2.6-only paths, and twelve R2.2.5-only transient bytecode paths. Six common paths changed: the package checksum manifest, README, package-status audit, crosswalk-schema-contract-validation audit, Model B Schema, and Schema Version Matrix.

The changed `audits/crosswalk-schema-contract-validation.json` is an audit artifact; it is not the normative Crosswalk. The normative Crosswalk and DAG files are byte-identical between the two selected archives. The actual Schema directory inventory remains complete at 29/29, but its content identity changes at two catalogued paths.

### 11.4 Identity-record closure

R2.2.6's child source commit is supplied by the materialization audit, not by `CANDIDATE-SOURCE-MANIFEST.json`; the in-package `CANDIDATE-REVISION.json` does not itself bind that child source commit, overlay digest, and final archive digest. The package checksum manifest identifies payload files, while the external source manifest, materialization audit, and archive-parts manifest identify derivation and distribution. These records are individually reproducible but are not yet one canonical Candidate Identity Manifest.

### 11.5 Updated WP-2 conclusion

The direct comparison strengthens, rather than changes, the existing disposition:

- Policy Identity: **PASS** — Policy JSON and canonical Policy bytes are identical.
- Schema Identity: **BLOCKED** — the catalog is complete by path, but two catalogued artifacts change under the unchanged declared 2/2 pair; one change alters accepted/rejected records.
- Candidate archive-byte identity: **PASS** — exact ZIP bytes and remote part identities are independently reproducible.
- Normative Candidate Identity: **BLOCKED** — Policy/Genesis/DAG declarations still name R2.2.5 while the R2.2.6 Schema Version Matrix assigns the same tuple to R2.2.6.
- R2.2.6 classification: **C — UNRESOLVED**.

No candidate content was changed. P0-D Genesis/E0/Initial Anchor binding remains for WP-3 and is not adjudicated by this addendum.
