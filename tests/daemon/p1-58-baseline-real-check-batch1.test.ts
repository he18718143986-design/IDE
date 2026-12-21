/**
 * TASK-P1.58：Baseline Gate 真实检查层第一批（O2 逐项登记切换 + O4 聚合阶段进程内评估）。
 *
 * - 四个 S 项（写范围 / 测试完整性 / 退出码 / 知识库）消费主链既有执法结果（接线，不新建）；
 * - O2：登记表机器可判，登记项真实失败即阻断，未登记项维持自检口径，门禁只升不降；
 * - O4：聚合阶段进程内评估，单条合成条目如实标注非子进程，不改 zeroCommands、不借空形状
 *   绕过 P1.57 F1；Evidence 只留最后 20 条、每条截 2000 字符——合成条目追加在末尾且紧凑；
 * - 「不适用」仅知识库项（NA-KB-1），六条件逐条反例，读取失败 BLOCKED，NA-γ 不可通过。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockContainerHost } from "../helpers/a2-mock-execution";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BASELINE_KNOWLEDGE_NA_RULE_ID,
  BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS,
  BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  DESTUBBED_BASELINE_GATE_ALIASES,
  NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES,
  REAL_CHECK_BASELINE_GATE_ALIASES,
  REQUIRED_BASELINE_GATES,
  baselineGateCommand,
  describeBaselineRealCheckSummary,
  evaluateBaselineGateResults,
  evaluateBaselineRealChecks,
  formatBaselineRealCheckOutput,
  isBaselineGateAlias,
  isRealCheckRegisteredAlias,
  runBaselineGateBody,
  type BaselineRealCheckFacts,
} from "../../daemon/guard/baseline-gates";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  BASELINE_EXEMPTION_SUMMARY_NOTE,
  BASELINE_KNOWLEDGE_MODULES_YAML_PATH,
  ContractOrchestrator,
  MAX_EVIDENCE_TAIL_CHARS,
  MAX_EVIDENCE_VERIFICATION_RESULTS,
  appendBaselineSummaryNotes,
  readModulesYamlFact,
} from "../../daemon/pipeline/orchestrator";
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

function baselineSubprocessResults() {
  return REQUIRED_BASELINE_GATES.map((gate) => ({
    alias: gate.alias,
    exitCode: 0,
    passed: true,
  }));
}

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

/** 全部合规的事实（知识库项：合同含 check-knowledge 且通过）。 */
function cleanFacts(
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
      { alias: "check-knowledge", exitCode: 0, passed: true },
      ...baselineSubprocessResults(),
    ],
    knowledge: {
      commandAliases: ["check-knowledge"],
      modulesYaml: "present",
      candidateSha: SHA,
    },
    // TASK-P1.59（P-495 修卡）夹具补第二批事实字段：未触及发布面、非 Stagent 仓
    candidateDiff: { paths: ["src/a.ts"], baseSha: SHA },
    mainline: { markers: "absent" },
    // TASK-P1.63 夹具补保险库事实：活跃内存库、扫描干净
    credentials: vaultFacts("hydrated"),
    ...overrides,
  };
}

/** TASK-P1.59（P-495 修卡）：第一批四个 S 项（批次口径断言改为包含关系 / 下限）。 */
const BATCH1_ALIASES = [
  "baseline-path-exit-codes",
  "baseline-path-knowledge",
  "baseline-safety-test-integrity",
  "baseline-safety-writable-scope",
] as const;

function item(facts: BaselineRealCheckFacts, alias: string) {
  const report = evaluateBaselineRealChecks(facts);
  const found = report.items.find((i) => i.alias === alias);
  if (!found) throw new Error(`missing item ${alias}`);
  return { report, item: found };
}

describe("TASK-P1.58 O2：真实检查登记表", () => {
  it("P158-R1：登记表包含第一批四个 S 项（⊇，不精确计数），均为既有底线 alias", () => {
    expect([...REAL_CHECK_BASELINE_GATE_ALIASES]).toEqual(
      expect.arrayContaining([...BATCH1_ALIASES]),
    );
    expect(REAL_CHECK_BASELINE_GATE_ALIASES.length).toBeGreaterThanOrEqual(4);
    expect(new Set(REAL_CHECK_BASELINE_GATE_ALIASES).size).toBe(
      REAL_CHECK_BASELINE_GATE_ALIASES.length,
    );
    for (const alias of REAL_CHECK_BASELINE_GATE_ALIASES) {
      expect(isBaselineGateAlias(alias)).toBe(true);
      expect(isRealCheckRegisteredAlias(alias)).toBe(true);
    }
    // 自检登记（DESTUBBED）维持九项，不因真实登记而移除（Q4：叠加不替换）
    expect(DESTUBBED_BASELINE_GATE_ALIASES).toHaveLength(9);
  });

  it("P158-R2：合成条目保留别名不是底线 alias；「不适用」白名单只有知识库项", () => {
    expect(isBaselineGateAlias(BASELINE_REAL_CHECK_SYNTHETIC_ALIAS)).toBe(
      false,
    );
    expect([...NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES]).toEqual(
      expect.arrayContaining(["baseline-path-knowledge"]),
    );
    // safety×3 与 exit-codes 永不进入「不适用」白名单
    for (const alias of [
      "baseline-safety-writable-scope",
      "baseline-safety-test-integrity",
      "baseline-safety-secrets",
      "baseline-path-exit-codes",
    ]) {
      expect(NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES).not.toContain(alias);
    }
  });

  it("P158-R3：CLI 子进程 --layer real 仍一律 BLOCKED（登记表不作用于子进程路径）", () => {
    for (const alias of REAL_CHECK_BASELINE_GATE_ALIASES) {
      const res = runBaselineGateBody(alias, { layer: "real" });
      expect(res.verdict).toBe("BLOCKED");
      expect(res.validates_current_contract).toBe(false);
    }
  });

  it("P158-R4：全部合规 → ok，第一批四项 GATE_PASSED 且 validates_current_contract=true", () => {
    const report = evaluateBaselineRealChecks(cleanFacts());
    expect(report.ok).toBe(true);
    expect(report.blocking).toBeUndefined();
    for (const alias of BATCH1_ALIASES) {
      const found = report.items.find((i) => i.alias === alias);
      expect(found?.verdict).toBe("GATE_PASSED");
      expect(found?.validates_current_contract).toBe(true);
    }
    expect(report.counts.registered).toBe(report.items.length);
    expect(report.counts.registered).toBeGreaterThanOrEqual(4);
    expect(report.counts.total).toBe(9);
    expect(report.counts.real_passed).toBeGreaterThanOrEqual(4);
    expect(report.counts.failed).toBe(0);
  });

  it("P158-R5：自检子进程九项通过，但登记项真实失败 → 真实层阻断（只升不降，自检通过不能抵消）", () => {
    // 自检聚合本身通过（不要求形状的旧口径）
    expect(evaluateBaselineGateResults(baselineSubprocessResults()).ok).toBe(
      true,
    );
    const report = evaluateBaselineRealChecks(
      cleanFacts({
        writableScope: {
          prePassed: true,
          postPassed: false,
          gatewayViolation: false,
        },
      }),
    );
    expect(report.ok).toBe(false);
    expect(report.blocking?.alias).toBe("baseline-safety-writable-scope");
  });

  it("P158-R6：子进程结果占用合成保留别名 → BLOCKED（合成条目身份不可伪造）", () => {
    const facts = cleanFacts();
    const report = evaluateBaselineRealChecks({
      ...facts,
      subprocessResults: [
        ...facts.subprocessResults,
        {
          alias: BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
          exitCode: 0,
          passed: true,
        },
      ],
    });
    expect(report.ok).toBe(false);
    expect(report.blocking).toEqual({
      alias: BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      verdict: "BLOCKED",
      reason: "reserved_alias_taken",
    });
  });
});

describe("TASK-P1.58 四个 S 项真实检查体（接线既有执法）", () => {
  it("写范围：PRE / POST 通过且无网关违规 → 通过", () => {
    const { item: it1 } = item(cleanFacts(), "baseline-safety-writable-scope");
    expect(it1.verdict).toBe("GATE_PASSED");
    expect(it1.basis).toEqual({ pre: true, post: true, gw_violation: false });
  });

  it.each([
    [
      { prePassed: false, postPassed: true, gatewayViolation: false },
      "pre_scope",
    ],
    [
      { prePassed: true, postPassed: false, gatewayViolation: false },
      "post_scope",
    ],
    [
      { prePassed: true, postPassed: true, gatewayViolation: true },
      "gateway_violation",
    ],
  ])("写范围违规 %j → GATE_FAILED（%s）", (writableScope, reason) => {
    const { item: it1, report } = item(
      cleanFacts({ writableScope }),
      "baseline-safety-writable-scope",
    );
    expect(it1.verdict).toBe("GATE_FAILED");
    expect(it1.reason).toBe(reason);
    expect(it1.validates_current_contract).toBe(false);
    expect(report.ok).toBe(false);
  });

  it("测试完整性：无阻断码且隔离重跑通过 → 通过", () => {
    const { item: it1 } = item(
      cleanFacts({
        testIntegrity: {
          failureCode: undefined,
          baselineRerunTriggered: true,
          baselineRerunPassed: true,
        },
      }),
      "baseline-safety-test-integrity",
    );
    expect(it1.verdict).toBe("GATE_PASSED");
    expect(it1.basis).toEqual({
      code: "none",
      rerun: true,
      rerun_passed: true,
    });
  });

  it.each([
    ["E_TEST_BASELINE_REGRESSION", false, "E_TEST_BASELINE_REGRESSION"],
    ["E_TEST_BASELINE_UNAVAILABLE", false, "E_TEST_BASELINE_UNAVAILABLE"],
    ["E_TEST_CONFIG_MUTATED", false, "E_TEST_CONFIG_MUTATED"],
    [undefined, false, "baseline_rerun_failed"],
  ])(
    "测试完整性违规（code=%s, rerun_passed=%s）→ GATE_FAILED（%s）",
    (code, passed, reason) => {
      const { item: it1 } = item(
        cleanFacts({
          testIntegrity: {
            failureCode: code,
            baselineRerunTriggered: true,
            baselineRerunPassed: passed,
          },
        }),
        "baseline-safety-test-integrity",
      );
      expect(it1.verdict).toBe("GATE_FAILED");
      expect(it1.reason).toBe(reason);
    },
  );

  it("退出码：非底线条目退出码与 passed 一致（含失败条目）→ 通过；只核一致性，不重复 allPassed", () => {
    const { item: it1 } = item(
      cleanFacts({
        subprocessResults: [
          { alias: "verify", exitCode: 0, passed: true },
          { alias: "lint", exitCode: 1, passed: false },
          ...baselineSubprocessResults(),
        ],
      }),
      "baseline-path-exit-codes",
    );
    expect(it1.verdict).toBe("GATE_PASSED");
    expect(it1.basis).toEqual({ set: "non-baseline", n: 2, mismatch: [] });
  });

  it.each([
    [{ alias: "verify", exitCode: 1, passed: true }],
    [{ alias: "verify", exitCode: 0, passed: false }],
    [{ alias: "verify", exitCode: Number.NaN, passed: false }],
  ])("退出码违规 %j → GATE_FAILED（exit_code_passed_mismatch）", (bad) => {
    const { item: it1 } = item(
      cleanFacts({ subprocessResults: [bad, ...baselineSubprocessResults()] }),
      "baseline-path-exit-codes",
    );
    expect(it1.verdict).toBe("GATE_FAILED");
    expect(it1.reason).toBe("exit_code_passed_mismatch");
    expect(it1.basis["mismatch"]).toEqual(["verify"]);
  });

  it("退出码：无非底线条目 → 取除本项外的底线子进程条目（规则记入 basis.set）", () => {
    const facts = cleanFacts({
      subprocessResults: baselineSubprocessResults(),
    });
    const { item: it1 } = item(facts, "baseline-path-exit-codes");
    expect(it1.verdict).toBe("GATE_PASSED");
    expect(it1.basis).toEqual({ set: "baseline-fallback", n: 8, mismatch: [] });
  });

  it("退出码：本项永不允许不适用——无任何子进程条目 → GATE_FAILED", () => {
    const { item: it1 } = item(
      cleanFacts({ subprocessResults: [] }),
      "baseline-path-exit-codes",
    );
    expect(it1.verdict).toBe("GATE_FAILED");
    expect(it1.reason).toBe("no_subprocess_results");
  });

  it("知识库：合同含 check-knowledge 且通过 → 通过（与 knowledgeFailed 同源）", () => {
    const { item: it1 } = item(cleanFacts(), "baseline-path-knowledge");
    expect(it1.verdict).toBe("GATE_PASSED");
  });

  it("知识库：check-knowledge 失败 → GATE_FAILED；有命令无结果 → GATE_FAILED", () => {
    const failed = item(
      cleanFacts({
        subprocessResults: [
          { alias: "check-knowledge", exitCode: 1, passed: false },
          ...baselineSubprocessResults(),
        ],
      }),
      "baseline-path-knowledge",
    ).item;
    expect(failed.verdict).toBe("GATE_FAILED");
    expect(failed.reason).toBe("check_knowledge_failed");
    const notRun = item(
      cleanFacts({ subprocessResults: baselineSubprocessResults() }),
      "baseline-path-knowledge",
    ).item;
    expect(notRun.verdict).toBe("GATE_FAILED");
    expect(notRun.reason).toBe("check_knowledge_not_run");
  });
});

describe("TASK-P1.58「不适用」：仅知识库项 NA-KB-1，六条件", () => {
  const noCmd = (modulesYaml: "present" | "absent" | "unreadable") =>
    cleanFacts({
      subprocessResults: [
        { alias: "verify", exitCode: 0, passed: true },
        ...baselineSubprocessResults(),
      ],
      knowledge: { commandAliases: [], modulesYaml, candidateSha: SHA },
    });

  it("①②④⑥ 无 check-knowledge 且无 modules.yaml → GATE_NOT_APPLICABLE，带谓词编号与可重算输入，不抬升 validates_current_contract，报告仍 ok", () => {
    const { item: it1, report } = item(
      noCmd("absent"),
      "baseline-path-knowledge",
    );
    expect(it1.verdict).toBe("GATE_NOT_APPLICABLE");
    expect(it1.na_rule_id).toBe(BASELINE_KNOWLEDGE_NA_RULE_ID);
    expect(it1.validates_current_contract).toBe(false);
    expect(it1.basis).toEqual({
      cmd: false,
      results: 0,
      modules_yaml: "absent",
      sha: SHA,
    });
    expect(report.ok).toBe(true);
    // ⑥ 聚合端区分「不适用」与「通过」
    expect(report.counts.not_applicable).toBeGreaterThanOrEqual(1);
    expect(report.counts.real_passed).toBeGreaterThanOrEqual(3);
    expect(describeBaselineRealCheckSummary(report)).toMatch(/不适用 [1-9]/);
  });

  it("反例：modules.yaml 存在却无 check-knowledge → GATE_FAILED（不得判不适用）", () => {
    const { item: it1, report } = item(
      noCmd("present"),
      "baseline-path-knowledge",
    );
    expect(it1.verdict).toBe("GATE_FAILED");
    expect(it1.reason).toBe("check_knowledge_missing");
    expect(report.ok).toBe(false);
  });

  it("⑤ 读取失败 → BLOCKED（不得降级为不适用或通过）", () => {
    const { item: it1, report } = item(
      noCmd("unreadable"),
      "baseline-path-knowledge",
    );
    expect(it1.verdict).toBe("BLOCKED");
    expect(it1.reason).toBe("modules_yaml_unreadable");
    expect(report.ok).toBe(false);
    expect(report.blocking?.verdict).toBe("BLOCKED");
  });

  it("反例：合同含 check-knowledge 时即使无 modules.yaml 也不判不适用（有命令即须真跑过）", () => {
    const facts = cleanFacts({
      knowledge: {
        commandAliases: ["check-knowledge"],
        modulesYaml: "absent",
        candidateSha: SHA,
      },
      subprocessResults: baselineSubprocessResults(),
    });
    const { item: it1 } = item(facts, "baseline-path-knowledge");
    expect(it1.verdict).toBe("GATE_FAILED");
  });

  it("NA-γ：知识库底线子进程退出 0 且 stdout 写不适用，modules.yaml 存在 → 仍 GATE_FAILED（子进程 stdout 不被读取）", () => {
    const facts = noCmd("present");
    const report = evaluateBaselineRealChecks(facts);
    const knowledge = report.items.find(
      (i) => i.alias === "baseline-path-knowledge",
    );
    // 子进程结果事实里本就只有 alias / exitCode / passed，没有 stdout 通道可写「不适用」
    expect(Object.keys(facts.subprocessResults[0]!).sort()).toEqual([
      "alias",
      "exitCode",
      "passed",
    ]);
    expect(knowledge?.verdict).toBe("GATE_FAILED");
    expect(report.ok).toBe(false);
  });

  it("③ safety×3 与 exit-codes 永不出现不适用：各类极端输入下白名单以外不产生 NA", () => {
    for (const modulesYaml of ["present", "absent", "unreadable"] as const) {
      const report = evaluateBaselineRealChecks({
        ...noCmd(modulesYaml),
        subprocessResults: [],
      });
      for (const it1 of report.items) {
        if (!NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES.includes(it1.alias)) {
          expect(it1.verdict).not.toBe("GATE_NOT_APPLICABLE");
        }
      }
      for (const alias of [
        "baseline-safety-writable-scope",
        "baseline-safety-test-integrity",
        "baseline-path-exit-codes",
      ]) {
        expect(report.items.find((i) => i.alias === alias)?.verdict).not.toBe(
          "GATE_NOT_APPLICABLE",
        );
      }
    }
  });
});

describe("TASK-P1.58 O4：合成条目紧凑、如实标注非子进程", () => {
  it("合成条目 stdout 为单行 JSON：semantic=REAL_CHECK、source=in-process、subprocess=false；不含 FORCED", () => {
    const out = formatBaselineRealCheckOutput(
      evaluateBaselineRealChecks(cleanFacts()),
    );
    expect(out).not.toContain("\n");
    const parsed = JSON.parse(out) as Record<string, unknown>;
    expect(parsed["semantic"]).toBe("REAL_CHECK");
    expect(parsed["source"]).toBe("in-process");
    expect(parsed["subprocess"]).toBe(false);
    const registered = /^(\d+)\/9$/.exec(String(parsed["registered"]));
    expect(registered).not.toBeNull();
    expect(Number(registered![1])).toBeGreaterThanOrEqual(4);
    expect(out).not.toContain("FORCED");
    expect(out.length).toBeLessThanOrEqual(
      BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS,
    );
    expect(BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS).toBeLessThanOrEqual(
      MAX_EVIDENCE_TAIL_CHARS,
    );
  });

  it("判定依据超长时丢 basis 细节，仍可解析且保留 verdict / reason（不被 2000 字符尾截截坏）", () => {
    const many = Array.from({ length: 300 }, (_, i) => ({
      alias: `cmd-with-a-rather-long-alias-${i}`,
      exitCode: 1,
      passed: true,
    }));
    const report = evaluateBaselineRealChecks(
      cleanFacts({
        subprocessResults: [...many, ...baselineSubprocessResults()],
      }),
    );
    const out = formatBaselineRealCheckOutput(report);
    expect(out.length).toBeLessThanOrEqual(
      BASELINE_REAL_CHECK_OUTPUT_MAX_CHARS,
    );
    const parsed = JSON.parse(out) as {
      items: Array<{ id: string; v: string; r?: string; b?: unknown }>;
    };
    const exit = parsed.items.find((i) => i.id === "baseline-path-exit-codes");
    expect(exit?.v).toBe("GATE_FAILED");
    expect(exit?.r).toBe("exit_code_passed_mismatch");
    expect(exit?.b).toBeUndefined();
  });

  it("summary 标注：底线合同写「已登记 4/9 项真实」；零底线合同只写豁免、不写真实层", () => {
    const report = evaluateBaselineRealChecks(cleanFacts());
    const withBaseline = appendBaselineSummaryNotes("x", {
      baselineRequired: true,
      baselineShapeOverrides: [],
      baselineRealCheck: report,
    });
    const m = /已登记 (\d+)\/9 项真实/.exec(withBaseline);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(4);
    expect(withBaseline).toContain("非子进程");
    expect(withBaseline).toContain(`其余 ${9 - Number(m![1])} 项仍为自检口径`);
    const zero = appendBaselineSummaryNotes("x", {
      baselineRequired: false,
      baselineShapeOverrides: [],
      baselineRealCheck: report,
    });
    expect(zero).toBe(`x；${BASELINE_EXEMPTION_SUMMARY_NOTE}`);
  });
});

describe("TASK-P1.58 readModulesYamlFact（机器事实，可凭 task_commit_sha 重算）", () => {
  let repo: string;
  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p158-fact-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.writeFileSync(path.join(repo, "a.txt"), "a\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
  });
  afterEach(() => safeRmSync(repo));

  const head = () => git(repo, ["rev-parse", "HEAD"]).trim();

  it("无 modules.yaml → absent；提交后 → present；仅工作区存在（未提交）也 present", () => {
    expect(readModulesYamlFact(repo, head())).toBe("absent");
    const file = path.join(repo, BASELINE_KNOWLEDGE_MODULES_YAML_PATH);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "modules: []\n");
    expect(readModulesYamlFact(repo, head())).toBe("present");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "kb"]);
    const sha = head();
    fs.rmSync(file);
    // 工作区删了但候选提交里仍有 → present（以提交事实为准，保守）
    expect(readModulesYamlFact(repo, sha)).toBe("present");
  });

  it("候选 SHA 不可解析 / 非仓库目录 → unreadable（→ BLOCKED）", () => {
    expect(readModulesYamlFact(repo, "unknown")).toBe("unreadable");
    expect(
      readModulesYamlFact(repo, "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef"),
    ).toBe("unreadable");
    const notRepo = fs.mkdtempSync(
      path.join(os.tmpdir(), "stagent-p158-norepo-"),
    );
    try {
      expect(readModulesYamlFact(notRepo, head())).toBe("unreadable");
    } finally {
      safeRmSync(notRepo);
    }
  });
});

function pendingContract(
  title: string,
  commands: VerificationCommand[],
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "P1.58 baseline real-check batch1",
    acceptanceCriteria: ["command passes"],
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

describe("TASK-P1.58 合同执行集成（orchestrator 聚合阶段）", () => {
  let repo: string;
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;

  function initRepo(withModulesYaml: boolean) {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p158-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    if (withModulesYaml) {
      const file = path.join(repo, BASELINE_KNOWLEDGE_MODULES_YAML_PATH);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "modules: []\n");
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

  it("P158-I1：底线合同、无 modules.yaml 无 check-knowledge → 合成条目追加在末尾（非子进程标注），知识库 NA-KB-1，九项自检条目保留，PASSED 当且仅当全部条目通过", async () => {
    initRepo(false);
    const outcome = await run("real-check-na", [
      VERIFY,
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    const results = outcome.evidence.verification_results;
    const last = results[results.length - 1]!;
    expect(last.command_alias).toBe(BASELINE_REAL_CHECK_SYNTHETIC_ALIAS);
    expect(
      results.filter(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toHaveLength(1);
    expect(last.duration_ms).toBe(0);
    const parsed = JSON.parse(last.stdout_tail) as {
      semantic: string;
      source: string;
      subprocess: boolean;
      items: Array<{
        id: string;
        v: string;
        na?: string;
        vc: boolean;
        b?: Record<string, unknown>;
      }>;
    };
    expect(parsed["semantic"]).toBe("REAL_CHECK");
    expect(parsed["source"]).toBe("in-process");
    expect(parsed["subprocess"]).toBe(false);
    const kb = parsed.items.find((i) => i.id === "baseline-path-knowledge")!;
    expect(kb.v).toBe("GATE_NOT_APPLICABLE");
    expect(kb.na).toBe(BASELINE_KNOWLEDGE_NA_RULE_ID);
    expect(kb.vc).toBe(false);
    // ④ 可凭 git_info.task_commit_sha 重算
    expect(kb.b?.["sha"]).toBe(outcome.evidence.git_info.task_commit_sha);
    for (const id of [
      "baseline-safety-writable-scope",
      "baseline-safety-test-integrity",
      "baseline-path-exit-codes",
    ]) {
      expect(parsed.items.find((i) => i.id === id)?.v).toBe("GATE_PASSED");
    }
    // Q4：九项自检子进程条目全部保留
    for (const gate of REQUIRED_BASELINE_GATES) {
      expect(
        results.filter((r) => r.command_alias === gate.alias),
      ).toHaveLength(1);
    }
    expect(last.passed).toBe(true);
    expect(last.exit_code).toBe(0);
    const allZero = results.every((r) => r.exit_code === 0 && r.passed);
    expect(outcome.evidence.verdict.status === "PASSED").toBe(allZero);
    const reg = /已登记 (\d+)\/9 项真实/.exec(outcome.evidence.verdict.summary);
    expect(reg).not.toBeNull();
    expect(Number(reg![1])).toBeGreaterThanOrEqual(4);
    expect(outcome.evidence.verdict.summary).toMatch(/不适用 [1-9]/);
    if (allZero) {
      // 计数只按真实子进程条目（1 条 verify + 9 条底线），合成条目不计为命令
      expect(outcome.evidence.verdict.summary).toContain(
        "All 10 verification command(s) passed",
      );
    }
  }, 120_000);

  it("P158-I2：底线合同、modules.yaml 存在却无 check-knowledge → 登记项真实失败阻断：FAILED、不可合并，自检条目照旧", async () => {
    initRepo(true);
    const outcome = await run("real-check-kb-missing", [
      VERIFY,
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    const results = outcome.evidence.verification_results;
    const last = results[results.length - 1]!;
    expect(last.command_alias).toBe(BASELINE_REAL_CHECK_SYNTHETIC_ALIAS);
    expect(last.passed).toBe(false);
    expect(last.exit_code).toBe(1);
    // 不新增 status 分支：真实层失败经 allPassed 落入既有 FAILED / UNSAFE_EXECUTION 路径
    expect(outcome.evidence.verdict.status).toBe("FAILED");
    expect(outcome.evidence.verdict.reason_code).toBe("UNSAFE_EXECUTION");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain("底线真实检查未通过");
    expect(outcome.evidence.verdict.summary).toContain(
      "check_knowledge_missing: baseline-path-knowledge",
    );
    // 判定原因不是 F1 形状 / F3 强制（合成条目不借空形状通道）
    expect(outcome.evidence.verdict.summary).not.toContain("shape_mismatch");
  }, 120_000);

  it("P158-I3：合同命令占用合成保留别名 → 真实层 BLOCKED 阻断，不可合并", async () => {
    initRepo(false);
    const outcome = await run("real-check-reserved", [
      VERIFY,
      { ...VERIFY, alias: BASELINE_REAL_CHECK_SYNTHETIC_ALIAS },
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    expect(outcome.evidence.verdict.status).not.toBe("PASSED");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain("reserved_alias_taken");
  }, 120_000);

  it("P158-I4：Evidence 只留最后 20 条——命令再多，合成条目追加在末尾仍被保留", async () => {
    initRepo(false);
    const extras: VerificationCommand[] = Array.from(
      { length: 14 },
      (_, i) => ({
        ...VERIFY,
        alias: `verify-${i}`,
      }),
    );
    const outcome = await run("real-check-many", [
      ...extras,
      baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
    ]);
    const results = outcome.evidence.verification_results;
    expect(results).toHaveLength(MAX_EVIDENCE_VERIFICATION_RESULTS);
    expect(results[results.length - 1]!.command_alias).toBe(
      BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
    );
    expect(results[results.length - 1]!.stdout_tail.length).toBeLessThanOrEqual(
      MAX_EVIDENCE_TAIL_CHARS,
    );
  }, 180_000);

  it("P158-I5：LEGACY_DIRECT 零底线合同按 D-A 进入真实层：有合成条目、summary 不再只写豁免", async () => {
    // TASK-P1.69（D-A）：无 modules.yaml，避免知识库项阻断；注入底线后进真实层。
    initRepo(false);
    const outcome = await run("zero-baseline", [VERIFY]);
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
    expect(outcome.evidence.verification_results.length).toBeGreaterThan(1);
    expect(outcome.evidence.verdict.summary).not.toContain(
      BASELINE_EXEMPTION_SUMMARY_NOTE,
    );
    expect(outcome.evidence.verdict.summary).toMatch(/已登记 \d+\/9 项真实/);
    expect(outcome.evidence.verdict.status).toBe("PASSED");
  }, 120_000);
});
