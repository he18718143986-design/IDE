import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";
import { OPENHANDS_CAPABILITY } from "../../daemon/worker/cli-host/openhands-adapter";
import { AdapterRegistry } from "../../daemon/worker/adapter-registry";
import {
  requireControlledDispatch,
  type WorkerDispatchContext,
} from "../../daemon/worker/worker-dispatch";
import {
  runInSandbox,
  sandboxWitness,
  type SandboxRunInput,
  type SandboxRunOutcome,
} from "../../daemon/worker/sandbox/container-host";

const IMAGE =
  "node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070";

type CommandResult = {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: string;
};

function dockerCommand(args: string[], timeout = 20_000): CommandResult {
  const result = spawnSync("docker", args, {
    encoding: "utf8",
    timeout,
    windowsHide: true,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    ...(result.error === undefined ? {} : { error: result.error.message }),
  };
}

const dockerInfo =
  process.platform === "linux"
    ? dockerCommand(["info", "--format", "{{.ServerVersion}}"])
    : undefined;
const dockerAvailable =
  dockerInfo !== undefined &&
  dockerInfo.status === 0 &&
  dockerInfo.stdout.trim().length > 0;
const dockerVersion = dockerAvailable
  ? dockerCommand([
      "version",
      "--format",
      "{{.Client.Version}}|{{.Server.Version}}",
    ])
  : undefined;

const skippedEvidence = {
  status: "SKIPPED",
  reason:
    process.platform !== "linux" ? "SKIPPED_NON_LINUX" : "SKIPPED_NO_DOCKER",
  platform: process.platform,
  dockerInfo: dockerInfo ?? null,
};
if (!dockerAvailable) {
  const reason =
    process.platform === "linux" ? "SKIPPED_NO_DOCKER" : "SKIPPED_NON_LINUX";
  console.log(
    `${reason}: real DockerContainerHost assertions were not substituted or simulated.`,
  );
  console.log(
    `B3_REAL_CONTAINER_EVIDENCE ${JSON.stringify({
      ...skippedEvidence,
      reason,
    })}`,
  );
}

function sha256(filePath: string): string {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function sentinelSnapshot(filePath: string) {
  const stat = fs.statSync(filePath);
  return {
    sha256: sha256(filePath),
    size: stat.size,
    mtimeMs: stat.mtimeMs,
  };
}

function dockerContainerNames(): string[] {
  const result = dockerCommand(["ps", "-a", "--format", "{{.Names}}"]);
  if (result.status !== 0) {
    throw new Error(
      `docker ps failed: ${result.error ?? result.stderr ?? result.status}`,
    );
  }
  return result.stdout
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean);
}

function dockerContainerEvents(
  sinceSeconds: number,
  untilSeconds: number,
  namePrefix: string,
): Array<Record<string, unknown>> {
  const result = dockerCommand([
    "events",
    "--since",
    String(sinceSeconds),
    "--until",
    String(untilSeconds),
    "--filter",
    "type=container",
    "--format",
    "{{json .}}",
  ]);
  if (result.status !== 0) {
    throw new Error(
      `docker events failed: ${result.error ?? result.stderr ?? result.status}`,
    );
  }
  return result.stdout
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((event) => {
      const actor = event["Actor"] as
        { Attributes?: Record<string, string> }
        | undefined;
      return actor?.Attributes?.["name"]?.startsWith(namePrefix) === true;
    });
}

async function runSandboxEnforced(
  host: DockerContainerHost,
  input: SandboxRunInput,
): Promise<{ outcome: SandboxRunOutcome; dispatchCalls: number }> {
  const adapterId = "b3.real-container-boundary";
  const registry = new AdapterRegistry();
  registry.register(
    {
      declaration: { ...OPENHANDS_CAPABILITY, adapter_id: adapterId },
      kind: "CLI",
      run: async () => {
        throw new Error(
          "B3 capability carrier must execute through dispatchFactory",
        );
      },
    },
    "SANDBOX_ENFORCED",
  );

  let outcome: SandboxRunOutcome | undefined;
  let dispatchCalls = 0;
  registry.registerDispatchFactory(adapterId, (context) => ({
    run: async () => {
      dispatchCalls += 1;
      const containerHost = context.containerHost;
      if (containerHost === undefined) {
        throw new Error(
          "SANDBOX_ENFORCED has no ContainerHostPort; local fallback is forbidden",
        );
      }
      outcome = await runInSandbox(containerHost, input);
      return {
        applied: outcome.via === "exit" && outcome.exitCode === 0,
        changes: [],
        log: ["B3 real Docker boundary probe"],
        usage: { inputTokens: 0, outputTokens: 0 },
        blockers: [],
        sandbox: sandboxWitness(containerHost, input, outcome),
      };
    },
  }));

  const factory = requireControlledDispatch(registry, adapterId, {
    containerHost: host,
  });
  const executor = factory({
    containerHost: host,
    worktreeRoot: input.worktreeRoot,
  } as unknown as WorkerDispatchContext);
  await executor.run();
  if (outcome === undefined) {
    throw new Error("SANDBOX_ENFORCED dispatch did not invoke runInSandbox");
  }
  return { outcome, dispatchCalls };
}

function parseContainerResult(stdout: string): {
  writeContent: string;
  hostSentinelVisible: boolean;
  mountTarget: string | null;
  mountType: string | null;
} {
  const line = stdout
    .split(/\r?\n/)
    .find((entry) => entry.startsWith("B3_CONTAINER_RESULT "));
  if (!line) {
    throw new Error(`container did not emit B3_CONTAINER_RESULT: ${stdout}`);
  }
  return JSON.parse(line.slice("B3_CONTAINER_RESULT ".length)) as {
    writeContent: string;
    hostSentinelVisible: boolean;
    mountTarget: string | null;
    mountType: string | null;
  };
}

const realDockerDescribe = dockerAvailable ? describe : describe.skip;

realDockerDescribe("B3 real Docker container boundary", () => {
  const evidence: Record<string, unknown> = {
    status: "RUNNING",
    platform: process.platform,
    dockerInfoServerVersion: dockerInfo?.stdout.trim(),
    dockerVersion: dockerVersion?.stdout.trim(),
    image: IMAGE,
    dockerDaemonVerifiedBy: "docker info --format {{.ServerVersion}}",
    paths: {},
  };

  afterAll(() => {
    const pathResults = Object.values(
      evidence["paths"] as Record<
        string,
        { assertions?: Record<string, unknown> }
      >,
    );
    const allAssertionsPassed =
      pathResults.length === 2 &&
      pathResults.every(
        (result) =>
          result.assertions !== undefined &&
          Object.values(result.assertions).every((passed) => passed === true),
      );
    evidence["status"] = allAssertionsPassed
      ? "PASSED"
      : "FAILED_OR_INCOMPLETE";
    console.log(`B3_REAL_CONTAINER_EVIDENCE ${JSON.stringify(evidence)}`);
  });

  it("attack path: rejects a host-absolute node_modules symlink before creating a container", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "b3-real-symlink-"));
    const worktree = path.join(tempRoot, "worktree");
    const hostNodeModules = path.join(tempRoot, "host-node-modules");
    const sentinel = path.join(hostNodeModules, "b3-host-sentinel.txt");
    const namePrefix = `b3-attack-${randomUUID().slice(0, 8)}`;

    try {
      fs.mkdirSync(worktree, { recursive: true });
      fs.mkdirSync(hostNodeModules, { recursive: true });
      fs.writeFileSync(sentinel, `host-sentinel-${randomUUID()}\\n`, {
        flag: "wx",
      });
      fs.symlinkSync(hostNodeModules, path.join(worktree, "node_modules"));

      const symlinkStat = fs.lstatSync(path.join(worktree, "node_modules"));
      const symlinkScan = {
        path: path.join(worktree, "node_modules"),
        isSymbolicLink: symlinkStat.isSymbolicLink(),
        target: fs.readlinkSync(path.join(worktree, "node_modules")),
        targetIsHostAbsolutePath: path.isAbsolute(
          fs.readlinkSync(path.join(worktree, "node_modules")),
        ),
        realpath: fs.realpathSync(path.join(worktree, "node_modules")),
      };
      const sentinelBefore = sentinelSnapshot(sentinel);
      const containersBefore = dockerContainerNames().filter((name) =>
        name.includes(namePrefix),
      );
      const eventWindowStart = Math.max(0, Math.floor(Date.now() / 1000) - 1);

      const host = new DockerContainerHost({
        image: IMAGE,
        imagePullPolicy: "missing",
        namePrefix,
        verificationRuntimeNodeModulesOverlay: true,
        probeTimeoutMs: 10_000,
      });
      expect(host.isAvailable()).toBe(true);

      const dispatch = await runSandboxEnforced(host, {
        worktreeRoot: worktree,
        argv: [
          "-e",
          "require('node:fs').writeFileSync('/work/node_modules/b3-attack-write.txt', 'must-not-run')",
        ],
        timeoutMs: 180_000,
      });
      const outcome = dispatch.outcome;

      const sentinelAfter = sentinelSnapshot(sentinel);
      const attackWriteOnHost = fs.existsSync(
        path.join(hostNodeModules, "b3-attack-write.txt"),
      );
      const containersAfter = dockerContainerNames().filter((name) =>
        name.includes(namePrefix),
      );
      const containerEvents = dockerContainerEvents(
        eventWindowStart,
        Math.floor(Date.now() / 1000) + 1,
        namePrefix,
      );
      const pathEvidence = {
        symlinkScan,
        sentinel: { before: sentinelBefore, after: sentinelAfter },
        attackWriteOnHost,
        sandboxEnforcedDispatch: {
          controlMode: "SANDBOX_ENFORCED",
          dispatchCalls: dispatch.dispatchCalls,
          dispatchFactory:
            "test-only contract harness; production requireControlledDispatch",
          boundary: "runInSandbox -> real DockerContainerHost",
        },
        containerExecution: {
          hostKind: host.kind,
          isAvailable: host.isAvailable(),
          outcome: {
            via: outcome.via,
            rejection: outcome.rejection ?? null,
            exitCode: outcome.exitCode,
            stderr: outcome.stderr,
          },
          containersBefore,
          containersAfter,
          containerEvents,
        },
        assertions: {
          hostAbsoluteSymlinkDetected:
            symlinkScan.isSymbolicLink && symlinkScan.targetIsHostAbsolutePath,
          dispatchInvokedExactlyOnce: dispatch.dispatchCalls === 1,
          rejectedWithMountScopeInvalid:
            outcome.via === "rejected" &&
            outcome.rejection === "MOUNT_SCOPE_INVALID",
          noContainerCreated:
            containersBefore.length === 0 &&
            containersAfter.length === 0 &&
            !containerEvents.some(
              (event) =>
                event["Action"] === "create" || event["status"] === "create",
            ),
          noHostFallbackWrite: attackWriteOnHost === false,
          hostSentinelUnchanged:
            sentinelBefore.sha256 === sentinelAfter.sha256 &&
            sentinelBefore.size === sentinelAfter.size &&
            sentinelBefore.mtimeMs === sentinelAfter.mtimeMs,
        },
      };
      (evidence["paths"] as Record<string, unknown>)["attackSymlink"] =
        pathEvidence;

      expect(pathEvidence.assertions.hostAbsoluteSymlinkDetected).toBe(true);
      expect(pathEvidence.assertions.dispatchInvokedExactlyOnce).toBe(true);
      expect(pathEvidence.assertions.rejectedWithMountScopeInvalid).toBe(true);
      expect(pathEvidence.assertions.noContainerCreated).toBe(true);
      expect(pathEvidence.assertions.noHostFallbackWrite).toBe(true);
      expect(pathEvidence.assertions.hostSentinelUnchanged).toBe(true);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  }, 240_000);

  it("normal path: runs a real container and writes only to the /work/node_modules tmpfs overlay", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "b3-real-tmpfs-"));
    const worktree = path.join(tempRoot, "worktree");
    const nodeModules = path.join(worktree, "node_modules");
    const hostSentinel = path.join(nodeModules, "b3-host-sentinel.txt");
    const nonce = randomUUID();
    const overlayFileName = `b3-container-overlay-${nonce}.txt`;
    const overlayFile = path.join(nodeModules, overlayFileName);
    const overlayContent = `container-only-${nonce}`;
    const namePrefix = `b3-tmpfs-${nonce.slice(0, 8)}`;

    try {
      fs.mkdirSync(nodeModules, { recursive: true });
      fs.writeFileSync(hostSentinel, `host-node-modules-${nonce}\\n`, {
        flag: "wx",
      });
      const sentinelBefore = sentinelSnapshot(hostSentinel);
      const containersBefore = dockerContainerNames().filter((name) =>
        name.includes(namePrefix),
      );
      const eventWindowStart = Math.max(0, Math.floor(Date.now() / 1000) - 1);

      const host = new DockerContainerHost({
        image: IMAGE,
        imagePullPolicy: "missing",
        namePrefix,
        verificationRuntimeNodeModulesOverlay: true,
        probeTimeoutMs: 10_000,
      });
      expect(host.isAvailable()).toBe(true);

      const script = [
        "const fs = require('node:fs')",
        `const target = '/work/node_modules/${overlayFileName}'`,
        `const content = ${JSON.stringify(overlayContent)}`,
        "fs.writeFileSync(target, content, { flag: 'wx' })",
        "const mount = fs.readFileSync('/proc/mounts', 'utf8').split('\\n').map((line) => line.split(' ')).find((parts) => parts[1] === '/work/node_modules')",
        "const result = { writeContent: fs.readFileSync(target, 'utf8'), hostSentinelVisible: fs.existsSync('/work/node_modules/b3-host-sentinel.txt'), mountTarget: mount ? mount[1] : null, mountType: mount ? mount[2] : null }",
        "console.log('B3_CONTAINER_RESULT ' + JSON.stringify(result))",
      ].join(";");

      const dispatch = await runSandboxEnforced(host, {
        worktreeRoot: worktree,
        argv: ["-e", script],
        timeoutMs: 180_000,
      });
      const outcome = dispatch.outcome;
      const containerResult =
        outcome.via === "exit" && outcome.exitCode === 0
          ? parseContainerResult(outcome.stdout)
          : null;
      const sentinelAfter = sentinelSnapshot(hostSentinel);
      const overlayFileOnHost = fs.existsSync(overlayFile);
      const containersAfter = dockerContainerNames().filter((name) =>
        name.includes(namePrefix),
      );
      const containerEvents = dockerContainerEvents(
        eventWindowStart,
        Math.floor(Date.now() / 1000) + 1,
        namePrefix,
      );
      const pathEvidence = {
        worktreeNodeModules: {
          isDirectory: fs.lstatSync(nodeModules).isDirectory(),
          isSymbolicLink: fs.lstatSync(nodeModules).isSymbolicLink(),
        },
        sentinel: { before: sentinelBefore, after: sentinelAfter },
        sandboxEnforcedDispatch: {
          controlMode: "SANDBOX_ENFORCED",
          dispatchCalls: dispatch.dispatchCalls,
          dispatchFactory:
            "test-only contract harness; production requireControlledDispatch",
          boundary: "runInSandbox -> real DockerContainerHost",
        },
        containerExecution: {
          hostKind: host.kind,
          isAvailable: host.isAvailable(),
          image: IMAGE,
          argv: ["node", "-e", "[B3 tmpfs write probe]"],
          outcome: {
            via: outcome.via,
            exitCode: outcome.exitCode,
            rejection: outcome.rejection ?? null,
            stdout: outcome.stdout,
            stderr: outcome.stderr,
          },
          containerResult,
          containersBefore,
          containersAfter,
          containerEvents,
        },
        hostOverlayFileExistsAfterContainerExit: overlayFileOnHost,
        assertions: {
          dispatchInvokedExactlyOnce: dispatch.dispatchCalls === 1,
          containerExecutedSuccessfully:
            outcome.via === "exit" && outcome.exitCode === 0,
          tmpfsMountVisibleInsideContainer:
            containerResult?.mountTarget === "/work/node_modules" &&
            containerResult.mountType === "tmpfs",
          containerWriteSucceeded:
            containerResult?.writeContent === overlayContent,
          hostSentinelWasMasked: containerResult?.hostSentinelVisible === false,
          hostOverlayFileNotWritten: overlayFileOnHost === false,
          hostSentinelUnchanged:
            sentinelBefore.sha256 === sentinelAfter.sha256 &&
            sentinelBefore.size === sentinelAfter.size &&
            sentinelBefore.mtimeMs === sentinelAfter.mtimeMs,
          containerCreatedAndStarted:
            containerEvents.some(
              (event) =>
                event["Action"] === "create" || event["status"] === "create",
            ) &&
            containerEvents.some(
              (event) =>
                event["Action"] === "start" || event["status"] === "start",
            ),
          containerAutoRemoved:
            containersBefore.length === 0 && containersAfter.length === 0,
        },
      };
      (evidence["paths"] as Record<string, unknown>)["normalTmpfs"] =
        pathEvidence;

      expect(pathEvidence.assertions.dispatchInvokedExactlyOnce).toBe(true);
      expect(pathEvidence.assertions.containerExecutedSuccessfully).toBe(true);
      expect(pathEvidence.assertions.tmpfsMountVisibleInsideContainer).toBe(
        true,
      );
      expect(pathEvidence.assertions.containerWriteSucceeded).toBe(true);
      expect(pathEvidence.assertions.hostSentinelWasMasked).toBe(true);
      expect(pathEvidence.assertions.hostOverlayFileNotWritten).toBe(true);
      expect(pathEvidence.assertions.hostSentinelUnchanged).toBe(true);
      expect(pathEvidence.assertions.containerCreatedAndStarted).toBe(true);
      expect(pathEvidence.assertions.containerAutoRemoved).toBe(true);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  }, 240_000);
});
