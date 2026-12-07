#!/usr/bin/env node
/**
 * TASK-H.7：主链路回归入口（本地可重复；CI 可挂）。
 * exit 0 = 绿；非 0 = 回归失败。
 * TASK-P1.62（S1 + R1）：节点 / 指纹 / 实跑集全部读共享事实源
 * `daemon/pipeline/mainline-regression.manifest.json`，本文件不手抄任何清单；
 * 事实源损坏或 R1 关系规则不成立（漂移）→ exit 2，不进入实跑。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_REL = "daemon/pipeline/mainline-regression.manifest.json";
const TEST_PATH_RE = /^tests\/[A-Za-z0-9._/-]+\.test\.tsx?$/;

function fail(msg) {
  console.error("[mainline-regression]", msg);
  process.exit(2);
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(path.join(root, MANIFEST_REL), "utf8"));
} catch (e) {
  fail(`manifest unreadable: ${e instanceof Error ? e.message : String(e)}`);
}

const isStrArr = (v) =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
if (
  !manifest ||
  manifest.schema_version !== 1 ||
  !isStrArr(manifest.run_files) ||
  !isStrArr(manifest.fingerprint) ||
  !Array.isArray(manifest.nodes) ||
  !manifest.nodes.every(
    (n) => n && typeof n.id === "string" && isStrArr(n.covered_by),
  )
) {
  fail("manifest malformed");
}

const runFiles = manifest.run_files;
const fingerprint = manifest.fingerprint;
const nodes = manifest.nodes;
const run = new Set(runFiles);
const violations = [];
if (runFiles.length === 0) violations.push("run_files_empty");
if (run.size !== runFiles.length) violations.push("run_files_duplicate");
if (new Set(fingerprint).size !== fingerprint.length) {
  violations.push("fingerprint_duplicate");
}
for (const rel of [...runFiles, ...fingerprint]) {
  if (!TEST_PATH_RE.test(rel) || rel.split("/").includes("..")) {
    violations.push(`bad_path:${rel}`);
  }
}
for (const rel of fingerprint) {
  if (!run.has(rel)) violations.push(`fingerprint_not_run:${rel}`);
}
const ids = nodes.map((n) => n.id);
if (new Set(ids).size !== ids.length) violations.push("node_duplicate");
for (const required of ["merged", "verify"]) {
  if (!ids.includes(required)) violations.push(`node_missing:${required}`);
}
for (const n of nodes) {
  if (n.covered_by.length === 0) violations.push(`node_uncovered:${n.id}`);
  for (const rel of n.covered_by) {
    if (!run.has(rel)) violations.push(`node_cover_not_run:${n.id}:${rel}`);
  }
}
if (violations.length)
  fail(`manifest relation violated: ${violations.join(", ")}`);

const missing = [...new Set([...runFiles, ...fingerprint])].filter(
  (rel) => !fs.existsSync(path.join(root, rel)),
);
if (missing.length) fail(`fingerprint missing: ${missing.join(", ")}`);

console.log("[mainline-regression] nodes:", ids.join(" → "));
const r = spawnSync("npx", ["vitest", "run", ...runFiles], {
  cwd: root,
  stdio: "inherit",
});
if (r.status !== 0) process.exit(r.status ?? 1);
console.log("[mainline-regression] PASS");
