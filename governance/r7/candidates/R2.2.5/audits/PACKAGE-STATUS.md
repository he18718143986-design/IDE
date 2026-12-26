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

## Local verification results

- Schema Draft 2020-12 meta-validation: 28/28 PASS.
- Local `$ref` resolution: 382/382 PASS.
- Crosswalk: 64/64 edges and 143/143 consumer field paths PASS.
- Negative conformance: 197/197 PASS, zero failures.
- Full unit tests: 828/828 PASS.
- Focused Registry/Fork Recovery/Terminal Intent tests: 35/35 PASS.
- Structural and source-traceability validators: PASS (local structural gates only).
- Python and Node canonicalizers: byte-identical 129,991-byte canonical Policy.

These are local tests and static-source checks. They do not verify live Registry
operations, external supersession instruments/signatures, human identity, account
control, key custody, legal rights, Witness independence or external Anchors.

## Independent final read-only review and publication gate

The regenerated candidate ZIP was freshly extracted and independently rechecked:

- Candidate internal SHA-256 manifest: 151/151 payload files verified, no extra or missing files.
- Selected R2.2.4 parent archive and internal manifest: exact SHA-256 and 140/140 files verified.
- Superseded R2.2.4 alternate archive and internal manifest: exact SHA-256 and 121/121 files verified.
- Parent Policy Registry/Fork Recovery objects match exactly; Fork Recovery Schema and validator are byte-identical to the selected parent; Registry identity-validator AST matches.
- Candidate ZIP and fourteen-part distribution reconstruction: SHA-256 and all Git Blob SHA-1 values verified.
- Schema 28/28, local refs 382/382, Crosswalk 64/64 edges and 143/143 paths, negative conformance 197/197, focused tests 35/35, full unit tests 828/828.
- Python and Node canonicalizers agree on 129,991 canonical bytes and the Candidate Policy Digest recorded above.

The final independent report accompanies the ZIP and GitHub refresh bundle. GitHub publication is still pending: the remote branch remains at `8c5526ff5b35a53a8c67e16cf4b01c8e441f7aad`, and its current archive distribution still names the previous ZIP SHA-256 `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a`. Until the updated metadata and fourteen binary parts are committed and independently re-fetched from GitHub, stacked-PR readiness is not established.

## Lifecycle boundary

Candidate remains draft, unsigned, unadopted and not frozen. No trust root,
implementation authorization, Genesis signing, PR creation/approval/merge, runtime
acceptance or release is conferred.
