import { describe, expect, it, vi } from "vitest";
import { CommandSecurityError } from "../../daemon/runner/command-runner";
import type { ContainerHostPort, SandboxRunInput, SandboxRunOutcome } from "../../daemon/worker/sandbox/container-host";
import { createVerificationContainerCommandRunner } from "../../daemon/worker/sandbox/verification-container-runner";

describe("P1.81 verification container command runner", () => {
  it("passes granted secrets as files, streams redacted output, and reports the Docker PID", async () => {
    let captured: SandboxRunInput | undefined;
    const streamed: string[] = [];
    const onSpawn = vi.fn();
    const host: ContainerHostPort = {
      kind: "docker/test",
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
        } satisfies SandboxRunOutcome;
      },
    };
    const execute = createVerificationContainerCommandRunner({
      host,
      worktreeRoot: "/tmp/task-worktree",
      writablePaths: ["src/**"],
      mountMode: "scoped",
    });

    const result = await execute("node test.js", {
      cwd: "/tmp/task-worktree",
      allowedCommands: ["node test.js"],
      argv: { executable: "node", args: ["test.js"] },
      networkPolicy: "DENY",
      resolvedEnv: {
        PATH: "/usr/bin",
        HOME: "/tmp",
        TASK_TOKEN: "token-value",
      },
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
        pathEnvKey: "TASK_TOKEN_FILE",
      },
    ]);
    expect(captured?.networkPolicy).toBe("DENY");
    expect(captured?.mountMode).toBe("scoped");
    expect(result.stdout).toBe("[REDACTED]");
    expect(streamed).toEqual(["[REDACTED]"]);
    expect(onSpawn).toHaveBeenCalledWith(4242);
    expect(result.exitCode).toBe(0);
  });

  it("fails closed without a configured verification host", async () => {
    const execute = createVerificationContainerCommandRunner({
      worktreeRoot: "/tmp/task-worktree",
      writablePaths: [],
    });
    await expect(
      execute("node test.js", {
        cwd: "/tmp/task-worktree",
        allowedCommands: ["node test.js"],
        argv: { executable: "node", args: ["test.js"] },
        networkPolicy: "DENY",
        resolvedEnv: {},
      }),
    ).rejects.toBeInstanceOf(CommandSecurityError);
  });

  it("rewrites host-resolved Stagent CLI paths to the image runtime", async () => {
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
      worktreeRoot: "/tmp/task-worktree",
      writablePaths: [],
      mountMode: "readonly_enforced",
    });
    await execute("stagent check", {
      cwd: "/tmp/task-worktree",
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
});
