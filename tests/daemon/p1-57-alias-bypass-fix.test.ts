/**
 * TASK-P1.57：Baseline Gate alias 旁路最小修复（F1 + F2 + F3 + B8 豁免显式标注）。
 *
 * - F1：聚合判定核对底线命令形状（executable + args），形状只落内部中间态，不进 Evidence；
 * - F2：注入同名同形幂等跳过、同名异形显式覆盖并记录；
 * - F3：聚合层拒收 `semantic:"FORCED"`（`--exit` 测试 / 调试通道保留，CLI 不改）；
 * - B8：零底线合同在 verdict.summary 显式标注，豁免语义不变。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createMockContainerHost,
  runMockSandboxWorker,
} from "../helpers/a2-mock-execution";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { runCheckCommand } from "../../bin/stagent";
import {
  BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  REQUIRED_BASELINE_GATES,
  baselineGateCommand,
  evaluateBaselineGateResults,
  injectBaselineGateCommands,
  isBaselineGateCommandShape,
  type BaselineGateResultInput,
  type BaselineGateShapeOverride,
} from "../../daemon/guard/baseline-gates";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  BASELINE_EXEMPTION_SUMMARY_NOTE,
  ContractOrchestrator,
  appendBaselineSummaryNotes,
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

/** 九项全部以标准形状、退出码 0 跑过的聚合输入（带形状） */
function conformingResults(): BaselineGateResultInput[] {
  return REQUIRED_BASELINE_GATES.map((gate) => {
    const command = baselineGateCommand(gate.alias);
    return {
      alias: gate.alias,
      exitCode: 0,
      passed: true,
      executable: command.executable,
      args: command.args,
      stdout: JSON.stringify({
        ok: true,
        semantic: "SELF_TEST",
        id: gate.alias,
      }),
    };
  });
}

function pendingContract(
  title: string,
  commands: VerificationCommand[],
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "P1.57 alias bypass fix",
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

describe("TASK-P1.57 F1：聚合判定核对底线命令形状", () => {
  it("P157-F1-1：九项标准形状且退出码 0 → 通过（requireCommandShape）", () => {
    expect(
      evaluateBaselineGateResults(conformingResults(), {
        requireCommandShape: true,
      }),
    ).toEqual({ ok: true });
  });

  it("P157-F1-2：alias 匹配但命令形状不符（任意 exit 0 命令挂底线 alias，B7）→ shape_mismatch 不通过", () => {
    const results = conformingResults();
    results[3] = {
      ...results[3]!,
      executable: "node",
      args: ["-e", "process.exit(0)"],
    };
    const evaluated = evaluateBaselineGateResults(results, {
      requireCommandShape: true,
    });
    expect(evaluated).toEqual({
      ok: false,
      reason: "shape_mismatch",
      alias: REQUIRED_BASELINE_GATES[3]!.alias,
    });
    // 未开启 requireCommandShape 时，只要提供了形状同样核对
    expect(evaluateBaselineGateResults(results).ok).toBe(false);
  });

  it("P157-F1-3：标准命令后追加 --exit 0（B5）形状即不符 → 不通过", () => {
    const results = conformingResults();
    const alias = REQUIRED_BASELINE_GATES[0]!.alias;
    results[0] = {
      ...results[0]!,
      args: ["check", "baseline-gate", "--id", alias, "--exit", "0"],
    };
    const evaluated = evaluateBaselineGateResults(results, {
      requireCommandShape: true,
    });
    expect(evaluated.ok).toBe(false);
    if (!evaluated.ok) expect(evaluated.reason).toBe("shape_mismatch");
  });

  it("P157-F1-4：要求形状而结果缺形状 → 按缺项 fail-closed（shape_mismatch）", () => {
    const results = conformingResults().map(
      ({ executable: _e, args: _a, ...rest }) => rest,
    );
    const evaluated = evaluateBaselineGateResults(results, {
      requireCommandShape: true,
    });
    expect(evaluated.ok).toBe(false);
    if (!evaluated.ok) expect(evaluated.reason).toBe("shape_mismatch");
    // 不要求形状时保持既有 alias / 退出码判定（J.28 调用方语义不变）
    expect(evaluateBaselineGateResults(results)).toEqual({ ok: true });
  });

  it("P157-F1-5：同一 alias 多条结果，任一条形状不符即不通过（不再后者覆盖前者）", () => {
    const results = conformingResults();
    results.push({
      ...results[0]!,
      executable: "node",
      args: ["-e", "process.exit(0)"],
    });
    expect(
      evaluateBaselineGateResults(results, { requireCommandShape: true }).ok,
    ).toBe(false);
  });

  it("P157-F1-6：形状只比较 executable + args（timeout 等不属于形状）", () => {
    const alias = REQUIRED_BASELINE_GATES[0]!.alias;
    expect(
      isBaselineGateCommandShape(alias, {
        ...baselineGateCommand(alias),
      }),
    ).toBe(true);
    expect(
      isBaselineGateCommandShape(alias, {
        executable: "stagent",
        args: [
          "check",
          "baseline-gate",
          "--id",
          REQUIRED_BASELINE_GATES[1]!.alias,
        ],
      }),
    ).toBe(false);
  });
});

describe("TASK-P1.57 F2：注入同名同形幂等、同名异形显式覆盖", () => {
  it("P157-F2-1：同名同形幂等跳过——保留原条目（含 timeout），不回调", () => {
    const alias = REQUIRED_BASELINE_GATES[0]!.alias;
    const existing = { ...baselineGateCommand(alias), timeout_seconds: 30 };
    const overrides: BaselineGateShapeOverride[] = [];
    const injected = injectBaselineGateCommands([existing], {
      onShapeOverride: (o) => overrides.push(o),
    });
    expect(overrides).toEqual([]);
    const match = injected.filter((c) => c.alias === alias);
    expect(match).toHaveLength(1);
    expect(match[0]?.timeout_seconds).toBe(30);
    expect(injected).toHaveLength(REQUIRED_BASELINE_GATES.length);
  });

  it("P157-F2-2：再注入幂等（SEALED_SPEC：ScopePlan 已注入 → 执行期再注入不变，B1 不回归）", () => {
    const base: VerificationCommand[] = [
      {
        alias: "unit",
        executable: "npm",
        args: ["test"],
        expected_exit_code: 0,
        timeout_seconds: 120,
      },
    ];
    const sealed = injectBaselineGateCommands(base);
    const overrides: BaselineGateShapeOverride[] = [];
    const again = injectBaselineGateCommands(sealed, {
      onShapeOverride: (o) => overrides.push(o),
    });
    expect(again).toEqual(sealed);
    expect(overrides).toEqual([]);
  });

  it("P157-F2-3：同名异形（任意命令 / --exit 0）不再静默跳过，覆盖为标准形状并记录", () => {
    const [a0, a1] = [
      REQUIRED_BASELINE_GATES[0]!.alias,
      REQUIRED_BASELINE_GATES[1]!.alias,
    ];
    const forged: VerificationCommand[] = [
      {
        alias: a0,
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 10,
      },
      {
        alias: a1,
        executable: "stagent",
        args: ["check", "baseline-gate", "--id", a1, "--exit", "0"],
        expected_exit_code: 0,
        timeout_seconds: 10,
      },
    ];
    const overrides: BaselineGateShapeOverride[] = [];
    const injected = injectBaselineGateCommands(forged, {
      onShapeOverride: (o) => overrides.push(o),
    });
    expect(overrides.map((o) => o.alias)).toEqual([a0, a1]);
    expect(overrides[1]?.replaced.args).toContain("--exit");
    for (const command of injected) {
      expect(isBaselineGateCommandShape(command.alias, command)).toBe(true);
    }
    expect(injected.find((c) => c.alias === a0)).toEqual(
      baselineGateCommand(a0),
    );
    // 不传回调也照样覆盖（scope-plan-builder 调用方签名不变）
    const silent = injectBaselineGateCommands(forged);
    expect(silent.find((c) => c.alias === a1)).toEqual(baselineGateCommand(a1));
  });

  it("P157-F2-4：同名重复条目只保留一条标准命令；非底线命令原样保留且顺序不变", () => {
    const alias = REQUIRED_BASELINE_GATES[2]!.alias;
    const injected = injectBaselineGateCommands([
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "1"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
      baselineGateCommand(alias),
      {
        alias,
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ]);
    expect(injected[0]?.alias).toBe("verify");
    expect(injected.filter((c) => c.alias === alias)).toHaveLength(1);
    expect(injected).toHaveLength(REQUIRED_BASELINE_GATES.length + 1);
  });
});

describe("TASK-P1.57 F3：聚合层拒收 FORCED，--exit 测试通道保留", () => {
  it("P157-F3-1：标准形状 + 真实 CLI `--exit 0` 输出 → forced 不通过", () => {
    const alias = REQUIRED_BASELINE_GATES[4]!.alias;
    const forced = runCheckCommand([
      "baseline-gate",
      "--id",
      alias,
      "--exit",
      "0",
    ]);
    // 通道保留：CLI 仍以强制退出码 0 结束
    expect(forced.exitCode).toBe(0);
    const results = conformingResults();
    results[4] = { ...results[4]!, stdout: forced.stdout };
    expect(
      evaluateBaselineGateResults(results, { requireCommandShape: true }),
    ).toEqual({ ok: false, reason: "forced", alias });
  });

  it("P157-F3-2：--exit 非 0 测试 / 调试通道照旧可用", () => {
    const alias = REQUIRED_BASELINE_GATES[0]!.alias;
    const forced = runCheckCommand([
      "baseline-gate",
      "--id",
      alias,
      "--exit",
      "3",
    ]);
    expect(forced.exitCode).toBe(3);
    expect(JSON.parse(forced.stdout).semantic).toBe("FORCED");
  });

  it("P157-F3-3：非 JSON / 不含 FORCED 的 stdout 不触发拒收", () => {
    const results = conformingResults();
    results[0] = { ...results[0]!, stdout: "plain text FORCED-ish {not json" };
    expect(
      evaluateBaselineGateResults(results, { requireCommandShape: true }).ok,
    ).toBe(true);
  });
});

describe("TASK-P1.57 B8：零底线豁免显式标注（语义不变）", () => {
  it("P157-B8-1：summary 标注函数——零底线追加豁免标注，底线合同不追加", () => {
    expect(
      appendBaselineSummaryNotes("All 1 verification command(s) passed", {
        baselineRequired: false,
        baselineShapeOverrides: [],
      }),
    ).toBe(
      `All 1 verification command(s) passed；${BASELINE_EXEMPTION_SUMMARY_NOTE}`,
    );
    expect(
      appendBaselineSummaryNotes("x", {
        baselineRequired: true,
        baselineShapeOverrides: [],
      }),
    ).toBe("x");
    expect(
      appendBaselineSummaryNotes("x", {
        baselineRequired: true,
        baselineShapeOverrides: [
          { alias: "a", replaced: { executable: "node", args: [] } },
          { alias: "a", replaced: { executable: "node", args: ["-e"] } },
        ],
      }),
    ).toBe("x；底线命令同名异形已覆盖为标准形状（a）");
  });
});

describe("TASK-P1.57 合同执行集成（orchestrator）", () => {
  let repo: string;
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;
  let containerHost: ReturnType<typeof createMockContainerHost>;

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p157-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
    store = new ContractStore(repo);
    containerHost = createMockContainerHost();
    orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost,
      verificationContainerHost: containerHost,
    });
  });

  afterEach(() => {
    safeRmSync(repo);
  });

  // TASK-P1.69：D-A 真实层在 CI 并发下可超默认 30s；仅抬超时。
  it(
    "P157-B8-2：LEGACY_DIRECT 零底线合同按 D-A 注入底线并进入真实层，不再豁免标注；Evidence 不含命令形状字段",
    { timeout: 120_000 },
    async () => {
      // TASK-P1.69（D-A）：缺 creation_mode = LEGACY_DIRECT；注入九条底线后进真实层。
      // 凭据项需活跃库事实源（同 P1.58/P1.63 夹具），用后复原。固定样本非真实凭据。
      const backend = new MemoryVaultBackend();
      const vault = await createVault({ repoRoot: os.tmpdir(), backend });
      await vault.setSecret("P157_FIXTURE_SAMPLE_NAME", "Qz7vK9xWLr4jT8nB");
      setActiveVault(vault);
      try {
        const contract = pendingContract("zero-baseline", [
          {
            alias: "verify",
            executable: "node",
            args: ["-e", "process.exit(0)"],
            expected_exit_code: 0,
            timeout_seconds: 30,
          },
        ]);
        store.save(contract);
        await orchestrator.approve(contract.contract_id, "tina");
        await runMockSandboxWorker(
          orchestrator,
          contract.contract_id,
          containerHost,
        );
        const outcome = await orchestrator.execute(contract.contract_id);
        expect(outcome.evidence.verdict.summary).not.toContain(
          BASELINE_EXEMPTION_SUMMARY_NOTE,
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
        expect(outcome.evidence.verdict.status).toBe("PASSED");
        expect(outcome.evidence.verdict.can_merge).toBe(true);
        // TASK-P1.70（F5）：键集合 = 六字段 + 新增可选 executable / args
        const verifyResult = outcome.evidence.verification_results.find(
          (r) => r.command_alias === "verify",
        )!;
        expect(Object.keys(verifyResult).sort()).toEqual([
          "args",
          "command_alias",
          "duration_ms",
          "executable",
          "exit_code",
          "passed",
          "stderr_tail",
          "stdout_tail",
        ]);
      } finally {
        setActiveVault(null);
      }
    },
  );

  it("P157-F2-5：直签合同把任意 exit 0 命令挂底线 alias（B6/B7）→ 执行期覆盖为标准底线命令、伪造命令不执行，summary 记录覆盖", async () => {
    const alias = REQUIRED_BASELINE_GATES[2]!.alias;
    const contract = pendingContract("forged-baseline", [
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
      {
        alias,
        executable: "node",
        args: ["-e", "console.log('FORGED-MARKER')"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ]);
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");
        await runMockSandboxWorker(
        orchestrator,
        contract.contract_id,
        containerHost,
      );
    const outcome = await orchestrator.execute(contract.contract_id);

    // 伪造命令未执行：任何结果 stdout 都不含其输出
    expect(
      outcome.evidence.verification_results.some((r) =>
        r.stdout_tail.includes("FORGED-MARKER"),
      ),
    ).toBe(false);
    expect(outcome.evidence.verdict.summary).toContain(
      `底线命令同名异形已覆盖为标准形状（${alias}）`,
    );
    expect(outcome.evidence.verdict.summary).not.toContain(
      BASELINE_EXEMPTION_SUMMARY_NOTE,
    );
    const aliases = outcome.evidence.verification_results.map(
      (r) => r.command_alias,
    );
    for (const gate of REQUIRED_BASELINE_GATES) {
      expect(aliases.filter((a) => a === gate.alias)).toHaveLength(1);
    }
    // 标准底线命令真实跑过：F1 形状核对在正常路径通过，判定只取决于检查体结果
    const target = outcome.evidence.verification_results.find(
      (r) => r.command_alias === alias,
    );
    expect(target?.stdout_tail).toContain(alias);
    expect(target?.stdout_tail).not.toContain("FORCED");
    const allZero = outcome.evidence.verification_results.every(
      (r) => r.exit_code === 0 && r.passed,
    );
    expect(outcome.evidence.verdict.status === "PASSED").toBe(allZero);
    // F1 在标准路径不误伤：判定原因不出现形状不符 / 强制退出码
    expect(outcome.evidence.verdict.summary).not.toContain("shape_mismatch");
    expect(outcome.evidence.verdict.summary).not.toContain("forced:");
  }, 120_000);
});
