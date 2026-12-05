/**
 * TASK-H.8：脱敏 zip 无明文密钥；清理幂等且不删源码。
 * TASK-P1.44：产品改纯 JS zip 后，成功路径不再依赖系统 zip/unzip；附负向回归。
 */
import fs from "node:fs";
import { safeRmSync } from "../helpers/tmp";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupProjectRecords,
  createZipBuffer,
  exportRedactedRecordsZip,
  readZipEntries,
} from "../../daemon/pipeline/records-export-cleanup";
import { RECORDS_ROOT } from "../../daemon/guard/audit-manifest";

const tmpDirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-h8-"));
  tmpDirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    try {
      safeRmSync(d);
    } catch {
      /* ignore */
    }
  }
});

describe("TASK-H.8 records export + cleanup", () => {
  it("导出 zip 可解开且抽样无未脱敏密钥样式字段", () => {
    const root = tmp();
    const records = path.join(root, RECORDS_ROOT, "contracts");
    fs.mkdirSync(records, { recursive: true });
    fs.writeFileSync(
      path.join(records, "manifest.json"),
      JSON.stringify({
        api_key: "sk-secret-should-redact",
        token: "Bearer abc.def",
        title: "合同归档",
      }),
      "utf8",
    );
    fs.writeFileSync(path.join(root, "README.md"), "# keep me\n", "utf8");

    const outZip = path.join(root, "out-redacted.zip");
    const result = exportRedactedRecordsZip({
      repoRoot: root,
      outPath: outZip,
    });
    expect(result.ok).toBe(true);
    expect(fs.existsSync(outZip)).toBe(true);
    expect(result.entries.some((e) => e.includes("manifest.json"))).toBe(true);

    const zipBuf = fs.readFileSync(outZip);
    expect(
      zipBuf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])),
    ).toBe(true);
    const entries = readZipEntries(zipBuf);
    const exported = entries["contracts/manifest.json"]?.toString("utf8") ?? "";
    expect(exported).not.toContain("sk-secret-should-redact");
    expect(exported).not.toContain("Bearer abc.def");
    expect(exported).toContain("合同归档");
    // 源码未动
    expect(fs.readFileSync(path.join(root, "README.md"), "utf8")).toContain(
      "keep me",
    );
  });

  it("尚无 records 目录时导出返回 ok:false（不抛）", () => {
    const root = tmp();
    const result = exportRedactedRecordsZip({
      repoRoot: root,
      outPath: path.join(root, "out-redacted.zip"),
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("E_RECORDS_EXPORT");
    expect(String(result.error ?? "")).toMatch(/尚无|\.stagent\/records/i);
  });

  it("records 目录为空时导出返回 ok:false（不抛）", () => {
    const root = tmp();
    fs.mkdirSync(path.join(root, RECORDS_ROOT), { recursive: true });
    const result = exportRedactedRecordsZip({
      repoRoot: root,
      outPath: path.join(root, "out-empty.zip"),
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("E_RECORDS_EXPORT");
    expect(String(result.error ?? "")).toMatch(/空/);
  });

  it("createZipBuffer/readZipEntries 往返：条目名与内容一致（负向：损坏 EOCD 抛错）", () => {
    const buf = createZipBuffer([
      { name: "a/b.txt", data: Buffer.from("hello-zip", "utf8") },
    ]);
    const round = readZipEntries(buf);
    expect(round["a/b.txt"]?.toString("utf8")).toBe("hello-zip");
    const broken = Buffer.from(buf);
    // 抹掉 EOCD 签名
    for (let i = broken.length - 22; i >= 0; i--) {
      if (broken.readUInt32LE(i) === 0x06054b50) {
        broken.writeUInt32LE(0, i);
        break;
      }
    }
    expect(() => readZipEntries(broken)).toThrow(/EOCD/i);
  });

  it("清理后 records 不存在且二次清理幂等；源码保留", () => {
    const root = tmp();
    const records = path.join(root, RECORDS_ROOT);
    fs.mkdirSync(path.join(records, "x"), { recursive: true });
    fs.writeFileSync(path.join(records, "x", "a.json"), '{"a":1}', "utf8");
    fs.writeFileSync(path.join(root, "src.ts"), "export {}\n", "utf8");

    const first = cleanupProjectRecords(root);
    expect(first.ok).toBe(true);
    expect(first.removed).toBe(true);
    expect(fs.existsSync(records)).toBe(false);
    expect(fs.existsSync(path.join(root, "src.ts"))).toBe(true);

    const second = cleanupProjectRecords(root);
    expect(second.ok).toBe(true);
    expect(second.removed).toBe(false);
    expect(second.idempotent).toBe(true);
    expect(fs.existsSync(path.join(root, "src.ts"))).toBe(true);
  });
});
