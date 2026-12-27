# P0-E — Post-Freeze Amendment and Governance Evolution

**Initial status:** NOT VERIFIED  
**Final adjudication:** Pending  
**Dependencies:** P0-A (identity continuity), P0-C (authority), P0-D (Genesis baseline)

## 1. Controlling question

After a normative candidate is frozen and adopted, can R-7 evolve through valid, authorized, and verifiable amendments, supersession, correction, and recovery while preserving the historical record and exact basis of prior Genesis/adoption decisions?

## 2. Required lifecycle checks

- Amendment authority and eligibility.
- Version increment and immutable successor identity.
- Explicit predecessor/successor links and supersession semantics.
- Whether a change affects Policy, Schemas, Crosswalk, Registry, Fork Recovery, DAG, or only non-normative packaging/evidence.
- Canonicalization and digest regeneration rules.
- Revalidation of dependent schemas, mappings, records, DAG edges, Registry events, fork modes, and source locks.
- Treatment of defects discovered after Freeze but before Genesis signature.
- Treatment of defects discovered after Genesis signature or Trust Root establishment.
- Revocation, rollback, emergency correction, and recovery authority.
- Append-only Registry/event history, external Anchor receipts, Witness attestations, and signature preservation.
- Fork recovery and competing candidate histories.
- How a verifier determines the currently effective normative version without rewriting old history.

## 3. Required source checks

- Exact amendment and supersession clauses.
- State model and allowed/forbidden DAG transitions.
- Registry append-only, sequence, digest, and recovery contracts.
- Fork Recovery modes and mode-specific evidence.
- Genesis/Trust Root version references and activation gates.
- Rules for historical candidate retention and immutable archive replacement.
- Normative distinction between metadata correction, candidate correction, and adoption of a successor.

## 4. Inherited lead from Issue #810 — not adjudicated

Issue #810 describes amendment/supersession requirements and records that historical candidates must not be rewritten. It also reports unresolved upstream candidate identity and Freeze questions. Independently inspect whether the post-freeze evolution path is complete; do not assume a generic amendment clause supplies all operational authority and evidence.

## 5. Required adjudication

Determine whether every post-freeze change has valid authority, immutable successor identity, a verifiable transition record, and a preservation/recovery rule for prior signed or anchored states. Identify any gap that could make the effective normative baseline ambiguous or allow history to be silently rewritten.

## 6. Decision record

- Normative sources and exact refs: Pending
- Lifecycle transition map: Pending
- Counter-interpretation: Pending
- Reproducible evidence: Pending
- **Adjudication:** NOT VERIFIED
- Historical integrity and current-effective-version conclusion: Pending


## 7. Independent source adjudication — 2026-12-27

**Final result: BLOCKED for complete normative/verifiable closure. Specified controls PASS in part; operational events NOT VERIFIED.**

The Policy does define significant safeguards:
- Before establishment, material correction requires a new package version, new signature and new Initial Genesis Anchor; prior attempts remain historical.
- After establishment, changes require an explicit decision by the current established authority within scope, a new Policy version/digest, supersession record, independent verification and applicable external anchoring.
- No in-place mutation or retroactive loosening of failed predicates.
- Registry history is append-only, digest-chained, signed and externally checkpointed; the writer is a recorder, not governance authority.
- Registry event Schema conditionals require typed references for suspension, revocation and supersession events.
- Fork Recovery has three mode-specific paths: unique cryptographic reconstruction, new Genesis required, and authorized post-establishment supersession. Its Schema requires mode-specific evidence, authority phase, independent verifier signature, no silent tip selection, `history_rewritten: false`, and external checkpoint.

Material gaps remain:
1. No dedicated Schema is present for signed supersession, revocation or suspension instruments, or the revocation/succession plan referenced by Genesis. `revocation_succession_ref` is only a generic artifact reference. Registry event Schema checks artifact_type but not the referenced instrument's internal predecessor/successor Policy IDs, versions, digests, authority decision, scope, effective time or signature-verification structure.
2. Current Registry event/snapshot Schemas enumerate Policy versions 1.0.0 and 1.1.0 and Schema versions 1 and 2. The amendment clause requires a new version/digest but does not define a cross-version migration/handoff contract for representing and verifying a successor Policy in the Registry.
3. The bootstrap DAG covers the initial Genesis path but contains no amendment, revocation, suspension, supersession or post-establishment recovery lifecycle nodes/transitions. These exist in Registry prose/events and Fork Recovery, but are not integrated into a complete successor-lifecycle graph.
4. No live Registry genesis chain, signed supersession instrument, external checkpoint receipt or actual recovery event has been produced.

The strongest counter-reading is that generic typed references plus future successor Schemas are sufficient. The current candidate, however, does not define the referenced instrument structures or the required cross-version handoff. A named artifact_type alone does not make its content independently verifiable.

The strong append-only, no-history-rewrite, authority-separation and mode-specific recovery controls must be preserved. This review does not create or authorize the missing contracts.
