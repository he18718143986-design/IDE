import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createTaskWorktree,
  listWorktrees,
} from "../../daemon/git/worktree-manager";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import { AdapterRegistry } from "../../daemon/worker/adapter-registry";
import {
  DockerContainerHost,
  parseContainerId,
} from "../../daemon/worker/cli-host/docker-container-host";
import type { WorkerRunResult } from "../../daemon/worker/ai-worker";
import {
  E_ADAPTER_SANDBOX_LOCKED,
  WorkerDispatchError,
  type WorkerDispatchFactory,
} from "../../daemon/worker/worker-dispatch";
import {
  runInSandbox,
  sandboxWitness,
  type ContainerHostPort,
  type SandboxRunCallbacks,
  type SandboxRunInput,
  type SandboxRunOutcome,
  type SandboxMountMode,
} from "../../daemon/worker/sandbox/container-host";
import {
  normalizeRunReport,
  classifyRun,
} from "../../src/lib/verification/obligations";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";

const ENABLED = process.env["P1_81B_ENABLE_INTEGRATION_TEST"] === "1";
const PROBE_ADAPTER_ID = "stagent.probe.sandbox.p1-81b";
const WORKER_IMAGE =
  "node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070";
const VERIFICATION_IMAGE =
  "ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead";
const IMPLEMENTATION_PATH = "fixtures/p181b-r3-subject.ts";
const OBLIGATION_PATH = "tests/stagent/A-P181B-R3.test.ts";

const PROBE_CAPABILITY = {
  adapter_id: PROBE_ADAPTER_ID,
  protocol_version: "1.0.0",
  model_metering_source: "LOCAL_ESTIMATE" as const,
  tool_interception_supported: false,
  filesystem_permissions: "DIRECT_UNCONTROLLED" as const,
  command_permissions: "UNRESTRICTED_SHELL" as const,
  cancellation_supported: true,
  session_recovery_supported: false,
  network_requirements: "EXPLICIT_ONLY" as const,
  platform_support: ["darwin-arm64", "linux-x64"] as Array<
    "darwin-arm64" | "linux-x64"
  >,
  known_limitations: [
    "Test-only deterministic adapter; no model or external provider request.",
    "All execution is delegated to runInSandbox and a real Docker ContainerHost.",
  ],
};

type InspectedMount = {
  Type?: string;
  Source?: string;
  Destination?: string;
  Mode?: string;
  RW?: boolean;
};

type DockerRunInspection = {
  containerName: string;
  containerId?: string;
  argv: string[];
  inspect?: {
    containerId: string;
    platform?: string | undefined;
    networkMode?: string | undefined;
    exitCode?: number | undefined;
    mounts: InspectedMount[];
  };
  inspectError?: string;
  cleanupError?: string;
};

type RecordedRun = {
  input: SandboxRunInput;
  outcome?: SandboxRunOutcome;
  dockerRuns: DockerRunInspection[];
  error?: string;
};

let dispatchFactoryCalls = 0;
let workerRunCalls = 0;
let testRepoRoot: string | undefined;
let currentCase = "unset";
let workerHost: RecordingContainerHost | undefined;
let verificationHost: RecordingContainerHost | undefined;

class ProbeSandboxAdapter {
  constructor(private readonly host: ContainerHostPort) {}

  async run(
    task: {
      contract: SoftwareContract;
      worktree_root: string;
      mountMode?: SandboxMountMode | undefined;
    },
    signal?: AbortSignal,
  ) {
    // Match the production adapter contract: an explicit phase mode wins;
    // I-phase calls without an override retain writable-scope inference.
    const writablePaths =
      task.contract.authorization.file_system_scope.writable_paths ?? [];
    const isTPhase = writablePaths.length === 0;
    const effectiveMountMode =
      task.mountMode ?? (writablePaths.length > 0 ? "scoped" : undefined);
    const input: SandboxRunInput = {
      worktreeRoot: task.worktree_root,
      networkPolicy: "DENY",
      timeoutMs: 60_000,
      ...(effectiveMountMode === undefined
        ? {}
        : { mountMode: effectiveMountMode }),
      argv: isTPhase
        ? [
            "sh",
            "-c",
            "test -r /work/package.json && test -r /work/tests/stagent/A-P181B-R3.test.ts && printf 'P181B T read probe\\n'",
          ]
        : [
            "node",
            "-e",
            "require('node:fs').writeFileSync(process.argv[1], process.argv[2])",
            "/work/fixtures/p181b-r3-subject.ts",
            "export const probeSubject = (): string => 'green';",
          ],
      ...(effectiveMountMode === "scoped"
        ? { scope: { writable_paths: [...writablePaths] } }
        : {}),
    };

    const outcome = await runInSandbox(this.host, input, signal);
    const witness = sandboxWitness(this.host, input, outcome);
    return {
      outcome,
      witness,
      log: [
        isTPhase ? "probe:T:read-only-command" : "probe:I:write-implementation",
      ],
    };
  }
}

const probeSandboxDispatchFactory: WorkerDispatchFactory = (context) => {
  dispatchFactoryCalls += 1;
  return {
    run: async (signal): Promise<WorkerRunResult> => {
      workerRunCalls += 1;
      const host = context.containerHost;
      if (host === undefined) {
        throw new WorkerDispatchError(
          E_ADAPTER_SANDBOX_LOCKED,
          PROBE_ADAPTER_ID,
          "Probe Worker has no ContainerHostPort; local fallback is forbidden",
        );
      }
      const adapter = new ProbeSandboxAdapter(host);
      const result = await adapter.run(
        {
          contract: context.contract,
          worktree_root: context.worktreeRoot,
          mountMode: context.mountMode,
        },
        signal,
      );
      if (result.outcome.via !== "exit" || result.outcome.exitCode !== 0) {
        throw new Error(
          "Probe Worker container failed: " +
            result.outcome.via +
            "/" +
            String(result.outcome.exitCode),
        );
      }
      return {
        applied: true,
        changes: [],
        log: result.log,
        usage: { inputTokens: 0, outputTokens: 0 },
        blockers: [],
        sandbox: result.witness,
      };
    },
  };
};

function makeRegistry(): AdapterRegistry {
  const registry = new AdapterRegistry();
  registry.register(
    {
      declaration: PROBE_CAPABILITY,
      kind: "CLI",
      // Ordinary error text follows the registered OpenHands capability-carrier pattern.
      // It is not marked has_executor:false and does not contain E_*_NO_EXECUTOR.
      run: async () => {
        throw new Error(
          "capability carrier; execute through the registered dispatchFactory",
        );
      },
    },
    "SANDBOX_ENFORCED",
  );
  registry.registerDispatchFactory(
    PROBE_ADAPTER_ID,
    probeSandboxDispatchFactory,
  );
  return registry;
}

class RecordingContainerHost implements ContainerHostPort {
  readonly kind: string;
  readonly records: RecordedRun[] = [];
  readonly dockerRuns: DockerRunInspection[] = [];
  private available = true;
  private readonly realHost: DockerContainerHost;

  constructor(options: {
    image: string;
    namePrefix: string;
    verificationRuntimeNodeModulesOverlay?: boolean;
  }) {
    this.realHost = new DockerContainerHost({
      image: options.image,
      imagePullPolicy: "never",
      namePrefix: options.namePrefix,
      ...(options.verificationRuntimeNodeModulesOverlay === true
        ? { verificationRuntimeNodeModulesOverlay: true }
        : {}),
      createSync: (args) => this.createAndRecord(args),
      // The production host passes only its strictly validated create ID here.
      // Inspect happens before rm, and rm is attempted even when inspect fails.
      removeSync: (id) => this.inspectAndRemove(id),
    });
    this.kind = this.realHost.kind ?? "docker/unknown";
  }

  setAvailable(value: boolean): void {
    this.available = value;
  }

  isAvailable(): boolean {
    return this.available && this.realHost.isAvailable();
  }

  async run(
    input: SandboxRunInput,
    signal?: AbortSignal,
    callbacks?: SandboxRunCallbacks,
  ): Promise<SandboxRunOutcome> {
    const firstRun = this.dockerRuns.length;
    try {
      const outcome = await this.realHost.run(input, signal, callbacks);
      this.records.push({
        input,
        outcome,
        dockerRuns: this.dockerRuns.slice(firstRun),
      });
      return outcome;
    } catch (error) {
      this.records.push({
        input,
        dockerRuns: this.dockerRuns.slice(firstRun),
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private createAndRecord(args: string[]) {
    const result = spawnSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const nameIndex = args.indexOf("--name");
    const containerName =
      nameIndex >= 0 && typeof args[nameIndex + 1] === "string"
        ? args[nameIndex + 1]!
        : "unknown";
    const containerId =
      result.status === 0 ? parseContainerId(result.stdout ?? "") : null;
    this.dockerRuns.push({
      containerName,
      ...(containerId === null ? {} : { containerId }),
      argv: [...args],
    });
    return {
      status: result.status,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
      ...(result.signal === null ? {} : { signal: result.signal }),
      ...(result.error === undefined ? {} : { error: result.error.message }),
    };
  }

  private inspectAndRemove(id: string) {
    const record = this.dockerRuns.find((entry) => entry.containerId === id);
    let inspectFailure: string | undefined;
    if (!record) {
      inspectFailure =
        "no create record exists for the verified container ID";
    }
    let removeResult:
      | {
          status: number | null;
          stdout: string;
          stderr: string;
          signal: NodeJS.Signals | null;
          error?: Error;
        }
      | undefined;

    try {
      if (!record) {
        throw new Error(inspectFailure);
      }
      const raw = execFileSync("docker", ["inspect", id], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      const parsed = JSON.parse(raw) as Array<{
        Id?: string;
        Platform?: string;
        HostConfig?: { NetworkMode?: string };
        State?: { ExitCode?: number };
        Mounts?: InspectedMount[];
      }>;
      const inspected = parsed[0];
      if (!inspected || inspected.Id !== id) {
        throw new Error(
          "docker inspect returned a different or missing container ID",
        );
      }
      if (!Array.isArray(inspected.Mounts)) {
        throw new Error("docker inspect returned no container Mounts array");
      }
      record.inspect = {
          containerId: inspected.Id,
          ...(inspected.Platform === undefined
            ? {}
            : { platform: inspected.Platform }),
          ...(inspected.HostConfig?.NetworkMode === undefined
            ? {}
            : { networkMode: inspected.HostConfig.NetworkMode }),
          ...(inspected.State?.ExitCode === undefined
            ? {}
            : { exitCode: inspected.State.ExitCode }),
          mounts: inspected.Mounts,
      };
    } catch (error) {
      inspectFailure = error instanceof Error ? error.message : String(error);
      if (record) record.inspectError = inspectFailure;
    } finally {
      try {
        const result = spawnSync("docker", ["rm", "-f", id], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
        removeResult = {
          status: result.status,
          stdout: result.stdout ?? "",
          stderr: result.stderr ?? "",
          signal: result.signal,
          ...(result.error === undefined ? {} : { error: result.error }),
        };
        if (removeResult.status !== 0) {
          const cleanupFailure =
            removeResult.error?.message ||
            (removeResult.stderr ?? "").trim() ||
            `docker rm -f exited with ${String(removeResult.status)}`;
          if (record) record.cleanupError = cleanupFailure;
        }
      } catch (error) {
        const cleanupFailure =
          error instanceof Error ? error.message : String(error);
        if (record) record.cleanupError = cleanupFailure;
      }
    }

    if (inspectFailure) {
      throw new Error(
        "B7 inspect failed for container ID " + id + ": " + inspectFailure,
      );
    }
    if (!removeResult) {
      throw new Error("B7 failed: docker rm -f was not attempted");
    }
    return {
      status: removeResult.status,
      stdout: removeResult.stdout ?? "",
      stderr: removeResult.stderr ?? "",
      ...(removeResult.signal === null ? {} : { signal: removeResult.signal }),
      ...(removeResult.error === undefined
        ? {}
        : { error: removeResult.error.message }),
    };
  }
}

function git(repoRoot: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function makeTemporaryRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "task-p1-81b-v35-"));
  for (const name of ["package.json", "package-lock.json", ".npmrc"]) {
    const source = path.join(process.cwd(), name);
    if (fs.existsSync(source)) {
      fs.copyFileSync(source, path.join(repoRoot, name));
    }
  }

  fs.mkdirSync(path.join(repoRoot, "fixtures"), { recursive: true });
  fs.mkdirSync(path.join(repoRoot, "tests", "stagent"), { recursive: true });
  fs.writeFileSync(
    path.join(repoRoot, IMPLEMENTATION_PATH),
    "export const probeSubject = (): string => 'red';\n",
  );
  fs.writeFileSync(
    path.join(repoRoot, OBLIGATION_PATH),
    [
      "import { describe, expect, it } from 'vitest';",
      "import { probeSubject } from '../../fixtures/p181b-r3-subject';",
      "describe('P1.81b implementation obligation', () => {",
      "  it('turns the implementation green without modifying this test', () => {",
      "    expect(probeSubject()).toBe('green');",
      "  });",
      "});",
      "",
    ].join("\n"),
  );

  git(repoRoot, ["init", "-b", "main"]);
  git(repoRoot, ["config", "user.name", "P1.81b Integration"]);
  git(repoRoot, ["config", "user.email", "p1-81b-integration@example.invalid"]);
  git(repoRoot, ["add", "-A"]);
  git(repoRoot, [
    "commit",
    "-m",
    "test(p1-81b): seed isolated integration repository",
  ]);
  return repoRoot;
}

async function prepareExecutingContract(
  orchestrator: ContractOrchestrator,
  contractId: string,
  withObligation: boolean,
) {
  const acceptanceRefs = withObligation
    ? [
        {
          id: "A-P181B-R3",
          text: "I phase updates only the authorized implementation fixture; the obligation test remains immutable.",
          check: "auto" as const,
        },
      ]
    : [];
  const contract = createContractDraft({
    title: "TASK-P1.81b v3.5 " + contractId,
    description: "Deterministic SANDBOX_ENFORCED integration contract.",
    acceptanceCriteria: [
      "The contract executes only through the registered sandbox worker.",
    ],
    writablePaths: [IMPLEMENTATION_PATH],
    readonlyPaths: [OBLIGATION_PATH],
    // This isolated fixture uses exact deny paths. The current Verification
    // Container path cannot expand glob denies such as .env* when strict
    // read-only mounts are required; that production incompatibility is
    // tracked separately and is not bypassed by adding any writable path.
    strictlyForbiddenPaths: [
      ".env",
      ".env.local",
      ".env.development",
      ".env.development.local",
      ".env.test",
      ".env.test.local",
      ".env.production",
      ".env.production.local",
      ".env.example",
      ".env.sample",
      "package-lock.json",
      "pnpm-lock.yaml",
    ],
    baseBranch: "main",
    targetBranch: "main",
    commands: [
      {
        alias: "test",
        executable: "true",
        args: [],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ],
    workerSpec: {
      adapter_id: PROBE_ADAPTER_ID,
      control_mode: "SANDBOX_ENFORCED",
    },
    supervisorMetadata: {
      suggestion_id: "suggestion-task-p1-81b-v35",
      acceptance_refs: acceptanceRefs,
    },
  });

  contract.contract_id = contractId;
  contract.authorization.git.task_branch = "task/" + contractId;
  contract.authorization.git.task_worktree_branch = "task/" + contractId;

  const store = orchestrator.getStore();
  const saved = store.save(contract);
  expect(() => softwareContractSchema.parse(saved)).not.toThrow();

  store.transition({
    contractId,
    lifecycleState: "PENDING_APPROVAL",
    approvalStatus: "PENDING_REVIEW",
  });
  store.transition({
    contractId,
    lifecycleState: "PREPARING",
    approvalStatus: "APPROVED",
    approvedBy: "p1-81b-test-approver",
    approvedAt: new Date().toISOString(),
    approvedRevision: contract.contract_revision,
  });

  const worktree = await createTaskWorktree({
    repoRoot: testRepoRoot as string,
    contractId,
    baseBranch: "main",
  });
  const executing = store.transition({
    contractId,
    lifecycleState: "EXECUTING",
  });
  return {
    contract: executing,
    worktreePath: worktree.worktreePath,
  };
}

function sha256(filePath: string): string {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

function writeCiEvidence(): void {
  if (!testRepoRoot) return;
  const base = process.env["RUNNER_TEMP"] ?? os.tmpdir();
  const outputDir = path.join(base, "task-p1-81b-v35-evidence");
  fs.mkdirSync(outputDir, { recursive: true });
  const output: Record<string, unknown> = {
    case: currentCase,
    workerRuns: workerHost?.records ?? [],
    workerDockerRuns: workerHost?.dockerRuns ?? [],
    verificationRuns: verificationHost?.records ?? [],
    verificationDockerRuns: verificationHost?.dockerRuns ?? [],
  };
  fs.writeFileSync(
    path.join(outputDir, currentCase + ".json"),
    JSON.stringify(output, null, 2) + "\n",
  );

  const recordsRoot = path.join(testRepoRoot, ".stagent", "records");
  if (fs.existsSync(recordsRoot)) {
    for (const contractId of fs.readdirSync(recordsRoot)) {
      const recordDir = path.join(recordsRoot, contractId);
      for (const phase of ["t", "i"]) {
        const source = path.join(
          recordDir,
          "obligation-report-" + phase + ".json",
        );
        if (fs.existsSync(source)) {
          fs.copyFileSync(
            source,
            path.join(outputDir, currentCase + "-" + phase + "-report.json"),
          );
        }
      }
    }
  }
}

afterEach(() => {
  writeCiEvidence();
  if (testRepoRoot && fs.existsSync(testRepoRoot)) {
    fs.rmSync(testRepoRoot, { recursive: true, force: true });
  }
  testRepoRoot = undefined;
  workerHost = undefined;
  verificationHost = undefined;
});

const integrationDescribe = ENABLED ? describe : describe.skip;

integrationDescribe("TASK-P1.81b v3.5 SANDBOX_ENFORCED integration", () => {
  it("R1: validates the current schema, zero-silent migration, lifecycle, and real Worktree", async () => {
    currentCase = "R1-schema-lifecycle-worktree";
    testRepoRoot = makeTemporaryRepo();
    const registry = makeRegistry();
    const orchestrator = new ContractOrchestrator({
      repoRoot: testRepoRoot,
      registry,
    });

    const { contract, worktreePath } = await prepareExecutingContract(
      orchestrator,
      "P181B-R1-schema-lifecycle",
      false,
    );

    expect(contract.lifecycle_state).toBe("EXECUTING");
    expect(contract.approval.status).toBe("APPROVED");
    expect(fs.existsSync(worktreePath)).toBe(true);

    const worktrees = await listWorktrees(testRepoRoot);
    expect(worktrees.some((entry) => entry.worktree === worktreePath)).toBe(
      true,
    );

    // v1.2.0 migration is an in-memory read: it must not grant approval or rewrite bytes.
    const store = orchestrator.getStore();
    const legacyId = "P181B-R1-legacy-draft";
    const legacy = structuredClone(contract);
    const legacyGit = legacy.authorization.git as unknown as Record<
      string,
      unknown
    >;
    legacy.contract_id = legacyId;
    legacy.schema_version = "1.2.0";
    legacy.lifecycle_state = "DRAFT";
    legacy.approval = { status: "DRAFT" };
    delete legacyGit["allowed_operations"];
    delete legacyGit["forbidden_flags"];
    delete legacyGit["enforce_clean_base"];
    delete legacyGit["task_worktree_branch"];
    fs.writeFileSync(
      store.filePath(legacyId),
      JSON.stringify(legacy, null, 2) + "\n",
    );
    const legacyBytesBefore = fs.readFileSync(store.filePath(legacyId), "utf8");
    const migrated = store.getWithMigration(legacyId);
    const legacyBytesAfter = fs.readFileSync(store.filePath(legacyId), "utf8");

    expect(migrated).not.toBeNull();
    expect(migrated?.migration?.from).toBe("1.2.0");
    expect(migrated?.contract.schema_version).toBe("1.3.2");
    expect(migrated?.contract.lifecycle_state).toBe("DRAFT");
    expect(migrated?.contract.approval.status).toBe("DRAFT");
    expect(migrated?.migration?.requiresReapproval).toBe(true);
    expect(legacyBytesAfter).toBe(legacyBytesBefore);
  });

  it("R2: verifies the T Worker mount is actually read-only in Docker", async () => {
    currentCase = "R2-t-worker-readonly-mount";
    testRepoRoot = makeTemporaryRepo();
    workerHost = new RecordingContainerHost({
      image: WORKER_IMAGE,
      namePrefix: "p181b-r2-worker",
    });
    verificationHost = new RecordingContainerHost({
      image: VERIFICATION_IMAGE,
      namePrefix: "p181b-r2-verification",
      verificationRuntimeNodeModulesOverlay: true,
    });
    const orchestrator = new ContractOrchestrator({
      repoRoot: testRepoRoot,
      registry: makeRegistry(),
      containerHost: workerHost,
      verificationContainerHost: verificationHost,
    });
    const { contract } = await prepareExecutingContract(
      orchestrator,
      "P181B-R2-t-readonly",
      true,
    );

    const result = await orchestrator.runWorker(contract.contract_id, {
      skipDesignStep: true,
    });
    expect(result.two_phase?.phase).toBe("two_phase");
    expect(workerHost.records.length).toBeGreaterThan(0);

    // T Worker is the first Worker Host execution, not the Verification Host record.
    const tWorker = workerHost.records[0];
    if (!tWorker) {
      throw new Error("R2 missing T Worker Host record");
    }
    expect(tWorker.input.argv.join(" ")).toContain("P181B T read probe");
    expect(tWorker.input.mountMode).toBe("readonly_enforced");
    expect(tWorker.outcome?.via).toBe("exit");
    expect(tWorker.outcome?.exitCode).toBe(0);
    expect(tWorker.dockerRuns.length).toBe(1);
    const firstDockerRun = tWorker.dockerRuns[0];
    if (!firstDockerRun?.inspect) {
      throw new Error("R2 missing docker inspect record");
    }
    const inspect = firstDockerRun.inspect;
    expect(inspect.networkMode).toBe("none");
    expect(firstDockerRun.containerId).toMatch(/^[0-9a-f]{64}$/);
    expect(inspect.containerId).toBe(firstDockerRun.containerId);
    expect(tWorker.outcome?.containerCleanup).toBe("removed");

    const rootBind = inspect.mounts.find(
      (mount) => mount.Type === "bind" && mount.Destination === "/work",
    );
    expect(rootBind).toBeDefined();
    // The dispatch contract, sandbox outcome, and Docker daemon must agree.
    expect(tWorker.outcome?.mountMode).toBe("readonly_enforced");
    expect(rootBind?.RW).toBe(false);
  });

  it("R3: uses default T/I hooks for a real red-to-green obligation without changing the test", async () => {
    currentCase = "R3-default-hooks-red-green";
    testRepoRoot = makeTemporaryRepo();
    workerHost = new RecordingContainerHost({
      image: WORKER_IMAGE,
      namePrefix: "p181b-r3-worker",
    });
    verificationHost = new RecordingContainerHost({
      image: VERIFICATION_IMAGE,
      namePrefix: "p181b-r3-verification",
      verificationRuntimeNodeModulesOverlay: true,
    });
    const orchestrator = new ContractOrchestrator({
      repoRoot: testRepoRoot,
      registry: makeRegistry(),
      containerHost: workerHost,
      verificationContainerHost: verificationHost,
    });
    const { contract, worktreePath } = await prepareExecutingContract(
      orchestrator,
      "P181B-R3-default-hooks",
      true,
    );

    const obligationBefore = sha256(path.join(worktreePath, OBLIGATION_PATH));
    const result = await orchestrator.runWorker(contract.contract_id, {
      skipDesignStep: true,
    });
    expect(result.two_phase?.phase).toBe("two_phase");
    expect(result.two_phase?.can_merge).toBe(true);

    // Orchestrator must propagate T's explicit readonly mode. I has no
    // override and keeps the existing scoped inference from writable_paths.
    const tWorker = workerHost.records[0];
    const iWorker = workerHost.records[1];
    if (!tWorker || !iWorker) {
      throw new Error("R3 missing T or I Worker Host record");
    }
    expect(tWorker.input.mountMode).toBe("readonly_enforced");
    expect(iWorker.input.mountMode).toBe("scoped");
    expect(tWorker.outcome?.containerCleanup).toBe("removed");
    expect(iWorker.outcome?.containerCleanup).toBe("removed");
    expect(
      verificationHost.records.every(
        (record) => record.outcome?.containerCleanup === "removed",
      ),
    ).toBe(true);
    for (const run of [
      ...workerHost.dockerRuns,
      ...verificationHost.dockerRuns,
    ]) {
      expect(run.containerId).toMatch(/^[0-9a-f]{64}$/);
      expect(run.inspect?.containerId).toBe(run.containerId);
    }

    const recordsDir = path.join(
      testRepoRoot,
      ".stagent",
      "records",
      contract.contract_id,
    );
    const tPath = path.join(recordsDir, "obligation-report-t.json");
    const iPath = path.join(recordsDir, "obligation-report-i.json");
    expect(fs.existsSync(tPath)).toBe(true);
    expect(fs.existsSync(iPath)).toBe(true);

    const tReport = JSON.parse(fs.readFileSync(tPath, "utf8")) as Record<
      string,
      unknown
    >;
    const iReport = JSON.parse(fs.readFileSync(iPath, "utf8")) as Record<
      string,
      unknown
    >;
    // Require raw Vitest JSON, not materializeObligationReport's fallback summary.
    expect(tReport).toHaveProperty("numTotalTests");
    expect(tReport).toHaveProperty("numFailedTests");
    expect(iReport).toHaveProperty("numTotalTests");
    expect(iReport).toHaveProperty("numFailedTests");
    expect(classifyRun(tReport)).toBe("red");
    expect(classifyRun(iReport)).toBe("green");
    expect(normalizeRunReport(tReport).test_count).toBeGreaterThan(0);
    expect(normalizeRunReport(tReport).assertion_failures).toBeGreaterThan(0);
    expect(normalizeRunReport(tReport).collection_or_compile_errors).toBe(0);
    expect(normalizeRunReport(iReport).test_count).toBeGreaterThan(0);
    expect(normalizeRunReport(iReport).assertion_failures).toBe(0);
    expect(normalizeRunReport(iReport).collection_or_compile_errors).toBe(0);

    const obligationAfter = sha256(path.join(worktreePath, OBLIGATION_PATH));
    expect(obligationAfter).toBe(obligationBefore);
    expect(
      fs.readFileSync(path.join(worktreePath, IMPLEMENTATION_PATH), "utf8"),
    ).toContain("'green'");

    // Verification reports and Worker execution are attributed to separate hosts.
    expect(workerHost.records.length).toBe(2);
    expect(verificationHost.records.length).toBe(2);
    const tVerification = verificationHost.records[0];
    const iVerification = verificationHost.records[1];
    if (!tVerification || !iVerification) {
      throw new Error("R3 missing T or I Verification Host record");
    }
    expect(tVerification.input.argv.join(" ")).toContain("vitest");
    expect(iVerification.input.argv.join(" ")).toContain("vitest");

    const iVerifyMounts = iVerification.dockerRuns[0]?.inspect?.mounts ?? [];
    expect(
      iVerifyMounts.find(
        (mount) =>
          mount.Type === "bind" &&
          mount.Destination === "/work/fixtures/p181b-r3-subject.ts",
      )?.RW,
    ).toBe(true);
    // The obligation file inherits the read-only root bind. The Docker
    // daemon need not report a separate entry for an inherited read-only path;
    // prove instead that no writable bind overrides the tests subtree.
    const writableObligationOverride = iVerifyMounts.some(
      (mount) =>
        mount.Type === "bind" &&
        mount.RW === true &&
        (mount.Destination === "/work/tests" ||
          (typeof mount.Destination === "string" &&
            mount.Destination.startsWith("/work/tests/"))),
    );
    expect(writableObligationOverride).toBe(false);
  });

  it("R4A: rejects SANDBOX_ENFORCED dispatch when the Worker Host is unavailable", async () => {
    currentCase = "R4A-worker-host-unavailable";
    testRepoRoot = makeTemporaryRepo();
    workerHost = new RecordingContainerHost({
      image: WORKER_IMAGE,
      namePrefix: "p181b-r4a-worker",
    });
    workerHost.setAvailable(false);
    const orchestrator = new ContractOrchestrator({
      repoRoot: testRepoRoot,
      registry: makeRegistry(),
      containerHost: workerHost,
      verificationContainerHost: undefined,
    });
    const { contract } = await prepareExecutingContract(
      orchestrator,
      "P181B-R4A-worker-unavailable",
      false,
    );
    dispatchFactoryCalls = 0;
    workerRunCalls = 0;

    let thrown: unknown;
    try {
      await orchestrator.runWorker(contract.contract_id, {
        skipDesignStep: true,
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(WorkerDispatchError);
    expect((thrown as WorkerDispatchError | undefined)?.code).toBe(
      E_ADAPTER_SANDBOX_LOCKED,
    );
    expect(dispatchFactoryCalls).toBe(0);
    expect(workerRunCalls).toBe(0);
    expect(workerHost.records).toHaveLength(0);
    expect(workerHost.dockerRuns).toHaveLength(0);
  });

  it("R4B: blocks default verification when the Verification Host is explicitly absent", async () => {
    currentCase = "R4B-verification-host-unavailable";
    testRepoRoot = makeTemporaryRepo();
    workerHost = new RecordingContainerHost({
      image: WORKER_IMAGE,
      namePrefix: "p181b-r4b-worker",
    });
    const orchestrator = new ContractOrchestrator({
      repoRoot: testRepoRoot,
      registry: makeRegistry(),
      containerHost: workerHost,
      // Explicit undefined is material: do not alias the Worker Host as Verification Host.
      verificationContainerHost: undefined,
    });
    const { contract } = await prepareExecutingContract(
      orchestrator,
      "P181B-R4B-verification-unavailable",
      true,
    );
    dispatchFactoryCalls = 0;
    workerRunCalls = 0;

    let thrown: unknown;
    try {
      await orchestrator.runWorker(contract.contract_id, {
        skipDesignStep: true,
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error | undefined)?.name).toBe(
      "VerificationContainerBlockedError",
    );
    expect(dispatchFactoryCalls).toBe(1);
    expect(workerRunCalls).toBe(1);
    expect(workerHost.records.length).toBe(1);
    expect(workerHost.dockerRuns.length).toBe(1);
    expect(workerHost.records[0]?.outcome?.containerCleanup).toBe("removed");
  });
});
