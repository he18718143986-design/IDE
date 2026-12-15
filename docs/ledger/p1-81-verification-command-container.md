# P1.81 — Verification Commands in Container

> **Status as of 2026-12-16: implementation PR #748 is merged; TASK-P1.81 remains IN_PROGRESS.** The main-branch implementation and CI are established, but Mac Docker Desktop ARM64 end-to-end runtime evidence and merge-authorization reconciliation remain open. This report is not an independent acceptance, security certification, or debt-closure record; it does not imply merge approval.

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

## 7. Acceptance posture

P1.81 remains **IN_PROGRESS** until the current PR head has green CI and the user's Mac Docker Desktop ARM64 end-to-end check is completed. Any Git/playtest/lockfile limitation above remains an explicit BLOCKED path, not a silent host fallback.

No Evidence schema change, no independent acceptance, no elevation of evidence, and no cancellation of P1.73 debt is claimed.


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

### 11.2 Mac runtime acceptance remains open

The recorded Mac ARM64 13/13 result in [P1.81a's report](./p1-81a-entrypoint-nul-fix.md) validates the entrypoint NUL-detection cases for the separate P1.81a change. It is not the P1.81 Daemon + Docker Desktop end-to-end acceptance.

The following P1.81 field evidence is still required on Tina's Mac:

1. Confirm Docker Desktop is running with an ARM64 Linux engine and can pull the published digest above.
2. Launch the actual Daemon with `STAGENT_VERIFICATION_IMAGE` set to that full digest and with `STAGENT_DISABLE_CONTAINER` unset. The environment must be present in the Daemon process, not merely in an unrelated Terminal.
3. Run a controlled `SANDBOX_ENFORCED` contract through the real application, covering both a verification command and T/I obligation-test command. Confirm the actual command process runs in the Linux ARM64 verification container, with the expected network / capability / PID limits and only the contracted Worktree mount view.
4. In a separate non-destructive negative run, remove or invalidate the verification-image configuration (and separately exercise Docker-unavailable behavior). The command must report BLOCKED and must not execute the same probe on the host.
5. Confirm output is bounded and redacted, the Docker client/container is cleaned up, and T/I write permissions plus read-only remounts behave as contracted.
6. Preserve the command transcript, image digest, sanitized Daemon output, and observed container metadata as acceptance evidence. Do not include tokens, secret values, or contents from `.stagent/`.

The published digest can be checked locally before launching the Daemon:

```sh
export STAGENT_VERIFICATION_IMAGE='ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead'
unset STAGENT_DISABLE_CONTAINER
docker pull "$STAGENT_VERIFICATION_IMAGE"
docker image inspect "$STAGENT_VERIFICATION_IMAGE" --format '{{.Os}}/{{.Architecture}} {{json .RepoDigests}}'
```

Expected platform: `linux/arm64`. The real Daemon must then be launched from the same shell / environment. A successful image pull or standalone image smoke test is not a substitute for the actual Daemon acceptance.

### 11.3 Merge-authorization reconciliation

P-552 and the TASK-P1.81 approval boundary explicitly state that construction authorization did not include merge authorization. GitHub confirms that #748 is merged; the PR conversation and review lists currently contain no separate approval comment or submitted review. This repository evidence does not establish whether a separate approval was given outside GitHub. Do not infer approval or rewrite the historical record. Locate and cite the original explicit approval if it exists; otherwise record the merge as a governance deviation with Tina's direction. This audit item remains open.

### 11.4 Status decision

TASK-P1.81 remains `IN_PROGRESS`. The implementation PR and main CI are complete, but the Mac Docker Desktop ARM64 Daemon acceptance and authorization-record reconciliation are not evidenced as complete. T1 / T3 remain outside this task and are not closed by the container implementation. No task status is upgraded by this addendum.
