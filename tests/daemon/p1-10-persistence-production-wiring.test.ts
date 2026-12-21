import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import {
  createMockContainerHost,
  runMockSandboxWorker,
} from "../helpers/a2-mock-execution";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import {
  assertEvidenceControlAndRevision,
  squashMerge,
} from "../../daemon/pipeline/merger";
import {
  archiveContractRecords,
  archiveRetryDir,
  archiveRetryTaskPath,
  enqueueArchiveRetry,
  removeArchiveRetryTask,
  DEFAULT_ARCHIVE_MAX_RETRIES,
} from "../../daemon/pipeline/records-archive";
import {
  auditManifestPath,
  readAuditManifest,
  recordsDir,
} from "../../daemon/guard/audit-manifest";
import {
  WitnessNonceStore,
  getDefaultWitnessNonceStore,
  resetDefaultWitnessNonceStore,
} from "../../daemon/pipeline/sandbox-witness-nonce";
import { createDaemon } from "../../daemon/server";
import {
  createContractDraft,
  softwareContractSchema,
} from "../../src/lib/contract.schema";

/**
 * TASK-P1.10 持久化自愈/GC 生产接入与入队隔离（GAP-P19-01/02/03 修证）。
 *
 * - P110-P1 / P110-P4：Daemon start() 启动恢复点接入归档 Outbox 自愈、Outbox GC、Nonce GC；
 *   「重启」= 同一仓库上 stop 后再次 start；自愈清队、GC 不误删、任一步抛错不阻止启动。
 * - P110-P2：GAP-P19-03 端到端实证与隔离（见文件末尾 describe）。
 *
 * 端口段登记：本文件使用 4880–4909（见 tests/unit/test-port-map.test.ts 守卫，区间互斥）。
 */

const DAY = 24 * 60 * 60 * 1000;

function initGitRepo(prefix: string): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(repo, ["init", "-q", "-b", "main"]);
  git(repo, ["config", "user.email", "t@example.com"]);
  git(repo, ["config", "user.name", "T"]);
  fs.writeFileSync(path.join(repo, "README.md"), "# p1-10\n");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-q", "-m", "init"]);
  return repo;
}

function writeNonceFile(
  dir: string,
  nonce: string,
  fields: { created_at: string; consumed: boolean; consumed_at?: string },
): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${nonce}.json`),
    JSON.stringify({
      nonce,
      contract_id: "c-nonce",
      contract_revision: 1,
      session_id: "s-1",
      worktree_root: "/tmp/wt",
      ...fields,
    }),
  );
}

describe("TASK-P1.10 P110-P1/P4：Daemon 启动恢复点接入持久化自愈与 GC", () => {
  let repo: string;
  let nonceDir: string;

  beforeEach(() => {
    repo = initGitRepo("stagent-p110-daemon-");
    nonceDir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p110-nonce-"));
    resetDefaultWitnessNonceStore({ storageDir: nonceDir });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetDefaultWitnessNonceStore({ storageDir: null });
    safeRmSync(repo);
    safeRmSync(nonceDir);
  });

  it("重启后自愈被触发并清队：Outbox 待补偿任务被补齐 records/manifest 且任务文件移除", async () => {
    const first = createDaemon({
      repoRoot: repo,
      startPort: 4880,
      endPort: 4883,
      persistenceGcIntervalMs: 0,
    });
    await first.start();
    await first.stop();

    // 两次启动之间：模拟上一轮 MERGED 后归档失败留下的 Outbox 任务
    const contractId = "c-p110-heal";
    enqueueArchiveRetry(repo, {
      contract_id: contractId,
      commit_sha: "sha-p110-heal",
      failed_at: new Date().toISOString(),
      last_error: "simulated archive failure",
    });
    expect(fs.existsSync(archiveRetryTaskPath(repo, contractId))).toBe(true);
    expect(readAuditManifest(repo, contractId)).toBeNull();

    const second = createDaemon({
      repoRoot: repo,
      startPort: 4884,
      endPort: 4887,
      persistenceGcIntervalMs: 0,
    });
    try {
      await second.start();
      const report = second.getPersistenceRecoveryReport();
      expect(report?.phase).toBe("startup");
      expect(report?.errors).toEqual([]);
      expect(report?.archiveSelfHealing?.total_scanned).toBe(1);
      const healed = report?.archiveSelfHealing?.succeeded.find(
        (x) => x.contract_id === contractId,
      );
      expect(healed?.deliveryTerminal.delivery_complete).toBe(true);
      expect(fs.existsSync(archiveRetryTaskPath(repo, contractId))).toBe(false);
      expect(readAuditManifest(repo, contractId)?.commit_sha).toBe(
        "sha-p110-heal",
      );
    } finally {
      await second.stop();
    }
  });

  it("启动 GC 被执行且不误删：只清已完成/超期耗尽 Outbox 任务与过期 Nonce，未消费未过期项保留", async () => {
    const now = Date.now();
    // Outbox：已完成（manifest 已存在）→ 清；超期且耗尽 → 清；未超期但耗尽 → 保留（自愈跳过、GC 不删）
    const done = "c-p110-done";
    archiveContractRecords({
      repoRoot: repo,
      contract_id: done,
      commit_sha: "sha-done",
    });
    enqueueArchiveRetry(repo, {
      contract_id: done,
      commit_sha: "sha-other",
      failed_at: new Date(now).toISOString(),
    });
    const expired = "c-p110-expired";
    enqueueArchiveRetry(repo, {
      contract_id: expired,
      failed_at: new Date(now - 15 * DAY).toISOString(),
      retry_count: DEFAULT_ARCHIVE_MAX_RETRIES,
    });
    const fresh = "c-p110-fresh";
    enqueueArchiveRetry(repo, {
      contract_id: fresh,
      failed_at: new Date(now).toISOString(),
      retry_count: DEFAULT_ARCHIVE_MAX_RETRIES,
    });

    // 先切到纯内存单例：reset 会清空旧单例目录，避免抹掉下面写入的 Nonce 文件
    resetDefaultWitnessNonceStore({ storageDir: null });
    // Nonce：已消费超 24h → 清；未消费超 7d → 清；未消费未过期 → 保留；刚消费 → 保留
    writeNonceFile(nonceDir, "n-consumed-old", {
      created_at: new Date(now - 3 * DAY).toISOString(),
      consumed: true,
      consumed_at: new Date(now - 2 * DAY).toISOString(),
    });
    writeNonceFile(nonceDir, "n-unconsumed-old", {
      created_at: new Date(now - 8 * DAY).toISOString(),
      consumed: false,
    });
    writeNonceFile(nonceDir, "n-unconsumed-fresh", {
      created_at: new Date(now - DAY).toISOString(),
      consumed: false,
    });
    writeNonceFile(nonceDir, "n-consumed-fresh", {
      created_at: new Date(now - 60_000).toISOString(),
      consumed: true,
      consumed_at: new Date(now - 30_000).toISOString(),
    });
    resetDefaultWitnessNonceStore({ storageDir: nonceDir });
    expect(getDefaultWitnessNonceStore().size()).toBe(4);

    const daemon = createDaemon({
      repoRoot: repo,
      startPort: 4888,
      endPort: 4891,
      persistenceGcIntervalMs: 0,
    });
    try {
      await daemon.start();
      const report = daemon.getPersistenceRecoveryReport();
      expect(report?.errors).toEqual([]);
      expect(report?.nonceStorageDir).toBe(path.resolve(nonceDir));

      expect(fs.existsSync(archiveRetryTaskPath(repo, done))).toBe(false);
      expect(fs.existsSync(archiveRetryTaskPath(repo, expired))).toBe(false);
      expect(fs.existsSync(archiveRetryTaskPath(repo, fresh))).toBe(true);
      expect(report?.archiveRetryGc?.prunedContractIds).toContain(expired);
      expect(report?.archiveRetryGc?.prunedContractIds).not.toContain(fresh);

      expect([...(report?.nonceGc?.prunedNonces ?? [])].sort()).toEqual([
        "n-consumed-old",
        "n-unconsumed-old",
      ]);
      expect(fs.existsSync(path.join(nonceDir, "n-consumed-old.json"))).toBe(
        false,
      );
      expect(fs.existsSync(path.join(nonceDir, "n-unconsumed-old.json"))).toBe(
        false,
      );
      expect(
        fs.existsSync(path.join(nonceDir, "n-unconsumed-fresh.json")),
      ).toBe(true);
      expect(fs.existsSync(path.join(nonceDir, "n-consumed-fresh.json"))).toBe(
        true,
      );
      // GC 后防重放不放宽：刚消费的 Nonce 仍保留已消费标记
      expect(
        getDefaultWitnessNonceStore().peek("n-consumed-fresh")?.consumed,
      ).toBe(true);
    } finally {
      await daemon.stop();
    }
  });

  it("启动 Nonce GC 抛错不阻止启动：错误留痕，归档自愈与 Outbox GC 照常执行", async () => {
    vi.spyOn(
      getDefaultWitnessNonceStore(),
      "pruneExpiredNonces",
    ).mockImplementation(() => {
      throw new Error("boom-nonce-gc");
    });
    const daemon = createDaemon({
      repoRoot: repo,
      startPort: 4892,
      endPort: 4895,
      persistenceGcIntervalMs: 0,
    });
    try {
      await daemon.start();
      expect(daemon.isRunning).toBe(true);
      const report = daemon.getPersistenceRecoveryReport();
      expect(report?.errors).toEqual(["nonce_gc: boom-nonce-gc"]);
      expect(report?.archiveSelfHealing).not.toBeNull();
      expect(report?.archiveRetryGc).not.toBeNull();
      expect(report?.nonceGc).toBeNull();
      // 崩溃自愈报告结构未改，照常产出
      expect(daemon.getRecoveryReport()).not.toBeNull();
    } finally {
      await daemon.stop();
    }
  });

  it("启动归档自愈与 Outbox GC 抛错不阻止启动：两步错误分别留痕，Nonce GC 照常执行", async () => {
    vi.resetModules();
    vi.doMock("../../daemon/pipeline/merger", async (importOriginal) => ({
      ...(await importOriginal<
        typeof import("../../daemon/pipeline/merger")
      >()),
      recoverAndCompensateMergeArchives: () => {
        throw new Error("boom-archive-heal");
      },
    }));
    vi.doMock(
      "../../daemon/pipeline/records-archive",
      async (importOriginal) => ({
        ...(await importOriginal<
          typeof import("../../daemon/pipeline/records-archive")
        >()),
        pruneArchiveRetryQueue: () => {
          throw new Error("boom-outbox-gc");
        },
      }),
    );
    try {
      const mod = await import("../../daemon/server");
      const nonceMod =
        await import("../../daemon/pipeline/sandbox-witness-nonce");
      nonceMod.resetDefaultWitnessNonceStore({ storageDir: nonceDir });
      const daemon = mod.createDaemon({
        repoRoot: repo,
        startPort: 4896,
        endPort: 4899,
        persistenceGcIntervalMs: 0,
      });
      try {
        await daemon.start();
        expect(daemon.isRunning).toBe(true);
        const report = daemon.getPersistenceRecoveryReport();
        expect(report?.errors).toEqual([
          "archive_self_healing: boom-archive-heal",
          "archive_retry_gc: boom-outbox-gc",
        ]);
        expect(report?.nonceGc).not.toBeNull();
      } finally {
        await daemon.stop();
        nonceMod.resetDefaultWitnessNonceStore({ storageDir: null });
      }
    } finally {
      vi.doUnmock("../../daemon/pipeline/merger");
      vi.doUnmock("../../daemon/pipeline/records-archive");
      vi.resetModules();
    }
  });

  it("定时 GC 以 unref 定时器运行并在 stop() 清理；enableCrashRecovery=false 时不接入", async () => {
    const daemon = createDaemon({
      repoRoot: repo,
      startPort: 4900,
      endPort: 4904,
      persistenceGcIntervalMs: 20,
    });
    await daemon.start();
    try {
      await vi.waitFor(
        () => {
          expect(daemon.getPersistenceRecoveryReport()?.phase).toBe("interval");
        },
        { timeout: 2_000, interval: 10 },
      );
      expect(
        daemon.getPersistenceRecoveryReport()?.archiveSelfHealing,
      ).toBeNull();
    } finally {
      await daemon.stop();
    }
    const stoppedAt = daemon.getPersistenceRecoveryReport()?.ran_at;
    await new Promise((r) => setTimeout(r, 80));
    expect(daemon.getPersistenceRecoveryReport()?.ran_at).toBe(stoppedAt);

    const off = createDaemon({
      repoRoot: repo,
      startPort: 4905,
      endPort: 4909,
      enableCrashRecovery: false,
      persistenceGcIntervalMs: 20,
    });
    try {
      await off.start();
      await new Promise((r) => setTimeout(r, 80));
      expect(off.getPersistenceRecoveryReport()).toBeNull();
    } finally {
      await off.stop();
    }
  });
});

/**
 * TASK-P1.10 P110-P2：GAP-P19-03 实证（先实证再修）。
 * 构造「records 归档失败 + Outbox 目录不可写」，观察 mergeInternal 在 Git 提交落地、
 * 合同已 MERGED 之后是否抛出。
 */
describe("TASK-P1.10 P110-P2：mergeInternal Outbox 入队失败（端到端）", () => {
  let repo: string;
  let store: ContractStore;
  let orchestrator: ContractOrchestrator;
  let containerHost: ReturnType<typeof createMockContainerHost>;

  const makeContract = (title: string) => {
    const draft = createContractDraft({
      title,
      description: "p1-10 outbox enqueue isolation",
      acceptanceCriteria: ["pass"],
      writablePaths: ["src/**"],
      workerSpec: { control_mode: "SANDBOX_ENFORCED" },
      commands: [
        {
          alias: "verify",
          executable: "node",
          args: ["-e", "process.exit(0)"],
          expected_exit_code: 0,
          timeout_seconds: 30,
        },
      ],
    });
    return softwareContractSchema.parse({
      ...draft,
      creation_mode: "SEALED_SPEC",
      lifecycle_state: "PENDING_APPROVAL",
      approval: { status: "PENDING_REVIEW" },
    });
  };

  const audited = async (title: string) => {
    const contract = makeContract(title);
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");
    await runMockSandboxWorker(
      orchestrator,
      contract.contract_id,
      containerHost,
    );
    const worktree = path.join(
      repo,
      ".stagent",
      "worktrees",
      `task-${contract.contract_id}`,
    );
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(worktree, "src", "b.ts"),
      "export const b = 2;\n",
    );
    const outcome = await orchestrator.execute(contract.contract_id);
    expect(outcome.contract.lifecycle_state).toBe("AUDITED");
    return { contract: outcome.contract, evidence: outcome.evidence };
  };

  /** records 目标位置与 Outbox 目录都被普通文件占位，mkdirSync 必然失败 */
  const blockArchiveAndOutbox = (contractId: string) => {
    const rec = recordsDir(repo, contractId);
    fs.mkdirSync(path.dirname(rec), { recursive: true });
    fs.writeFileSync(rec, "blocking-file", "utf8");
    const outbox = archiveRetryDir(repo);
    fs.mkdirSync(path.dirname(outbox), { recursive: true });
    fs.writeFileSync(outbox, "blocking-file", "utf8");
  };

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p110-"));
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

  it("归档失败且 Outbox 写入失败：Git 提交已落地、合同 MERGED，squashMerge 不抛出，交付投影保持未完成", async () => {
    const { contract, evidence } = await audited("outbox blocked");
    blockArchiveAndOutbox(contract.contract_id);
    const headBefore = git(repo, ["rev-parse", "HEAD"]).trim();

    const result = await squashMerge({
      repoRoot: repo,
      contractId: contract.contract_id,
      evidence,
      reviewer: "tina",
    });

    const headAfter = git(repo, ["rev-parse", "HEAD"]).trim();
    expect(headAfter).not.toBe(headBefore);
    expect(result.commitSha).toBe(headAfter);
    expect(store.get(contract.contract_id)?.lifecycle_state).toBe("MERGED");
    expect(result.recordsArchive?.ok).toBe(false);
    expect(result.recordsArchive?.retry_enqueue_error).toBeTruthy();
    expect(result.deliveryTerminal?.delivery_complete).toBe(false);
    // manifest 未写出：不得伪造交付
    expect(fs.existsSync(auditManifestPath(repo, contract.contract_id))).toBe(
      false,
    );
  });

  it("removeArchiveRetryTask 删除失败时内部隔离返回 false、不抛出（任务路径为目录）", () => {
    const contractId = "c-p110-remove";
    const taskPath = archiveRetryTaskPath(repo, contractId);
    fs.mkdirSync(path.join(taskPath, "nested"), { recursive: true });
    expect(() => removeArchiveRetryTask(repo, contractId)).not.toThrow();
    expect(removeArchiveRetryTask(repo, contractId)).toBe(false);
    expect(fs.existsSync(taskPath)).toBe(true);
  });
});

/**
 * TASK-P1.10 P110-P3：GAP-P19-01 选路径乙（维持现状、勘误转正）的行为实证。
 * 把原「源码推断，未实跑」的落盘失败行为实跑一遍：消费标记写盘失败 → 抛出且合并门禁转 E_CANNOT_MERGE；
 * 进程内同一 Nonce 再用即 E_NONCE_ALREADY_CONSUMED；冷启动后该 Nonce 不可用（未放宽重放拦截）。
 */
describe("TASK-P1.10 P110-P3：消费标记落盘失败的实际行为（路径乙）", () => {
  let nonceDir: string;
  const worktree = "/p110/worktree";

  beforeEach(() => {
    nonceDir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p110-consume-"));
    resetDefaultWitnessNonceStore({ storageDir: null });
    resetDefaultWitnessNonceStore({ storageDir: nonceDir });
  });

  afterEach(() => {
    resetDefaultWitnessNonceStore({ storageDir: null });
    safeRmSync(nonceDir);
  });

  /** 生成 Nonce 后把其记录文件替换为非空目录，令消费标记的原子 rename 必然失败 */
  const generateWithBlockedRecord = () => {
    const store = getDefaultWitnessNonceStore();
    const { nonce } = store.generateNonce({
      contract_id: "c-p110-consume",
      contract_revision: 1,
      session_id: "s-p110",
      worktree_root: worktree,
    });
    const record = path.join(nonceDir, `${nonce}.json`);
    fs.rmSync(record);
    fs.mkdirSync(path.join(record, "blocker"), { recursive: true });
    return nonce;
  };

  it("merge 门禁消费 Nonce 时落盘失败 → MergeGateError E_CANNOT_MERGE（不放行）", () => {
    const nonce = generateWithBlockedRecord();
    let caught: unknown = null;
    try {
      assertEvidenceControlAndRevision(
        {
          worker_control_mode: "SANDBOX_ENFORCED",
          contract_revision: 1,
          sandbox_witness: {
            host_kind: "docker/29.6.1",
            via: "exit",
            exit_code: 0,
            duration_ms: 100,
            worktree_root: worktree,
            nonce,
            contract_id: "c-p110-consume",
            contract_revision: 1,
            session_id: "s-p110",
          },
        },
        1,
        worktree,
        { contractId: "c-p110-consume", consumeNonce: true },
      );
    } catch (err) {
      caught = err;
    }
    expect(caught).toMatchObject({
      name: "MergeGateError",
      code: "E_CANNOT_MERGE",
    });
    expect(String((caught as Error).message)).toContain("Nonce 校验/消费失败");
  });

  it("落盘失败后：内存已标记消费（进程内重放即拒），冷启动后该 Nonce 不可用", () => {
    const nonce = generateWithBlockedRecord();
    const store = getDefaultWitnessNonceStore();
    const params = {
      nonce,
      contract_id: "c-p110-consume",
      contract_revision: 1,
      worktree_root: worktree,
      session_id: "s-p110",
    };
    expect(() => store.verifyAndConsume(params)).toThrow();
    // 现状（无回滚）：内存态已置 consumed，与磁盘分叉
    expect(store.peek(nonce)?.consumed).toBe(true);
    expect(() => store.verifyAndConsume(params)).toThrow(
      /E_NONCE_ALREADY_CONSUMED/,
    );
    // 冷启动：被阻断的记录不可解析 → 不装载 → 再用即 E_NONCE_NOT_FOUND（不形成重放窗口）
    const recovered = new WitnessNonceStore({
      storageDir: nonceDir,
    });
    expect(recovered.peek(nonce)).toBeUndefined();
    expect(() => recovered.verifyAndConsume(params)).toThrow(
      /E_NONCE_NOT_FOUND/,
    );
  });
});
