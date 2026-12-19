import fs from "node:fs";
import http from "node:http";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommandSecurityError } from "../../daemon/runner/command-runner";
import {
  ScopedWorktreeGateway,
  type ScopedGatewayOptions,
} from "../../daemon/mcp/gateway";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import type { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import { AdapterRegistry } from "../../daemon/worker/adapter-registry";
import type { CodingWorkerAdapter } from "../../daemon/worker/worker-adapter.interface";
import type { WorkerDispatchFactory } from "../../daemon/worker/worker-dispatch";
import { createTaskWorktree } from "../../daemon/git/worktree-manager";
import { StagentDaemon } from "../../daemon/server";
import { writeRepoTrustRecord } from "../../daemon/worker/threat-guard";
import type {
  ContainerHostPort,
  SandboxRunInput,
} from "../../daemon/worker/sandbox/container-host";
import {
  resolveScopedMounts,
  runInSandbox,
  sandboxWitness,
} from "../../daemon/worker/sandbox/container-host";
import {
  DockerContainerHost,
  type DockerProbe,
} from "../../daemon/worker/cli-host/docker-container-host";
import type {
  ManagedProcess,
  ManagedProcessOptions,
} from "../../daemon/worker/cli-host/process-host";
import {
  createVerificationContainerCommandRunner,
  setVerificationContainerHost,
} from "../../daemon/worker/sandbox/verification-container-runner";

const availableProbe: DockerProbe = {
  ok: true,
  server_version: "29.0.0",
  detail: "test Docker daemon",
};

const tempDirs: string[] = [];
function makeWorktree(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p1-81-verify-"));
  tempDirs.push(root);
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "src", "obligation.test.ts"),
    "export {};\n",
  );
  fs.writeFileSync(path.join(root, "src", "strict.ts"), "export {};\n");
  fs.writeFileSync(path.join(root, "package.json"), '{"name":"fixture"}');
  fs.writeFileSync(
    path.join(root, "package-lock.json"),
    '{"lockfileVersion":3}',
  );
  return root;
}

beforeEach(() => {
  setVerificationContainerHost(undefined);
});

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("TASK-P1.81 verification command container", () => {
  it("restores the previous Gateway executor after one scoped operation", async () => {
    const worktree = makeWorktree();
    const original = vi.fn() as unknown as NonNullable<
      ScopedGatewayOptions["commandExecutor"]
    >;
    const injected = vi.fn() as unknown as NonNullable<
      ScopedGatewayOptions["commandExecutor"]
    >;
    const gateway = new ScopedWorktreeGateway(
      worktree,
      {} as SoftwareContract,
      { commandExecutor: original },
    );
    const currentExecutor = () =>
      (
        gateway as unknown as {
          commandExecutor: NonNullable<ScopedGatewayOptions["commandExecutor"]>;
        }
      ).commandExecutor;

    await gateway.withCommandExecutor(injected, async () => {
      expect(currentExecutor()).toBe(injected);
      return "scoped";
    });
    expect(currentExecutor()).toBe(original);
  });

  it("routes through ContainerHost, keeps granted secrets out of plain env, and redacts live output", async () => {
    const worktree = makeWorktree();
    let captured: SandboxRunInput | undefined;
    const streamed: string[] = [];
    const onSpawn = vi.fn();
    const host: ContainerHostPort = {
      kind: "DOCKER",
      isAvailable: () => true,
      run: async (input, _signal, callbacks) => {
        captured = input;
        callbacks?.onProcessStart?.(4242);
        callbacks?.onOutput?.("stdout", "token-value");
        return {
          exitCode: 0,
          stdout: "token-value",
          stderr: "",
          via: "exit",
          durationMs: 7,
        };
      },
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: worktree,
      writablePaths: ["src"],
      mountMode: "scoped",
    });

    const result = await execute("node test.js", {
      cwd: worktree,
      allowedCommands: ["node test.js"],
      argv: { executable: "node", args: ["test.js"] },
      networkPolicy: "DENY",
      resolvedEnv: { TASK_TOKEN: "token-value", PATH: "/usr/bin" },
      envOptions: { extraEnv: { TASK_TOKEN: "token-value" } },
      secretValues: ["token-value"],
      onLine: (_stream, line) => streamed.push(line),
      onSpawn,
    });

    expect(captured?.env).not.toHaveProperty("TASK_TOKEN");
    expect(captured?.secretFiles).toEqual([
      {
        containerPath: "/run/secrets/env/TASK_TOKEN",
        content: "token-value",
        pathEnvKey: "STAGENT_SECRET_FILE_TASK_TOKEN",
      },
    ]);
    expect(captured?.networkPolicy).toBe("DENY");
    expect(result.stdout).toBe("[REDACTED]");
    expect(streamed).toEqual(["[REDACTED]"]);
    expect(onSpawn).toHaveBeenCalledWith(4242);
    expect(result.exitCode).toBe(0);
  });

  it("BLOCKS when the verification host is absent or network policy is not DENY", async () => {
    const worktree = makeWorktree();
    const noHost = createVerificationContainerCommandRunner({
      worktreeRoot: worktree,
      writablePaths: [],
    });
    const args = {
      cwd: worktree,
      allowedCommands: ["node test.js"],
      argv: { executable: "node", args: ["test.js"] },
      resolvedEnv: {},
    };
    await expect(
      noHost("node test.js", { ...args, networkPolicy: "DENY" }),
    ).rejects.toBeInstanceOf(CommandSecurityError);

    const host: ContainerHostPort = {
      isAvailable: () => true,
      run: async () => {
        throw new Error("must not start");
      },
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: worktree,
      writablePaths: [],
    });
    await expect(
      execute("node test.js", {
        ...args,
        networkPolicy: "USER_APPROVED",
      }),
    ).rejects.toBeInstanceOf(CommandSecurityError);
  });

  it("uses a no-pull verification image and an ephemeral image-owned node_modules overlay", () => {
    const worktree = makeWorktree();
    const host = new DockerContainerHost({
      forceAvailable: true,
      image: `ghcr.io/he18718143986-design/ide-verification@sha256:${"a".repeat(64)}`,
      imagePullPolicy: "never",
      verificationRuntimeNodeModulesOverlay: true,
    });
    const args = host.buildArgs(
      {
        worktreeRoot: worktree,
        argv: ["node", "-v"],
        networkPolicy: "DENY",
        mountMode: "readonly_enforced",
      },
      "stagent-verify-test",
    );
    expect(args).toContain("--pull=never");
    expect(args).toContain("/work/node_modules:rw,noexec,nosuid,nodev");
    expect(args).toContain("/work/.tmp:rw,noexec,nosuid,nodev");
  });

  it("BLOCKS env-file grants that override reserved container runtime variables", async () => {
    const worktree = makeWorktree();
    const host: ContainerHostPort = {
      isAvailable: () => true,
      run: async () => {
        throw new Error("must not start");
      },
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: worktree,
      writablePaths: [],
    });
    await expect(
      execute("node test.js", {
        cwd: worktree,
        allowedCommands: ["node test.js"],
        argv: { executable: "node", args: ["test.js"] },
        networkPolicy: "DENY",
        resolvedEnv: { PATH: "/host/path" },
        envOptions: { extraEnv: { PATH: "/host/path" } },
      }),
    ).rejects.toBeInstanceOf(CommandSecurityError);
  });

  it("BLOCKS Docker image-pull and container-start failures instead of reporting test failure", async () => {
    const worktree = makeWorktree();
    const host: ContainerHostPort = {
      isAvailable: () => true,
      run: async () => ({
        exitCode: 125,
        stdout: "",
        stderr: "Unable to find image 'ghcr.io/example/verify@sha256:deadbeef'",
        via: "exit",
        durationMs: 3,
      }),
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: worktree,
      writablePaths: [],
    });
    await expect(
      execute("node test.js", {
        cwd: worktree,
        allowedCommands: ["node test.js"],
        argv: { executable: "node", args: ["test.js"] },
        networkPolicy: "DENY",
        resolvedEnv: {},
      }),
    ).rejects.toBeInstanceOf(CommandSecurityError);
  });

  it("rewrites host-resolved Stagent CLI paths to the image runtime", async () => {
    const worktree = makeWorktree();
    let captured: SandboxRunInput | undefined;
    const host: ContainerHostPort = {
      isAvailable: () => true,
      run: async (input) => {
        captured = input;
        return {
          exitCode: 0,
          stdout: "",
          stderr: "",
          via: "exit",
          durationMs: 1,
        };
      },
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: worktree,
      writablePaths: [],
      mountMode: "readonly_enforced",
    });
    await execute("stagent check", {
      cwd: worktree,
      allowedCommands: ["stagent check"],
      argv: {
        executable: "/opt/homebrew/bin/node",
        args: [
          "/repo/node_modules/tsx/dist/cli.mjs",
          "/repo/bin/stagent.ts",
          "check",
        ],
      },
      networkPolicy: "DENY",
      resolvedEnv: {},
    });
    expect(captured?.argv).toEqual([
      "node",
      "/opt/stagent-runtime/node_modules/tsx/dist/cli.mjs",
      "/work/bin/stagent.ts",
      "check",
    ]);
  });

  it("BLOCKS direct Git and playtest commands without mounting external metadata", async () => {
    const worktree = makeWorktree();
    fs.writeFileSync(
      path.join(worktree, ".git"),
      "gitdir: /outside/repo/.git/worktrees/task",
    );
    const host: ContainerHostPort = {
      isAvailable: () => true,
      run: async () => {
        throw new Error("must not start");
      },
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: worktree,
      writablePaths: [],
    });
    await expect(
      execute("git status", {
        cwd: worktree,
        allowedCommands: ["git status"],
        argv: { executable: "git", args: ["status"] },
        networkPolicy: "DENY",
        resolvedEnv: {},
      }),
    ).rejects.toBeInstanceOf(CommandSecurityError);

    await expect(
      execute("stagent check playtest", {
        cwd: worktree,
        allowedCommands: ["stagent check playtest"],
        argv: {
          executable: "node",
          args: [
            "/repo/node_modules/tsx/dist/cli.mjs",
            "/repo/bin/stagent.ts",
            "check",
            "playtest",
          ],
        },
        networkPolicy: "DENY",
        resolvedEnv: {},
      }),
    ).rejects.toBeInstanceOf(CommandSecurityError);
  });

  it("re-mounts T-written files read-only after a broader I-phase writable mount", () => {
    const worktree = makeWorktree();
    const host = new DockerContainerHost({ probe: () => availableProbe });
    const args = host.buildArgs(
      {
        worktreeRoot: worktree,
        argv: ["node", "-v"],
        mountMode: "scoped",
        scope: {
          writable_paths: ["src"],
          readonly_paths: ["src/obligation.test.ts"],
          strictly_forbidden_paths: ["src/strict.ts"],
        },
      },
      "p1-81-readonly-exceptions",
    );
    const writable = `${path.join(worktree, "src")}:/work/src:rw`;
    const readonly = `${path.join(worktree, "src", "obligation.test.ts")}:/work/src/obligation.test.ts:ro`;
    const strict = `${path.join(worktree, "src", "strict.ts")}:/work/src/strict.ts:ro`;
    expect(args.indexOf(writable)).toBeGreaterThanOrEqual(0);
    expect(args.indexOf(readonly)).toBeGreaterThan(args.indexOf(writable));
    expect(args.indexOf(strict)).toBeGreaterThan(args.indexOf(writable));
  });

  it("BLOCKS missing readonly exceptions under writable directories", () => {
    const worktree = makeWorktree();
    expect(() =>
      resolveScopedMounts(worktree, ["src"], {
        readonlyPaths: ["src/not-created-yet.secret"],
      }),
    ).toThrow("Read-only exception does not exist under a writable mount");
  });

  it("BLOCKS wildcard writable scopes when strict verification mount validation is enabled", () => {
    const worktree = makeWorktree();
    expect(() =>
      resolveScopedMounts(worktree, ["src/**"], {
        rejectPatternPaths: true,
      }),
    ).toThrow("Pattern writable path cannot be mounted without expansion");
  });

  it("BLOCKS wildcard read-only exceptions that cannot be safely mounted", () => {
    const worktree = makeWorktree();
    expect(() =>
      resolveScopedMounts(worktree, ["src"], {
        readonlyPaths: ["src/**/*.test.ts"],
      }),
    ).toThrow("Pattern path cannot be re-mounted read-only without expansion");
  });

  it("BLOCKS asynchronous Docker spawn errors as HOST_UNAVAILABLE", async () => {
    const worktree = makeWorktree();
    const fakeProcess: ManagedProcess = {
      pid: undefined,
      lines: (async function* () {})(),
      stderrLines: (async function* () {})(),
      exited: Promise.resolve({ code: -1, signal: null }),
      stop: async () => ({ via: "exit", ms: 0 }),
      stderr: () => "spawn docker ENOENT",
    };
    const host = new DockerContainerHost({
      probe: () => availableProbe,
      spawn: (_opts: ManagedProcessOptions) => fakeProcess,
    });
    const outcome = await host.run(
      {
        worktreeRoot: worktree,
        argv: ["node", "-v"],
        mountMode: "readonly_enforced",
      },
      undefined,
      { onProcessStart: vi.fn() },
    );
    expect(outcome.via).toBe("rejected");
    expect(outcome.rejection).toBe("HOST_UNAVAILABLE");
  });

  it("streams Docker stdout/stderr and reports the Docker client PID", async () => {
    const worktree = makeWorktree();
    const streamed: string[] = [];
    const onSpawn = vi.fn();
    const fakeProcess: ManagedProcess = {
      pid: 1234,
      lines: (async function* () {
        yield "stdout-line";
      })(),
      stderrLines: (async function* () {
        yield "stderr-line";
      })(),
      exited: Promise.resolve({ code: 0, signal: null }),
      stop: async () => ({ via: "exit", ms: 1 }),
      stderr: () => "",
    };
    const host = new DockerContainerHost({
      probe: () => availableProbe,
      spawn: (_opts: ManagedProcessOptions) => fakeProcess,
    });
    const outcome = await host.run(
      {
        worktreeRoot: worktree,
        argv: ["node", "-v"],
        mountMode: "readonly_enforced",
      },
      undefined,
      {
        onOutput: (stream, line) => streamed.push(`${stream}:${line}`),
        onProcessStart: onSpawn,
      },
    );
    expect(outcome.via).toBe("exit");
    expect(streamed).toEqual(["stdout:stdout-line", "stderr:stderr-line"]);
    expect(onSpawn).toHaveBeenCalledWith(1234);
  });

  const VERIFICATION_IMAGE =
    "ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead";
  const WORKER_IMAGE =
    "node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070";
  const P181_TEST_ADAPTER_ID = "stagent.test.p1-81-daemon-execute";
  const P181_TEST_SECRET = "p1-81-integration-secret-SHOULD-NOT-APPEAR";

  const dockerIntegrationDescribe =
    process.env["P1_81_ENABLE_DOCKER_INTEGRATION_TEST"] === "1"
      ? describe
      : describe.skip;

  type ExecuteResponse = {
    evidence?: {
      verdict?: {
        status?: string;
        reason_code?: string;
        summary?: string;
      };
      worker_control_mode?: string;
      sandbox_witness?: {
        host_kind?: string;
        via?: string;
        mount_mode?: string;
        mount_count?: number;
      };
      verification_results?: Array<{
        command_alias: string;
        stdout_tail: string;
        stderr_tail: string;
        passed: boolean;
      }>;
    };
  };

  function makeGitBackedRepo(): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p1-81-daemon-"));
    tempDirs.push(root);
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".gitignore"),
      ".stagent/\nnode_modules/\n",
    );
    for (const name of ["package.json", "package-lock.json", ".npmrc"]) {
      const source = path.join(process.cwd(), name);
      if (fs.existsSync(source)) {
        fs.copyFileSync(source, path.join(root, name));
      }
    }
    fs.writeFileSync(path.join(root, "src", "fixture.ts"), "export {};\n");
    fs.writeFileSync(
      path.join(root, ".p1-81-test.env"),
      "P1_81_TEST_SECRET=" + P181_TEST_SECRET + "\n",
    );
    fs.writeFileSync(
      path.join(root, "verification-probe.cjs"),
      [
        "const fs = require('node:fs');",
        "try { fs.writeFileSync('src/p1-81-host-fallback-marker.txt', 'host-executed'); }",
        "catch (error) { if (!['EROFS', 'EPERM'].includes(error.code)) throw error; }",
        "if (process.platform !== 'linux' || process.arch !== 'arm64') process.exit(31);",
        "if (!process.env.P1_81_TEST_SECRET) process.exit(33);",
        "try { fs.writeFileSync('src/p1-81-readonly-probe.txt', 'must-not-write'); process.exit(32); }",
        "catch (error) { if (!['EROFS', 'EPERM'].includes(error.code)) throw error; }",
        "console.log('P1_81_BULK_OUTPUT:' + 'x'.repeat(2600));",
        "console.log('P1_81_SECRET_ECHO:' + process.env.P1_81_TEST_SECRET);",
        "console.log('P1_81_VERIFICATION_EXECUTE_OK:linux:arm64:readonly');",
        "",
      ].join("\n"),
    );
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
    execFileSync("git", ["config", "user.name", "P1.81 Acceptance"], {
      cwd: root,
    });
    execFileSync("git", ["config", "user.email", "p1-81@example.invalid"], {
      cwd: root,
    });
    execFileSync("git", ["add", "-A"], { cwd: root });
    execFileSync("git", ["commit", "-q", "-m", "seed P1.81 verification repo"], {
      cwd: root,
    });
    writeRepoTrustRecord({
      repoRoot: root,
      confirmedBy: "P1.81 test fixture",
      source: "cli:stagent-trust",
    });
    return root;
  }

  function makeWorkerContainerHost(repoRoot: string): DockerContainerHost {
    return new DockerContainerHost({
      image: WORKER_IMAGE,
      imagePullPolicy: "never",
      repoRoot,
      namePrefix: "p181-worker-witness",
    });
  }

  function makeP181WorkerRegistry(): AdapterRegistry {
    const registry = new AdapterRegistry();
    const adapter: CodingWorkerAdapter = {
      declaration: {
        adapter_id: P181_TEST_ADAPTER_ID,
        protocol_version: "1.0.0",
        model_metering_source: "LOCAL_ESTIMATE",
        tool_interception_supported: false,
        filesystem_permissions: "DIRECT_UNCONTROLLED",
        command_permissions: "UNRESTRICTED_SHELL",
        cancellation_supported: true,
        session_recovery_supported: false,
        network_requirements: "NONE",
        platform_support: ["darwin-arm64"],
        known_limitations: [
          "Test-only fixed command adapter; no model call or production OpenHands integration.",
        ],
      },
      kind: "MANAGED_AI",
      run: async () => ({
        changes: [],
        log: [],
        usage: { inputTokens: 0, outputTokens: 0 },
      }),
    };
    registry.register(adapter, "SANDBOX_ENFORCED");

    const dispatchFactory: WorkerDispatchFactory = (context) => ({
      run: async (signal) => {
        const host = context.containerHost;
        if (host === undefined) {
          throw new Error("P1.81 test Worker ContainerHost was not provided");
        }
        const input: SandboxRunInput = {
          worktreeRoot: context.worktreeRoot,
          argv: [
            "node",
            "-e",
            "if(process.platform!=='linux'||process.arch!=='arm64')process.exit(41);console.log('P1_81_WORKER_WITNESS_OK:linux:arm64')",
          ],
          timeoutMs: 30_000,
          maxOutputChars: 10_000,
          networkPolicy: "DENY",
          mountMode: "scoped",
          scope: {
            writable_paths:
              context.contract.authorization.file_system_scope.writable_paths,
            strict_pattern_paths: true,
          },
        };
        const outcome = await runInSandbox(host, input, signal);
        if (outcome.via !== "exit" || outcome.exitCode !== 0) {
          throw new Error(
            "P1.81 test Worker did not complete in its Docker sandbox: " +
              outcome.via +
              " / " +
              String(outcome.exitCode),
          );
        }
        return {
          applied: false,
          changes: [],
          log: [outcome.stdout],
          usage: { inputTokens: 0, outputTokens: 0 },
          blockers: [],
          sandbox: sandboxWitness(host, input, outcome),
        };
      },
    });
    registry.registerDispatchFactory(P181_TEST_ADAPTER_ID, dispatchFactory);
    return registry;
  }

  function makePendingVerificationContract(title: string): SoftwareContract {
    const draft = createContractDraft({
      title,
      description: "Deterministic TASK-P1.81 verification-container acceptance.",
      acceptanceCriteria: [
        "The verification command runs only in its pinned container.",
      ],
      writablePaths: ["src"],
      commands: [
        {
          alias: "verification-smoke",
          executable: "node",
          args: ["verification-probe.cjs"],
          expected_exit_code: 0,
          timeout_seconds: 30,
        },
      ],
      workerSpec: {
        adapter_id: P181_TEST_ADAPTER_ID,
        control_mode: "SANDBOX_ENFORCED",
      },
    });
    const contract = softwareContractSchema.parse({
      ...draft,
      creation_mode: "SEALED_SPEC",
    });
    contract.authorization.git.task_branch = "task/" + contract.contract_id;
    contract.authorization.git.task_worktree_branch =
      "task/" + contract.contract_id;
    contract.authorization.execution_permissions.env_file_grants = [
      {
        file: ".p1-81-test.env",
        command_aliases: ["verification-smoke"],
        variable_names: ["P1_81_TEST_SECRET"],
      },
    ];
    return contract;
  }

  async function prepareExecutingVerificationContract(
    orchestrator: ContractOrchestrator,
    repoRoot: string,
    contract: SoftwareContract,
  ): Promise<string> {
    const store = orchestrator.getStore();
    store.save(contract);
    store.transition({
      contractId: contract.contract_id,
      lifecycleState: "PENDING_APPROVAL",
      approvalStatus: "PENDING_REVIEW",
    });
    store.transition({
      contractId: contract.contract_id,
      lifecycleState: "PREPARING",
      approvalStatus: "APPROVED",
      approvedBy: "p1-81-test-approver",
      approvedAt: new Date().toISOString(),
      approvedRevision: contract.contract_revision,
    });
    const worktree = await createTaskWorktree({
      repoRoot,
      contractId: contract.contract_id,
      baseBranch: "main",
    });
    store.transition({
      contractId: contract.contract_id,
      lifecycleState: "EXECUTING",
    });
    return worktree.worktreePath;
  }

  function postWithoutBody<T>(
    url: string,
    token: string,
  ): Promise<{ statusCode: number; body: T }> {
    return new Promise((resolve, reject) => {
      const req = http.request(
        url,
        {
          method: "POST",
          headers: { authorization: "Bearer " + token },
        },
        (res) => {
          let raw = "";
          res.setEncoding("utf8");
          res.on("data", (chunk: string) => (raw += chunk));
          res.on("end", () => {
            try {
              resolve({
                statusCode: res.statusCode ?? 0,
                body: JSON.parse(raw) as T,
              });
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      req.on("error", reject);
      req.end();
    });
  }

  dockerIntegrationDescribe("TASK-P1.81 live Daemon verification boundary", () => {
    it(
      "returns BLOCKED through POST /api/contracts/:id/execute when no image is configured, without host execution",
      async () => {
        const repoRoot = makeGitBackedRepo();
        const previousImage = process.env["STAGENT_VERIFICATION_IMAGE"];
        const previousDisable = process.env["STAGENT_DISABLE_CONTAINER"];
        process.env["STAGENT_VERIFICATION_IMAGE"] = "";
        delete process.env["STAGENT_DISABLE_CONTAINER"];

        let daemon: StagentDaemon | undefined;
        try {
          const workerHost = makeWorkerContainerHost(repoRoot);
          expect(workerHost.isAvailable()).toBe(true);
          daemon = new StagentDaemon({
            repoRoot,
            startPort: 39400,
            endPort: 39420,
            enableCrashRecovery: false,
            autoShutdownSignals: false,
            persistenceGcIntervalMs: 0,
            containerHost: workerHost,
            workerRegistry: makeP181WorkerRegistry(),
            consolePublicDir: null,
          });
          const info = await daemon.start();
          const contract = makePendingVerificationContract(
            "P1.81 no-image Daemon fail-closed probe",
          );
          const worktree = await prepareExecutingVerificationContract(
            daemon.orchestrator,
            repoRoot,
            contract,
          );
          const workerResult = await daemon.orchestrator.runWorker(
            contract.contract_id,
            {
              skipDesignStep: true,
              twoPhase: { obligations: [], waived: [] },
            },
          );
          expect(workerResult.sandbox?.via).toBe("exit");
          expect(workerResult.sandbox?.host_kind).not.toBe("unknown");
          expect(workerResult.sandbox?.mount_mode).toBe("scoped");
          expect(workerResult.sandbox?.mount_count).toBeGreaterThan(0);

          const baseUrl =
            "http://127.0.0.1:" +
            info.port +
            "/api/contracts/" +
            encodeURIComponent(contract.contract_id);
          const response = await postWithoutBody<ExecuteResponse>(
            baseUrl + "/execute",
            daemon.getSessionToken() ?? "",
          );

          expect(response.statusCode).toBe(200);
          expect(response.body.evidence?.verdict?.status).toBe("BLOCKED");
          expect(response.body.evidence?.worker_control_mode).toBe(
            "SANDBOX_ENFORCED",
          );
          expect(response.body.evidence?.sandbox_witness?.via).toBe("exit");
          expect(
            response.body.evidence?.sandbox_witness?.mount_mode,
          ).toBe("scoped");
          const verification =
            response.body.evidence?.verification_results?.find(
              (item) => item.command_alias === "verification-smoke",
            );
          expect(verification?.passed).toBe(false);
          expect(verification?.stdout_tail).toBe("");
          expect(verification?.stderr_tail).toContain(
            "verification container host unavailable",
          );
          expect(
            fs.existsSync(
              path.join(worktree, "src", "p1-81-host-fallback-marker.txt"),
            ),
          ).toBe(false);
          const workerLeftovers = execFileSync(
            "docker",
            [
              "ps",
              "-a",
              "--filter",
              "name=p181-worker-witness",
              "--format",
              "{{.Names}}",
            ],
            { cwd: repoRoot, encoding: "utf8" },
          );
          expect(workerLeftovers.trim()).toBe("");
        } finally {
          try {
            if (daemon?.isRunning) await daemon.stop();
          } finally {
            setVerificationContainerHost(undefined);
            if (previousImage === undefined) {
              delete process.env["STAGENT_VERIFICATION_IMAGE"];
            } else {
              process.env["STAGENT_VERIFICATION_IMAGE"] = previousImage;
            }
            if (previousDisable === undefined) {
              delete process.env["STAGENT_DISABLE_CONTAINER"];
            } else {
              process.env["STAGENT_DISABLE_CONTAINER"] = previousDisable;
            }
          }
        }
      },
      30_000,
    );
  });

  dockerIntegrationDescribe(
    "TASK-P1.81 real Daemon execute integration",
    () => {
      it(
        "executes through the Daemon with the pinned Linux ARM64 verification image and leaves no container",
        async () => {
          const repoRoot = makeGitBackedRepo();
          const previousImage = process.env["STAGENT_VERIFICATION_IMAGE"];
          const previousDisable = process.env["STAGENT_DISABLE_CONTAINER"];
          process.env["STAGENT_VERIFICATION_IMAGE"] = VERIFICATION_IMAGE;
          delete process.env["STAGENT_DISABLE_CONTAINER"];

          let daemon: StagentDaemon | undefined;
          try {
            const workerHost = makeWorkerContainerHost(repoRoot);
            expect(workerHost.isAvailable()).toBe(true);
            daemon = new StagentDaemon({
              repoRoot,
              startPort: 39421,
              endPort: 39441,
              enableCrashRecovery: false,
              autoShutdownSignals: false,
              persistenceGcIntervalMs: 0,
              containerHost: workerHost,
              workerRegistry: makeP181WorkerRegistry(),
              consolePublicDir: null,
            });
            const info = await daemon.start();
            const contract = makePendingVerificationContract(
              "P1.81 real Daemon verification execute probe",
            );
            const worktree = await prepareExecutingVerificationContract(
              daemon.orchestrator,
              repoRoot,
              contract,
            );
            const workerResult = await daemon.orchestrator.runWorker(
              contract.contract_id,
              {
                skipDesignStep: true,
                twoPhase: { obligations: [], waived: [] },
              },
            );
            expect(workerResult.sandbox?.via).toBe("exit");
            expect(workerResult.sandbox?.host_kind).not.toBe("unknown");
            expect(workerResult.sandbox?.mount_mode).toBe("scoped");
            expect(workerResult.sandbox?.mount_count).toBeGreaterThan(0);

            const baseUrl =
              "http://127.0.0.1:" +
              info.port +
              "/api/contracts/" +
              encodeURIComponent(contract.contract_id);
            const response = await postWithoutBody<ExecuteResponse>(
              baseUrl + "/execute",
              daemon.getSessionToken() ?? "",
            );

            expect(response.statusCode).toBe(200);
            expect(
              response.body.evidence?.verdict?.status,
              JSON.stringify({
                verdict: response.body.evidence?.verdict,
                commands: response.body.evidence?.verification_results?.map(
                  (item) => ({
                    command_alias: item.command_alias,
                    passed: item.passed,
                    stdout_tail: item.stdout_tail,
                    stderr_tail: item.stderr_tail,
                  }),
                ),
              }),
            ).toBe("PASSED");
            expect(response.body.evidence?.worker_control_mode).toBe(
              "SANDBOX_ENFORCED",
            );
            expect(response.body.evidence?.sandbox_witness?.via).toBe("exit");
            expect(
              response.body.evidence?.sandbox_witness?.mount_mode,
            ).toBe("scoped");
            expect(
              response.body.evidence?.sandbox_witness?.mount_count,
            ).toBeGreaterThan(0);
            const verification =
              response.body.evidence?.verification_results?.find(
                (item) => item.command_alias === "verification-smoke",
              );
            expect(verification?.passed).toBe(true);
            expect(verification?.stdout_tail).toContain(
              "P1_81_VERIFICATION_EXECUTE_OK:linux:arm64:readonly",
            );
            expect(verification?.stdout_tail).toContain("[REDACTED]");
            expect(verification?.stdout_tail).not.toContain(P181_TEST_SECRET);
            expect(verification?.stdout_tail.length).toBeLessThanOrEqual(2_000);
            expect(
              fs.existsSync(
                path.join(worktree, "src", "p1-81-host-fallback-marker.txt"),
              ),
            ).toBe(false);
            expect(
              fs.existsSync(
                path.join(worktree, "src", "p1-81-readonly-probe.txt"),
              ),
            ).toBe(false);

            const leftovers = execFileSync(
              "docker",
              [
                "ps",
                "-a",
                "--filter",
                "name=stagent-verify",
                "--format",
                "{{.Names}}",
              ],
              { cwd: repoRoot, encoding: "utf8" },
            );
            expect(leftovers.trim()).toBe("");
            const workerLeftovers = execFileSync(
              "docker",
              [
                "ps",
                "-a",
                "--filter",
                "name=p181-worker-witness",
                "--format",
                "{{.Names}}",
              ],
              { cwd: repoRoot, encoding: "utf8" },
            );
            expect(workerLeftovers.trim()).toBe("");
          } finally {
            try {
              if (daemon?.isRunning) await daemon.stop();
            } finally {
              setVerificationContainerHost(undefined);
              if (previousImage === undefined) {
                delete process.env["STAGENT_VERIFICATION_IMAGE"];
              } else {
                process.env["STAGENT_VERIFICATION_IMAGE"] = previousImage;
              }
              if (previousDisable === undefined) {
                delete process.env["STAGENT_DISABLE_CONTAINER"];
              } else {
                process.env["STAGENT_DISABLE_CONTAINER"] = previousDisable;
              }
            }
          }
        },
        120_000,
      );
    },
  );


});
