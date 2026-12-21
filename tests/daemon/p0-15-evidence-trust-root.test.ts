import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  createMockContainerHost,
  runMockSandboxWorker,
} from "../helpers/a2-mock-execution";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import {
  squashMerge,
  assertEvidenceSignatureGate,
  MergeGateError,
  E_EVIDENCE_UNTRUSTED_KEY,
  EVIDENCE_SIGNATURE_INVALID,
  EVIDENCE_SIGNATURE_MISSING,
  resolveMergeTrustPolicyFromEnv,
} from "../../daemon/pipeline/merger";
import {
  createContractDraft,
  softwareContractSchema,
} from "../../src/lib/contract.schema";
import {
  generateEvidenceKeyPair,
  savePrivateKeyWith0400,
  signEvidencePayload,
} from "../../daemon/pipeline/evidence-signer";
import { mergeDogfoodingEvidence } from "../../scripts/dogfooding-run";

describe("TASK-P0.15 Scope A: Evidence 信任根强制与受控合并门禁", () => {
  let repo: string;
  let keyDir: string;
  let trustedKeyPair: ReturnType<typeof generateEvidenceKeyPair>;
  let attackerKeyPair: ReturnType<typeof generateEvidenceKeyPair>;
  let trustedPrivPath: string;
  let trustedPubPath: string;
  let originalPrivEnv: string | undefined;
  let originalPubEnv: string | undefined;

  beforeEach(() => {
    keyDir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p015-keys-"));
    trustedKeyPair = generateEvidenceKeyPair();
    attackerKeyPair = generateEvidenceKeyPair();

    trustedPrivPath = path.join(keyDir, "trusted-priv.pem");
    trustedPubPath = path.join(keyDir, "trusted-pub.pem");
    savePrivateKeyWith0400(trustedPrivPath, trustedKeyPair.privateKeyPem);
    fs.writeFileSync(trustedPubPath, trustedKeyPair.publicKeyPem, "utf8");

    originalPrivEnv = process.env["STAGENT_EVIDENCE_PRIVATE_KEY_PATH"];
    originalPubEnv = process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"];
    delete process.env["STAGENT_EVIDENCE_PRIVATE_KEY_PATH"];
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"];
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"];

    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p015-repo-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "audit@example.com"]);
    git(repo, ["config", "user.name", "Auditor"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, "src", "index.ts"),
      "export const val = 1;\n",
    );
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
  });

  afterEach(() => {
    if (originalPrivEnv !== undefined) {
      process.env["STAGENT_EVIDENCE_PRIVATE_KEY_PATH"] = originalPrivEnv;
    } else {
      delete process.env["STAGENT_EVIDENCE_PRIVATE_KEY_PATH"];
    }
    if (originalPubEnv !== undefined) {
      process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"] = originalPubEnv;
    } else {
      delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"];
    }
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"];
    safeRmSync(repo);
    safeRmSync(keyDir);
  });

  const setupExecutedContract = async (
    title: string,
    signerPrivPem: string,
    signerPubPem?: string,
  ) => {
    const store = new ContractStore(repo);
    const containerHost = createMockContainerHost();
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost,
      verificationContainerHost: containerHost,
    });

    const draft = createContractDraft({
      title,
      description: "p0.15 trust root test",
      acceptanceCriteria: ["verify passes"],
      writablePaths: ["src/**"],
      workerSpec: { control_mode: "SANDBOX_ENFORCED" },
      commands: [
        {
          alias: "verify",
          executable: "node",
          args: [
            "-e",
            "require('fs').writeFileSync('src/index.ts', 'export const val = 2;');process.exit(0)",
          ],
          expected_exit_code: 0,
          timeout_seconds: 30,
        },
      ],
    });

    const c = softwareContractSchema.parse({
      ...draft,
      creation_mode: "SEALED_SPEC",
      lifecycle_state: "PENDING_APPROVAL",
      approval: { status: "PENDING_REVIEW" },
    });
    store.save(c);

    await orchestrator.approve(c.contract_id, "auditor");
    await runMockSandboxWorker(
      orchestrator,
      c.contract_id,
      containerHost,
    );
    const worktree = path.join(
      repo,
      ".stagent",
      "worktrees",
      `task-${c.contract_id}`,
    );
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(worktree, "src", "index.ts"),
      "export const val = 2;\n",
    );

    // 临时配置私钥用于执行签名
    process.env["STAGENT_EVIDENCE_PRIVATE_KEY_PEM"] = signerPrivPem;
    if (signerPubPem) {
      process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"] = signerPubPem;
    }
    const outcome = await orchestrator.execute(c.contract_id);
    delete process.env["STAGENT_EVIDENCE_PRIVATE_KEY_PEM"];
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"];

    const updated = store.get(c.contract_id)!;
    return { contract: updated, evidence: outcome.evidence };
  };

  it("P015-P1 负向场景 1: Evidence 自带公钥自签，缺少受信任根时受控合并被 fail-closed 阻断（抛 E_EVIDENCE_UNTRUSTED_KEY）", async () => {
    // 攻击者用自己的私钥签署，并将攻击者公钥写入凭据自带字段
    const { contract, evidence } = await setupExecutedContract(
      "self-signed attacker evidence",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );

    // 确保没有配置任何受信任公钥
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"];
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"];

    // 尝试执行受控合并，预期被阻断且报 E_EVIDENCE_UNTRUSTED_KEY
    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "auditor",
        trustPolicy: { ignoreDefaultKey: true },
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(
          /trust-root missing|cannot be used as the sole trust basis/i,
        ),
      }),
    );
  });

  it("P015-P1 降级场景 2: 自带公钥在显式 allowIntegrityOnly 且非受控模式下降级为 integrity_only", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "integrity only test",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );

    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    // 显式允许降级，关闭受控合并门禁
    const res = assertEvidenceSignatureGate(evidencePath, evidence, {
      allowIntegrityOnly: true,
      enforceMergeControlledTrust: false,
      ignoreDefaultKey: true,
    });

    expect(res.trustMode).toBe("integrity_only");
    expect(res.canonicalHash).toBeTruthy();
  });

  it("P015-P2 负向场景 3: 未知密钥 / 密钥不匹配时阻断合并（抛 EVIDENCE_SIGNATURE_INVALID）", async () => {
    // 凭据用攻击者私钥签名
    const { contract, evidence } = await setupExecutedContract(
      "mismatched key test",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );

    // 系统配置了预期的合法受信任公钥
    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "auditor",
        expectedPublicKey: trustedKeyPair.publicKeyPem,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: EVIDENCE_SIGNATURE_INVALID,
        message: expect.stringMatching(
          /invalid against configured trust root|wrong key|mismatch/i,
        ),
      }),
    );
  });

  it("P015-P2 负向场景 4: 伪造信任来源（声称受信 keyId 但实际公钥非受信）阻断合并", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "forged origin test",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );

    // 篡改 signature 记录声称自己为 default-ed25519-root
    const sigPath = path.join(
      repo,
      ".stagent",
      "signatures",
      `${contract.contract_id}-${evidence.evidence_id}.sig`,
    );
    const sigObj = JSON.parse(fs.readFileSync(sigPath, "utf8"));
    sigObj.key_id = "trusted-root-system-key";
    fs.writeFileSync(sigPath, JSON.stringify(sigObj, null, 2), "utf8");

    // 系统配置了真实受信任公钥
    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "auditor",
        expectedPublicKey: trustedKeyPair.publicKeyPem,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: EVIDENCE_SIGNATURE_INVALID,
      }),
    );
  });

  it("P015-P2 负向场景 5: 载荷变更（签名后篡改 Evidence 内容）阻断合并", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "payload tampered test",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );

    // 恶意篡改 Evidence 磁盘文件中的 verdict 结果
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );
    const raw = JSON.parse(fs.readFileSync(evidencePath, "utf8"));
    raw.verdict.summary = "ATTACKER_ALTERED_SUMMARY";
    fs.writeFileSync(evidencePath, JSON.stringify(raw, null, 2), "utf8");

    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "auditor",
        expectedPublicKey: trustedKeyPair.publicKeyPem,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: EVIDENCE_SIGNATURE_INVALID,
        message: expect.stringMatching(/tampered|hash mismatch/i),
      }),
    );
  });

  it("P015-P2 负向场景 6: 签名密文损坏阻断合并", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "corrupted signature test",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );

    const sigPath = path.join(
      repo,
      ".stagent",
      "signatures",
      `${contract.contract_id}-${evidence.evidence_id}.sig`,
    );
    const sigObj = JSON.parse(fs.readFileSync(sigPath, "utf8"));
    sigObj.signature = "INVALID" + sigObj.signature.slice(7);
    fs.writeFileSync(sigPath, JSON.stringify(sigObj, null, 2), "utf8");

    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );
    const raw = JSON.parse(fs.readFileSync(evidencePath, "utf8"));
    raw.signature = sigObj;
    fs.writeFileSync(evidencePath, JSON.stringify(raw, null, 2), "utf8");

    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "auditor",
        expectedPublicKey: trustedKeyPair.publicKeyPem,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: EVIDENCE_SIGNATURE_INVALID,
      }),
    );
  });

  it("P015-P2 负向场景 7: Contract 错绑阻断合并", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "contract mismatch test",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );

    // 传入不存在的或错配的 contractId
    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: "contract-different-12345",
        evidence,
        reviewer: "auditor",
        expectedPublicKey: trustedKeyPair.publicKeyPem,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: "E_CONTRACT_NOT_FOUND",
      }),
    );
  });

  it("P015-P2 负向场景 8: Candidate Commit 错绑阻断合并", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "candidate commit mismatch test",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );

    // 人为篡改任务 worktree 分支引入新的提交，导致 task_commit_sha 与分支 HEAD 不符
    const worktree = path.join(
      repo,
      ".stagent",
      "worktrees",
      `task-${contract.contract_id}`,
    );
    fs.writeFileSync(
      path.join(worktree, "src", "extra.ts"),
      "export const extra = true;\n",
    );
    git(worktree, ["add", "."]);
    git(worktree, ["commit", "-q", "-m", "unauthorized commit advancing HEAD"]);

    await expect(
      squashMerge({
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "auditor",
        expectedPublicKey: trustedKeyPair.publicKeyPem,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: expect.stringMatching(
          /E_EVIDENCE_FINGERPRINT_MISMATCH|E_EVIDENCE_STALE/,
        ),
      }),
    );
  });

  it("P015-P3 正向流程: 配置合法可信密钥路径时顺利通过受控合并并留痕", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "trusted root valid flow",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );

    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    // 直接调用门禁：返回 trustMode === 'trusted'
    const gateRes = assertEvidenceSignatureGate(evidencePath, evidence, {
      expectedPublicKey: trustedKeyPair.publicKeyPem,
    });
    expect(gateRes.trustMode).toBe("trusted");
    expect(gateRes.canonicalHash).toBe(evidence.signature?.canonical_hash);

    // 调用 squashMerge 顺利完成合入
    const mergeResult = await squashMerge({
      repoRoot: repo,
      contractId: contract.contract_id,
      evidence,
      reviewer: "auditor",
      expectedPublicKey: trustedKeyPair.publicKeyPem,
    });

    expect(mergeResult.commitSha).toBeTruthy();
    expect(mergeResult.contract.lifecycle_state).toBe("MERGED");

    const commitMsg = git(repo, ["log", "-1", "--pretty=%B"]);
    expect(commitMsg).toContain(
      `Evidence-Sha256: ${evidence.signature?.canonical_hash}`,
    );
    expect(commitMsg).toContain(
      `Evidence-Signature: ${evidence.signature?.signature}`,
    );
  });

  it("P015-STRICT-P1 严格模式仅信任显式专用公钥路径并可通过合并", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "strict trusted root valid flow",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    const gateRes = assertEvidenceSignatureGate(evidencePath, evidence, {
      strictTrustRoot: true,
      trustedPublicKeyPath: trustedPubPath,
    });
    expect(gateRes.trustMode).toBe("trusted");

    const mergeResult = await squashMerge({
      repoRoot: repo,
      contractId: contract.contract_id,
      evidence,
      reviewer: "auditor",
      trustPolicy: {
        strictTrustRoot: true,
        trustedPublicKeyPath: trustedPubPath,
      },
    });
    expect(mergeResult.contract.lifecycle_state).toBe("MERGED");
  });

  it("P015-STRICT-P2 严格模式排除环境变量扩根（旧行为保留）", async () => {
    const attackerPubPath = path.join(keyDir, "attacker-pub.pem");
    fs.writeFileSync(attackerPubPath, attackerKeyPair.publicKeyPem, "utf8");
    const { contract, evidence } = await setupExecutedContract(
      "strict env expansion rejected",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"] = attackerPubPath;
    process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"] =
      attackerKeyPair.publicKeyPem;

    // 未启用严格模式时，环境变量扩根仍按旧语义生效
    const legacy = assertEvidenceSignatureGate(evidencePath, evidence, {
      ignoreDefaultKey: true,
    });
    expect(legacy.trustMode).toBe("trusted");

    // 严格模式仅信任显式专用公钥，忽略环境变量扩根
    expect(() =>
      assertEvidenceSignatureGate(evidencePath, evidence, {
        strictTrustRoot: true,
        trustedPublicKeyPath: trustedPubPath,
      }),
    ).toThrowError(
      expect.objectContaining({ code: EVIDENCE_SIGNATURE_INVALID }),
    );
  });

  it("P015-STRICT-P3 严格模式无显式公钥时 fail-closed，即使 env/自带公钥可用", async () => {
    const attackerPubPath = path.join(keyDir, "attacker-pub.pem");
    fs.writeFileSync(attackerPubPath, attackerKeyPair.publicKeyPem, "utf8");
    const { contract, evidence } = await setupExecutedContract(
      "strict missing explicit root",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"] = attackerPubPath;
    process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"] =
      attackerKeyPair.publicKeyPem;

    expect(() =>
      assertEvidenceSignatureGate(evidencePath, evidence, {
        strictTrustRoot: true,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(
          /requires exactly one explicit trusted public key/i,
        ),
      }),
    );
  });

  it("P015-STRICT-P4 严格模式公钥路径缺失/空/不可读/无效 PEM 均 fail-closed", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "strict invalid key sources",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );
    const strictPolicy = (keyPath: string) => ({
      strictTrustRoot: true,
      trustedPublicKeyPath: keyPath,
    });

    expect(() =>
      assertEvidenceSignatureGate(
        evidencePath,
        evidence,
        strictPolicy(path.join(keyDir, "missing-pub.pem")),
      ),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(/not found/i),
      }),
    );

    const emptyPubPath = path.join(keyDir, "empty-pub.pem");
    fs.writeFileSync(emptyPubPath, "  \n", "utf8");
    expect(() =>
      assertEvidenceSignatureGate(
        evidencePath,
        evidence,
        strictPolicy(emptyPubPath),
      ),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(/is empty/i),
      }),
    );

    const unreadablePubPath = path.join(keyDir, "dir-as-pub.pem");
    fs.mkdirSync(unreadablePubPath);
    expect(() =>
      assertEvidenceSignatureGate(
        evidencePath,
        evidence,
        strictPolicy(unreadablePubPath),
      ),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(/unreadable/i),
      }),
    );

    const invalidPubPath = path.join(keyDir, "invalid-pub.pem");
    fs.writeFileSync(invalidPubPath, "not a public key", "utf8");
    expect(() =>
      assertEvidenceSignatureGate(
        evidencePath,
        evidence,
        strictPolicy(invalidPubPath),
      ),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(
          /public key PEM|invalid Ed25519 public key/i,
        ),
      }),
    );
  });

  it("P015-STRICT-P5 严格模式拒绝冲突的多个显式公钥", async () => {
    const attackerPubPath = path.join(keyDir, "attacker-pub.pem");
    fs.writeFileSync(attackerPubPath, attackerKeyPair.publicKeyPem, "utf8");
    const { contract, evidence } = await setupExecutedContract(
      "strict conflicting keys",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    expect(() =>
      assertEvidenceSignatureGate(evidencePath, evidence, {
        strictTrustRoot: true,
        expectedPublicKey: trustedKeyPair.publicKeyPem,
        trustedPublicKeyPath: attackerPubPath,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(
          /conflicting explicit trusted public keys/i,
        ),
      }),
    );
  });

  it("P015-STRICT-P6 严格模式禁止 integrity-only 降级", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "strict no integrity-only",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    expect(() =>
      assertEvidenceSignatureGate(evidencePath, evidence, {
        strictTrustRoot: true,
        trustedPublicKeyPath: trustedPubPath,
        allowIntegrityOnly: true,
        enforceMergeControlledTrust: false,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: E_EVIDENCE_UNTRUSTED_KEY,
        message: expect.stringMatching(/forbids integrity-only/i),
      }),
    );
  });

  it("P015-STRICT-P7 严格模式排除默认全局公钥", async () => {
    const fakeHome = fs.mkdtempSync(
      path.join(os.tmpdir(), "stagent-p015-home-"),
    );
    const fakeDefaultKeyDir = path.join(fakeHome, ".stagent", "keys");
    fs.mkdirSync(fakeDefaultKeyDir, { recursive: true });
    fs.writeFileSync(
      path.join(fakeDefaultKeyDir, "evidence-ed25519.pub.pem"),
      attackerKeyPair.publicKeyPem,
      "utf8",
    );
    const originalHome = process.env["HOME"];
    const originalUserProfile = process.env["USERPROFILE"];
    const { contract, evidence } = await setupExecutedContract(
      "strict default key excluded",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );
    const evidencePath = path.join(
      repo,
      ".stagent",
      "evidence",
      `${contract.contract_id}-${evidence.evidence_id}.json`,
    );

    try {
      process.env["HOME"] = fakeHome;
      // os.homedir() 使用平台对应的主目录变量；Windows 使用 USERPROFILE。
      process.env["USERPROFILE"] = fakeHome;
      // 非严格模式会信任该默认全局公钥（验证测试夹具生效）
      const legacy = assertEvidenceSignatureGate(evidencePath, evidence, {
        ignoreDefaultKey: false,
      });
      expect(legacy.trustMode).toBe("trusted");

      // 严格模式只信任显式专用公钥，不读取默认全局公钥
      expect(() =>
        assertEvidenceSignatureGate(evidencePath, evidence, {
          strictTrustRoot: true,
          trustedPublicKeyPath: trustedPubPath,
        }),
      ).toThrowError(
        expect.objectContaining({ code: EVIDENCE_SIGNATURE_INVALID }),
      );
    } finally {
      if (originalHome === undefined) {
        delete process.env["HOME"];
      } else {
        process.env["HOME"] = originalHome;
      }
      if (originalUserProfile === undefined) {
        delete process.env["USERPROFILE"];
      } else {
        process.env["USERPROFILE"] = originalUserProfile;
      }
      safeRmSync(fakeHome);
    }
  });

  it("P015-STRICT-P8 共享策略仅由服务端环境显式启用并绑定公钥", () => {
    expect(
      resolveMergeTrustPolicyFromEnv({} as NodeJS.ProcessEnv),
    ).toBeUndefined();
    expect(
      resolveMergeTrustPolicyFromEnv({
        STAGENT_EVIDENCE_STRICT_TRUST: "0",
        STAGENT_EVIDENCE_PUBLIC_KEY_PATH: trustedPubPath,
      } as NodeJS.ProcessEnv),
    ).toBeUndefined();
    expect(
      resolveMergeTrustPolicyFromEnv({
        STAGENT_EVIDENCE_STRICT_TRUST: "1",
        STAGENT_EVIDENCE_PUBLIC_KEY_PATH: trustedPubPath,
      } as NodeJS.ProcessEnv),
    ).toEqual({
      strictTrustRoot: true,
      trustedPublicKeyPath: trustedPubPath,
    });
    expect(
      resolveMergeTrustPolicyFromEnv({
        STAGENT_EVIDENCE_STRICT_TRUST: "true",
        STAGENT_EVIDENCE_PUBLIC_KEY_PEM: trustedKeyPair.publicKeyPem,
      } as NodeJS.ProcessEnv),
    ).toEqual({
      strictTrustRoot: true,
      expectedPublicKey: trustedKeyPair.publicKeyPem.trim(),
    });
    expect(
      resolveMergeTrustPolicyFromEnv({
        STAGENT_EVIDENCE_STRICT_TRUST: "1",
      } as NodeJS.ProcessEnv),
    ).toEqual({ strictTrustRoot: true });
    // 请求体即使携带同名字段，也不是环境配置，不得启用严格模式。
    expect(
      resolveMergeTrustPolicyFromEnv({
        STAGENT_EVIDENCE_STRICT_TRUST: "0",
        trustPolicy: { strictTrustRoot: true },
      } as unknown as NodeJS.ProcessEnv),
    ).toBeUndefined();
    expect(
      resolveMergeTrustPolicyFromEnv({
        STAGENT_EVIDENCE_STRICT_TRUST: " TRUE ",
        STAGENT_EVIDENCE_PUBLIC_KEY_PATH: ` ${trustedPubPath} `,
      } as NodeJS.ProcessEnv),
    ).toEqual({
      strictTrustRoot: true,
      trustedPublicKeyPath: trustedPubPath,
    });
  });

  it("P2-CLI-STRICT-P1 dogfooding 合并调用传入共享严格策略并成功验签", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "dogfooding strict trust accepted",
      trustedKeyPair.privateKeyPem,
      trustedKeyPair.publicKeyPem,
    );

    const result = await mergeDogfoodingEvidence(
      {
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "local-user",
      },
      squashMerge,
      {
        STAGENT_EVIDENCE_STRICT_TRUST: "1",
        STAGENT_EVIDENCE_PUBLIC_KEY_PATH: trustedPubPath,
      } as NodeJS.ProcessEnv,
    );

    expect(result.contract.lifecycle_state).toBe("MERGED");
  });

  it("P2-CLI-STRICT-P2 dogfooding 严格模式缺少显式公钥时 fail-closed", async () => {
    const { contract, evidence } = await setupExecutedContract(
      "dogfooding strict trust missing root",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"];
    delete process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"];

    await expect(
      mergeDogfoodingEvidence(
        {
          repoRoot: repo,
          contractId: contract.contract_id,
          evidence,
          reviewer: "local-user",
        },
        squashMerge,
        { STAGENT_EVIDENCE_STRICT_TRUST: "1" } as NodeJS.ProcessEnv,
      ),
    ).rejects.toThrowError(
      expect.objectContaining({ code: E_EVIDENCE_UNTRUSTED_KEY }),
    );
  });

  it("P2-CLI-COMPAT-P1 严格开关关闭时 dogfooding 保持旧环境公钥信任语义", async () => {
    const attackerPubPath = path.join(keyDir, "attacker-pub.pem");
    fs.writeFileSync(attackerPubPath, attackerKeyPair.publicKeyPem, "utf8");
    const { contract, evidence } = await setupExecutedContract(
      "dogfooding legacy trust compatibility",
      attackerKeyPair.privateKeyPem,
      attackerKeyPair.publicKeyPem,
    );
    process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"] = attackerPubPath;

    const result = await mergeDogfoodingEvidence(
      {
        repoRoot: repo,
        contractId: contract.contract_id,
        evidence,
        reviewer: "local-user",
      },
      squashMerge,
      {
        STAGENT_EVIDENCE_STRICT_TRUST: "0",
        STAGENT_EVIDENCE_PUBLIC_KEY_PATH: trustedPubPath,
      } as NodeJS.ProcessEnv,
    );

    expect(result.contract.lifecycle_state).toBe("MERGED");
  });
});
