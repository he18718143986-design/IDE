/**
 * TASK-P1.63：Baseline Gate 凭据项真实检查——S-α「本合同文本无凭据夹带」+ D5 事实源
 * （D1 进程内重扫 + D4 名称级存在性证明）。
 *
 * - D1：聚合阶段进程内用活跃库缓存值重扫合同文本（主判别面）+ 本轮子进程 stdout / stderr
 *   （已经网关 / command-runner 按库值脱敏，重扫只兜脱敏失效）；不扫候选 diff；
 * - D4：basis 只有 vault_active / backend_kind / secrets_considered（名称计数），不写名称；
 * - 判定：无活跃库 / 名称计数 > 0 但缓存未 hydrate / 读取异常 / 无事实 → BLOCKED；
 *   活跃且零秘密 → GATE_PASSED（secrets_considered=0）；任一来源命中 → GATE_FAILED；
 * - 登记 9/9，不进「不适用」白名单；只升不降：登记后带底线命令的合同须过凭据项。
 * 全部样本为固定测试值（不是真实凭据），只装进测试用内存库。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockContainerHost } from "../helpers/a2-mock-execution";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BASELINE_CREDENTIAL_HIT_SOURCES,
  BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  BASELINE_SECRETS_ALIAS,
  NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES,
  REAL_CHECK_BASELINE_GATE_ALIASES,
  REQUIRED_BASELINE_GATES,
  baselineGateCommand,
  collectBaselineCredentialFacts,
  collectContractTextFields,
  countTextsWithVaultValues,
  describeBaselineRealCheckSummary,
  evaluateBaselineRealChecks,
  formatBaselineRealCheckOutput,
  isRealCheckRegisteredAlias,
  runBaselineGateBody,
  type BaselineCredentialFacts,
  type BaselineRealCheckFacts,
  type BaselineRealCheckItem,
} from "../../daemon/guard/baseline-gates";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import {
  MemoryVaultBackend,
  createVault,
  setActiveVault,
  type Vault,
} from "../../daemon/vault";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
  type VerificationCommand,
} from "../../src/lib/contract.schema";
import { git } from "../helpers/git";
import { safeRmSync } from "../helpers/tmp";

const SHA = "0123456789abcdef0123456789abcdef01234567";

/** 固定样本（不是真实凭据）。名称与值都只在本测试进程的内存库里。 */
const SAMPLE_NAME = "P163_FIXTURE_SAMPLE_NAME";
const SAMPLE_VALUE = "Qz7vK9xWLr4jT8nB";

/** D4 basis 允许出现的键（三字段 + BLOCKED 原因码 + 命中来源计数）。 */
const ALLOWED_BASIS_KEYS = new Set([
  "vault_active",
  "backend_kind",
  "secrets_considered",
  "blocked",
  "hit_contract_text",
  "hit_command_output",
]);

type VaultState = "hydrated" | "zero" | "none" | "unhydrated";

async function makeVault(state: VaultState): Promise<Vault | null> {
  if (state === "none") return null;
  const backend = new MemoryVaultBackend();
  const vault = await createVault({ repoRoot: os.tmpdir(), backend });
  if (state === "hydrated") {
    await vault.setSecret(SAMPLE_NAME, SAMPLE_VALUE);
  } else if (state === "unhydrated") {
    // 直写后端、不经门面：名称计数 > 0 而进程内缓存为空
    await backend.set(SAMPLE_NAME, SAMPLE_VALUE);
  }
  return vault;
}

function baseFacts(
  credentials: BaselineCredentialFacts | undefined,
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
      ...REQUIRED_BASELINE_GATES.map((g) => ({
        alias: g.alias,
        exitCode: 0,
        passed: true,
      })),
    ],
    knowledge: { commandAliases: [], modulesYaml: "absent", candidateSha: SHA },
    candidateDiff: { paths: ["src/a.ts"], baseSha: SHA },
    mainline: { markers: "absent" },
    credentials,
  };
}

async function secretsItem(input: {
  state: VaultState;
  contractTexts?: string[];
  commandOutputs?: string[];
}): Promise<{ item: BaselineRealCheckItem; output: string }> {
  const credentials = await collectBaselineCredentialFacts({
    vault: await makeVault(input.state),
    contractTexts: input.contractTexts ?? ["clean contract text"],
    commandOutputs: input.commandOutputs ?? ["clean stdout", ""],
  });
  const report = evaluateBaselineRealChecks(baseFacts(credentials));
  const item = report.items.find((i) => i.alias === BASELINE_SECRETS_ALIAS);
  if (!item) throw new Error("missing secrets item");
  return { item, output: formatBaselineRealCheckOutput(report) };
}

/** 红线：输出中不得出现样本值、名称、任何 ≥4 字符片段、哈希及其前缀、base64。 */
function expectNoSampleLeak(text: string): void {
  expect(text).not.toContain(SAMPLE_VALUE);
  expect(text).not.toContain(SAMPLE_NAME);
  for (let n = 4; n <= SAMPLE_VALUE.length; n += 1) {
    for (let i = 0; i + n <= SAMPLE_VALUE.length; i += 1) {
      expect(text.includes(SAMPLE_VALUE.slice(i, i + n))).toBe(false);
    }
  }
  const sha = createHash("sha256").update(SAMPLE_VALUE).digest("hex");
  expect(text).not.toContain(sha);
  expect(text).not.toContain(sha.slice(0, 8));
  expect(text).not.toContain(Buffer.from(SAMPLE_VALUE).toString("base64"));
  expect(text).not.toContain(SAMPLE_NAME.toLowerCase());
}

describe("TASK-P1.63 登记：凭据项第 9 项真实检查", () => {
  it("baseline-safety-secrets 已登记，登记表 9/9 覆盖全部固定底线；不在「不适用」白名单", () => {
    expect(isRealCheckRegisteredAlias(BASELINE_SECRETS_ALIAS)).toBe(true);
    expect([...REAL_CHECK_BASELINE_GATE_ALIASES].sort()).toEqual(
      REQUIRED_BASELINE_GATES.map((g) => g.alias).sort(),
    );
    expect(REAL_CHECK_BASELINE_GATE_ALIASES).toHaveLength(9);
    expect(NOT_APPLICABLE_ALLOWED_REAL_CHECK_ALIASES).not.toContain(
      BASELINE_SECRETS_ALIAS,
    );
  });

  it("CLI 子进程 --layer real 对凭据项照旧 BLOCKED；自检层固定样本口径不变", () => {
    const real = runBaselineGateBody(BASELINE_SECRETS_ALIAS, { layer: "real" });
    expect(real.verdict).toBe("BLOCKED");
    expect(real.validates_current_contract).toBe(false);
    const self = runBaselineGateBody(BASELINE_SECRETS_ALIAS);
    expect(self.verdict).toBe("SELF_TEST_PASSED");
    expect(self.validates_current_contract).toBe(false);
  });

  it("summary 如实写「已登记 9/9 项真实」", async () => {
    const credentials = await collectBaselineCredentialFacts({
      vault: await makeVault("zero"),
      contractTexts: [],
      commandOutputs: [],
    });
    const summary = describeBaselineRealCheckSummary(
      evaluateBaselineRealChecks(baseFacts(credentials)),
    );
    expect(summary).toContain("已登记 9/9 项真实");
  });
});

describe("TASK-P1.63 S-α 判定（有凭据时）", () => {
  it("合同文本夹带样本值 → GATE_FAILED credential_in_contract_text，命中只报来源类别与计数", async () => {
    const { item, output } = await secretsItem({
      state: "hydrated",
      contractTexts: ["title", `please use ${SAMPLE_VALUE} here`, "other"],
    });
    expect(item.verdict).toBe("GATE_FAILED");
    expect(item.reason).toBe("credential_in_contract_text");
    expect(item.validates_current_contract).toBe(false);
    expect(item.basis["hit_contract_text"]).toBe(1);
    expect(item.basis["hit_command_output"]).toBe(0);
    expectNoSampleLeak(JSON.stringify(item));
    expectNoSampleLeak(output);
  });

  it("命令输出脱敏失效（输出仍含样本值）→ GATE_FAILED credential_in_command_output", async () => {
    const { item, output } = await secretsItem({
      state: "hydrated",
      commandOutputs: [`leaked ${SAMPLE_VALUE}`, "", "ok", SAMPLE_VALUE],
    });
    expect(item.verdict).toBe("GATE_FAILED");
    expect(item.reason).toBe("credential_in_command_output");
    expect(item.basis["hit_contract_text"]).toBe(0);
    expect(item.basis["hit_command_output"]).toBe(2);
    expectNoSampleLeak(JSON.stringify(item));
    expectNoSampleLeak(output);
  });

  it("两处同时命中 → reason 取 contract_text，两类计数均如实给出", async () => {
    const { item } = await secretsItem({
      state: "hydrated",
      contractTexts: [SAMPLE_VALUE],
      commandOutputs: [SAMPLE_VALUE],
    });
    expect(item.verdict).toBe("GATE_FAILED");
    expect(item.reason).toBe("credential_in_contract_text");
    expect(item.basis["hit_contract_text"]).toBe(1);
    expect(item.basis["hit_command_output"]).toBe(1);
  });

  it("合同文本与命令输出都干净 → GATE_PASSED，validates_current_contract=true，basis 恰为 D4 三字段", async () => {
    const { item } = await secretsItem({ state: "hydrated" });
    expect(item.verdict).toBe("GATE_PASSED");
    expect(item.validates_current_contract).toBe(true);
    expect(item.basis).toEqual({
      vault_active: true,
      backend_kind: "memory",
      secrets_considered: 1,
    });
  });

  it("命中来源类别只有 contract_text / command_output 两类", () => {
    expect([...BASELINE_CREDENTIAL_HIT_SOURCES]).toEqual([
      "contract_text",
      "command_output",
    ]);
  });
});

describe("TASK-P1.63 三档判定（事实源）", () => {
  it("活跃库零秘密 → GATE_PASSED，basis secrets_considered=0", async () => {
    const { item } = await secretsItem({ state: "zero" });
    expect(item.verdict).toBe("GATE_PASSED");
    expect(item.basis).toEqual({
      vault_active: true,
      backend_kind: "memory",
      secrets_considered: 0,
    });
  });

  it("无活跃库 → BLOCKED，basis 注明 no_active_vault", async () => {
    const { item } = await secretsItem({ state: "none" });
    expect(item.verdict).toBe("BLOCKED");
    expect(item.reason).toBe("no_active_vault");
    expect(item.basis["blocked"]).toBe("no_active_vault");
    expect(item.basis["vault_active"]).toBe(false);
    expect(item.validates_current_contract).toBe(false);
  });

  it("名称计数 > 0 但缓存未 hydrate → BLOCKED vault_not_hydrated（正式口径），即使文本含样本值也不判过", async () => {
    const { item } = await secretsItem({
      state: "unhydrated",
      contractTexts: [SAMPLE_VALUE],
    });
    expect(item.verdict).toBe("BLOCKED");
    expect(item.reason).toBe("vault_not_hydrated");
    expect(item.basis["blocked"]).toBe("vault_not_hydrated");
    expect(item.basis["secrets_considered"]).toBe(1);
  });

  it("读取保险库异常 → BLOCKED vault_read_error（fail-closed）", async () => {
    const broken: Vault = {
      backendKind: "file",
      setSecret: async () => undefined,
      listNames: async () => {
        throw new Error("backend unavailable");
      },
      deleteSecret: async () => undefined,
      resolveEnv: async () => ({}),
      currentValues: () => [],
      hydrate: async () => undefined,
    };
    const credentials = await collectBaselineCredentialFacts({
      vault: broken,
      contractTexts: [],
      commandOutputs: [],
    });
    expect(credentials.namesCount).toBeNull();
    const item = evaluateBaselineRealChecks(baseFacts(credentials)).items.find(
      (i) => i.alias === BASELINE_SECRETS_ALIAS,
    )!;
    expect(item.verdict).toBe("BLOCKED");
    expect(item.reason).toBe("vault_read_error");
  });

  it("facts 缺凭据事实 → BLOCKED no_vault_facts，报告不 ok", () => {
    const report = evaluateBaselineRealChecks(baseFacts(undefined));
    const item = report.items.find((i) => i.alias === BASELINE_SECRETS_ALIAS)!;
    expect(item.verdict).toBe("BLOCKED");
    expect(item.reason).toBe("no_vault_facts");
    expect(report.ok).toBe(false);
    expect(report.blocking?.alias).toBe(BASELINE_SECRETS_ALIAS);
  });
});

describe("TASK-P1.63 D4 输出形态与红线", () => {
  it("收集结果只含布尔 / 计数 / 后端类型：无名称字段、无值 / 片段 / 哈希", async () => {
    const credentials = await collectBaselineCredentialFacts({
      vault: await makeVault("hydrated"),
      contractTexts: [`x ${SAMPLE_VALUE}`],
      commandOutputs: ["", ""],
    });
    expect(credentials).toEqual({
      vaultActive: true,
      backendKind: "memory",
      namesCount: 1,
      cachedCount: 1,
      scan: {
        contractTextFields: 1,
        contractTextHits: 1,
        commandOutputStreams: 2,
        commandOutputHits: 0,
      },
    });
    expectNoSampleLeak(JSON.stringify(credentials));
  });

  it("各状态下 basis 键均在允许集合内，值只为布尔 / 数字 / 后端类型或原因码，不含名称与值", async () => {
    for (const state of ["hydrated", "zero", "none", "unhydrated"] as const) {
      for (const contractTexts of [["clean"], [SAMPLE_VALUE]]) {
        const { item, output } = await secretsItem({ state, contractTexts });
        for (const [key, value] of Object.entries(item.basis)) {
          expect(ALLOWED_BASIS_KEYS.has(key)).toBe(true);
          expect(["boolean", "number", "string"]).toContain(typeof value);
        }
        expect(["memory", "none"]).toContain(item.basis["backend_kind"]);
        expect(Object.keys(item.basis).some((k) => /name/i.test(k))).toBe(
          false,
        );
        expectNoSampleLeak(JSON.stringify(item));
        expectNoSampleLeak(output);
      }
    }
  });

  it("D1 复用断言函数同一「长度 ≥6」过滤；只返回命中段数", () => {
    expect(countTextsWithVaultValues(["abcde", "x"], ["abcde"])).toBe(0);
    expect(
      countTextsWithVaultValues(["abcdef!", "x", "abcdef"], ["abcdef"]),
    ).toBe(2);
    expect(countTextsWithVaultValues([], [SAMPLE_VALUE])).toBe(0);
  });

  it("合同文本 = 合同对象全部字符串叶子（含嵌套数组 / 对象，不含字段名）", () => {
    const fields = collectContractTextFields({
      a: "one",
      b: { c: ["two", { d: "three" }], e: 4, f: null },
    });
    expect(fields).toEqual(["one", "two", "three"]);
  });
});

/* ------------------------------------------------------------------ */
/* 合同执行集成（orchestrator 聚合阶段）：只升不降                      */
/* ------------------------------------------------------------------ */

function pendingContract(
  title: string,
  commands: VerificationCommand[],
  description = "P1.63 credential real-check",
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description,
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

describe("TASK-P1.63 合同执行集成（只升不降）", () => {
  let repo = "";
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p163-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
    store = new ContractStore(repo);
    const containerHost = createMockContainerHost();
    orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost,
      verificationContainerHost: containerHost,
    });
  });

  afterEach(() => {
    setActiveVault(null);
    if (repo) safeRmSync(repo);
  });

  async function run(contract: SoftwareContract) {
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");
    return await orchestrator.execute(contract.contract_id);
  }

  function secretsOf(outcome: Awaited<ReturnType<typeof run>>) {
    const results = outcome.evidence.verification_results;
    const last = results[results.length - 1]!;
    expect(last.command_alias).toBe(BASELINE_REAL_CHECK_SYNTHETIC_ALIAS);
    const parsed = JSON.parse(last.stdout_tail) as {
      items: Array<{
        id: string;
        v: string;
        r?: string;
        b?: Record<string, unknown>;
      }>;
    };
    return {
      last,
      item: parsed.items.find((i) => i.id === BASELINE_SECRETS_ALIAS)!,
    };
  }

  const baselineCommands = () => [
    VERIFY,
    baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
  ];

  it("P163-I1：无活跃库 → 凭据项 BLOCKED，带底线命令的合同不得 PASSED、不可合并", async () => {
    setActiveVault(null);
    const outcome = await run(
      pendingContract("p163-no-vault", baselineCommands()),
    );
    const { item, last } = secretsOf(outcome);
    expect(item.v).toBe("BLOCKED");
    expect(item.r).toBe("no_active_vault");
    expect(last.passed).toBe(false);
    expect(outcome.evidence.verdict.status).not.toBe("PASSED");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain("no_active_vault");
  }, 120_000);

  it("P163-I2：活跃库零秘密 → 凭据项 GATE_PASSED，secrets_considered=0", async () => {
    setActiveVault(await makeVault("zero"));
    const outcome = await run(pendingContract("p163-zero", baselineCommands()));
    const { item } = secretsOf(outcome);
    expect(item.v).toBe("GATE_PASSED");
    expect(item.b?.["secrets_considered"]).toBe(0);
  }, 120_000);

  it("P163-I3：合同文本夹带库值 → 凭据项 GATE_FAILED，不可合并；合成条目不含样本值", async () => {
    setActiveVault(await makeVault("hydrated"));
    const outcome = await run(
      pendingContract("p163-leak", baselineCommands(), `use ${SAMPLE_VALUE}`),
    );
    const { item, last } = secretsOf(outcome);
    expect(item.v).toBe("GATE_FAILED");
    expect(item.r).toBe("credential_in_contract_text");
    expect(outcome.evidence.verdict.status).not.toBe("PASSED");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain(
      "credential_in_contract_text",
    );
    expectNoSampleLeak(last.stdout_tail);
  }, 120_000);

  it("P163-I4：命令把库值打到 stdout → 子进程输出已按库值脱敏、命令输出面不命中，判别力来自合同文本面（Q5 边界）", async () => {
    setActiveVault(await makeVault("hydrated"));
    const PRINT: VerificationCommand = {
      ...VERIFY,
      alias: "print",
      args: ["-e", `process.stdout.write(${JSON.stringify(SAMPLE_VALUE)})`],
    };
    const outcome = await run(
      pendingContract("p163-print", [
        VERIFY,
        PRINT,
        baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
      ]),
    );
    const { item, last } = secretsOf(outcome);
    // 命令 args 也是合同文本：样本值写在合同 args 里 → 合同文本面命中
    expect(item.v).toBe("GATE_FAILED");
    expect(item.r).toBe("credential_in_contract_text");
    expect(item.b?.["hit_command_output"]).toBe(0);
    for (const r of outcome.evidence.verification_results) {
      expect(r.stdout_tail).not.toContain(SAMPLE_VALUE);
    }
    expectNoSampleLeak(last.stdout_tail);
  }, 120_000);

  it("P163-I5：活跃库有值且合同干净 → 凭据项 GATE_PASSED（validates_current_contract=true）", async () => {
    setActiveVault(await makeVault("hydrated"));
    const outcome = await run(
      pendingContract("p163-clean", baselineCommands()),
    );
    const { item } = secretsOf(outcome);
    expect(item.v).toBe("GATE_PASSED");
    expect(item.b).toEqual({
      vault_active: true,
      backend_kind: "memory",
      secrets_considered: 1,
    });
  }, 120_000);

  it("P163-I6：LEGACY_DIRECT 零底线合同按 D-A 进入真实层，凭据项参与评估", async () => {
    // TASK-P1.69（D-A）：无活跃库 → 凭据项 BLOCKED，证明真实层已评估（旧豁免路径不进真实层）。
    setActiveVault(null);
    const outcome = await run(pendingContract("p163-zero-baseline", [VERIFY]));
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
    expect(outcome.evidence.verdict.status).not.toBe("PASSED");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain("底线真实检查未通过");
    expect(outcome.evidence.verdict.summary).toContain("no_active_vault");
  }, 120_000);
});
