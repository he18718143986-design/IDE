/**
 * TASK-P1.59：Baseline Gate 真实检查层第二批——回滚三项 + 主线回归登记。
 *
 * - 回滚三项 R-γ + R-β：候选 diff ∩ 发布面为空 → 不适用（NA-RB-1）；读不到 → BLOCKED；
 *   命中 → 须以 `npx vitest run <登记回归文件>` 跑过且通过；门禁时刻不读取 / 不伪造发布记录；
 * - 主线回归 M-α：base 或 candidate 同时含两标识文件才适用（NA-ML-1）；须真跑
 *   `node scripts/mainline-regression.mjs` / `npm run test:mainline`；入口改动 → 失败；
 *   不依赖三清单对齐（alignment: pending）；
 * - 本文件同时是 manual / no-live 两项登记的回滚回归文件（真实 ReleaseManager + 桩适配器，
 *   覆盖 `rollback()` 与 E_RELEASE_NO_PREVIOUS）。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockContainerHost } from "../helpers/a2-mock-execution";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BASELINE_MAINLINE_ENTRY,
  BASELINE_MAINLINE_MARKER_PATHS,
  BASELINE_MAINLINE_NA_RULE_ID,
  BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS,
  BASELINE_ROLLBACK_NA_RULE_ID,
  BASELINE_ROLLBACK_REGRESSION_FILES,
  NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES,
  REAL_CHECK_BASELINE_GATE_ALIASES,
  REQUIRED_BASELINE_GATES,
  baselineGateCommand,
  evaluateBaselineRealChecks,
  formatBaselineRealCheckOutput,
  isReleaseSurfacePath,
  runBaselineGateBody,
  type BaselineRealCheckFacts,
  type BaselineRealCheckReport,
  type BaselineRealCheckSubprocessResult,
} from "../../daemon/guard/baseline-gates";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  ContractOrchestrator,
  readMainlineMarkersFact,
} from "../../daemon/pipeline/orchestrator";
import { ReleaseManager } from "../../daemon/release/release-manager";
import type {
  ReleaseTargetAdapter,
  StepResult,
} from "../../daemon/release/target-adapter";
import { ReleaseInvariantError } from "../../src/lib/release/release";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
  type VerificationCommand,
} from "../../src/lib/contract.schema";
import {
  MemoryVaultBackend,
  createVault,
  setActiveVault,
} from "../../daemon/vault";
import { git } from "../helpers/git";
import { safeRmSync } from "../helpers/tmp";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const BASE = "89abcdef0123456789abcdef0123456789abcdef";
const ROLLBACK = [
  "baseline-rollback-auto",
  "baseline-rollback-manual",
  "baseline-rollback-no-live",
] as const;
const MAINLINE = "baseline-path-mainline-regression";
const AUTO_FILE = "tests/integration/release-local-process.test.ts";
const SELF_FILE = "tests/daemon/p1-59-baseline-real-check-batch2.test.ts";

function baselineResults(): BaselineRealCheckSubprocessResult[] {
  return REQUIRED_BASELINE_GATES.map((g) => ({
    alias: g.alias,
    exitCode: 0,
    passed: true,
  }));
}

function vitestRun(
  alias: string,
  files: string[],
  ok = true,
): BaselineRealCheckSubprocessResult {
  return {
    alias,
    exitCode: ok ? 0 : 1,
    passed: ok,
    executable: "npx",
    args: ["vitest", "run", ...files],
  };
}

const MAINLINE_NODE: BaselineRealCheckSubprocessResult = {
  alias: "mainline",
  exitCode: 0,
  passed: true,
  executable: "node",
  args: ["scripts/mainline-regression.mjs"],
};

/**
 * TASK-P1.63（夹具补保险库事实）：凭据项事实三档——只含布尔 / 计数 / 后端类型。
 * - `hydrated`：活跃内存库、1 个固定样本、扫描干净（默认，凭据项 GATE_PASSED）；
 * - `zero`：活跃内存库、零秘密（GATE_PASSED，secrets_considered=0）；
 * - `none`：无活跃库（BLOCKED no_active_vault）；
 * - `unhydrated`：名称计数 > 0 但缓存为空（BLOCKED vault_not_hydrated）。
 */
type VaultFixtureState = "hydrated" | "zero" | "none" | "unhydrated";

function vaultFacts(
  state: VaultFixtureState = "hydrated",
): NonNullable<BaselineRealCheckFacts["credentials"]> {
  switch (state) {
    case "none":
      return {
        vaultActive: false,
        backendKind: "none",
        namesCount: 0,
        cachedCount: 0,
        scan: null,
      };
    case "zero":
      return {
        vaultActive: true,
        backendKind: "memory",
        namesCount: 0,
        cachedCount: 0,
        scan: null,
      };
    case "unhydrated":
      return {
        vaultActive: true,
        backendKind: "memory",
        namesCount: 1,
        cachedCount: 0,
        scan: null,
      };
    case "hydrated":
      return {
        vaultActive: true,
        backendKind: "memory",
        namesCount: 1,
        cachedCount: 1,
        scan: {
          contractTextFields: 1,
          contractTextHits: 0,
          commandOutputStreams: 2,
          commandOutputHits: 0,
        },
      };
  }
}

/** 固定样本（不是真实凭据）；只装进测试用内存库。 */
const FIXTURE_VAULT_NAME = "STAGENT_FIXTURE_SAMPLE";
const FIXTURE_VAULT_VALUE = "fixture-sample-not-a-real-key";

/** 测试用内存库装载（四种状态）；afterEach 须 `setActiveVault(null)` 复原。 */
async function installMemoryVault(state: VaultFixtureState): Promise<void> {
  if (state === "none") {
    setActiveVault(null);
    return;
  }
  const backend = new MemoryVaultBackend();
  const vault = await createVault({ repoRoot: os.tmpdir(), backend });
  if (state === "hydrated") {
    await vault.setSecret(FIXTURE_VAULT_NAME, FIXTURE_VAULT_VALUE);
  } else if (state === "unhydrated") {
    // 直写后端、不经门面：名称计数 > 0 而进程内缓存为空
    await backend.set(FIXTURE_VAULT_NAME, FIXTURE_VAULT_VALUE);
  }
  setActiveVault(vault);
}

function facts(
  overrides: Partial<BaselineRealCheckFacts> = {},
): BaselineRealCheckFacts {
  return {
    writableScope: {
      prePassed: true,
      postPassed: true,
      gatewayViolation: false,
    },
    testIntegrity: {
      failureCode: undefined,
      baselineRerunTriggered: false,
      baselineRerunPassed: true,
    },
    subprocessResults: [
      { alias: "verify", exitCode: 0, passed: true },
      ...baselineResults(),
    ],
    knowledge: { commandAliases: [], modulesYaml: "absent", candidateSha: SHA },
    candidateDiff: { paths: ["src/a.ts"], baseSha: BASE },
    mainline: { markers: "absent" },
    // TASK-P1.63 夹具补保险库事实：活跃内存库、扫描干净
    credentials: vaultFacts("hydrated"),
    ...overrides,
  };
}

function pick(f: BaselineRealCheckFacts, alias: string) {
  const report = evaluateBaselineRealChecks(f);
  const found = report.items.find((i) => i.alias === alias);
  if (!found) throw new Error(`missing ${alias}`);
  return { report, item: found };
}

describe("TASK-P1.59 P159-P3：第二批登记切换（⊇，不精确计数）", () => {
  it("回滚三项与主线回归已登记且在「不适用」白名单；九项自检登记不变", () => {
    expect([...REAL_CHECK_BASELINE_GATE_ALIASES]).toEqual(
      expect.arrayContaining([...ROLLBACK, MAINLINE]),
    );
    expect([...NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES]).toEqual(
      expect.arrayContaining([...ROLLBACK, MAINLINE]),
    );
    // TASK-P1.63：P-496「凭据项未登记」守护点同步改写为已登记（9/9），且仍不在「不适用」白名单
    expect(REAL_CHECK_BASELINE_GATE_ALIASES).toContain(
      "baseline-safety-secrets",
    );
    expect(NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES).not.toContain(
      "baseline-safety-secrets",
    );
    expect(REQUIRED_BASELINE_GATES).toHaveLength(9);
  });

  it("CLI 子进程 --layer real 对第二批同样一律 BLOCKED", () => {
    for (const alias of [...ROLLBACK, MAINLINE]) {
      const res = runBaselineGateBody(alias, { layer: "real" });
      expect(res.verdict).toBe("BLOCKED");
      expect(res.validates_current_contract).toBe(false);
    }
  });

  it("各回滚项均登记了回滚回归文件：auto → release-local-process，manual / no-live → 本文件", () => {
    expect(
      BASELINE_ROLLBACK_REGRESSION_FILES["baseline-rollback-auto"],
    ).toEqual([AUTO_FILE]);
    expect(
      BASELINE_ROLLBACK_REGRESSION_FILES["baseline-rollback-manual"],
    ).toEqual([SELF_FILE]);
    expect(
      BASELINE_ROLLBACK_REGRESSION_FILES["baseline-rollback-no-live"],
    ).toEqual([SELF_FILE]);
    for (const file of [AUTO_FILE, SELF_FILE]) {
      expect(fs.existsSync(path.resolve(__dirname, "../..", file))).toBe(true);
    }
  });
});

describe("TASK-P1.59 回滚三项 R-γ（改动面决定是否适用）", () => {
  it("发布面匹配：daemon/release/**、src/lib/release/**、.stagent/release-targets.json；前缀相近路径不命中", () => {
    expect(isReleaseSurfacePath("daemon/release/release-manager.ts")).toBe(
      true,
    );
    expect(isReleaseSurfacePath("src/lib/release/release.ts")).toBe(true);
    expect(isReleaseSurfacePath("./src/lib/release/x/y.ts")).toBe(true);
    expect(isReleaseSurfacePath(".stagent/release-targets.json")).toBe(true);
    expect(isReleaseSurfacePath("daemon/release-notes/a.ts")).toBe(false);
    expect(isReleaseSurfacePath("src/lib/releases.ts")).toBe(false);
    expect(isReleaseSurfacePath("daemon/pipeline/merger.ts")).toBe(false);
  });

  it("未触及发布面 → 三项 GATE_NOT_APPLICABLE（NA-RB-1），带可重算输入，不抬升 validates_current_contract，报告仍 ok", () => {
    for (const alias of ROLLBACK) {
      const { item, report } = pick(facts(), alias);
      expect(item.verdict).toBe("GATE_NOT_APPLICABLE");
      expect(item.na_rule_id).toBe(BASELINE_ROLLBACK_NA_RULE_ID);
      expect(item.validates_current_contract).toBe(false);
      expect(item.basis).toEqual({ hits: 0, n: 1, base: BASE });
      expect(report.ok).toBe(true);
    }
  });

  it("diff 读不到 → BLOCKED（不得降级为不适用或通过）", () => {
    for (const alias of ROLLBACK) {
      const { item, report } = pick(
        facts({ candidateDiff: { paths: null, baseSha: "unknown" } }),
        alias,
      );
      expect(item.verdict).toBe("BLOCKED");
      expect(item.reason).toBe("diff_unreadable");
      expect(report.ok).toBe(false);
    }
  });

  it("反例：触及发布面却未跑回滚回归 → GATE_FAILED rollback_regression_not_run（不得判不适用）", () => {
    for (const p of [
      "daemon/release/release-manager.ts",
      "src/lib/release/release.ts",
      ".stagent/release-targets.json",
    ]) {
      for (const alias of ROLLBACK) {
        const { item, report } = pick(
          facts({ candidateDiff: { paths: [p], baseSha: BASE } }),
          alias,
        );
        expect(item.verdict).toBe("GATE_FAILED");
        expect(item.reason).toBe("rollback_regression_not_run");
        expect(report.ok).toBe(false);
      }
    }
  });
});

describe("TASK-P1.59 回滚三项 R-β（回滚机制回归须真跑过）", () => {
  const touched = {
    paths: ["daemon/release/release-manager.ts"],
    baseSha: BASE,
  };

  it("登记回归文件以 npx vitest run 跑过且通过 → 三项 GATE_PASSED，basis.rec 如实为 none_at_gate", () => {
    const f = facts({
      candidateDiff: touched,
      subprocessResults: [
        vitestRun("rb-regression", [AUTO_FILE, SELF_FILE]),
        ...baselineResults(),
      ],
    });
    for (const alias of ROLLBACK) {
      const { item } = pick(f, alias);
      expect(item.verdict).toBe("GATE_PASSED");
      expect(item.validates_current_contract).toBe(true);
      expect(item.basis["rec"]).toBe("none_at_gate");
      expect(item.basis["runs"]).toBe(1);
    }
  });

  it("各项只认自己登记的文件：只跑 auto 回归 → manual / no-live 仍未跑", () => {
    const f = facts({
      candidateDiff: touched,
      subprocessResults: [vitestRun("auto", [AUTO_FILE]), ...baselineResults()],
    });
    expect(pick(f, "baseline-rollback-auto").item.verdict).toBe("GATE_PASSED");
    for (const alias of [
      "baseline-rollback-manual",
      "baseline-rollback-no-live",
    ]) {
      expect(pick(f, alias).item.reason).toBe("rollback_regression_not_run");
    }
  });

  it("回归跑了但失败 → GATE_FAILED rollback_regression_failed", () => {
    const f = facts({
      candidateDiff: touched,
      subprocessResults: [
        vitestRun("rb", [AUTO_FILE, SELF_FILE], false),
        ...baselineResults(),
      ],
    });
    for (const alias of ROLLBACK) {
      expect(pick(f, alias).item.reason).toBe("rollback_regression_failed");
    }
  });

  it("反例：形状不符不算跑过（别名冒充 / 非 vitest run / 跑了别的文件 / 缺形状）", () => {
    const fakes: BaselineRealCheckSubprocessResult[] = [
      { alias: AUTO_FILE, exitCode: 0, passed: true },
      {
        alias: "x",
        exitCode: 0,
        passed: true,
        executable: "npx",
        args: ["vitest", AUTO_FILE],
      },
      {
        alias: "y",
        exitCode: 0,
        passed: true,
        executable: "node",
        args: ["vitest", "run", AUTO_FILE],
      },
      vitestRun("z", ["tests/unit/other.test.ts"]),
    ];
    const f = facts({
      candidateDiff: touched,
      subprocessResults: [...fakes, ...baselineResults()],
    });
    for (const alias of ROLLBACK) {
      expect(pick(f, alias).item.reason).toBe("rollback_regression_not_run");
    }
  });

  it("反例：登记回归文件本身出现在 diff 中 → GATE_FAILED rollback_regression_modified（防改回归自证）", () => {
    const f = facts({
      candidateDiff: {
        paths: ["daemon/release/release-manager.ts", AUTO_FILE],
        baseSha: BASE,
      },
      subprocessResults: [
        vitestRun("rb", [AUTO_FILE, SELF_FILE]),
        ...baselineResults(),
      ],
    });
    const { item, report } = pick(f, "baseline-rollback-auto");
    expect(item.verdict).toBe("GATE_FAILED");
    expect(item.reason).toBe("rollback_regression_modified");
    expect(report.ok).toBe(false);
  });
});

describe("TASK-P1.59 主线回归 M-α", () => {
  it("非 Stagent 仓 → GATE_NOT_APPLICABLE（NA-ML-1），alignment: pending，报告仍 ok", () => {
    const { item, report } = pick(facts(), MAINLINE);
    expect(item.verdict).toBe("GATE_NOT_APPLICABLE");
    expect(item.na_rule_id).toBe(BASELINE_MAINLINE_NA_RULE_ID);
    expect(item.validates_current_contract).toBe(false);
    expect(item.basis).toEqual({ markers: "absent", alignment: "aligned" });
    expect(report.ok).toBe(true);
  });

  it("标识读不到 → BLOCKED；Stagent 仓但 diff 读不到 → BLOCKED", () => {
    expect(
      pick(facts({ mainline: { markers: "unreadable" } }), MAINLINE).item
        .reason,
    ).toBe("mainline_markers_unreadable");
    const { item } = pick(
      facts({
        mainline: { markers: "present" },
        candidateDiff: { paths: null, baseSha: "unknown" },
        subprocessResults: [MAINLINE_NODE, ...baselineResults()],
      }),
      MAINLINE,
    );
    expect(item.verdict).toBe("BLOCKED");
    expect(item.reason).toBe("diff_unreadable");
  });

  it("反例：Stagent 仓未跑主线回归 → GATE_FAILED mainline_regression_not_run", () => {
    const { item, report } = pick(
      facts({ mainline: { markers: "present" } }),
      MAINLINE,
    );
    expect(item.verdict).toBe("GATE_FAILED");
    expect(item.reason).toBe("mainline_regression_not_run");
    expect(report.ok).toBe(false);
  });

  it("node 形态 / npm run test:mainline 形态跑过且通过 → GATE_PASSED，basis 标 alignment: pending", () => {
    const npm: BaselineRealCheckSubprocessResult = {
      alias: "m",
      exitCode: 0,
      passed: true,
      executable: "npm",
      args: ["run", "test:mainline"],
    };
    for (const run of [MAINLINE_NODE, npm]) {
      const { item } = pick(
        facts({
          mainline: { markers: "present" },
          subprocessResults: [run, ...baselineResults()],
        }),
        MAINLINE,
      );
      expect(item.verdict).toBe("GATE_PASSED");
      expect(item.validates_current_contract).toBe(true);
      expect(item.basis["alignment"]).toBe("aligned");
    }
  });

  it("跑了但失败 → GATE_FAILED；形状不符（多参数 / 别名冒充）不算跑过", () => {
    expect(
      pick(
        facts({
          mainline: { markers: "present" },
          subprocessResults: [
            { ...MAINLINE_NODE, exitCode: 1, passed: false },
            ...baselineResults(),
          ],
        }),
        MAINLINE,
      ).item.reason,
    ).toBe("mainline_regression_failed");
    expect(
      pick(
        facts({
          mainline: { markers: "present" },
          subprocessResults: [
            { ...MAINLINE_NODE, args: [BASELINE_MAINLINE_ENTRY, "--skip"] },
            { alias: "test:mainline", exitCode: 0, passed: true },
            ...baselineResults(),
          ],
        }),
        MAINLINE,
      ).item.reason,
    ).toBe("mainline_regression_not_run");
  });

  it("反例：改了入口 .mjs，或 npm 形态下改了 package.json → GATE_FAILED mainline_entry_modified", () => {
    expect(
      pick(
        facts({
          mainline: { markers: "present" },
          candidateDiff: { paths: [BASELINE_MAINLINE_ENTRY], baseSha: BASE },
          subprocessResults: [MAINLINE_NODE, ...baselineResults()],
        }),
        MAINLINE,
      ).item.reason,
    ).toBe("mainline_entry_modified");
    const npm: BaselineRealCheckSubprocessResult = {
      alias: "m",
      exitCode: 0,
      passed: true,
      executable: "npm",
      args: ["run", "test:mainline"],
    };
    expect(
      pick(
        facts({
          mainline: { markers: "present" },
          candidateDiff: { paths: ["package.json"], baseSha: BASE },
          subprocessResults: [npm, ...baselineResults()],
        }),
        MAINLINE,
      ).item.reason,
    ).toBe("mainline_entry_modified");
    // node 形态不读 package.json，改 package.json 不影响
    expect(
      pick(
        facts({
          mainline: { markers: "present" },
          candidateDiff: { paths: ["package.json"], baseSha: BASE },
          subprocessResults: [MAINLINE_NODE, ...baselineResults()],
        }),
        MAINLINE,
      ).item.verdict,
    ).toBe("GATE_PASSED");
  });

  it("反例（P1.62）：改了共享 JSON 事实源（缩小实跑集）→ node / npm 两形态均 GATE_FAILED mainline_entry_modified", () => {
    const manifest = "daemon/pipeline/mainline-regression.manifest.json";
    const npm: BaselineRealCheckSubprocessResult = {
      alias: "m",
      exitCode: 0,
      passed: true,
      executable: "npm",
      args: ["run", "test:mainline"],
    };
    for (const run of [MAINLINE_NODE, npm]) {
      const { item, report } = pick(
        facts({
          mainline: { markers: "present" },
          candidateDiff: { paths: ["src/a.ts", manifest], baseSha: BASE },
          subprocessResults: [run, ...baselineResults()],
        }),
        MAINLINE,
      );
      expect(item.verdict).toBe("GATE_FAILED");
      expect(item.reason).toBe("mainline_entry_modified");
      expect(report.ok).toBe(false);
    }
  });
});

describe("TASK-P1.59 O4：合成条目仍紧凑，超长先丢通过项 basis", () => {
  it("第二批合并后单行 JSON ≤ 上限，含第二批项", () => {
    const out = formatBaselineRealCheckOutput(
      evaluateBaselineRealChecks(facts()),
    );
    expect(out).not.toContain("\n");
    expect(out.length).toBeLessThanOrEqual(
      BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS,
    );
    const parsed = JSON.parse(out) as {
      subprocess: boolean;
      items: Array<{ id: string }>;
    };
    expect(parsed.subprocess).toBe(false);
    const ids = parsed.items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining([...ROLLBACK, MAINLINE]));
  });

  it("超长时先丢 GATE_PASSED 项 basis，保留不适用 / 失败项 basis", () => {
    const report: BaselineRealCheckReport = {
      ok: false,
      items: [
        {
          alias: "baseline-path-exit-codes",
          verdict: "GATE_PASSED",
          validates_current_contract: true,
          basis: {
            mismatch: Array.from({ length: 200 }, (_, i) => `alias-${i}`),
          },
        },
        {
          alias: "baseline-rollback-auto",
          verdict: "GATE_NOT_APPLICABLE",
          na_rule_id: BASELINE_ROLLBACK_NA_RULE_ID,
          validates_current_contract: false,
          basis: { hits: 0, n: 1, base: BASE },
        },
        {
          alias: MAINLINE,
          verdict: "GATE_FAILED",
          reason: "mainline_regression_not_run",
          validates_current_contract: false,
          basis: { markers: "present", alignment: "aligned" },
        },
      ],
      counts: {
        registered: 3,
        total: 9,
        real_passed: 1,
        not_applicable: 1,
        failed: 1,
      },
    };
    const out = formatBaselineRealCheckOutput(report);
    expect(out.length).toBeLessThanOrEqual(
      BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS,
    );
    const parsed = JSON.parse(out) as {
      items: Array<{ id: string; b?: Record<string, unknown> }>;
    };
    expect(parsed.items[0]!.b).toBeUndefined();
    expect(parsed.items[1]!.b).toEqual({ hits: 0, n: 1, base: BASE });
    expect(parsed.items[2]!.b).toEqual({
      markers: "present",
      alignment: "aligned",
    });
  });
});

describe("TASK-P1.59 readMainlineMarkersFact（可凭 base / task SHA 重算）", () => {
  let repo: string;
  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p159-ml-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.writeFileSync(path.join(repo, "a.txt"), "a\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
  });
  afterEach(() => safeRmSync(repo));
  const head = () => git(repo, ["rev-parse", "HEAD"]).trim();
  const writeMarkers = (which: readonly string[]) => {
    for (const rel of which) {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), "// marker\n");
    }
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "markers"]);
  };

  it("两提交都无 → absent；只有一个标识 → absent（须同时存在）", () => {
    const base = head();
    expect(readMainlineMarkersFact(repo, base, base)).toBe("absent");
    writeMarkers([BASELINE_MAINLINE_MARKER_PATHS[0]!]);
    expect(readMainlineMarkersFact(repo, base, head())).toBe("absent");
  });

  it("candidate 同时含两标识 → present；base 含而 candidate 删掉（逃逸）→ 仍 present", () => {
    const base0 = head();
    writeMarkers(BASELINE_MAINLINE_MARKER_PATHS);
    const withMarkers = head();
    expect(readMainlineMarkersFact(repo, base0, withMarkers)).toBe("present");
    git(repo, ["rm", "-q", ...BASELINE_MAINLINE_MARKER_PATHS]);
    git(repo, ["commit", "-q", "-m", "drop"]);
    expect(readMainlineMarkersFact(repo, withMarkers, head())).toBe("present");
  });

  it("SHA 非法或读不到且无 present → unreadable", () => {
    expect(readMainlineMarkersFact(repo, "unknown", head())).toBe("unreadable");
    expect(readMainlineMarkersFact(repo, "deadbeefdeadbeef", head())).toBe(
      "unreadable",
    );
  });
});

/* ------------------------------------------------------------------ */
/* manual / no-live 回滚回归（R-β 登记文件）：真实 ReleaseManager + 桩适配器 */
/* ------------------------------------------------------------------ */

function stamp(argv: string[], ok: boolean): StepResult {
  const t = new Date().toISOString();
  return {
    ok,
    exit_code: ok ? 0 : 1,
    argv,
    log_tail: ok ? "ok" : "boom",
    started_at: t,
    ended_at: t,
  };
}

function stubAdapter(
  health: () => boolean,
): ReleaseTargetAdapter & { deploys: string[] } {
  const deploys: string[] = [];
  return {
    kind: "local_process",
    deploys,
    build: async () => stamp(["build"], true),
    deploy: async (ctx) => {
      deploys.push(ctx.release.release_id);
      return stamp(["deploy"], true);
    },
    health: async () => stamp(["health"], health()),
    stop: async () => stamp(["stop"], true),
  };
}

describe("TASK-P1.59 回滚回归：手动回滚 / 无 LIVE 不得假装成功（release-manager.ts rollback() L1005）", () => {
  let repo = "";
  const commit = (file: string, body: string, msg: string) => {
    fs.writeFileSync(path.join(repo, file), body);
    git(repo, ["add", "."]);
    git(repo, [
      "-c",
      "user.email=t@t",
      "-c",
      "user.name=t",
      "commit",
      "-q",
      "-m",
      msg,
    ]);
    return git(repo, ["rev-parse", "HEAD"]).trim();
  };
  const manager = (health: () => boolean = () => true) => {
    const adapter = stubAdapter(health);
    return {
      adapter,
      mgr: new ReleaseManager({
        repoRoot: repo,
        adapters: { local_process: adapter },
        isCommitOnProtectedBranch: () => true,
        healthAttempts: 1,
        healthIntervalMs: 1,
      }),
    };
  };

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p159-rb-"));
    git(repo, ["init", "-q", "-b", "main"]);
    fs.mkdirSync(path.join(repo, ".stagent"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, ".stagent/release-targets.json"),
      JSON.stringify({
        targets: [
          {
            target_id: "local",
            kind: "local_process",
            port: 4301,
            health_path: "/",
          },
        ],
      }) + "\n",
    );
  });
  afterEach(() => {
    if (repo) safeRmSync(repo);
  });

  it("manual：v1 LIVE → v2 LIVE 后手动回滚 v2 = 以 v1 的 commit_sha 新建一次发布并 LIVE", async () => {
    const sha1 = commit(
      "a.txt",
      "v1\n",
      "v1\n\nStagent-Contract-ID: ctr-p159-1",
    );
    const { mgr } = manager();
    const r1 = await mgr.run(
      (await mgr.createDraft({ target_id: "local", commit_sha: sha1 }))
        .release_id,
    );
    expect(r1.state).toBe("LIVE");
    const sha2 = commit(
      "a.txt",
      "v2\n",
      "v2\n\nStagent-Contract-ID: ctr-p159-2",
    );
    const d2 = await mgr.createDraft({ target_id: "local", commit_sha: sha2 });
    expect(d2.previous_live_release_id).toBe(r1.release_id);
    const r2 = await mgr.run(d2.release_id);
    expect(r2.state).toBe("LIVE");

    const rolled = await mgr.rollback(r2.release_id);
    expect(rolled.release_id).not.toBe(r1.release_id);
    expect(rolled.release_id).not.toBe(r2.release_id);
    expect(rolled.commit_sha).toBe(sha1);
    expect(rolled.state).toBe("LIVE");
  });

  it("no-live：只有一个 LIVE（无上一 LIVE）时手动回滚 → E_RELEASE_NO_PREVIOUS，且不新建任何发布", async () => {
    const sha1 = commit("a.txt", "v1\n", "v1");
    const { mgr } = manager();
    const r1 = await mgr.run(
      (await mgr.createDraft({ target_id: "local", commit_sha: sha1 }))
        .release_id,
    );
    expect(r1.state).toBe("LIVE");
    const before = fs.readdirSync(path.join(repo, ".stagent/releases")).sort();
    let caught: unknown;
    try {
      await mgr.rollback(r1.release_id);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ReleaseInvariantError);
    expect((caught as ReleaseInvariantError).code).toBe(
      "E_RELEASE_NO_PREVIOUS",
    );
    expect(fs.readdirSync(path.join(repo, ".stagent/releases")).sort()).toEqual(
      before,
    );
    expect(mgr.get(r1.release_id)?.state).toBe("LIVE");
  });

  it("no-live：首发即探活失败（FAILED、无上一 LIVE）→ 手动回滚同样 E_RELEASE_NO_PREVIOUS", async () => {
    const sha1 = commit("a.txt", "v1\n", "v1");
    const { mgr } = manager(() => false);
    const failed = await mgr.run(
      (await mgr.createDraft({ target_id: "local", commit_sha: sha1 }))
        .release_id,
    );
    expect(failed.state).toBe("FAILED");
    expect(failed.previous_live_release_id).toBeNull();
    await expect(mgr.rollback(failed.release_id)).rejects.toMatchObject({
      code: "E_RELEASE_NO_PREVIOUS",
    });
  });
});

/* ------------------------------------------------------------------ */
/* 合同执行集成（orchestrator 聚合阶段）                                */
/* ------------------------------------------------------------------ */

function pendingContract(
  title: string,
  commands: VerificationCommand[],
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "TASK-P1.59 batch2 integration",
    acceptanceCriteria: ["batch2"],
    writablePaths: ["src/**"],
    workerSpec: { control_mode: "SANDBOX_ENFORCED" },
    commands,
  });
  return softwareContractSchema.parse({
    ...draft,
    lifecycle_state: "PENDING_APPROVAL",
    approval: { status: "PENDING_REVIEW" },
  });
}

const VERIFY: VerificationCommand = {
  alias: "verify",
  executable: "node",
  args: ["-e", "process.exit(0)"],
  expected_exit_code: 0,
  timeout_seconds: 30,
};

const MAINLINE_CMD: VerificationCommand = {
  alias: "mainline",
  executable: "node",
  args: [BASELINE_MAINLINE_ENTRY],
  expected_exit_code: 0,
  timeout_seconds: 60,
};

describe("TASK-P1.59 合同执行集成", () => {
  let repo = "";
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;

  function initRepo(stagentRepo: boolean) {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p159-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    if (stagentRepo) {
      for (const rel of BASELINE_MAINLINE_MARKER_PATHS) {
        fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
        fs.writeFileSync(
          path.join(repo, rel),
          rel.endsWith(".mjs") ? "process.exit(0);\n" : "export {};\n",
        );
      }
    }
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
    store = new ContractStore(repo);
    const containerHost = createMockContainerHost();
    orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost,
      verificationContainerHost: containerHost,
    });
  }

  // TASK-P1.63：凭据项登记后须有活跃库事实源——装测试用内存库（固定样本），用后复原
  beforeEach(async () => {
    await installMemoryVault("hydrated");
  });

  afterEach(() => {
    setActiveVault(null);
    if (repo) safeRmSync(repo);
  });

  async function run(title: string, commands: VerificationCommand[]) {
    const contract = pendingContract(title, commands);
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");
    return await orchestrator.execute(contract.contract_id);
  }

  function synthetic(outcome: Awaited<ReturnType<typeof run>>) {
    const results = outcome.evidence.verification_results;
    const last = results[results.length - 1]!;
    return {
      last,
      parsed: JSON.parse(last.stdout_tail) as {
        items: Array<{
          id: string;
          v: string;
          r?: string;
          na?: string;
          b?: Record<string, unknown>;
        }>;
      },
    };
  }

  it("P159-I1：非 Stagent 仓、未触及发布面 → 回滚三项 NA-RB-1、主线 NA-ML-1，diff 真实可读（base 记入 basis）", async () => {
    initRepo(false);
    const outcome = await run("p159-na", [
      VERIFY,
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    const { parsed } = synthetic(outcome);
    for (const id of ROLLBACK) {
      const it1 = parsed.items.find((i) => i.id === id)!;
      expect(it1.v).toBe("GATE_NOT_APPLICABLE");
      expect(it1.na).toBe(BASELINE_ROLLBACK_NA_RULE_ID);
      expect(it1.b?.["base"]).toMatch(/^[0-9a-f]{40}$/);
    }
    const ml = parsed.items.find((i) => i.id === MAINLINE)!;
    expect(ml.v).toBe("GATE_NOT_APPLICABLE");
    expect(ml.na).toBe(BASELINE_MAINLINE_NA_RULE_ID);
  }, 120_000);

  it("P159-I2：Stagent 仓而合同未带主线回归命令 → 真实层阻断：FAILED、不可合并", async () => {
    initRepo(true);
    const outcome = await run("p159-ml-missing", [
      VERIFY,
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    const { last, parsed } = synthetic(outcome);
    expect(last.passed).toBe(false);
    expect(parsed.items.find((i) => i.id === MAINLINE)?.r).toBe(
      "mainline_regression_not_run",
    );
    expect(outcome.evidence.verdict.status).not.toBe("PASSED");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain(
      "mainline_regression_not_run",
    );
  }, 120_000);

  it("P159-I3：Stagent 仓且合同真跑了 node scripts/mainline-regression.mjs → 主线项 GATE_PASSED（命令形状来自真实子进程条目）", async () => {
    initRepo(true);
    const outcome = await run("p159-ml-run", [
      VERIFY,
      MAINLINE_CMD,
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    const { parsed } = synthetic(outcome);
    const ml = parsed.items.find((i) => i.id === MAINLINE)!;
    expect(ml.v).toBe("GATE_PASSED");
    expect(ml.b?.["alignment"]).toBe("aligned");
  }, 120_000);
});
