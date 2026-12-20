import { z } from "zod";
import {
  verifyEvidenceSignature,
  getDefaultPublicKeyPath,
  type EvidenceSignatureRecord,
} from "./evidence-signer";
import fs from "node:fs";
import path from "node:path";
import { createHash, createPublicKey } from "node:crypto";
import { ContractStore } from "./contract-store";
import {
  archiveContractRecords,
  compensateContractRecordsArchive,
  enqueueArchiveRetry,
  removeArchiveRetryTask,
  recoverAndCompensatePendingArchives,
  type RecordsArchiveCompensationResult,
  type ArchiveRetryTask,
  type ArchiveSelfHealingResult,
} from "./records-archive";
import {
  publicDeliveryCopy,
  H2_TERMINAL_SCHEME,
} from "../../src/lib/state/terminal-delivery-closure";
import { readStateFile } from "../guard/state-store";
import type { SoftwareContract } from "../../src/lib/contract.schema";
import { assertApprovalBinding } from "../../src/lib/state-machine";
import {
  evidenceBundleSchema,
  type EvidenceBundle,
} from "../../src/lib/evidence.schema";
import {
  execGit,
  getWorktreePath,
  removeTaskWorktree,
} from "../git/worktree-manager";
import { assertEvidenceIntegrity } from "../guard/evidence-integrity";
import { verifySandboxWitness } from "../worker/sandbox/container-host";
import {
  getDefaultWitnessNonceStore,
  WitnessNonceError,
} from "./sandbox-witness-nonce";
import {
  E_OUT_OF_SCOPE,
  E_OUT_OF_SCOPE_UNTRACKED,
  describeCandidateViolations,
  enforceCandidateScope,
  type CandidateScopeReport,
} from "./candidate-scope-audit";
import {
  describeUntrackedViolations,
  enforceUntrackedScope,
} from "./untracked-scope-guard";
import {
  graveyardBlockMessage,
  graveyardViolationTags,
  prepareDispatchGate,
  scanWorktreeGraveyard,
} from "../guard/graveyard-wiring";
import type { FileSystemScope } from "../../src/lib/scope";
import {
  contractLockPath,
  withContractLock,
  withTargetBranchLock,
  InvalidStateTransitionError,
} from "../core/contract-mutex";

/**
 * Evidence 核销与 Squash-Merge（规范 TASK-D.2 / §5.2）。
 * 门禁：合同 AUDITED + verdict PASSED + can_merge=true + 非 STALE + 证据快照存在。
 */
export interface MergeOptions {
  repoRoot: string;
  contractId: string;
  evidence: EvidenceBundle;
  reviewer: string;
  /** TASK-P0.15 Scope A: 预期的受信公钥 PEM，或受信公钥策略 */
  expectedPublicKey?: string | undefined;
  trustPolicy?: EvidenceTrustPolicy | undefined;
}

export interface MergeResult {
  commitSha: string;
  commitMessage: string;
  contract: SoftwareContract;
  worktreeRemoved: boolean;
  /** P.1 User-First Discard：发生冲突时是否按「用户主分支永远胜出」自动仲裁 */
  conflictResolution: "USER_FIRST_DISCARD" | null;
  /** AI 改动全部被用户版本覆盖，没有可提交内容（不是错误，需向用户白话说明） */
  nothingToMerge: boolean;
  /** nothingToMerge 时的白话提示 */
  message?: string | undefined;
  /** TASK-C.12d/e：MERGED 后 records 归档结果（失败则不得标交付完成） */
  recordsArchive?: {
    ok: boolean;
    records_dir: string;
    copied: string[];
    skipped?: string[];
    repaired?: string[];
    error?: string;
    /** TASK-P1.10：归档失败后 Outbox 入队也失败时的留痕（不抛出；交付保持未完成） */
    retry_enqueue_error?: string;
  };
  /**
   * TASK-H.2 方案 B：对外终态 = MERGED；
   * delivery_complete 仅在 archive_ok 时为 true，失败不得伪造成功文案。
   */
  deliveryTerminal?: {
    scheme: "B_MERGED_IS_TERMINAL";
    lifecycle_state: "MERGED";
    label: string;
    delivery_complete: boolean;
  };
}

export class MergeGateError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(`[${code}] ${message}`);
    this.name = "MergeGateError";
    this.code = code;
  }
}

/**
 * TASK-P0.1：证据合同版本缺失或与当前合同版本不符（runtime-contract-and-safety.md §8.1）。
 * 字段缺失（旧证据 / 版本不可确认）同样使用本码：缺失即「无法确认与当前合同一致」。
 */
export const E_EVIDENCE_REVISION_MISMATCH = "E_EVIDENCE_REVISION_MISMATCH";

/**
 * TASK-P1.2: Evidence Ed25519 签名与防篡改门禁错误码
 * - EVIDENCE_SIGNATURE_MISSING: 缺失签名文件与内嵌凭据
 * - EVIDENCE_SIGNATURE_INVALID: 签名损坏、公钥不匹配或内容遭篡改
 */
export const EVIDENCE_SIGNATURE_MISSING = "EVIDENCE_SIGNATURE_MISSING";
export const EVIDENCE_SIGNATURE_INVALID = "EVIDENCE_SIGNATURE_INVALID";
/** TASK-P0.15 Scope A: 缺少受信任根或尝试以自带公钥单方授权受控合并 */
export const E_EVIDENCE_UNTRUSTED_KEY = "E_EVIDENCE_UNTRUSTED_KEY";

export interface EvidenceTrustPolicy {
  /** 显式指定的受信任公钥 PEM 字符串 */
  expectedPublicKey?: string | undefined;
  /** 显式指定的受信任公钥 PEM 列表 */
  trustedPublicKeys?: string[] | undefined;
  /** 显式指定的受信任公钥文件路径 */
  trustedPublicKeyPath?: string | undefined;
  /** 是否允许降级为仅完整性校验（integrity-only）；受控合并默认强制要求可信根，降级模式严禁授权受控合并 */
  allowIntegrityOnly?: boolean | undefined;
  /** 是否强制执行受控合并信任检查（默认为 true） */
  enforceMergeControlledTrust?: boolean | undefined;
  /** 是否跳过本地默认公钥扫描（用于无根/隔离测试场景） */
  ignoreDefaultKey?: boolean | undefined;
  /**
   * 严格信任根隔离：仅信任本策略显式指定的唯一 Ed25519 公钥。
   * 启用后忽略 STAGENT_EVIDENCE_PUBLIC_KEY_PEM/PATH 与默认全局公钥，
   * 禁止 integrity-only 降级，且显式公钥缺失/不可读/无效时 fail-closed。
   * 缺省 false：保持既有信任集合与回退语义不变。
   */
  strictTrustRoot?: boolean | undefined;
}

/**
 * P2-EVIDENCE-TRUST-ISOLATION：统一解析所有合并入口的服务端信任策略。
 * 只负责启用开关与绑定显式公钥；公钥有效性、缺失及冲突由签名门禁 fail-closed 判定。
 * 未启用严格模式返回 undefined，以保持既有非严格信任语义。
 */
export function resolveMergeTrustPolicyFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): EvidenceTrustPolicy | undefined {
  const flag = env["STAGENT_EVIDENCE_STRICT_TRUST"]?.trim().toLowerCase();
  if (flag !== "1" && flag !== "true") return undefined;

  const pem = env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"]?.trim();
  const keyPath = env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"]?.trim();
  const policy: EvidenceTrustPolicy = { strictTrustRoot: true };
  if (pem) policy.expectedPublicKey = pem;
  if (keyPath) policy.trustedPublicKeyPath = keyPath;
  return policy;
}

export interface EvidenceSignatureGateResult {
  signatureRecord: EvidenceSignatureRecord;
  canonicalHash: string;
  trustMode: "trusted" | "integrity_only";
  trustedKeyId?: string | undefined;
}

/** TASK-P0.1：合并时承认的受控档位（字符串不构成执行受控的真实性证明，见 P0-3） */
const MERGEABLE_CONTROL_MODES: ReadonlySet<string> = new Set([
  "GATEWAY_ENFORCED",
  "SANDBOX_ENFORCED",
]);

/**
 * TASK-P0.1 第二道封锁：合并时独立重核 Evidence 的控制模式与合同版本。
 * - 控制模式缺失 / `UNCONTROLLED_EXTERNAL` / 未知值 → `E_CANNOT_MERGE`
 * - `contract_revision` 缺失 / 与当前合同版本不符 → `E_EVIDENCE_REVISION_MISMATCH`
 * 旧证据仍可被 Schema 读取与展示，只是在这里不可合并。
 */
/**
 * TASK-P0.4 第二道封锁（合并时）：独立核验 Evidence 快照中的测试完整性记录 (test_integrity)。
 * 从磁盘快照读取，不信任内存状态：
 * 1. 若证据声明了豁免 (exemption: true)，核验合同是否确实声明了 allow_baseline_test_mutation: true。防伪造豁免。
 * 2. 若修改或删除了既有测试文件且未获豁免，必须满足 baseline_rerun_passed === true。
 * 3. 否则按 failure_code (E_TEST_BASELINE_REGRESSION / E_TEST_BASELINE_UNAVAILABLE) 抛出 MergeGateError 阻断合并。
 */
/**
 * TASK-P1.2: PRE_MERGE 阶段强核验 Evidence Ed25519 签名与防篡改可信链。
 * 若缺失签名、签名损坏、公钥不匹配或载荷遭篡改，一律抛出 MergeGateError 阻断合流。
 */
export function assertEvidenceSignatureGate(
  evidencePath: string,
  snapshot: EvidenceBundle,
  expectedPublicKeyOrPolicy?: string | EvidenceTrustPolicy | undefined,
): EvidenceSignatureGateResult {
  const baseName = path.basename(evidencePath, ".json");
  const parentStagent = path.dirname(path.dirname(evidencePath));
  const stagentSigPath = path.join(
    parentStagent,
    "signatures",
    `${baseName}.sig`,
  );
  const subSigPath = path.join(
    path.dirname(evidencePath),
    "signatures",
    `${baseName}.sig`,
  );
  const siblingSigPath = evidencePath.replace(/\.json$/, ".sig");
  const sigPath = fs.existsSync(stagentSigPath)
    ? stagentSigPath
    : fs.existsSync(subSigPath)
      ? subSigPath
      : siblingSigPath;
  let sigRecord: EvidenceSignatureRecord | undefined;

  if (fs.existsSync(sigPath)) {
    try {
      sigRecord = JSON.parse(fs.readFileSync(sigPath, "utf8"));
    } catch {
      throw new MergeGateError(
        EVIDENCE_SIGNATURE_INVALID,
        `Evidence signature file corrupted or invalid JSON: ${sigPath}`,
      );
    }
  } else if (snapshot.signature) {
    sigRecord = snapshot.signature as EvidenceSignatureRecord;
  }

  if (!sigRecord || !sigRecord.signature) {
    throw new MergeGateError(
      EVIDENCE_SIGNATURE_MISSING,
      `Evidence signature missing: neither independent .sig file nor embedded signature found for ${evidencePath}`,
    );
  }

  const strictTrustRoot =
    typeof expectedPublicKeyOrPolicy === "object" &&
    expectedPublicKeyOrPolicy !== null &&
    expectedPublicKeyOrPolicy.strictTrustRoot === true;

  // 规范化信任策略配置
  const policy: EvidenceTrustPolicy =
    typeof expectedPublicKeyOrPolicy === "string"
      ? {
          expectedPublicKey: expectedPublicKeyOrPolicy,
          enforceMergeControlledTrust: true,
        }
      : {
          enforceMergeControlledTrust: true,
          ...(expectedPublicKeyOrPolicy ?? {}),
        };

  if (strictTrustRoot) {
    if (
      policy.allowIntegrityOnly === true ||
      policy.enforceMergeControlledTrust === false
    ) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        "Strict evidence trust policy forbids integrity-only downgrade or disabling merge-controlled trust",
      );
    }
    policy.strictTrustRoot = true;
    policy.enforceMergeControlledTrust = true;
    policy.ignoreDefaultKey = true;
    policy.allowIntegrityOnly = false;
  }

  // 汇总所有系统可信公钥来源（不可信的自带公钥严禁混入此集合）
  const trustedPublicKeys: string[] = [];
  const pushStrictPublicKey = (keyPem: string, source: string): void => {
    const trimmed = keyPem.trim();
    if (!trimmed.includes("-----BEGIN PUBLIC KEY-----")) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Strict evidence trust policy requires a public key PEM from ${source}`,
      );
    }
    try {
      const publicKey = createPublicKey(trimmed);
      if (publicKey.asymmetricKeyType !== "ed25519") {
        throw new Error("not an Ed25519 public key");
      }
    } catch {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Strict evidence trust policy has invalid Ed25519 public key from ${source}`,
      );
    }
    trustedPublicKeys.push(trimmed);
  };
  if (policy.expectedPublicKey && policy.expectedPublicKey.trim()) {
    if (strictTrustRoot) {
      pushStrictPublicKey(policy.expectedPublicKey, "expectedPublicKey");
    } else {
      trustedPublicKeys.push(policy.expectedPublicKey.trim());
    }
  }
  if (Array.isArray(policy.trustedPublicKeys)) {
    for (const key of policy.trustedPublicKeys) {
      if (typeof key === "string" && key.trim()) {
        if (strictTrustRoot) {
          pushStrictPublicKey(key, "trustedPublicKeys");
        } else {
          trustedPublicKeys.push(key.trim());
        }
      }
    }
  }
  if (policy.trustedPublicKeyPath && strictTrustRoot) {
    if (!fs.existsSync(policy.trustedPublicKeyPath)) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Strict evidence trust policy public key file not found: ${policy.trustedPublicKeyPath}`,
      );
    }
    let pKey: string;
    try {
      pKey = fs.readFileSync(policy.trustedPublicKeyPath, "utf8").trim();
    } catch {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Strict evidence trust policy public key file is unreadable: ${policy.trustedPublicKeyPath}`,
      );
    }
    if (!pKey) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Strict evidence trust policy public key file is empty: ${policy.trustedPublicKeyPath}`,
      );
    }
    pushStrictPublicKey(pKey, policy.trustedPublicKeyPath);
  } else if (
    policy.trustedPublicKeyPath &&
    fs.existsSync(policy.trustedPublicKeyPath)
  ) {
    try {
      const pKey = fs.readFileSync(policy.trustedPublicKeyPath, "utf8").trim();
      if (pKey) trustedPublicKeys.push(pKey);
    } catch {
      // ignore read error
    }
  }
  if (!strictTrustRoot) {
    if (process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"]) {
      const envPem = process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PEM"].trim();
      if (envPem) trustedPublicKeys.push(envPem);
    }
    if (process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"]) {
      const envPath = process.env["STAGENT_EVIDENCE_PUBLIC_KEY_PATH"].trim();
      if (fs.existsSync(envPath)) {
        try {
          const envKey = fs.readFileSync(envPath, "utf8").trim();
          if (envKey) trustedPublicKeys.push(envKey);
        } catch {
          // ignore read error
        }
      }
    }
  }
  // 系统默认公钥路径（若已落盘并且存在，作为本机受信任根之一）
  if (!strictTrustRoot && !policy.ignoreDefaultKey) {
    try {
      const defaultPubPath = getDefaultPublicKeyPath();
      if (fs.existsSync(defaultPubPath)) {
        const defKey = fs.readFileSync(defaultPubPath, "utf8").trim();
        if (defKey) trustedPublicKeys.push(defKey);
      }
    } catch {
      // ignore
    }
  }

  if (strictTrustRoot) {
    const uniqueStrictKeys = [...new Set(trustedPublicKeys)];
    if (uniqueStrictKeys.length !== 1) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        uniqueStrictKeys.length === 0
          ? "Strict evidence trust policy requires exactly one explicit trusted public key"
          : "Strict evidence trust policy received conflicting explicit trusted public keys",
      );
    }
    trustedPublicKeys.length = 0;
    trustedPublicKeys.push(uniqueStrictKeys[0]!);
  }

  // TASK-P0.15 Scope A: 凭据信任根强制判定
  // 当系统完全没有配置任何受信任公钥，而凭据仅提供自带 public_key 时：
  if (trustedPublicKeys.length === 0) {
    if (policy.enforceMergeControlledTrust !== false) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Evidence signature trust-root missing: merge-controlled authorization requires a configured trusted public key or explicit trust policy, but none was found. Evidence-supplied public key cannot be used as the sole trust basis for merge authorization.`,
      );
    }

    // 非受控合并下的降级分支（必须显式允许 allowIntegrityOnly）
    if (!policy.allowIntegrityOnly) {
      throw new MergeGateError(
        E_EVIDENCE_UNTRUSTED_KEY,
        `Evidence signature lacks trusted root and allowIntegrityOnly is not permitted.`,
      );
    }

    // 仅执行载荷完整性验签（integrity-only）
    const integrityResult = verifyEvidenceSignature(snapshot, sigRecord);
    if (!integrityResult.valid) {
      throw new MergeGateError(
        EVIDENCE_SIGNATURE_INVALID,
        `Evidence signature integrity check failed: ${integrityResult.reason}`,
      );
    }

    return {
      signatureRecord: sigRecord,
      canonicalHash: integrityResult.canonical_hash || sigRecord.canonical_hash,
      trustMode: "integrity_only",
      trustedKeyId: sigRecord.key_id,
    };
  }

  // 存在可信公钥时：逐一匹配尝试验签，必须通过任一可信公钥的密码学验证
  let lastFailureReason = "Public key mismatch against trusted public key";
  let passedResult: ReturnType<typeof verifyEvidenceSignature> | undefined;
  let matchingTrustedKey: string | undefined;

  for (const trustedKey of trustedPublicKeys) {
    const res = verifyEvidenceSignature(snapshot, sigRecord, {
      expectedPublicKeyPem: trustedKey,
      publicKeyPem: trustedKey,
    });
    if (res.valid) {
      passedResult = res;
      matchingTrustedKey = trustedKey;
      break;
    } else {
      lastFailureReason = res.reason || lastFailureReason;
    }
  }

  if (!passedResult || !passedResult.valid) {
    throw new MergeGateError(
      EVIDENCE_SIGNATURE_INVALID,
      `Evidence signature invalid against configured trust root: ${lastFailureReason}`,
    );
  }

  return {
    signatureRecord: sigRecord,
    canonicalHash: passedResult.canonical_hash || sigRecord.canonical_hash,
    trustMode: "trusted",
    trustedKeyId: sigRecord.key_id,
  };
}

export function assertEvidenceTestIntegrity(
  snapshot: EvidenceBundle,
  contract: SoftwareContract,
): void {
  const ti = snapshot.test_integrity;

  // TASK-P0.2a (P02A-P1): 封堵 if (!ti) return 放行缺口，缺失即拒并抛出 E_CANNOT_MERGE
  if (!ti) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      "Evidence missing required test_integrity record",
    );
  }

  // 结构完整性校验：若字段残缺，也必须 fail-closed 拒绝
  if (
    typeof ti.tests_modified !== "boolean" ||
    !Array.isArray(ti.modified_existing_tests) ||
    !Array.isArray(ti.deleted_existing_tests) ||
    !Array.isArray(ti.added_tests) ||
    typeof ti.exemption !== "boolean" ||
    typeof ti.baseline_rerun_triggered !== "boolean" ||
    typeof ti.baseline_rerun_passed !== "boolean" ||
    !Array.isArray(ti.restored_paths) ||
    !Array.isArray(ti.weakened_tests)
  ) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      "Evidence test_integrity record is corrupted or incomplete",
    );
  }

  // TASK-P0.13: 状态一致性校验：若声明通过但携带失败码，属于自相矛盾伪造，fail-closed 拒绝
  if (ti.baseline_rerun_passed && ti.failure_code !== undefined) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      `Evidence test_integrity is inconsistent: baseline_rerun_passed is true but failure_code is ${ti.failure_code}`,
    );
  }

  const allowMutation =
    contract.authorization.execution_permissions
      ?.allow_baseline_test_mutation === true;

  const hasExistingMutation =
    (ti.modified_existing_tests && ti.modified_existing_tests.length > 0) ||
    (ti.deleted_existing_tests && ti.deleted_existing_tests.length > 0);

  if (ti.exemption && !allowMutation) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      "Evidence claims test integrity exemption but contract does not allow baseline test mutation",
    );
  }

  if (hasExistingMutation && !allowMutation) {
    if (!ti.baseline_rerun_triggered) {
      throw new MergeGateError(
        "E_TEST_BASELINE_UNAVAILABLE",
        "Test integrity check failed: Baseline rerun was not triggered for mutated existing tests",
      );
    }
    if (!ti.baseline_rerun_passed) {
      const code = ti.failure_code ?? "E_TEST_BASELINE_REGRESSION";
      const reason =
        ti.failure_reason ?? "Baseline test rerun failed or unavailable";
      throw new MergeGateError(code, `Test integrity check failed: ${reason}`);
    }
  }

  // TASK-P0.14: 测试配置文件篡改独立门禁断言
  const allowConfigMutation =
    contract.authorization.execution_permissions?.allow_test_config_mutation ===
    true;

  if (ti.allow_test_config_mutation && !allowConfigMutation) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      "Evidence claims test config mutation exemption but contract does not allow it",
    );
  }

  const hasConfigMutation =
    ti.modified_test_configs && ti.modified_test_configs.length > 0;

  if (hasConfigMutation && !allowConfigMutation) {
    throw new MergeGateError(
      "E_TEST_CONFIG_MUTATED",
      `Test integrity check failed: Test configuration mutated without contract exemption: ${(ti.modified_test_configs ?? []).join(", ")}`,
    );
  }

  if (ti.failure_code === "E_TEST_CONFIG_MUTATED") {
    throw new MergeGateError(
      "E_TEST_CONFIG_MUTATED",
      `Test integrity check failed: ${ti.failure_reason ?? "Test configuration mutated without exemption"}`,
    );
  }
}

export function assertEvidenceControlAndRevision(
  snapshot: {
    worker_control_mode?: EvidenceBundle["worker_control_mode"] | undefined;
    contract_revision?: number | undefined;
    sandbox_witness?: EvidenceBundle["sandbox_witness"] | undefined;
    contract_id?: string | undefined;
    worker_session_id?: string | undefined;
  },
  currentContractRevision: number,
  expectedWorktreeRoot?: string,
  options?: {
    contractId?: string;
    requireNonce?: boolean;
    consumeNonce?: boolean;
  },
): void {
  const mode = snapshot.worker_control_mode;
  if (mode === undefined || !MERGEABLE_CONTROL_MODES.has(mode)) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      mode === undefined
        ? "这份验收证据没有记录施工时的控制模式，无法确认施工受控，不能合并（缺失按不受控处理）"
        : `这份验收证据记录的控制模式是 ${mode}，不是受控施工，不能合并`,
    );
  }
  const revision = snapshot.contract_revision;
  if (revision === undefined) {
    throw new MergeGateError(
      E_EVIDENCE_REVISION_MISMATCH,
      `这份验收证据没有记录对应的合同版本，无法确认它验的是当前合同（当前版本 ${currentContractRevision}），请重新验收后再合并`,
    );
  }
  if (revision !== currentContractRevision) {
    throw new MergeGateError(
      E_EVIDENCE_REVISION_MISMATCH,
      `这份验收证据对应合同版本 ${revision}，当前合同已是版本 ${currentContractRevision}，请按当前合同重新验收后再合并`,
    );
  }

  // TASK-P0.3a：SANDBOX_ENFORCED 独立核验证据内的 sandbox_witness
  if (mode === "SANDBOX_ENFORCED") {
    if (!snapshot.sandbox_witness) {
      throw new MergeGateError(
        "E_CANNOT_MERGE",
        "这份验收证据记录的控制模式是 SANDBOX_ENFORCED，但缺少沙箱执行见证（sandbox_witness），无法确认真实入箱，不能合并",
      );
    }

    // TASK-P1.4：见证 Nonce 与绑定核验
    if (options?.requireNonce === true) {
      if (
        !snapshot.sandbox_witness.nonce ||
        typeof snapshot.sandbox_witness.nonce !== "string" ||
        snapshot.sandbox_witness.nonce.trim() === ""
      ) {
        throw new MergeGateError(
          "E_CANNOT_MERGE",
          "这份验收证据记录的控制模式是 SANDBOX_ENFORCED，但缺少沙箱见证 Nonce 绑定，无法确认见证新鲜度与防重放，不能合并",
        );
      }
    }

    if (snapshot.sandbox_witness.nonce !== undefined) {
      if (
        typeof snapshot.sandbox_witness.nonce !== "string" ||
        snapshot.sandbox_witness.nonce.trim() === ""
      ) {
        throw new MergeGateError(
          "E_CANNOT_MERGE",
          "这份验收证据中的沙箱见证 Nonce 格式非法，不能合并",
        );
      }
      if (
        options?.contractId !== undefined &&
        snapshot.sandbox_witness.contract_id !== undefined &&
        snapshot.sandbox_witness.contract_id !== options.contractId
      ) {
        throw new MergeGateError(
          "E_CANNOT_MERGE",
          `沙箱见证合同绑定错配: 见证 contract_id=${snapshot.sandbox_witness.contract_id}, 当前合同=${options.contractId}，不能合并`,
        );
      }
      if (
        snapshot.sandbox_witness.contract_revision !== undefined &&
        snapshot.sandbox_witness.contract_revision !== currentContractRevision
      ) {
        throw new MergeGateError(
          "E_CANNOT_MERGE",
          `沙箱见证合同版本绑定错配: 见证 contract_revision=${snapshot.sandbox_witness.contract_revision}, 当前合同版本=${currentContractRevision}，不能合并`,
        );
      }

      if (options?.consumeNonce === true) {
        try {
          const store = getDefaultWitnessNonceStore();
          store.verifyAndConsume({
            nonce: snapshot.sandbox_witness.nonce,
            contract_id:
              options?.contractId ??
              snapshot.sandbox_witness.contract_id ??
              snapshot.contract_id ??
              "",
            contract_revision: currentContractRevision,
            worktree_root:
              expectedWorktreeRoot ?? snapshot.sandbox_witness.worktree_root,
            session_id: snapshot.sandbox_witness.session_id,
          });
        } catch (err) {
          throw new MergeGateError(
            "E_CANNOT_MERGE",
            `沙箱见证 Nonce 校验/消费失败（${err instanceof Error ? err.message : String(err)}），不能合并`,
          );
        }
      }
    }

    try {
      verifySandboxWitness(snapshot.sandbox_witness, {
        expectedWorktreeRoot,
        expectedContractId: options?.contractId ?? snapshot.contract_id,
        expectedContractRevision: currentContractRevision,
        requireNonce: options?.requireNonce,
      });
    } catch (err) {
      throw new MergeGateError(
        "E_CANNOT_MERGE",
        `这份验收证据的沙箱见证无效（${err instanceof Error ? err.message : String(err)}），不能合并`,
      );
    }
  }
}

/**
 * TASK-P0.1 候选提交绑定：任务分支 tip 必须等于证据绑定的提交。
 * 读不到分支 tip 也失败关闭（不默认放行）。
 */
async function assertCandidateCommitBound(input: {
  repoRoot: string;
  branch: string;
  snapshot: EvidenceBundle;
}): Promise<void> {
  const tip = await execGit(
    ["rev-parse", "--verify", `refs/heads/${input.branch}^{commit}`],
    input.repoRoot,
  );
  const tipSha = tip.exitCode === 0 ? tip.stdout.trim() : "";
  const bound = input.snapshot.worktree_snapshot.head_sha;
  const taskCommit = input.snapshot.git_info.task_commit_sha;
  if (tipSha === "" || tipSha !== bound || tipSha !== taskCommit) {
    throw new MergeGateError(
      "E_EVIDENCE_STALE",
      tipSha === ""
        ? `读不到任务分支 ${input.branch} 的当前提交，无法确认合并对象就是验收过的提交，已停止合并`
        : `任务分支当前提交 ${tipSha.slice(0, 12)} 与验收证据绑定的提交 ${bound.slice(0, 12)} 不一致，验收结论不再适用，请重新验收`,
    );
  }
}

/** TASK-D.3 / D-4：目标分支在施工期间前进 */
export const E_TARGET_BRANCH_ADVANCED = "E_TARGET_BRANCH_ADVANCED";

/** D-4 的二选一选项：前端据此渲染两个按钮，无需自己拼文案 */
export const TARGET_ADVANCED_OPTIONS = [
  "REPLAY_ON_CURRENT_BASELINE",
  "ABANDON_CANDIDATE",
] as const;

/**
 * 目标分支已前进。
 *
 * 继承 `MergeGateError` 以便既有错误处理路径仍能识别；额外携带 `options`，
 * 让 HTTP 层能原样透出"重演 / 放弃"两个可执行决策，而不是只给一句错误。
 */
export class TargetBranchAdvancedError extends MergeGateError {
  readonly options = TARGET_ADVANCED_OPTIONS;
  readonly targetHead: string;
  readonly baseHead: string;

  constructor(targetHead: string, baseHead: string) {
    super(
      E_TARGET_BRANCH_ADVANCED,
      `Target branch advanced since the task branched: ${baseHead} -> ${targetHead}. ` +
        `Choose REPLAY_ON_CURRENT_BASELINE or ABANDON_CANDIDATE.`,
    );
    this.name = "TargetBranchAdvancedError";
    this.targetHead = targetHead;
    this.baseHead = baseHead;
  }
}

/**
 * 合并前检查目标分支是否仍在证据记录的基线上。
 *
 * 只做"是否前进"这一个判断：不自动 rebase、不自动放弃。
 * 传入的 `baseCommitSha` 来自证据快照，而不是合同——证据才是"这份结论对应
 * 哪次基线"的事实来源，合同里的分支名只用于定位当前 tip。
 */
export async function assertTargetBranchNotAdvanced(options: {
  repoRoot: string;
  baseBranch: string;
  baseCommitSha: string;
}): Promise<void> {
  const tip = await execGit(
    ["rev-parse", options.baseBranch],
    options.repoRoot,
  );
  if (tip.exitCode !== 0) {
    throw new MergeGateError(
      "E_TARGET_BRANCH_MISSING",
      `Cannot resolve target branch ${options.baseBranch}: ${tip.stderr.trim()}`,
    );
  }
  const targetHead = tip.stdout.trim();
  if (options.baseCommitSha && targetHead !== options.baseCommitSha) {
    throw new TargetBranchAdvancedError(targetHead, options.baseCommitSha);
  }
}

/**
 * 合并前置检查：主工作区必须干净（E_MAIN_TREE_DIRTY）。
 *
 * squash merge 直接在主工作树上落盘并暂存；若主树存在未提交/未跟踪改动，
 * 这些无关改动会被卷入带 Stagent Trailer 的审计提交，或与任务分支冲突导致
 * 合并中断在现场。因此合并前强制 `git status --porcelain` 为空。
 *
 * 例外：`.stagent/` 是 Daemon 自身的运行态目录（合同/证据/Worktree 元数据），
 * 不参与业务代码审计，从脏检查中排除。
 */
export async function assertMainTreeClean(repoRoot: string): Promise<void> {
  // -uall：展开未跟踪目录内的具体文件，诊断信息更精确
  const status = await execGit(["status", "--porcelain", "-uall"], repoRoot);
  if (status.exitCode !== 0) {
    throw new MergeGateError(
      "E_GIT_STATUS_FAILED",
      `git status failed: ${status.stderr || status.stdout}`,
    );
  }
  const dirty = status.stdout
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => {
      // porcelain 行格式："XY <path>"（重命名为 "XY <orig> -> <new>"）
      // 保留行首空格，避免 ` M styles.css` 被 trim 后 slice(3) 成 tyles.css
      if (line.length < 4) return "";
      let p = line.slice(3);
      const arrow = p.indexOf(" -> ");
      if (arrow >= 0) p = p.slice(arrow + 4);
      return p.replace(/^"|"$/g, "").replace(/\/$/, "");
    })
    .filter((p) => p !== "" && p !== ".stagent" && !p.startsWith(".stagent/"));

  if (dirty.length > 0) {
    throw new MergeGateError(
      "E_MAIN_TREE_DIRTY",
      `主工作区存在 ${dirty.length} 处未提交/未跟踪改动，已阻断合并：请先 commit 或 stash 主树后再核销（${dirty
        .slice(0, 5)
        .join(", ")}${dirty.length > 5 ? ", ..." : ""}）`,
    );
  }
}

/** 标准 Git Trailer（§5.2，字段顺序固定） */
export interface MergeCommitMessageOptions {
  /**
   * 证据文件**字节**的 SHA-256（与 `shasum -a 256 <evidence>.json` 同源）。
   */
  evidenceHash?: string | undefined;
  /** TASK-P1.2: Evidence RFC 8785 规范化载荷 SHA-256 哈希 */
  evidenceSha256?: string | undefined;
  /** TASK-P1.2: Evidence Ed25519 签名密文 */
  evidenceSignature?: string | undefined;
}

export function buildMergeCommitMessage(
  contract: SoftwareContract,
  evidence: EvidenceBundle,
  reviewer: string,
  conflictResolution: "USER_FIRST_DISCARD" | null = null,
  options: MergeCommitMessageOptions = {},
): string {
  const trailers = [`Stagent-Contract-ID: ${contract.contract_id}`];
  // TASK-L.13：方案条目 Trailer（超长截断为合同号；全量进 changelog）
  const schemeItems = resolveSchemeItemsTrailerValue(
    contract.contract_id,
    contract.supervisor_metadata?.scheme_item_ids,
  );
  if (schemeItems.value !== null) {
    trailers.push(`Stagent-Scheme-Items: ${schemeItems.value}`);
  }
  trailers.push(`Stagent-Evidence-ID: ${evidence.evidence_id}`);
  if (options.evidenceSha256) {
    trailers.push(`Evidence-Sha256: ${options.evidenceSha256}`);
  }
  if (options.evidenceSignature) {
    trailers.push(`Evidence-Signature: ${options.evidenceSignature}`);
  }
  if (options.evidenceHash) {
    trailers.push(`Stagent-Evidence-Hash: ${options.evidenceHash}`);
  }
  trailers.push(
    `Stagent-Verdict: ${evidence.verdict.status}`,
    // 合并时的审批事实（AUDITED 态恒为 APPROVED，写进提交便于事后核对
    // 「这条提交是谁批的、批的时候是什么状态」，无需回查 .stagent/）
    `Stagent-Approval-Status: ${contract.approval.status}`,
    `Reviewed-By: ${reviewer}`,
  );
  // 测试完整性留痕：任务修改过测试文件时，审计提交中显式标记
  if (evidence.tests_modified === true) {
    trailers.push("Stagent-Tests-Modified: true");
  }
  if (evidence.manual_confirmation) {
    trailers.push(
      `Stagent-Manual-Confirmation-Actor: ${evidence.manual_confirmation.actor}`,
    );
    trailers.push(
      `Stagent-Manual-Confirmation-Confirmed-At: ${evidence.manual_confirmation.confirmed_at}`,
    );
  }
  return [
    `feat(${contract.contract_id.replace(/^contract_/, "")}): ${contract.intent.title}`,
    "",
    "由 Stagent 受限执行并通过全部门禁验证。",
    ...(conflictResolution
      ? [
          "冲突处理：以用户主分支版本为准，Worker 冲突改动已丢弃（User-First Discard）。",
        ]
      : []),
    "",
    ...trailers,
  ].join("\n");
}

/**
 * Git Trailer 尺寸红线（TASK-D.2b）：**单条 ≤512 字节，合计 ≤4KB**。
 *
 * 差异说明：架构规范 §5.2 写的是「单条 1024 / 合计 4096」，任务规范
 * TASK-D.2b 与本次指令要求「单条 512 / 合计 4KB」。两者在单条上限上不一致，
 * 本实现取**更严格**的 512——Trailer 是审计索引键，超过半 KB 只可能是
 * 把日志或长文本塞进了提交信息，那本来就不该出现在这里。
 */
export const MAX_TRAILER_LINE_BYTES = 512;
export const MAX_TRAILER_BLOCK_BYTES = 4096;

/**
 * TASK-L.13：`Stagent-Scheme-Items` 取值。
 * 全量 id 逗号拼接后若整行（含键名）> 512B，截断为合同号，并在 changelog 留全量。
 * （对其它 Trailer 仍禁止静默截断；本键是规格明确的截断例外。）
 */
export function resolveSchemeItemsTrailerValue(
  contractId: string,
  schemeItemIds: readonly string[] | undefined,
): { value: string | null; truncated: boolean; fullIds: string[] } {
  const ids = (schemeItemIds ?? []).map((s) => s.trim()).filter(Boolean);
  if (ids.length === 0) return { value: null, truncated: false, fullIds: [] };
  const full = ids.join(",");
  const line = `Stagent-Scheme-Items: ${full}`;
  if (Buffer.byteLength(line, "utf-8") <= MAX_TRAILER_LINE_BYTES) {
    return { value: full, truncated: false, fullIds: ids };
  }
  return { value: contractId, truncated: true, fullIds: ids };
}

function escapeRegExpLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * TASK-L.13：截断时在 `docs/system/changelog.md` 本合同条目下保留全量 scheme_item_ids。
 * L.12 保证条目存在；若缺失则补最小标题，避免合并因缺文件失败。
 */
export function ensureChangelogSchemeItemIds(
  repoRoot: string,
  contractId: string,
  schemeItemIds: readonly string[],
): string {
  const rel = path.join("docs", "system", "changelog.md");
  const abs = path.join(repoRoot, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const marker = `<!-- stagent-scheme-items:${contractId} -->`;
  const listLine = `${marker} scheme_item_ids: ${schemeItemIds.join(", ")}`;
  let text = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
  const heading = new RegExp(
    `^##\\s+${escapeRegExpLiteral(contractId)}\\b`,
    "m",
  );
  if (!heading.test(text)) {
    const prefix = text.trimEnd();
    text = `${prefix}${prefix ? "\n\n" : ""}## ${contractId}\n\n${listLine}\n`;
  } else if (text.includes(marker)) {
    text = text.replace(
      new RegExp(`${escapeRegExpLiteral(marker)}[^\\n]*`),
      listLine,
    );
  } else {
    text = text.replace(heading, (m) => `${m}\n\n${listLine}`);
  }
  fs.writeFileSync(abs, text, "utf8");
  return rel.replace(/\\/g, "/");
}

/** Trailer 行形态：`Key: value`，Key 为字母开头的连字符标识 */
const TRAILER_LINE_PATTERN = /^[A-Za-z][A-Za-z0-9-]*: /;

export interface TrailerBounds {
  lines: Array<{ key: string; bytes: number }>;
  maxLineBytes: number;
  totalBytes: number;
}

/**
 * 度量提交信息末尾的 Trailer 块尺寸。
 *
 * 只统计**末尾连续**的 `Key: value` 行：一旦遇到空行、标题或正文即停止，
 * 避免把正文里的 "Note: ..." 误判成 Trailer 而错误阻断合并。
 */
export function measureTrailerBounds(message: string): TrailerBounds {
  const lines = message.split("\n");
  const block: string[] = [];
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i] as string;
    if (!TRAILER_LINE_PATTERN.test(line)) break;
    block.unshift(line);
  }
  const entries = block.map((line) => ({
    key: line.slice(0, line.indexOf(":")),
    bytes: Buffer.byteLength(line, "utf-8"),
  }));
  return {
    lines: entries,
    maxLineBytes: entries.reduce((max, entry) => Math.max(max, entry.bytes), 0),
    totalBytes: Buffer.byteLength(block.join("\n"), "utf-8"),
  };
}

/** 尺寸越界即阻断提交；Scheme-Items 须先经 resolveSchemeItemsTrailerValue 截断，其余键绝不静默截断 */
export function assertTrailerBounds(message: string): TrailerBounds {
  const bounds = measureTrailerBounds(message);
  const oversize = bounds.lines.find(
    (line) => line.bytes > MAX_TRAILER_LINE_BYTES,
  );
  if (oversize) {
    throw new MergeGateError(
      "E_TRAILER_TOO_LARGE",
      `Trailer '${oversize.key}' 为 ${oversize.bytes} 字节，超过单条上限 ${MAX_TRAILER_LINE_BYTES} 字节；` +
        "审计字段不允许塞入长文本或日志",
    );
  }
  if (bounds.totalBytes > MAX_TRAILER_BLOCK_BYTES) {
    throw new MergeGateError(
      "E_TRAILER_TOO_LARGE",
      `Trailer 块合计 ${bounds.totalBytes} 字节，超过上限 ${MAX_TRAILER_BLOCK_BYTES} 字节`,
    );
  }
  return bounds;
}

/**
 * 合并前未跟踪文件复核（TASK-D.2b）。
 *
 * 与 TASK-W.2b 的执行侧守卫同源（同一个 `enforceUntrackedScope`），但检测点
 * 更靠后：覆盖「证据生成之后、真正合入之前」这段时间里被绕过网关写入的文件
 * ——例如用户在 IDE 里新建、或外部脚本落盘。这类文件不在任务分支里，
 * `git merge --squash` 看不见，却可能在合并后混入主树。
 *
 * 与 `assertMainTreeClean` 的分工：后者检查**主工作树**，本函数检查
 * **任务 Worktree**；两者互补，不重叠。
 */
export async function assertWorktreeCandidateScope(options: {
  worktreePath: string;
  scope: FileSystemScope;
  baseBranch?: string | undefined;
  baseCommitSha?: string | undefined;
  repoRoot?: string | undefined;
  branch?: string | undefined;
}): Promise<CandidateScopeReport> {
  const report = await enforceCandidateScope({
    worktreePath: options.worktreePath,
    scope: options.scope,
    phase: "PRE_MERGE",
    baseBranch: options.baseBranch,
    baseCommitSha: options.baseCommitSha,
    repoRoot: options.repoRoot,
    branch: options.branch,
  });
  if (report.passed) return report;

  const isOnlyUntracked =
    report.violations.length > 0 &&
    report.violations.every((v) => v.changeType === "UNTRACKED");
  const code = isOnlyUntracked ? E_OUT_OF_SCOPE_UNTRACKED : E_OUT_OF_SCOPE;

  const list = report.violations
    .slice(0, 5)
    .map((v) => v.path)
    .join(", ");
  const more =
    report.violations.length > 5 ? ` 等 ${report.violations.length} 处` : "";
  throw new MergeGateError(
    code,
    `${describeCandidateViolations(report)}（违规清单：${list}${more}）`,
  );
}

export async function assertWorktreeUntrackedScope(options: {
  worktreePath: string;
  scope: FileSystemScope;
}): Promise<void> {
  await assertWorktreeCandidateScope(options);
}

export async function squashMerge(options: MergeOptions): Promise<MergeResult> {
  const repoRoot = path.resolve(options.repoRoot);
  // 合同排他锁：并发的两次核销串行执行，第二次在锁内看到 MERGED 立即失败
  return withContractLock(contractLockPath(repoRoot, options.contractId), () =>
    mergeInternal(repoRoot, options),
  );
}

async function mergeInternal(
  repoRoot: string,
  options: MergeOptions,
): Promise<MergeResult> {
  const store = new ContractStore(repoRoot);

  // TASK-D.2b：存量 v1.2.0 合同走内存迁移后再裁决；迁移本身带零静默授权后置断言。
  let loaded: ReturnType<ContractStore["getWithMigration"]>;
  try {
    loaded = store.getWithMigration(options.contractId);
  } catch (err) {
    throw new MergeGateError(
      "E_CONTRACT_MIGRATION_FAILED",
      `合同迁移失败，已阻断合并：${(err as Error).message}`,
    );
  }

  if (!loaded) {
    throw new MergeGateError(
      "E_CONTRACT_NOT_FOUND",
      `Contract ${options.contractId} not found`,
    );
  }
  const { contract, migration } = loaded;

  // 零静默授权：被迁移拉回草稿/待审的合同，必须由用户重新批准，
  // 不允许借「合并核销」这条路把它一次性洗成已授权。
  if (migration?.requiresReapproval) {
    throw new MergeGateError(
      "E_CONTRACT_REQUIRES_REAPPROVAL",
      `存量合同（schema ${migration.from} → ${migration.to}）迁移后处于 ` +
        `${contract.lifecycle_state} / ${contract.approval.status}，` +
        "必须由用户重新审批授权范围后才能合并；静默授权一律拒绝",
    );
  }

  // 1. 状态门禁（已合并 → 并发冲突语义；未审计 → 前置条件不足）
  if (contract.lifecycle_state === "MERGED") {
    throw new InvalidStateTransitionError(
      contract.lifecycle_state,
      ["AUDITED"],
      "merge",
    );
  }
  if (contract.lifecycle_state !== "AUDITED") {
    throw new MergeGateError(
      "E_NOT_AUDITED",
      `Contract must be AUDITED before merge (state=${contract.lifecycle_state})`,
    );
  }

  // 1b. 审批版本绑定（防 TOCTOU，§9.1）：审批必须绑定当前 contract_revision。
  // 旧 revision 的审批在 Scope 派生新版本后即失效，不得授权本次合并。
  const approvalBinding = assertApprovalBinding(contract);
  if (!approvalBinding.ok) {
    throw new MergeGateError(approvalBinding.code, approvalBinding.message);
  }

  // 2. Evidence 门禁（以磁盘快照为准，避免内存伪造）
  const evidencePath = path.join(
    repoRoot,
    ".stagent",
    "evidence",
    `${contract.contract_id}-${options.evidence.evidence_id}.json`,
  );
  if (!fs.existsSync(evidencePath)) {
    throw new MergeGateError(
      "E_EVIDENCE_MISSING",
      `Evidence snapshot not found: ${evidencePath}`,
    );
  }
  let snapshot: EvidenceBundle;
  try {
    snapshot = evidenceBundleSchema.parse(
      JSON.parse(fs.readFileSync(evidencePath, "utf-8")),
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      throw new MergeGateError(
        "E_CANNOT_MERGE",
        `Evidence snapshot schema validation failed: ${err.message}`,
      );
    }
    throw err;
  }
  if (snapshot.contract_id !== contract.contract_id) {
    throw new MergeGateError(
      "E_EVIDENCE_MISMATCH",
      "Evidence does not belong to contract",
    );
  }
  if (snapshot.verdict.status === "STALE") {
    throw new MergeGateError(
      "E_EVIDENCE_STALE",
      "Evidence is STALE; re-run verification",
    );
  }
  if (snapshot.verdict.status !== "PASSED" || !snapshot.verdict.can_merge) {
    throw new MergeGateError(
      "E_CANNOT_MERGE",
      `Evidence verdict is ${snapshot.verdict.status} (can_merge=${snapshot.verdict.can_merge})`,
    );
  }

  // 3. Worktree 与分支必须存在
  const worktreePath = getWorktreePath(repoRoot, contract.contract_id);

  // 2b. TASK-P0.1 / TASK-P0.3a 第二道封锁（合并时）：不信任快照里的 can_merge，
  // 直接读真实 Evidence Snapshot 独立重核控制模式、合同版本与沙箱见证，任一缺失即拒。
  // TASK-P1.73：此处只做非破坏性校验（含 Nonce 格式/绑定/见证），**不消费** Nonce——
  // 消费推迟到 withTargetBranchLock 内、全部校验通过之后，避免签名/Scope 等失败已烧 Nonce。
  assertEvidenceControlAndRevision(
    snapshot,
    contract.contract_revision,
    worktreePath,
    {
      contractId: contract.contract_id,
      consumeNonce: false,
    },
  );

  // 2c. TASK-P0.4 第二道封锁（合并时）：独立核验证据快照中的测试完整性（test_integrity）
  assertEvidenceTestIntegrity(snapshot, contract);

  // G2 / G3 守卫条款：若合同声明了 manual_confirmation，追加「确认记录齐全否则拒绝合并」闸门
  if (contract.verification_spec.manual_confirmation !== undefined) {
    const mc = snapshot.manual_confirmation;
    const isComplete =
      Boolean(mc) &&
      typeof mc?.actor === "string" &&
      mc.actor.trim().length > 0 &&
      typeof mc?.confirmed_at === "string" &&
      mc.confirmed_at.trim().length > 0 &&
      typeof mc?.reason === "string" &&
      mc.reason.trim().length > 0;
    if (!isComplete) {
      throw new MergeGateError(
        "E_CANNOT_MERGE",
        "Contract declares manual_confirmation but evidence snapshot lacks complete manual confirmation record (actor, confirmed_at, reason)",
      );
    }
  }

  // 2d. TASK-P1.2 & TASK-P0.15: Evidence Ed25519 签名与信任根门禁（fail-closed 强校验）
  const { signatureRecord, canonicalHash } = assertEvidenceSignatureGate(
    evidencePath,
    snapshot,
    options.trustPolicy ?? options.expectedPublicKey,
  );

  if (!fs.existsSync(worktreePath)) {
    throw new MergeGateError(
      "E_WORKTREE_LOST",
      `Worktree missing: ${worktreePath}`,
    );
  }
  const branch = contract.authorization.git.task_branch;

  // 3.5 TASK-P0.2：合并前复核全量候选变更（Worktree 状态 + 分支 diff vs base）。
  // 放在证据完整性之前：越界文件是更具体、更可操作的结论，
  // 不该被指纹失配（E_EVIDENCE_STALE）抢先掩盖。
  await assertWorktreeCandidateScope({
    worktreePath,
    scope: contract.authorization.file_system_scope,
    baseBranch: contract.authorization.git.base_branch,
    baseCommitSha: snapshot.git_info.base_commit_sha,
    repoRoot,
    branch,
  });

  // 3.55 TASK-J.18d：PRE_MERGE 墓地全量扫描（纵深：绕过 hook 仍拦）
  {
    const prep = await prepareDispatchGate(repoRoot, contract);
    if (!prep.ok) {
      throw new MergeGateError(prep.code, prep.message);
    }
    const scan = await scanWorktreeGraveyard({
      worktreePath,
      baseBranch: contract.authorization.git.base_branch,
      context: prep.context,
    });
    if (!scan.ok) {
      throw new MergeGateError("E_GATE_SCAN_FAILED", scan.reason);
    }
    if (scan.gate.block) {
      const tags = graveyardViolationTags(scan.gate).join(", ");
      throw new MergeGateError(
        "E_PROPOSAL_PREVIOUSLY_REJECTED",
        `${graveyardBlockMessage(scan.gate)}（${tags}）`,
      );
    }
  }

  // 3.6 防偷渡门禁：Worktree 指纹必须与 Evidence 记录一致。
  // 用户在验证通过后外部篡改 Worktree（VS Code 直改 / 脚本写入）→ 指纹不符 →
  // 证据落盘标记 STALE 并阻断合并，杜绝用旧 PASSED 证据合并未验证代码。
  await assertEvidenceIntegrity({
    worktreePath,
    evidencePath,
    snapshot,
  });

  // 3.65 TASK-P0.1 候选提交绑定：真正被 squash 的是任务分支 tip，
  // 它必须等于证据绑定的提交（worktree_snapshot.head_sha / git_info.task_commit_sha）。
  // 指纹只覆盖 Worktree HEAD；若 Worktree 被 detach 后分支 ref 被另行移动，
  // 指纹仍一致而合并对象已变——此处补重核，失败关闭。
  await assertCandidateCommitBound({
    repoRoot,
    branch,
    snapshot,
  });

  // 3.7 重复合并防御：主干已存在携带同一 Evidence-ID 的审计提交则拒绝再合一次
  const headMessage = await execGit(["log", "-1", "--format=%B"], repoRoot);
  if (
    headMessage.stdout.includes(`Stagent-Evidence-ID: ${snapshot.evidence_id}`)
  ) {
    throw new MergeGateError(
      "E_ALREADY_MERGED",
      `Evidence ${snapshot.evidence_id} has already been merged into ${await currentBranchName(repoRoot)}`,
    );
  }

  // 3.8 / TASK-P1.28：目标分支互斥锁与分支推进防竞争。
  // 覆盖基线重核（assertTargetBranchNotAdvanced）到 squash commit 完成的完整临界区。
  const baseBranch = contract.authorization.git.base_branch;
  const lockedSection = await withTargetBranchLock(
    repoRoot,
    baseBranch,
    async () => {
      // 3.5 主工作区脏状态门禁：脏树会污染审计提交，直接阻断
      await assertMainTreeClean(repoRoot);

      // 3.8 TASK-D.3 / D-4 / TASK-P1.28：目标分支前进门禁。
      // 在持锁状态下重新核对目标分支！
      // 证据描述的是"基于哪个基线验证通过"；基线一旦前进，结论就不再等价，
      // 必须由用户二选一，禁止 daemon 自行 rebase 或静默放弃。
      await assertTargetBranchNotAdvanced({
        repoRoot,
        baseBranch,
        baseCommitSha: snapshot.git_info.base_commit_sha,
      });

      // TASK-P1.73：Nonce 原子消费——合并互斥保护下、前置非破坏性校验与锁内基线重核均已通过后执行。
      // 校验失败路径（签名/Scope/指纹/候选提交/目标分支前进等）不会到达此处，故不会消耗 Nonce。
      if (snapshot.sandbox_witness?.nonce) {
        assertEvidenceControlAndRevision(
          snapshot,
          contract.contract_revision,
          worktreePath,
          {
            contractId: contract.contract_id,
            consumeNonce: true,
          },
        );
      }

      // 4. Squash merge（-X ours 兜底用户优先；冲突清场用 reset --merge）
      let merge = await execGit(["merge", "--squash", branch], repoRoot);
      let conflictResolution: "USER_FIRST_DISCARD" | null = null;
      if (merge.exitCode !== 0) {
        // `git merge --squash` 不产生 MERGE_HEAD，`merge --abort` 必然失败
        // （fatal: There is no merge to abort），必须用 `reset --merge` 清掉冲突标记。
        await execGit(["reset", "--merge"], repoRoot);
        // P.1 User-First Discard Rule（架构 §0.6.4）：不向用户抛 Git 冲突界面，
        // 冲突处永远以用户当前主分支版本为准，丢弃 Worker 的冲突改动，AI 需基于最新代码重做。
        merge = await execGit(
          ["merge", "--squash", "-X", "ours", branch],
          repoRoot,
        );
        if (merge.exitCode === 0) {
          conflictResolution = "USER_FIRST_DISCARD";
        } else {
          await execGit(["reset", "--merge"], repoRoot);
          throw new MergeGateError(
            "E_MERGE_CONFLICT",
            `git merge --squash failed: ${merge.stderr || merge.stdout}`,
          );
        }
      }

      // 4.5 全部丢弃兜底：AI 的改动与主分支冲突且全部以用户版本为准时，
      // 暂存区没有任何变化，`git commit` 会因 "nothing to commit" 失败。
      // 这不是错误：明确告诉用户本轮全部以他为准，保留合同与 Worktree 供 AI 重做。
      const staged = await execGit(["diff", "--cached", "--quiet"], repoRoot);
      if (staged.exitCode === 0) {
        return {
          commitSha: "",
          commitMessage: "",
          nothingToMerge: true,
          conflictResolution,
        };
      }
      if (staged.exitCode > 1) {
        throw new MergeGateError(
          "E_GIT_DIFF_FAILED",
          `git diff --cached failed: ${staged.stderr || staged.stdout}`,
        );
      }

      // 5. 生成 Trailer 提交
      //    Evidence-Hash = 磁盘证据文件字节哈希，写入提交后任何人可用系统 shasum 复算
      const evidenceHash = createHash("sha256")
        .update(fs.readFileSync(evidencePath))
        .digest("hex");
      // TASK-L.13：Scheme-Items 超长时先截断为合同号，并把全量 id 写入 changelog 再入暂存
      const schemeItemsMeta = resolveSchemeItemsTrailerValue(
        contract.contract_id,
        contract.supervisor_metadata?.scheme_item_ids,
      );
      if (schemeItemsMeta.truncated) {
        const changelogRel = ensureChangelogSchemeItemIds(
          repoRoot,
          contract.contract_id,
          schemeItemsMeta.fullIds,
        );
        const addCl = await execGit(["add", "--", changelogRel], repoRoot);
        if (addCl.exitCode !== 0) {
          throw new MergeGateError(
            "E_COMMIT_FAILED",
            `无法将 changelog 方案条目清单纳入暂存：${addCl.stderr || addCl.stdout}`,
          );
        }
      }

      const message = buildMergeCommitMessage(
        contract,
        snapshot,
        options.reviewer,
        conflictResolution,
        {
          evidenceHash,
          evidenceSha256: canonicalHash,
          evidenceSignature: signatureRecord.signature,
        },
      );
      // TASK-D.2b：Trailer 尺寸红线；Scheme-Items 已在上方按规格截断，其余键仍禁止静默截断
      assertTrailerBounds(message);
      const commit = await execGit(["commit", "-m", message], repoRoot);
      if (commit.exitCode !== 0) {
        throw new MergeGateError(
          "E_COMMIT_FAILED",
          `git commit failed: ${commit.stderr || commit.stdout}`,
        );
      }
      const shaResult = await execGit(["rev-parse", "HEAD"], repoRoot);
      const commitSha = shaResult.stdout.trim();

      return {
        commitSha,
        commitMessage: message,
        nothingToMerge: false,
        conflictResolution,
      };
    },
  );

  if (lockedSection.nothingToMerge) {
    return {
      commitSha: "",
      commitMessage: "",
      contract,
      worktreeRemoved: false,
      conflictResolution: lockedSection.conflictResolution,
      nothingToMerge: true,
      message: "本轮改动与你的修改冲突，已全部以你为准",
    };
  }

  const {
    commitSha,
    commitMessage: message,
    conflictResolution,
  } = lockedSection;

  // 6. 清理 Worktree 与任务分支
  let worktreeRemoved = false;
  try {
    await removeTaskWorktree({
      repoRoot,
      contractId: contract.contract_id,
      force: true,
      deleteBranch: true,
    });
    worktreeRemoved = true;
  } catch {
    worktreeRemoved = false;
  }

  // 7. 合同终态（存证与合同文件均保留在 .stagent/）
  const merged = store.transition({
    contractId: contract.contract_id,
    lifecycleState: "MERGED",
  });

  // 8. TASK-C.12d/e / TASK-P0.16 / TASK-P1.9：MERGED 后轻量 records 归档 + audit-manifest（失败不标 DELIVERED）
  const archive = archiveContractRecords({
    repoRoot,
    contract_id: contract.contract_id,
    snapshot: {
      contract_id: contract.contract_id,
      commit_sha: commitSha,
      lifecycle_state: "MERGED",
    },
    commit_sha: commitSha,
    events: [{ type: "MERGED", commit_sha: commitSha }],
  });

  // TASK-P1.9: 若归档成功则移除可能存在的重试任务；若异常则原子落盘入队 Outbox 队列
  // TASK-P1.10 P110-P2（GAP-P19-03 已实证成立）：此处 Git 提交已落地、合同已 MERGED，
  // Outbox 读写失败不得再从 mergeInternal 抛出；与 archiveContractRecords「失败返回、不抛出」一致，
  // 错误留痕于 recordsArchive.retry_enqueue_error，交付投影保持 archive_ok=false。
  // removeArchiveRetryTask 内部已 try/catch 返回 false，外层捕获仅作防御。
  let retryEnqueueError: string | undefined;
  if (archive.ok) {
    try {
      removeArchiveRetryTask(repoRoot, contract.contract_id);
    } catch {
      // 归档已成功；残留任务由启动自愈的 manifest 幂等检查清理
    }
  } else {
    try {
      enqueueArchiveRetry(repoRoot, {
        contract_id: contract.contract_id,
        commit_sha: commitSha,
        snapshot: {
          contract_id: contract.contract_id,
          commit_sha: commitSha,
          lifecycle_state: "MERGED",
        },
        events: [{ type: "MERGED", commit_sha: commitSha }],
        failed_at: new Date().toISOString(),
        last_error: archive.error ?? "Archive failed during executeMergeCommit",
      });
    } catch (err) {
      retryEnqueueError = err instanceof Error ? err.message : String(err);
    }
  }

  const delivery = publicDeliveryCopy({
    lifecycle_state: "MERGED",
    archive_ok: archive.ok,
  });
  return {
    commitSha,
    commitMessage: message,
    contract: merged,
    worktreeRemoved,
    conflictResolution,
    nothingToMerge: false,
    recordsArchive: {
      ok: archive.ok,
      records_dir: archive.records_dir,
      copied: archive.copied,
      ...(archive.skipped ? { skipped: archive.skipped } : {}),
      ...(archive.repaired ? { repaired: archive.repaired } : {}),
      ...(archive.error ? { error: archive.error } : {}),
      ...(retryEnqueueError !== undefined
        ? { retry_enqueue_error: retryEnqueueError }
        : {}),
    },
    deliveryTerminal: {
      scheme: H2_TERMINAL_SCHEME,
      lifecycle_state: "MERGED",
      label: delivery.label,
      delivery_complete: delivery.delivery_complete,
    },
  };
}

/** 当前主干分支名（仅用于错误信息可读性） */
async function currentBranchName(repoRoot: string): Promise<string> {
  const res = await execGit(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot);
  return res.stdout.trim() || "HEAD";
}

/** 读取证据快照（供 UI/清单使用） */
/**
 * 取某合同最新一份 Evidence（控制台刷新后恢复「验收面板」用）。
 * Evidence 可以有多份（重试/恢复都会追加），按文件 mtime 取最新。
 */
export function loadLatestEvidenceSnapshot(
  repoRoot: string,
  contractId: string,
): EvidenceBundle | null {
  const dir = path.join(repoRoot, ".stagent", "evidence");
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return null;
  }

  const prefix = `${contractId}-`;
  const latest = names
    .filter((name) => name.startsWith(prefix) && name.endsWith(".json"))
    .map((name) => {
      const file = path.join(dir, name);
      try {
        return { file, mtime: fs.statSync(file).mtimeMs };
      } catch {
        return null;
      }
    })
    .filter((entry): entry is { file: string; mtime: number } => entry !== null)
    .sort((a, b) => b.mtime - a.mtime)[0];

  if (!latest) return null;
  const raw = readStateFile<unknown>(latest.file);
  if (!raw) return null;
  try {
    return evidenceBundleSchema.parse(raw);
  } catch {
    return null;
  }
}

export function loadEvidenceSnapshot(
  repoRoot: string,
  contractId: string,
  evidenceId: string,
): EvidenceBundle | null {
  const file = path.join(
    repoRoot,
    ".stagent",
    "evidence",
    `${contractId}-${evidenceId}.json`,
  );
  const raw = readStateFile<unknown>(file);
  if (!raw) return null;
  try {
    return evidenceBundleSchema.parse(raw);
  } catch {
    return null;
  }
}

/** TASK-P1.2 卡面设计符号对齐：executeMerge 导出别名 */
export const executeMerge = squashMerge;

/**
 * TASK-P0.16 显式补偿重试入参。
 */
export interface CompensateMergeRecordsArchiveInput {
  repoRoot: string;
  contract_id: string;
  prototype_id?: string | null | undefined;
  commit_sha?: string | null | undefined;
  assertion_ids?: readonly string[] | undefined;
}

/**
 * TASK-P0.16 显式补偿重试返回结构。
 */
export interface CompensateMergeRecordsArchiveResult {
  ok: boolean;
  contract_id: string;
  recordsArchive: RecordsArchiveCompensationResult;
  deliveryTerminal: {
    scheme: typeof H2_TERMINAL_SCHEME;
    lifecycle_state: "MERGED";
    label: string;
    delivery_complete: boolean;
    compensated?: boolean;
  };
}

/**
 * TASK-P0.16：显式补偿重试入口。
 * 针对 Git 合并落地后辅助性归档失败场景（recordsArchive.ok === false），
 * 允许上层调用方显式触发幂等补偿流程；
 * 补偿成功后，deliveryTerminal 状态无缝收敛为 delivery_complete: true，文案收敛为「已交付归档」。
 */
export function compensateMergeRecordsArchive(
  input: CompensateMergeRecordsArchiveInput,
): CompensateMergeRecordsArchiveResult {
  const archiveResult = compensateContractRecordsArchive({
    repoRoot: input.repoRoot,
    contract_id: input.contract_id,
    prototype_id: input.prototype_id,
    commit_sha: input.commit_sha,
    snapshot: {
      contract_id: input.contract_id,
      commit_sha: input.commit_sha ?? null,
      lifecycle_state: "MERGED",
      compensated: true,
    },
    ...(input.assertion_ids ? { assertion_ids: input.assertion_ids } : {}),
    events: [
      {
        type: "RECORDS_ARCHIVE_COMPENSATED",
        contract_id: input.contract_id,
        commit_sha: input.commit_sha ?? null,
        timestamp: new Date().toISOString(),
      },
    ],
  });

  if (archiveResult.ok) {
    removeArchiveRetryTask(input.repoRoot, input.contract_id);
  }

  const delivery = publicDeliveryCopy({
    lifecycle_state: "MERGED",
    archive_ok: archiveResult.ok,
    compensated: archiveResult.compensated,
  });

  return {
    ok: archiveResult.ok,
    contract_id: input.contract_id,
    recordsArchive: archiveResult,
    deliveryTerminal: {
      scheme: H2_TERMINAL_SCHEME,
      lifecycle_state: "MERGED",
      label: delivery.label,
      delivery_complete: delivery.delivery_complete,
      ...(delivery.compensated !== undefined
        ? { compensated: delivery.compensated }
        : {}),
    },
  };
}

// ============================================================================
// TASK-P1.9: 归档补偿 Outbox 重试扫描与自愈调度器（REC-P18-02）
// ============================================================================

export interface RecoverAndCompensateMergeArchivesResult {
  total_scanned: number;
  succeeded: Array<{
    contract_id: string;
    deliveryTerminal: {
      scheme: typeof H2_TERMINAL_SCHEME;
      lifecycle_state: "MERGED";
      label: string;
      delivery_complete: boolean;
      compensated?: boolean;
    };
  }>;
  failed: Array<{ contract_id: string; error: string; retry_count: number }>;
  skipped: string[];
}

/**
 * 跨进程扫描 Outbox 重试队列，执行补偿自愈并收敛 deliveryTerminal
 */
export function recoverAndCompensateMergeArchives(
  repoRoot: string,
  options?: { maxRetries?: number },
): RecoverAndCompensateMergeArchivesResult {
  const selfHealing = recoverAndCompensatePendingArchives(repoRoot, options);
  const succeeded = selfHealing.succeeded.map((contract_id) => {
    const delivery = publicDeliveryCopy({
      lifecycle_state: "MERGED",
      archive_ok: true,
      compensated: true,
    });
    return {
      contract_id,
      deliveryTerminal: {
        scheme: H2_TERMINAL_SCHEME,
        lifecycle_state: "MERGED" as const,
        label: delivery.label,
        delivery_complete: delivery.delivery_complete,
        ...(delivery.compensated !== undefined
          ? { compensated: delivery.compensated }
          : {}),
      },
    };
  });

  return {
    total_scanned: selfHealing.total_scanned,
    succeeded,
    failed: selfHealing.failed,
    skipped: selfHealing.skipped,
  };
}
