import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ScopedWorktreeGateway,
  E_CONTROL_MODE_NOT_ENFORCED,
} from "../../daemon/mcp/gateway";
import { InvalidStateTransitionError } from "../../daemon/core/contract-mutex";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { writeRepoTrustRecord } from "../../daemon/worker/threat-guard";
import type { ContainerHostPort } from "../../daemon/worker/sandbox/container-host";
import type { SandboxRunInput } from "../../daemon/worker/sandbox/container-host";
import {
  createContractDraft,
  softwareContractSchema,
  type LifecycleState,
  type SoftwareContract,
} from "../../src/lib/contract.schema";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // best-effort temp cleanup
    }
  }
});

function tmpDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function initGitRepo(prefix: string): string {
  const repo = tmpDir(prefix);
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  execFileSync("git", ["config", "user.email", "a2@example.invalid"], {
    cwd: repo,
  });
  execFileSync("git", ["config", "user.name", "A2"], { cwd: repo });
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
  execFileSync("git", ["add", "."], { cwd: repo });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: repo });
  writeRepoTrustRecord({
    repoRoot: repo,
    confirmedBy: "a2-test-fixture",
    source: "cli:stagent-trust",
  });
  return repo;
}

function makeTempWorktree(prefix: string): string {
  const worktree = tmpDir(prefix);
  fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
  return worktree;
}

function makeContract(
  options: {
    lifecycle?: LifecycleState;
    controlMode?: "GATEWAY_ENFORCED" | "SANDBOX_ENFORCED";
    adapterId?: string;
    title?: string;
  } = {},
): SoftwareContract {
  const draft = createContractDraft({
    title: options.title ?? "A2 execution-mode gate fixture",
    description: "A2 execution-mode gate",
    acceptanceCriteria: ["gate must fail closed"],
    writablePaths: ["src/**"],
    ...(options.controlMode === undefined
      ? {}
      : {
          workerSpec: {
            ...(options.adapterId === undefined
              ? {}
              : { adapter_id: options.adapterId }),
            control_mode: options.controlMode,
          },
        }),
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
  const lifecycle = options.lifecycle ?? "PENDING_APPROVAL";
  const approval =
    lifecycle === "PENDING_APPROVAL"
      ? ({ status: "PENDING_REVIEW" } as const)
      : ({
          status: "APPROVED",
          approved_by: "tina",
          approved_at: new Date().toISOString(),
        } as const);
  return softwareContractSchema.parse({
    ...draft,
    creation_mode: "SEALED_SPEC",
    lifecycle_state: lifecycle,
    approval,
  });
}

function makeHostExecutorSpy() {
  return vi.fn(async () => ({
    exitCode: 0,
    stdout: "HOST_EXECUTED",
    stderr: "",
    durationMs: 1,
    timedOut: false,
    truncated: false,
  }));
}

type CommandRunner =
  typeof import("../../daemon/runner/command-runner").runCommand;

describe("A2: 执行模式门禁", () => {
  it("断言 1: SANDBOX_ENFORCED 合同经容器 backend 正常执行（容器路径回归）", async () => {
    const repo = initGitRepo("stagent-a2-sandbox-");
    const store = new ContractStore(repo);
    const calls: SandboxRunInput[] = [];
    const verificationHost: ContainerHostPort = {
      kind: "docker/mock-a2",
      isAvailable: () => true,
      run: async (input) => {
        calls.push(input);
        return {
          exitCode: 0,
          stdout: "container-ok",
          stderr: "",
          via: "exit",
          durationMs: 1,
        };
      },
    };
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      verificationContainerHost: verificationHost,
    });
    const contract = makeContract({
      lifecycle: "PENDING_APPROVAL",
      controlMode: "SANDBOX_ENFORCED",
      title: "sandbox normal execution",
    });
    store.save(contract);

    const approved = await orchestrator.approve(contract.contract_id, "tina");
    expect(approved.lifecycle_state).toBe("EXECUTING");

    const outcome = await orchestrator.execute(contract.contract_id);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((call) => call.mountMode === "readonly_enforced")).toBe(
      true,
    );
    expect(outcome.evidence.verdict.status).toBe("PASSED");
    expect(outcome.contract.lifecycle_state).toBe("AUDITED");
  });

  it("断言 2: GATEWAY_ENFORCED 合同的 Worker 命令被拒绝，错误可归因，不到达 host spawn", async () => {
    const worktree = makeTempWorktree("stagent-a2-gateway-");
    const contract = makeContract({
      lifecycle: "EXECUTING",
      controlMode: "GATEWAY_ENFORCED",
    });
    const hostExecutor = makeHostExecutorSpy();
    const gateway = new ScopedWorktreeGateway(worktree, contract, {
      commandExecutor: hostExecutor as unknown as CommandRunner,
      commandExecutorIsContainer: true,
    });

    const res = await gateway.callTool("stagent_exec_command", {
      command_alias: "verify",
    });

    expect(res.isError).toBe(true);
    expect(res.error?.code).toBe(E_CONTROL_MODE_NOT_ENFORCED);
    expect(hostExecutor).not.toHaveBeenCalled();
    expect(
      gateway
        .getAuditLog()
        .some(
          (entry) =>
            entry.violationCode === E_CONTROL_MODE_NOT_ENFORCED &&
            entry.outcome === "BLOCKED",
        ),
    ).toBe(true);
  });

  it("A2: STAGENT_DISABLE_CONTAINER=1 时门禁仍先于逃生舱拒绝非 SANDBOX 合同", async () => {
    const previous = process.env["STAGENT_DISABLE_CONTAINER"];
    process.env["STAGENT_DISABLE_CONTAINER"] = "1";
    try {
      const worktree = makeTempWorktree("stagent-a2-escape-hatch-");
      const contract = makeContract({
        lifecycle: "EXECUTING",
        controlMode: "GATEWAY_ENFORCED",
      });
      const hostExecutor = makeHostExecutorSpy();
      const gateway = new ScopedWorktreeGateway(worktree, contract, {
        commandExecutor: hostExecutor as unknown as CommandRunner,
        commandExecutorIsContainer: true,
      });
      const res = await gateway.callTool("stagent_exec_command", {
        command_alias: "verify",
      });
      expect(res.isError).toBe(true);
      expect(res.error?.code).toBe(E_CONTROL_MODE_NOT_ENFORCED);
      expect(hostExecutor).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete process.env["STAGENT_DISABLE_CONTAINER"];
      } else {
        process.env["STAGENT_DISABLE_CONTAINER"] = previous;
      }
    }
  });

  it("断言 3: control_mode 缺失或未知值时 fail-closed 拒绝（非默认放行）", async () => {
    const worktree = makeTempWorktree("stagent-a2-invalid-");
    const base = makeContract({
      lifecycle: "EXECUTING",
      controlMode: "GATEWAY_ENFORCED",
    });
    const missingMode = {
      ...base,
      worker_spec: undefined,
    } as unknown as SoftwareContract;
    const unknownMode = {
      ...base,
      worker_spec: {
        ...base.worker_spec,
        control_mode: "UNKNOWN_MODE",
      },
    } as unknown as SoftwareContract;

    for (const contract of [missingMode, unknownMode]) {
      const hostExecutor = makeHostExecutorSpy();
      const gateway = new ScopedWorktreeGateway(worktree, contract, {
        commandExecutor: hostExecutor as unknown as CommandRunner,
        commandExecutorIsContainer: true,
      });
      const res = await gateway.callTool("stagent_exec_command", {
        command_alias: "verify",
      });
      expect(res.isError).toBe(true);
      expect(res.error?.code).toBe(E_CONTROL_MODE_NOT_ENFORCED);
      expect(hostExecutor).not.toHaveBeenCalled();
    }
  });

  it("断言 4: SANDBOX_ENFORCED 容器能力不可用时 fail-closed，无 host fallback", async () => {
    const worktree = makeTempWorktree("stagent-a2-nocontainer-");
    const contract = makeContract({
      lifecycle: "EXECUTING",
      controlMode: "SANDBOX_ENFORCED",
    });
    const hostExecutor = makeHostExecutorSpy();
    const gateway = new ScopedWorktreeGateway(worktree, contract, {
      commandExecutor: hostExecutor as unknown as CommandRunner,
      commandExecutorIsContainer: false,
    });
    const res = await gateway.callTool("stagent_exec_command", {
      command_alias: "verify",
    });
    expect(res.isError).toBe(true);
    expect(res.error?.code).toBe(E_CONTROL_MODE_NOT_ENFORCED);
    expect(hostExecutor).not.toHaveBeenCalled();

    const repo = tmpDir("stagent-a2-worker-nocontainer-");
    const store = new ContractStore(repo);
    const workerContract = makeContract({
      lifecycle: "EXECUTING",
      controlMode: "SANDBOX_ENFORCED",
      adapterId: "stagent.openhands.sandbox.v0",
      title: "sandbox worker container unavailable",
    });
    store.save(workerContract);
    const orchestrator = new ContractOrchestrator({ repoRoot: repo });
    await expect(
      orchestrator.runWorker(workerContract.contract_id, {
        skipDesignStep: true,
        twoPhase: { obligations: [], waived: [] },
      }),
    ).rejects.toMatchObject({
      code: "E_ADAPTER_SANDBOX_LOCKED",
    });
  });

  it("断言 5a: 终态合同不追溯、不修改", async () => {
    const repo = tmpDir("stagent-a2-terminal-");
    const store = new ContractStore(repo);
    const orchestrator = new ContractOrchestrator({ repoRoot: repo });

    for (const state of ["MERGED", "ABORTED"] as const) {
      const contract = makeContract({
        lifecycle: state,
        controlMode: "GATEWAY_ENFORCED",
        title: `terminal-${state}`,
      });
      store.save(contract);
      const file = store.filePath(contract.contract_id);
      const before = fs.readFileSync(file, "utf8");

      await expect(
        orchestrator.approve(contract.contract_id, "tina"),
      ).rejects.toBeInstanceOf(InvalidStateTransitionError);
      await expect(
        orchestrator.execute(contract.contract_id),
      ).rejects.toBeInstanceOf(InvalidStateTransitionError);
      await expect(
        orchestrator.runWorker(contract.contract_id, {
          skipDesignStep: true,
          twoPhase: { obligations: [], waived: [] },
        }),
      ).rejects.toBeInstanceOf(InvalidStateTransitionError);

      expect(store.get(contract.contract_id)?.lifecycle_state).toBe(state);
      expect(fs.readFileSync(file, "utf8")).toBe(before);
    }
  });

  it("断言 5b: 待审批 GATEWAY_ENFORCED 合同 approve 时拒绝并保持未批准现场", async () => {
    const repo = tmpDir("stagent-a2-pending-");
    const store = new ContractStore(repo);
    const orchestrator = new ContractOrchestrator({ repoRoot: repo });
    const contract = makeContract({
      lifecycle: "PENDING_APPROVAL",
      controlMode: "GATEWAY_ENFORCED",
      title: "pending gateway approve rejected",
    });
    store.save(contract);
    const file = store.filePath(contract.contract_id);
    const before = fs.readFileSync(file, "utf8");

    await expect(
      orchestrator.approve(contract.contract_id, "tina"),
    ).rejects.toMatchObject({
      name: "CommandSecurityError",
      code: E_CONTROL_MODE_NOT_ENFORCED,
    });

    const after = store.get(contract.contract_id);
    expect(after?.lifecycle_state).toBe("PENDING_APPROVAL");
    expect(after?.approval.status).toBe("PENDING_REVIEW");
    expect(after?.approval.approved_by).toBeUndefined();
    expect(fs.readFileSync(file, "utf8")).toBe(before);
    expect(fs.existsSync(path.join(repo, ".stagent", "worktrees"))).toBe(false);
  });

  it("断言 5c: 进行中 GATEWAY_ENFORCED 合同在 execute/runWorker 检查点拒绝且不改状态", async () => {
    const repo = tmpDir("stagent-a2-inflight-");
    const store = new ContractStore(repo);
    const orchestrator = new ContractOrchestrator({ repoRoot: repo });
    const contract = makeContract({
      lifecycle: "EXECUTING",
      controlMode: "GATEWAY_ENFORCED",
      title: "inflight gateway checkpoint rejected",
    });
    store.save(contract);
    const file = store.filePath(contract.contract_id);
    const before = fs.readFileSync(file, "utf8");

    await expect(
      orchestrator.execute(contract.contract_id),
    ).rejects.toMatchObject({
      name: "CommandSecurityError",
      code: E_CONTROL_MODE_NOT_ENFORCED,
    });
    await expect(
      orchestrator.runWorker(contract.contract_id, {
        skipDesignStep: true,
        twoPhase: { obligations: [], waived: [] },
      }),
    ).rejects.toMatchObject({
      name: "CommandSecurityError",
      code: E_CONTROL_MODE_NOT_ENFORCED,
    });

    expect(store.get(contract.contract_id)?.lifecycle_state).toBe("EXECUTING");
    expect(fs.readFileSync(file, "utf8")).toBe(before);
  });
});
