# Governance Documentation Index

This directory preserves project continuity, authorization policy,
confirmed governance principles, commit-bound acceptance snapshots,
and audit registries. It is a navigation and governance aid; it does
not override accepted ADRs, specifications, active task cards, or
authoritative evidence records.

## Recommended reading order

1. [Project continuity](./project-continuity.md) — product context,
   repository authority hierarchy, strategic workstreams, and handoff checks.
2. [Execution authorization](./execution-authorization.md) — default
   read-only posture, operation-specific authorization, scope limits,
   and stop conditions.
3. [Decision records](./decision-records.md) — confirmed durable
   governance principles and boundaries between acceptance domains.
4. [Acceptance status](./acceptance-status.md) — commit-bound snapshots;
   always resolve the current `main` HEAD and verify external state before use.
5. [Frontend UX audit registry](./audit-registry/frontend-ux-audit.md) —
   source-review findings, runtime audit requirements, and UX acceptance gates.

## Authority and maintenance rules

- `docs/adr/` contains accepted architectural decisions.
- `docs/specs/` defines current system behavior and constraints.
- Active task cards define authorized implementation scope.
- Evidence and acceptance records establish verified results.
- `docs/ledger/decision-backlog.md` remains authoritative for open
  governance exceptions and unresolved debt.
- Governance documents do not create task authorization, grant
  implementation permission, or replace authoritative status records.
- A snapshot is valid only for its declared commit baseline and its
  recorded external-state check. Preserve superseded snapshots; do not
  rewrite historical claims to make them appear current.
- P1.81 technical acceptance and frontend UX acceptance are independent
  domains; neither implies the other.
