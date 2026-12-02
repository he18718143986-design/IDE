import fs from "node:fs";
import path from "node:path";
import { isProcessRunning } from "../core/pid-lock";

/**
 * 陈旧 Git 锁清理（Chaos 场景 1：中途拔线党）。
 *
 * Daemon 被 SIGKILL / 掉电打断时，git 自己创建的 `index.lock` 等锁文件不会被回收。
 * 残留后果是所有后续 git 写操作全部失败：
 *   fatal: Unable to create '.git/index.lock': File exists.
 *   If no other git process is currently running, this probably means a
 *   git process crashed in this repository earlier...
 * 这就是「幽灵占用」——Worktree 还在、分支还在，但整个仓库写不进去。
 *
 * 清理策略（保守 + fail-closed 判定）：
 * 1. 锁文件内容必须能解析出有效的正整数 PID；若解析失败、空文件或非数字，视为持有者不确定，跳过；
 * 2. 锁文件 mtime 缺失、无效或晚于当前时间（未来时间戳 / 时钟异常），跳过；
 * 3. 锁文件记录的 PID 进程存活性检查异常或进程仍存活，视为他人持有，跳过；
 * 4. 仅在明确解析出 PID 且确认该进程已死亡、且存活年龄严格超过 minAgeMs 时，视为崩溃残留删除。
 */

/** 崩溃后需要清理的非 .lock 运行态文件（中断的 merge 现场） */
const STALE_STATE_FILES = new Set(["MERGE_HEAD", "MERGE_MSG"]);

/** 遍历时不下钻的目录（体积大且不会产生锁） */
const SKIP_DIRS = new Set(["objects", "rr-cache", "pack", "hooks", "info"]);

export interface GitLockCleanupResult {
  /** 被删除的文件绝对路径 */
  removed: string[];
  /** 因「持有者存活 / 未知持有者 / 太新 / 时间戳异常」而跳过的文件 */
  skipped: string[];
}

export interface GitLockCleanupOptions {
  /** 锁文件最小存活年龄，低于或等于该值不清理；默认 5000ms */
  minAgeMs?: number;
  /** 是否同时清理中断的 merge 现场（MERGE_HEAD/MERGE_MSG） */
  cleanMergeState?: boolean;
}

function collectCandidates(
  gitDir: string,
  options: { cleanMergeState: boolean },
): string[] {
  const found: string[] = [];
  const walk = (dir: string, depth: number): void => {
    if (depth > 6) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(abs, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name.endsWith(".lock") || entry.name === "gc.pid") {
        found.push(abs);
      } else if (options.cleanMergeState && STALE_STATE_FILES.has(entry.name)) {
        found.push(abs);
      }
    }
  };
  walk(gitDir, 0);
  return found;
}

/** 从锁文件内容里解析持有者 PID（git 的 gc.pid 直接写 PID；部分锁文件为空） */
function parseOwnerPid(filePath: string): number | null {
  let raw = "";
  try {
    raw = fs.readFileSync(filePath, "utf-8").trim();
  } catch {
    return null;
  }
  if (!raw) return null;
  const firstToken = raw.split(/\s+/)[0] ?? "";
  if (!/^\d+$/.test(firstToken)) return null;
  const pid = Number(firstToken);
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}

export function cleanupStaleGitLocks(
  repoRoot: string,
  options: GitLockCleanupOptions = {},
): GitLockCleanupResult {
  const minAgeMs = options.minAgeMs ?? 5_000;
  const cleanMergeState = options.cleanMergeState ?? true;
  const result: GitLockCleanupResult = { removed: [], skipped: [] };

  const gitDir = path.join(path.resolve(repoRoot), ".git");
  if (!fs.existsSync(gitDir)) return result;

  const now = Date.now();
  for (const file of collectCandidates(gitDir, { cleanMergeState })) {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(file);
    } catch {
      result.skipped.push(file);
      continue;
    }

    // 1. 时间戳不确定、无效或在未来（时钟回拨/异常）：保守跳过，保留锁
    if (!Number.isFinite(stat.mtimeMs) || stat.mtimeMs > now) {
      result.skipped.push(file);
      continue;
    }

    // 2. PID 解析与存活性判定：必须能明确解析出有效正整数 PID
    const pid = parseOwnerPid(file);
    if (pid === null) {
      // 无法确认持有者（空文件、非数字、读取失败等），禁止仅凭年龄误删
      result.skipped.push(file);
      continue;
    }

    if (pid === process.pid) {
      // 当前自身进程持有，跳过
      result.skipped.push(file);
      continue;
    }

    let isAlive = false;
    try {
      isAlive = isProcessRunning(pid);
    } catch {
      // 进程探测异常，保守跳过
      result.skipped.push(file);
      continue;
    }

    if (isAlive) {
      // 进程存活，说明他人正在正常执行，跳过
      result.skipped.push(file);
      continue;
    }

    // 3. 进程已明确死亡，检查存活年龄阈值
    // 必须严格超过 minAgeMs 阈值（ageMs > minAgeMs）才视为合法 stale-lock
    const ageMs = now - stat.mtimeMs;
    if (ageMs <= minAgeMs) {
      result.skipped.push(file);
      continue;
    }

    try {
      fs.unlinkSync(file);
      result.removed.push(file);
    } catch {
      result.skipped.push(file);
    }
  }

  return result;
}
