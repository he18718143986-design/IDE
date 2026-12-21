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
import { AdapterRegistry } from "../../daemon/worker/adapter-registry";
import type { CodingWorkerAdapter } from "../../daemon/worker/worker-adapter.interface";
import { OPENHANDS_CAPABILITY } from "../../daemon/worker/cli-host/openhands-adapter";
import type { WorkerModelClient } from "../../daemon/worker/ai-worker";
import type { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import type { WorkerDispatchFactory } from "../../daemon/worker/worker-dispatch";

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
      let via: SandboxRunOutcome["via"] = "exit";

      if (script.includes("EVI-TAIL")) {
        stdout = "a".repeat(2 * 1024 * 1024) + "\nEVI-TAIL\n";
        stdoutBytes = 20 * 1024 * 1024;
        truncated = true;
      }

      // Domain-specific simulation for the P0.4 baseline test-integrity fixture:
      // model Node's require(testFile) assertion without spawning a host process.
      const requiredTest = /require\(['"]\.\/tests\/unit\/a\.test\.js['"]\)/.test(script);
      if (requiredTest) {
        const testPath = path.join(input.worktreeRoot, "tests", "unit", "a.test.js");
        const sourcePath = path.join(input.worktreeRoot, "src", "a.js");
        if (!fs.existsSync(testPath) || !fs.existsSync(sourcePath)) {
          exitCode = 1;
        } else {
          const testSource = fs.readFileSync(testPath, "utf8");
          const implementation = fs.readFileSync(sourcePath, "utf8");
          const expected = /content\.includes\(['"]([^'"]+)['"]\)/.exec(testSource)?.[1];
          if (expected !== undefined && !implementation.includes(expected)) {
            exitCode = 1;
          }
        }
      }

      // P0.4 recovery-failure case intentionally removes the backup while the
      // verification command runs, so recovery fails closed as the test asserts.
      if (script.includes("stagent-p04-added.bak") && /unlinkSync/.test(script)) {
        const rel = /path\.resolve\(process\.cwd\(\),\s*['"]([^'"]*stagent-p04-added\.bak)['"]\)/.exec(script)?.[1];
        if (rel) {
          const backup = path.resolve(input.worktreeRoot, rel);
          try { fs.rmSync(backup, { force: true }); } catch { /* fail closed downstream */ }
        }
      }

      // Timeout fixture (P04-I3): a 10s script under a 1s command budget must time out.
      if (script.includes("setTimeout") && (input.timeoutMs ?? 60_000) < 10_000) {
        return { exitCode: 124, stdout, stderr: "", via: "timeout", durationMs: input.timeoutMs ?? 1 };
      }

      const exit = /process\.exit\((\d+)\)/.exec(script);
      if (exit && exitCode === 0) exitCode = Number(exit[1]);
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
        via,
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

/**
 * Create a registry-routed Worker result that carries a sandbox witness.
 * The tested adapter stub is not used as a local execution fallback.
 */
export async function runMockSandboxWorker(
  orchestrator: ContractOrchestrator,
  contractId: string,
  containerHost: ContainerHostPort = createMockContainerHost(),
): Promise<void> {
  const adapterId = "stagent.builtin.ai-sdk";
  const registry = new AdapterRegistry();
  const adapter: CodingWorkerAdapter = {
    declaration: { ...OPENHANDS_CAPABILITY, adapter_id: adapterId },
    kind: "CLI",
    run: async () => ({
      changes: [],
      log: ["mock sandbox adapter"],
      usage: { inputTokens: 0, outputTokens: 0 },
    }),
  };
  registry.register(adapter, "SANDBOX_ENFORCED");
  const factory: WorkerDispatchFactory = (context) => ({
    run: async () => ({
      applied: true,
      changes: [],
      log: ["mock sandbox dispatch"],
      usage: { inputTokens: 0, outputTokens: 0 },
      blockers: [],
      sandbox: {
        host_kind: containerHost.kind ?? "test/mock-container",
        via: "exit",
        exit_code: 0,
        duration_ms: 1,
        worktree_root: context.worktreeRoot,
      },
    }),
  });
  registry.registerDispatchFactory(adapterId, factory);
  const modelClient: WorkerModelClient = {
    generateChanges: async () => ({
      changes: [],
      log: [],
      usage: { inputTokens: 0, outputTokens: 0 },
    }),
  };
  await orchestrator.runWorker(contractId, {
    registry,
    containerHost,
    modelClient,
    skipDesignStep: true,
    twoPhase: { obligations: [], waived: [] },
  });
}
