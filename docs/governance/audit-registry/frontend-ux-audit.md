# Frontend UX Audit Registry

> Audit ID: UX-AUDIT-001
> Status: DRAFT
> Audit Type: Source Review
> Prepared: 2026-12-20
> Inspected Commit: e6766e497d8ca3c8f438f35111f807fc5aad8ab6
> Overall Result: NOT READY FOR UX ACCEPTANCE

## 1. Purpose

Evaluate frontend usability, interaction reliability,
accessibility, readability, and user-facing workflow quality.

This audit is source-review based.

It does not establish runtime acceptance.

## 2. Scope

| ID | Surface |
| --- | --- |
| UX-P01 | Welcome page |
| UX-P02 | Open / create project |
| UX-P03 | Main workspace |
| UX-P04 | File tree |
| UX-P05 | Monaco editor |
| UX-P06 | AI Chat |
| UX-P07 | Scheme review |
| UX-P08 | Project overview |
| UX-P09 | Task graph |
| UX-P10 | System map |
| UX-P11 | Supervisor |
| UX-P12 | Diff / Evidence |
| UX-P13 | Structured terminal |
| UX-P14 | Settings / Release |

## 3. Evidence Rules

SOURCE_REVIEW is not BROWSER_RUNTIME.

COMPONENT_TEST is not full workflow acceptance.

SCREENSHOT is not complete interaction acceptance.

CI_GREEN is not UX_ACCEPTANCE.

Each finding must distinguish source evidence
from runtime evidence.

## 4. Severity

P0: Critical data loss, security exposure, or fundamental
core workflow failure.

P1: Core journey, high-risk action, accessibility,
or reliable recovery is materially impaired.

P2: Meaningful friction, confusion, readability,
or cognitive-load issue.

P3: Minor cosmetic or usability issue.

## 5. Findings

### FE-001 — Chat draft may be lost after send failure

Severity: P1

Evidence:
SOURCE_REVIEW

Affected file:
src/components/AgentChatPane.tsx

Source locations:
- Line 233: draft is cleared.
- Lines 234–245: asynchronous onBeforeSend / chat.send /
  finally routing reset.
- Lines 426–440: draft input and send UI.

Observation:

The draft is cleared before the asynchronous send preparation
has completed.

The inspected failure path does not restore the submitted text.

User impact:

A failed send may lose the user's draft and require retyping.

Recommendation:

- Preserve the submitted text until acceptance.
- Restore it on failure without overwriting a newer draft.
- Display actionable error feedback.
- Provide retry behavior.
- Prevent duplicate submissions.

Acceptance criteria:

1. Failed send does not silently discard the original text.
2. Error is visible and understandable.
3. Retry does not duplicate accepted messages.
4. Newer draft content is not overwritten.
5. Success and failure are distinguishable.

Current result:
FAIL - SOURCE_REVIEW

Runtime result:
INCONCLUSIVE - NOT EXECUTED

### FE-002 — Resizable panel lacks keyboard-equivalent operation

Severity: P1

Evidence:
SOURCE_REVIEW

Affected file:
src/components/layout/useResizablePanel.ts

Source locations:
- Lines 37–45: Pointer Event interaction.

Observation:

The inspected hook implements pointer-driven resizing,
but does not provide corresponding keyboard adjustment.

The source review did not identify a keyboard-equivalent
operation in the inspected implementation.

Recommendation:

- Make the separator keyboard focusable.
- Implement orientation-appropriate arrow keys.
- Support Home / End where appropriate.
- Keep ARIA values synchronized.
- Provide visible focus indication.

Acceptance criteria:

1. Keyboard users can focus the separator.
2. Arrow keys change panel size.
3. Min/max bounds are enforced.
4. ARIA values remain accurate.
5. Pointer behavior remains functional.
6. Keyboard tests pass.

Current result:
FAIL - SOURCE_REVIEW

Runtime result:
INCONCLUSIVE - NOT EXECUTED

### FE-003 — Workspace tabs lack complete keyboard navigation

Severity: P1

Evidence:
SOURCE_REVIEW

Affected file:
src/components/WorkspaceLayout.tsx

Observation:

The component uses tablist and tab semantics and
aria-selected, but the inspected implementation does not
demonstrate a complete keyboard tab pattern.

Recommendation:

Implement roving tabindex, arrow-key navigation,
and explicit tab-to-panel relationships.

Acceptance criteria:

1. Correct tablist semantics.
2. Predictable arrow-key behavior.
3. Synchronized focus and selection.
4. Explicit tab/tabpanel relationships.
5. Keyboard-only operation works.
6. Automated interaction tests pass.

Current result:
FAIL - SOURCE_REVIEW

Runtime result:
INCONCLUSIVE - NOT EXECUTED

### FE-004 — Release action lacks clear component-level confirmation

Severity: P1

Evidence:
SOURCE_REVIEW_ONLY — `ReleasePane.tsx:165–179` (publish button invokes `publish()` directly), `ReleasePane.tsx:77–90` (`publish()` creates a release draft and immediately calls `runRelease()` without a confirmation breakpoint), and `routes/index.tsx:4193` (caller renders `ReleasePane` directly without a confirmation wrapper).

Affected file:
src/components/release/ReleasePane.tsx

Observation:

The inspected publish handler performs draft creation
followed by release execution.

A separate final confirmation step is not visible
in the inspected component.

Recommendation:

Show target, version, commit identity, change summary,
impact, and rollback context before the final action.

Acceptance criteria:

1. Accidental single-click publishing is prevented.
2. Target and release identity are visible.
3. Final action is explicit.
4. Errors are recoverable.
5. Duplicate submission is prevented.
6. Backend authorization remains authoritative.

Current result:
FAIL - SOURCE_REVIEW

Runtime result:
INCONCLUSIVE - NOT EXECUTED

### FE-005 — Merge action lacks clear component-level confirmation

Severity: P1

Evidence:
SOURCE_REVIEW

Affected file:
src/components/evidence/EvidenceChecklist.tsx

Observation:

The inspected component exposes an approval-and-merge
action when evidence is PASSED and can_merge is true.

A separate second confirmation step is not visible
in the inspected component.

Recommendation:

Show contract, target branch, candidate commit,
evidence status, and merge consequences before confirmation.

Acceptance criteria:

1. Merge target and candidate are clear.
2. User explicitly confirms.
3. Displayed commit matches actual candidate.
4. Duplicate submission is prevented.
5. Backend authorization remains enforced.

Current result:
FAIL - SOURCE_REVIEW

Runtime result:
INCONCLUSIVE - NOT EXECUTED

### FE-006 — System map empty state exposes internal language

Severity: P2

Evidence:
SOURCE_REVIEW

Affected file:
src/components/project/SystemMapPane.tsx

Recommendation:

Use user-oriented language, explain missing information,
and provide a clear next action.

Acceptance criteria:

1. No internal file-path knowledge is required.
2. Next action is clear.
3. Missing data is distinguishable from system failure.

Current result:
FAIL - SOURCE_REVIEW

### FE-007 — Release empty state exposes raw configuration paths

Severity: P2

Evidence:
SOURCE_REVIEW

Affected file:
src/components/release/ReleasePane.tsx

Recommendation:

Provide guided release-target configuration and validation.

Acceptance criteria:

1. User understands why no target exists.
2. Next step is actionable.
3. Configuration errors are understandable.

Current result:
FAIL - SOURCE_REVIEW

### FE-008 — Dense surfaces use small typography

Severity: P2

Evidence:
SOURCE_REVIEW

Affected areas:

- SchemeReviewPane
- EvidenceChecklist
- TaskGraphPanel
- DiffViewer
- StructuredTerminal

Recommendation:

Establish readable typography tokens and clearer
primary/secondary information hierarchy.

Acceptance criteria:

1. Core task information is readable.
2. Metadata has sufficient contrast and hierarchy.
3. Dense pages remain scannable.
4. Narrow layouts remain readable.

Current result:
FAIL - SOURCE_REVIEW

### FE-009 — Task graph exposes low-priority engineering metadata

Severity: P2

Evidence:
SOURCE_REVIEW

Affected file:
src/components/graph/TaskGraphPanel.tsx

Recommendation:

Move low-priority revision and timestamp metadata
into a details surface.

Acceptance criteria:

1. Primary task state is immediately recognizable.
2. Technical metadata remains available.
3. Metadata does not dominate the main workflow.

Current result:
FAIL - SOURCE_REVIEW

### FE-010 — Scheme review information density

Severity: P2

Evidence:
SOURCE_REVIEW

Affected file:
src/components/studio/SchemeReviewPane.tsx

Observation:

The source indicates a dense review surface.

Actual runtime readability cannot be established
from static source inspection alone.

Recommendation:

Perform runtime review of hierarchy, scrolling,
section grouping, action discoverability, and narrow layouts.

Current result:
INCONCLUSIVE

Runtime result:
NOT EXECUTED

## 6. Positive Observations

The source review identified positive patterns in:

- WelcomePane primary guidance.
- FileTree deletion confirmation and error handling.
- ActivityBar accessible labels and pressed-state semantics.

These observations should be preserved during remediation.

They do not establish full runtime acceptance.

## 7. Required Runtime Audit

The following must be verified in an isolated test environment:

- Core project-opening flows.
- Workspace navigation.
- File tree operations.
- Monaco editing.
- Chat failure and retry.
- Scheme review.
- Task graph interaction.
- System map states.
- Evidence review and merge confirmation.
- Release confirmation and failure recovery.
- Keyboard-only navigation.
- Focus management.
- Responsive behavior.
- Visual consistency.

No real production Daemon or user credentials may be used.

## 8. Screenshot Requirements

Every screenshot must record:

- Audit ID.
- Exact commit SHA.
- Page / interaction identifier.
- Viewport dimensions.
- Browser and version.
- Platform.
- Relevant application state.

Screenshots must not expose credentials, tokens,
private project contents, or sensitive user data.

Historical screenshots must retain their original commit identity.

## 9. UX Acceptance Gates

UX-G01: Page completeness.

UX-G02: Core task completion.

UX-G03: Chat reliability.

UX-G04: High-risk action confirmation.

UX-G05: Status transparency.

UX-G06: Readability.

UX-G07: Responsive behavior.

UX-G08: Accessibility.

UX-G09: Visual consistency.

UX-G10: Regression evidence.

Each gate must be PASS, FAIL, or INCONCLUSIVE.

No gate may be marked PASS based on assumptions.

## 10. Overall Acceptance Rule

UX acceptance requires:

- All P1 findings resolved or explicitly dispositioned.
- All required runtime checks completed.
- All ten UX gates PASS.
- Evidence bound to the accepted commit.
- Required screenshots available.
- Accessibility and responsive checks recorded.
- No unresolved critical user journey failure.

Current result:

NOT READY FOR UX ACCEPTANCE

## 11. Execution Boundary

This registry does not authorize:

- Product-code modification.
- Test execution.
- Build execution.
- Browser runtime operations.
- Screenshot capture.
- Git commits.
- PR creation or merging.

Each operation requires separate authorization.

## 12. Revision History

2026-12-20:
Initial source-review draft.

No browser runtime audit performed.
No current-main screenshots captured.
