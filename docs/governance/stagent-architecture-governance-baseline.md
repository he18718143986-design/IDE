# Stagent Architecture Governance Baseline

**Governance task:** TASK-GOV-002  
**Review and decision date:** 24 December 2026  
**Repository:** [he18718143986-design/IDE](https://github.com/he18718143986-design/IDE)  
**Repository authoring base:** c13d8cd67f15efbb2d8cedd1f7afddba4e5a4b84  
**Historical architecture review baseline:** d287a3fc13dd2eb0e9b80902c12b85775f4bbe1  
**Product decision status:** D1–D6 APPROVED  
**Target architecture status:** ADOPTED  
**Release status:** BLOCKED pending remediation and complete release acceptance

## 1. Purpose and status

This document consolidates the approved Stagent product decisions, cross-layer architectural invariants, target lifecycle, remediation workstreams and mandatory end-to-end release gate. It is the governance reference for the initial-release architecture direction.

It records an approved target, not a claim that the target has been implemented. The repository review and historical evidence identify important gaps. The existence of this document, an ADR, a task card, a test, or a container image does not establish operational readiness.

The release remains **BLOCKED** until the complete sequential multi-Part user journey has passed on a real supported Apple Silicon Mac with real Docker, persistent lifecycle records, real Git operations, independently proven execution and preview isolation, and recoverable delivery.

This document does not:
- Edit ADR-0001 through ADR-0019 or independently amend, replace, or supersede an accepted ADR. Any required ADR change must follow the separate ADR process and preserve the original decision history.
- Claim that any W1–W9 workstream has been implemented or accepted.
- Authorize source-code, schema, runtime, CI, workflow, Docker or product implementation work.
- Authorize changes outside the two files explicitly scoped by TASK-GOV-002.
- Replace the task authorization, review, PR or release-acceptance processes.

## 2. Authority, provenance and precedence

### 2.1 Historical architecture baseline attachment

The historical source is the user-provided attachment **Stagent Architecture Decision & Remediation Baseline**, reviewed on 24 December 2026.

- Attachment identity: file_00000000a00091fdbc62349478c63818
- Original size: 60,335 bytes
- SHA-256: 6c4f83d763ec8d7263f1490484ee30d471f84b1cce35ee1444a39ab7e497f422
- Historical repository review baseline recorded by that source: d287a3fc13dd2eb0e9b80902c12b85775f4bbe1
- Canonical source sections: A–F for product direction, lifecycle and invariants; F for W1–W9; G → G1 for the original 17-scenario acceptance matrix.

This attachment is the historical authority for D2 and D6, the original wording and classification of I-01–I-13, and the original G1-01–G1-17 scenario titles and required results. Its historical implementation findings remain historical evidence; they are not silently promoted to current-code findings.

### 2.2 Explicit Product Owner decisions

D1, D3, D4 and D5 were explicitly approved by the Product Owner in the 24 December 2026 conversation. These are direct Product Owner decisions, not AI recommendations awaiting approval.

- D1 — Sequential multi-Part decomposition and delivery: **APPROVED**.
- D3 — Immutable Git delivery identity and approval invalidation: **APPROVED**.
- D4 — Mandatory candidate-specific application trial: **APPROVED**.
- D5 — Human acceptance without automated checks: **APPROVED**.

D2 and D6 remain approved in the historical architecture baseline:

- D2 — Apple Silicon macOS is the only supported initial-release platform.
- D6 — Application preview must be isolated; automatic host execution is not permitted.

**Part identity mapping — technical architecture mapping, not a separate Product Owner decision:** D1 approves genuine sequential multi-Part delivery; it does not separately prescribe a schema field for Part identity. This baseline adopts `ContractStub.stub_id` as the canonical Part identity for the initial-release architecture because the existing accepted model already treats Contract as the independently approvable delivery unit (ADR-0015), and `docs/specs/project-decomposition.md` defines `ContractStub.stub_id` as the stub identifier, uses stub IDs for dependency edges, and links a signed stub to its `contract_id`. This mapping reuses the existing ProjectPlan / Milestone / ContractStub model and avoids creating a parallel Part identity or execution lifecycle. It is an architectural mapping derived from existing repository design, not a claim that the Product Owner separately approved the literal field name `stub_id`. Any later decision to introduce a distinct `part_id` must be supported by a demonstrated need and a separately reviewed ADR; it must not silently create competing identities.

The Product Owner conversation is an external decision source. No repository path, PR, commit SHA or attachment identifier is invented for it.

### 2.3 Repository document boundaries

The repository file docs/governance/decision-records.md records TASK-GOV-001 governance principles. It is not the Product Owner Decision Record for D1–D6 and must not be cited as that approval source.

Repository references in task-card metadata must identify actual repository documents only. External attachments and conversation-based Product Owner decisions remain separately attributed as external sources.

### 2.4 Governance authority hierarchy

The following authority boundaries prevent duplicate or conflicting normative sources:

1. **Product Owner Decision Records** — authoritative product decisions, approval status, rationale and superseding history.
2. **ADRs** — accepted architecture decisions and technical consequences; they must link to applicable approved product decisions and may not silently weaken them.
3. **Architecture Constitution** — system-wide invariants, responsibilities and security boundaries.
4. **Supervisor SSOT** — user-facing workflow and orchestration behavior.
5. **Runtime and component specifications** — enforceable technical contracts.
6. **Task specifications** — implementation scope, dependencies and acceptance requirements.
7. **Release Acceptance Matrix** — mandatory evidence for release authorization.

A change to an approved product decision requires a new explicit Product Owner decision. Existing ADRs must not be silently rewritten; use a new ADR or formally recorded superseding decision when an architecture decision must change.

## 3. Approved product decisions D1–D6

All six decisions are approved. This section records their governing requirements; it does not reopen them for review.

### D1 — Sequential multi-Part decomposition and delivery

**Status: APPROVED. Initial release: mandatory.**

Stagent must support genuine sequential multi-Part projects when the requirement contains independently deliverable business outcomes.

Each Part has its own stable identity, approved scope, user approval, Contract, execution attempts, verification Evidence, applicable application trial, merge transaction and confirmed delivery result. Part N+1 must not become eligible for execution until Part N has successfully merged. Part N+1 must inherit the actual confirmed merge result of Part N.

The following concepts remain distinct:

| Concept | Meaning | Architectural identity |
| --- | --- | --- |
| Module | Logical component or functional area | PAB component |
| Part | Independently deliverable unit of project work | ProjectPlan Part, identified by ContractStub.stub_id |
| Contract | Executable and independently approvable delivery agreement | Contract associated with one Part |
| Milestone | Grouping of Parts | ProjectPlan grouping |

A Part may contain multiple Modules. A Module is not a Part. A Milestone is not a substitute for a Part or Contract. Preserve ADR-0015's Contract-as-delivery-unit decision; do not introduce a second independent execution lifecycle alongside Contract.

Approved decomposition rules:

| Project classification | Required behavior |
| --- | --- |
| Tiny | Preserve the existing Fast Path without requiring ProjectPlan, subject to ADR-0019 escalation conditions. |
| Standard, with two or more independent business delivery groups | Generate at least two business feature Parts. |
| Standard, with exactly one genuinely indivisible business delivery group | One business feature Part is permitted. |
| Large | Generate at least two independently acceptable business feature Parts. |
| Large, without at least two legitimate delivery groups | Stop and request clarification or refinement; do not silently degrade to one oversized business Part. |

The planner must not equate the number of Modules with the number of Parts. Infrastructure and supporting work—including interface-first, test-foundation, knowledge-bootstrap, dependency installation and project setup—does not count toward the minimum number of business feature Parts.

The frozen Scheme must contain explicit, user-confirmed independent business delivery groups. Each group must identify a stable group identity, business outcome, associated goals and Modules where applicable, independently verifiable acceptance criteria, dependencies, traceability to the original requirement, and frozen Scheme revision and provenance.

The approved Contract hard budget is a strict execution ceiling. Model-generated estimates, confidence values or planning suggestions cannot authorize execution beyond that hard budget; an over-budget plan or execution must stop rather than self-authorize an exception. Decomposition must represent genuine independently acceptable business outcomes: artificial Part splitting by file, directory, module count, line count or other implementation-size proxy is prohibited. If legitimate business decomposition and independently acceptable outcomes cannot be demonstrated, stop planning and request clarification or refinement rather than manufacturing Parts.

The normative decomposition-size check is defined by [`docs/specs/project-decomposition.md`](../specs/project-decomposition.md) §3 D-1: each ContractStub's `size_estimate` must be within the default contract-budget thresholds of files ≤ 10, diff_lines ≤ 2,000 and minutes ≤ 30 (the `budget_limits` defaults in `src/lib/contract.schema.ts`). These `size_estimate` values are estimates; they do not themselves establish the actual Contract budget or authorize execution. The actual Contract budget is determined by `ScopePlan`. If `ScopePlan` construction finds that the Part exceeds D-1, the Daemon refuses signing and requires that stub to be decomposed again, returning `E_PLAN_STUB_TOO_LARGE`, as specified in §3. The estimate check and the actual `ScopePlan` budget check must not be conflated.

`ContractStub.stub_id` is the durable Part identity and must preserve historical lineage through Part reordering, splitting, merging, cancellation and abort. A split or merge must retain explicit lineage links to the predecessor identities; it must not silently recycle or rewrite an existing `stub_id`. Ordinary `PlanPatch` operations are restricted to `planned` stubs: a Part with `status === "signed"` or `status === "merged"` is read-only and must not be silently split, merged, removed, or otherwise reinterpreted through an ordinary PlanPatch. Such operations are discarded and return `E_PLAN_STUB_LOCKED`, consistent with [`docs/specs/project-decomposition.md`](../specs/project-decomposition.md) §4. This protection applies to the Part and its historical identity; it does not permit a patch to evade the lock by changing its representation or lineage. Part execution order is governed by explicit DAG predecessor edges in the frozen plan; array position or display order is not a dependency and cannot substitute for an explicit edge. Delivery remains strictly sequential for the initial release. If a predecessor Part is Aborted, all subsequent dependent Parts remain non-executable until the plan is explicitly replanned and reapproved with valid dependency and identity records.

Parallel execution and arbitrary dependency graphs are deferred from the initial release. Sequential delivery is not deferred.

### D2 — Initial supported environment

**Status: APPROVED. Initial release: mandatory.**

Apple Silicon macOS is the only supported initial-release platform. The supported configuration includes:

- Apple Silicon Mac and compatible macOS.
- Compatible Docker Desktop and Docker Engine.
- Supported execution Worker.
- Compatible Linux ARM64 verification image.
- Required environment variables, image configuration and permissions.
- A validated Daemon-to-Docker execution path.

Intel Mac, Windows, and other unvalidated operating systems or hardware architectures are unsupported.

The existence of an ARM64 image is not proof of Apple Silicon support. A complete end-to-end acceptance run on an actual Apple Silicon Mac with real Docker is mandatory. Missing prerequisites must produce actionable BLOCKED states. No host-execution fallback is permitted.

### D3 — Immutable Git delivery identity

**Status: APPROVED. Initial release: mandatory.**

Every Part approval binds the complete immutable delivery identity. The approval record must include:

- Project identity and requirement identity.
- Frozen Scheme identity, revision and digest.
- ProjectPlan identity, revision and digest.
- Part identity: ContractStub.stub_id.
- Contract identity and revision.
- Approved scope digest.
- Target branch name.
- Exact approved base commit SHA.
- Worker configuration digest.
- Execution configuration digest.

The `execution_configuration_digest` must be computed over, and therefore identify, the complete effective execution configuration, including at minimum: control mode; Worker adapter and version; effective permissions; network policy; verification commands; hard and effective budget limits; and runtime/image identity (including the selected image/version or immutable digest as applicable). A digest that omits any of these dimensions is not a complete execution-configuration identity. Changes to any covered value change the digest and require the applicable authorization recheck under this approved identity contract.

The checked-out branch name alone is insufficient. Branch name and base commit SHA are independent authorization dimensions. The approved base SHA remains authoritative throughout execution and verification. The merge target is the approved branch, not whichever branch happens to be checked out when a merge is requested. The system must never silently substitute a branch or commit.

#### D3.1 Branch-name-only change

When the target branch name changes but the approved base commit SHA does not:

1. The old target authorization becomes invalid.
2. The new branch target requires explicit renewed authorization.
3. Delivery identity and applicable acceptance records must be rechecked against the new target.
4. Preserve all historical records.
5. The branch-name-only change does **not**, by itself, automatically require a new execution Attempt, Candidate, verification Evidence or Preview.

Do not equate a branch-name-only change with base advancement.

#### D3.2 Base-SHA advancement

When the approved base commit SHA advances:

1. The old authorization is invalid for the new base.
2. Candidate-specific acceptance records tied to the old base cannot authorize delivery on the new base.
3. Perform a complete replay with renewed approval, a new execution Attempt, a new Candidate, new verification Evidence, a new candidate-specific Preview, and applicable new TrialDecision and HumanAcceptance records.
4. Preserve the stale historical records; never overwrite them or represent them as evidence for the replay candidate.

No old authorization, Attempt, Candidate, Evidence, Preview, TrialDecision or HumanAcceptance may be silently reused for the new base.

### D4 — Mandatory candidate-specific application trial

**Status: APPROVED. Initial release: mandatory for runnable applications.**

Every runnable application requires a real application trial before merge. The trial must identify the Project and Part, Contract and Attempt, approved base, candidate commit, candidate tree/build identity, associated Evidence, isolated Preview instance/session/environment/image/runtime, user identity, decision timestamp and explicit decision.

The Preview must show the actual candidate-specific application. A generic page, placeholder, unrelated service, stale Preview or merely reachable preview server does not satisfy the requirement. The trial and TrialDecision must persist and be bound to the exact candidate and applicable Evidence. All acceptance criteria are required by default. A criterion may be Optional only when that status was explicitly established and preserved in the user-confirmed frozen Scheme; the UI cannot independently downgrade a Required criterion. Required criteria must be explicitly reviewed, an unreviewed Required criterion is not PASS, and a rejected Required criterion prevents merge. An explicitly Optional criterion may be recorded as NOT_REVIEWED. Any candidate change invalidates the old candidate-specific trial decision.

For a genuinely inherently non-runnable deliverable, the user may explicitly choose MERGE_WITHOUT_TRYING. This is a durable, auditable exception—not a workaround for a failed or unavailable preview. The persisted exception decision must include the objective reason the deliverable is inherently non-runnable, the exact candidate identity (including candidate commit and tree/build identity), the deciding user identity, decision timestamp and explicit `MERGE_WITHOUT_TRYING` decision. The reason must describe the deliverable's intrinsic non-runnability, not infrastructure availability or a failed build; the exception remains candidate-specific and auditable.

| Situation | Required treatment |
| --- | --- |
| Deliverable is inherently non-runnable | Explicit, auditable human-approved exception |
| Docker unavailable | BLOCKED |
| Preview image unavailable | BLOCKED |
| Preview infrastructure broken | BLOCKED |
| Application build fails | Failed trial |
| Actual candidate application runs | Eligible for user trial |

Infrastructure failure must never be reclassified as an inherently non-runnable deliverable. Docker, image, preview or infrastructure failure cannot justify MERGE_WITHOUT_TRYING.

### D5 — Human acceptance without automated checks

**Status: APPROVED. Initial release: mandatory capability; conditional use.**

Projects legitimately lacking automated checks must have a durable human-acceptance route. The user reviews the actual deliverable and explicitly accepts it. The result must remain distinct from machine-verified Evidence and must communicate:

**HUMAN_ACCEPTED_NOT_MACHINE_VERIFIED**

Human acceptance is an additional acceptance mechanism, not an override mechanism.

A NO_RUNNER classification is permitted only when the project genuinely has no applicable automated runner/check foundation after the required inspection. A single missing script is not sufficient to establish NO_RUNNER. A project qualifies for the ordinary D5 path only when: (1) no applicable project-level automated verification commands are configured or discoverable; (2) no usable applicable automated runner is available; (3) no mandatory automated acceptance criterion is silently omitted; (4) the user explicitly confirms that the applicable criteria can be evaluated through human review; (5) the project does not violate the existing Large/manual-only test-foundation requirement; and (6) all mandatory security, execution-isolation, scope, budget and other machine-enforced safety gates pass. A missing test script alone does not establish NO_RUNNER.

The implementation must distinguish:

- NO_RUNNER — no configured or discoverable applicable automated checks; human acceptance may proceed subject to all mandatory gates.
- TEST_SCRIPT_MISSING — a runner exists but its test script is missing; this is not automatically NO_RUNNER.
- FAILED — a configured automated test or typecheck failed; human acceptance cannot unblock it.
- BLOCKED — verification infrastructure, Docker, required image, security or isolation prerequisites are unavailable or blocked; human acceptance cannot unblock it.
- TEST_FOUNDATION_REQUIRED — a Large project lacks the required automated test foundation; human acceptance cannot bypass it.

The existing Scheme acceptance modes retain their distinct meanings: auto requires machine verification; playtest permits explicit human review; both requires both machine verification and human review. If a criterion genuinely cannot be automated, its classification must be explicitly reviewed and confirmed by the user before the Scheme is frozen. The Supervisor or AI must not silently convert auto or both to playtest because a runner is unavailable. A Large manual-only project must establish the required test foundation first. W9 is a conditional NO_RUNNER path, not a mandatory human-acceptance step for every Part.

A HumanAcceptance record must persist a unique HumanAcceptance ID and bind the complete applicable CandidateDeliveryIdentity: Project and requirement identity; Frozen Scheme identity and revision; ProjectPlan identity and revision; Part identity (ContractStub.stub_id); Contract identity and revision; ExecutionAttempt identity; approved base branch and base SHA; candidate commit and tree digest; associated Evidence records; associated TrialDecision where applicable; user identity; acceptance timestamp; reviewed acceptance criteria and individual review results; NO_RUNNER qualification reason; the applicable Preview session identity and Preview environment identity; and explicit acknowledgement that the outcome was not machine-verified. Where a Preview/trial is applicable, the HumanAcceptance must bind the exact Preview session and environment used to review that candidate, not merely a Preview service or generic environment. It must reference the exact CandidateDeliveryIdentity and cannot authorize another Part or candidate.

D5 is an approved product requirement for an auditable human-acceptance path in eligible NO_RUNNER cases. This baseline does not itself amend or supersede ADR-0005. The existing machine-verification authority and the rule that human acceptance cannot override configured failures or safety BLOCKED conditions remain in force. If implementation reveals a direct normative conflict with ADR-0005, resolve it through a separately reviewed ADR amendment or narrowly scoped superseding ADR before implementation; preserve ADR-0005 and its historical record.

Human acceptance cannot override:
- Configured automated tests that fail.
- Configured typechecks that fail.
- Security requirements in BLOCKED state.
- Isolation requirements in BLOCKED state.
- Any other mandatory machine or safety gate.

| Condition | Human acceptance may unblock? |
| --- | --- |
| No configured automated test scripts, with NO_RUNNER eligibility established | Yes, subject to all other mandatory gates |
| No configured typecheck scripts, with NO_RUNNER eligibility established | Yes, subject to all other mandatory gates |
| Configured automated test fails | No |
| Configured typecheck fails | No |
| Security requirement BLOCKED | No |
| Isolation requirement BLOCKED | No |

### D6 — Isolated application preview

**Status: APPROVED. Initial release: mandatory.**

AI-generated application code must not execute directly on the user's host by default. The preferred initial-release solution is container-isolated application Preview.

Preview must run in an isolated environment, correspond to the exact verified candidate, represent failures honestly, and never start host execution automatically. Preview isolation and build-execution isolation require separate security definitions and evidence.

If isolated Preview cannot be delivered, the default is BLOCKED. Any future host-preview mode requires a separate explicit decision, conspicuous warning, documented threat model and separate authorization. If safe operation for non-technical users cannot be established, host Preview remains unavailable.

## 4. Canonical lifecycle and authority ownership

The ordinary-user lifecycle is:

1. Requirement — persistent, identifiable business intent.
2. Frozen Plan — immutable, versioned and approved intent.
3. Part decomposition — independently deliverable sequential Parts.
4. Part approval — Contract, exact scope and immutable Git target.
5. Isolated execution — Worker operates within approved permissions.
6. Evidence verification — persistent attempt provenance and deterministic checks.
7. Real application trial — exact candidate build and explicit user decision.
8. Merge — verified candidate delivered to the approved branch.
9. Next Part — eligible only after confirmed predecessor merge.

Authority and records:

| Stage | Authoritative data | Enforcement responsibility |
| --- | --- | --- |
| Requirement | SchemeDraftV2 and requirement identity | Scheme compiler and Daemon |
| Frozen Plan | Immutable snapshot, revision and digest | Daemon freeze transaction |
| Part decomposition | ProjectPlan, Part identities and dependencies | Planner and deterministic plan validator |
| Part approval | Contract, scope, base branch/SHA and configuration | Daemon approval route |
| Execution | ExecutionAttempt and SandboxProof | Orchestrator, Gateway and execution host |
| Evidence | EvidenceBundle and attempt provenance | Independent Evidence verifier |
| Trial | PreviewArtifact and TrialDecision | Preview service and Daemon |
| Merge | MergeTransaction and Git reference | Merger and recovery service |
| Next Part | Confirmed PartCompletion | Server-side progression function |

The User owns product decisions and explicit approvals. The Supervisor interprets requirements, plans and proposes; it has no execution authority. The Daemon is the authoritative lifecycle owner for persistent records, validation, approval, task creation, state transitions, Evidence verification, trial authorization and merge control. The browser collects intent, issues commands and displays server-confirmed state; it is not an independent lifecycle authority.

Required relationship rules:

- A Frozen Plan is the immutable representation of the user's approved intent. Raw conversation is supporting evidence, not an alternative execution source.
- A changed requirement creates a new revision and requires a new freeze.
- A Part is a deterministic projection of the frozen plan and carries stable identity, objective, scope, acceptance criteria, Module references, dependencies and expected predecessor state.
- One Part has at most one active Contract. A Contract is the executable agreement for that Part.
- Approval is a persistent authorization record, not merely a UI state change.
- Every retry creates a new immutable ExecutionAttempt.
- Evidence references its exact originating Attempt and cannot be transferred to another task, candidate or base.
- Evidence passing machine checks does not establish that the application meets the user's expectations; the exact candidate trial remains separate.
- Merge requires valid approval, Evidence, candidate identity, base identity, required trial, applicable HumanAcceptance and all security gates.
- Part completion is derived from confirmed Git state and persistent delivery records. A UI event cannot independently complete a Part.
- Next-Part eligibility is calculated server-side from confirmed dependencies. The next Part inherits the predecessor's actual merge commit.

Preserve the existing architectural foundation, including ADR-0007's authority separation, ADR-0015's Contract-as-delivery-unit model, ADR-0018's frozen intent and execution-scope authority, ADR-0019's project-level architecture baseline, existing deterministic verification and Evidence integrity, Gateway authorization and fail-closed controls, and ADR-0012's MERGED terminal-state semantics.

## 5. Architectural invariants I-01–I-13

All 13 invariants are adopted or adopted with refinement. Their IDs, original meanings and baseline classifications are preserved.

| ID | Architectural invariant | Approved classification |
| --- | --- | --- |
| I-01 | Execution requires approval of exact plan, Part, scope and configuration | Adopted with refinement |
| I-02 | Isolated execution cannot silently fall back to host | Adopted |
| I-03 | Every attempt has persistent verifiable provenance | Adopted with refinement |
| I-04 | Evidence authorizes only its exact task, candidate and base | Adopted with refinement |
| I-05 | Delivered code must exactly match verified code | Adopted |
| I-06 | UI events cannot independently complete a Part | Adopted with refinement |
| I-07 | Next Part requires confirmed predecessor merge | Adopted |
| I-08 | Trial must identify and display the actual candidate build | Adopted with refinement |
| I-09 | Reload and restart preserve progress without duplicates | Adopted |
| I-10 | Merge operations must be safely recoverable | Adopted with refinement |
| I-11 | Part state has one authoritative owner | Adopted |
| I-12 | Every blocked or terminal state has a documented, user-understandable next action, or explicitly states why no action is available | Adopted |
| I-13 | Every new requirement has its own identifiable plan and lifecycle | Adopted with refinement |

### 5.1 Authoritative records and enforcement

| Invariant | Authoritative record | Enforcement point | Violation behavior |
| --- | --- | --- | --- |
| I-01 | Approval snapshot | Contract approval route and Orchestrator | Reject execution |
| I-02 | Execution mode and SandboxProof | Execution dispatcher and container host | BLOCKED |
| I-03 | ExecutionAttempt | Attempt store and recovery | Attempt remains incomplete |
| I-04 | Evidence identity tuple | Evidence verifier and Merger | Reject stale Evidence |
| I-05 | Candidate tree and commit | Pre-merge verification | Refuse merge |
| I-06 | PartCompletion | Daemon state projection | Ignore unsupported UI completion |
| I-07 | Dependency graph and merge record | nextPart() | Refuse early execution |
| I-08 | PreviewArtifact and TrialDecision | Preview service and merge gate | Invalidate decision |
| I-09 | Idempotency and persistent state | Daemon API and startup recovery | Return existing task |
| I-10 | MergeTransaction | Merger and startup recovery | Resume or safely compensate |
| I-11 | Contract and Part identity | Central status projection | Repair inconsistent projection |
| I-12 | Block reason and allowed actions | Lifecycle state machine | Provide an actionable next step, or explicitly explain why no action is available. |
| I-13 | Requirement identity | Planner and project store | Reject accidental plan reuse |

### 5.2 Required refinements

- **I-03 is attempt provenance.** Its authoritative record is ExecutionAttempt; enforcement belongs to the Attempt Store and recovery. An incomplete or unproven attempt remains incomplete. I-03 is not the Git target identity rule.
- **I-04 and I-05 are different.** I-04 prevents Evidence reuse for another task, candidate or base. I-05 ensures that the exact code reaching the approved branch is the code that was verified. Both are required.
- **I-07 concerns actual Git history.** A nominally successful Contract state does not complete a Part. The merge commit must exist on the approved branch.
- **I-08 is stronger than Preview availability.** A reachable preview server does not prove it is serving the correct candidate. Preview identity must bind to the candidate commit or tree and display the actual candidate build.
- **I-10 does not mean blindly rolling back every interrupted merge.** If a Git commit has already been created and published, recovery completes the associated transaction and records idempotently. It must not pretend that a completed merge never happened.

## 6. Independent execution and preview security boundaries

Three security boundaries must be separately defined, enforced and proven. Evidence for one boundary cannot be represented as proof of another.

| Boundary | What it governs | Required proof and failure behavior |
| --- | --- | --- |
| Worker execution | AI Worker activity and its permitted access to the Worktree/Gateway | Independently enforce the approved execution permissions and isolation; missing proof fails closed |
| Verification execution | Test/typecheck/build commands and verification image/runtime | Independently prove the verification execution environment; missing prerequisites or proof produce BLOCKED |
| Application Preview | Running the candidate application for user trial | Separate isolated Preview runtime and Preview proof; missing Docker/image or isolation proof produces BLOCKED; no automatic host fallback |

A Worktree is not an OS-level sandbox. A containerized Worker does not prove that verification is isolated. A containerized verification runner does not prove that application Preview is isolated. Each boundary needs its own threat model, enforcement and evidence. Preview must not reuse the build-execution container identity as proof of Preview isolation. The D6 host-preview exception remains unavailable unless separately approved.

## 7. W1–W9 remediation roadmap

All workstreams are initial-release requirements as indicated below. They are implementation work, not implementation authorization.

### W1 — Supported environment and setup validation

**Priority:** P0. **Initial release:** mandatory.

Establish one supported Apple Silicon macOS configuration across Daemon startup, Worker registry, verification container runner, Docker configuration, image selection, setup diagnostics and installation documentation.

Acceptance:
1. Supported Mac passes environment readiness checks.
2. Required Docker version is available.
3. Required images are present and match expected digests.
4. Actual execution reaches the intended isolated environment.
5. Missing Docker or image returns actionable BLOCKED.
6. Unsupported hardware and operating systems fail clearly.
7. No host fallback occurs.

Preserve Gateway permissions and container fail-closed behavior.

### W2 — Server-owned task creation and approval

**Priority:** P0. **Depends on:** W1. **Initial release:** mandatory.

The server is the sole authority for starting a Part. The browser sends a stable Part identity; the server reconstructs the Contract from the authoritative frozen plan.

Acceptance: reject unknown Parts and wrong predecessor states; duplicate start returns the existing task; prevent duplicate active Contracts; preserve task identity on reload; bind approval to the exact revision and scope. Preserve ADR-0018 and ADR-0007.

### W3 — Immutable Git base identity

**Priority:** P0. **Initial release:** mandatory.

Introduce immutable branch and base-SHA binding across Contract schema, approval route, Worktree manager, Evidence generation and Merger.

Acceptance: approval stores branch and SHA; Worktree starts from approved SHA; Evidence identifies the same base; merge rejects branch substitution and base movement; replay creates new verification and approval records. Preserve Git integrity and Evidence signature checks.

### W4 — Recoverable merge operations

**Priority:** P0. **Depends on:** W3 and W5. **Initial release:** mandatory.

Make merge operations durable and restart-safe.

Acceptance: inject failure at every transaction stage; prevent unsafe partial delivery; recover a successful commit after process crash; make duplicate merge requests idempotent; never silently reverse a confirmed merge; reliably reconstruct Part completion. Preserve ADR-0012's MERGED terminal-state rule.

### W5 — Persistent execution attempts and Evidence provenance

**Priority:** P0. **Initial release:** mandatory.

Persist every execution attempt and its sandbox provenance across Orchestrator, execution host, SandboxProof, Evidence generator and recovery.

Acceptance: every attempt has immutable identity and exact candidate; SandboxProof is persistent and verifiable; Evidence identifies its originating attempt; restart between execution and verification is recoverable; unproven execution cannot produce mergeable Evidence.

### W6 — Single authoritative Part status

**Priority:** P0. **Depends on:** W2 and W5. **Initial release:** mandatory.

Establish one deterministic Part status projection.

Acceptance: approval, execution, failure, cancellation, abandonment and merge update Part state; startup recovery repairs inconsistent projections; next-Part eligibility is never derived from UI events. Preserve the existing Contract state machine.

### W7a — Planning foundations and stable Part identity

**Priority:** P0. **Initial release:** mandatory. This is the foundational portion of W7.

Establish deterministic decomposition, frozen-plan linkage/restoration, scope validation and the authoritative Part identity. The canonical Part identity is ContractStub.stub_id. W7a precedes W2, W5, W6, W8b and W9.

### W7b — Sequential lifecycle integration

**Priority:** P0. **Initial release:** mandatory. This is the final integration portion of W7.

Integrate real multi-Part planning, Contract creation, Part completion, confirmed predecessor merge progression and next-Part eligibility. W7b is the final lifecycle-integration stage; it must not be collapsed into W7a or scheduled ahead of the preceding lifecycle guarantees.

The complete W7 acceptance remains:
1. Normal production planning generates at least two Parts when appropriate.
2. Parts have independent scope and acceptance.
3. Multiple Modules can belong to one Part.
4. Part 2 depends on Part 1.
5. Part 1 approval and merge complete independently.
6. Part 2 inherits Part 1's actual merge commit.
7. Part 2 cannot start early.
8. Two separate requirements can be completed sequentially without plan contamination.

Do not handcraft multi-Part plans in the acceptance test. Preserve ADR-0015 and ADR-0019.

### W8a — Isolated Preview runtime

**Priority:** P0. **Initial release:** mandatory. This is the runtime/security half of W8.

Build the container-isolated Preview execution boundary. Acceptance: actual application starts in the isolated environment; host Preview does not start automatically; missing Docker or Preview image returns BLOCKED; Preview process is cleaned up; network and filesystem permissions are documented and tested; Preview isolation proof is recorded.

Do not reuse the build-execution container identity as proof of Preview isolation.

### W8b — Trial identity and decision persistence

**Priority:** P0. **Initial release:** mandatory. This is the candidate-specific trial half of W8.

Acceptance: trial identifies exact candidate commit/tree and Evidence; Preview shows candidate-specific content; user decision persists; changed candidate invalidates the decision; merge refuses missing or stale trial approval; non-runnable exception requires explicit confirmation.

### W9 — Human acceptance without automated scripts

**Priority:** P0. **Initial release:** conditional use for eligible NO_RUNNER projects.

Deliver the legitimate human-acceptance route. A project with no automated scripts may proceed to human review only after NO_RUNNER eligibility is established. The user reviews the actual deliverable and explicitly accepts it. Acceptance persists and references the exact candidate and applicable trial. The result remains distinct from machine PASSED. Configured failures and security BLOCKED cannot be overridden.

W9 builds a capability for the initial release; it is not a mandatory HumanAcceptance action for every Part.

## 8. Dependency graph and six-stage order

W7a and W7b are separate workstreams and must remain separate.

### 8.1 Explicit dependency edges

- W7a precedes W2, W5, W6, W8b and W9.
- W4 requires W3 and W5.
- W6 requires W2 and W5.
- W5 requires W7a, W3 and W2: **W7a + W3 + W2 → W5**.
- W8a depends on W1.
- W8b depends on W5 and W8a, and binds the candidate/Evidence identity to the isolated Preview foundation.
- W9 depends on W5 and W8b.
- W7b is the final integration stage and depends on the preceding lifecycle guarantees.

The dependency edges remain binding even when a workstream is grouped into a stage below. The six-stage grouping does not create an implicit W8a → W5 dependency: W8a is a Stage 2 Preview-runtime foundation depending on W1; W5 is Stage 3 and depends on W7a, W3 and W2; W8b is Stage 4 and requires both W5 and W8a; W9 is Stage 5 and requires W5 and W8b.

### 8.2 Six-stage sequence — preserve this order

1. **Foundation:** W1 + W3 + W7a.
2. **Server lifecycle:** W2 + W8a.
3. **Execution and evidence:** W5.
4. **Merge and candidate trial:** W4 + W8b.
5. **Authoritative Part state and human acceptance:** W6 + W9.
6. **Final lifecycle integration:** W7b.

This is the approved architectural sequencing, not an implementation authorization. The explicit dependency graph above must also be honored; stage grouping does not waive prerequisites.

## 9. Canonical end-to-end release gate

The complete ordinary-user journey must pass. The historical seven-scenario report is not a substitute for this canonical 17-scenario matrix.

### 9.1 G1 — Acceptance Matrix

The following IDs, scenario titles and required results preserve the original G → G1 matrix.

| ID | Scenario | Required result |
| --- | --- | --- |
| G1-01 | Create ordinary requirement | Persistent requirement identity |
| G1-02 | Freeze requirement | Immutable snapshot and digest |
| G1-03 | Generate multi-Part plan | At least two real sequential Parts |
| G1-04 | Start Part 1 through UI | No manually supplied hidden task data |
| G1-05 | Approve Part 1 | Exact scope and base identity recorded |
| G1-06 | Execute Part 1 | Required isolation proven |
| G1-07 | Generate Evidence | Persistent provenance and exact candidate |
| G1-08 | Preview Part 1 | Actual candidate application |
| G1-09 | Trial and human acceptance | Explicit persistent user decision |
| G1-10 | Merge Part 1 | Exact verified result on approved branch |
| G1-11 | Unlock Part 2 | Only after confirmed merge |
| G1-12 | Execute Part 2 | Includes Part 1's actual merged changes |
| G1-13 | Reload and restart | No lost state or duplicate task |
| G1-14 | Change branch or base SHA | Unsafe merge refused |
| G1-15 | Interrupt merge | Reliable recovery |
| G1-16 | Missing Docker/image/unsupported OS | Clear BLOCKED; no host fallback |
| G1-17 | No tests, failing tests and preview security | Human acceptance correctly distinguished; failures and safety blocks remain enforced |

### 9.2 Required negative subcases

These supplement the original G1 scenarios; they do not replace or rename them.

**G1-14 — branch and base identity**
- Branch-name-only change with unchanged base SHA: old target authorization is refused; explicit authorization for the new target and revalidation of delivery identity/applicable acceptance records are required. This subcase does not automatically require full replay.
- Base-SHA advancement: old authorization is refused and complete replay is required, including new Attempt, Candidate, verification Evidence, candidate-specific Preview and applicable renewed acceptance records.

**G1-15 — merge recovery**
- Inject interruption before Git ref update.
- Inject interruption after merge commit creation.
- Inject interruption after target ref update but before PartCompletion.
- Recovery is idempotent, reconstructs published delivery and never repeats or reverses a confirmed merge blindly.

**G1-16 — environment and isolation**
- Docker missing.
- Verification image missing.
- Preview image missing.
- Wrong image architecture.
- Unsupported Intel Mac.
- Unsupported Windows environment.
- Every case produces an actionable BLOCKED result and no host fallback.

**G1-17 — human acceptance and Preview security**
- No test script.
- No typecheck script.
- Automated test configured and failing.
- Typecheck configured and failing.
- Security gate BLOCKED.
- User refuses acceptance.
- Preview infrastructure unavailable.
- Preview process fails.
- Candidate changes after Preview.
- Wrong build served.
- Attempt to start host Preview automatically.

### 9.3 What each testing layer proves

| Testing layer | What it proves | What it cannot prove |
| --- | --- | --- |
| Unit tests | State transitions, identity and digest validation | Complete product integration |
| API integration | Server authority, authorization and persistence | Real user journey |
| Simulated UI | UI requests and displayed state | Real browser behavior |
| Real browser | Ordinary-user experience | Actual isolation strength |
| Real Docker | Container execution and isolation | Complete UI integration |
| Real Git | Actual branch, commit and recovery behavior | Product usability |
| Apple Silicon E2E | Supported hardware and Docker environment | Other unsupported platforms |

A green unit-test suite is not release acceptance. Linux ARM64 CI is not a substitute for macOS on Apple Silicon.

### 9.4 Release exit condition

Do not declare Stagent production-ready until the complete sequential multi-Part user journey passes on a real supported Apple Silicon Mac, with real Docker, persistent records, real Git operations, isolated Worker execution, isolated verification, isolated application Preview and recoverable delivery. All mandatory G1 scenarios and their negative subcases must pass with durable evidence.

## 10. Current evidence posture and historical findings

The historical architecture baseline recorded a Linux ARM64 Docker acceptance workflow and a real Contract execution/Evidence test. Those are meaningful execution and verification coverage, but they do not establish:

- Actual Apple Silicon Mac acceptance.
- The complete ordinary-user UI journey.
- Genuine multi-Part planning and sequential progression.
- Real application Preview isolation.
- Immutable Git base identity across the complete lifecycle.
- Recoverable merge behavior.
- Human acceptance for eligible no-runner projects.

The historical report also identified conflicts involving decomposition, Git target identity, preview behavior, manual confirmation, security boundaries and platform acceptance. Those findings remain attributed to their historical review baseline. The latest repository state must be inspected before making any claim about current implementation.

**Current governance disposition:** Product direction approved; target architecture adopted; implementation completeness not demonstrated; release BLOCKED.

## 10.1 Known specification conflicts and separately scoped governance follow-ups

The target architecture above does not silently rewrite existing specifications. The following conflicts were verified against the current repository specification sources used for this review. They remain open until the relevant specification-alignment task is separately authorized, implemented as documentation, independently reviewed, and merged.

### D2 — Initial platform support matrix conflict

**Current source:** `docs/specs/system-architecture.md` §0.3, “v0.1 功能边界与支持矩阵”.

The current matrix lists macOS Darwin arm64/x64 and Linux Ubuntu x64 as Tier 1, and Windows 11 x64 as Tier 2 compatibility support. This is broader than the approved D2 initial-release support decision: Apple Silicon macOS only.

**Required follow-up:** Prepare a separate governance/specification-alignment task to revise the support matrix and related platform wording so it distinguishes:
- the only initially supported and release-validated platform: Apple Silicon macOS;
- platforms or architectures that may remain technically compatible but are not supported for the initial release;
- unsupported or unvalidated environments, which must fail with actionable BLOCKED behavior and no host-execution fallback.

Do not delete unrelated compatibility code or claim support based solely on an image architecture. Real Apple Silicon macOS plus Docker end-to-end acceptance remains mandatory.

**Status:** Conflict recorded; follow-up task proposed but **NOT REGISTERED / NOT AUTHORIZED**. Candidate document scope includes `docs/specs/system-architecture.md` §0.3 and only directly related platform/setup references identified during that separately authorized task.

### D6 — Application Preview isolation conflict

**Current source:** `docs/specs/verification-strategy.md` §7, “真实预览（V4 的前提，TASK-L.5）”.

The current specification starts the Worktree application using `daemon/worker/cli-host/process-host.ts::spawnManaged` in the host process environment. That is a host-based preview execution path, not the approved isolated application-preview boundary.

**Required follow-up:** Prepare a separate governance/specification-alignment task to define the Preview boundary independently from Worker execution and verification. At minimum, align the applicable Preview requirements with D6: isolated runtime, candidate-specific Preview identity, no automatic host execution, fail-closed behavior when isolation is unavailable, and explicit proof of the Preview environment. Identify any consequential Supervisor and Runtime/Safety references during that task; do not silently rewrite them here.

W8a (isolated Preview runtime) and W8b (candidate-specific trial identity and decision persistence) remain implementation workstreams. This documentation follow-up defines the normative specification and does not implement either workstream.

**Status:** Conflict recorded; follow-up task proposed but **NOT REGISTERED / NOT AUTHORIZED**. Candidate document scope begins with `docs/specs/verification-strategy.md` §7 and the directly governing Preview instructions in Supervisor / Runtime-Safety specifications, subject to exact source verification when the follow-up task is registered.

These D2 and D6 specification-alignment follow-ups are outside TASK-GOV-002's two-file writable scope. They must receive separate task identities, exact writable paths, acceptance criteria and explicit authorization. Until the conflicting specifications are formally aligned and the corresponding runtime acceptance passes, the release remains BLOCKED.

## 11. Governance and authorization safeguards

- TASK-GOV-001 remains COMPLETED and historical. Preserve PR #776, PR #777 and P-563.
- TASK-GOV-002 is a separate governance/documentation task; it does not duplicate or rewrite TASK-GOV-001.
- This baseline does not itself grant implementation authority.
- Registration, documentation construction, independent documentation review, PR creation, PR approval, PR merge and W1–W9 implementation are distinct operations. Each requires the applicable explicit authorization.
- W1–W9 remain remediation workstreams, not authorized implementation work.
- No task registration, architecture approval, design status, test existence or document existence may be represented as runtime capability or release acceptance.
- Preserve ADR-0001 through ADR-0019, historical acceptance records and commit-bound snapshots. Do not rewrite historical snapshots to appear current.
- Every blocked or terminal state must have a documented, user-understandable next action, or explicitly state why no action is available; it must not be made green by changing its label.

## 12. Scope and change control

TASK-GOV-002's authorized governance-documentation scope is limited to exactly these two paths:

1. `docs/governance/stagent-architecture-governance-baseline.md` — the target architecture and governance baseline.
2. `docs/governance/README.md` — the navigation entry for that baseline.

The original `scope.writable_paths` in the TASK-GOV-002 task card must remain exactly these two paths. This PR also carries separately authorized work, which must not be represented as an expansion of TASK-GOV-002:

| PR file(s) | Separate scope and authority | Boundary |
| --- | --- | --- |
| `docs/specs/development-tasks-active.md`, `docs/specs/development-tasks-index.md`, `docs/specs/development-tasks.md` | Product-owner-authorized TASK-GOV-002 / PR #801 status, scope and authorization-record synchronization in the current closeout instruction | Administrative task-record synchronization only; does not add these paths to TASK-GOV-002's `writable_paths` or alter its acceptance scope. |
| `scripts/docs-check/checks.ts`, `tests/unit/docs-check.test.ts` | Separate previously requested PR #801 Docs Check CI correction | The task-ID parser compatibility fix and its regression test are not TASK-GOV-002 governance-document deliverables. They must be reviewed as a separate CI-fix scope within this PR. |

No other repository path is in scope for TASK-GOV-002 documentation construction. D2 and D6 specification-alignment work described in §10.1 is proposed follow-up work only; it is not included in this PR and has not been registered or authorized. Any further expansion requires separate explicit authorization. Subsequent changes to specifications, ADRs, task cards beyond the expressly authorized status synchronization, source code, schemas, runtime, CI/workflows beyond the separately authorized Docs Check correction, Docker workloads or release evidence must be separately scoped and authorized.
