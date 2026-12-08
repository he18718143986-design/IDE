/**
 * TASK-H.7：主链路回归清单与指纹（供脚本与单测共用）。
 * TASK-P1.62（S1 + B1 + R1）：清单改由共享事实源
 * `daemon/pipeline/mainline-regression.manifest.json` 派生，本文件不再手抄任何节点或测试路径；
 * `scripts/mainline-regression.mjs` 读同一份 JSON。声明（节点 / 指纹）以实跑集为准收窄。
 */
import fs from "node:fs";

/** 共享事实源相对仓库根的路径。 */
export const MAINLINE_MANIFEST_PATH =
  "daemon/pipeline/mainline-regression.manifest.json";

export interface MainlineManifestNode {
  readonly id: string;
  readonly covered_by: readonly string[];
}

export interface MainlineManifest {
  readonly schema_version: number;
  readonly run_files: readonly string[];
  readonly fingerprint: readonly string[];
  readonly nodes: readonly MainlineManifestNode[];
}

/** 实跑集 / 指纹只允许仓库内测试文件路径（防借清单向 vitest 注入参数或越界）。 */
const TEST_PATH_RE = /^tests\/[A-Za-z0-9._/-]+\.test\.tsx?$/;

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

/** 结构解析：形状不对直接抛错（事实源损坏不得静默降级为空清单）。 */
export function parseMainlineManifest(raw: unknown): MainlineManifest {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("mainline manifest: not an object");
  }
  const o = raw as Record<string, unknown>;
  if (o["schema_version"] !== 1) {
    throw new Error("mainline manifest: unsupported schema_version");
  }
  const runFiles = o["run_files"];
  const fingerprint = o["fingerprint"];
  const nodes = o["nodes"];
  if (!isStringArray(runFiles) || !isStringArray(fingerprint)) {
    throw new Error(
      "mainline manifest: run_files / fingerprint must be string[]",
    );
  }
  if (!Array.isArray(nodes)) {
    throw new Error("mainline manifest: nodes must be an array");
  }
  const parsedNodes = nodes.map((n): MainlineManifestNode => {
    if (typeof n !== "object" || n === null) {
      throw new Error("mainline manifest: node must be an object");
    }
    const nn = n as Record<string, unknown>;
    const id = nn["id"];
    const coveredBy = nn["covered_by"];
    if (typeof id !== "string" || !isStringArray(coveredBy)) {
      throw new Error("mainline manifest: node needs id and covered_by[]");
    }
    return Object.freeze({ id, covered_by: Object.freeze([...coveredBy]) });
  });
  return Object.freeze({
    schema_version: 1,
    run_files: Object.freeze([...runFiles]),
    fingerprint: Object.freeze([...fingerprint]),
    nodes: Object.freeze(parsedNodes),
  });
}

/**
 * R1 关系规则（纯函数，返回违例列表；空数组 = 成立）：
 * 1) 声明指纹 ⊆ 实跑集；
 * 2) 每个节点至少一个覆盖文件，且覆盖文件均在实跑集内；
 * 3) 实跑集文件均存在（`exists` 由调用方注入）。
 * 另含卫生约束：路径形态、无重复、实跑集非空、节点含 merged / verify。
 */
export function checkMainlineManifestRelations(
  m: MainlineManifest,
  exists: (rel: string) => boolean,
): string[] {
  const v: string[] = [];
  const run = new Set(m.run_files);
  if (m.run_files.length === 0) v.push("run_files_empty");
  if (run.size !== m.run_files.length) v.push("run_files_duplicate");
  if (new Set(m.fingerprint).size !== m.fingerprint.length) {
    v.push("fingerprint_duplicate");
  }
  for (const rel of [...m.run_files, ...m.fingerprint]) {
    if (!TEST_PATH_RE.test(rel) || rel.split("/").includes("..")) {
      v.push(`bad_path:${rel}`);
    }
  }
  for (const rel of m.fingerprint) {
    if (!run.has(rel)) v.push(`fingerprint_not_run:${rel}`);
  }
  const ids = m.nodes.map((n) => n.id);
  if (new Set(ids).size !== ids.length) v.push("node_duplicate");
  for (const required of ["merged", "verify"]) {
    if (!ids.includes(required)) v.push(`node_missing:${required}`);
  }
  for (const n of m.nodes) {
    if (n.covered_by.length === 0) v.push(`node_uncovered:${n.id}`);
    for (const rel of n.covered_by) {
      if (!run.has(rel)) v.push(`node_cover_not_run:${n.id}:${rel}`);
    }
  }
  for (const rel of m.run_files) {
    if (TEST_PATH_RE.test(rel) && !exists(rel))
      v.push(`run_file_missing:${rel}`);
  }
  return v;
}

function loadMainlineManifest(): MainlineManifest {
  const url = new URL("./mainline-regression.manifest.json", import.meta.url);
  return parseMainlineManifest(JSON.parse(fs.readFileSync(url, "utf8")));
}

/** 已解析的共享事实源（冻结）。 */
export const MAINLINE_MANIFEST: MainlineManifest = loadMainlineManifest();

/** 主链路节点（B1：只保留有实跑覆盖的节点；merged / verify 硬约束保留）。 */
export const MAINLINE_NODES: readonly string[] = Object.freeze(
  MAINLINE_MANIFEST.nodes.map((n) => n.id),
);

export type MainlineNode = (typeof MAINLINE_NODES)[number];

/** 锁死不得静默删除的回归指纹文件（B1：= 实跑集）。 */
export const REGRESSION_FINGERPRINT: readonly string[] =
  MAINLINE_MANIFEST.fingerprint;

/** `scripts/mainline-regression.mjs` 实际 `npx vitest run` 的文件集。 */
export const MAINLINE_RUN_FILES: readonly string[] =
  MAINLINE_MANIFEST.run_files;
