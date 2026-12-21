/**
 * TASK-P1.69：F4 残余零底线豁免封堵（D-A + 附加 D-C）。
 *
 * - D-A：LEGACY_DIRECT（含缺 creation_mode）命令非空且零底线 alias → 注入九条底线、
 *   走聚合 fail-closed 与真实层；SEALED_SPEC / 零命令 / 既有底线合同路径不回归；
 * - D-C：非底线合同占用保留别名 baseline-real-check → fail-closed（守卫在 baselineRequired 外）。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockContainerHost } from "../helpers/a2-mock-execution";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  REQUIRED_BASELINE_GATES,
  baselineGateCommand,
} from "../../daemon/guard/baseline-gates";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  BASELINE_EXEMPTION_SUMMARY_NOTE,
  ContractOrchestrator,
} from "../../daemon/pipeline/orchestrator";
import {
  MemoryVaultBackend,
  createVault,
  setActiveVault,
} from "../../daemon/vault";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
  type VerificationCommand,
} from "../../src/lib/contract.schema";
import { git } from "../helpers/git";
import { safeRmSync } from "../helpers/tmp";

const VERIFY: VerificationCommand = {
  alias: "verify",
  executable: "node",
  args: ["-e", "process.exit(0)"],
  expected_exit_code: 0,
  timeout_seconds: 30,
};

function pendingContract(
  title: string,
  commands: VerificationCommand[],
  options?: { creationMode?: "SEALED_SPEC" | "LEGACY_DIRECT" },
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "P1.69 zero-baseline exemption closure",
    acceptanceCriteria: ["command passes"],
    writablePaths: ["src/**"],
    workerSpec: { control_mode: "SANDBOX_ENFORCED" },
    commands,
  });
  return softwareContractSchema.parse({
    ...draft,
    ...(options?.creationMode ? { creation_mode: options.creationMode } : {}),
    lifecycle_state: "PENDING_APPROVAL",
    approval: { status: "PENDING_REVIEW" },
  });
}

describe("TASK-P1.69 零底线豁免封堵（D-A + D-C）", { timeout: 120_000 }, () => {
  let repo: string;
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;

  beforeEach(async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p169-"));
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
    const backend = new MemoryVaultBackend();
    const vault = await createVault({ repoRoot: os.tmpdir(), backend });
    await vault.setSecret("P169_FIXTURE_SAMPLE_NAME", "Qz7vK9xWLr4jT8nB");
    setActiveVault(vault);
  });

  afterEach(() => {
    setActiveVault(null);
    safeRmSync(repo);
  });

  async function run(contract: SoftwareContract) {
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");
    return await orchestrator.execute(contract.contract_id);
  }

  it("P169-DA-1：缺 creation_mode（LEGACY_DIRECT 语义）零底线直签 → 注入底线并进真实层，summary 无豁免标注", async () => {
    const outcome = await run(
      pendingContract("p169-legacy-missing-mode", [VERIFY]),
    );
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
    for (const gate of REQUIRED_BASELINE_GATES) {
      expect(
        outcome.evidence.verification_results.some(
          (r) => r.command_alias === gate.alias,
        ),
      ).toBe(true);
    }
    expect(outcome.evidence.verdict.summary).not.toContain(
      BASELINE_EXEMPTION_SUMMARY_NOTE,
    );
    expect(outcome.evidence.verdict.summary).toMatch(/已登记 \d+\/9 项真实/);
    expect(outcome.evidence.verdict.status).toBe("PASSED");
  }, 120_000);

  it("P169-DA-2：显式 creation_mode=LEGACY_DIRECT 零底线 → 同 D-A 注入与真实层", async () => {
    const outcome = await run(
      pendingContract("p169-legacy-explicit", [VERIFY], {
        creationMode: "LEGACY_DIRECT",
      }),
    );
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
    expect(outcome.evidence.verdict.summary).not.toContain(
      BASELINE_EXEMPTION_SUMMARY_NOTE,
    );
    expect(outcome.evidence.verdict.status).toBe("PASSED");
  }, 120_000);

  it("P169-DA-3：SEALED_SPEC 零用户命令但经夹具已带底线 → 正常真实层路径，不写豁免标注", async () => {
    const outcome = await run(
      pendingContract(
        "p169-sealed",
        [VERIFY, baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias)],
        { creationMode: "SEALED_SPEC" },
      ),
    );
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
    expect(outcome.evidence.verdict.summary).not.toContain(
      BASELINE_EXEMPTION_SUMMARY_NOTE,
    );
    expect(outcome.evidence.verdict.status).toBe("PASSED");
  }, 120_000);

  it("P169-DA-4：零命令 LEGACY_DIRECT 合同仍 BLOCKED（G1 / N-⑩），不因 D-A 注入", async () => {
    const draft = createContractDraft({
      title: "p169-zero-commands",
      description: "P1.69 zero-command G1 regression",
      acceptanceCriteria: ["人工核对"],
      writablePaths: ["src/**"],
      workerSpec: { control_mode: "SANDBOX_ENFORCED" },
      commands: [],
      manualConfirmation: {
        reason_required: true,
        capture_evidence: ["actor", "confirmed_at", "reason"],
      },
    });
    const contract = softwareContractSchema.parse({
      ...draft,
      // 缺 creation_mode = LEGACY_DIRECT；命令为空 → D-A 不注入
      lifecycle_state: "PENDING_APPROVAL",
      approval: { status: "PENDING_REVIEW" },
    });
    const outcome = await run(contract);
    expect(outcome.evidence.verdict.status).toBe("BLOCKED");
    expect(outcome.evidence.verdict.summary).toContain("零命令合同");
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(false);
  }, 60_000);

  it("P169-DA-5：既有底线合同判定不回归（显式带一条底线 alias）", async () => {
    const outcome = await run(
      pendingContract("p169-baseline-contract", [
        VERIFY,
        baselineGateCommand(REQUIRED_BASELINE_GATES[0]!.alias),
      ]),
    );
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
    expect(outcome.evidence.verdict.status).toBe("PASSED");
  }, 120_000);

  it("P169-DC-1：SEALED_SPEC 非底线合同占用保留别名 baseline-real-check → fail-closed", async () => {
    // SEALED_SPEC + 仅用户命令与保留别名、无底线 alias → D-A 不注入；D-C 守卫在 baselineRequired 外生效。
    const outcome = await run(
      pendingContract(
        "p169-reserved-alias",
        [VERIFY, { ...VERIFY, alias: BASELINE_REAL_CHECK_SYNTHETIC_ALIAS }],
        { creationMode: "SEALED_SPEC" },
      ),
    );
    expect(outcome.evidence.verdict.status).not.toBe("PASSED");
    expect(outcome.evidence.verdict.can_merge).toBe(false);
    expect(
      outcome.evidence.verification_results.some(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      ),
    ).toBe(true);
  }, 120_000);
});
