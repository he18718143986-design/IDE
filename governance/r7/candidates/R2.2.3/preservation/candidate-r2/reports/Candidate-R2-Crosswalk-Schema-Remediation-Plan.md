# Candidate R2 — Crosswalk / Schema Remediation Plan

**Trigger:** `BLOCKED_ON_CROSSWALK_SCHEMA_FIELD_MISMATCH`  
**Policy digest presently audited:** `5487aaec9403bd84c155f7ad9e0f7636b0c81f163755376569c6475f98f9cf66`  
**Status:** remediation plan only; no normative field or schema has been changed by this plan.

## 1. Preserve the current candidate

Treat Candidate R2 as an immutable audit snapshot. Do not silently patch its Crosswalk, Policy JSON, canonical JSON, or schemas while retaining the same candidate identity. Preserve the current digest, source file digests, 157-case execution outputs, and the supplemental blocker report.

The next normative revision should be a separately named candidate (for example, `R2.1` or `R3`, selected under the applicable versioning rule). If any field-contract correction changes the Policy JSON, recompute canonical bytes and the Policy digest. If only schemas change while Policy JSON remains byte-identical, still issue a new package revision and recompute all affected schema, Crosswalk, manifest and package digests.

## 2. Resolution rule for each field assertion

For every absent `consumer_required_fields` path, record one explicit resolution:

1. **Crosswalk path correction** — use this only where the existing consumer schema has an exact semantically equivalent field. Example: a generic artifact reference uses `artifact_type`, `artifact_id`, `schema_version`, `digest`; do not invent `policy_digest` or `manifest_id` below it.
2. **Consumer schema extension** — use this where the Crosswalk expresses a necessary normative value that the consumer must actually persist. Define property name, JSON type, format/pattern, requiredness, cardinality, and consistency with any duplicated root-level field.
3. **Artifact-boundary correction** — use this where the Crosswalk names a consumer record that is not actually represented by any current schema. Define a dedicated record schema or redefine the DAG node output and update every dependent contract coherently.
4. **Policy source reconciliation** — if the normative Policy's `artifact_contracts.edge_contracts` repeats the same field path, update the Policy and Crosswalk as one new candidate. Do not change only one copy.

No field may be renamed just to make a test green if doing so loses the semantic link to the producer artifact.

## 3. Artifact-family remediation groups

| Artifact family | Affected edge IDs | Main mismatch pattern | Required decision |
|---|---|---|---|
| Scope Manifest | R7E-001 | Policy-specific fields placed inside generic `policy_ref`; Predicate Schema version missing | Decide exact generic policy artifact reference vs root version fields; add missing version binding if required |
| ACCTV | R7E-002–003 | Crosswalk uses `challenge.payload.*`; current Challenge Schema exposes `payload.*`; challenge profile/domain fields absent; no dedicated verification-attestation schema | Define whether ACCTV node output is challenge, authenticated verification result, or both; introduce a dedicated verification-result schema if it is the output |
| KEYBIND | R7E-004 | Crosswalk uses `key_binding.*`; schema fields are root-level `identity_subject_ref` and `attestation_digest` binding | Align object shape and identify exact IDV attestation digest path |
| E0 | R7E-005–009 | Policy/ref/version names and identity/account/key evidence field names differ from E0 Schema 2 | Reconcile each producer reference; ensure E0 freezes exact challenge result and key-binding result without duplicating mutable fields |
| Declaration | R7E-010–012 | Crosswalk nested names differ from `bootstrap_policy_ref`, `scope_manifest_ref`, `e0_ref` | Choose root artifact-reference fields and explicit policy/schema version locations |
| Signature | R7E-013–014 | Crosswalk uses `signed_object.*` and `signature.*`; schema is root-field based | Bind exact declaration bytes, signer subject, public-key fingerprint and credential-binding reference using the actual contract |
| Witness | R7E-015–016 | `observed_*_digest`, `declaration_version`, `signature_verification_ref` do not match Witness/Disclosure schema fields | Define observed-facts representation and explicit binding to exact declaration/signature digests |
| E1 | R7E-017, R7E-019–022 | Policy version/schema binding and E0/declaration/signature/conflict-disclosure ref names differ | Preserve E1 freeze boundary while aligning its refs with existing fields or adding exact fields |
| Initial Anchor + receipt | R7E-023–029 | Canonical-byte/component digest fields and receipt-event names differ | Decide whether generic artifact refs already carry the exact canonical payload digest; align payload and receipt event schema |
| BPR_PRE20 | R7E-030–036 | Missing graph version/resource digest/direct evidence refs and receipt verification result fields | Define exactly which upstream artifacts BPR_PRE20 must carry directly vs evidence refs in per-predicate results |
| Terminal Intent T | R7E-037–044 | Policy/scope/initial-anchor ref names and predicate-range representation differ | Bind all required upstream evidence with an acyclic intent schema and explicit BP-01–19 range |
| BP20_RESULT / BPR_FINAL | R7E-045–049 | BP20 check fields and BPR aggregation field names differ | Define exact BP20 input digests, result fields and BPR_FINAL predicate result aggregation shape |
| Final Anchor + receipt + state | R7E-050–064 | Payload component digest, receipt event and state-recognition field names differ | Align BPR_FINAL/T/Initial Receipt inputs with the final payload and exact receipt timestamp/verification record |

The detailed per-edge field list is in `Crosswalk-Schema-Contract-Independent-Audit.md` and `crosswalk-schema-contract-audit.json`.

## 4. Required automated conformance gate for the next revision

The next revision must add a validator that:

- maps every DAG consumer artifact to exactly one normative record schema (or an explicitly declared one-of schema set);
- resolves all local `$ref` links and rejects unresolved/ambiguous refs;
- verifies every Crosswalk field path exists at the declared depth;
- verifies every required field is in the relevant `required` list at every object level;
- verifies primitive type, format, pattern, enum/const, array item and nullability compatibility;
- verifies the consumer field points to the exact producer artifact ID, schema version and digest;
- rejects a consumer field that names a different producer artifact or digest;
- validates positive instances for every edge family;
- validates negative instances for missing fields, wrong type, wrong digest, wrong version, wrong artifact ID and stale reference;
- rejects an ACCTV graph node whose output is not a typed verification result;
- keeps E0/E1/Initial Anchor/Final Anchor recursion boundaries intact;
- verifies the Crosswalk JSON and Policy `artifact_contracts.edge_contracts` are identical where they intentionally duplicate normative data.

A mere property-existence test is not sufficient. The audit's 42 present paths are only structurally present; requiredness, type and producer semantics must still be checked.

## 5. Proposed acceptance criteria

Candidate R2.1/R3 may leave this blocker only when:

1. All 140 or revised/justified field assertions resolve with zero unexplained missing paths.
2. Every consumer artifact is mapped to an actual schema.
3. All paths have compatible types, formats, requiredness and producer digest binding.
4. ACCTV's output contract is explicit and schema-backed.
5. Policy and Crosswalk sources agree byte-for-byte or by an explicitly tested projection.
6. New field-contract positive and negative tests pass.
7. The complete negative suite, structural suite, schema validation, Python/Node canonicalization and package integrity checks are rerun against the new candidate revision.
8. An independent reviewer examines the field mapping and does not reuse the authoring validator's expected-field constants as the only source of truth.

## 6. Non-authorization

This plan does not authorize implementation, GitHub writes, branch creation, PR creation, PR review/approval, merge, Genesis signing, external verification, external anchoring, Registry deployment, task-status change, GOV-003 conversion, runtime acceptance or release.
