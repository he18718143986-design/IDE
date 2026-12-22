import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import { safeRmSync } from "../helpers/tmp";
import path from "node:path";
import os from "node:os";
import {
  createDefaultDependencyPreparationPort,
  unmountDependencySymlink,
} from "../../daemon/deps/resolver";
import {
  setupWorktreeCacheIsolation,
  cleanupWorktreeCaches,
  ISOLATED_CACHE_DIRECTORIES,
} from "../../daemon/deps/cache-isolator";

describe("Task 1.2: Dependency Cache Isolation", () => {
  let tempHost: string;
  let tempWorktree: string;

  beforeEach(() => {
    tempHost = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-host-"));
    tempWorktree = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-wt-"));
  });

  afterEach(() => {
    try {
      safeRmSync(tempHost);
      safeRmSync(tempWorktree);
    } catch {
      // Ignore cleanup error
    }
  });

  it("should isolate build tool cache directories inside the worktree", async () => {
    const isolation = await setupWorktreeCacheIsolation({
      worktreePath: tempWorktree,
    });

    expect(isolation.isolatedDirs.length).toBeGreaterThan(0);

    for (const relDir of ISOLATED_CACHE_DIRECTORIES) {
      const targetPath = path.join(tempWorktree, relDir);
      expect(fs.existsSync(targetPath)).toBe(true);
      // Host repo must not have been created
      expect(fs.existsSync(path.join(tempHost, relDir))).toBe(false);
    }

    await cleanupWorktreeCaches(tempWorktree);
  });
  it("creates, verifies, reuses, and reinstalls a private dependency copy", async () => {
    const contractId = "b2-copy-test";
    const copyWorktree = path.join(
      tempHost,
      ".stagent",
      "worktrees",
      `task-${contractId}`,
    );
    fs.mkdirSync(copyWorktree, { recursive: true });
    const lockfile = JSON.stringify({ lockfileVersion: 3 });
    fs.writeFileSync(path.join(tempHost, "package-lock.json"), lockfile);
    fs.writeFileSync(path.join(copyWorktree, "package-lock.json"), lockfile);
    fs.writeFileSync(
      path.join(copyWorktree, "package.json"),
      JSON.stringify({
        dependencies: { "sample-pkg": "1.0.0" },
      }),
    );
    const hostPackageDir = path.join(tempHost, "node_modules", "sample-pkg");
    fs.mkdirSync(hostPackageDir, { recursive: true });
    fs.writeFileSync(
      path.join(hostPackageDir, "index.js"),
      "module.exports = 'host';",
    );
    let installs = 0;
    const port = createDefaultDependencyPreparationPort({
      repoRoot: tempHost,
      now: () => new Date("2026-12-22T00:00:00.000Z"),
      runner: async (command, args, cwd) => {
        installs += 1;
        expect(command).toBe("npm");
        expect(args).toContain("ci");
        expect(cwd).toBe(copyWorktree);
        fs.mkdirSync(path.join(cwd, "node_modules", "sample-pkg"), {
          recursive: true,
        });
        fs.writeFileSync(
          path.join(cwd, "node_modules", "sample-pkg", "index.js"),
          `module.exports = ${installs};`,
        );
        return { code: 0 };
      },
    });
    const input = {
      repoRoot: tempHost,
      contractId,
      worktreePath: copyWorktree,
    };
    const first = await port.validateForWorktree(input);
    expect(first.action).toBe("INSTALL");
    await port.applyValidated(first);

    const nodeModules = path.join(copyWorktree, "node_modules");
    const stat = fs.lstatSync(nodeModules);
    expect(stat.isDirectory()).toBe(true);
    expect(stat.isSymbolicLink()).toBe(false);
    expect(fs.existsSync(path.join(tempHost, "node_modules"))).toBe(true);
    expect(fs.readFileSync(path.join(hostPackageDir, "index.js"), "utf8")).toBe(
      "module.exports = 'host';",
    );

    const manifest = JSON.parse(
      fs.readFileSync(first.binding.manifestPath, "utf8"),
    ) as {
      lockfile_sha256: string;
      source: string;
      files: Array<{
        path: string;
        sha256: string;
        size: number;
        mode: number;
        symlink_target: string | null;
      }>;
      created_at: string;
    };
    expect(first.binding.manifestPath.startsWith(copyWorktree)).toBe(false);
    expect(manifest.lockfile_sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.source).toContain("worktree-lockfile:npm");
    expect(manifest.files[0]?.path).toBe("sample-pkg/index.js");
    expect(manifest.created_at).toBe("2026-12-22T00:00:00.000Z");

    const reuse = await port.validateForWorktree(input);
    expect(reuse.action).toBe("REUSE");
    await port.applyValidated(reuse);
    expect(installs).toBe(1);

    const hostStat = fs.statSync(path.join(hostPackageDir, "index.js"));
    const copyStat = fs.statSync(
      path.join(nodeModules, "sample-pkg", "index.js"),
    );
    expect(copyStat.dev !== hostStat.dev || copyStat.ino !== hostStat.ino).toBe(
      true,
    );

    const savedManifest = JSON.parse(
      fs.readFileSync(first.binding.manifestPath, "utf8"),
    ) as {
      lockfile_sha256: string;
    };
    savedManifest.lockfile_sha256 = "0".repeat(64);
    fs.writeFileSync(first.binding.manifestPath, JSON.stringify(savedManifest));
    const manifestRepair = await port.validateForWorktree(input);
    expect(manifestRepair.action).toBe("INSTALL");
    await port.applyValidated(manifestRepair);
    expect(installs).toBe(2);

    fs.writeFileSync(
      path.join(nodeModules, "sample-pkg", "index.js"),
      "tampered",
    );
    const repair = await port.validateForWorktree(input);
    expect(repair.action).toBe("INSTALL");
    await port.applyValidated(repair);
    expect(installs).toBe(3);
    expect(
      fs.readFileSync(path.join(nodeModules, "sample-pkg", "index.js"), "utf8"),
    ).toContain("3");
  });

  it("rejects lockfile mismatch and never falls back to host node_modules", async () => {
    const contractId = "b2-lock-mismatch";
    const copyWorktree = path.join(
      tempHost,
      ".stagent",
      "worktrees",
      `task-${contractId}`,
    );
    fs.mkdirSync(copyWorktree, { recursive: true });
    fs.writeFileSync(
      path.join(tempHost, "package-lock.json"),
      JSON.stringify({ lockfileVersion: 3 }),
    );
    fs.writeFileSync(
      path.join(copyWorktree, "package-lock.json"),
      JSON.stringify({ lockfileVersion: 4 }),
    );
    fs.writeFileSync(
      path.join(copyWorktree, "package.json"),
      JSON.stringify({ dependencies: { a: "1" } }),
    );
    fs.mkdirSync(path.join(tempHost, "node_modules", "a"), { recursive: true });
    const port = createDefaultDependencyPreparationPort({
      repoRoot: tempHost,
      runner: async () => {
        throw new Error("runner must not be called");
      },
    });
    await expect(
      port.validateForWorktree({
        repoRoot: tempHost,
        contractId,
        worktreePath: copyWorktree,
      }),
    ).rejects.toThrow(/E_DEPENDENCY_LOCKFILE_MISMATCH/);
    expect(fs.existsSync(path.join(copyWorktree, "node_modules"))).toBe(false);
    expect(fs.existsSync(path.join(tempHost, "node_modules", "a"))).toBe(true);
  });

  it("removes an existing worktree node_modules symlink without touching its host target", async () => {
    const hostNodeModules = path.join(tempHost, "node_modules");
    fs.mkdirSync(hostNodeModules, { recursive: true });
    fs.writeFileSync(path.join(hostNodeModules, "host.txt"), "host");
    const target = path.join(tempWorktree, "node_modules");
    fs.symlinkSync(
      hostNodeModules,
      target,
      process.platform === "win32" ? "junction" : "dir",
    );
    expect(await unmountDependencySymlink(tempWorktree)).toBe(true);
    expect(fs.lstatSync(target, { throwIfNoEntry: false })).toBeUndefined();
    expect(
      fs.readFileSync(path.join(hostNodeModules, "host.txt"), "utf8"),
    ).toBe("host");
  });
});
