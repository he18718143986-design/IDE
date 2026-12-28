# WP-7 — Independent Evidence Package and Lifecycle Synthesis

**Package result: COMPLETE AS A DOCUMENTATION / ADJUDICATION PACKAGE; R-7 LIFECYCLE: BLOCKED / NOT COMPLETE.**

## 1. Package index

| Deliverable | Evidence |
|---|---|
| WP-1 immutable source reconstruction | [WP-1](./WP-1-IMMUTABLE-SOURCE-RECONSTRUCTION.md) |
| WP-2 three-layer identity adjudication | [WP-2](./WP-2-THREE-LAYER-IDENTITY-ADJUDICATION.md) |
| P0-A Candidate Identity | [P0-A](./decisions/P0-A-candidate-identity.md) |
| P0-B Pre-Genesis Freeze | [P0-B](./decisions/P0-B-pre-genesis-freeze.md) |
| P0-C Normative Authority | [P0-C](./decisions/P0-C-normative-authority.md) |
| P0-D Genesis Binding | [P0-D](./decisions/P0-D-genesis-binding.md) |
| P0-E Post-Freeze Evolution | [P0-E](./decisions/P0-E-post-freeze-evolution.md) |
| WP-3 Genesis/E0/Anchor trace | [WP-3](./WP-3-GENESIS-E0-ANCHOR-TRACE.md) |
| WP-4 Manifest design | [WP-4](./WP-4-CANDIDATE-IDENTITY-MANIFEST-DESIGN.md) |
| WP-5 Authorization matrix | [WP-5](./WP-5-NORMATIVE-AUTHORIZATION-MATRIX.md) |
| WP-6 Adversarial test plan | [WP-6](./WP-6-ADVERSARIAL-VERIFICATION-PLAN.md) |

## 2. Consolidated P0-A through P0-E result

| Package | Normative/design result | Operational evidence |
|---|---|---|
| P0-A Candidate Identity | BLOCKED | Selected archive bytes and Policy digest verified; Schema/candidate mapping conflict remains |
| P0-B Pre-Genesis Freeze | PASS — E0 is the technical pre-signature Freeze mechanism; no separate prior PO/reviewer gate | Actual claimant-bound E0/IDV/ACCTV/KEYBIND not supplied: NOT VERIFIED |
| P0-C Normative Authority | PASS — bounded internal Model B self-establishment authority is specified | External/legal authority and real establishment evidence: NOT VERIFIED |
| P0-D Genesis Binding | BLOCKED — exact Policy/evidence binding exists, but complete Schema/candidate/dependency closure is not mandatory | No signed Genesis, Initial Anchor, Witness, or State Recognition evidence |
| P0-E Post-Freeze Evolution | BLOCKED — append-only and authority principles exist, but typed instruments, cross-version handoff, and lifecycle DAG are incomplete | No live Registry chain, supersession instrument, external checkpoint, or recovery event |

## 3. Lifecycle completeness assessment

| Lifecycle stage | Finding | Reason |
|---|---|---|
| Formation / source provenance | PARTIAL | Candidate lineage can be reconstructed; authority for future changes must follow Policy |
| Candidate publication / identity | BLOCKED | R2.2.6 remains C — UNRESOLVED; Schema identity and candidate mapping conflict |
| Independent verification | PARTIAL | Artifact checks exist; future manifest verifier suite is not implemented |
| Pre-Genesis Freeze | Normative PASS / operational NOT VERIFIED | E0 contract exists; no actual claimant-bound Freeze evidence |
| Genesis adoption | BLOCKED / NOT VERIFIED | Mandatory binding does not close over all Schema and candidate bytes; no signed declaration |
| Activation / Trust Root | NOT VERIFIED | No completed predicates, Initial/Final Anchor receipts, or State Recognition evidence |
| Amendment / supersession | BLOCKED | Typed instruments and cross-version transition contract incomplete |
| Correction / recovery / fork handling | PARTIAL / BLOCKED | Policy safeguards and three recovery modes exist; successor lifecycle and live recovery evidence incomplete |
| Ongoing effective-version determination | BLOCKED | Registry cross-version handoff and lifecycle graph incomplete |

## 4. Answer to the controlling question

**No. The existing R-7 normative framework has not demonstrated a complete, lawful, independently verifiable lifecycle from candidate formation through Freeze and Genesis adoption to later amendment and governance evolution.**

This does not mean every part of R-7 is defective. Existing controls include E0 technical Freeze, bounded Model B bootstrap authority, append-only Registry principles, authority separation, no in-place mutation, external anchoring principles, and mode-specific Fork Recovery.

Material blockers:
1. Unique and consistent Policy/Schema/Candidate identity.
2. Mandatory Genesis binding of the complete normative artifact set.
3. Typed, signed, verifiable successor/revocation/suspension instruments.
4. Registry cross-version migration/handoff and lifecycle DAG integration.
5. Absence of real Genesis/Anchor/Registry/Witness operational evidence.

## 5. Required decision requests

1. An authorized pre-establishment normative disposition must resolve R2.2.6 identity conflict under the existing correction rule; this package does not select a resolution.
2. The authorized process must decide whether to adopt the recommended hybrid Candidate Identity Manifest and which fields are mandatory in E0, Genesis, and Initial Anchor.
3. The authorized process must define or reject typed successor instruments and Registry cross-version handoff.
4. A future verifier implementation and adversarial suite must be authorized only after the normative contract is settled.
5. Real claimant identity/credential, signatures, Witness, Anchor receipts, Registry chain and State Recognition evidence must be produced by responsible actors/services.

## 6. Explicit non-claims

This package does not declare Policy Freeze, Genesis adoption, Trust Root establishment, external/legal authority, R2.2.6 validity, or a new candidate. It does not authorize implementation, merge, release, or retroactive repair of historical Genesis records.

## 7. Historical archive limitation and evidence boundary — explicit carry-forward

WP-1's closure is limited to the selected, reconstructible R2.2.5 parent archive and the R2.2.6 output archive used in the independent comparison. The selected current R2.2.5 parent was reconstructed from fourteen remote Git blobs; its recomputed SHA-256 matched the exact parent archive digest pinned by R2.2.6.

This does not resolve every historical archive lead:
- The earlier local R2.2.5 archive variant identified by abbreviated digest 40ae2… has not been obtained as original bytes in this review.
- Its reported payload-count difference from 151 to 164 remains unexplained.
- No claim is made that the missing variant is byte-identical to the selected parent archive or that its provenance is closed.

WP-1/WP-7 may claim reproducibility only for the explicitly selected archives and reconstructed source path. The unresolved 40ae2… variant remains a historical provenance limitation and must be retained in any later evidence index. It must not be silently discarded, normalized to the selected parent, or represented as a verified duplicate.

## 8. P0-B dual-layer status correction

| Layer | Final status | Meaning |
|---|---|---|
| Normative semantics | PASS — E0 is the technical pre-signature Freeze mechanism; no separate prior PO/general-review gate is inferred | Narrow interpretation of existing Policy/E0/Crosswalk/DAG contract |
| Operational execution | NOT VERIFIED | No real claimant-bound E0 with IDV/ACCTV/KEYBIND evidence supplied |
| Complete candidate/Schema closure | BLOCKED under P0-D | E0's current mandatory fields do not close over all Schema bytes or the complete candidate archive |

The first row must never be presented as proof of the second or third. See the final clarification in P0-B.


## 9. Superseding historical R2.2.5 archive evidence — 2026-12-28

This section supersedes the earlier statements in Section 7 that the `40ae2…` archive had not been obtained as original bytes and that its relationship to the 151/164 payload-count change was wholly unresolved. The earlier statement accurately described the then-available review evidence; exact source bytes have since been reconstructed from GitHub history.

The following immutable GitHub commits each contain their own fourteen-part R2.2.5 archive and matching `ARCHIVE-PARTS.json`:

| State | Commit | Archive SHA-256 | Payload checks |
|---|---|---|---|
| Initial ingest | `6c2c1dcd1c87c602696ee9cb54ff2fe39282cd14` | `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` | 151/151 PASS |
| Regenerated / publication pending | `adcc45ec20253444be61c93415ffd4f04e09d054` | `40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812` | 151/151 PASS |
| Final published distribution | `b0cb1082578b0c8c210a53e602d5541f0c896c06` | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` | 164/164 PASS |

For all three states, all fourteen part Git Blob SHA-1 values and sizes match their fixed-commit manifests; reconstructed archive SHA-256 matches; every member decompresses; all CRC-32 checks pass; and every payload SHA-256 matches the archive's embedded package checksum list. The full verification report is [D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md](D0-R2.2.5-HISTORICAL-ARCHIVE-VERIFICATION-2026-12-28.md).

The 16d478 initial ingest contains a different Policy canonical identity (128,743 bytes; SHA-256 `b9538c41d4fa741c07b7487f4a1943e76171d012ceb37c7a5ba2fc077bd06df8`; domain-separated Policy Digest `a73d3486fda4b0f7d31b8d864c3737757a0ecab303cf41c6e167ab27b8b62e1e`). The regenerated 40ae2 and final 271f645 states contain the same Policy canonical identity (129,991 bytes; SHA-256 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`; domain-separated Policy Digest `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`). These historical states therefore show actual identity evolution under the same R2.2.5 candidate label; they must not be normalized into one archive identity.

The 40ae2-to-271f645 archive transition changes payload count from 151 to 164 while the Policy bytes remain identical. The thirteen additional payload entries have not yet all been classified as normative or non-normative. This is not a basis to infer that they are harmless packaging additions.

**Disposition boundary:** historical archive byte provenance is now established for these three fixed GitHub states. This does not select a normative candidate, confer adoption or freeze, or resolve P0-A/P0-D/P0-E. D0-OM-01..14 remain NOT RUN and R-01 remains NOT DECIDED until the applicable review authority records its disposition.


---

## 10. Superseding D0-OM-10 / OM-11 and Crosswalk mapping findings — 2026-12-28

The following addendum supersedes earlier WP-7 / D0 statements that OM-10 and OM-11 were not run and that all nine direct-path Schema misses remained unreconciled.

- **OM-10 PASS:** all four R2.2.5 Source Lock records verified. Both PR #804 sources match fixed-commit Git Blob SHA-1 values; the preserved R2.2.4 ZIP and its locked Policy Markdown member match SHA-256 and CRC; preserved v1.0.0 raw and canonical Policy files match their exact SHA-256 values.
- **OM-11 PASS:** all 14 baseline archive parts match their manifest Git Blob SHA-1 and byte lengths. In-memory part reorder (001/002), truncation (part 014) and byte-flip (part 001) mutations are all rejected by the part identity/size checks.
- **OM-04 PARTIAL:** two Account-Control Schema roles are explicitly described in the Crosswalk Markdown ACCTV boundary (challenge input consumed by ACCTV; append-only lifecycle events for consume/invalidate/expire/reissue). Seven other Policy-catalog Schemas have identifiable Policy-defined consumers but no direct Crosswalk JSON file-path mapping. One definite omitted mapping is MODEL_B_SELECTION_RECORD -> E0; E0 requires model_b_selection_record_ref and Policy defines the immutable Model B selection record. See the detailed seven-file matrix in the D0 OM review report.
- **D0-OM totals:** 10 PASS; OM-04 PARTIAL/GAP; OM-02/08/12 BLOCKED; 0 NOT RUN.

### Policy inventory authority

No current Policy clause authorizes an exhaustive cross-family normative artifact inventory root. The record_schema_catalog covers Schema paths; required_genesis_package enumerates Genesis instruments; E0 binds named evidence artifacts but does not require every candidate file path and digest; Scope Manifest governs project resources, not normative package files; BP-17 binds the named Genesis/evidence chain; and upstream-source-lock pins only four sources.

OM-02/08/12 remain BLOCKED. The existing correction route is preserved: pre-establishment material correction requires a new package version, new signature and new Initial Genesis Anchor; after establishment, a change requires an explicit decision by the currently established authority, new Policy version/digest, supersession, independent verification and applicable external anchoring. This review does not itself have authority to introduce an inventory root or classify files.

**Disposition:** D0 remains NOT PASSED; P0-A/P0-D/P0-E remain BLOCKED; R-01 through R-10 are unchanged. No candidate Policy, Schema or Crosswalk files were altered.
