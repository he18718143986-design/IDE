import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  WitnessNonceStore,
  WitnessNonceError,
  normalizeWorktreePath,
  getDefaultWitnessNonceStore,
  resetDefaultWitnessNonceStore,
} from "../../daemon/pipeline/sandbox-witness-nonce";
import {
  verifySandboxWitness,
  SandboxWitnessValidationError,
  type SandboxWitness,
} from "../../daemon/worker/sandbox/container-host";
import {
  assertEvidenceControlAndRevision,
  MergeGateError,
} from "../../daemon/pipeline/merger";
import {
  evidenceBundleSchema,
  deriveCanMerge,
} from "../../src/lib/evidence.schema";

describe("TASK-P1.4: 沙箱见证 Nonce 与会话级绑定", () => {
  let store: WitnessNonceStore;

  beforeEach(() => {
    store = new WitnessNonceStore();
    resetDefaultWitnessNonceStore();
  });

  describe("WitnessNonceStore (CSPRNG 生成与绑定)", () => {
    it("生成具有 256 位熵（64 位十六进制字符）的高强度 CSPRNG Nonce", () => {
      const binding = store.generateNonce({
        contract_id: "c-100",
        contract_revision: 1,
        session_id: "s-1",
        worktree_root: "/repo/worktree",
      });

      expect(binding.nonce).toMatch(/^[0-9a-f]{64}$/);
      expect(binding.contract_id).toBe("c-100");
      expect(binding.contract_revision).toBe(1);
      expect(binding.session_id).toBe("s-1");
      expect(binding.worktree_root).toBe(
        normalizeWorktreePath("/repo/worktree"),
      );
      expect(binding.consumed).toBe(false);
    });

    it("参数非法时抛出 E_NONCE_PARAM_INVALID", () => {
      expect(() =>
        store.generateNonce({
          contract_id: "",
          contract_revision: 1,
          session_id: "s-1",
          worktree_root: "/repo",
        }),
      ).toThrow(WitnessNonceError);

      expect(() =>
        store.generateNonce({
          contract_id: "c-1",
          contract_revision: 0,
          session_id: "s-1",
          worktree_root: "/repo",
        }),
      ).toThrow(WitnessNonceError);
    });

    it("单次消费成功，重复消费（重放）立即拒绝（fail-closed）", () => {
      const binding = store.generateNonce({
        contract_id: "c-1",
        contract_revision: 2,
        session_id: "s-123",
        worktree_root: "/repo/wt",
      });

      const consumed = store.verifyAndConsume({
        nonce: binding.nonce,
        contract_id: "c-1",
        contract_revision: 2,
        session_id: "s-123",
        worktree_root: "/repo/wt",
      });
      expect(consumed.consumed).toBe(true);

      // 重放攻击 -> fail-closed
      expect(() =>
        store.verifyAndConsume({
          nonce: binding.nonce,
          contract_id: "c-1",
          contract_revision: 2,
          session_id: "s-123",
          worktree_root: "/repo/wt",
        }),
      ).toThrowError(/E_NONCE_ALREADY_CONSUMED/);
    });

    it("跨合同嫁接检测：contract_id 不匹配直接拒绝", () => {
      const binding = store.generateNonce({
        contract_id: "c-victim",
        contract_revision: 1,
        session_id: "s-1",
        worktree_root: "/repo/wt",
      });

      expect(() =>
        store.verifyAndConsume({
          nonce: binding.nonce,
          contract_id: "c-attacker",
          contract_revision: 1,
          session_id: "s-1",
          worktree_root: "/repo/wt",
        }),
      ).toThrowError(/E_NONCE_CONTRACT_MISMATCH/);
    });

    it("跨合同版本嫁接检测：contract_revision 不匹配直接拒绝", () => {
      const binding = store.generateNonce({
        contract_id: "c-1",
        contract_revision: 1,
        session_id: "s-1",
        worktree_root: "/repo/wt",
      });

      expect(() =>
        store.verifyAndConsume({
          nonce: binding.nonce,
          contract_id: "c-1",
          contract_revision: 2,
          session_id: "s-1",
          worktree_root: "/repo/wt",
        }),
      ).toThrowError(/E_NONCE_REVISION_MISMATCH/);
    });

    it("跨工作树嫁接检测：worktree_root 规范化后不匹配直接拒绝", () => {
      const binding = store.generateNonce({
        contract_id: "c-1",
        contract_revision: 1,
        session_id: "s-1",
        worktree_root: "/repo/wt-alice",
      });

      expect(() =>
        store.verifyAndConsume({
          nonce: binding.nonce,
          contract_id: "c-1",
          contract_revision: 1,
          session_id: "s-1",
          worktree_root: "/repo/wt-bob",
        }),
      ).toThrowError(/E_NONCE_WORKTREE_MISMATCH/);
    });

    it("跨会话嫁接检测：session_id 不匹配直接拒绝", () => {
      const binding = store.generateNonce({
        contract_id: "c-1",
        contract_revision: 1,
        session_id: "s-valid",
        worktree_root: "/repo/wt",
      });

      expect(() =>
        store.verifyAndConsume({
          nonce: binding.nonce,
          contract_id: "c-1",
          contract_revision: 1,
          session_id: "s-forged",
          worktree_root: "/repo/wt",
        }),
      ).toThrowError(/E_NONCE_SESSION_MISMATCH/);
    });
  });

  describe("container-host: verifySandboxWitness Nonce 扩展", () => {
    const validWitness: SandboxWitness = {
      host_kind: "docker",
      via: "exit",
      exit_code: 0,
      duration_ms: 120,
      worktree_root: "/repo/wt",
      nonce: "a".repeat(64),
      contract_id: "c-1",
      contract_revision: 1,
      session_id: "s-1",
    };

    it("合法带有 Nonce 的见证验证通过", () => {
      const res = verifySandboxWitness(validWitness, {
        expectedWorktreeRoot: "/repo/wt",
        expectedContractId: "c-1",
        expectedContractRevision: 1,
        requireNonce: true,
      });
      expect(res.nonce).toBe("a".repeat(64));
    });

    it("requireNonce 为 true 但见证缺少 Nonce 时阻断", () => {
      const witnessWithoutNonce: SandboxWitness = {
        host_kind: "docker",
        via: "exit",
        exit_code: 0,
        duration_ms: 120,
        worktree_root: "/repo/wt",
      };

      expect(() =>
        verifySandboxWitness(witnessWithoutNonce, {
          expectedWorktreeRoot: "/repo/wt",
          requireNonce: true,
        }),
      ).toThrow(SandboxWitnessValidationError);
    });

    it("合同绑定不匹配时抛出 WITNESS_CONTRACT_MISMATCH", () => {
      expect(() =>
        verifySandboxWitness(validWitness, {
          expectedWorktreeRoot: "/repo/wt",
          expectedContractId: "c-other",
        }),
      ).toThrowError(/WITNESS_CONTRACT_MISMATCH/);
    });
  });

  describe("merger: assertEvidenceControlAndRevision 防重放与绑定校验", () => {
    it("通过默认 NonceStore 消费 Nonce，并防范重放", () => {
      const store = getDefaultWitnessNonceStore();
      const binding = store.generateNonce({
        contract_id: "c-merge-1",
        contract_revision: 1,
        session_id: "sess-1",
        worktree_root: "/repo/wt",
      });

      const snapshot = {
        worker_control_mode: "SANDBOX_ENFORCED" as const,
        contract_revision: 1,
        sandbox_witness: {
          host_kind: "docker",
          via: "exit" as const,
          exit_code: 0,
          duration_ms: 50,
          worktree_root: "/repo/wt",
          nonce: binding.nonce,
          contract_id: "c-merge-1",
          contract_revision: 1,
          session_id: "sess-1",
        },
      };

      // 第一次合并消费：成功
      expect(() =>
        assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
          contractId: "c-merge-1",
          consumeNonce: true,
        }),
      ).not.toThrow();

      // 第二次相同证据重放合并：失败
      expect(() =>
        assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
          contractId: "c-merge-1",
          consumeNonce: true,
        }),
      ).toThrow(MergeGateError);
    });

    it("requireNonce 开启但见证无 Nonce 时阻断合并", () => {
      const snapshot = {
        worker_control_mode: "SANDBOX_ENFORCED" as const,
        contract_revision: 1,
        sandbox_witness: {
          host_kind: "docker",
          via: "exit" as const,
          exit_code: 0,
          duration_ms: 50,
          worktree_root: "/repo/wt",
        },
      };

      expect(() =>
        assertEvidenceControlAndRevision(snapshot, 1, "/repo/wt", {
          contractId: "c-1",
          requireNonce: true,
        }),
      ).toThrow(MergeGateError);
    });
  });

  describe("evidence.schema: 见证绑定验证与 deriveCanMerge", () => {
    it("requireWitnessNonce 为 true 且缺少 Nonce 时 deriveCanMerge 返回 false", () => {
      const canMerge = deriveCanMerge({
        status: "PASSED",
        scopePassed: true,
        budgetExhausted: false,
        forbiddenViolationCount: 0,
        manualConfirmationDeclared: false,
        workerControlMode: "SANDBOX_ENFORCED",
        contractRevision: 1,
        contractId: "c-1",
        requireWitnessNonce: true,
        sandboxWitness: {
          host_kind: "docker",
          via: "exit",
          exit_code: 0,
          duration_ms: 50,
          worktree_root: "/repo/wt",
        },
        worktreeRoot: "/repo/wt",
      });
      expect(canMerge).toBe(false);
    });

    it("附带正确 Nonce 与绑定的见证 deriveCanMerge 返回 true", () => {
      const canMerge = deriveCanMerge({
        status: "PASSED",
        scopePassed: true,
        budgetExhausted: false,
        forbiddenViolationCount: 0,
        manualConfirmationDeclared: false,
        workerControlMode: "SANDBOX_ENFORCED",
        contractRevision: 1,
        contractId: "c-1",
        requireWitnessNonce: true,
        sandboxWitness: {
          host_kind: "docker",
          via: "exit",
          exit_code: 0,
          duration_ms: 50,
          worktree_root: "/repo/wt",
          nonce: "b".repeat(64),
          contract_id: "c-1",
          contract_revision: 1,
          session_id: "s-1",
        },
        worktreeRoot: "/repo/wt",
      });
      expect(canMerge).toBe(true);
    });
  });

  describe("TASK-P1.9: Nonce 本地文件持久化与冷启动恢复 (REC-P18-01 / REC-P18-03)", () => {
    let tmpDir: string;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-nonce-test-"));
    });

    afterEach(() => {
      try {
        if (fs.existsSync(tmpDir)) {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      } catch {
        // ignore
      }
    });

    it("生成 Nonce 时原子落盘到指定目录 [nonce].json", () => {
      const pStore = new WitnessNonceStore({ storageDir: tmpDir });
      const binding = pStore.generateNonce({
        contract_id: "c-persist-1",
        contract_revision: 1,
        session_id: "sess-p1",
        worktree_root: "/repo/worktree",
      });

      const nonceFile = path.join(tmpDir, `${binding.nonce}.json`);
      expect(fs.existsSync(nonceFile)).toBe(true);

      const raw = fs.readFileSync(nonceFile, "utf8");
      const diskData = JSON.parse(raw);
      expect(diskData.nonce).toBe(binding.nonce);
      expect(diskData.contract_id).toBe("c-persist-1");
      expect(diskData.consumed).toBe(false);
      expect(diskData.created_at).toBe(binding.created_at);
    });

    it("冷启动恢复未消费 Nonce，Daemon 重启后正常核验消费成功", () => {
      // 阶段 1：首个进程生命周期，生成 Nonce
      const store1 = new WitnessNonceStore({ storageDir: tmpDir });
      const binding = store1.generateNonce({
        contract_id: "c-restart-1",
        contract_revision: 1,
        session_id: "sess-rst-1",
        worktree_root: "/repo/wt",
      });
      expect(store1.size()).toBe(1);

      // 阶段 2：模拟 Daemon 重启（新建 Store 实例指向同一 storageDir，自动冷启动恢复）
      const store2 = new WitnessNonceStore({
        storageDir: tmpDir,
        autoRecover: true,
      });
      expect(store2.size()).toBe(1);

      const peeked = store2.peek(binding.nonce);
      expect(peeked).toBeDefined();
      expect(peeked?.consumed).toBe(false);

      // 核验并原子消费
      const consumed = store2.verifyAndConsume({
        nonce: binding.nonce,
        contract_id: "c-restart-1",
        contract_revision: 1,
        session_id: "sess-rst-1",
        worktree_root: "/repo/wt",
      });
      expect(consumed.consumed).toBe(true);
      expect(consumed.consumed_at).toBeDefined();

      // 验证磁盘上的状态也同步原子更新为 consumed: true
      const raw = fs.readFileSync(
        path.join(tmpDir, `${binding.nonce}.json`),
        "utf8",
      );
      const updated = JSON.parse(raw);
      expect(updated.consumed).toBe(true);
      expect(updated.consumed_at).toBe(consumed.consumed_at);
    });

    it("已消费 Nonce 同步持久化，冷启动恢复后再次使用坚决拦截 E_NONCE_ALREADY_CONSUMED", () => {
      // 阶段 1：首个进程生命周期中消费 Nonce
      const store1 = new WitnessNonceStore({ storageDir: tmpDir });
      const binding = store1.generateNonce({
        contract_id: "c-replay-1",
        contract_revision: 2,
        session_id: "sess-rep-1",
        worktree_root: "/repo/wt",
      });

      store1.verifyAndConsume({
        nonce: binding.nonce,
        contract_id: "c-replay-1",
        contract_revision: 2,
        session_id: "sess-rep-1",
        worktree_root: "/repo/wt",
      });

      // 阶段 2：模拟 Daemon 重启后，攻击者企图重放已消费 Nonce
      const store2 = new WitnessNonceStore({
        storageDir: tmpDir,
        autoRecover: true,
      });
      expect(store2.size()).toBe(1);

      const peeked = store2.peek(binding.nonce);
      expect(peeked?.consumed).toBe(true);

      // 再次消费抛出 E_NONCE_ALREADY_CONSUMED 坚决阻断
      expect(() =>
        store2.verifyAndConsume({
          nonce: binding.nonce,
          contract_id: "c-replay-1",
          contract_revision: 2,
          session_id: "sess-rep-1",
          worktree_root: "/repo/wt",
        }),
      ).toThrowError(/E_NONCE_ALREADY_CONSUMED/);
    });

    it("TTL/GC 清理策略：已消费过期 Nonce 被清理，未过期未消费合法 Nonce 严格保留", () => {
      const pStore = new WitnessNonceStore({ storageDir: tmpDir });

      // Nonce 1: 未消费合法项
      const unconsumed = pStore.generateNonce({
        contract_id: "c-valid",
        contract_revision: 1,
        session_id: "s-val",
        worktree_root: "/repo/wt",
      });

      // Nonce 2: 已消费项
      const consumed = pStore.generateNonce({
        contract_id: "c-done",
        contract_revision: 1,
        session_id: "s-done",
        worktree_root: "/repo/wt",
      });
      pStore.verifyAndConsume({
        nonce: consumed.nonce,
        contract_id: "c-done",
        contract_revision: 1,
        session_id: "s-done",
        worktree_root: "/repo/wt",
      });

      // 模拟当前时间：已消费项超过 24h（过期），但未消费项仅 2h（未过期）
      const baseTime = Date.now();
      const futureTime = baseTime + 25 * 60 * 60 * 1000; // +25 小时

      const pruneRes = pStore.pruneExpiredNonces({
        now: futureTime,
        consumedTtlMs: 24 * 60 * 60 * 1000,
        unconsumedTtlMs: 7 * 24 * 60 * 60 * 1000,
      });

      expect(pruneRes.prunedCount).toBe(1);
      expect(pruneRes.prunedNonces).toContain(consumed.nonce);
      expect(pStore.peek(consumed.nonce)).toBeUndefined();
      expect(fs.existsSync(path.join(tmpDir, `${consumed.nonce}.json`))).toBe(
        false,
      );

      // 关键红线断言：未消费合法项绝对不被误删！
      expect(pStore.peek(unconsumed.nonce)).toBeDefined();
      expect(fs.existsSync(path.join(tmpDir, `${unconsumed.nonce}.json`))).toBe(
        true,
      );
    });

    it("TTL/GC 清理策略：未消费 Nonce 超出 7 天 TTL 最终被清理", () => {
      const pStore = new WitnessNonceStore({ storageDir: tmpDir });
      const stale = pStore.generateNonce({
        contract_id: "c-stale",
        contract_revision: 1,
        session_id: "s-stale",
        worktree_root: "/repo/wt",
      });

      // 模拟超过 7 天
      const futureTime = Date.now() + 8 * 24 * 60 * 60 * 1000;
      const pruneRes = pStore.pruneExpiredNonces({
        now: futureTime,
        unconsumedTtlMs: 7 * 24 * 60 * 60 * 1000,
      });

      expect(pruneRes.prunedCount).toBe(1);
      expect(pruneRes.prunedNonces).toContain(stale.nonce);
      expect(pStore.peek(stale.nonce)).toBeUndefined();
      expect(fs.existsSync(path.join(tmpDir, `${stale.nonce}.json`))).toBe(
        false,
      );
    });
  });
});
