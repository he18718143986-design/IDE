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




## 12. Daemon execute integration and merge record — PR #769 (2026-12-19)

### 12.1 Merge facts

PR [#769](https://github.com/he18718143986-design/IDE/pull/769), `fix(p1-81): bind Daemon verification commands to contract aliases`, was squash-merged into `main` at **2026-12-19T01:40:57Z**.

- PR head: `e7e553137a4a2fc35357d2dc7056a2b4afff7ee6`.
- Merge commit / then-current `main` HEAD: `789b7c5f25b99d8e07428bd3dd47fcdc6481fc5a`.
- GitHub reports PR state `closed`, `merged=true`, base `main`.
- The merge commit signature is reported as verified by GitHub.
- The PR's required CI checks were reported green before merge (15/15).
- Local field validation reported on the PR: Daemon Docker integration suite **16/16 passed** against the earlier implementation head; after final formatting, the combined Daemon integration + container mount-scope run was **33/33 passed**. These are local-run results, distinct from GitHub Actions.

### 12.2 Scope delivered

The merge binds the canonical contract command alias through the Orchestrator → Gateway internal verification call so command-scoped environment-file grants are applied to the intended alias. Gateway verifies the supplied executable against the alias contract and preserves the external Worker alias / constrained-extra-argument validation path.

The merged acceptance coverage exercises the real Daemon HTTP execute route both with missing verification-image configuration (fail-closed BLOCKED, no host fallback) and with the pinned Linux ARM64 verification image, including a genuine `SANDBOX_ENFORCED` Worker witness seeded through the Orchestrator using a test-only fixed Docker adapter. It also covers Evidence redaction / bounded output, mount witness metadata, read-only enforcement, and container cleanup. The test-only adapter is not evidence that production OpenHands/model Gateway behavior was changed or validated.

### 12.3 Status and remaining work

**TASK-P1.81 remains `IN_PROGRESS`.** #769 closes the command-alias / Daemon execute integration gap; it does not close the outstanding production contract-path and end-to-end acceptance obligations recorded in §7 and §11.4.

Do not repeat the implementation or test work already merged in #759 (v3.5 SANDBOX_ENFORCED integration probes), #761 (T-phase read-only mount-mode propagation), #765 (macOS D-4 replay timeout diagnosis/fix), or #769 (Daemon execute / command-alias integration). Their merges are historical implementation facts, not substitutes for the remaining acceptance evidence.

Next work is evidence-first and must use the actual supported contract submission path:
1. Establish a valid `SANDBOX_ENFORCED` contract in the Mac Daemon and capture the contract identity / sanitized API response. Do not infer contract creation or execution from an empty contract list or from `stagent check obligations`.
2. Drive a real contract command through Daemon → Orchestrator → Gateway → configured verification container, and retain sanitized Evidence / Daemon logs demonstrating the selected image digest, Linux ARM64 runtime, bounded and redacted output, actual mount set, and cleanup.
3. Demonstrate the T then I obligation lifecycle through that same contract path, including the exact T-written test file being re-mounted read-only for I. #759's integration probes remain separate evidence and must not be overstated as Mac production-runtime evidence.
4. Run a separate live no-image Daemon case and prove the command returns BLOCKED with no host fallback marker or host execution.
5. Reconcile the collected artifacts against the existing DoD before changing task status. Keep T1 / T3 and DB-GOV-01 outside this task's closure decision.

Evidence handling: preserve sanitized terminal transcripts, request/response metadata, Daemon/container lifecycle identifiers, and immutable image digest. Never record tokens, secret values, or `.stagent/` contents. Classify each result as GitHub CI, local test, user-reported field evidence, or independently reproduced runtime evidence; do not merge these evidence classes.

## 13. Read-only audit: historical P1.81 acceptance JSON is not an executable contract (2026-12-19)

### 13.1 Audited record and explicit conclusion

The local read-only inspection reported one contract-directory JSON matching the P1.81 acceptance record:

- File: `.stagent/contracts/p181-acceptance-20261213-225147-7b09cd93.json`
- Record ID: `p181-acceptance-20261213-225147-7b09cd93`
- `created_at`: `2026-12-13T14:51:47.000Z`
- Top-level `enforcement`: `SANDBOX_ENFORCED`
- `baseline_ref`: `d24944d615f7fc62c25c73677813c48280c4f6c2`
- Metadata identifies the purpose as P1.81 acceptance and records the pinned verification-image digest used by the earlier field setup.

**Disposition: this historical acceptance JSON is not an authoritative SoftwareContract and must not be used as the execution basis for P1.81.** Its filename, metadata, image digest and top-level `enforcement` value do not confer contract validity, approval, or execution authority.

### 13.2 Why ContractStore does not treat it as a formal contract

The inspected JSON has no `schema_version`, `contract_revision`, `creator`, `worker_spec`, `lifecycle_state`, `intent`, `authorization`, `verification_spec`, or `approval` in the required SoftwareContract structure.

The current loader behavior is decisive:

1. `ContractStore.list()` scans `.stagent/contracts/*.json`, but includes only entries that `get()` can load.
2. `needsV13Migration(raw)` returns true only for a JSON object whose `schema_version` is exactly `1.2.0`.
3. The acceptance JSON has no `schema_version`, so it does not enter the v1.2.0 → v1.3.0 migration path. Calling that migration on this record would reject the unsupported/missing version; it is not a general-purpose field synthesizer.
4. The non-migration path parses the record against `softwareContractSchema`; the missing required fields prevent it from becoming a formal contract. `get()` returns null for the parse failure, so `list()` omits it.

This explains why the earlier authenticated Daemon contract-list query returned an empty list without proving that the contracts directory contained no JSON files.

### 13.3 Authorization, binding and scope findings

- The record's top-level `enforcement` is not `worker_spec.control_mode`. The latter is the authoritative required Worker field and must be one of `GATEWAY_ENFORCED`, `SANDBOX_ENFORCED`, or `UNCONTROLLED_EXTERNAL`.
- The record has no formal `approval`, `lifecycle_state`, or `scheme_binding`; therefore no current approval or frozen-scheme binding is established by this JSON.
- Its `baseline_ref` equals the #748 implementation merge commit SHA. It is not a `scheme_binding.snapshot_digest` or `scheme_binding.plan_digest`, and must not be interpreted as either.
- The recorded writable path `tests/fixtures/p181-acceptance-test.txt` is nested under the recorded read-only path `tests/`. This is a scope conflict requiring resolution before any future test contract can be considered. *Evidence limit:* this overlap is a historical finding from the local inspection; the raw contract JSON was not re-read in the 2026-12-20 independent review, so it is not independently confirmed (see §13.4, E-03).
- **Evidence source / reproducibility limit:** these two archive status summaries came from the local read-only baseline-archive inventory performed for this audit on 2026-12-19. The PR audit record did not preserve the archives' exact filenames/paths or attach their raw contents, so the two records cannot be independently re-opened or reproduced from this PR alone. Treat the statuses below as locally observed audit evidence, not as independently verified repository artifacts. No archive was modified.
- In that local inventory, both inspected baseline archives were reported as `pending_review`, with `accepted_at: null` and `grants_construction: false`. The later archive's `phase: done` describes completion of the inventory, not acceptance or construction authorization. Its macOS sandbox probe is not Linux ARM64 contract-execution evidence.
- The local inventory did not establish a matching current frozen scheme snapshot and binding for this record.

No contract was created, migrated, approved, signed, or executed during this audit. No Daemon restart or token access was performed.

### 13.4 Evidence limits recorded by the 2026-12-20 independent review

A later independent read-only review of this PR assessed the items below as **INCONCLUSIVE**. They remain locally observed audit records; this PR does not upgrade them to independently verified facts, and no historical material was regenerated or modified to fill the gap.

- **E-01 — historical acceptance JSON (INCONCLUSIVE):** the independent review did not obtain the raw content of `.stagent/contracts/p181-acceptance-20261213-225147-7b09cd93.json`. The field observations in §13.1–§13.3 are from the earlier local inspection only. Regardless, the record must not be used as the execution basis for a current formal contract.
- **E-02 — baseline archives (INCONCLUSIVE):** the identity and raw content of the two baseline archives were not independently re-checked. Their status summaries in §13.3 are local observations or historical audit records supplied by the implementer, not reproducible repository artifacts.
- **E-03 — historical scope overlap (INCONCLUSIVE):** the writable `tests/fixtures/p181-acceptance-test.txt` versus read-only `tests/` overlap was not confirmed by an independent read of the raw contract. It remains a historical audit finding.

The source-code conclusions in §13.2 and §14 (schema version, loader behavior, migration trigger, binding and side-effect semantics) were checked against repository source and are not affected by these limits.

## 14. Read-only review: prerequisites and hazards for a future P1.81 test contract

This section is a design review only. It is not an instruction to call the contract API, create a contract, or begin execution.

### 14.1 Current SoftwareContract shape

The current source declares `SOFTWARE_CONTRACT_SCHEMA_VERSION = 1.3.2`. A new candidate must be designed against the current `softwareContractSchema`, not the historical acceptance JSON. Top-level structure the schema validates (see the required/defaulted distinction below):

- Identity/version: `contract_id`, `schema_version`, `contract_revision`, `created_at`, `creator`.
- Worker: `worker_spec.adapter_id`, `runtime_kind`, `control_mode`, and `adapter_version`. For this test objective, the intended control mode must be explicitly `SANDBOX_ENFORCED` here—not in a top-level custom field.
- Lifecycle and intent: `lifecycle_state`; `intent.title`, `description`, non-empty `acceptance_criteria`, and evidence-based `risk_level`.
- Authorization: `authorization.git`; `file_system_scope.writable_paths` (required, non-empty); `cost_limits` (required, no schema default); and the schema-defaulted fields listed below.
- Verification: `verification_spec.commands` (or the schema's explicitly permitted manual-confirmation alternative).
- Approval: `approval`, with lifecycle/approval combinations validated together by the state machine.

**Schema-required versus schema-defaulted authorization fields.** The schema provides defaults for some authorization fields, so they need not be present in the input JSON (`src/lib/contract.schema.ts`, `softwareContractSchema` → `authorization`):

- `file_system_scope.readonly_paths` and `file_system_scope.strictly_forbidden_paths` default to empty arrays (`.default([])`).
- `budget_limits` defaults to the schema-defined object `{ max_file_modifications: 10, max_total_diff_lines: 2000, max_duration_seconds: 1800, max_verification_retries: 3 }`.
- `execution_permissions` defaults to the schema-defined object `{ allowed_commands: [], allowed_environment_variable_names: [], network_policy: "DENY", dependency_changes_allowed: false }`.

For audit readability, a future test contract may state these fields explicitly. That is an audit convention for test contracts, not a schema requirement, and it does not change the schema's input requirements.

For schema 1.3.2, `authorization.git.allowed_operations`, `forbidden_flags`, and `enforce_clean_base` must be explicit; `forbidden_flags` must include all five mandatory flags (`--force`, `-f`, `--hard`, `--amend`, `--no-verify`). Do not rely on defaults to satisfy the v1.3.x explicit-authorization invariant.

A normal pending candidate uses the legal pair `PENDING_APPROVAL / PENDING_REVIEW`; a draft uses `DRAFT / DRAFT`. An execution-capable lifecycle requires `approval.status = APPROVED`. Do not manufacture an `APPROVED` status or legacy approver identity.

### 14.2 Frozen-scheme binding requirements

The bound path requires an actual frozen snapshot identified by its `confirmation_id`. The snapshot reader accepts supported versions, but the dispatch-binding gate requires the current schema 1.2 snapshot with both a `scope_plan` and the graveyard authority data. A merely readable 1.0/1.1 snapshot is insufficient for that dispatch gate.

The service-generated `scheme_binding` consists of:

- `confirmation_id`
- `snapshot_digest` copied from the frozen snapshot's `digest`
- `plan_digest` copied from `snapshot.scope_plan.plan_digest`

The binding is written by the confirmation-based creation path and is immutable after it is stored. Dispatch subsequently re-reads the snapshot and checks both digests and the contract projection against the ScopePlan, including writable paths, strictly-forbidden paths, verification commands and budget limits. A `baseline_ref` or Git commit SHA cannot substitute for this binding.

Before any future signing/creation attempt, a read-only preflight must identify the exact current `confirmation_id`, verify snapshot status/version/digests, and compare the complete ScopePlan projection. This audit has not yet established such a candidate snapshot for the P1.81 test.

### 14.3 Approval is coupled to execution: critical API side effect

The current `POST /api/contracts` route parses and saves the contract, sets `creation_mode` server-side, and—when the submitted lifecycle is `PENDING_APPROVAL`—immediately calls `orchestrator.admit()`.

For a `SEALED_SPEC` contract, admission may automatically approve when the writable scope has no protected-file intersection, or when all intersecting files have been approved in the current round **and** no current-round denial record exists. Any current-round denial takes precedence over approvals and cannot be masked by files that are already approved. This is existing source behavior, not something added by this PR: `daemon/pipeline/orchestrator.ts` computes `deniedThisRound`, `allApproved`, and `wouldAutoApprove = verdict.files.length === 0 || (allApproved && deniedThisRound.length === 0)`, and a non-empty `deniedThisRound` blocks auto-approval (admission returns `NEEDS_APPROVAL` without opening a new approval card). That auto-approval path calls `approve()`. The approval path transitions the contract to `PREPARING / APPROVED`, creates the task Worktree, prepares dependencies, transitions to `EXECUTING`, prepares the dispatch gate, and issues the execution token. Thus, creating a pending sealed contract can cause construction to begin as part of the same request. The create route also performs contract-stub terminal bookkeeping (`signed`) when a stub is associated, and adds the contract to the Daemon's active-contract list; this is another reason it is not a dry-run or draft-validation endpoint.

If admission requires human review, the explicit approve route rechecks the supplied confirmation snapshot and Demo gate, then calls the same `orchestrator.approve()` path. Approval is therefore not a metadata-only action: it starts preparation and may advance into execution.

**Safety consequence:** do not use `POST /api/contracts` as a supposedly harmless draft-validation endpoint, and do not call either creation or approval routes under the current read-only authorization. A future live contract requires a separate, explicit authorization that acknowledges this create/admit/approve side effect and defines exactly which execution may begin.

### 14.4 Conditions to satisfy before proposing a live test

1. Identify a genuinely current P1.81 test task and establish its approved scope and risk from the authoritative task record. Do not lower the risk rating merely to qualify for a Fast Path; the parent TASK-P1.81 has been recorded as MEDIUM in the prior task audit.
2. Resolve the `tests/` read-only versus `tests/fixtures/` writable overlap. The final writable, read-only and strictly-forbidden scopes must be internally consistent and exactly match the frozen ScopePlan.
3. Locate and independently inspect the current schema-1.2 FROZEN snapshot, its `confirmation_id`, `digest`, `scope_plan.plan_digest`, and graveyard data. If no qualifying snapshot exists, stop; do not reuse an unrelated historical snapshot.
4. Prepare a candidate SoftwareContract 1.3.2 with explicit `worker_spec.control_mode = SANDBOX_ENFORCED`, complete authorization, narrow verification commands, budgets, and a legal pending state. Validate it offline/read-only against the source schema and snapshot projection; do not persist it.
5. Review the protected-file admission result and the create-time automatic-admission behavior before authorizing any API operation. Ensure the user explicitly understands that the request may proceed into Worktree preparation and execution.
6. Only after a separate explicit execution authorization may a real contract be created and approved through the supported path. Capture the contract identity, returned lifecycle/approval pair, binding, and sanitized admission result. Then execute only the approved test steps and preserve the runtime evidence required by §12.3.
7. Reconcile all artifacts against the existing P1.81 DoD. Keep TASK-P1.81 `IN_PROGRESS` until the real contract-path T/I run, exact I-phase read-only remount, and live no-image Daemon BLOCKED case are evidenced.

**Current disposition:** no qualifying live test contract has been established. The historical acceptance JSON is excluded as an execution basis. The next permissible activity is continued read-only identification of a real frozen snapshot and a task whose risk/scope can support the test—not contract creation or execution.
