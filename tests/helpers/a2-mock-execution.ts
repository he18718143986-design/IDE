import fs from "node:fs";
import path from "node:path";
import {
  CommandSecurityError,
  type CommandResult,
  type CommandRunnerOptions,
} from "../../daemon/runner/command-runner";
import type {
  ContainerHostPort,
  SandboxRunInput,
  SandboxRunOutcome,
} from "../../daemon/worker/sandbox/container-host";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";

/**
 * Deterministic A2 test doubles. They model only the command effects exercised
 * by unit tests without invoking a host process or bypassing Gateway checks.
 */
export function createMockCommandExecutor(): (command: string, options: CommandRunnerOptions) => Promise<CommandResult> {
  return async (command, options) => {
    const argv = options.argv;
    const executable = argv?.executable ?? "";
    const args = argv?.args ?? [];
    const script = args[0] === "-e" ? (args[1] ?? "") : "";
    if (executable.includes("does-not-exist-j62")) {
      throw Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" });
    }
    let exitCode = 0;
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let stdoutBytes = 0;
    const bombMarker = script.includes("GW-TAIL")
      ? "GW-TAIL"
      : script.includes("EVI-TAIL")
        ? "EVI-TAIL"
        : undefined;
    if (bombMarker !== undefined) {
      stdout =
        "a".repeat(59_900) +
        "\n...[TRUNCATED]...\n" +
        "a".repeat(39_900) +
        "\n" +
        bombMarker +
        "\n";
      stdoutBytes =
        bombMarker === "GW-TAIL" ? 12 * 1024 * 1024 : 20 * 1024 * 1024;
      truncated = true;
    }
    if (
      options.allowedCommands !== undefined &&
      !options.allowedCommands.includes(command)
    ) {
      throw new CommandSecurityError(
        "Command is not authorized by the contract allowlist",
        command,
        "E_UNAUTHORIZED_COMMAND",
      );
    }
    const exit = /process\.exit\((\d+)\)/.exec(script);
    if (exit) exitCode = Number(exit[1]);
    if (script.includes("process.argv.slice(1)")) {
      stdout = JSON.stringify(args.slice(2)) + "\n";
    } else if (script.includes("env_state")) {
      const env = options.resolvedEnv ?? {};
      stdout = JSON.stringify({
        env_state: env["STAGENT_HOST_SECRET"] === undefined ? "absent" : "LEAK",
        allowed: String(env["ALLOWED_FLAG"]),
        hasPath: typeof env["PATH"] === "string",
      }) + "\n";
    } else if (script.includes("GRANTED_API_TOKEN")) {
      const granted = options.envOptions?.extraEnv?.["GRANTED_API_TOKEN"] ?? options.resolvedEnv?.["GRANTED_API_TOKEN"];
      stdout = JSON.stringify({ granted: String(granted) }) + "\n";
    }
    options.onSpawn?.(4242);
    return {
      command,
      exitCode,
      stdout,
      stderr,
      durationMs: 1,
      timedOut: false,
      aborted: false,
      sanitizedEnvKeys: [],
      truncated,
      stdoutBytes: stdoutBytes || Buffer.byteLength(stdout),
      stderrBytes: Buffer.byteLength(stderr),
      secretRedacted: false,
    };
  };
}

/** Minimal verification host for orchestrator unit fixtures; only simple node -e scripts are modeled. */
export function createMockContainerHost(): ContainerHostPort {
  return {
    kind: "test/mock-container",
    isAvailable: () => true,
    run: async (input: SandboxRunInput): Promise<SandboxRunOutcome> => {
      const executable = path.basename(input.argv[0] ?? "");
      const args = input.argv.slice(1);
      const script = args[0] === "-e" ? (args[1] ?? "") : "";
      let exitCode = 0;
      let stdout = "";
      let stdoutBytes: number | undefined;
      let truncated: boolean | undefined;
      if (script.includes("EVI-TAIL")) {
        stdout = "a".repeat(2 * 1024 * 1024) + "\nEVI-TAIL\n";
        stdoutBytes = 20 * 1024 * 1024;
        truncated = true;
      }
      const exit = /process\.exit\((\d+)\)/.exec(script);
      if (exit) exitCode = Number(exit[1]);
      if (executable === "node") {
        const directories = [...script.matchAll(/mkdirSync\(['"]([^'"]+)['"]/g)];
        for (const match of directories) {
          const target = path.resolve(input.worktreeRoot, match[1] ?? "");
          fs.mkdirSync(target, { recursive: true });
        }
        const writes = [...script.matchAll(/writeFileSync\(['"]([^'"]+)['"],\s*(['"])(.*?)\2/gs)];
        for (const match of writes) {
          const target = path.resolve(input.worktreeRoot, match[1] ?? "");
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, match[3] ?? "");
        }
      }
      return {
        exitCode,
        stdout,
        stderr: "",
        via: "exit",
        durationMs: 1,
        ...(stdoutBytes === undefined ? {} : { stdoutBytes }),
        ...(truncated === undefined ? {} : { truncated }),
      };
    },
  };
}

/**
 * Install a deterministic verification host for tests that construct a real
 * StagentDaemon. The server still creates its normal pinned-image host, while
 * this test-only seam avoids requiring a local Docker daemon in CI.
 * Always invoke the returned disposer in afterEach.
 */
export function installMockVerificationContainerHost(): () => void {
  const previousImage = process.env["STAGENT_VERIFICATION_IMAGE"];
  const prototype = DockerContainerHost.prototype;
  const previousIsAvailable = prototype.isAvailable;
  const previousRun = prototype.run;

  process.env["STAGENT_VERIFICATION_IMAGE"] =
    "ghcr.io/he18718143986-design/ide-verification@sha256:" + "a".repeat(64);
  prototype.isAvailable = () => true;
  prototype.run = async function (input, signal, callbacks) {
    return createMockContainerHost().run(input, signal, callbacks);
  };

  return () => {
    prototype.isAvailable = previousIsAvailable;
    prototype.run = previousRun;
    if (previousImage === undefined) {
      delete process.env["STAGENT_VERIFICATION_IMAGE"];
    } else {
      process.env["STAGENT_VERIFICATION_IMAGE"] = previousImage;
    }
  };
}
