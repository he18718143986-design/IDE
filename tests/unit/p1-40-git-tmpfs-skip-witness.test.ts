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
import {
  GIT_TMPFS_SKIP_LOG_KIND,
  GIT_TMPFS_SKIP_REASON_GIT_FILE,
  emitGitTmpfsSkipLog,
  resolveScopedMounts,
  setGitTmpfsSkipLogSink,
  type GitTmpfsSkipLogDetail,
  type HostGitEntryKind,
} from "../../daemon/worker/sandbox/container-host";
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
