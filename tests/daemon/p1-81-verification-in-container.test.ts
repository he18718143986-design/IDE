import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CommandSecurityError,
} from "../../daemon/runner/command-runner";
import { ScopedWorktreeGateway, type ScopedGatewayOptions } from "../../daemon/mcp/gateway";
import type { SoftwareContract } from "../../src/lib/contract.schema";
import type {
  ContainerHostPort,
  SandboxRunInput,
} from "../../daemon/worker/sandbox/container-host";
import { resolveScopedMounts } from "../../daemon/worker/sandbox/container-host";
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
  fs.writeFileSync(path.join(root, "src", "obligation.test.ts"), "export {};\n");
  fs.writeFileSync(path.join(root, "src", "strict.ts"), "export {};\n");
  fs.writeFileSync(path.join(root, "package.json"), '{"name":"fixture"}');
  fs.writeFileSync(path.join(root, "package-lock.json"), '{"lockfileVersion":3}');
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
    const original = vi.fn() as unknown as NonNullable<ScopedGatewayOptions["commandExecutor"]>;
    const injected = vi.fn() as unknown as NonNullable<ScopedGatewayOptions["commandExecutor"]>;
    const gateway = new ScopedWorktreeGateway(
      worktree,
      {} as SoftwareContract,
      { commandExecutor: original },
    );
    const currentExecutor = () =>
      (gateway as unknown as { commandExecutor: NonNullable<ScopedGatewayOptions["commandExecutor"]> })
        .commandExecutor;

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
    fs.writeFileSync(path.join(worktree, ".git"), "gitdir: /outside/repo/.git/worktrees/task");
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
    const host = new DockerContainerHost({ probe: () => availableProbe });
    expect(() =>
      host.buildArgs(
        {
          worktreeRoot: worktree,
          argv: ["node", "-v"],
          mountMode: "scoped",
          scope: {
            writable_paths: ["src/**"],
            strict_pattern_paths: true,
          },
        },
        "p1-81-wildcard-writable",
      ),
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
      { worktreeRoot: worktree, argv: ["node", "-v"], mountMode: "readonly_enforced" },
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
      lines: (async function* () { yield "stdout-line"; })(),
      stderrLines: (async function* () { yield "stderr-line"; })(),
      exited: Promise.resolve({ code: 0, signal: null }),
      stop: async () => ({ via: "exit", ms: 1 }),
      stderr: () => "",
    };
    const host = new DockerContainerHost({
      probe: () => availableProbe,
      spawn: (_opts: ManagedProcessOptions) => fakeProcess,
    });
    const outcome = await host.run({
      worktreeRoot: worktree,
      argv: ["node", "-v"],
      mountMode: "readonly_enforced",
    }, undefined, {
      onOutput: (stream, line) => streamed.push(`${stream}:${line}`),
      onProcessStart: onSpawn,
    });
    expect(outcome.via).toBe("exit");
    expect(streamed).toEqual(["stdout:stdout-line", "stderr:stderr-line"]);
    expect(onSpawn).toHaveBeenCalledWith(1234);
  });
});
