import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import { safeRmSync } from "../helpers/tmp";
import path from "node:path";
import os from "node:os";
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
});
