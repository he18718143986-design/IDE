# Candidate R2 → R2.1 — Crosswalk / Schema Contract Resolution Record

**Policy version:** `1.1.0` (unchanged)  
**Candidate revision:** `R2.1`  
**Document / Predicate Schema:** `2 / 2` (unchanged)  
**R2.1 Policy digest:** `91cbf243e6215638be8601860662f2f22893bd49b7abcdd38e0f76a93193d585`  
**Disposition:** `RESOLVED_LOCALLY — DRAFT_UNSIGNED_UNADOPTED`

## 1. Why R2.1 exists

The independent Candidate R2 audit found 98 of 140 Crosswalk consumer-field paths absent from the mapped record schemas, affecting 49 of 64 edges. It also found that the Crosswalk called ACCTV a GitHub Account-Control Verification Attestation, while the schema catalog represented only the challenge input and challenge lifecycle stream. The R2 audit was retained unchanged under `preservation/candidate-r2/reports/` and is not presented as a current R2.1 finding.

R2.1 is a separate candidate package revision. Candidate R2's original ZIP, digest manifest, old reports and validator are preserved. Policy v1.0.0 original readable/canonical bytes and historical validation log are preserved separately.

## 2. Resolution categories

| Former R2 issue | R2.1 resolution | Verified contract |
|---|---|---|
| Crosswalk fields used non-existent nested names | Corrected consumer paths to the actual record structures or added the missing normative root/reference fields where the edge requires them | 143/143 paths structurally present |
| Requiredness of nested reference objects was not proven | Required fields are checked at every nested object depth | 143/143 requiredness assertions pass |
| Primitive type/format compatibility was not proven | The contract validator inspects primitive type, format, const/pattern and relevant reference shape | 143/143 type/format assertions pass |
| Producer digest source was implicit | Each binding declares producer schema/source, producer digest field, computed/non-computed status, consumer path, comparison and claim/version correlation | 64 primary + 2 additional component bindings checked |
| ACCTV output schema missing | Added a dedicated signed verification-result schema | `account-control-verification-attestation.schema.json` |
| Challenge input and verification output conflated | Explicit three-record boundary | Challenge input ≠ signed ACCTV result ≠ lifecycle event stream |
| Challenge profile/domain could drift | V2 profile/domain constants are checked against the immutable Policy | ACCTV V2 alignment test passes |
| Crosswalk and Policy duplicated edge contracts could diverge | Exact full edge-object equality is mandatory in the validator | 64/64 edge records match |

## 3. ACCTV three-record model

1. **Challenge input** — `ACCOUNT_CONTROL_CHALLENGE`. It is immutable, contains exactly five typed payload fields and uses the V2 challenge digest domain. Declaration digest and E0 digest are excluded because those records do not exist at challenge issuance.
2. **Verification output** — `ACCOUNT_CONTROL_VERIFICATION_ATTESTATION`. This is the ACCTV DAG node output. It binds the exact challenge digest, expected GitHub numeric ID, actual authenticated event actor numeric ID, event reference/proof, result, verifier identity and signed attestation digest.
3. **Lifecycle event** — `ACCOUNT_CONTROL_CHALLENGE_LIFECYCLE_EVENT`. It records consume, expire, invalidate, supersede or reissue events append-only. It is not substituted for the signed verification output.

## 4. Producer digest binding model

R2.1 has 66 digest-binding relationships: 64 primary dependency-to-consumer bindings and two additional bindings for the separately signed Witness conflict disclosure referenced by E1/BPR-related records.

| Digest source class | Count | Required source |
|---|---:|---|
| `SCHEMA_REQUIRED_DIGEST_FIELD` | 54 | A required, SHA-256-typed producer schema field |
| `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | 9 | Exact frozen Policy canonical bytes with the Policy-specific domain separator |
| `CANONICAL_BYTES_SHA256` | 3 | SHA-256 of exact canonical producer bytes under that artifact's digest contract |

Every relationship requires exact lowercase SHA-256 equality and claim/version correlation. The consumer reference cannot be satisfied by a display name, artifact type alone or unrelated digest.

## 5. Executed verification

| Verification | Result |
|---|---:|
| DAG nodes / direct edges / forbidden edges | 19 / 64 / 3 |
| Crosswalk consumer field assertions | 143 |
| Paths present / required / type-compatible | 143 / 143 / 143 |
| Producer digest binding contracts | 66 |
| Crosswalk/Schema and producer-binding tests | 565/565 PASS |
| Inherited R2 negative scenarios | 157/157 PASS |
| Structural tests | 7/7 PASS |
| Combined local unittest suite | 729/729 PASS |
| Candidate package validator | PASS |
| Python / Node canonical bytes and Policy digest | Byte-identical / identical digest |

## 6. What this resolution does not establish

It does not prove the truth of any upstream evidence. Synthetic fixture tests do not establish a real natural-person identity, live GitHub account control, signing-key custody, repository/source-code rights, witness independence, a deployed Policy Registry, or independent external Initial/Final Anchor receipts. It is not GitHub Actions CI or a production integration test.

Candidate R2.1 remains unsigned and unadopted. Model B authority and the R-7 trust root remain unestablished. No implementation, branch, PR, approval, merge, runtime acceptance or release authorization is granted.
