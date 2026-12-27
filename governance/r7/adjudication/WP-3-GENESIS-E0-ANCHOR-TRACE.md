# WP-3 — Genesis / E0 / Initial Anchor Contract Trace

**Result: BLOCKED — binding chain is incomplete for complete candidate identity.**

## 1. Executive finding

The existing contract binds the exact Policy object and selected bootstrap evidence objects, but does not make the complete Schema inventory, every Schema's bytes, the complete candidate archive, or all normative dependency bytes mandatory members of the Genesis-bound digest closure.

This is a normative contract gap, not proof that an optional sidecar cannot carry those values. Optional inclusion is not mandatory, deterministic adoption evidence.

## 2. Field traceability matrix

| Object / identity dimension | Existing contract finding | Binding character | Status |
|---|---|---|---|
| Genesis Declaration → Policy | bootstrap_policy_ref required; BP-02 requires Policy ID/version/digest; Crosswalk R7E-010 checks exact digest equality | Exact reference to Policy object/content digest | PASS for Policy |
| Genesis Declaration → Scope Manifest | scope_manifest_ref required | Exact referenced scope object; not candidate inventory | PASS for scope |
| Genesis Declaration → E0 | e0_ref required; Crosswalk R7E-012 checks exact E0 reference digest | Exact E0 object reference | PASS for E0 |
| Policy / Document Schema / Predicate Schema versions | BP-02 and Policy catalog bind version labels; required Genesis package points to Candidate R2.2.5 | Version/reference identity, not Schema content identity | PARTIAL |
| Individual Schema bytes | Policy record_schema_catalog enumerates filenames and version pair; no mandatory per-file content digest in Genesis/E0 | Path and version metadata only | ABSENT |
| Complete Schema inventory | No mandatory inventory digest; E0 included_artifact_types excludes a Schema inventory | No complete content closure | ABSENT |
| Candidate revision / archive SHA-256 | Policy required Genesis package specifies Candidate R2.2.5; no mandatory archive digest field | Candidate label, not archive-byte commitment | ABSENT |
| Source commit / overlay / provenance lock / archive parts | Separate source/materialization/distribution records exist; not all required by Genesis-bound contract | Derivation evidence outside mandatory signature closure | PARTIAL / NOT BOUND |
| Crosswalk bytes | Crosswalk validates Policy/E0 references; no mandatory Crosswalk digest in Genesis | Validation contract not itself adopted by digest | ABSENT |
| Registry protocol / event schemas | Registry events carry Policy/version/state and digest-chain information; Genesis does not require full Registry schema inventory digest | Later event integrity does not close bootstrap package identity | PARTIAL |
| Fork Recovery rules/schema | Recovery rules and typed references exist; no mandatory Genesis digest binding to exact recovery schema bytes | Available, not Genesis-closed | ABSENT |
| DAG bytes | DAG describes bootstrap dependencies; no mandatory DAG digest in Genesis | Process graph not committed by declaration | ABSENT |
| Initial Anchor → Policy | must_bind includes Policy canonical bytes/digest | Exact Policy commitment | PASS |
| Initial Anchor → Scope / E0 / declaration / signature / E1 | Anchor contract binds these named components | Exact named-object commitments | PASS for listed components |
| Initial Anchor → Schema inventory / candidate archive | e0_component_digest_set permits digest keys but does not require Schema/package keys | Optional extensibility | ABSENT as mandatory |
| Witness / signature / anchor evidence | Policy defines declaration signature, Witness and anchor sequencing; no real signed Genesis or receipt supplied | Normative contract exists; operational evidence absent | NOT VERIFIED |
| Registry establishment / State Recognition | Authority effective only after BP-01..BP-20, Initial and Final Anchor receipt verification, and append-only State Recognition | State transition defined in Policy | NOT VERIFIED operationally |

## 3. Transitive-closure conclusion

The mandatory chain proves a specific Policy and selected bootstrap evidence objects. It does not prove that all Schema files and the complete candidate package are uniquely determined from the signed Genesis Declaration.

An optional E0 component digest, sidecar, archive manifest, or source lock could carry additional data, but no inspected mandatory contract requires their inclusion, exact inventory semantics, or recursive verification. An independent verifier cannot rely on their presence.

## 4. Existing requirements versus proposed requirements

Existing: bind Policy identity/digest, Schema version labels, scope, E0, declaration/signature, and named Initial Anchor components as required by BP-02, Genesis Schema, Crosswalk, and Anchor contract.

Not an existing mandatory requirement: bind every Schema content digest, complete Schema inventory digest, Candidate Archive SHA-256, Crosswalk/Registry/Fork Recovery/DAG digest, and one complete Candidate Identity Manifest digest.

Proposed gap closure: add a deterministic manifest binding path. This is design-only until authorized through the applicable pre-establishment correction procedure.

## 5. Consequence

P0-D remains BLOCKED. A verifier can recover the Policy bytes but cannot prove, from mandatory Genesis-bound references, exactly which Schema bytes and complete candidate package were adopted. R2.2.6 demonstrates why this matters: its Model B Schema changes validation semantics while the Policy digest and declared Schema version remain unchanged.

No Genesis was signed; no Initial Anchor or State Recognition event is asserted to exist.

## 6. Corrected binding relationship graph — authoritative clarification

The graph distinguishes the currently mandatory chain from the proposed future closure. Solid arrows are required references/commitments established by the inspected contract; dashed arrows are proposals only.

```mermaid
flowchart TD
  P["Policy object / canonical digest"]
  S["Scope Manifest"]
  E["E0 technical Freeze record"]
  D["Genesis Declaration"]
  SIG["Declaration signature"]
  A["Initial Anchor"]
  SC["Schema files / complete inventory"]
  C["Candidate normative package"]
  M["Proposed Candidate Identity Manifest"]
  ARC["Distribution archive bytes"]

  P -->|"required exact Policy identity"| E
  P -->|"required bootstrap_policy_ref"| D
  S -->|"required scope_manifest_ref"| D
  E -->|"required e0_ref"| D
  D --> SIG
  P -->|"named component commitment"| A
  E -->|"named component commitment"| A
  D -->|"declaration/signature commitment"| A
  SC -.->|"not currently mandatory"| E
  C -.->|"not currently mandatory"| D
  ARC -.->|"not currently mandatory"| A
  M -.->|"proposed closure root"| E
  M -.->|"proposed mandatory reference"| D
  M -.->|"proposed same-identity proof"| A
```

Interpretation:
1. The existing mandatory chain proves the Policy identity and named E0/Scope/Declaration/Anchor objects.
2. It does not make the complete Schema inventory, every Schema byte, or candidate archive mandatory members of the Genesis-bound closure.
3. Optional E0 component-digest extensibility does not create a mandatory field requirement.
4. The proposed Manifest path is prospective and requires authorization.

This graph supersedes any earlier shorthand that could imply E0 or Initial Anchor already closes over the full candidate package.
