# Candidate R2.2.5 — Package Status

**Policy:** `STAGENT-R7-BOOTSTRAP-POLICY` v1.1.0  
**Candidate revision:** `R2.2.5`  
**Document / Predicate Schema:** `2 / 2`  
**Authoritative parent:** R2.2.4 ZIP `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9`  
**Superseded alternate preserved:** R2.2.4 ZIP `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea`  
**Candidate Policy Digest:** `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`  
**Candidate canonical bytes / SHA-256:** `129991` / `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`  
**State:** `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`  
**Policy freeze / adoption / signing:** not performed  
**Implementation authorization:** none

## Normative lineage and inherited contracts

R2.2.5 is regenerated from the R2.2.4 archive with independent review disposition
`PASS_FOR_SEPARATE_NORMATIVE_FREEZE_DECISION`. The alternate R2.2.4 archive is
preserved byte-for-byte but is not the normative parent for this child. See
`audits/R2.2.4-PARENT-LINEAGE-RESOLUTION.md`.

- Registry validation requires both persistent identity maps as explicit inputs to
every validation/append operation. A second Stream ID for a Stream Key returns
`FORKED`, freezes that key and blocks authority-changing transitions.
- Fork Recovery is phase-bound with mode-specific typed evidence and mutually
exclusive fields. Unique reconstruction preserves the original stream ID; new
Genesis and post-establishment supersession create a new stream ID. The post-
establishment mode requires established, non-disputed current authority, current-
authority status verification, current stream snapshot, signed supersession
instrument and independent signature verification.
- R2.2.5 retains seven source-traceability edge corrections: R7E-001, R7E-008,
and R7E-010 through R7E-014.

## Reproduced local verification

- Schema Draft 2020-12 meta-validation: 28/28 PASS.
- Local `$ref` resolution: 382/382 PASS.
- Crosswalk: 64/64 edges and 143/143 consumer field paths PASS.
- Negative conformance: 197/197 PASS, zero failures.
- Full unit tests: 828/828 PASS.
- Focused Registry/Fork Recovery/Terminal Intent tests: 35/35 PASS.
- Structural and source-traceability validators: PASS (local structural gates only).
- Python and Node canonicalizers: byte-identical 129991-byte canonical Policy.

These are local tests and static-source checks. They do not verify live Registry
operations, external supersession instruments/signatures, human identity, account
control, key custody, legal rights, Witness independence or external Anchors.

## Publication evidence boundary

This file is part of the self-contained candidate archive. It therefore does not
assert the GitHub commit SHA or remote branch state that contains this very archive.
That publication fact is intentionally maintained outside the ZIP in the
repository-side `PUBLICATION-CLOSEOUT.md`. The external closeout record binds the
publishing commit, branch HEAD, final ZIP SHA-256, sidecar, archive-parts manifest,
and all fourteen remote Git Blob SHA-1 values. A reader must use that record, not
infer remote publication from this package's local validation results.

## Lifecycle boundary

Candidate remains draft, unsigned, unadopted and not frozen. No trust root,
implementation authorization, Genesis signing, PR creation/approval/merge, runtime
acceptance or release is conferred.
