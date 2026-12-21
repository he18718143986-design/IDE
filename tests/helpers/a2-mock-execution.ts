import fs from "node:fs";
import path from "node:path";

import { AdapterRegistry } from "../../daemon/worker/adapter-registry";
import {
  AiWorker,
  type WorkerModelClient,
} from "../../daemon/worker/ai-worker";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";
import { OPENHANDS_CAPABILITY } from "../../daemon/worker/cli-host/openhands-adapter";
import type { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import {
  CommandSecurityError,
  type CommandResult,
  type CommandRunnerOptions,
} from "../../daemon/runner/command-runner";
import {
  runInSandbox,
  sandboxWitness,
  type ContainerHostPort,
  type SandboxRunInput,
  type SandboxRunOutcome,
} from "../../daemon/worker/sandbox/container-host";
import type { CodingWorkerAdapter } from "../../daemon/worker/worker-adapter.interface";
import type { WorkerDispatchFactory } from "../../daemon/worker/worker-dispatch";

/**
 * Deterministic A2 test doubles. They model only the command effects exercised
 * by tests without invoking a host process or bypassing Gateway checks.
 */
export function createMockCommandExecutor(): (
  command: string,
  options: CommandRunnerOptions,
) => Promise<CommandResult> {
  return async (command, options) => {
    const argv = options.argv;
    const executable = argv?.executable ?? "";
    const args = argv?.args ?? [];
    const script = args[0] === "-e" ? (args[1] ?? "") : "";

    if (executable.includes("does-not-exist-j62")) {
      throw Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" });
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

    let exitCode = 0;
    let stdout = "";
    let truncated = false;
    let stdoutBytes = 0;

    const exit = /process\.exit\((\d+)\)/.exec(script);
    if (exit) {
      exitCode = Number(exit[1]);
    }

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
    } else if (script.includes("process.argv.slice(1)")) {
      stdout = JSON.stringify(args.slice(2)) + "\n";
    } else if (script.includes("env_state")) {
      const env = options.resolvedEnv ?? {};
      stdout =
        JSON.stringify({
          env_state:
            env["STAGENT_HOST_SECRET"] === undefined ? "absent" : "LEAK",
          allowed: String(env["ALLOWED_FLAG"]),
          hasPath: typeof env["PATH"] === "string",
        }) + "\n";
    } else if (script.includes("GRANTED_API_TOKEN")) {
      const granted =
        options.envOptions?.extraEnv?.["GRANTED_API_TOKEN"] ??
        options.resolvedEnv?.["GRANTED_API_TOKEN"];
      stdout = JSON.stringify({ granted: String(granted) }) + "\n";
    }

    options.onSpawn?.(4242);
    return {
      command,
      exitCode,
      stdout,
      stderr: "",
      durationMs: 1,
      timedOut: false,
      aborted: false,
      sanitizedEnvKeys: [],
      truncated,
      stdoutBytes: stdoutBytes || Buffer.byteLength(stdout),
      stderrBytes: 0,
      secretRedacted: false,
    };
  };
}

/**
 * Minimal verification host for orchestrator fixtures. It models only the
 * explicit test-script effects used here and never spawns a host process.
 */
export function createMockContainerHost(): ContainerHostPort {
  return {
    kind: "test/mock-container",
    isAvailable: () => true,
    run: async (
      input: SandboxRunInput,
      signal?: AbortSignal,
    ): Promise<SandboxRunOutcome> => {
      const executable = path.basename(input.argv[0] ?? "");
      const args = input.argv.slice(1);
      const script = args[0] === "-e" ? (args[1] ?? "") : "";
      const argvText = input.argv.join(" ");
      let exitCode = 0;
      let stdout = "";
      let stdoutBytes: number | undefined;
      let truncated: boolean | undefined;
      const via: SandboxRunOutcome["via"] = "exit";

      // P1.57 asserts that the real baseline check emits its canonical alias.
      if (argvText.includes("baseline-safety-secrets")) {
        stdout = "baseline-safety-secrets\n";
      }

      // buildPlaytestCommand emits ["stagent", "check", "playtest", contractId].
      const playtestIndex = input.argv.findIndex(
        (value, index) =>
          value === "check" && input.argv[index + 1] === "playtest",
      );
      if (playtestIndex >= 0) {
        const id = input.argv[playtestIndex + 2];
        const repositoryRoot = path.resolve(
          input.worktreeRoot,
          "..",
          "..",
          "..",
        );
        const evidenceFile = id
          ? path.join(
              repositoryRoot,
              ".stagent",
              "evidence",
              "playtest-" + id.replace(/[^A-Za-z0-9._-]/g, "_") + ".json",
            )
          : "";
        const approved = evidenceFile !== "" && fs.existsSync(evidenceFile);
        exitCode = approved ? 0 : 1;
        stdout = approved
          ? JSON.stringify({
              status: "PLAYTEST_APPROVED",
              verdict: "APPROVED",
            })
          : JSON.stringify({
              status: "PLAYTEST_UNCONFIRMED",
              verdict: "UNCONFIRMED",
            });
      }

      // G-07 #8: only the explicit container env crosses the boundary.
      if (
        script.includes("process.env.OPENAI_API_KEY") ||
        script.includes("process.env.STAGENT_E1_PROBE")
      ) {
        const containerEnv = input.env ?? {};
        const leaked = Boolean(
          containerEnv["OPENAI_API_KEY"] || containerEnv["STAGENT_E1_PROBE"],
        );
        exitCode = leaked ? 1 : 0;
      }

      if (script.includes("EVI-TAIL")) {
        stdout = "a".repeat(2 * 1024 * 1024) + "\nEVI-TAIL\n";
        stdoutBytes = 50 * 1024 * 1024;
        truncated = true;
      }

      // P0.4 baseline integrity: inspect the real test and implementation files
      // in the mounted Worktree instead of treating arbitrary scripts as pass.
      const requiredTest =
        /require\(['"]\.\/(tests\/unit\/[A-Za-z0-9._/-]+\.test\.js)['"]\)/.exec(
          script,
        )?.[1];
      if (requiredTest !== undefined) {
        const testPath = path.resolve(input.worktreeRoot, requiredTest);
        const relativeTest = path.relative(input.worktreeRoot, testPath);
        const appSource = path.join(input.worktreeRoot, "src", "app.ts");
        const legacySource = path.join(input.worktreeRoot, "src", "a.js");
        const implementationPath = fs.existsSync(appSource)
          ? appSource
          : legacySource;
        if (
          relativeTest.startsWith("..") ||
          !fs.existsSync(testPath) ||
          !fs.existsSync(implementationPath)
        ) {
          exitCode = 1;
        } else {
          const testSource = fs.readFileSync(testPath, "utf8");
          const implementation = fs.readFileSync(implementationPath, "utf8");
          const expected = /content\.includes\(['"]([^'"]+)['"]\)/.exec(
            testSource,
          )?.[1];
          if (expected !== undefined && !implementation.includes(expected)) {
            exitCode = 1;
          }
        }
      }

      // P0.4 recovery-failure case removes its backup during verification.
      if (
        script.includes("stagent-p04-added.bak") &&
        /unlinkSync/.test(script)
      ) {
        const rel =
          /path\.resolve\(process\.cwd\(\),\s*['"]([^'"]*stagent-p04-added\.bak)['"]\)/.exec(
            script,
          )?.[1];
        if (rel) {
          const backup = path.resolve(input.worktreeRoot, rel);
          try {
            fs.rmSync(backup, { force: true });
          } catch {
            /* recovery must fail closed */
          }
        }
      }

      // P04-I3: a 10s fixture under a 1s command budget reports timeout.
      if (
        script.includes("setTimeout") &&
        (input.timeoutMs ?? 60_000) < 10_000
      ) {
        return {
          exitCode: 124,
          stdout,
          stderr: "",
          via: "timeout",
          durationMs: input.timeoutMs ?? 1,
        };
      }

      const explicitExit = /process\.exit\((\d+)\)/.exec(script);
      if (explicitExit && exitCode === 0) {
        exitCode = Number(explicitExit[1]);
      }

      if (executable === "node") {
        const directories = [
          ...script.matchAll(/mkdirSync\(['"]([^'"]+)['"]/g),
        ];
        for (const match of directories) {
          const target = path.resolve(input.worktreeRoot, match[1] ?? "");
          fs.mkdirSync(target, { recursive: true });
        }

        const writes = [
          ...script.matchAll(
            /writeFileSync\(['"]([^'"]+)['"],\s*(['"])(.*?)\2/gs,
          ),
        ];
        for (const match of writes) {
          const target = path.resolve(input.worktreeRoot, match[1] ?? "");
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, match[3] ?? "");
        }
      }

      // Model a long-running verification process: keep it alive until the
      // orchestrator aborts the request, then report the container kill.
      if (script.includes("setTimeout") && signal !== undefined) {
        if (!signal.aborted) {
          await new Promise<void>((resolve) => {
            const onAbort = (): void => {
              signal.removeEventListener("abort", onAbort);
              resolve();
            };
            signal.addEventListener("abort", onAbort, { once: true });
            if (signal.aborted) onAbort();
          });
        }
        if (signal.aborted) {
          return {
            exitCode: null,
            stdout,
            stderr: "",
            via: "SIGKILL",
            durationMs: 1,
            ...(stdoutBytes === undefined ? {} : { stdoutBytes }),
            ...(truncated === undefined ? {} : { truncated }),
          };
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
 * Install a deterministic verification host for tests constructing a real
 * StagentDaemon. Always call the disposer in afterEach.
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
 * Run a Registry-dispatched Worker that supplies a valid sandbox witness.
 * This helper is for tests that do not exercise the actual AI model changes.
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

/**
 * A2-compatible Registry for integration tests that exercise the real AiWorker
 * and supplied modelClient while using a deterministic mock container probe.
 */
export function createMockSandboxAiWorkerRegistry(): AdapterRegistry {
  const adapterId = "stagent.builtin.ai-sdk";
  const registry = new AdapterRegistry();
  const adapter: CodingWorkerAdapter = {
    declaration: { ...OPENHANDS_CAPABILITY, adapter_id: adapterId },
    kind: "CLI",
    run: async () => {
      throw new Error(
        "test adapter must dispatch through its registered factory",
      );
    },
  };
  registry.register(adapter, "SANDBOX_ENFORCED");

  const factory: WorkerDispatchFactory = (context) => {
    const worker = new AiWorker({
      gateway: context.gateway,
      costMonitor: context.costMonitor,
      modelClient: context.modelClient,
      declaration: OPENHANDS_CAPABILITY,
      repoRoot: context.repoRoot,
      ...(context.designNote === undefined
        ? {}
        : { designNote: context.designNote }),
      ...(context.checksExtras === undefined
        ? {}
        : { checksExtras: context.checksExtras }),
    });

    return {
      run: async (signal) => {
        const host = context.containerHost;
        if (host === undefined || host.isAvailable() !== true) {
          throw new Error(
            "mock sandbox worker requires an available ContainerHostPort",
          );
        }
        const input: SandboxRunInput = {
          worktreeRoot: context.worktreeRoot,
          argv: ["node", "-e", "process.exit(0)"],
          networkPolicy: "DENY",
          timeoutMs: 1_000,
        };
        const outcome = await runInSandbox(host, input, signal);
        const result = await worker.run(signal);
        return { ...result, sandbox: sandboxWitness(host, input, outcome) };
      },
    };
  };
  registry.registerDispatchFactory(adapterId, factory);
  return registry;
}
