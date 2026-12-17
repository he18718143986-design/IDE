# TASK-P1.81d — macOS D-4 integration-test timeout

**Status:** PROPOSED / investigation authorized  
**Related failure:** PR #761 macOS CI  
**Independent task:** GitHub issue #763  
**Target test:** `tests/integration/merge-decision-d4.test.ts`

## Objective

Find and minimally correct the demonstrated cause of the macOS CI timeout in the D-4 HTTP integration test.

## Confirmed baseline facts

- The suite has six test cases and an explicit `{ timeout: 120_000 }`.
- Each test creates a temporary Git repository, starts a real Daemon, exercises HTTP contract and merge-decision routes, stops the Daemon, and removes the temporary repository.
- The source comment records previous CI concurrency-related slowness and a port-range overlap correction. These are investigation leads only; neither is established as the present root cause.

## Hard constraints

1. Preserve every existing test case and assertion.
2. Keep the test timeout exactly `120_000` ms.
3. Do not skip, quarantine, platform-gate, or suppress the macOS test.
4. Do not weaken assertions, reduce coverage, or bypass the real HTTP/Daemon path.
5. Keep all changes isolated from PR #761 and TASK-P1.81c.

## Investigation plan

1. Retrieve the exact failing macOS workflow run, job logs, step logs, and timeout stack/location.
2. Compare macOS with passing platform runs for the same commit and test.
3. Add temporary or retained non-semantic timing diagnostics, if needed, to isolate setup, Daemon start/stop, HTTP calls, Git subprocesses, filesystem cleanup, and contention.
4. Inspect port allocation and neighboring suite concurrency/resource use.
5. Reproduce the slow phase before selecting a fix.
6. Apply only the smallest change supported by reproducible evidence.

## Acceptance criteria

- Root cause is documented and supported by run/log/reproduction evidence.
- Fix addresses that cause, not the timeout threshold.
- Diff confirms all original assertions and test cases remain unchanged.
- Diff confirms timeout remains exactly `120_000`.
- No skip/only/platform exclusion or execution bypass is introduced.
- Focused test and required full CI pass on macOS and supported platforms.
- PR #761 branch and contents remain untouched.

## Authorization boundary

Investigation and a minimal evidence-based fix are authorized. Merging the resulting PR is not authorized by this task.
