# Project Continuity Baseline

> Document ID: TASK-GOV-001
> Status: DRAFT
> Type: Project Governance / Context Continuity
> Prepared: 2026-12-20
> Repository: he18718143986-design/IDE
> Baseline Branch: main
> Baseline Commit: e6766e497d8ca3c8f438f35111f807fc5aad8ab6

## 1. Purpose

Preserve durable project context for future engineering,
review, verification, and governance sessions.

Prevent:
- Loss of important project constraints.
- Confusion between historical and current evidence.
- Confusion between design approval and implementation authorization.
- Promotion of unverified claims into accepted facts.
- Repeated reopening of settled governance principles.

This document is a continuity aid.

It is not:
- An implementation authorization.
- A task card.
- An ADR.
- An acceptance certificate.
- A security certification.
- A replacement for current specifications.

## 2. Repository Identity

Repository:
https://github.com/he18718143986-design/IDE

Default branch:
main

Baseline recorded on 2026-12-20:

e6766e497d8ca3c8f438f35111f807fc5aad8ab6

This SHA identifies the source baseline inspected when this
document was prepared.

It is not a permanent declaration of the current main HEAD.

Future reviews must resolve and record the actual HEAD.

## 3. Product Identity and Security Position

Stagent is a local-first, controlled software delivery workbench.

Its intended workflow is:

User request
  -> requirement clarification
  -> scheme / design
  -> authorization
  -> contract
  -> isolated Worktree execution
  -> verification
  -> Evidence
  -> human review
  -> merge

Stagent must not be described as a complete adversarial sandbox
or as safe for arbitrary untrusted repositories.

The README explicitly limits the security claims of its
local subprocess and path controls.

Relevant specifications include:

- docs/specs/system-architecture.md
- docs/specs/runtime-contract-and-safety.md
- docs/specs/supervisor.md

## 4. Document Authority Hierarchy

The existing repository authority hierarchy remains unchanged.

1. Accepted ADRs define settled architectural decisions.
2. docs/specs/ defines current system behavior and constraints.
3. Active task cards define authorized implementation scope.
4. Evidence and acceptance records establish verified results.
5. docs/ledger/ records historical findings and unresolved debt.
6. docs/governance/ preserves continuity and governance principles.

Governance documents do not create new authorization or change task status.

In particular:

- docs/adr/ remains authoritative for accepted decisions.
- docs/specs/ remains authoritative for specifications.
- docs/ledger/decision-backlog.md remains authoritative for
  open governance exceptions and outstanding debt.
- docs/governance/ must not create competing task or debt records.

If this document conflicts with an authoritative specification,
task card, ADR, or explicit user decision, the authoritative
source prevails.

## 5. Current Strategic Priorities

The current strategic priorities are:

1. Establish trustworthy verification and production acceptance.
2. Close remaining P1.81 acceptance obligations.
3. Establish reliable evidence provenance and governance traceability.
4. Complete frontend UX audit and acceptance.
5. Improve commercial readiness after technical trust and
   user-facing reliability are demonstrated.

These priorities do not authorize implementation.

## 6. Major Workstreams

### 6.1 P1.81 verification container

The P1.81 task card remains IN_PROGRESS in the inspected
repository baseline.

PR #748 and PR #769 merges do not independently establish
full P1.81 acceptance.

The remaining contract-path verification obligations and
governance evidence gap must be tracked through the existing
task card and ledger.

Primary records:

- docs/specs/development-tasks-active.md
- docs/ledger/p1-81-verification-command-container.md
- docs/ledger/decision-backlog.md

### 6.2 P1.81a entrypoint hardening

The repository records P1.81a as COMPLETED.

This status applies only to P1.81a.

It does not close P1.81.

Primary record:

docs/ledger/p1-81a-entrypoint-nul-fix.md

### 6.3 P1.81d D-4 timeout investigation

The D-4 macOS timeout investigation is tracked separately
through GitHub Issue #763.

PR #765 was merged, but the associated Issue #763 remains open
in the inspected GitHub state.

A merged investigation or candidate change does not, by itself,
prove that all acceptance criteria have been satisfied.

The exact test timeout, assertions, and required CI evidence
remain governed by the issue's acceptance requirements.

### 6.4 Frontend UX Audit

The current audit is source-review based.

Its overall disposition is:

NOT READY FOR UX ACCEPTANCE

Browser runtime review and current-commit screenshot capture
have not been executed.

The audit identifies:
- Five P1 findings.
- Five P2 findings.

See:

docs/governance/audit-registry/frontend-ux-audit.md

### 6.5 Verification strategy

The verification strategy records TASK-L.2 through TASK-L.5
as design-finalized and awaiting construction.

The north-star end-to-end scenario and unattended execution
of three consecutive real task cards remain undelivered.

See:

docs/specs/verification-strategy.md

### 6.6 Release and operations

The release and operations specification records TASK-L.14,
TASK-L.15, and TASK-L.16 as COMPLETED.

This task status is not a blanket independent production
certification of every release workflow.

See:

docs/specs/release-and-operations.md

## 7. Evidence Classification

Future reports must distinguish:

- VERIFIED:
  Evidence independently supports the claim.

- SOURCE_REVIEW_ONLY:
  Supported by source inspection, without runtime proof.

- HISTORICAL:
  Evidence applies to an earlier commit or environment.

- USER_REPORTED:
  Reported by the user but not independently reproduced.

- INCONCLUSIVE:
  Available evidence is insufficient.

- NOT_EXECUTED:
  Required verification was not performed.

- BLOCKED:
  Verification could not proceed because a prerequisite
  or safety condition was not satisfied.

These labels describe evidence provenance.

They are not interchangeable with acceptance outcomes
PASS / FAIL / INCONCLUSIVE.

## 8. Commit-Bound Evidence

Every acceptance record must identify:

- Repository.
- Branch.
- Exact commit SHA.
- Relevant paths.
- Environment and platform.
- Commands or actions performed.
- Results and exit codes where applicable.
- Evidence source.
- Unverified items.

Evidence must not be transferred to a different commit
without revalidation.

## 9. Historical Evidence

Historical evidence remains useful for understanding
previous behavior and decisions.

It does not establish current behavior.

P-446 visual evidence belongs to historical baseline:

f5cf19a11a4c20273b8901594f12bba97ca308c0

It cannot establish current-main UX acceptance.

## 10. Session Handoff

Every new engineering or audit session should resolve:

1. Current main HEAD.
2. Relevant active task-card state.
3. Applicable ADR and specifications.
4. Outstanding ledger items.
5. Explicit authorization for the requested operation.
6. Evidence-to-commit alignment.
7. Whether the work is design, review, implementation,
   testing, or production operation.

Unknown information must be reported as unknown,
not inferred from historical session context.

## 11. Change Control

This document does not authorize:

- Product-code changes.
- Test execution.
- Builds.
- Browser runtime operations.
- Contract creation, approval, or execution.
- Production operations.
- Git commits.
- PR creation or merging.

Each operation requires authorization under the
existing project governance.
