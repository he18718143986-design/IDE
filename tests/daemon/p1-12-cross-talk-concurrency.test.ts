/**
 * TASK-P1.12: 多 Worktree 并发与路径隔离专项测试
 * 验证：
 * 1. WitnessNonceStore 强制 repoRoot 注入消除 process.cwd() 漂移；
 * 2. 多任务 Worktree 物理路径严格隔离；
 * 3. 归档补偿 Outbox 队列按 contract_id 隔离并发；
 * 4. StagentDaemon 启动时自动将 Nonce 单例与权威 repoRoot 绑定。
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { safeRmSync } from "../helpers/tmp";
import {
  WitnessNonceStore,
  getDefaultWitnessNonceStore,
  resetDefaultWitnessNonceStore,
  DEFAULT_NONCE_STORAGE_DIR,
} from "../../daemon/pipeline/sandbox-witness-nonce";
import { getWorktreePath } from "../../daemon/git/worktree-manager";
import {
  enqueueArchiveRetry,
  getArchiveRetryTask,
  listArchiveRetryTasks,
  removeArchiveRetryTask,
  archiveRetryDir,
} from "../../daemon/pipeline/records-archive";

describe("TASK-P1.12 跨工作区状态隔离与路径并发测试", () => {
  let tempBase: string;
  let repoA: string;
  let repoB: string;

  beforeEach(() => {
    tempBase = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p112-test-"));
    repoA = path.join(tempBase, "repo-A");
    repoB = path.join(tempBase, "repo-B");
    fs.mkdirSync(repoA, { recursive: true });
    fs.mkdirSync(repoB, { recursive: true });
    resetDefaultWitnessNonceStore({ storageDir: null });
  });

  afterEach(() => {
    resetDefaultWitnessNonceStore({ storageDir: null });
    safeRmSync(tempBase);
  });

  describe("P112-P1 & P112-P4: WitnessNonceStore 消除 cwd 漂移与 repoRoot 绑定", () => {
    it("缺省未注入 repoRoot 时标记 isDefaultCwdStorage = true", () => {
      const store = new WitnessNonceStore();
      expect(store.isDefaultCwdStorage).toBe(true);
      expect(store.getStorageDir()).toBe(
        path.resolve(process.cwd(), DEFAULT_NONCE_STORAGE_DIR),
      );
    });

    it("显式传入 repoRoot 时落盘目录绑定至 repoRoot 且 isDefaultCwdStorage = false", () => {
      const store = new WitnessNonceStore({ repoRoot: repoA });
      expect(store.isDefaultCwdStorage).toBe(false);
      expect(store.getStorageDir()).toBe(
        path.resolve(repoA, DEFAULT_NONCE_STORAGE_DIR),
      );
      expect(store.boundRepoRoot).toBe(path.resolve(repoA));
    });

    it("不同仓库的 NonceStore 独立落盘，互不串扰", () => {
      const storeA = new WitnessNonceStore({ repoRoot: repoA });
      const storeB = new WitnessNonceStore({ repoRoot: repoB });

      const nonceA = storeA.generateNonce({
        contract_id: "c-a",
        contract_revision: 1,
        session_id: "s-a",
        worktree_root: repoA,
      });

      const nonceB = storeB.generateNonce({
        contract_id: "c-b",
        contract_revision: 1,
        session_id: "s-b",
        worktree_root: repoB,
      });

      const dirA = path.resolve(repoA, DEFAULT_NONCE_STORAGE_DIR);
      const dirB = path.resolve(repoB, DEFAULT_NONCE_STORAGE_DIR);

      expect(fs.existsSync(path.join(dirA, `${nonceA.nonce}.json`))).toBe(true);
      expect(fs.existsSync(path.join(dirA, `${nonceB.nonce}.json`))).toBe(
        false,
      );

      expect(fs.existsSync(path.join(dirB, `${nonceB.nonce}.json`))).toBe(true);
      expect(fs.existsSync(path.join(dirB, `${nonceA.nonce}.json`))).toBe(
        false,
      );
    });

    it("getDefaultWitnessNonceStore 支持从默认 cwd 态平滑重绑定至 repoRoot", () => {
      // 重设为默认无参构造（处于 cwd 兜底态）
      resetDefaultWitnessNonceStore();
      const initial = getDefaultWitnessNonceStore();
      expect(initial.isDefaultCwdStorage).toBe(true);

      // 后续传入权威 repoRoot，单例自动平滑重绑定
      const rebound = getDefaultWitnessNonceStore({ repoRoot: repoA });
      expect(rebound.isDefaultCwdStorage).toBe(false);
      expect(rebound.getStorageDir()).toBe(
        path.resolve(repoA, DEFAULT_NONCE_STORAGE_DIR),
      );
    });
  });

  describe("P112-P1 & P112-P2: 多任务 Worktree 路径隔离", () => {
    it("并发生成不同 contractId 的 Worktree 路径互不重叠", () => {
      const path1 = getWorktreePath(repoA, "contract-alpha");
      const path2 = getWorktreePath(repoA, "contract-beta");

      expect(path1).not.toBe(path2);
      expect(path1).toBe(
        path.resolve(repoA, ".stagent", "worktrees", "task-contract-alpha"),
      );
      expect(path2).toBe(
        path.resolve(repoA, ".stagent", "worktrees", "task-contract-beta"),
      );
    });
  });

  describe("P112-P1 & P112-P2: Outbox 补偿队列跨任务隔离", () => {
    it("多 contract 并发入队与自愈任务互不覆盖", () => {
      enqueueArchiveRetry(repoA, {
        contract_id: "contract-1",
        failed_at: new Date().toISOString(),
        commit_sha: "sha-1",
        last_error: "err-1",
      });

      enqueueArchiveRetry(repoA, {
        contract_id: "contract-2",
        failed_at: new Date().toISOString(),
        commit_sha: "sha-2",
        last_error: "err-2",
      });

      const list = listArchiveRetryTasks(repoA);
      expect(list.length).toBe(2);
      const ids = list.map((t) => t.contract_id);
      expect(ids).toContain("contract-1");
      expect(ids).toContain("contract-2");

      // 独立获取与独立移除
      expect(getArchiveRetryTask(repoA, "contract-1")?.commit_sha).toBe(
        "sha-1",
      );
      expect(getArchiveRetryTask(repoA, "contract-2")?.commit_sha).toBe(
        "sha-2",
      );

      removeArchiveRetryTask(repoA, "contract-1");
      expect(getArchiveRetryTask(repoA, "contract-1")).toBeNull();
      expect(getArchiveRetryTask(repoA, "contract-2")).not.toBeNull();
    });
  });
});
