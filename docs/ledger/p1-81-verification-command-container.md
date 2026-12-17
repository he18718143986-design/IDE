# P1.81 — Verification Commands in Container

> **Status as of 2026-12-16: implementation PR #748 is merged; TASK-P1.81 remains IN_PROGRESS.** Tina has reported Mac ARM64 image, Daemon-process configuration, unit/regression, and standalone Docker probe results. However, real Stagent Orchestrator-driven T/I execution and a live Daemon-level missing-image negative run are not evidenced. The #748 merge-authorization evidence gap also remains open. This report is not an independent acceptance, security certification, or debt-closure record; this update does not grant or imply retroactive merge approval.

## 1. Authorization and scope

Tina authorized P1.81 construction after confirming:

- Q1: only `SANDBOX_ENFORCED` contracts are included. `GATEWAY_ENFORCED` behavior remains unchanged.
- Q2: container/image unavailable means fail-closed **BLOCKED**; never fall back to host execution.
- Q3: use Linux ARM64 dependencies, not the macOS Worktree `node_modules`.
- A narrow Gateway exception: an injectable final command executor, while Gateway continues to own authorization, allowlists, env grants, budgets, LoopGuard and audit.
- A separate immutable verification image build and image-selection wiring.
- Minimal execution infrastructure extensions in `container-host.ts`, `docker-container-host.ts`, and `process-host.ts`.

The original non-goals remain: no Worker dispatch redesign, no Gateway write-tool change, no Evidence/contract schema change, no full Worker containerization, no T1/T3 implementation, no secret reads from the user's real environment, and no merge without separate approval.

## 2. Implemented path

- Orchestrator switches the Gateway command backend only at the normal verification command callsite and the T/I obligation-test callsite, and only for `SANDBOX_ENFORCED`.
- Gateway remains the policy boundary. The injected runner replaces only the final process execution backend.
- The verification host is separate from the existing OpenHands Worker host. It is configured by `STAGENT_VERIFICATION_IMAGE`, which must be a lowercase GHCR image reference pinned by a full `sha256` digest. Missing or malformed configuration leaves the host absent and execution BLOCKED.
- The image is Linux ARM64, based on a pinned Node 22 Bookworm image digest. Its build installs the exact lockfile dependency tree plus Git, tsx and Vitest. The image stores a digest of `package.json` and `package-lock.json`; the entrypoint refuses to run if the mounted Worktree manifests do not match.
- Task containers run with network DENY. Runtime `npm install` / `npm ci` / `pnpm install` / `yarn install` are BLOCKED. A changed manifest pair requires a newly built image and a new immutable digest.
- Granted env-file values are mounted as read-only secret files. Docker receives only `*_FILE` path variables; the image entrypoint exports values inside the container. Live and captured output is redacted.
- Container execution exposes live stdout/stderr callbacks, bounded output capture and Docker client PID reporting. Signalled Docker client exits trigger container cleanup.
- T/I scope is retained: T gets its test write allowlist; I gets the contract write scope with T-written files re-mounted read-only.
- Direct Git commands are BLOCKED because DockerHost masks Worktree `.git` and does not mount host Git metadata. Playtest commands are BLOCKED when `.stagent/{contracts,evidence,releases}` resolves outside the permitted Worktree mount.

## 3. Files and boundaries

New:
- `Dockerfile.verification`
- `Dockerfile.verification.dockerignore` (Dockerfile-scoped build-context filter; does not affect other Docker builds)
- `docker/verification/entrypoint.sh`
- `.github/workflows/verification-image.yml`
- `daemon/worker/sandbox/verification-container-runner.ts`
- `tests/daemon/p1-81-verification-in-container.test.ts`

Modified under explicit scope approvals:
- `daemon/pipeline/orchestrator.ts` — only the two authorized command callsites plus import.
- `daemon/mcp/gateway.ts` — injectable command executor and setter; existing Gateway policy checks remain in place.
- `daemon/worker/sandbox/container-host.ts` — callbacks, bounded-output metadata and exact read-only mount exceptions.
- `daemon/worker/cli-host/docker-container-host.ts` — stream forwarding, PID callback, output bounds, signalled-client cleanup and image-specific mounts.
- `daemon/worker/cli-host/process-host.ts` — stderr line stream.
- `daemon/server.ts` — separate verification-image configuration.

`daemon/runner/command-runner.ts`, Evidence/contract schema, Gateway write tools, Worker dispatch, merger and the existing read-only test files remain unchanged.

## 4. Verification evidence and pending checks

- The ARM64 image build workflow has completed successfully on an earlier PR head. The current PR head still requires its own CI and image-build result.
- New unit coverage exercises secret-file handoff, live output redaction, PID callback, Stagent CLI path rewrite, missing-host/network fail-closed behavior, Git/playtest blocking, and T/I read-only mount exceptions.
- The PR CI, cross-platform test suite and latest image build are pending. Do not treat earlier intermediate workflow success as final PR validation.
- The user's Mac Docker Desktop ARM64 environment has not been exercised by this PR. Daemon process access to Docker context/socket/credentials must be verified in the actual launch mode before claiming end-to-end success.
- No image digest has been published for runtime configuration yet: the PR build is non-publishing. Publishing occurs only from main after a separately approved merge. No merge has been requested or performed.

## 5. Remaining limitations

- The container is a constrained Docker execution environment, not a complete production OS sandbox or security certification.
- Git metadata is deliberately not mounted; direct Git verification commands remain blocked.
- Playtest CLI is conservatively blocked; the runner does not inspect or read `.stagent` and does not expose the main repository.
- A Worktree whose package manifests differ from the image build pair is blocked until a matching image is built and configured.
- Non-protected wildcard read-only / strictly-forbidden scope patterns are blocked if they cannot be safely represented as exact read-only bind mounts; they are never silently ignored.
- Docker Desktop bind-mount, symlink and inode behavior on the user's actual Mac remains unverified.
- Windows/WSL2 and non-ARM64 hosts are not validated.

## 6. P1.73 TOCTOU linkage: T1 and T3

Containerization does **not** replace either item:

- **T1 (fd-level writes):** a container mount boundary constrains the verification subprocess's visible writable paths. It does not make Daemon/Gateway host-side file operations descriptor-relative or atomic, and it does not eliminate races in host-side writes. T1 remains a separate hardening item.
- **T3 (inode recheck):** Docker bind mounts constrain the mounted view but do not make the host's pre-check-to-open sequence atomic, nor protect unrelated host-side path operations. T3 remains a separate hardening item.

This section is an assessment only. Neither T1 nor T3 is implemented or closed by P1.81.

## 7. Acceptance posture — Phase 1 recorded, Phase 2 open

**Phase 1 is recorded complete** in [`p1-81-mac-acceptance-phase1.md`](./p1-81-mac-acceptance-phase1.md): main implementation / CI / published ARM64 image, Mac Daemon image configuration, user-reported P1.81 unit and regression results, and standalone Docker platform / network / read-only capability probes are documented with their evidence classifications.

This is a **phase-level capability record**, not completion of the P1.81 end-to-end DoD. The current state remains **IN_PROGRESS** because no qualifying contract was present in the Mac Daemon (`GET /api/contracts` returned an empty array), no real `SANDBOX_ENFORCED` contract invoked the Orchestrator verification or T/I obligation path, and no live no-image Daemon command was observed to BLOCK without host fallback. T/I phase reports, exact I-phase read-only remount evidence, and contract-path output / cleanup / mount-scope evidence remain open.

The OpenHands model Gateway connection is a separate prerequisite / work item: `daemon/worker/default-worker-registry.ts` is explicitly read-only in the P1.81 task card. It must not be changed under P1.81 without a new task and separate authorization. The #748 merge-authorization evidence gap is separately recorded as DB-GOV-01 and is not ratified by this report.

Any Git / playtest / lockfile limitation above remains an explicit BLOCKED path, not a silent host fallback. No Evidence schema change, independent acceptance, evidence elevation, P1.73 debt cancellation, or task completion is claimed.


## 8. Follow-up implementation hardening (2026-12-13)

A code review of the initial implementation identified and corrected the following before acceptance:

- The Gateway command executor is now scoped to one awaited verification operation and restored in finally; the verification backend cannot remain installed for later unrelated Gateway commands.
- The I-phase obligation runner re-mounts the exact T-phase test files recorded by Gateway as read-only, in addition to contract read-only and phase-forbidden paths. Absolute deny paths outside the sole mounted Worktree are excluded from mount construction because they are not reachable from the container.
- Docker verification uses --pull=never; an absent local digest-pinned image is therefore blocked instead of causing an implicit daemon-side registry pull.
- The verification host adds an ephemeral /work/node_modules tmpfs overlay. The image entrypoint links the image-owned Linux ARM64 dependency tree into that overlay so both npm executable resolution and Node ESM imports resolve dependencies from the image, not the host Worktree.
- The configured image is restricted to ghcr.io/he18718143986-design/ide-verification@sha256:<64 lowercase hex>.
- Docker Host timeout timers are cleared after process completion. Process-start observer failure stops the Docker client and is not reported as a successful execution; asynchronous Node spawn errors (such as Docker CLI ENOENT/EACCES) are classified as HOST_UNAVAILABLE/BLOCKED rather than ordinary test failures; output-observer exceptions do not rewrite the actual command exit status.
- The image workflow now loads the PR-built ARM64 image and runs an offline smoke test for process.arch, ESM package resolution, npx resolution, and the P1.81 test file.

These changes are in commit 833849cb4c71307c11dd4d0322717710ef6b55be.

**Evidence status:** the follow-up commit has been pushed to the existing Draft PR. Its CI and ARM64 image/smoke workflow are queued. Until those checks finish and Tina's Mac Docker Desktop ARM64 execution is performed, no claim is made that the end-to-end runtime path has passed.


## 9. Final review corrections after the first hardening commit

- The I-phase runner uses the exact T-phase test paths recorded by the T/I overlay / Gateway write tracking as read-only remounts. Absolute deny paths outside the Worktree are omitted from the mount list because the container receives only the Worktree root.
- Docker CLI asynchronous spawn failures are explicitly mapped to HOST_UNAVAILABLE / BLOCKED. Node's spawn ENOENT/EACCES errors arrive on the ManagedProcess error/exit path rather than necessarily throwing synchronously; a regression test now covers this.
- A regression test verifies that the Gateway command executor is restored after the scoped verification operation.
- Current implementation head: c43a5c22d00b5e59654d9855cf70e1c150165e13.
- CI and the PR ARM64 image/runtime smoke workflow remain queued at the time of this update. They have not been counted as passing.

- Follow-up: the verification host also mounts `/work/.tmp` as a separate ephemeral tmpfs for the Vitest global-setup scratch directory; the PR smoke workflow provisions its mountpoint before starting the read-only Worktree container.


## 11. Post-merge acceptance reconciliation (2026-12-16)

### 11.1 Main-branch implementation and CI facts

The implementation PR [#748](https://github.com/he18718143986-design/IDE/pull/748) is merged. Its merge commit is `d24944d615f7fc62c25c73677813c48280c4f6c2` (2026-12-13). The associated main CI run [49107777996](https://github.com/he18718143986-design/IDE/actions/runs/49107777996) completed successfully with all 16 returned jobs passing, including Ubuntu / macOS / Windows unit, lint, typecheck and slow-test jobs, plus Docs, Knowledge and Performance gates.

The main verification-image workflow [49107778033](https://github.com/he18718143986-design/IDE/actions/runs/49107778033) completed successfully and published the immutable Linux ARM64 image:

```sh
STAGENT_VERIFICATION_IMAGE=ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead
```

This is the published image for main commit `d24944d6`. The later P1.81a pull-request image workflow [49602729171](https://github.com/he18718143986-design/IDE/actions/runs/49602729171) is a PR smoke build with `push: false`; its local build digest is not a published GHCR image and must not be substituted into the production Daemon setting.

### 11.2 Mac field evidence reported; Daemon-driven T/I acceptance remains open

Tina supplied the following Mac field results for the 2026-12-15 run (reported local time 18:46–18:52). The phase-level record is in [`p1-81-mac-acceptance-phase1.md`](./p1-81-mac-acceptance-phase1.md). These are recorded as **user-reported field evidence**; the terminal transcript, sanitized Daemon logs, and Docker command output were not attached to this repository PR and have not been independently reproduced here.

| Check | Reported result | Evidence classification |
|---|---|---|
| Source baseline | `main` @ `d24944d6` | User-reported local Git output |
| Verification image | Full digest `ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead`; image inspect reported `linux/arm64` | User-reported Docker pull / inspect |
| Daemon process configuration | New Daemon PID `78691`, port `3001`; process environment contained the full `STAGENT_VERIFICATION_IMAGE` digest; `stagent status` reported running | User-reported process and CLI output |
| P1.81 focused unit test | `14/14` passed | User-reported local Vitest output |
| P0.3a / P0.3b / P1.36 regression suite | `24/24` passed (10 + 6 + 8) | User-reported local Vitest output |
| Standalone Docker platform probe | Container reported `linux/arm64`, not host `darwin/arm64` | Direct Docker probe; not a Stagent Orchestrator invocation |
| Standalone network probe | `--network none` blocked the probe | Direct Docker probe; not a contract-level execution |
| Standalone read-only mount probe | Write attempt against a read-only mount was rejected | Direct Docker probe; not proof of the P1.81 I-phase remount path |
| Missing-image fail-closed | P1.81 unit test for missing verification-host configuration reported BLOCKED / no host fallback | Unit-test evidence; not a live command submitted to a no-image Daemon |

The Daemon process itself was brought up with the expected image digest in its environment. This is useful Mac launch/configuration evidence and closes the prior question of whether the setting reached the intended process. It does **not**, on its own, prove that the real Orchestrator selected that verification host for an actual contract command.

#### Remaining runtime evidence

The attempted contract submission through the Daemon API did not reach a valid contract endpoint. The CLI `stagent check obligations` only classifies an existing report; it does not initiate T/I execution. The subsequent Docker commands directly exercised the image's platform, network namespace, and read-only mount behavior, but bypassed the Stagent contract → Orchestrator → Gateway → verification-container call path.

Consequently, this session does **not** establish:
1. A real `SANDBOX_ENFORCED` verification command issued by Stagent ran in the configured verification container.
2. A real T phase generated and executed its obligation test through the verification host, followed by an I phase in which the exact T-written test file was re-mounted read-only.
3. A real command submitted to a Daemon running without `STAGENT_VERIFICATION_IMAGE` returned BLOCKED without host execution. The reported negative result is from the unit test, not a live no-image Daemon invocation.
4. Live Stagent-run evidence for bounded/redacted output, Docker-client/container cleanup, and the actual contract-scoped mount set.

The separate P1.81a Mac ARM64 13/13 result remains evidence for P1.81a's entrypoint NUL cases only; it is not a substitute for the missing P1.81 Orchestrator/T/I acceptance.

Reported environment: macOS `27.2.0`, Docker `29.6.1`, Engine `29.0.1`. Preserve sanitized terminal transcripts and Daemon/container metadata in a follow-up evidence record. Do not include tokens, secret values, or contents from `.stagent/`.

### 11.3 #748 merge-authorization evidence gap

P-552 (2026-12-13) and the active TASK-P1.81 card state that the authorization covered construction only and **did not include PR merge authorization**; the card requires Tina's separate approval before merge.

The GitHub records inspected for PR [#748](https://github.com/he18718143986-design/IDE/pull/748) show:

- `merged_at`: `2026-12-13T12:09:50Z`
- `merge_commit_sha`: `d24944d615f7fc62c25c73677813c48280c4f6c2`
- `merged_by`: `he18718143986-design`
- `auto_merge`: `null`
- Submitted PR reviews returned by the reviews endpoint: **0**
- PR conversation comments / issue comments returned by the queried endpoints: **0**

The merge commit's committer identity is `GitHub <noreply@github.com>`; that identity alone does not establish that GitHub auto-merge was enabled. The PR API instead identifies the merge actor in `merged_by` and reports `auto_merge: null`.

Within the GitHub PR review, conversation, and comment records inspected, no separate pre-merge approval is present. This is an **authorization evidence gap / governance exception** against the approval condition recorded in P-552. It does not prove that no approval could have been communicated outside GitHub; no such external record was supplied or verified during this audit.

Do not rewrite P-552, do not backdate or fabricate a pre-merge approval, and do not represent this documentation PR as ratification of #748. The exception remains open for Tina's separate disposition or provision of the original contemporaneous approval evidence.

### 11.4 Status decision

TASK-P1.81 remains `IN_PROGRESS`.

The main implementation, 16-job main CI, published immutable ARM64 image, and the user-reported Mac process/configuration, unit/regression, and standalone Docker probe checks are recorded. Those results establish meaningful partial field validation, but do not establish the production Stagent Orchestrator path for verification + T/I obligations, a live no-image Daemon BLOCKED result, or the output/cleanup/scope behavior through an actual contract invocation.

The separate #748 merge-authorization evidence gap is recorded as a governance exception and remains unresolved. Neither technical test success nor this documentation update supplies retroactive merge authorization. T1 / T3 remain outside TASK-P1.81 and are not closed by the container implementation. No task status is upgraded by this addendum.

## 10. Post-merge status update (2026-12-13)

The implementation PR [#748](https://github.com/he18718143986-design/IDE/pull/748) was merged into main at commit d24944d615f7fc62c25c73677813c48280c4f6c2 (2026-12-13 12:09:50Z).

GitHub Actions for that main commit:
- CI run [49107777996](https://github.com/he18718143986-design/IDE/actions/runs/49107777996): completed successfully; all 16 returned jobs completed successfully.
- Verification Container Image run [49107778033](https://github.com/he18718143986-design/IDE/actions/runs/49107778033): build-linux-arm64 completed successfully.

These results supersede the earlier statements in §§4 and 9 that PR CI / image build were queued or pending. They do not supersede the runtime evidence limitations below:
- Tina's Mac Docker Desktop ARM64 end-to-end execution has not been evidenced in the repository materials reviewed for this update.
- The actual production Daemon environment's STAGENT_VERIFICATION_IMAGE value and digest were not verified here.
- Missing image / Docker-unavailable BLOCKED behavior is covered by code-level tests and CI, but local runtime behavior still requires the Mac acceptance run.
- P0.3a, P0.3b, P1.36 and full cross-platform acceptance must be tied to explicit run evidence before the task is marked complete.
- T1 / T3 remain outside P1.81 implementation and remain open.

Merge authorization audit: P-552 and the TASK-P1.81 approval note record that merge was not authorized by the construction approval and required separate approval. Since #748 is now merged, the pre-merge approval record must be located and cited before the governance record is considered reconciled. This addendum does not infer that such approval existed.

Accordingly, TASK-P1.81 remains IN_PROGRESS until the Mac runtime acceptance, remaining task-card DoD and authorization-record reconciliation are completed. CI success and PR merge alone do not satisfy those conditions.
