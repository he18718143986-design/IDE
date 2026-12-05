/**
 * TASK-H.8：`.stagent/records/` 一键脱敏 zip 导出 + 单项目彻底清理（EO-03/EO-05）。
 * 不上云；清理不得触碰源码工作树业务文件。
 *
 * TASK-P1.44：导出改纯 JS zip（zlib），不再依赖系统 `zip` 二进制（Windows CI 无 zip）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { redactDeep } from "../../src/lib/ipc/redaction";
import { RECORDS_ROOT } from "../guard/audit-manifest";

export const E_RECORDS_EXPORT = "E_RECORDS_EXPORT" as const;
export const E_RECORDS_CLEANUP = "E_RECORDS_CLEANUP" as const;

export interface RecordsExportResult {
  ok: boolean;
  zip_path: string;
  entries: string[];
  redacted_files: number;
  error?: string;
  code?: string;
}

export interface RecordsCleanupResult {
  ok: boolean;
  removed: boolean;
  records_dir: string;
  /** 二次清理仍 ok */
  idempotent: true;
  error?: string;
  code?: string;
}

function recordsRootAbs(repoRoot: string): string {
  return path.join(path.resolve(repoRoot), RECORDS_ROOT);
}

function walkFiles(dir: string, base = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push(...walkFiles(full, base));
    else out.push(path.relative(base, full));
  }
  return out;
}

/** 对 JSON 内容做 redactDeep 后写到 staging；其它文件原样拷贝（仍避免 .env 名） */
function stageRedactedRecords(
  srcRoot: string,
  staging: string,
): {
  entries: string[];
  redacted_files: number;
} {
  fs.mkdirSync(staging, { recursive: true });
  const entries = walkFiles(srcRoot);
  let redacted_files = 0;
  for (const rel of entries) {
    const src = path.join(srcRoot, rel);
    const dest = path.join(staging, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const base = path.basename(rel).toLowerCase();
    if (base.endsWith(".json")) {
      try {
        const raw = JSON.parse(fs.readFileSync(src, "utf8")) as unknown;
        const safe = redactDeep(raw).value;
        fs.writeFileSync(dest, JSON.stringify(safe, null, 2), "utf8");
        redacted_files += 1;
        continue;
      } catch {
        // fall through copy
      }
    }
    // 疑似密钥文件名：写入占位，不拷贝明文
    if (
      /\.env/i.test(base) ||
      /secret|credential|token|\.pem$|\.key$/i.test(base)
    ) {
      fs.writeFileSync(
        dest,
        JSON.stringify(
          { note: "[REDACTED]", original_name: rel, placeholder: true },
          null,
          2,
        ),
        "utf8",
      );
      redacted_files += 1;
      continue;
    }
    fs.copyFileSync(src, dest);
  }
  return { entries, redacted_files };
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return ~c >>> 0;
}

function u16le(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n & 0xffff, 0);
  return b;
}

function u32le(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0, 0);
  return b;
}

/**
 * 纯 JS 写 zip（DEFLATE），不调用系统 `zip`。
 * 条目名统一用 POSIX `/`，与 Info-ZIP 习惯一致。
 */
export function createZipBuffer(
  files: ReadonlyArray<{ name: string; data: Buffer }>,
): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name.replace(/\\/g, "/"), "utf8");
    const raw = file.data;
    const compressed = zlib.deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.concat([
      u32le(0x04034b50),
      u16le(20),
      u16le(0),
      u16le(8),
      u16le(0),
      u16le(0),
      u32le(crc),
      u32le(compressed.length),
      u32le(raw.length),
      u16le(name.length),
      u16le(0),
      name,
      compressed,
    ]);
    const central = Buffer.concat([
      u32le(0x02014b50),
      u16le(20),
      u16le(20),
      u16le(0),
      u16le(8),
      u16le(0),
      u16le(0),
      u32le(crc),
      u32le(compressed.length),
      u32le(raw.length),
      u16le(name.length),
      u16le(0),
      u16le(0),
      u16le(0),
      u16le(0),
      u32le(0),
      u32le(offset),
      name,
    ]);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.concat([
    u32le(0x06054b50),
    u16le(0),
    u16le(0),
    u16le(files.length),
    u16le(files.length),
    u32le(centralDir.length),
    u32le(offset),
    u16le(0),
  ]);
  return Buffer.concat([...locals, centralDir, end]);
}

/**
 * 从 createZipBuffer 产物读出条目（测试/自检用；不依赖系统 unzip）。
 */
export function readZipEntries(zipBuf: Buffer): Record<string, Buffer> {
  let eocd = -1;
  for (
    let i = Math.max(0, zipBuf.length - 22 - 65536);
    i <= zipBuf.length - 22;
    i++
  ) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) eocd = i;
  }
  if (eocd < 0) {
    throw new Error("zip: EOCD not found");
  }
  const entryCount = zipBuf.readUInt16LE(eocd + 8);
  let off = zipBuf.readUInt32LE(eocd + 16);
  const out: Record<string, Buffer> = {};
  for (let n = 0; n < entryCount; n++) {
    if (zipBuf.readUInt32LE(off) !== 0x02014b50) {
      throw new Error("zip: bad central directory signature");
    }
    const method = zipBuf.readUInt16LE(off + 10);
    const compSize = zipBuf.readUInt32LE(off + 20);
    const nameLen = zipBuf.readUInt16LE(off + 28);
    const extraLen = zipBuf.readUInt16LE(off + 30);
    const commentLen = zipBuf.readUInt16LE(off + 32);
    const localOff = zipBuf.readUInt32LE(off + 42);
    const name = zipBuf.subarray(off + 46, off + 46 + nameLen).toString("utf8");
    if (zipBuf.readUInt32LE(localOff) !== 0x04034b50) {
      throw new Error(`zip: bad local header for ${name}`);
    }
    const lNameLen = zipBuf.readUInt16LE(localOff + 26);
    const lExtra = zipBuf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtra;
    const compressed = zipBuf.subarray(dataStart, dataStart + compSize);
    const raw =
      method === 0 ? Buffer.from(compressed) : zlib.inflateRawSync(compressed);
    out[name] = raw;
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/**
 * 导出脱敏 zip。默认写到 os.tmpdir()/stagent-records-export-*.zip
 * 纯 JS 打包，不依赖系统 `zip`（Windows / 无 Info-ZIP 环境可导出）。
 */
export function exportRedactedRecordsZip(input: {
  repoRoot: string;
  /** 输出 zip 绝对路径；省略则写临时目录 */
  outPath?: string;
  now?: () => Date;
}): RecordsExportResult {
  const src = recordsRootAbs(input.repoRoot);
  const stamp = (input.now?.() ?? new Date())
    .toISOString()
    .replace(/[:.]/g, "-");
  const outPath =
    input.outPath ?? path.join(os.tmpdir(), `stagent-records-${stamp}.zip`);

  if (!fs.existsSync(src)) {
    return {
      ok: false,
      zip_path: outPath,
      entries: [],
      redacted_files: 0,
      error: "尚无 .stagent/records/ 可导出",
      code: E_RECORDS_EXPORT,
    };
  }

  const staging = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-rec-stage-"));
  try {
    const { entries, redacted_files } = stageRedactedRecords(src, staging);
    if (entries.length === 0) {
      return {
        ok: false,
        zip_path: outPath,
        entries: [],
        redacted_files: 0,
        error: "records 目录为空",
        code: E_RECORDS_EXPORT,
      };
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    if (fs.existsSync(outPath)) fs.rmSync(outPath, { force: true });

    const files = entries.map((rel) => ({
      name: rel.split(path.sep).join("/"),
      data: fs.readFileSync(path.join(staging, rel)),
    }));
    const zipBuf = createZipBuffer(files);
    fs.writeFileSync(outPath, zipBuf);

    return { ok: true, zip_path: outPath, entries, redacted_files };
  } catch (err) {
    return {
      ok: false,
      zip_path: outPath,
      entries: [],
      redacted_files: 0,
      error: err instanceof Error ? err.message : String(err),
      code: E_RECORDS_EXPORT,
    };
  } finally {
    try {
      fs.rmSync(staging, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

/**
 * 单项目彻底清理 `.stagent/records/`（含 baseline 等 records 子树）。
 * 不触碰源码；幂等：目录已不存在仍 ok。
 */
export function cleanupProjectRecords(repoRoot: string): RecordsCleanupResult {
  const records_dir = recordsRootAbs(repoRoot);
  const root = path.resolve(repoRoot);
  // 安全：必须落在 repo/.stagent/records
  const expected = path.join(root, ".stagent", "records");
  if (path.resolve(records_dir) !== path.resolve(expected)) {
    return {
      ok: false,
      removed: false,
      records_dir,
      idempotent: true,
      error: "拒绝清理：路径未落在 .stagent/records",
      code: E_RECORDS_CLEANUP,
    };
  }
  try {
    if (!fs.existsSync(records_dir)) {
      return { ok: true, removed: false, records_dir, idempotent: true };
    }
    fs.rmSync(records_dir, { recursive: true, force: true });
    return { ok: true, removed: true, records_dir, idempotent: true };
  } catch (err) {
    return {
      ok: false,
      removed: false,
      records_dir,
      idempotent: true,
      error: err instanceof Error ? err.message : String(err),
      code: E_RECORDS_CLEANUP,
    };
  }
}
