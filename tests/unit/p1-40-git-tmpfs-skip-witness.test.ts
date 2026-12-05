/**
 * TASK-P1.40：gitTmpfsSkipped* 降级落运行期日志 —— 负向与回归。
 *
 * 本卡 Q1 停工边界：见证 schema（src/lib/evidence.schema.ts）与 daemon.jsonl
 * 宿主接线（docker-container-host.ts）不在 writable；本文件只锁定
 * resolveScopedMounts 降级时的运行期日志字段（日志侧）。
 * 不改降级判定；不宣称与目录场景等价；不升格独立证据。
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";
import {
  GIT_TMPFS_SKIP_LOG_KIND,
  GIT_TMPFS_SKIP_REASON_GIT_FILE,
  emitGitTmpfsSkipLog,
  inferDaemonRepoRootFromWorktree,
  resolveScopedMounts,
  sandboxWitness,
  setGitTmpfsSkipLogSink,
  type GitTmpfsSkipLogDetail,
  type HostGitEntryKind,
} from "../../daemon/worker/sandbox/container-host";
import { sandboxWitnessSchema } from "../../src/lib/evidence.schema";
import { safeRmSync } from "../helpers/tmp";

describe("TASK-P1.40: gitTmpfsSkipped downgrade runtime log", () => {
  let tmpDir: string;
  const captured: GitTmpfsSkipLogDetail[] = [];

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "p140-git-tmpfs-"));
    captured.length = 0;
    setGitTmpfsSkipLogSink((detail) => {
      captured.push(detail);
    });
  });

  afterEach(() => {
    setGitTmpfsSkipLogSink(undefined);
    if (tmpDir && fs.existsSync(tmpDir)) {
      safeRmSync(tmpDir);
    }
  });

  function makeWorktree(kind: "file" | "directory" | "absent"): string {
    const root = path.join(
      tmpDir,
      `wt-${kind}-${Math.random().toString(16).slice(2)}`,
    );
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "src", "index.ts"),
      "export const ok = 1;\n",
    );
    if (kind === "file") {
      fs.writeFileSync(
        path.join(root, ".git"),
        `gitdir: ${path.join(tmpDir, "real-gitdir")}\n`,
      );
    } else if (kind === "directory") {
      fs.mkdirSync(path.join(root, ".git"), { recursive: true });
      fs.writeFileSync(
        path.join(root, ".git", "HEAD"),
        "ref: refs/heads/main\n",
      );
    }
    return root;
  }

  describe("P140-P3: .git as file → runtime log contains downgrade fields", () => {
    it("scoped: emits gitTmpfsSkippedDueToGitFile + gitTmpfsSkipReason once", () => {
      const root = makeWorktree("file");
      const spec = resolveScopedMounts(root, ["src/index.ts"]);

      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(true);
      expect(captured).toHaveLength(1);
      expect(captured[0]).toEqual({
        gitTmpfsSkippedDueToGitFile: true,
        gitTmpfsSkipReason: GIT_TMPFS_SKIP_REASON_GIT_FILE,
        worktreeRoot: path.resolve(root),
        containerWorkRoot: "/work",
      });
      expect(captured[0]!.gitTmpfsSkipReason).toMatch(/honest downgrade/i);
    });

    it("readonly_enforced: emits the same downgrade log fields", () => {
      const root = makeWorktree("file");
      resolveScopedMounts(root, ["src/index.ts"], {
        mode: "readonly_enforced",
      });
      expect(captured).toHaveLength(1);
      expect(captured[0]!.gitTmpfsSkippedDueToGitFile).toBe(true);
      expect(captured[0]!.gitTmpfsSkipReason).toBe(
        GIT_TMPFS_SKIP_REASON_GIT_FILE,
      );
    });

    it("per-call gitTmpfsSkipLogSink overrides module sink", () => {
      const root = makeWorktree("file");
      const local: GitTmpfsSkipLogDetail[] = [];
      resolveScopedMounts(root, ["src"], {
        gitTmpfsSkipLogSink: (d) => local.push(d),
      });
      expect(local).toHaveLength(1);
      expect(captured).toHaveLength(0);
    });

    it("injectable hostGitEntryKind=file still logs without disk .git file", () => {
      const root = makeWorktree("absent");
      resolveScopedMounts(root, ["src"], {
        hostGitEntryKind: () => "file" satisfies HostGitEntryKind,
      });
      expect(captured).toHaveLength(1);
      expect(captured[0]!.gitTmpfsSkippedDueToGitFile).toBe(true);
    });
  });

  describe("P140-P3: .git directory / absent → no downgrade log (regression)", () => {
    it("directory: no log; tmpfs still present", () => {
      const root = makeWorktree("directory");
      const spec = resolveScopedMounts(root, ["src/index.ts"]);
      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(false);
      expect(spec.gitTmpfsSkipReason).toBeUndefined();
      expect(captured).toHaveLength(0);
      expect(spec.dockerArgs).toContain("/work/.git:rw,noexec,nosuid");
    });

    it("absent: no log; tmpfs still present", () => {
      const root = makeWorktree("absent");
      const spec = resolveScopedMounts(root, ["src/index.ts"]);
      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(false);
      expect(captured).toHaveLength(0);
      expect(spec.dockerArgs).toContain("--tmpfs");
    });
  });

  describe("P140-P2 helpers: default emit shape", () => {
    it("emitGitTmpfsSkipLog default console.info carries kind + fields", () => {
      setGitTmpfsSkipLogSink(undefined);
      const spy = vi.spyOn(console, "info").mockImplementation(() => undefined);
      try {
        emitGitTmpfsSkipLog({
          gitTmpfsSkippedDueToGitFile: true,
          gitTmpfsSkipReason: GIT_TMPFS_SKIP_REASON_GIT_FILE,
          worktreeRoot: "/tmp/wt",
          containerWorkRoot: "/work",
        });
        expect(spy).toHaveBeenCalledTimes(1);
        const line = String(spy.mock.calls[0]![0]);
        const parsed = JSON.parse(line) as {
          kind: string;
          detail: GitTmpfsSkipLogDetail;
        };
        expect(parsed.kind).toBe(GIT_TMPFS_SKIP_LOG_KIND);
        expect(parsed.detail.gitTmpfsSkippedDueToGitFile).toBe(true);
        expect(parsed.detail.gitTmpfsSkipReason).toBe(
          GIT_TMPFS_SKIP_REASON_GIT_FILE,
        );
      } finally {
        spy.mockRestore();
      }
    });
  });
});

describe("TASK-P1.40: witness + evidence schema sync", () => {
  it("sandboxWitness copies downgrade fields from outcome when skipped", () => {
    const host = {
      kind: "docker/test",
      isAvailable: () => true,
      run: async () => {
        throw new Error("unused");
      },
    };
    const witness = sandboxWitness(
      host,
      { worktreeRoot: "/tmp/wt", argv: ["true"], mountMode: "scoped" },
      {
        exitCode: 0,
        stdout: "",
        stderr: "",
        via: "exit",
        durationMs: 12,
        mountMode: "scoped",
        mountCount: 2,
        gitTmpfsSkippedDueToGitFile: true,
        gitTmpfsSkipReason: GIT_TMPFS_SKIP_REASON_GIT_FILE,
      },
    );
    expect(witness.gitTmpfsSkippedDueToGitFile).toBe(true);
    expect(witness.gitTmpfsSkipReason).toBe(GIT_TMPFS_SKIP_REASON_GIT_FILE);
  });

  it("sandboxWitness omits downgrade fields when not skipped", () => {
    const host = {
      kind: "docker/test",
      isAvailable: () => true,
      run: async () => {
        throw new Error("unused");
      },
    };
    const witness = sandboxWitness(
      host,
      { worktreeRoot: "/tmp/wt", argv: ["true"], mountMode: "scoped" },
      {
        exitCode: 0,
        stdout: "",
        stderr: "",
        via: "exit",
        durationMs: 12,
        mountMode: "scoped",
        mountCount: 3,
      },
    );
    expect(witness.gitTmpfsSkippedDueToGitFile).toBeUndefined();
    expect(witness.gitTmpfsSkipReason).toBeUndefined();
  });

  it("evidence sandboxWitnessSchema keeps optional downgrade fields (no strip)", () => {
    const parsed = sandboxWitnessSchema.parse({
      host_kind: "docker/29.6.1",
      via: "exit",
      exit_code: 0,
      duration_ms: 10,
      worktree_root: "/repo/.stagent/worktrees/task-x",
      gitTmpfsSkippedDueToGitFile: true,
      gitTmpfsSkipReason: GIT_TMPFS_SKIP_REASON_GIT_FILE,
    });
    expect(parsed.gitTmpfsSkippedDueToGitFile).toBe(true);
    expect(parsed.gitTmpfsSkipReason).toBe(GIT_TMPFS_SKIP_REASON_GIT_FILE);
  });

  it("evidence sandboxWitnessSchema still accepts legacy witness without downgrade fields", () => {
    const parsed = sandboxWitnessSchema.parse({
      host_kind: "docker/29.6.1",
      via: "exit",
      exit_code: 0,
      duration_ms: 10,
      worktree_root: "/repo/.stagent/worktrees/task-x",
    });
    expect(parsed.gitTmpfsSkippedDueToGitFile).toBeUndefined();
    expect(parsed.gitTmpfsSkipReason).toBeUndefined();
  });
});

describe("TASK-P1.40: DockerContainerHost appendDaemonLog wiring", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "p140-docker-log-"));
  });

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      safeRmSync(tmpDir);
    }
  });

  function makeRepoWorktree(kind: "file" | "directory"): {
    repoRoot: string;
    worktree: string;
  } {
    const repoRoot = path.join(tmpDir, "repo");
    const worktree = path.join(
      repoRoot,
      ".stagent",
      "worktrees",
      "task-contract_p140",
    );
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(path.join(worktree, "src", "index.ts"), "export {};\n");
    if (kind === "file") {
      fs.writeFileSync(
        path.join(worktree, ".git"),
        "gitdir: /tmp/fake-gitdir\n",
      );
    } else {
      fs.mkdirSync(path.join(worktree, ".git"), { recursive: true });
      fs.writeFileSync(
        path.join(worktree, ".git", "HEAD"),
        "ref: refs/heads/main\n",
      );
    }
    return { repoRoot, worktree };
  }

  it("run scoped + .git file → appendDaemonLog receives skip record; outcome/witness carry fields", async () => {
    const { repoRoot, worktree } = makeRepoWorktree("file");
    const logCalls: Array<{ repoRoot: string; kind: string; detail: unknown }> =
      [];
    const availableProbe = {
      ok: true,
      server_version: "24.0.0",
      detail: "ok",
    };
    const host = new DockerContainerHost({
      probe: () => availableProbe,
      repoRoot,
      appendDaemonLog: (root, event) => {
        logCalls.push({
          repoRoot: root,
          kind: event.kind,
          detail: event.detail,
        });
      },
      spawn: () => ({
        pid: 4242,
        lines: (async function* () {
          yield "ok\n";
        })(),
        exited: Promise.resolve({ code: 0, signal: null }),
        stop: async () => ({ via: "exit" as const, ms: 1 }),
        stderr: () => "",
      }),
    });

    const outcome = await host.run({
      worktreeRoot: worktree,
      argv: ["true"],
      mountMode: "scoped",
      scope: { writable_paths: ["src/index.ts"] },
      networkPolicy: "DENY",
    });

    expect(outcome.gitTmpfsSkippedDueToGitFile).toBe(true);
    expect(outcome.gitTmpfsSkipReason).toMatch(/honest downgrade/i);
    expect(logCalls).toHaveLength(1);
    expect(logCalls[0]!.repoRoot).toBe(path.resolve(repoRoot));
    expect(logCalls[0]!.kind).toBe(GIT_TMPFS_SKIP_LOG_KIND);
    const detail = logCalls[0]!.detail as {
      gitTmpfsSkippedDueToGitFile: boolean;
      gitTmpfsSkipReason: string;
    };
    expect(detail.gitTmpfsSkippedDueToGitFile).toBe(true);
    expect(detail.gitTmpfsSkipReason).toMatch(/git is a file/i);

    const witness = sandboxWitness(
      host,
      {
        worktreeRoot: worktree,
        argv: ["true"],
        mountMode: "scoped",
        scope: { writable_paths: ["src/index.ts"] },
      },
      outcome,
    );
    expect(witness.gitTmpfsSkippedDueToGitFile).toBe(true);
    expect(witness.gitTmpfsSkipReason).toBe(outcome.gitTmpfsSkipReason);

    // schema round-trip: fields survive parse
    const persisted = sandboxWitnessSchema.parse(witness);
    expect(persisted.gitTmpfsSkippedDueToGitFile).toBe(true);
    expect(persisted.gitTmpfsSkipReason).toBe(outcome.gitTmpfsSkipReason);
  });

  it("run scoped + .git directory → no appendDaemonLog skip record; outcome omits fields", async () => {
    const { repoRoot, worktree } = makeRepoWorktree("directory");
    const logCalls: Array<{ kind: string }> = [];
    const host = new DockerContainerHost({
      probe: () => ({ ok: true, server_version: "24.0.0", detail: "ok" }),
      repoRoot,
      appendDaemonLog: (_root, event) => {
        logCalls.push({ kind: event.kind });
      },
      spawn: () => ({
        pid: 4243,
        lines: (async function* () {
          yield "ok\n";
        })(),
        exited: Promise.resolve({ code: 0, signal: null }),
        stop: async () => ({ via: "exit" as const, ms: 1 }),
        stderr: () => "",
      }),
    });

    const outcome = await host.run({
      worktreeRoot: worktree,
      argv: ["true"],
      mountMode: "scoped",
      scope: { writable_paths: ["src/index.ts"] },
      networkPolicy: "DENY",
    });

    expect(outcome.gitTmpfsSkippedDueToGitFile).toBeUndefined();
    expect(outcome.gitTmpfsSkipReason).toBeUndefined();
    expect(
      logCalls.filter((c) => c.kind === GIT_TMPFS_SKIP_LOG_KIND),
    ).toHaveLength(0);

    const witness = sandboxWitness(
      host,
      {
        worktreeRoot: worktree,
        argv: ["true"],
        mountMode: "scoped",
      },
      outcome,
    );
    expect(witness.gitTmpfsSkippedDueToGitFile).toBeUndefined();
    expect(witness.gitTmpfsSkipReason).toBeUndefined();
  });

  it("inferDaemonRepoRootFromWorktree extracts repo from .stagent/worktrees path", () => {
    const repo = path.resolve(path.join(tmpDir, "infer-repo"));
    const wt = path.join(repo, ".stagent", "worktrees", "task-abc");
    expect(inferDaemonRepoRootFromWorktree(wt)).toBe(repo);
    expect(
      inferDaemonRepoRootFromWorktree(path.join(tmpDir, "orphan-wt")),
    ).toBeUndefined();
  });
});
