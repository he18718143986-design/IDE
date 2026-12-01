# 外部架构审查 ADR（2026-12-01）

> **编号**：P-394（版本头第 378 条，可见编号 `209.`）。**P-285 未占用、不改号**。P-393 仍为第 377 条 / 可见编号 `208.`，两号均已预占、不随合入顺序改号。
> **日期**：2026-12-01（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 指令同步落盘外部架构审查 ADR（t1516u）。
> **性质**：**外部审查归档**。**非本仓产出、只读归档、不授权立卡**。本文件不是新的施工卡或评估卡，不授权开工或扩大 `TASK-P1.19`。
> **落盘时官方 main**：`a620132a7ac3bc054e47e01be4dd1c437d3aecc9`（P-393 / [#519](https://github.com/he18718143986-design/IDE/pull/519) 已合入；其父为 P-392 / [#518](https://github.com/he18718143986-design/IDE/pull/518) `af1d0f0f5e5172a4cb3495aa29a94d142402b614`）。
> **落盘范围**：下方为外部架构审查 ADR 版原文照录。可做 Markdown 标题与表格结构整理，使原文中连写的表格成为可读表格，但单元格文字与原文主张、路径、状态与 SHA 均保持不变。文末「落盘注记」为落盘时附注，**不是原文的一部分**，不用于改写上方正文。

---

# Architecture Review: Engineering Trust, Verification Independence and Governance

- Document Type: Architecture Review / ADR Proposal
- Status: Proposed
- Scope: Evidence Trust, Validator Independence, Execution Trust Boundary, Specification Consistency, Engineering Governance UX
- Repository: he18718143986-design/IDE
- Review Baseline: ccd01537069a55ae83d5de10f89bd8befa274c9
- Review Mode: Read-only architecture review
- Task Creation: Not authorized by this document

## 1. Decision Context

本次审查针对五个架构维度：

1. Evidence Trust Model
2. Validator Independence
3. Execution Trust Boundary
4. Specification Consistency Automation
5. Engineering Governance UX

审查目的不是将架构理想状态拆分为新的任务，而是确认：

- 哪些能力已在代码、任务及测试体系中建立；
- 哪些能力已有设计记录但仍存在实施残余；
- 哪些风险属于架构边界而非已确认缺陷；
- 哪些建议与已有任务重复；
- 是否需要新增任务，以及新增任务的最低证据条件。

## 2. Decision Summary

| Area | Decision |
| --- | --- |
| P0 Evidence Trust Model | Existing implementation and trust-hardening tasks are sufficient as the primary work tracking structure. Do not create a duplicate generic task. |
| P1 Validator Independence | Reuse the P-374 design cluster. Remaining gaps should be evaluated within existing work items. |
| P2 Execution Trust Boundary | Reuse existing container-scope, sandbox and P-374-2 work. No generic execution-trust task should be created. |
| P3 Specification Consistency | Reuse the state projection and documentation validation work. Only verified remaining consumers or concrete drift should be tracked. |
| P4 Governance UX | Existing contract, evidence, scope acceptance and lifecycle mechanisms are present. Require user-observable evidence before creating new UX tasks. |

### Overall Decision

No duplicate tasks should be created for the five review recommendations at this time.

The review should be recorded as an architectural assessment and cross-reference the existing implementation, ledgers, designs and test assets.

## 3. P0 — Evidence Trust Model

### 3.1 Existing Implementation

Existing implementation and evidence-related components include:

- daemon/pipeline/evidence-signer.ts
- daemon/pipeline/merger.ts
- daemon/guard/evidence-integrity.ts
- daemon/graph/evidence-collector.ts
- daemon/guard/audit-manifest.ts
- src/lib/test-asset-manifest.ts
- src/lib/evidence.schema.ts

Existing trust-related work includes:

- TASK-P0.15 — Evidence Trust-root Enforcement
- P0.1 — Evidence Merge Fail-Closed
- P0.2a — Test Integrity Audit
- P0.4 — Test Integrity Wiring and Fail-Closed
- P0.14 — Test Asset Manifest
- P1.2 — Evidence Signature

### 3.2 Existing Evidence

Existing associated ledger and test references:

- docs/ledger/p0-15-merge-transaction-and-trust-audit.md
- tests/daemon/p0-15-evidence-trust-root.test.ts
- tests/daemon/p0-1-evidence-merge-fail-closed.test.ts
- tests/daemon/p0-4-test-integrity-wiring.test.ts
- tests/daemon/p0-4-test-integrity-fail-closed.test.ts
- tests/integration/p1-evidence-signature-gate.test.ts
- tests/unit/evidence-signer.test.ts

The P0.15 report records focused test completion. This review has not independently rerun these tests.

### 3.3 Residual Risks

The review identifies the following architectural residuals:

- Git commit and audit asset persistence are not established as a universally atomic transaction.
- Multi-contract concurrency and external Git contention remain relevant.
- Hardware-level attestation is not established.
- Merge does not necessarily rerun the complete test suite.
- Execution environment authenticity remains within the residual trust boundary.

These are architectural limitations or verification gaps, not necessarily confirmed production defects.

### 3.4 Decision

Do not create a new generic Evidence Trust Model task.

Continue using P0.15 and related existing work as the primary tracking structure. Any future task should identify a specific trust-boundary failure, reproducible defect, or explicit architectural requirement that is not already covered.

## 4. P1 — Validator Independence

### 4.1 Existing Implementation

Existing components include:

- daemon/guard/test-integrity.ts
- daemon/git/test-isolation.ts
- daemon/graph/illumination-verifier.ts
- daemon/worker/verify/probe-execution-sandbox.ts
- daemon/guard/baseline-gates.ts
- daemon/pipeline/merger.ts
- daemon/pipeline/evidence-signer.ts

### 4.2 Existing Tasks and Design Records

- TASK-P0.13 — Baseline Acceptance Independence & Recovery
- TASK-P1.11 — Executor Independence Hardening
- P-374-1 — Independent Executor Boundary / Protocol
- P-374-2 — Container Engine Host Trust / Second Isolation
- P-374-3 — Unified Worker / Administrator Credentials

Existing ledger:

- docs/ledger/p0-13-baseline-acceptance-independence-and-recovery.md
- docs/ledger/p1-11-executor-independence-hardening.md

Existing test references:

- tests/daemon/p1-11-executor-independence.test.ts
- tests/daemon/p0-4-test-integrity-wiring.test.ts
- tests/daemon/p0-4-test-integrity-fail-closed.test.ts
- tests/daemon/p0-1-evidence-merge-fail-closed.test.ts

### 4.3 Existing Mechanisms

The existing implementation and task reports describe:

- Shadow baseline worktree
- Managed process environment contracts
- MCP dual-track authentication
- Deterministic cleanup
- Test integrity wiring
- Fail-closed recovery
- Baseline acceptance independence hardening

### 4.4 Residual Risks

- Full independent executor construction remains an architectural objective.
- Worker and Validator separation is not established as complete across all execution paths.
- Host influence over verification remains within the trust model.
- SANDBOX_ENFORCED requires field-level verification of its semantics and enforcement.
- Container host trust remains relevant.

### 4.5 Decision

Do not create a generic Validator Independence task.

Use the existing P-374 cluster as the primary design and work tracking structure. Any additional work must be scoped to a concrete unaddressed boundary within that cluster.

## 5. P2 — Execution Trust Boundary

### 5.1 Existing Implementation

Existing components include:

- daemon/worker/cli-host/docker-container-host.ts
- daemon/worker/sandbox/container-host.ts
- daemon/worker/sandbox/container-cli-executor.ts
- daemon/baseline/os-sandbox.ts
- daemon/baseline/sandbox-scanner.ts
- daemon/guard/baseline-gates.ts

### 5.2 Existing Tasks and Evidence

- P0.3b-2 — Container Scope Fail-Closed
- P0.1a — OS Sandbox Three-State Gates
- P-374-2 — Container Engine Host Trust / Second Isolation

Associated test references:

- tests/daemon/p0-3b-container-scope-fail-closed.test.ts
- tests/unit/container-mount-scope.test.ts
- tests/unit/openhands-sandbox.test.ts
- tests/unit/worker-adapter.test.ts
- tests/unit/worker-self-serve-verify.test.ts

Some real-runtime test evidence is reported as unavailable or skipped. This review did not execute the runtime tests.

### 5.3 Existing Mechanisms

The architecture already contains or references:

- Worktree isolation
- ScopePlan
- Gateway
- Docker execution
- Container Scope
- Sandbox Witness
- Baseline Gate
- Fail-Closed controls

### 5.4 Residual Risks

- Docker Engine and host remain trust boundaries.
- Runtime and kernel risks remain relevant.
- A second OS isolation layer within the container is not established as fully implemented.
- Strict second-layer seccomp/AppArmor or equivalent enforcement is not established by this review.
- VM or independently managed execution infrastructure remains an architectural consideration.

Filesystem isolation and container scope controls exist; this review does not equate the absence of a second isolation layer with the absence of isolation.

### 5.5 Decision

Do not create a generic Execution Trust Boundary task.

Reuse P-374-2 and the existing scope and sandbox hardening work. New tasks require a specific uncovered threat, verified enforcement gap, or approved change to the threat model.

## 6. P3 — Specification Consistency Automation

### 6.1 Existing Implementation and Work

Existing work includes:

- TASK-P1.17 — Unified State Context Projection SDK
- P1.7 — State Projection
- P1.15 — Frozen Projection
- PR #514
- Commit 940f9ae56de0d3a970e043b36743a1ebf9b3aeb1

P1.17 introduces a one-way derived state projection intended to unify main consumers.

Existing repository validation mechanisms include documentation checks, knowledge checks, schema validation and state-related contract mechanisms.

### 6.2 Residual Areas

Potential residual consumer categories:

- Daemon presentation layer
- Formal tables and reporting surfaces
- Console lifecycle decisions
- Remaining state consumers
- DESIGN-P16-01 partial fulfillment
- DESIGN-P16-02 lifecycle anti-forgery audit chain

The precise remaining consumer inventory has not been exhaustively verified in this review.

### 6.3 Decision

Do not create a generic Specification Consistency Automation task.

Reuse the state projection and documentation validation work. A follow-up should only identify concrete residual consumers, contradictory state definitions or reproducible drift.

The existence of a potentially unconverted consumer is not sufficient to establish a new task without confirming its actual implementation and impact.

## 7. P4 — Engineering Governance UX

### 7.1 Existing Mechanisms

Existing governance-related mechanisms include:

- Contract Card
- Scope Acceptance
- Evidence
- Lifecycle
- Delivery Projection
- Supervisor
- Merge Gate
- UI Surface Log

### 7.2 Existing Tests

Existing test references include:

- tests/components/ContractCard.test.tsx
- tests/ui/scope-acceptance-block.test.tsx
- tests/ui/scope-acceptance-surface-log.test.tsx
- tests/lib/contract-state-projection.test.ts

Existing related work includes P1.7, P1.15 and P1.17.

### 7.3 Potential User-Observable Gaps

The following are research questions, not verified defects:

- Can users understand why a delivery is blocked?
- Is the evidence state understandable and auditable?
- Are skipped or unexecuted checks clearly distinguished?
- Is environment trust presented accurately?
- Is the approval responsibility visible?
- Can users understand why a contract cannot proceed to delivery?

### 7.4 Decision

Do not create a generic Governance UX task.

Require specific user-observable evidence, usability findings or reproducible failures before establishing new work.

Existing governance mechanisms should remain the primary architecture and implementation references.

## 8. CI Evidence Snapshot

Review baseline:

ccd01537069a55ae83d5de10f89bd8befa274c9

Reported CI state at review time:

| Check | Reported Status |
| --- | --- |
| Lint — Ubuntu/macOS/Windows | Pass |
| Typecheck — Ubuntu/Windows | Pass |
| Typecheck — macOS | Cancelled |
| Unit Tests — Ubuntu | Pass |
| Unit Tests — Windows | Failed |
| Unit Tests — macOS | Cancelled |
| Docs Check | Pass |
| Knowledge Check | Pass |
| Perf Threshold Gate | Pass |

Reported Windows test log observations:

- spawn EFTYPE
- EPERM: fsync
- Windows path and isolation-related assertion failures
- CRLF/LF differences
- Performance threshold-related failures

This document does not establish root cause. These observations are CI log findings and have not been independently reproduced in a local environment.

The Windows failure should be treated as an unresolved verification item rather than attributed to a particular architectural component.

## 9. Existing Work Cross-Reference

| Review Area | Existing Work / Design | Review Disposition |
| --- | --- | --- |
| Evidence Trust | P0.15, P0.1, P0.2a, P0.4, P0.14, P1.2 | Reuse existing work |
| Validator Independence | P0.13, P1.11, P-374-1, P-374-3 | Reuse existing work |
| Execution Trust | P0.3b-2, P0.1a, P-374-2 | Reuse existing work |
| Specification Consistency | P1.7, P1.15, P1.17, DESIGN-P16-01, DESIGN-P16-02 | Audit concrete residuals |
| Governance UX | Existing contract, scope, evidence, lifecycle and projection mechanisms | Evidence-driven follow-up only |

### Residual Design References

- P-374-1 — Independent executor boundary and protocol
- P-374-2 — Container Engine host trust and second isolation
- P-374-3 — Unified Worker / Administrator credentials
- DESIGN-P16-02 — Lifecycle anti-forgery audit chain
- DES-P18-01 — Distributed / multi-Worker witness coordination
- DES-P18-02 — Git commit and audit asset atomic two-phase commit

The above references are retained as existing design items. This review does not authorize duplication or reprioritization of those items.

## 10. Task Deduplication Decision

The five architectural recommendations are not approved as five new task cards.

### Deduplication Rules

1. Existing completed tasks remain the evidence of completed implementation.
2. Existing open design items remain the primary tracking mechanism for unresolved architectural work.
3. A new task must reference the existing task or design item it extends.
4. A new task must establish a concrete uncovered scope.
5. A new task must identify measurable acceptance criteria.
6. A new task must distinguish a verified defect from an architectural residual or hypothesis.
7. No task should be created solely to restate the architecture review.

### Conditions for New Tasks

New tasks may be considered when one or more of the following are established:

- A reproducible defect not covered by existing work.
- A verified enforcement gap.
- A new threat model requirement.
- An unaddressed architecture boundary.
- A concrete usability failure with evidence.
- An acceptance criterion that cannot be satisfied by existing work.

## 11. Follow-up Verification

The following verification activities are recommended without creating new tasks at this stage:

- Verify SANDBOX_ENFORCED semantics across the execution path.
- Verify the effective container runtime enforcement rather than relying only on declared configuration.
- Verify the actual boundary between Worker and independent Validator.
- Inventory remaining state projection consumers.
- Investigate the Windows CI failure through reproduction and log correlation.
- Verify the status of P-374 and P16/P18 design references against the current repository ledger.

These activities should be performed against existing work items wherever applicable.

## 12. Final Architectural Decision

The architecture review concludes that the five recommendations are largely represented by existing implementation mechanisms, tasks, test assets and design references.

The current issue is primarily one of:

- Boundary completeness
- Independent verification
- Residual risk closure
- Evidence quality
- Cross-consumer consistency
- Field-level verification

Rather than task proliferation.

Decision: Record this review as an architecture decision proposal and cross-reference existing work. Do not create duplicate task cards.

New work should be evidence-driven, narrowly scoped and traceable to a verified residual or explicit architectural requirement.

---

## 落盘注记

本节省落盘时附注，不改写上方原文。

### （a）§8 CI 快照过时

审查基线当时的 CI 快照不得再当作现行合入标准。审查基线时，macOS Typecheck / Unit 在排队后因无 runner 被 cancelled，属于基础设施问题，**不是测试失败**。Windows Unit 为既有存量失败，按当时先例不挡合入。当前官方 main `a620132a7ac3bc054e47e01be4dd1c437d3aecc9`（P-393 / [#519](https://github.com/he18718143986-design/IDE/pull/519) 已合入，其上为 #518 的 `af1d0f0f5e5172a4cb3495aa29a94d142402b614`）每次合入必需面 **13/13 全绿**；该 13/13 规则在 #518 合入后的 `af1d0f0f5e5172a4cb3495aa29a94d142402b614` 已执行，#519 合入后继续有效。本注记不另编造审查基线当时的 CI run 细节。

### （b）审查基线之后的新证据

P-392 官方真实试玩台账（PR [#518](https://github.com/he18718143986-design/IDE/pull/518) / main `af1d0f0f5e5172a4cb3495aa29a94d142402b614`）记录 `E_TEST_CONFIG_MUTATED` 阻断合入。这是 §4 Validator Independence 残余的实证案例。P1.14（冻结出路）、P1.15（冻结投影 / 重复批准）与 P1.18（Nonce HTTP 探口）均在审查基线之后交付；§6 / §7 残余清单可据此更新。本注记只作对照说明，**不改写上方原文 §6 / §7**。`TASK-P1.19` 是 P-392 四条新缺口（含 `E_TEST_CONFIG_MUTATED`）的评估卡；本 ADR **不授权开工或扩大该卡**。

### （c）审查基线 SHA 原文少写末位

原文两处审查基线 SHA 均为 39 位字符串 `ccd01537069a55ae83d5de10f89bd8befa274c9`。官方完整提交为 `ccd01537069a55ae83d5de10f89bd8befa274c9f`（末位为 `f`）。正文保持原文字符串，不在上方静默补全。
