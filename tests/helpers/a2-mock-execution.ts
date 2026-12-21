import fs from "node:fs";
import path from "node:path";
import type { CommandResult, CommandRunnerOptions } from "../../daemon/runner/command-runner";
import type { ContainerHostPort, SandboxRunInput, SandboxRunOutcome } from "../../daemon/worker/sandbox/container-host";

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
      truncated: false,
      stdoutBytes: Buffer.byteLength(stdout),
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
      return { exitCode, stdout: "", stderr: "", via: "exit", durationMs: 1 };
    },
  };
}
