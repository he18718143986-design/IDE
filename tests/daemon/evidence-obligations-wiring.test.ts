import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockSandboxAiWorkerRegistry } from "../helpers/a2-mock-execution";
import { git } from "../helpers/git";
import { safeRmSync } from "../helpers/tmp";
import type { DependencyPreparationPort } from "../../daemon/deps/resolver";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { verifyEvidenceSignature } from "../../daemon/pipeline/evidence-signer";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import type { WorkerModelClient } from "../../daemon/worker/ai-worker";
import type {
  ContainerHostPort,
  SandboxRunInput,
  SandboxRunOutcome,
} from "../../daemon/worker/sandbox/container-host";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";

const OBLIGATION_PATH = "tests/stagent/ac-login.test.ts";

type ObligationHost = {
  host: ContainerHostPort;
  vitestCalls: SandboxRunInput[];
  allCalls: SandboxRunInput[];
};

function createObligationContainerHost(): ObligationHost {
  const allCalls: SandboxRunInput[] = [];
  const vitestCalls: SandboxRunInput[] = [];
  const host: ContainerHostPort = {
    kind: "test/evidence-obligations-container",
    isAvailable: () => true,
    run: async (input): Promise<SandboxRunOutcome> => {
      allCalls.push(input);
      const joined = input.argv.join(" ");
      if (joined.includes("vitest")) {
        vitestCalls.push(input);
        const isRedPhase = vitestCalls.length === 1;
        const report = isRedPhase
          ? {
              schema: "stagent-obligation-report-v1",
              test_count: 1,
              assertion_failures: 1,
              collection_or_compile_errors: 0,
            }
          : {
              schema: "stagent-obligation-report-v1",
              test_count: 1,
              assertion_failures: 0,
              collection_or_compile_errors: 0,
            };
        return {
          exitCode: isRedPhase ? 7 : 0,
          stdout: JSON.stringify(report),
          stderr: "",
          via: "exit",
          durationMs: 1,
          mountMode: input.mountMode,
          mountCount: 1,
        };
      }
      return {
        exitCode: 0,
        stdout: "",
        stderr: "",
        via: "exit",
        durationMs: 1,
        mountMode: input.mountMode,
        mountCount: 1,
      };
    },
  };
  return { host, vitestCalls, allCalls };
}

function createFixtureDependencyPreparationPort(
  repoRoot: string,
): DependencyPreparationPort {
  const hash = (data: Buffer | string): string =>
    createHash("sha256").update(data).digest("hex");
  return {
    async validateForWorktree(input) {
      const repoRootReal = fs.realpathSync(repoRoot);
      const worktreePathReal = fs.realpathSync(input.worktreePath);
      const hostLockfilePath = path.join(repoRootReal, "package-lock.json");
      const lockfilePath = path.join(worktreePathReal, "package-lock.json");
      const hostLockfile = fs.readFileSync(hostLockfilePath);
      const worktreeLockfile = fs.readFileSync(lockfilePath);
      const lockfileSha256 = hash(worktreeLockfile);
      if (hash(hostLockfile) !== lockfileSha256) {
        throw new Error("fixture host/worktree lockfiles differ");
      }
      return {
        binding: {
          repoRootReal,
          contractId: input.contractId,
          worktreePathReal,
          lockfilePath,
          lockfileSha256,
          manifestPath: path.join(
            repoRootReal,
            ".stagent",
            "dependency-manifests",
            `${input.contractId}.json`,
          ),
        },
        action: "INSTALL",
        securityProof: { kind: "ISOLATED_COPY_MANIFEST" },
        consumed: false,
      };
    },
    async applyValidated(plan) {
      if (
        plan.action !== "INSTALL" ||
        !plan.binding.lockfilePath ||
        !plan.binding.lockfileSha256
      ) {
        throw new Error("fixture dependency plan is not install-bound");
      }
      const currentLockHash = hash(fs.readFileSync(plan.binding.lockfilePath));
      if (currentLockHash !== plan.binding.lockfileSha256) {
        throw new Error("fixture dependency lockfile changed");
      }
      fs.mkdirSync(path.join(plan.binding.worktreePathReal, "node_modules"), {
        recursive: true,
      });
      fs.mkdirSync(path.dirname(plan.binding.manifestPath), {
        recursive: true,
      });
      const manifest = {
        lockfile_sha256: plan.binding.lockfileSha256,
        source: "test-fixture-port:empty-private-copy",
        files: [],
        created_at: "2026-12-22T00:00:00.000Z",
      };
      const raw = `${JSON.stringify(manifest, null, 2)}\n`;
      fs.writeFileSync(plan.binding.manifestPath, raw, {
        flag: "wx",
        mode: 0o600,
      });
      plan.securityProof = {
        kind: "ISOLATED_COPY_MANIFEST",
        manifestSha256: hash(raw),
      };
    },
  };
}

function makeContract(options: {
  title: string;
  withObligation: boolean;
}): SoftwareContract {
  const draft = createContractDraft({
    title: options.title,
    description: "Evidence obligations wiring",
    acceptanceCriteria: ["登录成功"],
    writablePaths: ["src/**", "tests/stagent/**"],
    workerSpec: { control_mode: "SANDBOX_ENFORCED" },
    ...(options.withObligation
      ? {
          supervisorMetadata: {
            suggestion_id: "scheme:evidence-obligations",
            acceptance_refs: [
              { id: "ac-login", text: "登录成功", check: "auto" as const },
            ],
            scheme_item_ids: ["ac-login"],
            stub_id: null,
          },
        }
      : {}),
    commands: [
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "process.exit(0)"],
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

function makeModelClient(): WorkerModelClient {
  return {
    generateChanges: async (input) => {
      const prompt = input.task.system_prompt;
      if (prompt.includes("本段（T · 先写测试）义务")) {
        return {
          changes: [
            {
              path: OBLIGATION_PATH,
              content:
                "import { expect, it } from 'vitest';\nit('red', () => expect(1).toBe(2));\n",
            },
          ],
          log: ["T"],
          usage: { inputTokens: 10, outputTokens: 10 },
        };
      }
      if (prompt.includes("本段（I · 再实现）义务")) {
        return {
          changes: [
            {
              path: "src/login.ts",
              content: "export const login = () => true;\n",
            },
          ],
          log: ["I"],
          usage: { inputTokens: 10, outputTokens: 10 },
        };
      }
      return {
        changes: [],
        log: ["single-stage"],
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    },
  };
}

function createFixtureRepo(): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-obl-evidence-"));
  git(repo, ["init", "-q", "-b", "main"]);
  git(repo, ["config", "user.email", "obligations@example.com"]);
  git(repo, ["config", "user.name", "Obligations Fixture"]);
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.mkdirSync(path.join(repo, "tests", "stagent"), { recursive: true });
  fs.writeFileSync(
    path.join(repo, "src", "base.ts"),
    "export const base = 1;\n",
  );
  fs.writeFileSync(
    path.join(repo, "package.json"),
    JSON.stringify(
      {
        name: "obligations-evidence-fixture",
        private: true,
        devDependencies: { vitest: "^4.1.10" },
        scripts: { test: "vitest run" },
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repo, "package-lock.json"),
    JSON.stringify(
      {
        name: "obligations-evidence-fixture",
        version: "1.0.0",
        lockfileVersion: 3,
        requires: true,
        packages: {},
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repo, ".gitattributes"),
    "package-lock.json -text\n",
    "utf8",
  );
  git(repo, ["add", "."]);
  git(repo, ["commit", "-q", "-m", "init"]);
  return repo;
}

describe("Evidence obligations wiring (real T/I stage results)", () => {
  let repo: string;
  let store: ContractStore;
  let obligationHost: ObligationHost;
  let orchestrator: ContractOrchestrator;

  beforeEach(() => {
    repo = createFixtureRepo();
    store = new ContractStore(repo);
    obligationHost = createObligationContainerHost();
    orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost: obligationHost.host,
      verificationContainerHost: obligationHost.host,
      registry: createMockSandboxAiWorkerRegistry(),
      dependencyPreparation: createFixtureDependencyPreparationPort(repo),
    });
  });

  afterEach(() => {
    safeRmSync(repo);
  });

  it("a/c: signed Evidence includes real T/I obligations and tampering them fails verification", async () => {
    const contract = makeContract({
      title: "obligations wired into signed evidence",
      withObligation: true,
    });
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");

    const workerResult = await orchestrator.runWorker(contract.contract_id, {
      modelClient: makeModelClient(),
      skipDesignStep: true,
    });

    expect(workerResult.two_phase?.phase).toBe("two_phase");
    expect(workerResult.two_phase?.can_merge).toBe(true);
    expect(obligationHost.vitestCalls).toHaveLength(2);
    const staged = workerResult.two_phase?.obligations[0];
    expect(staged?.acceptance_id).toBe("ac-login");
    expect(staged?.test_path).toBe(OBLIGATION_PATH);
    expect(staged?.red?.classification).toBe("red");
    expect(staged?.red?.exit_code).toBe(7);
    expect(staged?.red?.sha).toBe(workerResult.two_phase?.red_sha);
    expect(staged?.green?.classification).toBe("green");
    expect(staged?.green?.exit_code).toBe(0);

    const recordsDir = path.join(
      repo,
      ".stagent",
      "records",
      contract.contract_id,
    );
    const tReport = JSON.parse(
      fs.readFileSync(
        path.join(recordsDir, "obligation-report-t.json"),
        "utf8",
      ),
    ) as { exit_code?: number };
    const iReport = JSON.parse(
      fs.readFileSync(
        path.join(recordsDir, "obligation-report-i.json"),
        "utf8",
      ),
    ) as { exit_code?: number };
    expect(tReport.exit_code).toBe(7);
    expect(iReport.exit_code).toBe(0);

    const outcome = await orchestrator.execute(contract.contract_id);
    const evidence = outcome.evidence;
    expect(evidence.verdict.status).toBe("PASSED");
    expect(evidence.obligations).toEqual([
      {
        acceptance_id: "ac-login",
        test_path: OBLIGATION_PATH,
        red: {
          sha: workerResult.two_phase?.red_sha,
          exit_code: 7,
        },
        green: {
          sha: evidence.git_info.task_commit_sha,
          exit_code: 0,
        },
      },
    ]);
    expect(evidence.obligations?.[0]?.red.sha).not.toBe(
      evidence.obligations?.[0]?.green.sha,
    );
    expect(evidence.signature).toBeDefined();
    expect(verifyEvidenceSignature(evidence, evidence.signature!).valid).toBe(
      true,
    );

    const tampered = {
      ...evidence,
      obligations: [
        {
          ...evidence.obligations![0]!,
          red: { ...evidence.obligations![0]!.red, exit_code: 8 },
        },
      ],
    };
    const bad = verifyEvidenceSignature(tampered, evidence.signature!);
    expect(bad.valid).toBe(false);
    expect(bad.reason).toMatch(/hash mismatch/i);
  });

  it("b: contract without T/I obligations keeps Evidence obligations absent", async () => {
    const contract = makeContract({
      title: "no obligations evidence",
      withObligation: false,
    });
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");

    const workerResult = await orchestrator.runWorker(contract.contract_id, {
      modelClient: makeModelClient(),
      skipDesignStep: true,
    });
    expect(workerResult.two_phase?.phase).toBe("single");
    expect(workerResult.two_phase?.obligations).toEqual([]);
    expect(obligationHost.vitestCalls).toHaveLength(0);

    const outcome = await orchestrator.execute(contract.contract_id);
    expect(outcome.evidence.verdict.status).toBe("PASSED");
    expect(outcome.evidence.obligations).toBeUndefined();
    expect(
      verifyEvidenceSignature(outcome.evidence, outcome.evidence.signature!)
        .valid,
    ).toBe(true);
  });
});
