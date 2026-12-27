# R2.2.6 Publication Closeout

**Candidate:** Stagent R-7 Policy v1.1.0 Candidate R2.2.6  
**Repository:** `he18718143986-design/IDE`  
**Materialized branch:** `r7/candidate-r2.2.6-materialized`  
**Archive publication commit:** `4d4fbb783670587e10d373c2efc0598aa1e5f2f3`  
**Immutable candidate source commit:** `fa42515a798f4a6bf54b17364a293b09cc1e579f`  
**Immutable parent source commit:** `12f075be44200dba942164047848cbb2ecddda25`  
**Verification date:** 2026-12-27

## 1. Candidate lineage

R2.2.6 is materialized from the immutable R2.2.5 parent distribution plus the R2.2.6 overlay and post-overlay Schema version matrix.

| Input | SHA-256 |
|---|---|
| R2.2.5 parent ZIP | `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c` |
| R2.2.6 overlay archive | `73be98bc90262dc8869327d8322400b44c1d2764745cbddd34ed599a0ca237f1` |
| R2.2.6 output ZIP | `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c` |

The candidate source branch and immutable source commit remain distinct from this materialized distribution branch. The materialized branch adds the generated archive, ordered part files, sidecar, archive-parts manifest, materialization audit, and conformance evidence without rewriting the source branch or the R2.2.5 parent.

## 2. Final ZIP identity

- Filename: `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.6.zip`
- Size: **13,528,825 bytes**
- SHA-256: `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`
- Internal payload count: **159**
- ZIP CRC validation: **PASS**
- Internal `PACKAGE-SHA256SUMS.txt`: **159/159 PASS**

The ZIP SHA-256 was independently recomputed from the downloaded GitHub Actions artifact. The reconstructed sequence of all 14 part files was byte-for-byte equal to the ZIP.

## 3. Remote archive part verification

The GitHub tree at the archive publication commit was re-read. Every remote part Git Blob SHA-1 and byte size matches the published `ARCHIVE-PARTS.json`.

| Part | Bytes | Git Blob SHA-1 |
|---:|---:|---|
| 001 | 1,000,000 | `1f380ec6324fc1d606d4468ce2889bce667a3e7f` |
| 002 | 1,000,000 | `88aeda497c917eb1add3f99be3b940a6fd6d7982` |
| 003 | 1,000,000 | `3f327a5ddf0cbb080317dc0554572fb82a07bca5` |
| 004 | 1,000,000 | `4da3fddc5ae5b89fef08a658e5b5cbae4397336f` |
| 005 | 1,000,000 | `867b414f10ba373bdf5e5a73b362b6536ecc1e07` |
| 006 | 1,000,000 | `c0baf48c54cc38da6aebd7ef80cb6aa74bf96c56` |
| 007 | 1,000,000 | `e97a5295058c3b9d456ad9f53fcc504945beecc8` |
| 008 | 1,000,000 | `594acdc3caa96e82902088f64ecd9641b09923c9` |
| 009 | 1,000,000 | `52d2f788b15d3f58652e6bb2a23516b95f92a201` |
| 010 | 1,000,000 | `3afe86736836a37c546c72baee28044293d52201` |
| 011 | 1,000,000 | `b932f8d3da9373b9f7448eafff864b3c174b68fb` |
| 012 | 1,000,000 | `df055d638ad0aad587dd9001cd623158a7770fa2` |
| 013 | 1,000,000 | `92ab01d90b0e1a62f13d6d04b5803b314a17e95c` |
| 014 | 528,825 | `283d61bae7a1015400305d360a3d76412436579b` |

- Part count: **14/14**
- Total bytes: **13,528,825**
- Remote Git Blob SHA-1 and size comparisons: **14/14 PASS**
- Sidecar content matches manifest ZIP SHA-256 and filename: **PASS**

## 4. Schema-bound record instances

The archive conformance audit used `jsonschema==4.23.0` with `Draft202012Validator` and the candidate-local `referencing` registry.

| Check | Result |
|---|---:|
| JSON Schema documents checked | 28 |
| Policy record_type mappings | 25 |
| Actual Schema-bound instances | 2 |
| Uninstantiated record types explicitly listed | 23 |
| Local `$ref` references resolved | 382 |
| Package payload SHA-256 entries verified | 159/159 |
| Negative conformance tests | 5/5 PASS |

The two actual records and their explicit Schema mappings are:

| Record type | Instance path | Schema path | Instance SHA-256 |
|---|---|---|---|
| `MODEL_B_SELECTION_RECORD` | `records/model-b-selection-record.json` | `schemas/model-b-selection-record.schema.json` | `f7b47c8b2ba17193e3a1cded58c4e988a9c8d4ceb8c2f25fe2047685857e182d` |
| `PROJECT_GOVERNANCE_SCOPE_MANIFEST` | `records/project-governance-scope-manifest.json` | `schemas/project-scope-manifest.schema.json` | `a818077ef27b31e5a1bea26caad5320ef70298a1b5df32e003bd929c8ebc21db` |

The historical R2.2.4 lineage audit record is explicitly excluded from the current Policy 1.1.0 record catalog; it is not counted as a current R2.2.6 instance. The other 23 schema record types remain explicitly uninstantiated and are not represented as tested instances.

The `modified_json_field` negative test mutates a required field on a real, positively validated R2.2.6 instance and confirms that `Draft202012Validator` itself rejects it. This is not merely a package-checksum rejection.

## 5. Negative test evidence

| Negative case | Expected rejection | Result |
|---|---|---|
| Tampered archive part | Git Blob SHA-1 mismatch | PASS |
| Reordered parts | Part order mismatch | PASS |
| Deleted part | Part count mismatch | PASS |
| Modified real JSON instance field | Draft 2020-12 required-property rejection | PASS |
| Broken local `$ref` | Unresolvable local reference | PASS |

All five negative tests passed in the pinned-source Candidate Archive CI job.

## 6. GitHub Actions evidence

- Workflow run: [52080995565](https://github.com/he18718143986-design/IDE/actions/runs/52080995565)
- Candidate archive conformance Job: **PASS**
- Candidate archive Job ID: `161038519050`
- Materialization artifact ID: `17964317412`
- Conformance audit artifact ID: `17963509880`
- Materialization artifact ZIP SHA-256: `d80fd1075fd86eb767d2caea4477448591b552e5280558b5efc863339f3f8341`
- Conformance audit artifact ZIP SHA-256: `3992b45db79270b249b3df5d18df332cf8466e859987a32ec9e9291c6d4e842c`

The artifacts were downloaded and independently inspected. The materialization artifact contained the complete ZIP, sidecar, `ARCHIVE-PARTS.json`, all fourteen part files, materialization audit, and both conformance audit JSON records.

This closeout attests the candidate archive and conformance evidence. It does **not** assert that the entire PR #808 platform CI matrix has passed; the Linux, Windows, and macOS aggregate results must be read from the final workflow run.

## 7. Authorization boundary

Candidate R2.2.6 remains a draft, unsigned, unadopted, and unfrozen candidate.

- Genesis Declaration: not signed
- Trust Root: not established
- External Anchor/Witness authority: not established by this artifact
- Policy freeze/adoption: not performed
- Implementation authorization: not granted
- Merge/release authorization: not granted

This closeout does not modify PR #805, PR #806, or any R2.2.5 historical artifact. It is stored outside the candidate ZIP to avoid a self-referential archive digest.
