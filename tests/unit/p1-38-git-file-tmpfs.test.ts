/**
 * TASK-P1.38：`.git` 文件 vs tmpfs 遮蔽冲突修证 —— 负向与回归。
 *
 * 覆盖：
 * - `.git` 为文件（`gitdir: …`）：scoped / readonly_enforced 均不再生成冲突 `--tmpfs /work/.git`
 * - `.git` 为目录（或缺省）：仍生成既有 tmpfs 遮蔽（不回归 P03B1 / P03B2）
 * - 降级如实记录于 ScopedMountSpec
 * - DockerContainerHost.buildArgs 消费方透传（不改判定语义）
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resolveScopedMounts,
  type HostGitEntryKind,
} from "../../daemon/worker/sandbox/container-host";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";
import type { DockerProbe } from "../../daemon/worker/cli-host/docker-container-host";
import { safeRmSync } from "../helpers/tmp";

const availableProbe: DockerProbe = {
  ok: true,
  server_version: "24.0.0",
  detail: "test docker daemon running",
};

describe("TASK-P1.38: .git file vs tmpfs shadow remediation", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "p138-git-tmpfs-"));
  });

  afterEach(() => {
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

  describe("P138-P2/P3: resolveScopedMounts — .git as file skips tmpfs", () => {
    it("scoped: .git file → no /work/.git tmpfs; downgrade recorded", () => {
      const root = makeWorktree("file");
      const spec = resolveScopedMounts(root, ["src/index.ts"]);

      expect(spec.mode).toBe("scoped");
      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(true);
      expect(spec.gitTmpfsSkipReason).toMatch(/git is a file/i);
      expect(spec.gitTmpfsSkipReason).toMatch(/honest downgrade/i);

      expect(spec.entries.some((e) => e.type === "tmpfs")).toBe(false);
      expect(spec.dockerArgs).not.toContain("--tmpfs");
      expect(spec.dockerArgs.join("\n")).not.toMatch(/\/work\/\.git/);

      // 根 :ro 与可写路径仍在
      expect(spec.dockerArgs).toContain(`${path.resolve(root)}:/work:ro`);
      expect(spec.dockerArgs).toContain(
        `${path.resolve(root, "src/index.ts")}:/work/src/index.ts:rw`,
      );
      expect(spec.entries[0]).toEqual({
        type: "bind",
        source: path.resolve(root),
        target: "/work",
        readonly: true,
      });
    });

    it("readonly_enforced: .git file → no /work/.git tmpfs; downgrade recorded", () => {
      const root = makeWorktree("file");
      const spec = resolveScopedMounts(root, ["src/index.ts"], {
        mode: "readonly_enforced",
      });

      expect(spec.mode).toBe("readonly_enforced");
      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(true);
      expect(spec.entries).toHaveLength(1);
      expect(spec.entries[0]!.readonly).toBe(true);
      expect(spec.dockerArgs).not.toContain("--tmpfs");
      expect(spec.writablePaths).toEqual([]);
    });

    it("injectable hostGitEntryKind=file skips without touching disk .git", () => {
      const root = makeWorktree("absent");
      const spec = resolveScopedMounts(root, ["src"], {
        hostGitEntryKind: () => "file" satisfies HostGitEntryKind,
      });
      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(true);
      expect(spec.dockerArgs).not.toContain("--tmpfs");
    });
  });

  describe("P138-P3: resolveScopedMounts — .git as directory keeps tmpfs (regression)", () => {
    it("scoped: .git directory → tmpfs still present", () => {
      const root = makeWorktree("directory");
      const spec = resolveScopedMounts(root, ["src/index.ts"]);

      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(false);
      expect(spec.gitTmpfsSkipReason).toBeUndefined();
      expect(
        spec.entries.some(
          (e) => e.type === "tmpfs" && e.target === "/work/.git",
        ),
      ).toBe(true);
      expect(spec.dockerArgs).toContain("--tmpfs");
      expect(spec.dockerArgs).toContain("/work/.git:rw,noexec,nosuid");
    });

    it("scoped: .git absent → tmpfs still present (legacy fixture behavior)", () => {
      const root = makeWorktree("absent");
      const spec = resolveScopedMounts(root, ["src/index.ts"]);

      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(false);
      expect(spec.dockerArgs).toContain("/work/.git:rw,noexec,nosuid");
    });

    it("readonly_enforced: .git directory → tmpfs still present, no :rw binds", () => {
      const root = makeWorktree("directory");
      const spec = resolveScopedMounts(root, ["src/index.ts"], {
        mode: "readonly_enforced",
      });
      expect(spec.gitTmpfsSkippedDueToGitFile).toBe(false);
      expect(spec.dockerArgs).toContain("/work/.git:rw,noexec,nosuid");
      const bindRw = spec.entries.filter(
        (e) => e.type === "bind" && !e.readonly,
      );
      expect(bindRw).toHaveLength(0);
    });
  });

  describe("P138-P2/P3: DockerContainerHost.buildArgs consumes skipped tmpfs", () => {
    it("buildArgs scoped with .git file does not emit conflicting --tmpfs", () => {
      const root = makeWorktree("file");
      const host = new DockerContainerHost({
        probe: () => availableProbe,
        spawn: () => {
          throw new Error("spawn not expected");
        },
      });
      const args = host.buildArgs(
        {
          worktreeRoot: root,
          argv: ["true"],
          mountMode: "scoped",
          scope: { writable_paths: ["src/index.ts"] },
          networkPolicy: "DENY",
        },
        "p138-test-ctr",
      );

      expect(args).not.toContain("--tmpfs");
      expect(args.join("\n")).not.toMatch(/\/work\/\.git/);
      expect(args).toContain(`${path.resolve(root)}:/work:ro`);
      expect(args).toContain(
        `${path.resolve(root, "src/index.ts")}:/work/src/index.ts:rw`,
      );
    });

    it("buildArgs scoped with .git directory still emits --tmpfs (regression)", () => {
      const root = makeWorktree("directory");
      const host = new DockerContainerHost({
        probe: () => availableProbe,
        spawn: () => {
          throw new Error("spawn not expected");
        },
      });
      const args = host.buildArgs(
        {
          worktreeRoot: root,
          argv: ["true"],
          mountMode: "scoped",
          scope: { writable_paths: ["src/index.ts"] },
          networkPolicy: "DENY",
        },
        "p138-test-ctr-dir",
      );

      const tmpfsIdx = args.indexOf("--tmpfs");
      expect(tmpfsIdx).toBeGreaterThanOrEqual(0);
      expect(args[tmpfsIdx + 1]).toBe("/work/.git:rw,noexec,nosuid");
    });
  });
});
