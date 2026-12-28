# D0 Archive Reconstruction and Package-Byte Verification — 2026-12-28

**Task:** TASK-R7-D0-SOURCE-RECONSTRUCTION-CLOSURE  
**Classification:** Independent technical evidence / provenance verification only  
**Status:** Archive byte identity verified for the fixed R2.2.5 and R2.2.6 refs; normative inventory completeness and governance authority remain NOT ESTABLISHED.  
**Working branch:** `r7/task-p0-identity-closure`  
**Parent governance ledger:** [Issue #810](https://github.com/he18718143986-design/IDE/issues/810)  
**Formal review request:** [Issue #811](https://github.com/he18718143986-design/IDE/issues/811)

## 1. Scope and method

This pass independently fetched all archive parts from fixed GitHub source refs, checked each part's returned Git Blob SHA-1 and byte length against its `ARCHIVE-PARTS.json` manifest, reassembled the exact ZIP byte stream in manifest order, and recomputed the archive SHA-256.

For R2.2.6, every ZIP member is stored (ZIP method 0). The pass parsed the complete central directory, checked every local-file header against its central-directory name, recomputed each file's CRC-32 and SHA-256, and compared all payload entries against `PACKAGE-SHA256SUMS.txt`.

For R2.2.5, the ZIP uses DEFLATE entries (method 8). This pass verified the exact 14 part objects, complete reconstructed ZIP byte stream and SHA-256, and parsed the EOCD/central-directory structure. It did **not** decompress every R2.2.5 member or recompute its internal payload checksum list. Those checks remain outstanding.

Git Blob SHA-1, raw-file SHA-256, canonical-byte SHA-256, domain-separated Policy Digest and archive SHA-256 are distinct identifiers and are not interchangeable.

## 2. R2.2.5 — independently reconstructed distribution archive

**Fixed source commit:** `12f075be44200dba942164047848cbb2ecddda25`  
**Manifest:** `governance/r7/candidates/R2.2.5/distribution/ARCHIVE-PARTS.json`  
**Manifest Git Blob SHA-1:** `bb8ebc6c608d5820fdea2ef4ba4603c9ecad88c1`

Results:

| Check | Result |
|---|---|
| Ordered archive parts | 14 |
| Per-part Git Blob SHA-1 and byte size | 14/14 match manifest |
| Reconstructed ZIP size | 10,746,746 bytes |
| Manifest-declared archive SHA-256 | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` |
| Independently recomputed archive SHA-256 | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` |
| ZIP end-of-central-directory | Found |
| Central-directory entries parsed | 166/166 |
| Central-directory byte length | 23,021 bytes; parsed length matches |
| Decompression / internal payload SHA-256 verification | NOT PERFORMED in this pass |

This confirms that the bytes reconstructed from the 14 immutable Git blobs at the fixed source commit match the archive identity declared by that commit's manifest. It does not independently validate every decompressed file payload, the exhaustive normative inventory, or the historical same-name archive variants recorded elsewhere.

## 3. R2.2.6 — independently reconstructed and payload-verified archive

**Fixed materialization commit:** `89154c84e5c93578d24ac89adf65d6ff4167c27c`  
**Overlay source commit:** `fa42515a798f4a6bf54b17364a293b09cc1e579f`  
**Parent R2.2.5 source commit:** `12f075be44200dba942164047848cbb2ecddda25`  
**Manifest:** `governance/r7/candidates/R2.2.6/distribution/ARCHIVE-PARTS.json`

Results:

| Check | Result |
|---|---|
| Ordered archive parts | 14 |
| Per-part Git Blob SHA-1 and byte size | 14/14 match manifest |
| Reconstructed ZIP size | 13,528,825 bytes |
| Manifest-declared archive SHA-256 | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |
| Independently recomputed archive SHA-256 | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |
| ZIP central-directory entries | 160/160 parsed |
| ZIP methods | All entries stored (method 0) |
| Local-header / central-directory name mismatches | 0 |
| CRC-32 mismatches | 0 |
| Regular files | 160 (159 payload files + `PACKAGE-SHA256SUMS.txt`) |
| Internal payload SHA-256 checks | 159/159 match; no missing or extra checksum rows |
| Schema documents | 28 |

### 3.1 Recomputed package-member raw SHA-256 values

All values below were computed from exact uncompressed member bytes extracted from the independently reconstructed R2.2.6 ZIP. They identify bytes; they do not independently establish normative status or inventory authority.

| Package member | Bytes | Raw SHA-256 |
|---|---:|---|
| `policy/Policy-v1.1.0-Candidate-R2.2.5.json` | 156,754 | `c57a333d5b69255f869edbefb0d09116d92669e3b402c5d4158e664dcaa32d22` |
| `policy/Policy-v1.1.0-Candidate-R2.2.5.canonical.json` | 129,991 | `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb` |
| `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json` | 103,625 | `fdadb76a816eea054b94dd8bcfde36c6632086a74828aca95906a047fda27bac` |
| `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.md` | 76,245 | `5e615f3b984f6aaca96e43f79661bf5dce77929bd32224996733ba19d65f6cd0` |
| `crosswalk/r7-bootstrap-dependency-graph-v2.json` | 1,977 | `5e1022fbc9595c61130b42a6e64c8afc46f2f8cc83f4d44dad0a429223a6ea2b` |
| `crosswalk/upstream-source-lock.json` | 5,357 | `fe2343cbe0a8a6f68f9bd486836d6f320821dc743b1b217813ff404dbabe5376` |
| `schemas/schema-version-matrix.json` | 1,157 | `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4` |
| `schemas/model-b-selection-record.schema.json` | 1,866 | `44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69` |
| `schemas/policy-registry-event.schema.json` | 13,980 | `55fb0ea90cc00798815d0b1dd874174d402642634239cffcf3c12b671288751b` |
| `schemas/policy-registry-record.schema.json` | 3,320 | `c3bb819236091ea712afab4bffa78faf84f3389b69521045fb55b122d1bff9b0` |
| `schemas/fork-recovery.schema.json` | 10,934 | `4844105d02be3a43909c65e0ca0b3a4064e866f34ca3ae8d9ad6cd4c0d19fe0c` |
| `schemas/e0-pre-signing-evidence-manifest.schema.json` | 3,705 | `6fd52a28d3a35e8c465f98bf860a3f997e152a32e19986761d34e82c0316635b` |
| `schemas/founder-genesis-declaration.schema.json` | 4,994 | `1bac2d7a5d247e4015a4ff94a8c7792d9ed13f9c8120f5f2c82ed97ae4e968b4` |
| `schemas/initial-anchor-payload.schema.json` | 2,954 | `cf2fbb49dba0b085d7030e40d248a8648605932eeb497d6d56e8196e10901c10` |

The unchanged Policy Digest recorded in the package is `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`. It is a domain-separated Policy Digest, not the ZIP SHA-256 or the Schema inventory digest.

## 4. Directly confirmed P0-A evidence

The independently extracted R2.2.6 package contains both of these statements for the same tuple `(Policy 1.1.0, Document Schema 2, Predicate Schema 2)`:

- Policy JSON `/registry_protocol/version_matrix[1]/interpretation`: “Candidate R2.2.5 only after explicit signed adoption and all activation gates.”
- `schemas/schema-version-matrix.json`: `status: CANDIDATE_R2_2_6`, `candidate_revision: R2.2.6`.

The same extracted Model B Selection Record Schema 2 has `decision_time_precision` in its `required` array. Thus the compatibility/version question is present in the exact candidate bytes; it is not merely a stale audit script failure.

This is an independent technical finding. It does not select either proposed treatment, decide R-01/R-02, or grant authority to alter a candidate.

## 5. P0-D and binding-contract boundary

The exact R2.2.6 E0, Founder Genesis Declaration and Initial Anchor Schema files were extracted and hashed above. Their required-field lists were inspected. The E0 schema contains `manifest_id`, `manifest_version`, `manifest_digest`, and `included_artifact_types`; the Genesis schema contains references to Policy, Scope Manifest and E0; the Initial Anchor schema contains `e0_component_digest_set` and declaration/signature digest fields.

This pass does **not** establish that the selected, existing Policy normatively requires a complete authoritative Schema inventory root, every Schema byte digest, the complete normative dependency closure, or the candidate distribution ZIP digest to be committed across E0, Genesis and Initial Anchor. A field called `manifest_digest` or an extensible digest map is not by itself proof that the Manifest enumerates every normative artifact. That completeness/authority question remains P0-D BLOCKED.

Likewise, schema hashes do not establish real identity verification, account control, key custody, a signed declaration, an actual Witness attestation, an external Anchor receipt, or Registry State Recognition.

## 6. D0 omission and dependency tests

The D0-OM-01 through D0-OM-14 test definitions remain **NOT RUN**. They mutate or omit candidate members/dependency edges and require an independent completeness oracle. Rebuilding an archive and verifying its declared checksums does not execute those adversarial tests and does not prove that the declared set is complete.

## 7. Disposition and preservation

- R2.2.5 and R2.2.6 distribution archive byte identities are independently confirmed at the fixed commits above.
- R2.2.6's 159 payload file checksums and its selected cross-family member hashes are independently recomputed.
- R2.2.5's archive stream is independently reconstructed, but its DEFLATE members were not decompressed for a fresh per-file payload pass here.
- The historical R2.2.5 archive-variant leads and R2.2.4 alternate-parent lineage remain unresolved; confirming the current fixed R2.2.5 stream does not adjudicate those other historical records.
- D0 remains **NOT PASSED**: no Policy-authorized exhaustive normative inventory root has been established, and D0-OM-01..14 remain NOT RUN.
- P0-A, P0-D and P0-E remain BLOCKED.
- Issue #811 R-01 through R-10 remain formally **NOT DECIDED**. In particular this evidence does not approve R-01 or R-02.
- No Policy, Schema, Crosswalk, Registry, Fork Recovery, DAG, E0, Genesis, Anchor or historical candidate bytes were changed. No candidate was generated, no version assigned, and no Freeze, Adoption, Genesis signature, Trust Root, implementation authorization, merge or release was performed.

This record is a byte-level evidence update only. It must not be used as a normative decision or as evidence of governance authority.


---

## 8. Superseding R2.2.5 historical and payload-level verification — 2026-12-28

Section 2's statement that the current R2.2.5 DEFLATE payloads had not been decompressed is superseded by a later full verification pass. The complete three-state comparison and method are recorded in [D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md](D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md).

| R2.2.5 state | Commit | Archive SHA-256 match | Parts | ZIP members decompressed | Payload SHA-256 | CRC-32 |
|---|---|---|---|---:|---|---|
| Initial ingest `16d478…` | `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14` | PASS | 14/14 | 152 regular files | 151/151 PASS | all PASS |
| Regenerated `40ae2…` | `adcc45ec20253444be61c93415ffd4f04e09d054` | PASS | 14/14 | 152 regular files | 151/151 PASS | all PASS |
| Final published `271f645…` | `b0cb1082578b0c8c210a53e602d5541f0c896c06` / `12f075be44200dba942164047848cbb2ecddda25` | PASS | 14/14 | 165 regular files | 164/164 PASS | all PASS |

For each state, every part's Git Blob SHA-1 and declared size matched; reassembled ZIP SHA-256 matched its fixed-commit manifest; all regular members were decompressed or read, and each archive's internal checksum manifest was completely verified. The previously reported unavailable `40ae2…` original bytes are present in Git history at the regenerated pre-publication commit and have now been reconstructed.

The initial `16d478…` package has a different Policy canonical identity and digest from the later states. The regenerated `40ae2…` and final `271f645…` packages contain identical Policy JSON and canonical bytes but differ by thirteen payload entries. This establishes three historical archive states; it does not by itself classify every payload or adjudicate which package state is normative. P0-A remains BLOCKED pending authorized identity disposition.

No Policy-authorized exhaustive normative inventory root is established; D0-OM-01 through D0-OM-14 remain NOT RUN; P0-D and P0-E remain BLOCKED. D0 remains NOT PASSED.
