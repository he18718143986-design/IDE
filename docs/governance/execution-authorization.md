# Execution Authorization Policy

> Document ID: TASK-GOV-001-AUTH
> Status: DRAFT
> Type: Persistent Governance Policy

## 1. Purpose

Define durable authorization principles for engineering,
review, testing, and production operations.

This document supplements:

docs/specs/ai-assisted-development-governance.md

The existing governance specification remains authoritative.

The user is the only authorization source.

## 2. Core Principles

### 2.1 Authorization must be explicit

No Agent may infer authorization from silence,
discussion, design approval, or historical permissions.

### 2.2 Authorization is operation-specific

Permission for one operation does not imply permission
for another.

Examples:

- Design review does not authorize implementation.
- Implementation does not authorize builds.
- Build authorization does not authorize test execution.
- Test authorization does not authorize production operation.
- Browser audit authorization does not authorize repository writes.
- PR creation does not authorize PR approval or merging.
- Task-card creation does not authorize task execution.

### 2.3 Authorization has a defined scope

An authorization must identify the permitted task,
resources, operations, and boundaries.

Operations outside that scope require new authorization.

### 2.4 Authorization does not prove success

A permission record does not establish that an operation
was performed correctly.

Technical evidence and authorization evidence must
be recorded separately.

### 2.5 No retroactive authorization

Do not fabricate, backdate, or infer missing approval.

A missing historical approval must remain an evidence gap
until resolved through contemporaneous evidence or an
explicit user governance decision.

### 2.6 Default execution posture

Absent explicit, operation-specific authorization, the default
posture is **STRICT_READ_ONLY / DESIGN_ONLY**.

This is a persistent policy default, not an authorization record.
It grants no permission to implement, write repository files,
create branches, build, run tests, perform browser runtime work,
capture screenshots, create or execute contracts, operate production,
commit, create pull requests, approve, or merge.

An explicit authorization may permit only the operations and
resources stated in that authorization. Session-specific permission
is ephemeral and does not change this policy default for future
sessions. The scope and stop conditions of the applicable task card
remain controlling.

## 3. Roles

The existing three-party role separation remains authoritative:

- User: sole authorization source.
- Writable Agent: performs only explicitly authorized work
  within the task's writable scope.
- Read-only Agent: independently reviews evidence and does
  not modify the implementation scope.

The writable Agent must not self-certify its own results.

The read-only Agent must not perform implementation work.

## 4. Scope Enforcement

Task-card fields such as writable, readonly, and stop conditions
remain authoritative for task execution.

If an operation requires:

- Modifying a readonly path.
- Expanding writable scope.
- Crossing a stop condition.
- Affecting protected production state.
- Accessing unauthorized secrets.

The Agent must stop and request explicit review.

## 5. Authorization Matrix

| Operation | Separate explicit authorization required |
| --- | --- |
| Source inspection | No (within already granted read access) |
| Documentation drafting in conversation | No repository write implied |
| Repository documentation write | Yes |
| Product-code modification | Yes |
| Build execution | Yes |
| Unit / integration tests | Yes |
| Docker build or execution | Yes |
| Browser runtime audit | Yes |
| Screenshot capture | Yes |
| Contract creation | Yes |
| Contract approval | Yes |
| Contract execution | Yes |
| Production operation | Yes |
| Git commit | Yes |
| Branch creation | Yes, where not already covered |
| PR creation | Yes |
| PR merge | Yes |

The matrix does not override a narrower task-card boundary.

## 6. Stop Conditions

Stop and request review when:

- The repository baseline differs from the expected baseline.
- The requested change exceeds the authorized scope.
- A protected resource may be modified.
- Real credentials or user data may be exposed.
- A production process may be affected.
- Evidence contradicts the task assumptions.
- A required prerequisite is absent.
- Authorization instructions conflict with an authoritative task card.

No silent workaround is permitted.

## 7. Session Authorization Is Ephemeral

Session-specific permissions are not persistent repository policy.

Examples include:

- Authorization to prepare a particular draft.
- Authorization to run a particular test.
- Authorization to perform a browser audit.
- Authorization to write a particular set of files.
- Authorization to create or merge a particular PR.

Such permissions apply only to the explicitly described
scope and must not be presumed valid in a later session.

A repository document must not claim that a future session
is already authorized to perform an operation.

Session permission snapshots belong in the relevant
session record or approved local operational state,
not in this persistent policy document.

## 8. Relationship to Existing Governance

This document does not duplicate or override the
AI-assisted development governance specification.

If a conflict exists, the existing accepted specification,
task card, and explicit user authorization prevail.
