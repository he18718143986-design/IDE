/**
 * TASK-C.12d / TASK-P0.16：MERGED 后向 `.stagent/records/{contract_id}/` 轻量无依赖拷贝。
 * 失败不得标 DELIVERED（由调用方根据 ok=false 阻断）。
 * P0.16 增加幂等补偿与显式重试机制（compensateContractRecordsArchive）。
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  RECORDS_ROOT,
  recordsDir,
  writeAuditManifest,
  readAuditManifest,
  type AuditManifest,
} from "../guard/audit-manifest";
import {
  prototypeRelativeRoot,
  readDemoConfirm,
} from "../supervisor/demo/prototypes";

export interface RecordsArchiveResult {
  ok: boolean;
  records_dir: string;
  copied: string[];
  skipped?: string[] | undefined;
  repaired?: string[] | undefined;
  error?: string | undefined;
  manifest?: AuditManifest | undefined;
}

export interface RecordsArchiveCompensationInput {
  repoRoot: string;
  contract_id: string;
  prototype_id?: string | null | undefined;
  snapshot?: unknown;
  assertion_ids?: readonly string[] | undefined;
  commit_sha?: string | null | undefined;
  events?: unknown[] | undefined;
  forceOverwrite?: boolean | undefined;
}

export interface RecordsArchiveCompensationResult extends RecordsArchiveResult {
  compensated: boolean;
  skipped: string[];
  repaired: string[];
}

/** 计算文件 SHA-256，文件不存在或读取失败返回 null */
function fileSha256(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath);
    return createHash("sha256").update(content).digest("hex");
  } catch {
    return null;
  }
}

/** 比较本地 JSON 文件与内存对象是否一致 */
function jsonFileEquals(filePath: string, expected: unknown): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const current = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return JSON.stringify(current) === JSON.stringify(expected);
  } catch {
    return false;
  }
}

/** 原子写入字符串/Buffer：写入同目录临时文件后重命名，防止半写 */
function writeAtomic(dest: string, content: string | Buffer): void {
  const dir = path.dirname(dest);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.tmp-${path.basename(dest)}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, dest);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore unlink cleanup error
    }
    throw err;
  }
}

/** 原子拷贝文件 */
function copyFileAtomic(src: string, dest: string): boolean {
  const dir = path.dirname(dest);
  try {
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(
      dir,
      `.tmp-${path.basename(dest)}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    try {
      fs.copyFileSync(src, tmpPath);
      fs.renameSync(tmpPath, dest);
      return true;
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
      return false;
    }
  } catch {
    return false;
  }
}

function copyFileSafe(src: string, dest: string): boolean {
  try {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    return true;
  } catch {
    return false;
  }
}

/**
 * 轻量拷贝：Demo 快照（若有）+ 简易元数据；并写 audit-manifest。
 * 不依赖 Git remote。
 */
export function archiveContractRecords(input: {
  repoRoot: string;
  contract_id: string;
  prototype_id?: string | null;
  snapshot?: unknown;
  assertion_ids?: readonly string[];
  commit_sha?: string | null;
  events?: unknown[];
}): RecordsArchiveResult {
  const dir = recordsDir(input.repoRoot, input.contract_id);
  const copied: string[] = [];

  try {
    fs.mkdirSync(dir, { recursive: true });

    // Demo 确认元数据
    const confirm = readDemoConfirm(
      input.repoRoot,
      input.prototype_id ?? undefined,
    );
    if (confirm) {
      const dest = path.join(dir, "demo-confirm.json");
      writeAtomic(dest, JSON.stringify(confirm, null, 2));
      copied.push("demo-confirm.json");
    }

    // prototypes 入口快照（若存在）
    const protoId = input.prototype_id ?? confirm?.prototype_id;
    if (protoId) {
      const rel = prototypeRelativeRoot(protoId);
      const srcHtml = path.join(input.repoRoot, rel, "index.html");
      const srcMeta = path.join(input.repoRoot, rel, "meta.json");
      if (fs.existsSync(srcHtml)) {
        if (copyFileSafe(srcHtml, path.join(dir, "demo-index.html"))) {
          copied.push("demo-index.html");
        }
      }
      if (fs.existsSync(srcMeta)) {
        if (copyFileSafe(srcMeta, path.join(dir, "demo-meta.json"))) {
          copied.push("demo-meta.json");
        }
      }
    }

    // 合同侧车摘要
    const summaryPath = path.join(dir, "delivery-summary.json");
    writeAtomic(
      summaryPath,
      JSON.stringify(
        {
          contract_id: input.contract_id,
          archived_at: new Date().toISOString(),
          records_root: RECORDS_ROOT,
          commit_sha: input.commit_sha ?? null,
        },
        null,
        2,
      ),
    );
    copied.push("delivery-summary.json");

    const manifest = writeAuditManifest(input.repoRoot, {
      contract_id: input.contract_id,
      snapshot: input.snapshot ?? {
        contract_id: input.contract_id,
        copied,
      },
      events: input.events ?? [{ type: "RECORDS_ARCHIVED", copied }],
      // exactOptionalPropertyTypes：这两个可选字段省略而非传 undefined
      ...(input.assertion_ids !== undefined
        ? { assertion_ids: input.assertion_ids }
        : {}),
      ...(input.commit_sha !== undefined
        ? { commit_sha: input.commit_sha }
        : {}),
    });
    copied.push("audit-manifest.json");

    return { ok: true, records_dir: dir, copied, manifest };
  } catch (err) {
    return {
      ok: false,
      records_dir: dir,
      copied,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * TASK-P0.16：幂等补偿修证 records 归档。
 * 针对 Git 合并落地后辅助性拷贝失败场景提供安全的幂等重试与断点续拷能力：
 * 1. contract_id 作为幂等键定位归档目录；
 * 2. 检查已存在文件的完整性与指纹比对，完整且匹配的文件自动跳过（skip）；
 * 3. 缺失或损坏的文件进行断点续拷或原子覆写（repair / copy）；
 * 4. 原子覆写 audit-manifest.json 并返回结构化补偿审计结果；
 * 5. 重复触发具有强幂等性，不产生重复或脏数据。
 */
export function compensateContractRecordsArchive(
  input: RecordsArchiveCompensationInput,
): RecordsArchiveCompensationResult {
  const dir = recordsDir(input.repoRoot, input.contract_id);
  const copied: string[] = [];
  const skipped: string[] = [];
  const repaired: string[] = [];

  try {
    fs.mkdirSync(dir, { recursive: true });

    // 1. Demo 确认元数据 (demo-confirm.json)
    const confirm = readDemoConfirm(
      input.repoRoot,
      input.prototype_id ?? undefined,
    );
    if (confirm) {
      const dest = path.join(dir, "demo-confirm.json");
      if (fs.existsSync(dest)) {
        if (!input.forceOverwrite && jsonFileEquals(dest, confirm)) {
          skipped.push("demo-confirm.json");
        } else {
          writeAtomic(dest, JSON.stringify(confirm, null, 2));
          repaired.push("demo-confirm.json");
        }
      } else {
        writeAtomic(dest, JSON.stringify(confirm, null, 2));
        copied.push("demo-confirm.json");
      }
    }

    // 2. prototypes 入口快照 (demo-index.html / demo-meta.json)
    const protoId = input.prototype_id ?? confirm?.prototype_id;
    if (protoId) {
      const rel = prototypeRelativeRoot(protoId);
      const srcHtml = path.join(input.repoRoot, rel, "index.html");
      const srcMeta = path.join(input.repoRoot, rel, "meta.json");

      if (fs.existsSync(srcHtml)) {
        const destHtml = path.join(dir, "demo-index.html");
        if (fs.existsSync(destHtml)) {
          const srcHash = fileSha256(srcHtml);
          const destHash = fileSha256(destHtml);
          if (
            !input.forceOverwrite &&
            srcHash &&
            destHash &&
            srcHash === destHash
          ) {
            skipped.push("demo-index.html");
          } else {
            if (copyFileAtomic(srcHtml, destHtml)) {
              repaired.push("demo-index.html");
            }
          }
        } else {
          if (copyFileAtomic(srcHtml, destHtml)) {
            copied.push("demo-index.html");
          }
        }
      }

      if (fs.existsSync(srcMeta)) {
        const destMeta = path.join(dir, "demo-meta.json");
        if (fs.existsSync(destMeta)) {
          const srcHash = fileSha256(srcMeta);
          const destHash = fileSha256(destMeta);
          if (
            !input.forceOverwrite &&
            srcHash &&
            destHash &&
            srcHash === destHash
          ) {
            skipped.push("demo-meta.json");
          } else {
            if (copyFileAtomic(srcMeta, destMeta)) {
              repaired.push("demo-meta.json");
            }
          }
        } else {
          if (copyFileAtomic(srcMeta, destMeta)) {
            copied.push("demo-meta.json");
          }
        }
      }
    }

    // 3. 合同侧车摘要 (delivery-summary.json)
    const summaryPath = path.join(dir, "delivery-summary.json");
    const summaryExpected = {
      contract_id: input.contract_id,
      records_root: RECORDS_ROOT,
      commit_sha: input.commit_sha ?? null,
    };

    if (fs.existsSync(summaryPath)) {
      let isIntact = false;
      try {
        const currentSummary = JSON.parse(fs.readFileSync(summaryPath, "utf8"));
        if (
          currentSummary &&
          currentSummary.contract_id === summaryExpected.contract_id &&
          currentSummary.commit_sha === summaryExpected.commit_sha &&
          currentSummary.records_root === summaryExpected.records_root
        ) {
          isIntact = true;
        }
      } catch {
        isIntact = false;
      }

      if (!input.forceOverwrite && isIntact) {
        skipped.push("delivery-summary.json");
      } else {
        writeAtomic(
          summaryPath,
          JSON.stringify(
            {
              ...summaryExpected,
              archived_at: new Date().toISOString(),
              compensated: true,
            },
            null,
            2,
          ),
        );
        repaired.push("delivery-summary.json");
      }
    } else {
      writeAtomic(
        summaryPath,
        JSON.stringify(
          {
            ...summaryExpected,
            archived_at: new Date().toISOString(),
            compensated: true,
          },
          null,
          2,
        ),
      );
      copied.push("delivery-summary.json");
    }

    // 4. 审计侧车清单 (audit-manifest.json)
    const existingManifest = readAuditManifest(
      input.repoRoot,
      input.contract_id,
    );
    const allFilesReady = [...copied, ...skipped, ...repaired];

    if (
      !input.forceOverwrite &&
      existingManifest &&
      existingManifest.contract_id === input.contract_id &&
      existingManifest.commit_sha === (input.commit_sha ?? null)
    ) {
      skipped.push("audit-manifest.json");
    } else {
      const manifest = writeAuditManifest(input.repoRoot, {
        contract_id: input.contract_id,
        snapshot: input.snapshot ?? {
          contract_id: input.contract_id,
          files: allFilesReady,
          compensated: true,
        },
        events: input.events ?? [
          {
            type: "RECORDS_ARCHIVED_COMPENSATED",
            files: allFilesReady,
            timestamp: new Date().toISOString(),
          },
        ],
        ...(input.assertion_ids !== undefined
          ? { assertion_ids: input.assertion_ids }
          : {}),
        ...(input.commit_sha !== undefined
          ? { commit_sha: input.commit_sha }
          : {}),
      });

      if (existingManifest) {
        repaired.push("audit-manifest.json");
      } else {
        copied.push("audit-manifest.json");
      }
    }

    const finalManifest =
      readAuditManifest(input.repoRoot, input.contract_id) ?? undefined;

    return {
      ok: true,
      records_dir: dir,
      copied,
      skipped,
      repaired,
      compensated: true,
      ...(finalManifest ? { manifest: finalManifest } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      records_dir: dir,
      copied,
      skipped,
      repaired,
      compensated: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * DELIVERED 门禁：records 归档失败则不得标 DELIVERED。
 */
export function assertRecordsReadyForDelivered(
  repoRoot: string,
  contractId: string,
): void {
  const dir = recordsDir(repoRoot, contractId);
  const manifest = path.join(dir, "audit-manifest.json");
  if (!fs.existsSync(manifest)) {
    const err = new Error(
      `records 归档未完成（缺少 audit-manifest），禁止标 DELIVERED`,
    ) as Error & { code: string };
    err.code = "E_RECORDS_ARCHIVE_REQUIRED";
    throw err;
  }
}

// ============================================================================
// TASK-P1.9 / TASK-P1.12: 归档补偿 Outbox 重试队列与自愈扫描（REC-P18-02 / REC-P18-03）
// TASK-P1.12 路径隔离：Outbox 严格锚定权威 repoRoot 下 .stagent/recovery/archive-retry/，
// 任务文件按 contract_id 隔离（[contract_id].json），多任务并发无跨 worktree 串扰。
// ============================================================================

export const ARCHIVE_RETRY_ROOT = ".stagent/recovery/archive-retry";
export const DEFAULT_ARCHIVE_RETRY_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14天
export const DEFAULT_ARCHIVE_MAX_RETRIES = 10;

export function archiveRetryDir(repoRoot: string): string {
  return path.resolve(repoRoot, ARCHIVE_RETRY_ROOT);
}

export function archiveRetryTaskPath(
  repoRoot: string,
  contractId: string,
): string {
  return path.join(archiveRetryDir(repoRoot), `${contractId}.json`);
}

export interface ArchiveRetryTask {
  contract_id: string;
  prototype_id?: string | null | undefined;
  commit_sha?: string | null | undefined;
  assertion_ids?: readonly string[] | undefined;
  failed_at: string;
  last_retry_at?: string | undefined;
  retry_count: number;
  last_error?: string | undefined;
  snapshot?: unknown;
  events?: unknown[] | undefined;
}

export interface ArchiveSelfHealingResult {
  total_scanned: number;
  succeeded: string[];
  failed: Array<{ contract_id: string; error: string; retry_count: number }>;
  skipped: string[];
  results: Record<string, RecordsArchiveCompensationResult>;
}

/**
 * 将待补偿任务原子写入 Outbox 队列目录（.stagent/recovery/archive-retry/[contract_id].json）
 */
export function enqueueArchiveRetry(
  repoRoot: string,
  task: Omit<ArchiveRetryTask, "retry_count"> & { retry_count?: number },
): void {
  const dir = archiveRetryDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const taskFile = archiveRetryTaskPath(repoRoot, task.contract_id);

  let retryCount = task.retry_count ?? 0;
  if (fs.existsSync(taskFile)) {
    try {
      const existing = JSON.parse(
        fs.readFileSync(taskFile, "utf8"),
      ) as ArchiveRetryTask;
      if (
        typeof existing?.retry_count === "number" &&
        task.retry_count === undefined
      ) {
        retryCount = existing.retry_count;
      }
    } catch {
      // ignore
    }
  }

  const fullTask: ArchiveRetryTask = {
    contract_id: task.contract_id,
    failed_at: task.failed_at || new Date().toISOString(),
    retry_count: retryCount,
    ...(task.prototype_id !== undefined
      ? { prototype_id: task.prototype_id }
      : {}),
    ...(task.commit_sha !== undefined ? { commit_sha: task.commit_sha } : {}),
    ...(task.assertion_ids !== undefined
      ? { assertion_ids: task.assertion_ids }
      : {}),
    ...(task.last_retry_at !== undefined
      ? { last_retry_at: task.last_retry_at }
      : {}),
    ...(task.last_error !== undefined ? { last_error: task.last_error } : {}),
    ...(task.snapshot !== undefined ? { snapshot: task.snapshot } : {}),
    ...(task.events !== undefined ? { events: task.events } : {}),
  };

  writeAtomic(taskFile, JSON.stringify(fullTask, null, 2));
}

/**
 * 读取特定合同的 Outbox 重试任务
 */
export function getArchiveRetryTask(
  repoRoot: string,
  contractId: string,
): ArchiveRetryTask | null {
  const taskFile = archiveRetryTaskPath(repoRoot, contractId);
  if (!fs.existsSync(taskFile)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(taskFile, "utf8");
    const task = JSON.parse(raw);
    if (task && typeof task.contract_id === "string") {
      return task as ArchiveRetryTask;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 列出当前 Outbox 队列中的所有待补偿任务
 */
export function listArchiveRetryTasks(repoRoot: string): ArchiveRetryTask[] {
  const dir = archiveRetryDir(repoRoot);
  if (!fs.existsSync(dir)) {
    return [];
  }
  const tasks: ArchiveRetryTask[] = [];
  try {
    const entries = fs.readdirSync(dir);
    for (const entry of entries) {
      if (entry.startsWith(".tmp-") || !entry.endsWith(".json")) {
        continue;
      }
      const fullPath = path.join(dir, entry);
      try {
        const raw = fs.readFileSync(fullPath, "utf8");
        const task = JSON.parse(raw);
        if (task && typeof task.contract_id === "string") {
          tasks.push(task as ArchiveRetryTask);
        }
      } catch {
        // ignore malformed task file
      }
    }
  } catch {
    return [];
  }

  return tasks.sort((a, b) => a.failed_at.localeCompare(b.failed_at));
}

/**
 * 从 Outbox 队列中移除已完成补偿的任务文件
 */
export function removeArchiveRetryTask(
  repoRoot: string,
  contractId: string,
): boolean {
  const taskFile = archiveRetryTaskPath(repoRoot, contractId);
  try {
    if (fs.existsSync(taskFile)) {
      fs.unlinkSync(taskFile);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * 跨进程扫描 Outbox 重试队列并执行自愈补偿
 */
export function recoverAndCompensatePendingArchives(
  repoRoot: string,
  options?: { maxRetries?: number },
): ArchiveSelfHealingResult {
  const tasks = listArchiveRetryTasks(repoRoot);
  const maxRetries = options?.maxRetries ?? DEFAULT_ARCHIVE_MAX_RETRIES;

  const succeeded: string[] = [];
  const failed: Array<{
    contract_id: string;
    error: string;
    retry_count: number;
  }> = [];
  const skipped: string[] = [];
  const results: Record<string, RecordsArchiveCompensationResult> = {};

  for (const task of tasks) {
    // 幂等防重：若目标 records 归档且 audit-manifest 已经完整且匹配，则视为已完成，清理任务文件并跳过
    const existingManifest = readAuditManifest(repoRoot, task.contract_id);
    if (
      existingManifest &&
      existingManifest.contract_id === task.contract_id &&
      (!task.commit_sha || existingManifest.commit_sha === task.commit_sha)
    ) {
      removeArchiveRetryTask(repoRoot, task.contract_id);
      skipped.push(task.contract_id);
      continue;
    }

    if (task.retry_count >= maxRetries) {
      failed.push({
        contract_id: task.contract_id,
        error: task.last_error ?? `已达最大重试次数 (${maxRetries})`,
        retry_count: task.retry_count,
      });
      continue;
    }

    const compRes = compensateContractRecordsArchive({
      repoRoot,
      contract_id: task.contract_id,
      prototype_id: task.prototype_id,
      commit_sha: task.commit_sha,
      snapshot: task.snapshot,
      assertion_ids: task.assertion_ids,
      events: task.events,
    });

    results[task.contract_id] = compRes;

    if (compRes.ok) {
      removeArchiveRetryTask(repoRoot, task.contract_id);
      succeeded.push(task.contract_id);
    } else {
      const nextRetryCount = task.retry_count + 1;
      const lastError = compRes.error ?? "Compensation failed";
      enqueueArchiveRetry(repoRoot, {
        ...task,
        retry_count: nextRetryCount,
        last_retry_at: new Date().toISOString(),
        last_error: lastError,
      });
      failed.push({
        contract_id: task.contract_id,
        error: lastError,
        retry_count: nextRetryCount,
      });
    }
  }

  return {
    total_scanned: tasks.length,
    succeeded,
    failed,
    skipped,
    results,
  };
}

/**
 * TASK-P1.9: Outbox 队列 TTL/GC 清理机制（REC-P18-03）
 * 1. 已完成归档（manifest 有效）：直接清理对应 Outbox 任务文件；
 * 2. 超期（超过 ttlMs，默认 14 天）且超重试次数的任务进行清理；
 * 3. 严格保证：未过期、未达重试上限的合法重试任务绝不误删！
 */
export function pruneArchiveRetryQueue(
  repoRoot: string,
  options?: {
    now?: number;
    ttlMs?: number;
    maxRetries?: number;
  },
): {
  prunedCount: number;
  remainingCount: number;
  prunedContractIds: string[];
} {
  const now = options?.now ?? Date.now();
  const ttlMs = options?.ttlMs ?? DEFAULT_ARCHIVE_RETRY_TTL_MS;
  const maxRetries = options?.maxRetries ?? DEFAULT_ARCHIVE_MAX_RETRIES;

  const tasks = listArchiveRetryTasks(repoRoot);
  const prunedContractIds: string[] = [];

  for (const task of tasks) {
    let shouldPrune = false;

    // 1. 已由外部或先前自愈成功归档
    const manifest = readAuditManifest(repoRoot, task.contract_id);
    if (manifest && manifest.contract_id === task.contract_id) {
      shouldPrune = true;
    } else {
      // 2. 超期且超过最大重试次数
      const failedTime = new Date(task.failed_at).getTime();
      const isExpired = now - failedTime >= ttlMs;
      const isExhausted = task.retry_count >= maxRetries;
      if (isExpired && isExhausted) {
        shouldPrune = true;
      }
    }

    if (shouldPrune) {
      if (removeArchiveRetryTask(repoRoot, task.contract_id)) {
        prunedContractIds.push(task.contract_id);
      }
    }
  }

  // 清理孤儿 .tmp-* 文件
  const dir = archiveRetryDir(repoRoot);
  if (fs.existsSync(dir)) {
    try {
      const files = fs.readdirSync(dir);
      for (const f of files) {
        if (f.startsWith(".tmp-")) {
          const fullPath = path.join(dir, f);
          try {
            const stat = fs.statSync(fullPath);
            if (now - stat.mtimeMs > 3600_000) {
              fs.unlinkSync(fullPath);
            }
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const remaining = listArchiveRetryTasks(repoRoot).length;

  return {
    prunedCount: prunedContractIds.length,
    remainingCount: remaining,
    prunedContractIds,
  };
}
