/**
 * TASK-P1.45 隔离实测脚本（只读产品代码；不启动现场 Daemon；不占用 3002–3012）。
 *
 * 口径：
 * - 900s：产品默认 OPENHANDS_DEFAULT_TIMEOUT_MS=900_000；本脚本用缩短 timeoutMs
 *   等价验证 DockerContainerHost 超时回收路径（via=timeout → proc.stop → cleanupContainer）。
 * - 目录 .git：临时目录构造真实 .git 目录；scoped 挂载下 inspect HostConfig.Tmpfs，
 *   容器内遮蔽与宿主未写穿。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host.ts";
import {
  resolveScopedMounts,
  runInSandbox,
  sandboxWitness,
} from "../../daemon/worker/sandbox/container-host.ts";
import { OPENHANDS_DEFAULT_TIMEOUT_MS } from "../../daemon/worker/cli-host/openhands-adapter.ts";

const EVID =
  process.env.P145_EVIDENCE_DIR ??
  path.join(os.tmpdir(), "p145-measure-evidence");
const SHORT_TIMEOUT_MS = Number(process.env.P145_SHORT_TIMEOUT_MS ?? "5000");
const IMAGE = process.env.P145_IMAGE ?? "alpine:3.20";

fs.mkdirSync(EVID, { recursive: true });

function writeJson(name: string, data: unknown) {
  const p = path.join(EVID, name);
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n", "utf8");
  return p;
}

function dockerJson(args: string[]): unknown {
  const r = spawnSync("docker", args, { encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error(
      `docker ${args.join(" ")} failed: ${(r.stderr || r.stdout || "").slice(0, 400)}`,
    );
  }
  return JSON.parse(r.stdout || "null");
}

function listSbxNames(): string[] {
  const r = spawnSync(
    "docker",
    [
      "ps",
      "-a",
      "--filter",
      "label=stagent.sandbox=1",
      "--format",
      "{{.Names}}",
    ],
    { encoding: "utf8" },
  );
  return (r.stdout || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function measureTimeout() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "p145-timeout-wt-"));
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  // directory .git (realistic worktree root; not required for timeout path itself)
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(work, ".git", "MARKER_HOST_ONLY"), "host-secret-marker\n");

  const host = new DockerContainerHost({
    image: IMAGE,
    namePrefix: "stagent-sbx-p145t",
    // alpine has no OpenHands entrypoint needs; empty capAdd still works for sleep
    capAdd: ["DAC_OVERRIDE"],
  });

  const before = listSbxNames();
  const started = Date.now();
  const outcome = await runInSandbox(host, {
    worktreeRoot: work,
    argv: ["sleep", "60"],
    networkPolicy: "DENY",
    timeoutMs: SHORT_TIMEOUT_MS,
    mountMode: "scoped",
    scope: { writable_paths: ["src"] },
  });
  const elapsed = Date.now() - started;
  // Allow cleanup to settle
  await new Promise((r) => setTimeout(r, 800));
  const after = listSbxNames();
  const leftover = after.filter((n) => n.includes("p145t") || !before.includes(n));
  // Also check any still-running sleep containers labeled sandbox
  const running = spawnSync(
    "docker",
    [
      "ps",
      "--filter",
      "label=stagent.sandbox=1",
      "--format",
      "{{.Names}} {{.Status}}",
    ],
    { encoding: "utf8" },
  ).stdout;

  const witness = sandboxWitness(host, {
    worktreeRoot: work,
    argv: ["sleep", "60"],
    timeoutMs: SHORT_TIMEOUT_MS,
    mountMode: "scoped",
    scope: { writable_paths: ["src"] },
  }, outcome);

  const result = {
    scenario: "shortened-timeout-recycle",
    product_default_timeout_ms: OPENHANDS_DEFAULT_TIMEOUT_MS,
    shortened_timeout_ms: SHORT_TIMEOUT_MS,
    equivalence_note:
      "Same DockerContainerHost race(timeoutMs) → via=timeout → proc.stop → cleanupContainer path used by OpenHands factory when timeoutMs=OPENHANDS_DEFAULT_TIMEOUT_MS (900000). Wall-clock 900s not waited.",
    host_kind: host.kind,
    outcome: {
      via: outcome.via,
      exitCode: outcome.exitCode,
      durationMs: outcome.durationMs,
      mountMode: outcome.mountMode,
      mountCount: outcome.mountCount,
      stderr_tail: (outcome.stderr || "").slice(-400),
      stdout_tail: (outcome.stdout || "").slice(-200),
    },
    wall_elapsed_ms: elapsed,
    leftover_p145_containers: leftover,
    running_sandbox_containers: (running || "").trim(),
    witness: {
      host_kind: witness.host_kind,
      via: witness.via,
      exit_code: witness.exit_code,
      duration_ms: witness.duration_ms,
      mount_mode: witness.mount_mode,
      mount_count: witness.mount_count,
    },
    worktree: work,
  };
  writeJson("timeout-result.json", result);
  // cleanup temp worktree
  try {
    fs.rmSync(work, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  return result;
}

async function measureDirGitTmpfs() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "p145-dirgit-wt-"));
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git", "objects"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  const marker = "P145_HOST_GIT_MARKER_" + Date.now();
  fs.writeFileSync(path.join(work, ".git", "MARKER_HOST_ONLY"), marker + "\n");
  // host .git hash before
  const hostGitBefore = spawnSync(
    "sh",
    ["-c", `find .git -type f | sort | xargs cat | shasum -a 256`],
    { cwd: work, encoding: "utf8" },
  ).stdout.trim();

  const spec = resolveScopedMounts(work, ["src"], {
    containerWorkRoot: "/work",
    mode: "scoped",
  });
  writeJson("resolve-scoped-mounts-dir-git.json", {
    gitTmpfsSkippedDueToGitFile: spec.gitTmpfsSkippedDueToGitFile,
    gitTmpfsSkipReason: spec.gitTmpfsSkipReason ?? null,
    dockerArgs: spec.dockerArgs,
    entries: spec.entries,
    hostGitKind_expected: "directory",
  });

  const host = new DockerContainerHost({
    image: IMAGE,
    namePrefix: "stagent-sbx-p145g",
    capAdd: ["DAC_OVERRIDE"],
  });

  const name = `stagent-sbx-p145g-${Date.now().toString(36)}`;
  const args = host.buildArgs(
    {
      worktreeRoot: work,
      argv: ["sleep", "25"],
      networkPolicy: "DENY",
      mountMode: "scoped",
      scope: { writable_paths: ["src"] },
    },
    name,
    [],
    spec,
  );
  writeJson("docker-run-argv-dir-git.json", { name, args });

  // Start container without going through timeout path so we can inspect
  const child = spawn("docker", args, {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (b) => {
    stderr += String(b);
  });

  // Wait until container is running
  let inspect: any = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const r = spawnSync(
      "docker",
      ["inspect", name, "--format", "{{json .}}"],
      { encoding: "utf8" },
    );
    if (r.status === 0 && r.stdout.trim()) {
      inspect = JSON.parse(r.stdout);
      if (inspect.State?.Running) break;
    }
  }
  if (!inspect?.State?.Running) {
    // fail soft with diagnostics
    const result = {
      scenario: "directory-git-tmpfs",
      ok: false,
      error: "container never reached Running",
      stderr_tail: stderr.slice(-600),
      spec_gitTmpfsSkippedDueToGitFile: spec.gitTmpfsSkippedDueToGitFile,
      dockerArgs: spec.dockerArgs,
    };
    writeJson("dirgit-result.json", result);
    try {
      spawnSync("docker", ["rm", "-f", name], { encoding: "utf8" });
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(work, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    return result;
  }

  const tmpfs = inspect.HostConfig?.Tmpfs ?? null;
  const mounts = inspect.Mounts ?? [];
  writeJson("dirgit-inspect-running.json", {
    name,
    Id: inspect.Id,
    Tmpfs: tmpfs,
    Mounts: mounts,
    NetworkMode: inspect.HostConfig?.NetworkMode,
    CapDrop: inspect.HostConfig?.CapDrop,
    AutoRemove: inspect.HostConfig?.AutoRemove,
  });

  // In-container visibility of host .git marker
  const execMarker = spawnSync(
    "docker",
    ["exec", name, "sh", "-c", "ls -la /work/.git; echo ---; cat /work/.git/MARKER_HOST_ONLY 2>&1; echo ---; cat /work/.git/HEAD 2>&1; echo ---; find /work/.git -maxdepth 2 2>&1 | head"],
    { encoding: "utf8" },
  );
  // Try write-through from container into .git
  const execWrite = spawnSync(
    "docker",
    [
      "exec",
      name,
      "sh",
      "-c",
      "echo P145_CONTAINER_WRITE > /work/.git/FROM_CONTAINER 2>&1; echo exit:$?",
    ],
    { encoding: "utf8" },
  );
  const hostFromContainerExists = fs.existsSync(
    path.join(work, ".git", "FROM_CONTAINER"),
  );
  const hostMarkerStill = fs.readFileSync(
    path.join(work, ".git", "MARKER_HOST_ONLY"),
    "utf8",
  );
  const hostGitAfter = spawnSync(
    "sh",
    ["-c", `find .git -type f | sort | xargs cat | shasum -a 256`],
    { cwd: work, encoding: "utf8" },
  ).stdout.trim();

  // Stop container
  spawnSync("docker", ["rm", "-f", name], { encoding: "utf8" });
  try {
    await new Promise<void>((resolve) => {
      child.on("exit", () => resolve());
      setTimeout(resolve, 2000);
    });
  } catch {
    /* ignore */
  }

  const tmpfsHasWorkGit =
    tmpfs !== null &&
    typeof tmpfs === "object" &&
    Object.prototype.hasOwnProperty.call(tmpfs, "/work/.git");
  const markerVisibleInContainer = (execMarker.stdout || "").includes(marker);
  const headLooksMasked =
    !(execMarker.stdout || "").includes("ref: refs/heads/main") ||
    (execMarker.stdout || "").includes("No such file") ||
    // empty tmpfs: HEAD missing or different
    !(execMarker.stdout || "").includes(marker);

  const result = {
    scenario: "directory-git-tmpfs",
    ok:
      spec.gitTmpfsSkippedDueToGitFile === false &&
      tmpfsHasWorkGit &&
      !markerVisibleInContainer &&
      !hostFromContainerExists &&
      hostGitBefore === hostGitAfter &&
      hostMarkerStill.includes(marker),
    checks: {
      resolveScopedMounts_skipped: spec.gitTmpfsSkippedDueToGitFile,
      tmpfs_has_work_git: tmpfsHasWorkGit,
      tmpfs_value: tmpfs,
      marker_visible_in_container: markerVisibleInContainer,
      host_write_through_from_container: hostFromContainerExists,
      host_git_hash_unchanged: hostGitBefore === hostGitAfter,
      host_marker_intact: hostMarkerStill.includes(marker),
      head_masked_heuristic: headLooksMasked,
    },
    exec_ls_git: {
      status: execMarker.status,
      stdout: execMarker.stdout,
      stderr: execMarker.stderr,
    },
    exec_write: {
      status: execWrite.status,
      stdout: execWrite.stdout,
      stderr: execWrite.stderr,
    },
    host_git_sha_before: hostGitBefore,
    host_git_sha_after: hostGitAfter,
    worktree: work,
  };
  writeJson("dirgit-result.json", result);

  // Also exercise full DockerContainerHost.run path once (short sleep, exit)
  const runOutcome = await runInSandbox(host, {
    worktreeRoot: work,
    argv: ["sh", "-c", "ls /work/.git; test ! -f /work/.git/MARKER_HOST_ONLY; echo MASK_OK"],
    networkPolicy: "DENY",
    timeoutMs: 30_000,
    mountMode: "scoped",
    scope: { writable_paths: ["src"] },
  });
  writeJson("dirgit-host-run-outcome.json", {
    via: runOutcome.via,
    exitCode: runOutcome.exitCode,
    durationMs: runOutcome.durationMs,
    mountMode: runOutcome.mountMode,
    mountCount: runOutcome.mountCount,
    gitTmpfsSkippedDueToGitFile: runOutcome.gitTmpfsSkippedDueToGitFile ?? false,
    stdout: runOutcome.stdout,
    stderr_tail: (runOutcome.stderr || "").slice(-400),
  });

  try {
    fs.rmSync(work, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  return result;
}

async function main() {
  const meta = {
    started_at_hkt: new Date().toLocaleString("zh-CN", {
      timeZone: "Asia/Hong_Kong",
    }),
    tip: spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim(),
    cwd: process.cwd(),
    image: IMAGE,
    short_timeout_ms: SHORT_TIMEOUT_MS,
    product_default_timeout_ms: OPENHANDS_DEFAULT_TIMEOUT_MS,
    evidence_dir: EVID,
    note: "Isolated measurement; does not touch Daemons 3002-3012 or /Users/tina/IDE",
  };
  writeJson("meta.json", meta);
  console.log(JSON.stringify(meta));

  const timeout = await measureTimeout();
  console.log(
    "TIMEOUT",
    JSON.stringify({
      via: timeout.outcome.via,
      durationMs: timeout.outcome.durationMs,
      leftover: timeout.leftover_p145_containers,
      running: timeout.running_sandbox_containers,
    }),
  );

  const dirgit = await measureDirGitTmpfs();
  console.log(
    "DIRGIT",
    JSON.stringify({
      ok: dirgit.ok,
      checks: dirgit.checks,
    }),
  );

  writeJson("summary.json", {
    meta,
    timeout_via: timeout.outcome?.via,
    timeout_ok:
      timeout.outcome?.via === "timeout" &&
      (!timeout.running_sandbox_containers ||
        timeout.running_sandbox_containers.trim() === ""),
    dirgit_ok: dirgit.ok,
    finished_at_hkt: new Date().toLocaleString("zh-CN", {
      timeZone: "Asia/Hong_Kong",
    }),
  });
}

main().catch((err) => {
  console.error(err);
  writeJson("fatal.json", {
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  process.exit(1);
});
