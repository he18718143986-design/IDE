/**
 * TASK-P1.62：主线回归三清单对齐（B1 + S1 + R1）一致性锁。
 *
 * - S1：共享 JSON 事实源 ↔ TS 导出逐项一致；TS / `.mjs` 源码不再手抄测试路径或节点清单；
 * - B1：指纹 = 实跑 6 文件；移出声明的 6 个文件只是不再声明，文件本身仍在；
 *   节点只保留有实跑覆盖者，merged / verify 保留；
 * - R1：声明指纹 ⊆ 实跑集、每节点至少一个实跑文件覆盖、实跑文件均存在——含反例；
 *   `.mjs` 在关系不成立时 exit 2 且不进入实跑。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkMainlineManifestRelations,
  MAINLINE_MANIFEST,
  MAINLINE_MANIFEST_PATH,
  MAINLINE_NODES,
  MAINLINE_RUN_FILES,
  parseMainlineManifest,
  REGRESSION_FINGERPRINT,
  type MainlineManifest,
} from "../../daemon/pipeline/mainline-regression";

const ROOT = process.cwd();
const TS_SRC = "daemon/pipeline/mainline-regression.ts";
const MJS_SRC = "scripts/mainline-regression.mjs";

const RUN_SIX = [
  "tests/unit/task-h7-mainline-regression.test.ts",
  "tests/daemon/porcelain-leading-space.test.ts",
  "tests/unit/task-h5-draft-contract-id.test.ts",
  "tests/unit/task-h6-dirty-guidance.test.ts",
  "tests/unit/task-h8-records-export-cleanup.test.ts",
  "tests/e2e/golden-slice.test.ts",
];

const REMOVED_DECLARATIONS = [
  "tests/unit/task-h1-worker-parse-retry.test.ts",
  "tests/unit/task-h2-terminal-state-closure.test.ts",
  "tests/unit/task-h3-scan-hard-cap.test.ts",
  "tests/unit/task-h4-empty-dir-git-init.test.ts",
  "tests/unit/task-c15b-rework-live-path.test.ts",
  "tests/unit/dispute-gray.test.ts",
];

const exists = (rel: string) => fs.existsSync(path.join(ROOT, rel));

function readManifestJson(): unknown {
  return JSON.parse(
    fs.readFileSync(path.join(ROOT, MAINLINE_MANIFEST_PATH), "utf8"),
  );
}

function variant(patch: Partial<MainlineManifest>): MainlineManifest {
  return { ...MAINLINE_MANIFEST, ...patch };
}

describe("TASK-P1.62 S1 共享 JSON 事实源", () => {
  it("JSON ↔ TS 导出逐项一致（节点 / 指纹 / 实跑集 / 覆盖映射）", () => {
    const parsed = parseMainlineManifest(readManifestJson());
    expect(parsed).toEqual(MAINLINE_MANIFEST);
    expect([...MAINLINE_NODES]).toEqual(parsed.nodes.map((n) => n.id));
    expect([...REGRESSION_FINGERPRINT]).toEqual([...parsed.fingerprint]);
    expect([...MAINLINE_RUN_FILES]).toEqual([...parsed.run_files]);
  });

  it("TS 与 .mjs 源码不再手抄测试路径或节点名，.mjs 读同一份 JSON", () => {
    const ts = fs.readFileSync(path.join(ROOT, TS_SRC), "utf8");
    const mjs = fs.readFileSync(path.join(ROOT, MJS_SRC), "utf8");
    for (const src of [ts, mjs]) {
      expect(src).not.toMatch(/["'`]tests\/[^"'`]*\.test\.tsx?["'`]/);
      for (const id of [
        "open",
        "baseline_dirty",
        "draft_demo",
        "porcelain_trim",
      ]) {
        expect(src).not.toContain(`"${id}"`);
      }
    }
    expect(mjs).toContain(MAINLINE_MANIFEST_PATH);
  });

  it("结构损坏的事实源解析即抛错，不静默降级为空清单", () => {
    expect(() => parseMainlineManifest(null)).toThrow();
    expect(() =>
      parseMainlineManifest({
        schema_version: 2,
        run_files: [],
        fingerprint: [],
        nodes: [],
      }),
    ).toThrow();
    expect(() =>
      parseMainlineManifest({
        schema_version: 1,
        run_files: "x",
        fingerprint: [],
        nodes: [],
      }),
    ).toThrow();
    expect(() =>
      parseMainlineManifest({
        schema_version: 1,
        run_files: [],
        fingerprint: [],
        nodes: [{ id: "verify" }],
      }),
    ).toThrow();
  });
});

describe("TASK-P1.62 B1 以实跑为准收窄声明", () => {
  it("指纹 = 实跑 6 文件（补 h5 / h6 / h8），且实跑集保持原 6 文件", () => {
    expect([...MAINLINE_RUN_FILES]).toEqual(RUN_SIX);
    expect([...REGRESSION_FINGERPRINT].sort()).toEqual([...RUN_SIX].sort());
  });

  it("移出声明的 6 项不在指纹中，但测试文件本身未删除", () => {
    for (const rel of REMOVED_DECLARATIONS) {
      expect(REGRESSION_FINGERPRINT).not.toContain(rel);
      expect(MAINLINE_RUN_FILES).not.toContain(rel);
      expect(exists(rel), rel).toBe(true);
    }
  });

  it("节点只保留有实跑覆盖者：merged / verify 保留且有覆盖；dispute_gray / rework_limit 移出", () => {
    expect(MAINLINE_NODES).toContain("merged");
    expect(MAINLINE_NODES).toContain("verify");
    expect(MAINLINE_NODES).not.toContain("dispute_gray");
    expect(MAINLINE_NODES).not.toContain("rework_limit");
    for (const id of ["merged", "verify"]) {
      const node = MAINLINE_MANIFEST.nodes.find((n) => n.id === id)!;
      expect(node.covered_by.length).toBeGreaterThan(0);
      for (const rel of node.covered_by) {
        expect(MAINLINE_RUN_FILES).toContain(rel);
      }
    }
  });
});

describe("TASK-P1.62 R1 关系规则", () => {
  it("当前事实源满足 R1（声明 ⊆ 实跑、每节点有实跑覆盖、实跑文件均存在）", () => {
    expect(checkMainlineManifestRelations(MAINLINE_MANIFEST, exists)).toEqual(
      [],
    );
  });

  it("反例：声明指纹超出实跑集 → fingerprint_not_run", () => {
    const v = checkMainlineManifestRelations(
      variant({
        fingerprint: [
          ...MAINLINE_MANIFEST.fingerprint,
          REMOVED_DECLARATIONS[0]!,
        ],
      }),
      exists,
    );
    expect(v).toContain(`fingerprint_not_run:${REMOVED_DECLARATIONS[0]}`);
  });

  it("反例：节点无覆盖 / 覆盖文件不在实跑集 → node_uncovered / node_cover_not_run", () => {
    const v = checkMainlineManifestRelations(
      variant({
        nodes: [
          ...MAINLINE_MANIFEST.nodes,
          { id: "dispute_gray", covered_by: [] },
          {
            id: "rework_limit",
            covered_by: ["tests/unit/task-c15b-rework-live-path.test.ts"],
          },
        ],
      }),
      exists,
    );
    expect(v).toContain("node_uncovered:dispute_gray");
    expect(v).toContain(
      "node_cover_not_run:rework_limit:tests/unit/task-c15b-rework-live-path.test.ts",
    );
  });

  it("反例：实跑文件不存在 / 缩掉 merged·verify 覆盖 / 借清单注入参数 → 判失败", () => {
    const ghost = "tests/unit/p1-62-ghost.test.ts";
    expect(
      checkMainlineManifestRelations(
        variant({ run_files: [...MAINLINE_MANIFEST.run_files, ghost] }),
        exists,
      ),
    ).toContain(`run_file_missing:${ghost}`);
    expect(
      checkMainlineManifestRelations(
        variant({
          nodes: MAINLINE_MANIFEST.nodes.filter((n) => n.id !== "merged"),
        }),
        exists,
      ),
    ).toContain("node_missing:merged");
    expect(
      checkMainlineManifestRelations(
        variant({
          run_files: [...MAINLINE_MANIFEST.run_files, "--passWithNoTests"],
        }),
        exists,
      ),
    ).toContain("bad_path:--passWithNoTests");
    expect(
      checkMainlineManifestRelations(
        variant({ run_files: [], fingerprint: [] }),
        exists,
      ),
    ).toEqual(expect.arrayContaining(["run_files_empty"]));
  });
});

describe("TASK-P1.62 R1：.mjs 入口漂移即 fail（exit 2，不进入实跑）", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0))
      fs.rmSync(d, { recursive: true, force: true });
  });

  function runMjsWith(manifest: unknown): {
    status: number | null;
    stderr: string;
  } {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p162-"));
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(dir, "daemon", "pipeline"), { recursive: true });
    fs.copyFileSync(path.join(ROOT, MJS_SRC), path.join(dir, MJS_SRC));
    fs.writeFileSync(
      path.join(dir, MAINLINE_MANIFEST_PATH),
      typeof manifest === "string" ? manifest : JSON.stringify(manifest),
    );
    for (const rel of MAINLINE_MANIFEST.run_files) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), "// placeholder\n");
    }
    const r = spawnSync(process.execPath, [path.join(dir, MJS_SRC)], {
      cwd: dir,
      encoding: "utf8",
      timeout: 20_000,
    });
    return { status: r.status, stderr: r.stderr };
  }

  const base = readManifestJson() as Record<string, unknown>;

  it("声明超出实跑 → exit 2 manifest relation violated", () => {
    const r = runMjsWith({
      ...base,
      fingerprint: [...MAINLINE_MANIFEST.fingerprint, REMOVED_DECLARATIONS[0]],
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("fingerprint_not_run");
  });

  it("节点无实跑覆盖 / 缺 verify → exit 2", () => {
    const r1 = runMjsWith({
      ...base,
      nodes: [
        ...MAINLINE_MANIFEST.nodes,
        { id: "dispute_gray", covered_by: [] },
      ],
    });
    expect(r1.status).toBe(2);
    expect(r1.stderr).toContain("node_uncovered:dispute_gray");
    const r2 = runMjsWith({
      ...base,
      nodes: MAINLINE_MANIFEST.nodes.filter((n) => n.id !== "verify"),
    });
    expect(r2.status).toBe(2);
    expect(r2.stderr).toContain("node_missing:verify");
  });

  it("事实源损坏 / 实跑文件缺失 → exit 2", () => {
    expect(runMjsWith("{not json").status).toBe(2);
    const r = runMjsWith({
      ...base,
      run_files: [
        ...MAINLINE_MANIFEST.run_files,
        "tests/unit/p1-62-ghost.test.ts",
      ],
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("missing");
  });
});
