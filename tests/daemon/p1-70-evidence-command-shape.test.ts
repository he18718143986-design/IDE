/**
 * TASK-P1.70（F5）：Evidence 验证结果记 executable / args + 合同命令绑定。
 *
 * 覆盖：新旧证据 schema 解析、子进程形状写入与脱敏、合成条目无形状、
 * 绑定摘要与合同一致、篡改 args / 绑定后验签失败。
 * 固定样本非真实凭据；不读 `.stagent/` 现场密钥。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockContainerHost } from "../helpers/a2-mock-execution";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
  REQUIRED_BASELINE_GATES,
} from "../../daemon/guard/baseline-gates";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  canonicalizeJson,
  generateEvidenceKeyPair,
  signEvidencePayload,
  verifyEvidenceSignature,
} from "../../daemon/pipeline/evidence-signer";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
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
import {
  evidenceBundleSchema,
  type EvidenceBundle,
} from "../../src/lib/evidence.schema";
import { git } from "../helpers/git";
import { safeRmSync } from "../helpers/tmp";

const FIXTURE_SECRET = "Qz7vK9xWLr4jT8nB";

function pendingContract(
  title: string,
  commands: VerificationCommand[],
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "P1.70 evidence command shape",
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

function legacySixFieldBundle(): EvidenceBundle {
  return evidenceBundleSchema.parse({
    evidence_id: "evi_legacy_p170",
    contract_id: "contract_legacy_p170",
    contract_revision: 1,
    generated_at: new Date().toISOString(),
    usage: {
      currency: "CNY",
      pricing_version: "v1",
      accounting_mode: "ESTIMATED",
      estimated_cost_minor_units: 0,
      limit_reached: false,
    },
    worktree_snapshot: {
      head_sha: "abc",
      snapshot_fingerprint: "fp",
      captured_at: new Date().toISOString(),
    },
    verdict: {
      status: "FAILED",
      can_merge: false,
      summary: "legacy six-field evidence",
    },
    scope_audit: {
      passed: true,
      files_changed: [],
      forbidden_violations: [],
      budget_exhausted: false,
    },
    verification_results: [
      {
        command_alias: "verify",
        exit_code: 0,
        stdout_tail: "ok",
        stderr_tail: "",
        duration_ms: 1,
        passed: true,
      },
    ],
    git_info: {
      base_commit_sha: "base",
      task_commit_sha: "task",
      diff_stat: "",
      patch_fingerprint: "sha256_legacy",
    },
  });
}

describe("TASK-P1.70 schema：新旧证据解析", () => {
  it("P170-S1：旧证据（无 executable/args/command_binding）仍通过 schema 解析", () => {
    const parsed = legacySixFieldBundle();
    expect(parsed.verification_results[0]!.executable).toBeUndefined();
    expect(parsed.verification_results[0]!.args).toBeUndefined();
    expect(parsed.command_binding).toBeUndefined();
  });

  it("P170-S2：新证据含形状与绑定字段可通过 schema 解析", () => {
    const parsed = evidenceBundleSchema.parse({
      ...legacySixFieldBundle(),
      evidence_id: "evi_new_p170",
      verification_results: [
        {
          command_alias: "verify",
          exit_code: 0,
          stdout_tail: "ok",
          stderr_tail: "",
          duration_ms: 1,
          passed: true,
          executable: "node",
          args: ["-e", "process.exit(0)"],
        },
      ],
      command_binding: {
        approved_commands_canonical: canonicalizeJson([
          {
            alias: "verify",
            executable: "node",
            args: ["-e", "process.exit(0)"],
          },
        ]),
        executed_commands_canonical: canonicalizeJson([
          {
            alias: "verify",
            executable: "node",
            args: ["-e", "process.exit(0)"],
          },
        ]),
      },
    });
    expect(parsed.verification_results[0]!.executable).toBe("node");
    expect(parsed.verification_results[0]!.args).toEqual([
      "-e",
      "process.exit(0)",
    ]);
    expect(parsed.command_binding?.approved_commands_canonical).toBeTruthy();
  });
});

describe("TASK-P1.70 签名：新字段纳入载荷", () => {
  it("P170-SIG1：篡改 args 后验签失败", () => {
    const keyPair = generateEvidenceKeyPair();
    const payload = {
      ...legacySixFieldBundle(),
      verification_results: [
        {
          command_alias: "verify",
          exit_code: 0,
          stdout_tail: "ok",
          stderr_tail: "",
          duration_ms: 1,
          passed: true,
          executable: "node",
          args: ["-e", "process.exit(0)"],
        },
      ],
      command_binding: {
        approved_commands_canonical: "approved",
        executed_commands_canonical: "executed",
      },
    };
    const sig = signEvidencePayload(payload, {
      privateKeyPem: keyPair.privateKeyPem,
    });
    const tampered = {
      ...payload,
      verification_results: [
        {
          ...payload.verification_results[0]!,
          args: ["-e", "process.exit(1)"],
        },
      ],
    };
    const result = verifyEvidenceSignature(tampered, sig, {
      publicKeyPem: keyPair.publicKeyPem,
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/hash mismatch/i);
  });

  it("P170-SIG2：篡改 command_binding 后验签失败", () => {
    const keyPair = generateEvidenceKeyPair();
    const payload = {
      ...legacySixFieldBundle(),
      command_binding: {
        approved_commands_canonical: "approved-a",
        executed_commands_canonical: "executed-a",
      },
    };
    const sig = signEvidencePayload(payload, {
      privateKeyPem: keyPair.privateKeyPem,
    });
    const tampered = {
      ...payload,
      command_binding: {
        approved_commands_canonical: "approved-ATTACK",
        executed_commands_canonical: "executed-a",
      },
    };
    const result = verifyEvidenceSignature(tampered, sig, {
      publicKeyPem: keyPair.publicKeyPem,
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/hash mismatch/i);
  });

  it("P170-SIG3：旧证据（无新字段）签名验签仍通过", () => {
    const keyPair = generateEvidenceKeyPair();
    const payload = legacySixFieldBundle();
    const sig = signEvidencePayload(payload, {
      privateKeyPem: keyPair.privateKeyPem,
    });
    const result = verifyEvidenceSignature(payload, sig, {
      publicKeyPem: keyPair.publicKeyPem,
    });
    expect(result.valid).toBe(true);
  });
});

describe("TASK-P1.70 采集集成（orchestrator）", () => {
  let repo: string;
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p170-"));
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
    safeRmSync(repo);
  });

  it(
    "P170-I1：子进程条目含 executable/args；合成条目无形状；绑定摘要与盘上批准清单 / 执行期清单一致；args 脱敏",
    { timeout: 120_000 },
    async () => {
      const backend = new MemoryVaultBackend();
      const vault = await createVault({ repoRoot: os.tmpdir(), backend });
      await vault.setSecret("P170_FIXTURE_SAMPLE_NAME", FIXTURE_SECRET);
      setActiveVault(vault);

      const contract = pendingContract("p170-shape", [
        {
          alias: "verify",
          executable: "node",
          args: [
            "-e",
            `console.log(${JSON.stringify(FIXTURE_SECRET)}); process.exit(0)`,
          ],
          expected_exit_code: 0,
          timeout_seconds: 30,
        },
      ]);
      store.save(contract);
      const approvedCanonical = canonicalizeJson(
        [...contract.verification_spec.commands]
          .map((c) => ({
            alias: c.alias,
            executable: c.executable,
            args: c.args.map((a) =>
              a.includes(FIXTURE_SECRET)
                ? a.split(FIXTURE_SECRET).join("[REDACTED]")
                : a,
            ),
          }))
          .sort((a, b) => a.alias.localeCompare(b.alias)),
      );

      await orchestrator.approve(contract.contract_id, "tina");
      const outcome = await orchestrator.execute(contract.contract_id);
      const evidence = outcome.evidence;

      const verify = evidence.verification_results.find(
        (r) => r.command_alias === "verify",
      );
      expect(verify).toBeDefined();
      expect(verify!.executable).toBe("node");
      expect(verify!.args).toBeDefined();
      expect(verify!.args!.some((a) => a.includes(FIXTURE_SECRET))).toBe(false);
      expect(verify!.args!.some((a) => a.includes("[REDACTED]"))).toBe(true);
      expect(verify!.stdout_tail.includes(FIXTURE_SECRET)).toBe(false);

      const synthetic = evidence.verification_results.find(
        (r) => r.command_alias === BASELINE_REAL_CHECK_SYNTHETIC_ALIAS,
      );
      expect(synthetic).toBeDefined();
      expect(synthetic!.executable).toBeUndefined();
      expect(synthetic!.args).toBeUndefined();

      for (const gate of REQUIRED_BASELINE_GATES) {
        const row = evidence.verification_results.find(
          (r) => r.command_alias === gate.alias,
        );
        expect(row?.executable).toBeTruthy();
        expect(Array.isArray(row?.args)).toBe(true);
      }

      expect(evidence.command_binding).toBeDefined();
      expect(evidence.command_binding!.approved_commands_canonical).toBe(
        approvedCanonical,
      );
      // 执行期含 D-A 注入的九条底线 → 与批准时单条 verify 摘要不同
      expect(evidence.command_binding!.executed_commands_canonical).not.toBe(
        evidence.command_binding!.approved_commands_canonical,
      );
      expect(
        evidence.command_binding!.executed_commands_canonical.includes(
          "verify",
        ),
      ).toBe(true);

      // 新字段纳入签名：落盘后验签通过；篡改绑定后失败
      expect(evidence.signature).toBeDefined();
      const ok = verifyEvidenceSignature(evidence, evidence.signature!);
      expect(ok.valid).toBe(true);

      const tamperedBinding = {
        ...evidence,
        command_binding: {
          approved_commands_canonical: "ATTACK",
          executed_commands_canonical:
            evidence.command_binding!.executed_commands_canonical,
        },
      };
      const bad = verifyEvidenceSignature(tamperedBinding, evidence.signature!);
      expect(bad.valid).toBe(false);
    },
  );
});
