import fs from "node:fs";
import path from "node:path";
import {
  CommandSecurityError,
  redactSecrets,
  type CommandResult,
  type CommandRunnerOptions,
} from "../../runner/command-runner";
import {
  CONTAINER_SECRET_ENV_KEYS,
  runInSandbox,
  type ContainerHostPort,
  type SandboxSecretFile,
} from "./container-host";

export const E_SANDBOX_CONTAINER_BLOCKED = "E_SANDBOX_CONTAINER_BLOCKED";

let configuredVerificationContainerHost: ContainerHostPort | undefined;

/** Server wiring for the dedicated immutable verification image host. */
export function setVerificationContainerHost(
  host: ContainerHostPort | undefined,
): void {
  configuredVerificationContainerHost = host;
}

export interface VerificationContainerCommandRunnerOptions {
  host?: ContainerHostPort | undefined;
  worktreeRoot: string;
  writablePaths: readonly string[];
  readonlyPaths?: readonly string[] | undefined;
  mountMode?: "scoped" | "readonly_enforced";
}

/**
 * Adapt the existing Gateway command contract to the dedicated verification
 * ContainerHost. Gateway remains the authorization/audit/budget authority;
 * this runner only replaces the final process execution backend.
 */
export function createVerificationContainerCommandRunner(
  config: VerificationContainerCommandRunnerOptions,
): (command: string, options: CommandRunnerOptions) => Promise<CommandResult> {
  return async (command, options) => {
    const argv = options.argv;
    if (!argv || !argv.executable || !Array.isArray(argv.args)) {
      throw new CommandSecurityError(
        "SANDBOX_ENFORCED verification requires structured argv; refusing host or shell fallback",
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }
    if (options.networkPolicy !== "DENY") {
      throw new CommandSecurityError(
        "verification ContainerHost supports DENY network policy only; refusing unsupported egress",
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }
    const host = config.host ?? configuredVerificationContainerHost;
    if (!host || !host.isAvailable()) {
      throw new CommandSecurityError(
        "verification container host unavailable; execution is BLOCKED and will not fall back to the host",
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }

    const env: Record<string, string> = { ...(options.resolvedEnv ?? {}) };
    const secretFiles: SandboxSecretFile[] = [];
    const grantedSecretKeys = new Set(Object.keys(options.envOptions?.extraEnv ?? {}));
    for (const key of Object.keys(env)) {
      if (grantedSecretKeys.has(key) || CONTAINER_SECRET_ENV_KEYS.has(key)) {
        const value = env[key];
        if (value !== undefined) {
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
            throw new CommandSecurityError(
              "invalid environment key for container secret file",
              command,
              E_SANDBOX_CONTAINER_BLOCKED,
            );
          }
          secretFiles.push({
            containerPath: `/run/secrets/env/${key}`,
            content: value,
            pathEnvKey: `${key}_FILE`,
          });
        }
        delete env[key];
      }
    }

    const executableName = path.basename(argv.executable);
    if (
      (executableName === "npm" && ["ci", "install"].includes(argv.args[0] ?? "")) ||
      (executableName === "pnpm" && ["install", "i"].includes(argv.args[0] ?? "")) ||
      (executableName === "yarn" && ["install"].includes(argv.args[0] ?? ""))
    ) {
      throw new CommandSecurityError(
        "dependency installation is BLOCKED during verification: use a Linux ARM64 image built for the exact lockfiles; task containers have no network",
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }

    // Host paths resolved by resolveStagentCli are invalid inside the
    // container. Rebind only this known Stagent CLI shape to the image runtime
    // and the candidate source mounted at /work.
    let executable = argv.executable;
    let args = [...argv.args];
    const cliScript = args[0] ?? "";
    const binEntry = args[1] ?? "";
    if (
      path.basename(cliScript) === "cli.mjs" &&
      /(?:^|[\\/])tsx[\\/]dist[\\/]cli\.mjs$/.test(cliScript) &&
      /(?:^|[\\/])bin[\\/]stagent\.ts$/.test(binEntry)
    ) {
      executable = "node";
      args = [
        "/opt/stagent-runtime/node_modules/tsx/dist/cli.mjs",
        "/work/bin/stagent.ts",
        ...args.slice(2),
      ];
    }

    const isPlaytestCheck =
      args.includes("check") && args.includes("playtest");
    if (isPlaytestCheck) {
      for (const name of ["contracts", "evidence", "releases"]) {
        const viewPath = path.join(config.worktreeRoot, ".stagent", name);
        try {
          if (fs.lstatSync(viewPath).isSymbolicLink()) {
            const target = fs.realpathSync(viewPath);
            const relative = path.relative(path.resolve(config.worktreeRoot), target);
            if (
              relative === ".." ||
              relative.startsWith(`..${path.sep}`) ||
              path.isAbsolute(relative)
            ) {
              throw new CommandSecurityError(
                `playtest is BLOCKED: .stagent/${name} resolves outside the permitted Worktree mount`,
                command,
                E_SANDBOX_CONTAINER_BLOCKED,
              );
            }
          }
        } catch (error) {
          if (error instanceof CommandSecurityError) throw error;
          throw new CommandSecurityError(
            `playtest is BLOCKED: .stagent/${name} view is unavailable inside the permitted Worktree mount`,
            command,
            E_SANDBOX_CONTAINER_BLOCKED,
          );
        }
      }
    }

    // The Worktree .git entry is commonly a pointer file whose target lives
    // outside the allowed Worktree mount. Never mount the main repository or
    // infer a host gitdir path inside the container.
    if (
      path.basename(executable) === "git" &&
      fs.existsSync(path.join(config.worktreeRoot, ".git"))
    ) {
      throw new CommandSecurityError(
        "git command is BLOCKED: DockerHost intentionally masks Worktree .git and does not mount host Git metadata",
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }

    env.PATH =
      "/opt/stagent-runtime/node_modules/.bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
    env.NODE_PATH = "/opt/stagent-runtime/node_modules";
    env.HOME = "/root";
    env.TMPDIR = "/tmp";
    env.TEMP = "/tmp";
    env.TMP = "/tmp";
    env.PWD = "/work";
    env.CI = "true";
    env.TERM = "dumb";

    const timeoutMs = options.timeoutMs ?? 120_000;
    const maxOutputChars = options.maxOutputChars ?? 100_000;
    const started = Date.now();
    const outcome = await runInSandbox(
      host,
      {
        worktreeRoot: config.worktreeRoot,
        cwd: options.cwd,
        argv: [executable, ...args],
        env,
        ...(secretFiles.length === 0 ? {} : { secretFiles }),
        networkPolicy: "DENY",
        timeoutMs,
        maxOutputChars,
        mountMode: config.mountMode ?? "scoped",
        scope: {
          writable_paths: config.writablePaths,
          ...(config.readonlyPaths === undefined
            ? {}
            : { readonly_paths: config.readonlyPaths }),
        },
      },
      options.signal,
      {
        onProcessStart: options.onSpawn,
        onOutput: (stream, line) => {
          const safe = redactSecrets(line, options.secretValues ?? []).text;
          options.onLine?.(stream, safe);
        },
      },
    );

    if (outcome.via === "rejected") {
      throw new CommandSecurityError(
        `verification container rejected execution (${outcome.rejection ?? "unknown"}); no host fallback is permitted`,
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }

    const rawStdout = outcome.stdout;
    const rawStderr = outcome.stderr;
    if (rawStderr.includes("E_VERIFICATION_IMAGE_LOCK_MISMATCH")) {
      throw new CommandSecurityError(
        "verification image dependencies do not match the Worktree package manifests; rebuild and configure a matching immutable image digest",
        command,
        E_SANDBOX_CONTAINER_BLOCKED,
      );
    }
    const safeStdout = redactSecrets(rawStdout, options.secretValues ?? []);
    const safeStderr = redactSecrets(rawStderr, options.secretValues ?? []);
    const stdout = safeStdout.text;
    const stderr = safeStderr.text;
    const truncated =
      stdout.length > maxOutputChars || stderr.length > maxOutputChars;
    const bound = (value: string): string => {
      if (value.length <= maxOutputChars) return value;
      const head = Math.floor(maxOutputChars * 0.6);
      const tail = maxOutputChars - head;
      return value.slice(0, head) + "\n...[truncated]...\n" + value.slice(-tail);
    };

    return {
      command,
      exitCode:
        outcome.via === "timeout"
          ? 124
          : outcome.via === "SIGKILL"
            ? 130
            : (outcome.exitCode ?? 1),
      stdout: bound(stdout),
      stderr: bound(stderr),
      durationMs: outcome.durationMs ?? Date.now() - started,
      timedOut: outcome.via === "timeout",
      aborted: outcome.via === "SIGKILL" && options.signal?.aborted === true,
      sanitizedEnvKeys: Object.keys(env).concat(secretFiles.map((file) => file.pathEnvKey ?? "")),
      truncated: outcome.truncated ?? truncated,
      stdoutBytes: outcome.stdoutBytes ?? Buffer.byteLength(rawStdout, "utf8"),
      stderrBytes: outcome.stderrBytes ?? Buffer.byteLength(rawStderr, "utf8"),
      secretRedacted: safeStdout.redacted || safeStderr.redacted,
    };
  };
}
