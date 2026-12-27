# Candidate R2.2.3 — Policy Conformance Negative Test Specification

**Policy:** `1.1.0`  **Candidate:** `R2.2.3`  **Document/Predicate Schema:** `2/2`
**Total:** 185 unique cases. All cases must execute and pass their stated rejection assertion as part of the Candidate R2.2.3 conformance gate.

| Test ID | Category | Mutation | Expected |
|---|---|---|---|
| `NEG-EDGE-001` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> S from the DAG dependency map. | REJECT |
| `NEG-EDGE-002` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> ACCTV from the DAG dependency map. | REJECT |
| `NEG-EDGE-003` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> ACCTV from the DAG dependency map. | REJECT |
| `NEG-EDGE-004` | REQUIRED_EDGE_REMOVAL | Remove exactly edge IDV -> KEYBIND from the DAG dependency map. | REJECT |
| `NEG-EDGE-005` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> E0 from the DAG dependency map. | REJECT |
| `NEG-EDGE-006` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> E0 from the DAG dependency map. | REJECT |
| `NEG-EDGE-007` | REQUIRED_EDGE_REMOVAL | Remove exactly edge IDV -> E0 from the DAG dependency map. | REJECT |
| `NEG-EDGE-008` | REQUIRED_EDGE_REMOVAL | Remove exactly edge ACCTV -> E0 from the DAG dependency map. | REJECT |
| `NEG-EDGE-009` | REQUIRED_EDGE_REMOVAL | Remove exactly edge KEYBIND -> E0 from the DAG dependency map. | REJECT |
| `NEG-EDGE-010` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> D from the DAG dependency map. | REJECT |
| `NEG-EDGE-011` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> D from the DAG dependency map. | REJECT |
| `NEG-EDGE-012` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E0 -> D from the DAG dependency map. | REJECT |
| `NEG-EDGE-013` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> SIG from the DAG dependency map. | REJECT |
| `NEG-EDGE-014` | REQUIRED_EDGE_REMOVAL | Remove exactly edge KEYBIND -> SIG from the DAG dependency map. | REJECT |
| `NEG-EDGE-015` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> WITNESS from the DAG dependency map. | REJECT |
| `NEG-EDGE-016` | REQUIRED_EDGE_REMOVAL | Remove exactly edge SIG -> WITNESS from the DAG dependency map. | REJECT |
| `NEG-EDGE-017` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> E1 from the DAG dependency map. | REJECT |
| `NEG-EDGE-018` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> E1 from the DAG dependency map. | REJECT |
| `NEG-EDGE-019` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E0 -> E1 from the DAG dependency map. | REJECT |
| `NEG-EDGE-020` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> E1 from the DAG dependency map. | REJECT |
| `NEG-EDGE-021` | REQUIRED_EDGE_REMOVAL | Remove exactly edge SIG -> E1 from the DAG dependency map. | REJECT |
| `NEG-EDGE-022` | REQUIRED_EDGE_REMOVAL | Remove exactly edge WITNESS -> E1 from the DAG dependency map. | REJECT |
| `NEG-EDGE-023` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> IA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-024` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> IA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-025` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E0 -> IA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-026` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> IA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-027` | REQUIRED_EDGE_REMOVAL | Remove exactly edge SIG -> IA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-028` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E1 -> IA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-029` | REQUIRED_EDGE_REMOVAL | Remove exactly edge IA_PAYLOAD -> IA_RECEIPT_VERIFIED from the DAG dependency map. | REJECT |
| `NEG-EDGE-030` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-031` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-032` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E0 -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-033` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-034` | REQUIRED_EDGE_REMOVAL | Remove exactly edge SIG -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-035` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E1 -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-036` | REQUIRED_EDGE_REMOVAL | Remove exactly edge IA_RECEIPT_VERIFIED -> BPR_PRE20 from the DAG dependency map. | REJECT |
| `NEG-EDGE-037` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-038` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-039` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E0 -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-040` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-041` | REQUIRED_EDGE_REMOVAL | Remove exactly edge SIG -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-042` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E1 -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-043` | REQUIRED_EDGE_REMOVAL | Remove exactly edge IA_RECEIPT_VERIFIED -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-044` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BPR_PRE20 -> T from the DAG dependency map. | REJECT |
| `NEG-EDGE-045` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BPR_PRE20 -> BP20_RESULT from the DAG dependency map. | REJECT |
| `NEG-EDGE-046` | REQUIRED_EDGE_REMOVAL | Remove exactly edge T -> BP20_RESULT from the DAG dependency map. | REJECT |
| `NEG-EDGE-047` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BPR_PRE20 -> BPR_FINAL from the DAG dependency map. | REJECT |
| `NEG-EDGE-048` | REQUIRED_EDGE_REMOVAL | Remove exactly edge T -> BPR_FINAL from the DAG dependency map. | REJECT |
| `NEG-EDGE-049` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BP20_RESULT -> BPR_FINAL from the DAG dependency map. | REJECT |
| `NEG-EDGE-050` | REQUIRED_EDGE_REMOVAL | Remove exactly edge P -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-051` | REQUIRED_EDGE_REMOVAL | Remove exactly edge S -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-052` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E0 -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-053` | REQUIRED_EDGE_REMOVAL | Remove exactly edge D -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-054` | REQUIRED_EDGE_REMOVAL | Remove exactly edge SIG -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-055` | REQUIRED_EDGE_REMOVAL | Remove exactly edge E1 -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-056` | REQUIRED_EDGE_REMOVAL | Remove exactly edge IA_RECEIPT_VERIFIED -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-057` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BPR_PRE20 -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-058` | REQUIRED_EDGE_REMOVAL | Remove exactly edge T -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-059` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BP20_RESULT -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-060` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BPR_FINAL -> FA_PAYLOAD from the DAG dependency map. | REJECT |
| `NEG-EDGE-061` | REQUIRED_EDGE_REMOVAL | Remove exactly edge FA_PAYLOAD -> FA_RECEIPT_VERIFIED from the DAG dependency map. | REJECT |
| `NEG-EDGE-062` | REQUIRED_EDGE_REMOVAL | Remove exactly edge FA_RECEIPT_VERIFIED -> STATE_RECOGNITION from the DAG dependency map. | REJECT |
| `NEG-EDGE-063` | REQUIRED_EDGE_REMOVAL | Remove exactly edge BPR_FINAL -> STATE_RECOGNITION from the DAG dependency map. | REJECT |
| `NEG-EDGE-064` | REQUIRED_EDGE_REMOVAL | Remove exactly edge T -> STATE_RECOGNITION from the DAG dependency map. | REJECT |
| `NEG-FORBIDDEN-001` | FORBIDDEN | Insert forbidden edge BPR_FINAL -> T | REJECT |
| `NEG-FORBIDDEN-002` | FORBIDDEN | Insert forbidden edge FA_RECEIPT_VERIFIED -> FA_PAYLOAD | REJECT |
| `NEG-FORBIDDEN-003` | FORBIDDEN | Insert forbidden edge STATE_RECOGNITION -> FA_PAYLOAD | REJECT |
| `NEG-GRAPH-001` | GRAPH | Remove one required node or add an unknown node | REJECT |
| `NEG-GRAPH-002` | GRAPH | Add an unexpected direct edge | REJECT |
| `NEG-GRAPH-003` | GRAPH | Reverse ACCTV -> E0 into E0 -> ACCTV | REJECT |
| `NEG-GRAPH-004` | GRAPH | Duplicate a node or dependency | REJECT |
| `NEG-GRAPH-005` | GRAPH | Insert self-edge or a directed cycle | REJECT |
| `NEG-GRAPH-006` | GRAPH | Duplicate a JSON object key | REJECT |
| `NEG-VERSION-001` | VERSION | Pair Policy 1.1.0 with Document Schema 1 / Predicate Schema 2 | REJECT |
| `NEG-VERSION-002` | VERSION | Pair Policy 1.1.0 with Document Schema 2 / Predicate Schema 1 | REJECT |
| `NEG-VERSION-003` | VERSION | Pair Policy 1.0.0 with Document Schema 2 / Predicate Schema 2 | REJECT |
| `NEG-VERSION-004` | VERSION | Supply unknown policy or schema version | REJECT |
| `NEG-POLICY-001` | POLICY | Add mutable policy_status into immutable Policy JSON | REJECT |
| `NEG-POLICY-002` | POLICY | Change one policy field without recomputing digest | REJECT |
| `NEG-POLICY-003` | POLICY | Change canonical JSON but leave readable JSON unchanged | REJECT |
| `NEG-POLICY-004` | POLICY | Replace preserved v1.0.0 source file in place | REJECT |
| `NEG-CHALLENGE-001` | CHALLENGE | Use integer instead of string for github_numeric_user_id | REJECT |
| `NEG-CHALLENGE-002` | CHALLENGE | Use leading zero, plus sign, whitespace or non-ASCII digit in github_numeric_user_id | REJECT |
| `NEG-CHALLENGE-003` | CHALLENGE | Use uppercase or non-hex or 63/65-character policy_digest | REJECT |
| `NEG-CHALLENGE-004` | CHALLENGE | Use uppercase or non-hex or 63/65-character scope_manifest_digest | REJECT |
| `NEG-CHALLENGE-005` | CHALLENGE | Use nonce which is not unpadded base64url | REJECT |
| `NEG-CHALLENGE-006` | CHALLENGE | Use nonce decoding to fewer or more than 32 bytes | REJECT |
| `NEG-CHALLENGE-007` | CHALLENGE | Add a sixth field such as declaration_digest to challenge payload | REJECT |
| `NEG-CHALLENGE-008` | CHALLENGE | Omit one required challenge payload field | REJECT |
| `NEG-CHALLENGE-009` | CHALLENGE | Bind challenge to D_digest or E0_digest | REJECT |
| `NEG-CHALLENGE-010` | CHALLENGE | Replay a CONSUMED challenge | REJECT |
| `NEG-CHALLENGE-011` | CHALLENGE | Submit an expired challenge | REJECT |
| `NEG-CHALLENGE-012` | CHALLENGE | Reissue challenge but leave previous challenge ISSUED | REJECT |
| `NEG-CHALLENGE-013` | CHALLENGE | Reuse nonce or challenge_id after reissue | REJECT |
| `NEG-CHALLENGE-014` | CHALLENGE | GitHub authenticated actor numeric ID differs from claimed numeric ID | REJECT |
| `NEG-CHALLENGE-015` | CHALLENGE | Policy or Scope digest changes after challenge issuance | REJECT |
| `NEG-E0-001` | E0 | Create E0 before ACCTV result is available | REJECT |
| `NEG-E0-002` | E0 | Create E0 before KEYBIND exists | REJECT |
| `NEG-E0-003` | E0 | Add D, SIG or WITNESS to E0 | REJECT |
| `NEG-E0-004` | E0 | Add Initial Anchor payload or receipt to E0 | REJECT |
| `NEG-E0-005` | E0 | E0 contains a different claim_id or policy/scope digest than its components | REJECT |
| `NEG-E1-001` | E1 | Add IA_PAYLOAD to E1 | REJECT |
| `NEG-E1-002` | E1 | Add Initial Anchor receipt or receipt digest to E1 | REJECT |
| `NEG-E1-003` | E1 | Add timestamp/inclusion proof/IA_RECEIPT_VERIFIED to E1 | REJECT |
| `NEG-E1-004` | E1 | Freeze E1 before Witness attestation or conflict disclosure exists | REJECT |
| `NEG-E1-005` | E1 | Freeze E1 after it has been anchored or mutate E1 after IA payload creation | Require new E1 version, new payload and new anchor. |
| `NEG-BP18-001` | BP18 | Omit Policy Registry source class | BP-18 is INCONCLUSIVE, not PASS. |
| `NEG-BP18-002` | BP18 | Omit identity/credential status source class | BP-18 is INCONCLUSIVE, not PASS. |
| `NEG-BP18-003` | BP18 | Omit GitHub account security source class | BP-18 is INCONCLUSIVE, not PASS. |
| `NEG-BP18-004` | BP18 | Omit anchor provider status source class | BP-18 is INCONCLUSIVE, not PASS. |
| `NEG-BP18-005` | BP18 | Omit signed dispute/challenge channel source class | BP-18 is INCONCLUSIVE, not PASS. |
| `NEG-BP18-006` | BP18 | Set freshness limit after receiving the source response | REJECT |
| `NEG-BP18-007` | BP18 | Provide query_at but no source_as_of timestamp | INCONCLUSIVE, not PASS. |
| `NEG-BP18-008` | BP18 | Provide source identity but no trust basis, query scope or coverage | INCONCLUSIVE, not PASS. |
| `NEG-BP18-009` | BP18 | Provide unsigned response or no response digest/proof | INCONCLUSIVE, not PASS. |
| `NEG-BP18-010` | BP18 | Policy Registry source is older than 15 minutes | STALE; BP-18 not PASS. |
| `NEG-BP18-011` | BP18 | Identity/key status source is older than 15 minutes | STALE; BP-18 not PASS. |
| `NEG-BP18-012` | BP18 | GitHub account/security source is older than 5 minutes | STALE; BP-18 not PASS. |
| `NEG-BP18-013` | BP18 | Anchor provider status source is older than 15 minutes | STALE; BP-18 not PASS. |
| `NEG-BP18-014` | BP18 | Signed dispute/challenge source is older than 15 minutes | STALE; BP-18 not PASS. |
| `NEG-BP18-015` | BP18 | Source query scope does not cover the claim/project/credential in question | REJECT |
| `NEG-BP18-016` | BP18 | A source reports a root-level dispute, revocation or compromise | Block/suspend the root. |
| `NEG-BP18-017` | BP18 | A source reports a localized resource rights dispute | Exclude/suspend only the resource and affected operations. |
| `NEG-REGISTRY-001` | REGISTRY | Reuse a stream_id for another (project_id, governance_domain_id, policy_id) stream key | REJECT |
| `NEG-REGISTRY-002` | REGISTRY | Record sequence 3 after sequence 1 without sequence 2 | REJECT |
| `NEG-REGISTRY-003` | REGISTRY | Record two events with same event_id or sequence | REJECT |
| `NEG-REGISTRY-004` | REGISTRY | previous_event_digest does not match prior stream head | REJECT |
| `NEG-REGISTRY-005` | REGISTRY | Two events extend the same stream predecessor | Mark FORKED; freeze authority-changing transitions. |
| `NEG-REGISTRY-006` | REGISTRY | Registry writer omits identity, credential or write_authorization_ref | REJECT |
| `NEG-REGISTRY-007` | REGISTRY | Registry writer attempts to appoint founder, select model or waive predicate | REJECT |
| `NEG-REGISTRY-008` | REGISTRY | POLICY_ACTIVATED event lacks signed declaration, BPR_FINAL or Final Anchor verification refs | REJECT |
| `NEG-REGISTRY-009` | REGISTRY | Fork recovery silently selects one tip without preserving competitors and evidence | REJECT |
| `NEG-REGISTRY-010` | REGISTRY | Pre-establishment fork has competing constitutive claims with no unique cryptographic reconstruction | Require new Genesis claim or Model A; remain blocked. |
| `NEG-REGISTRY-011` | REGISTRY | Post-establishment fork is resolved by a disputed current authority | Remain suspended; reject recovery. |
| `NEG-REGISTRY-012` | REGISTRY | Edit or delete a prior Registry event instead of appending a correction | REJECT |
| `NEG-BP20-001` | BP20 | BPR_PRE20 contains BP-20 or BP20_RESULT | REJECT |
| `NEG-BP20-002` | BP20 | BPR_PRE20 omits any of BP-01 through BP-19 | REJECT |
| `NEG-BP20-003` | BP20 | Terminal Intent T omits BPR_PRE20 digest | REJECT |
| `NEG-BP20-004` | BP20 | T references BPR_FINAL, BP20_RESULT or Final Anchor receipt | REJECT |
| `NEG-BP20-005` | BP20 | T target_state differs from AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION | REJECT |
| `NEG-BP20-006` | BP20 | T omits preallocated Final Anchor request ID | REJECT |
| `NEG-BP20-007` | BP20 | BP20_RESULT contains a third direct dependency besides BPR_PRE20 and T | REJECT |
| `NEG-BP20-008` | BP20 | BPR_FINAL omits BP20_RESULT or any BP-01 through BP-20 | REJECT |
| `NEG-BP20-009` | BP20 | BPR_FINAL contains duplicate or mixed-claim predicate results | REJECT |
| `NEG-ANCHOR-001` | ANCHOR | Initial Anchor payload contains its own receipt, timestamp or inclusion proof | REJECT |
| `NEG-ANCHOR-002` | ANCHOR | Final Anchor payload contains its own receipt or State Recognition Event | REJECT |
| `NEG-ANCHOR-003` | ANCHOR | Final Anchor receipt digest differs from expected payload digest | REJECT |
| `NEG-ANCHOR-004` | ANCHOR | State Recognition occurs before FA_RECEIPT_VERIFIED | REJECT |
| `NEG-ANCHOR-005` | ANCHOR | State Recognition references different BPR_FINAL or T than the final payload | REJECT |
| `NEG-ANCHOR-006` | ANCHOR | authority_effective_at differs from authenticated Final Anchor receipt timestamp | REJECT |
| `NEG-ANCHOR-007` | ANCHOR | recognized_at precedes receipt verification time | REJECT |
| `NEG-ANCHOR-008` | ANCHOR | Final Anchor provider is controlled solely by the source repository administrator | REJECT |
| `NEG-CHALLENGE-016` | CHALLENGE_LIFECYCLE | Include a mutable status property directly in the immutable Challenge record | REJECT |
| `NEG-CHALLENGE-017` | CHALLENGE_LIFECYCLE | Omit nonce_generation_attestation_ref from the Challenge record | REJECT |
| `NEG-CHALLENGE-018` | CHALLENGE_LIFECYCLE | Create CHALLENGE_REISSUED without naming all invalidated challenges, replacement challenge and atomic operation ID | REJECT |
| `NEG-CHALLENGE-019` | CHALLENGE_LIFECYCLE | Create CHALLENGE_CONSUMED without a verified authenticated GitHub event reference | REJECT |
| `NEG-CHALLENGE-020` | CHALLENGE_LIFECYCLE | Append a lifecycle event without event signature or previous-event digest continuity | REJECT |
| `NEG-BPR-001` | BPR | BPR_PRE20 has aggregate_status PASS but one BP result FAIL | Reject |
| `NEG-BPR-002` | BPR | BPR_PRE20 has aggregate_status PASS but one BP result INCONCLUSIVE | Reject |
| `NEG-BPR-003` | BPR | BPR_FINAL has aggregate_status PASS but one BP result FAIL | Reject |
| `NEG-BPR-004` | BPR | BPR_FINAL has aggregate_status PASS but one BP result INCONCLUSIVE | Reject |
| `NEG-BPR-005` | BPR | One predicate claim_binding policy_digest differs from BPR root policy_digest | Reject |
| `NEG-ANCHOR-009` | ANCHOR | Anchor receipt verification omits independent_retrieval | Reject |
| `NEG-ANCHOR-010` | ANCHOR | Anchor receipt verification omits retrieval_channel_ref | Reject |
| `NEG-REGISTRY-013` | REGISTRY | POLICY_ACTIVATED omits SIGNED_GENESIS_DECLARATION source reference | Reject |
| `NEG-REGISTRY-014` | REGISTRY | POLICY_ACTIVATED omits BPR_FINAL source reference | Reject |
| `NEG-REGISTRY-015` | REGISTRY | POLICY_ACTIVATED omits FINAL_ANCHOR_RECEIPT_VERIFICATION_EVENT source reference | Reject |
| `NEG-REGISTRY-016` | REGISTRY | POLICY_ADOPTION_RECORDED omits signed Genesis Declaration reference | Reject |
| `NEG-REGISTRY-017` | REGISTRY | stream_sequence 2 has previous_event_digest null | Reject |
| `NEG-REGISTRY-018` | REGISTRY | stream_sequence 1 has non-null previous_event_digest | Reject |
| `NEG-REGISTRY-019` | REGISTRY | POLICY_ACTIVATED source_instrument_refs contain only CANDIDATE_POLICY_FILE | Reject |

## R2.2.3 — Schema-valid single-point mutation additions

The following cases start from a positive instance that is first validated against the actual Schema 2, then apply one targeted mutation only. Placeholder and forbidden-reference cases additionally invoke the semantic Terminal Intent validator.

| Test ID | Category | Mutation | Expected | Assertion |
|---|---|---|---|---|
| `NEG-BP20-010` | BP20 | Terminal Intent omits required contains_placeholders assertion | REJECT | Start from a Schema-valid positive Terminal Intent; remove only contains_placeholders and require Schema rejection. |
| `NEG-BP20-011` | BP20 | Terminal Intent sets contains_placeholders true | REJECT | Start from a Schema-valid positive Terminal Intent; change only contains_placeholders to true and require Schema rejection. |
| `NEG-BP20-012` | BP20 | Terminal Intent contains an unresolved placeholder in an allowed reference value | REJECT | Start from a Schema-valid and semantically valid Terminal Intent; change only one artifact_id to PENDING and require semantic validator rejection. |
| `NEG-BP20-013` | BP20 | Terminal Intent omits required prohibited_refs declaration | REJECT | Start from a Schema-valid positive Terminal Intent; remove only prohibited_refs and require Schema rejection. |
| `NEG-BP20-014` | BP20 | Terminal Intent omits required scope_review_result_ref | REJECT | Start from a Schema-valid positive Terminal Intent; remove only scope_review_result_ref and require Schema rejection. |
| `NEG-BP20-015` | BP20 | Terminal Intent omits required included_predicate_range | REJECT | Start from a Schema-valid positive Terminal Intent; remove only included_predicate_range and require Schema rejection. |
| `NEG-BP20-016` | BP20 | Terminal Intent hides BPR_FINAL as an artifact reference under an otherwise permitted field | REJECT | Start from a Schema-valid positive Terminal Intent; change only scope_review_result_ref.artifact_type to BPR_FINAL and require semantic validator rejection. |
| `NEG-REGISTRY-020` | REGISTRY | Fork Recovery omits required no_silent_tip_selection | REJECT | Start from a Schema-valid positive Fork Recovery record; remove only no_silent_tip_selection and require Schema rejection. |
| `NEG-REGISTRY-021` | REGISTRY | Fork Recovery declares no_silent_tip_selection false | REJECT | Start from a Schema-valid positive Fork Recovery record; change only no_silent_tip_selection to false and require Schema rejection. |
| `NEG-REGISTRY-022` | REGISTRY | Fork Recovery omits required history_rewritten | REJECT | Start from a Schema-valid positive Fork Recovery record; remove only history_rewritten and require Schema rejection. |
| `NEG-REGISTRY-023` | REGISTRY | Fork Recovery declares history_rewritten true | REJECT | Start from a Schema-valid positive Fork Recovery record; change only history_rewritten to true and require Schema rejection. |
| `NEG-REGISTRY-024` | REGISTRY | Fork Recovery repeats a competing tip digest | REJECT | Start from a Schema-valid positive Fork Recovery record; change only the second competing tip digest to the first and require semantic validator rejection. |
| `NEG-REGISTRY-025` | REGISTRY | Registry Snapshot omits required authority_source false assertion | REJECT | Start from a Schema-valid positive Registry Snapshot; remove only authority_source and require Schema rejection. |
| `NEG-REGISTRY-026` | REGISTRY | Registry Snapshot claims authority_source true | REJECT | Start from a Schema-valid positive Registry Snapshot; change only authority_source to true and require Schema rejection. |
