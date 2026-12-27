# WP-1 — Immutable Source Reconstruction Evidence

**Task:** TASK-R7-P0-IDENTITY-CLOSURE  
**Status:** PASS for the current R2.2.5 → R2.2.6 source pair; historical archive variants are explicitly inventoried below.  
**Review branch:** `r7/task-p0-identity-closure`  
**Evidence date:** 2026-12-27

## 1. Scope and method

WP-1 reconstructs the exact R2.2.5 archive pinned as the parent input to R2.2.6, then reconstructs and validates the R2.2.6 output archive. It distinguishes candidate ZIP bytes from GitHub distribution parts, source overlays, materialization artifacts, conformance artifacts, and publication closeout records.

No R2.2.5 or R2.2.6 candidate file was modified. All reconstruction was performed from the existing immutable Git objects and the downloaded Actions artifact. The R2.2.5 byte sequence was reassembled in memory from the fourteen remote GitHub part blobs, in manifest order; its SHA-256 was recomputed over the concatenated bytes.

## 2. R2.2.5 — exact parent archive reconstruction

### 2.1 Source and publication lineage

- Repository: `he18718143986-design/IDE`
- Candidate branch: `r7/candidate-r2.2.5-normative-traceability`
- Branch head: `12f075be44200dba942164047848cbb2ecddda25`
- Archive synchronization commit: `b0cb1082578b0c8c210a53e602d5541f0c896c06`
- Synchronization commit parent: `adcc45ec20253444be61c93415ffd4f04e09d054`
- Branch-head commit parent: `b2daaf1011b929911a2fed18d397aed726a9438a`
- PR #806: OPEN, unmerged; base `r7/candidate-r2.2.3-independent` at `f4b11dbef807e1e9183f915842c17f1bed7596c1`.

The current branch ref was fetched and resolved to the stated head. The archive synchronization commit and final branch-head commit were fetched independently. The archive bytes are distributed as Git blobs rather than as one committed ZIP blob.

### 2.2 Reconstructed archive identity

| Field | Verified value |
|---|---|
| Archive | `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5.zip` |
| Size | 10,746,746 bytes |
| SHA-256 | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` |
| Payload files declared | 164 |
| Ordered parts | 14 |
| `ARCHIVE-PARTS.json` Git blob | `bb8ebc6c608d5820fdea2ef4ba4603c9ecad88c1` |
| ZIP SHA-256 sidecar Git blob | `75398260cf7d07563752839dde65f0d07473d312` |

All fourteen part files were fetched from the named branch as base64, decoded, checked against their declared byte lengths, concatenated in the manifest's declared order, and hashed. The total reconstructed length was 10,746,746 bytes and the recomputed SHA-256 exactly matched `271f645f…98eaf8c`. The GitHub recursive tree at commit `12f075be44200dba942164047848cbb2ecddda25` independently confirmed all fourteen part Git Blob SHA-1 values and sizes against the manifest.

The R2.2.6 materialization workflow independently exercised the parent archive as an input. In workflow run `52080995565`, job `161038519050` (“Candidate archive + Draft 2020-12 conformance”), the steps “Materialize independent R2.2.6 archive from fixed parent and overlay” and “Verify rebuilt Candidate R2.2.6 archive, multipart bytes, ZIP and internal checksums” both completed successfully. The pinned materializer performs ZIP CRC validation and verifies all 164 parent payload checksum rows before applying the overlay. **The overall workflow run was not green:** it is currently reported as cancelled because the separate Windows unit-test job failed. Only the candidate archive/conformance job is claimed as successful here.

### 2.3 R2.2.5 Policy and parent metadata (observed, not a freeze/adoption decision)

The branch's `policy/Policy-Identity.txt` identifies:

- Policy ID: `STAGENT-R7-BOOTSTRAP-POLICY`
- Policy version: `1.1.0`
- Document Schema / Predicate Schema: `2 / 2`
- Canonicalization: RFC 8785 JCS constrained printable-ASCII/no-number profile
- Canonical bytes: 129,991
- Canonical Policy SHA-256: `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`
- Domain-separated Policy Digest: `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`
- Status: `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`

The root `upstream-source-lock.json` selects the R2.2.4 parent archive SHA-256 `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9` and records the alternate `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea` as superseded/preserved. The selection rationale and the strict Registry/Fork Recovery inheritance are recorded in the package's parent-lineage resolution record. This is candidate lineage metadata, not proof of Policy freeze or adoption.

## 3. R2.2.6 — source overlay and output archive reconstruction

### 3.1 Source and publication lineage

- Candidate source branch: `r7/candidate-r2.2.6-real-record-instances`
- Immutable candidate source commit: `fa42515a798f4a6bf54b17364a293b09cc1e579f`
- Source commit parent: `3de66d33641a5389760ab70f4574f40ef3933e5d`
- Fixed parent source commit in the source manifest: `12f075be44200dba942164047848cbb2ecddda25`
- Materialized archive publication commit: `4d4fbb783670587e10d373c2efc0598aa1e5f2f3`
- Materialized branch / PR #809 head: `r7/candidate-r2.2.6-materialized` at `89154c84e5c93578d24ac89adf65d6ff4167c27c`
- PR #809: OPEN, Draft, unmerged; base is PR #806's R2.2.5 branch at `12f075be44200dba942164047848cbb2ecddda25`.

Commit `3de66d33641a5389760ab70f4574f40ef3933e5d` changes the materializer from reading a prebuilt parent ZIP to reconstructing the R2.2.5 parent from its fourteen fixed Git blobs. Commit `fa42515a798f4a6bf54b17364a293b09cc1e579f` then binds the post-overlay Schema Version Matrix to R2.2.6.

### 3.2 Source manifest and overlay reconstruction

The external `CANDIDATE-SOURCE-MANIFEST.json` pins:

- Parent archive SHA-256: `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`
- Parent size: 10,746,746 bytes
- Overlay files: 11
- Excluded transient `__pycache__` / `.pyc` artifacts: 12
- Overlay archive SHA-256: `73be98bc90262dc8869327d8322400b44c1d2764745cbddd34ed599a0ca237f1`
- Overlay archive size: 15,992 bytes
- Post-overlay files: one Schema Version Matrix, SHA-256 `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`.

All twelve remote base64 chunk files were fetched from the immutable source branch. Each chunk's declared character count and SHA-256 matched. Concatenating the chunks and base64-decoding them produced 15,992 bytes; the recomputed overlay archive SHA-256 exactly matched `73be98bc…ca237f1`.

The overlay's eleven files, twelve transient exclusions, and one post-overlay file are inputs to materialization. The materialization script, source manifest, overlay chunks/TAR, materialization audit, distribution parts, sidecar, and publication closeout are not all candidate payload members; they must not be conflated with the final candidate ZIP.

### 3.3 Output archive and independent byte verification

| Field | Verified value |
|---|---|
| Archive | `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.6.zip` |
| Size | 13,528,825 bytes |
| SHA-256 | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |
| Payload files declared | 159 |
| Ordered parts | 14 |
| GitHub Actions materialization artifact ID | `17964317412` |
| Materialization artifact ZIP SHA-256 | `d80fd1075fd86eb767d2caea4477448591b552e5280558b5efc863339f3f8341` |

The downloaded Actions artifact is a wrapper ZIP, not the candidate ZIP. Its inner candidate ZIP was extracted and independently checked:

- Inner archive SHA-256 and byte length match the source manifest and sidecar.
- All fourteen part files have the declared sizes and Git Blob SHA-1 values.
- Concatenating the fourteen part files reproduces the inner candidate ZIP byte-for-byte.
- ZIP CRC check passes.
- The package's `PACKAGE-SHA256SUMS.txt` has 159 payload rows; all 159 SHA-256 values match and the declared inventory equals the actual payload inventory.
- The wrapper artifact SHA-256 is distinct from the candidate archive SHA-256.

The conformance audit records 28 Draft 2020-12 schemas, 25 Policy record-type mappings, two genuine Schema-bound instances, 23 explicitly uninstantiated types, 382 resolved local references, and five candidate-specific negative cases. Those are package-conformance facts only.

### 3.4 Policy and Schema facts observed for WP-2

R2.2.6 declares that the Policy JSON and canonical Policy bytes are inherited unchanged from R2.2.5 and reuses the same Policy Digest `7de7f1ee…bb2e1c0`. The final package's Schema Version Matrix, however, assigns the `(Policy 1.1.0, Document Schema 2, Predicate Schema 2)` tuple to `CANDIDATE_R2_2_6`. The overlay also adds a required `decision_time_precision` field to the Model B Selection Record Schema while retaining the Schema version declaration 2. These are recorded as observed source facts only; their normative classification is deferred to WP-2.

## 4. Historical R2.2.5 archive identities discovered

Prior Library audit artifacts expose earlier byte identities under the same R2.2.5 label:

| Archive SHA-256 | Size | Payload count in the cited record | Provenance/status in the cited record |
|---|---:|---:|---|
| `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` | 7,148,994 | 151 | Earlier remote distribution at branch head `8c5526ff5b35a53a8c67e16cf4b01c8e441f7aad`; its read-only audit identified unresolved parent-selection and readable-digest blockers. |
| `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` | 10,643,009 | 151 | Later locally regenerated package; its audit said the remote branch still contained the older `16d478…` distribution and was not synchronized to this local package. |
| `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` | 10,746,746 | 164 | Current GitHub branch distribution; exact parent archive pinned by the R2.2.6 source manifest and independently reconstructed above. |

The earlier audit and regenerated-audit files are preserved as historical evidence. Their stated package counts and digests are not silently substituted for the current branch archive. The 13-file payload-count difference between the `40ae2…` local regenerated archive and the current `271f…` archive is not explained by the source material inspected in WP-1; it is retained as an explicit historical lineage question for the identity adjudication. The bytes of the earlier local `40ae2…` archive were not available for a fresh reconstruction in this run.

## 5. Artifact-layer separation

The reconstruction establishes the following distinct layers:

1. **R2.2.5 candidate archive:** 14 Git blobs reassembled into the 10,746,746-byte ZIP.
2. **R2.2.5 publication evidence:** archive-parts manifest, sidecar, closeout record, source-lock and Git commit/PR metadata.
3. **R2.2.6 source inputs:** immutable parent archive, 11-file overlay TAR represented by 12 base64 chunks, 12 transient exclusions, and one post-overlay Schema Version Matrix.
4. **R2.2.6 candidate archive:** deterministic 13,528,825-byte ZIP with 159 payload files.
5. **R2.2.6 distribution and CI evidence:** fourteen Git part blobs, sidecar, materialization audit, Actions wrapper artifact, conformance audit, publication closeout, and the materializer source code.

An archive digest, source commit, Git blob identity, Policy Digest, and CI artifact digest identify different objects. None is interchangeable with another.

## 6. WP-1 disposition and boundaries

**WP-1 EXIT: PASS for reconstructing and integrity-verifying the current R2.2.5 parent archive and the R2.2.6 output archive.**

- R2.2.5: 14/14 remote part identities and sizes matched; concatenated bytes = 10,746,746; recomputed SHA-256 matched the pinned parent digest. The successful R2.2.6 candidate materialization job independently passed parent ZIP CRC and 164-row payload verification.
- R2.2.6: overlay chunks and overlay digest independently matched; the downloaded output archive, sidecar, all fourteen parts, ZIP CRC and 159/159 payload digests independently matched.
- Historical R2.2.5 byte variants are disclosed rather than silently collapsed. The earlier `40ae2…` local ZIP bytes remain unavailable in this run, and the reason for the 151-to-164 payload count change remains open for WP-2.

This PASS does not decide whether R2.2.6 is an evidence/materialization child or a distinct normative candidate. It does not decide Genesis binding, Policy freeze, Genesis signing, Trust Root establishment, adoption, or implementation authorization. No formal candidate was edited or reissued.


## 7. Independent reconstruction follow-up — 2026-12-27

This follow-up independently re-opened the published GitHub Actions artifacts and rechecked the candidate archive bytes against the immutable remote Git distribution objects. It supersedes the earlier limitation in `governance/r7/adjudication/evidence/source-inventory.md` that the R2.2.5 parent archive had not yet been separately re-extracted for byte comparison.

### 7.1 R2.2.5 artifact-to-remote-parts verification

- GitHub Actions artifact: `17961520682` (workflow run `52072386613`; artifact wrapper SHA-256 `d06bf8b0011f1e78c1ad31477e41e803a98ddb3523e27b8cc441bbee1cd08dbc`).
- The wrapper contains the candidate ZIP, not a ZIP of the fourteen distribution parts.
- Extracted candidate ZIP: 10,746,746 bytes; SHA-256 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`.
- ZIP CRC: PASS; 166 ZIP entries including the checksum manifest and directory entry; 164 payload checksum rows.
- All 164 payload SHA-256 values verified; the checksum path set exactly equals the actual payload path set.
- The candidate ZIP was split using the published 767,625-byte part size. All fourteen resulting chunks' Git Blob SHA-1 values matched the fourteen part entries in the recursive Git tree at R2.2.5 parent commit `12f075be44200dba942164047848cbb2ecddda25`: **14/14 matched**.
- Therefore the extracted R2.2.5 candidate ZIP bytes are exactly the concatenation represented by the remote distribution part blobs at the pinned parent commit. This closes the earlier gap between the CI artifact ZIP and the repository's distributed part objects.

### 7.2 R2.2.6 artifact-to-remote-parts verification

Two independently downloaded Actions materialization artifacts were checked:

| Artifact ID | Workflow run | Wrapper SHA-256 | Candidate ZIP SHA-256 |
|---|---|---|---|
| `17964317412` | `52080995565` | `d80fd1075fd86eb767d2caea4477448591b552e5280558b5efc863339f3f8341` | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |
| `17968284287` | `52090728322` | `eff4706078cc58a87703b225c7993e377d8ada2f3626479b12442ded0ddc14ac` | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |

For both artifacts:
- Candidate ZIP size: 13,528,825 bytes.
- ZIP CRC: PASS; 160 ZIP entries including checksum manifest and directory entry.
- All 159 payload SHA-256 values verified; declared and actual payload inventories exactly match.
- The fourteen embedded distribution parts concatenate byte-for-byte to the candidate ZIP.
- Each part's size and Git Blob SHA-1 matched the remote Git tree at archive publication commit `4d4fbb783670587e10d373c2efc0598aa1e5f2f3`: **14/14 matched**.

The candidate conformance job `161038519050` in run `52080995565` completed successfully. The overall workflow run was not wholly successful: Windows unit-test job `161038519169` failed. This record claims the candidate archive/conformance job only, not an all-green workflow.

### 7.3 Source and historical boundaries

- R2.2.6 immutable source commit: `fa42515a798f4a6bf54b17364a293b09cc1e579f`.
- Its source manifest pins R2.2.5 parent source commit `12f075be44200dba942164047848cbb2ecddda25` and parent archive SHA-256 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`.
- R2.2.6 source overlay and post-overlay Schema Version Matrix remain separate inputs from the output ZIP and from Actions wrapper artifacts. The materialization report's input/output digests, the output ZIP digest, and the wrapper artifact digests identify different byte objects.
- The earlier R2.2.5 archive variants `16d478…` and `40ae2…` remain historical leads reported by preserved audit records. Their original bytes were not available for fresh reconstruction in this follow-up; their historical identity and the 151-to-164 payload-count transition remain unresolved. The WP-1 PASS is deliberately scoped to the exact R2.2.5 archive pinned as the R2.2.6 parent and the R2.2.6 output archive, not to a claim that every earlier same-label archive variant has been reconstructed.

**Follow-up result:** R2.2.5 pinned parent archive — independently reconstructed and linked to remote part blobs; R2.2.6 output archive — independently reconstructed and linked to remote part blobs. The scoped WP-1 exit remains **PASS**. Historical same-label archive variants remain disclosed and unresolved; this limitation must carry into WP-2 and must not be silently normalized away.
