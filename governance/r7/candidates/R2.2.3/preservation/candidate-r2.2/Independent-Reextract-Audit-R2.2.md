# Stagent R-7 — Candidate R2.2 Independent Fresh-Re-Extract Audit

**Audit date:** 2026-12-26  
**Exact artifact:** `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.zip`  
**Disposition:** `INDEPENDENT_REEXTRACT_PASS_LOCAL_CANDIDATE_ONLY_NOT_FROZEN_NOT_AUTHORIZED`

## 1. Archive integrity and preservation

- ZIP SHA-256: `d1aa5a6dc29876fbc741a30ecb2f4c129f173db54843cdd60521c495497d7343`; sidecar matches.
- ZIP CRC/member integrity: PASS.
- Internal manifest: 94/94 entries independently recalculated directly from bytes inside the ZIP; all match.
- Fresh extraction: performed into `/mnt/data/R2_2_final_reextract`; tests below were run against this freshly extracted copy, not the original working tree.
- Embedded original R2.1 ZIP SHA-256: `61218cdfd9f49dd1fa8b640da48d4a25d0925b1d255d2f060c2ceac5e023ff28`; matches the previously recorded preservation value.

## 2. Policy digest from fresh extraction

- Policy: `STAGENT-R7-BOOTSTRAP-POLICY` v1.1.0, Candidate R2.2.
- Document/Predicate Schema: 2/2.
- Canonical bytes: 123569.
- Canonical file SHA-256: `3dff35ed3d11d6a50ac848a4c29a2cd1a064260b73d5492de5b7a4d5e6f08951`.
- Digest domain: `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0`.
- Recomputed domain-separated Policy digest: `291e0354b759b9108590b3b97838aba84a2a6f195f0888984b7bd3e41140151c`.
- Machine `digest_formula` and `policy_digest_domain` agree exactly; canonical bytes exactly match independently reserialized bytes.

The two package canonicalizer scripts report Python 3.13.5 and Node.js v22.16.0 byte identity. This is a constrained printable-ASCII/no-number profile reproducibility check, not an external general-purpose RFC 8785 certification.

## 3. DAG, Crosswalk and Schema

- 19 nodes, 64 required edges and 3 forbidden dependencies.
- Policy dependency map, DAG graph and Crosswalk edge sets are identical.
- Independent Kahn topological sort completed with no cycle.
- 28 JSON Schema documents pass Draft 2020-12 meta-schema validation; local references resolve.
- Crosswalk contract validator: 64/64 edges and 143/143 consumer field/type assertions PASS.

## 4. Targeted Schema-valid defect probes

| Domain | Positive baseline | Target mutation | Independent outcome |
|---|---|---|---|
| BPR_PRE20 and BPR_FINAL | Schema 2 fixture plus aggregate validator PASS | Child status FAIL; child binding changes | REJECTED |
| Initial/Final Anchor | Distinct provider/source domains and required retrieval fields PASS | Same actual provider/source domain | REJECTED by executable semantic validator |
| Registry activation | Valid `POLICY_ACTIVATED` source instruments PASS | Remove BPR_FINAL; sequence 2 with null predecessor | REJECTED by actual Registry Schema |

The independent fresh-extract probes also confirmed all unmodified positive BPR/Anchor/Registry fixtures pass before mutation.

## 5. Executed suites from fresh extraction

- Negative conformance: 171/171 PASS; 0 failures; all 171 IDs unique and exact ID set preserved.
- Target negative IDs BPR-001..005, ANCHOR-008..010, REGISTRY-013..019 all report REJECTED as expected.
- Full unittest: 767/767 PASS.
- Candidate structural validator: PASS_LOCAL_STRUCTURAL_GATES_ONLY.

## 6. Final status and boundaries

**R2.1 five findings:** closed at local normative/Schema/test level in R2.2.  
**Candidate R2.2:** `DRAFT_UNSIGNED_UNADOPTED`; not frozen or adopted.  
**Model B trust root:** NOT ESTABLISHED.  
**Implementation authorization:** NONE.

No GitHub repository or PR was accessed or modified for this R2.2 remediation. No branch, commit, PR, Review, approval or merge was created. No Founder Genesis Declaration was signed, no witness was appointed, no external anchor or Registry was created, and no task status or authorization was changed.

**Limitations:** The audit is a local package and synthetic-evidence verification. It does not authenticate a natural person, verify live GitHub account control or signing-key custody, establish resource/IP rights, certify witness independence, deploy an external Registry, or verify external Anchor services.
