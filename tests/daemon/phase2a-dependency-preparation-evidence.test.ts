import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assertDependencyPreparationBindingCurrent,
  assertValidatedDependencyCopy,
  type DependencyPreparationPort,
  type ValidatedDependencyPlan,
} from "../../daemon/deps/resolver";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import type {
  ContainerHostPort,
  SandboxRunInput,
} from "../../daemon/worker/sandbox/container-host";
import { git } from "../helpers/git";
import { safeRmSync } from "../helpers/tmp";
import { createFixtureIsolatedCopyDependencyPreparation } from "../helpers/fixture-isolated-copy-dependency-preparation";

const FIXTURE_DEPENDENCY = "fixture-isolated-dependency";
const FIXTURE_VERSION = "1.0.0";
const CONTAINER_MARKER = "PHASE2A_CONTAINER_PORT_EXECUTED";

function hash(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function makePendingContract(title: string): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "Phase 2A fixture dependency plan approval and evidence chain",
    acceptanceCriteria: ["verification command is recorded in Evidence"],
    writablePaths: ["src/**"],
    workerSpec: { control_mode: "SANDBOX_ENFORCED" },
    commands: [
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "process.stdout.write('PHASE2A_VERIFY_COMMAND')"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ],
  });
  return softwareContractSchema.parse({
    ...draft,
    creation_mode: "SEALED_SPEC",
    lifecycle_state: "PENDING_APPROVAL",
    approval: { status: "PENDING_REVIEW" },
  });
}

function createFixtureRepository(): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-phase2a-"));
  git(repo, ["init", "-q", "-b", "main"]);
  git(repo, ["config", "user.email", "phase2a@example.com"]);
  git(repo, ["config", "user.name", "Phase 2A Fixture"]);

  fs.writeFileSync(
    path.join(repo, ".gitignore"),
    "node_modules/\n.stagent/\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repo, ".gitattributes"),
    "package-lock.json -text\n",
    "utf8",
  );
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(repo, "src", "verify.js"),
    "module.exports = 'phase2a-fixture';\n",
    "utf8",
  );

  const packageJson = {
    name: "phase2a-dependency-fixture",
    version: "1.0.0",
    private: true,
    dependencies: { [FIXTURE_DEPENDENCY]: FIXTURE_VERSION },
  };
  const packageLock = {
    name: packageJson.name,
    version: packageJson.version,
    lockfileVersion: 3,
    requires: true,
    packages: {
      "": {
        name: packageJson.name,
        version: packageJson.version,
        dependencies: { [FIXTURE_DEPENDENCY]: FIXTURE_VERSION },
      },
      "node_modules/fixture-isolated-dependency": {
        version: FIXTURE_VERSION,
      },
    },
  };
  fs.writeFileSync(
    path.join(repo, "package.json"),
    `${JSON.stringify(packageJson, null, 2)}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(repo, "package-lock.json"),
    `${JSON.stringify(packageLock, null, 2)}\n`,
    "utf8",
  );

  git(repo, ["add", "."]);
  git(repo, ["commit", "-q", "-m", "init Phase 2A fixture repository"]);

  const hostSentinelDirectory = path.join(
    repo,
    "node_modules",
    "host-sentinel",
  );
  fs.mkdirSync(hostSentinelDirectory, { recursive: true });
  fs.writeFileSync(
    path.join(hostSentinelDirectory, "sentinel.txt"),
    "HOST_NODE_MODULES_SENTINEL_UNCHANGED\n",
    "utf8",
  );
  return repo;
}

function sentinelSnapshot(file: string) {
  const stat = fs.statSync(file, { bigint: true });
  return {
    content: fs.readFileSync(file, "utf8"),
    size: stat.size.toString(),
    mtimeNs: stat.mtimeNs.toString(),
  };
}

function scanSymlinks(root: string): Array<{
  path: string;
  target: string;
  resolvedTarget: string;
}> {
  const links: Array<{
    path: string;
    target: string;
    resolvedTarget: string;
  }> = [];
  const visit = (entry: string): void => {
    const stat = fs.lstatSync(entry);
    if (stat.isSymbolicLink()) {
      const target = fs.readlinkSync(entry);
      links.push({
        path: path.relative(root, entry).split(path.sep).join("/"),
        target,
        resolvedTarget: path.resolve(path.dirname(entry), target),
      });
      return;
    }
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(entry).sort()) {
        visit(path.join(entry, name));
      }
    }
  };
  visit(root);
  return links;
}

describe("Phase 2A: isolated dependency fixture → approve → execute → Evidence", () => {
  let repo: string;

  beforeEach(() => {
    repo = createFixtureRepository();
  });

  afterEach(() => {
    safeRmSync(repo);
  });

  it("uses a lockfile-bound isolated-copy plan and records PASSED Evidence", async () => {
    const hostSentinel = path.join(
      repo,
      "node_modules",
      "host-sentinel",
      "sentinel.txt",
    );
    const sentinelBefore = sentinelSnapshot(hostSentinel);
    const contract = makePendingContract("Phase 2A isolated copy happy path");
    const store = new ContractStore(repo);
    store.save(contract);

    const fixture = createFixtureIsolatedCopyDependencyPreparation(repo);
    const containerCalls: SandboxRunInput[] = [];
    const verificationHost: ContainerHostPort = {
      kind: "fixture/container-boundary",
      isAvailable: () => true,
      run: async (input) => {
        containerCalls.push(input);
        return {
          exitCode: 0,
          stdout: `${CONTAINER_MARKER}\n`,
          stderr: "",
          via: "exit",
          durationMs: 1,
          mountMode: input.mountMode,
          mountCount: 1,
        };
      },
    };
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      verificationContainerHost: verificationHost,
      dependencyPreparation: fixture.port,
    });

    const approved = await orchestrator.approve(
      contract.contract_id,
      "phase2a-reviewer",
    );
    expect(approved.lifecycle_state).toBe("EXECUTING");
    expect(approved.approval.status).toBe("APPROVED");

    const worktreePath = path.join(
      repo,
      ".stagent",
      "worktrees",
      `task-${contract.contract_id}`,
    );
    expect(fs.realpathSync(worktreePath)).toBe(worktreePath);
    const outcome = await orchestrator.execute(contract.contract_id);
    expect(outcome.contract.lifecycle_state).toBe("AUDITED");
    expect(outcome.evidence.verdict.status).toBe("PASSED");
    expect(outcome.evidence.verification_results).toHaveLength(1);
    expect(outcome.evidence.verification_results[0]?.stdout_tail).toContain(
      CONTAINER_MARKER,
    );
    expect(store.get(contract.contract_id)?.lifecycle_state).toBe("AUDITED");

    const plan = fixture.trace.appliedPlans[0];
    expect(fixture.trace.validatedPlans).toHaveLength(1);
    expect(fixture.trace.appliedPlans).toHaveLength(1);
    expect(plan).toBeDefined();
    if (!plan || plan.securityProof.kind !== "ISOLATED_COPY_MANIFEST") {
      throw new Error(
        "Phase 2A fixture did not produce an isolated-copy proof",
      );
    }
    expect(plan.binding.repoRootReal).toBe(fs.realpathSync(repo));
    expect(plan.binding.contractId).toBe(contract.contract_id);
    expect(plan.binding.worktreePathReal).toBe(worktreePath);
    expect(plan.binding.lockfilePath).toBe(
      path.join(worktreePath, "package-lock.json"),
    );
    expect(plan.binding.lockfileSha256).toBe(
      hash(fs.readFileSync(path.join(repo, "package-lock.json"))),
    );
    expect(fs.readFileSync(plan.binding.lockfilePath!)).toEqual(
      fs.readFileSync(path.join(repo, "package-lock.json")),
    );
    expect(plan.binding.manifestPath).toBe(
      path.join(
        repo,
        ".stagent",
        "dependency-manifests",
        `${contract.contract_id}.json`,
      ),
    );
    expect(plan.binding.manifestPath.startsWith(worktreePath)).toBe(false);
    expect(plan.securityProof.manifestSha256).toMatch(/^[a-f0-9]{64}$/);
    assertDependencyPreparationBindingCurrent(plan, {
      repoRoot: repo,
      contractId: contract.contract_id,
      worktreePath,
    });
    assertValidatedDependencyCopy(plan);

    const manifestRaw = fs.readFileSync(plan.binding.manifestPath, "utf8");
    const manifest = JSON.parse(manifestRaw) as {
      lockfile_sha256: string;
      source: string;
      files: Array<{
        path: string;
        sha256: string;
        size: number;
        mode: number;
        symlink_target: string | null;
      }>;
      created_at: string;
    };
    expect(hash(manifestRaw)).toBe(plan.securityProof.manifestSha256);
    expect(manifest.lockfile_sha256).toBe(plan.binding.lockfileSha256);
    expect(manifest.source).toContain("fixture-isolated-copy");
    expect(manifest.files).toHaveLength(1);
    expect(manifest.files[0]?.path).toBe(
      "fixture-isolated-dependency/index.js",
    );
    expect(manifest.files[0]?.symlink_target).toBeNull();
    expect(Number.isFinite(Date.parse(manifest.created_at))).toBe(true);

    const nodeModulesPath = path.join(worktreePath, "node_modules");
    const nodeModulesStat = fs.lstatSync(nodeModulesPath);
    expect(nodeModulesStat.isDirectory()).toBe(true);
    expect(nodeModulesStat.isSymbolicLink()).toBe(false);
    expect(fs.realpathSync(nodeModulesPath)).toBe(nodeModulesPath);
    const symlinks = scanSymlinks(nodeModulesPath);
    expect(symlinks).toHaveLength(0);

    const sentinelAfter = sentinelSnapshot(hostSentinel);
    expect(sentinelAfter).toEqual(sentinelBefore);

    expect(containerCalls).toHaveLength(1);
    const containerCall = containerCalls[0];
    expect(containerCall).toBeDefined();
    if (!containerCall) {
      throw new Error("verification did not invoke ContainerHostPort");
    }
    expect(containerCall.worktreeRoot).toBe(worktreePath);
    expect(containerCall.mountMode).toBe("readonly_enforced");
    expect(containerCall.networkPolicy).toBe("DENY");
    expect(path.basename(containerCall.argv[0] ?? "")).toBe("node");
    expect(containerCall.argv.join(" ")).toContain("PHASE2A_VERIFY_COMMAND");

    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${outcome.evidence.evidence_id}.json`,
    );
    expect(fs.existsSync(evidencePath)).toBe(true);
    const persistedEvidence = JSON.parse(
      fs.readFileSync(evidencePath, "utf8"),
    ) as { verdict: { status: string; can_merge: boolean } };
    expect(persistedEvidence.verdict.status).toBe("PASSED");

    const legacyProbePlan = {
      ...plan,
      securityProof: {
        kind: "WRITE_PROTECTION_PROBE",
        proven: true,
        method: "chmod-deny",
      },
    } as unknown as ValidatedDependencyPlan;
    await expect(fixture.port.applyValidated(legacyProbePlan)).rejects.toThrow(
      "E_FIXTURE_DEPENDENCY_SECURITY_PROOF_INVALID",
    );
    expect(() => assertValidatedDependencyCopy(legacyProbePlan)).toThrow(
      "E_DEPENDENCY_COPY_INVALID",
    );

    const b3Evidence = {
      host_node_modules_sentinel: {
        path: hostSentinel,
        content_before: sentinelBefore.content,
        content_after: sentinelAfter.content,
        mtime_ns_before: sentinelBefore.mtimeNs,
        mtime_ns_after: sentinelAfter.mtimeNs,
        unchanged:
          JSON.stringify(sentinelBefore) === JSON.stringify(sentinelAfter),
      },
      worktree_node_modules: {
        path: nodeModulesPath,
        lstat_is_directory: nodeModulesStat.isDirectory(),
        lstat_is_symlink: nodeModulesStat.isSymbolicLink(),
        readlink_of_root: nodeModulesStat.isSymbolicLink()
          ? fs.readlinkSync(nodeModulesPath)
          : null,
        recursive_symlinks: symlinks,
        no_host_symlink: symlinks.length === 0,
      },
      sandbox_execution: {
        control_mode: outcome.contract.worker_spec.control_mode,
        container_host_kind: verificationHost.kind,
        container_host_run_calls: containerCalls.length,
        argv: containerCall.argv,
        worktree_root: containerCall.worktreeRoot,
        mount_mode: containerCall.mountMode,
        network_policy: containerCall.networkPolicy,
        returned_marker: outcome.evidence.verification_results[0]?.stdout_tail,
        host_spawn_fallback:
          "not used; SANDBOX_ENFORCED verification ran through the injected ContainerHostPort",
      },
    };
    console.log(`PHASE2A_B3_EVIDENCE ${JSON.stringify(b3Evidence)}`);
  });

  it("rejects a tampered lockfile binding before applying the dependency plan", async () => {
    const contract = makePendingContract("Phase 2A tampered dependency plan");
    const store = new ContractStore(repo);
    store.save(contract);

    const fixture = createFixtureIsolatedCopyDependencyPreparation(repo);
    let applyCalls = 0;
    const tamperingPort: DependencyPreparationPort = {
      validateForWorktree: async (input) => {
        const plan = await fixture.port.validateForWorktree(input);
        plan.binding.lockfileSha256 = "0".repeat(64);
        return plan;
      },
      applyValidated: async (plan) => {
        applyCalls += 1;
        await fixture.port.applyValidated(plan);
      },
    };
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      dependencyPreparation: tamperingPort,
    });

    const approved = await orchestrator.approve(
      contract.contract_id,
      "phase2a-reviewer",
    );
    expect(approved.lifecycle_state).toBe("PENDING_APPROVAL");
    expect(approved.approval.status).toBe("PENDING_REVIEW");
    expect(applyCalls).toBe(0);
    expect(fixture.trace.validatedPlans).toHaveLength(1);
    expect(fixture.trace.appliedPlans).toHaveLength(0);

    const evidenceDirectory = path.join(repo, ".stagent", "evidence");
    const evidenceFile = fs
      .readdirSync(evidenceDirectory)
      .find((name) => name.startsWith(`${contract.contract_id}-`));
    expect(evidenceFile).toBeDefined();
    if (!evidenceFile) {
      throw new Error("tampered plan rejection Evidence missing");
    }
    const evidence = JSON.parse(
      fs.readFileSync(path.join(evidenceDirectory, evidenceFile), "utf8"),
    ) as { verdict: { status: string; reason_code: string } };
    expect(evidence.verdict.status).toBe("BLOCKED");
    expect(evidence.verdict.reason_code).toBe("PREPARATION_INTERRUPTED");

    const worktreePath = path.join(
      repo,
      ".stagent",
      "worktrees",
      `task-${contract.contract_id}`,
    );
    expect(
      fs.lstatSync(path.join(worktreePath, "node_modules"), {
        throwIfNoEntry: false,
      }),
    ).toBeUndefined();

    console.log(
      `PHASE2A_TAMPER_REJECTION ${JSON.stringify({
        contract_state: approved.lifecycle_state,
        evidence_status: evidence.verdict.status,
        reason_code: evidence.verdict.reason_code,
        apply_calls: applyCalls,
        worktree_node_modules_created: false,
      })}`,
    );
  });
});
