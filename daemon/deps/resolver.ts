import fs from "node:fs";
import path from "node:path";
/**
 * Safely unmount/remove dependency symlink from the worktree.
 * Never touches the host repository's actual node_modules directory.
 */
export async function unmountDependencySymlink(
  worktreePath: string,
): Promise<boolean> {
  const worktreeNodeModules = path.resolve(worktreePath, "node_modules");
  const stat = fs.lstatSync(worktreeNodeModules, { throwIfNoEntry: false });

  if (!stat) {
    return true;
  }

  if (stat.isSymbolicLink()) {
    fs.unlinkSync(worktreeNodeModules);
    return true;
  }

  return false;
}
