# TASK-R7-CANDIDATE-IDENTITY-CLOSURE-DESIGN

**Task class:** Normative design / specification study only  
**Status:** DESIGN IN PROGRESS — NOT A FORMAL CANDIDATE — NOT NORMATIVE — NOT AUTHORIZED FOR IMPLEMENTATION  
**Working branch:** r7/task-p0-identity-closure  
**Baseline:** WP-1 through WP-7 and P0-A through P0-E adjudication records  
**Candidate version:** None selected. This task does not create R2.2.7.

## 1. Purpose and decision boundary

Design a deterministic, independently reconstructible identity closure from Policy and Schema content through the complete normative artifact inventory and the pre-Genesis/Genesis/Initial Anchor chain.

The objective is not merely to add a Manifest file. An independent verifier must start from the adopted Genesis declaration, reconstruct exactly one normative artifact set, prove that no normative artifact was omitted, verify every artifact's bytes and identity, and distinguish normative identity from distribution packaging and evidence-only additions.

This task may produce architecture, field proposals, state/transition models, non-normative schema prototypes, test vectors, compatibility analysis and an authorization map. It may not publish/designate a formal R2.2.7 candidate; modify R2.2.5 or R2.2.6 historical content; decide R2.2.6's normative disposition by inference; amend or freeze Policy/Schema; create a binding E0; sign Genesis; create an Initial Anchor; claim Registry State Recognition; implement a production verifier or governance service; or treat Git commit, PR approval, merge, CI, AI output or repository-admin permission as normative authority.

P0-A and P0-D remain BLOCKED. P0-B remains PASS for the narrow E0 technical-freeze semantics / NOT VERIFIED operationally. Design completion does not change these statuses.

## 2. Mandatory provenance labels

Every requirement, field, transition, validation rule and test oracle must carry exactly one primary classification:

| Label | Meaning |
|---|---|
| EXISTING POLICY REQUIREMENT | Directly required by an identified clause in the applicable existing Policy |
| EXISTING CONTRACT CLARIFICATION | Makes an existing requirement precise without adding an obligation or changing its effect |
| PROPOSED NORMATIVE CHANGE | Adds, removes or changes a mandatory field, actor, state, transition, authority, digest commitment or rejection condition |
| DESIGN CHOICE | Selects among technical alternatives where the Policy leaves design open |

Each record must include stable ID, label, exact source pointer(s) or NONE, rationale, affected objects, compatibility impact, positive test, negative test and authorization dependency. A requirement without an exact source pointer cannot be labelled EXISTING POLICY REQUIREMENT.

## 3. Invariants

1. Policy Identity, Schema Identity and Candidate Identity remain distinct and cross-checked.
2. Version strings and paths are metadata; they do not substitute for content digests.
3. The normative inventory is closed and its completeness root is authorized independently of the Manifest.
4. The Manifest cannot certify its own completeness.
5. No digest may commit to an object containing that digest, directly or transitively.
6. Digest profiles define object type, schema/profile version, algorithm and canonicalization.
7. Normative payload identity differs from distribution archive SHA-256.
8. Evidence, tests, CI, GitHub events and AI conclusions are evidence only within their defined scope.
9. Legacy Genesis and historical candidates retain their original identity; no retroactive binding claims.
10. Unknown normative artifact classes, ambiguous references, digest mismatch, duplicate identities or cycles fail closed.

## 4. Ten design modules

### D1 — Policy Identity
Specify Policy ID/version, exact object bytes, raw digest, canonicalization profile, canonical-byte digest and domain-separated Policy Digest. Define encoding, Unicode, key ordering, number handling, duplicate-key rejection, escaping, newline treatment and algorithm migration. Establish whether Policy digest covers Policy JSON alone or additional dependencies; do not imply it currently covers Schema files.

### D2 — Schema Identity
Identify every Document and Predicate Schema by stable artifact ID, version, normalized path, byte length and raw-byte digest. Define transitive reference closure, local/external $ref rules, unreferenced catalogued schemas and version compatibility. Schema inventory digest remains distinct from Policy Digest.

### D3 — Candidate Identity
Define Candidate ID/revision, parent identity, source commit(s), overlay/materialization lineage, normative payload identity and distribution identity. Distinguish normative revision, evidence-only child, packaging-only rebuild and provenance-only rebuild. Branch names and ZIP filenames are not immutable identity.

### D4 — Normative Inventory
Identify the authoritative classification root (Policy catalog, versioned artifact contract or other expressly authorized source). Define normative content, required provenance, verification evidence, distribution packaging and optional evidence extensions. Cross-file references must close over Crosswalk, Registry contracts, Fork Recovery, DAG, source locks and all other normative dependencies. Unknown or semantically normative but unclassified artifacts fail closed.

### D5 — Manifest Commitment
Define a complete versioned envelope, deterministic serialization/order, duplicate detection, path normalization, byte lengths, raw digests, inventory root and domain-separated Manifest digest. Specify absent/null/empty semantics, digest agility, case collisions, symlinks, archive traversal and duplicate JSON keys. Separate Normative Payload Digest from Distribution Archive SHA-256. The Manifest must not contain the digest of an archive that contains the Manifest.

### D6 — E0 Integration
Preserve P0-B's narrow result: E0 is the technical pre-signature Freeze mechanism; no separate prior PO/general-review gate is inferred. Determine whether Manifest ID, Manifest schema version, Normative Payload Digest and digest profile become mandatory E0 fields. Define relationship to policy_ref, existing version fields, manifest_digest, frozen_at, IDV/ACCTV/KEYBIND and evidence sequencing. Every new mandatory field is PROPOSED NORMATIVE CHANGE unless already explicitly required.

### D7 — Genesis Integration
Evaluate a mandatory Manifest reference and exact digest/profile in Genesis. Define consistency across Policy, Schema inventory, Candidate ID, E0, declaration and signature. Decide whether critical roots are repeated directly or derived through Manifest. Starting from signed Genesis, an independent verifier must recover exactly one candidate without trusting mutable branch names, tags or sidecars. Never backfill legacy Genesis.

### D8 — Initial Anchor Integration
Bind the declaration/signature and the same Manifest identity. Define mandatory component-digest requirements; distinguish optional digest maps from required named components. Prevent cross-candidate substitution and keep external receipt identity distinct from governance authority.

### D9 — Evolution
Define immutable successor identities, parent/supersession links, typed lifecycle instruments, Registry events, effective-version selection, cross-version handoff, conflict/fork detection, recovery and algorithm/profile retirement. A successor never mutates or retroactively reinterprets its predecessor. New mandatory lifecycle contracts remain proposals until authorized.

### D10 — Compatibility
Legacy Genesis remains verifiable under the contract applicable at signing. Do not claim it bound Manifest, Schema inventory or archive digests it never referenced. Define legacy verification profiles and prospective migration boundaries. Resolve R2.2.6 formally before selecting a new lineage. Preserve R2.2.3–R2.2.6 archives, commits, digests, sidecars and unresolved variants.

## 5. Acyclic binding model to evaluate

The proposed dependency order is:
1. An authorized artifact-classification source defines required inventory classes.
2. Exact normative files are collected and individually hashed.
3. A closed inventory is deterministically serialized and committed by Manifest.
4. Normative Payload Digest is computed.
5. E0 references that already-computed Manifest identity.
6. Genesis references the same Manifest identity and E0.
7. Initial Anchor commits to the same identity and signed declaration.
8. Distribution archive is built; its exact byte digest is recorded separately in an Archive Attestation.

The Manifest must not include the ZIP digest if that ZIP contains the Manifest. E0, Genesis, signature, Anchor and Registry records are downstream evidence, not recursive Manifest inputs.

## 6. Required deliverables

1. Clause-level source and authority map.
2. D1–D10 module specifications with source labels and compatibility impact.
3. Complete non-normative Manifest Schema proposal.
4. Canonicalization/digest profile and cross-language test vectors.
5. E0/Genesis/Initial Anchor binding contract and cycle proof.
6. Authoritative inventory classification/completeness specification.
7. Lifecycle and historical compatibility model.
8. Schema-valid positive fixtures.
9. Negative suite T01–T22 plus duplicate JSON keys, path/case collisions, symlink/traversal, external dangling refs, unknown normative artifact, cross-candidate substitution and legacy backfill.
10. Verification plan for JCS/canonicalization, digest, DAG, Crosswalk, Registry, Fork Recovery, archive reconstruction and independent review.
11. Authorization matrix for every proposed normative change.
12. Decision log recording unresolved options, rejected alternatives and explicit non-decisions.

## 7. Stage C — future candidate establishment gates

No future candidate may be considered ready for Freeze until all gates are closed with evidence and proper authorization:

1. **R2.2.6 disposition:** authorized, source-grounded decision selects its formal identity treatment; preserve historical R2.2.5/R2.2.6 bytes and identities.
2. **Normative revision authority:** identify exact Policy procedure and authorized decision-maker for each mandatory change; obtain authorization before incorporating it.
3. **Manifest Schema:** complete, versioned, closed, schema-valid Manifest Schema and artifact-classification contract.
4. **Binding contract:** complete mandatory E0/Genesis/Anchor references and digest contract, with no cycles.
5. **Positive validation:** schema-valid and semantically valid positive fixtures for every supported class and lifecycle path.
6. **Negative execution:** execute all approved negative tests, including T01–T22, from valid baselines; preserve exact inputs, expected/actual results and verifier versions.
7. **Cross-system consistency:** execute JCS/canonicalization, digest, DAG, Crosswalk, Registry, Fork Recovery, source-traceability and compatibility validators against the exact candidate.
8. **Independent reconstruction:** independently rebuild the exact candidate archive from immutable sources/parts and reproduce all payload and archive digests.
9. **Historical preservation:** retain all historical archives, source commits, manifests, sidecars and original digests; unresolved variants remain unresolved.
10. **Independent adjudication:** review evidence completeness, authority classification, conflicts and every BLOCKED/NOT VERIFIED item.
11. **Formal Freeze:** only after prior gates and applicable Policy authority are established may the authorized actor/process create E0 for the exact identity.
12. **Genesis:** Genesis signing, Initial Anchor and Registry State Recognition remain separate later events.

Any unresolved gate means NOT READY / BLOCKED. Green CI cannot waive normative or evidence gates.

## 8. Explicit non-decisions

This task does not decide R2.2.6's formal disposition, select final Manifest architecture, settle exact fields/canonicalization/algorithm/schema version, decide whether archive attestation belongs in Genesis, define lifecycle authority, or declare any candidate ready for Freeze.

## 9. Design completion criteria

Mark DESIGN SPECIFICATION COMPLETE only when D1–D10 are specified with the four provenance labels; every proposed mandatory field has an authorization path; inventory completeness has an authoritative root; Manifest/E0/Genesis/Anchor is acyclic; schemas and digest profiles have deterministic test vectors; positive/negative oracles are unambiguous; compatibility/history rules are complete; Stage C gates are evidence-checkable; and an independent reviewer confirms that no proposal is misrepresented as an existing Policy requirement.

Even then, completion authorizes only a request for the next governance decision. It does not authorize formal candidate publication, Freeze, Genesis, Anchor, Registry establishment or implementation.
