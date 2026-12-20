# Confirmed Governance Decision Principles

> Document ID: TASK-GOV-001-DECISIONS
> Status: DRAFT
> Type: Governance Decision Principles

## 1. Purpose

Preserve confirmed governance principles established
through project review and explicit user decisions.

This document is not a debt backlog.

It does not create or track independent open issues.

## 2. Boundary with Existing Records

The following responsibilities are separate:

- docs/governance/decision-records.md:
  Durable, confirmed governance principles.

- docs/ledger/decision-backlog.md:
  Open debt, governance exceptions, unresolved issues,
  and their disposition status.

- docs/adr/:
  Accepted architectural decisions.

- docs/specs/:
  Current system and process requirements.

No open issue may be duplicated here as a second
independent tracking item.

When a principle refers to an unresolved exception,
link to the existing backlog identifier.

## 3. Confirmed Principles

### DEC-GOV-001: User is the only authorization source

Status: CONFIRMED

Authorization must come from the user.

No Agent may infer permission from silence or discussion.

Reference:
docs/specs/ai-assisted-development-governance.md

### DEC-GOV-002: Design approval does not authorize implementation

Status: CONFIRMED

A design being accepted does not authorize implementation.

A task being created does not authorize execution.

A review passing does not authorize a Git commit or PR merge.

### DEC-GOV-003: Historical evidence cannot establish current acceptance

Status: CONFIRMED

Evidence must be bound to the exact commit and environment
it actually covers.

Historical screenshots, tests, CI runs, and reports must not
be presented as current acceptance evidence.

### DEC-GOV-004: PASS / FAIL / INCONCLUSIVE remain distinct

Status: CONFIRMED

Incomplete evidence must not be promoted to PASS.

A demonstrated violation must not be downgraded to INCONCLUSIVE.

Evidence provenance labels are distinct from acceptance outcomes.

Reference:
docs/specs/evidence-and-acceptance-criteria.md

### DEC-GOV-005: Technical acceptance and governance acceptance are separate

Status: CONFIRMED

A technically successful operation does not prove
that it was authorized.

A permission record does not prove the operation succeeded.

A successful merge does not retroactively prove
that prior authorization existed.

### DEC-GOV-006: Do not overstate sandbox security

Status: CONFIRMED

Stagent's documented local subprocess and path controls
must not be described as a complete adversarial sandbox.

Reference:
README.md
docs/specs/runtime-contract-and-safety.md

### DEC-GOV-007: Session permissions are not persistent policy

Status: CONFIRMED

Session-specific authorization must not be copied into
persistent governance documentation as though it applied
to future sessions.

### DEC-GOV-008: Acceptance domains are independent

Status: CONFIRMED

P1.81 verification-container acceptance and frontend UX
acceptance are separate acceptance domains with different
scope, authoritative criteria, and evidence requirements.

- P1.81 requires evidence for its authorized Daemon / contract
  verification paths, including the applicable T/I obligations.
- Frontend UX acceptance requires its own runtime, interaction,
  accessibility, responsive, and visual evidence.
- Passing or completing either domain does not imply that the
  other domain has passed or is complete.
- Overall product delivery or production readiness must not be
  inferred from a single domain; every applicable acceptance gate
  must be independently satisfied.

References:
- docs/ledger/p1-81-verification-command-container.md
- docs/governance/audit-registry/frontend-ux-audit.md


### DEC-GOV-009: Acceptance snapshots are generated on demand

Status: CONFIRMED

Confirmed by Tina on 2026-12-20 after review of the decision draft.

The `acceptance-status.md` snapshots are generated on demand,
not continuously refreshed whenever main advances.

Rules:

- Preserve historical snapshots. Append disposition metadata; do not
  rewrite their original tables or historical claims.
- Generate a new snapshot only when a current reconciliation is
  explicitly needed, such as a phase review, merge request, or
  acceptance review.
- Every generated snapshot must record its baseline SHA, verification
  date, authoritative source for each item, and item-level result.
- A main-baseline mismatch makes a snapshot HISTORICAL under §2,
  but does not by itself require a replacement snapshot.
- When current status is needed, recheck authoritative sources; never
  infer current status solely from an older snapshot.

The snapshot format, evidence classifications, §2 historical
validity semantics, and item-level verification requirements remain
unchanged.

Reason: repeated main advances from e6766e49 through 1b4740da,
2b9bf361, and 98864069 demonstrated that mandatory refresh after
every merge creates an unbounded maintenance obligation. The audit
value of a snapshot is its traceability and verifiability, not
permanent synchronization with main.

## 4. Audit Principles

### DEC-AUDIT-001: Source review is not runtime acceptance

Status: CONFIRMED

Static source inspection can identify likely interaction defects.

It cannot establish actual rendering, responsive behavior,
focus behavior, or complete runtime interaction.

### DEC-AUDIT-002: Historical screenshots are not current acceptance

Status: CONFIRMED

A screenshot from an earlier commit is historical evidence.

It cannot establish current-main visual acceptance.

### DEC-AUDIT-003: Findings require traceable evidence

Status: CONFIRMED

Every audit finding should identify:

- Affected scope.
- Evidence type.
- Source path or runtime artifact.
- Severity.
- User impact.
- Recommendation.
- Acceptance criteria.
- Current disposition.

## 5. Existing Open Items

Open governance exceptions and unresolved debt remain
in their existing authoritative records.

For example:

DB-GOV-01:
P1.81 PR #748 merge-authorization evidence gap.

Reference:
docs/ledger/decision-backlog.md#db-gov-01

This document does not create a duplicate record,
resolve the exception, or imply risk acceptance.

Other open matters must likewise be referenced by their
existing identifiers rather than copied into a second backlog.

## 6. Prohibited Interpretations

- Implementation merged means task accepted.
- CI green means product acceptance.
- Historical screenshot means current UI acceptance.
- Design approval means implementation authorized.
- Task-card creation means task execution authorized.
- Successful merge proves prior authorization existed.
- A governance document can retroactively ratify
  an unauthorized operation.

## 7. Change Control

Only confirmed, durable principles belong here.

New architectural decisions must follow ADR governance.

New debt and exceptions must be registered in the existing
decision backlog.

Session-specific state must not be added.
