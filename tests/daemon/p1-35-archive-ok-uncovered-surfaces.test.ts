/**
 * TASK-P1.35：archive_ok 未覆盖面修证（Daemon 侧）。
 * 覆盖 DoD P135-P3：
 * - 显式补偿接口 POST /api/contracts/:id/compensate-archive（Q3 默认 A）：
 *   补偿成功收敛「已交付归档」、补偿再次失败不误报、非 MERGED / 已归档 / 读取异常 409 且不补偿、重复调用幂等；
 * - deliveryTerminal 与随后 STATE_CHANGED.archive_ok 同源一致（合入回执口径 / 补偿回执口径）；
 * - DELIVERED 锁定：真实 MERGED 合同 journey_archived=false、delivery_state 不出现 DELIVERED（Q1 / Q2 默认）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import {
  createContractDraft,
  lifecycleStateSchema,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import { projectDeliveryState } from "../../src/lib/state/delivery-state";
import { publicDeliveryCopy } from "../../src/lib/state/terminal-delivery-closure";
import type { StateChangedPayload } from "../../src/lib/ipc/frames";
import { readArchiveSignal } from "../../daemon/state/presentation-projector";
import { loadPresentationSnapshot } from "../../daemon/state/presentation-store";
import {
  auditManifestPath,
  recordsDir,
} from "../../daemon/guard/audit-manifest";
import {
  archiveContractRecords,
  enqueueArchiveRetry,
  getArchiveRetryTask,
} from "../../daemon/pipeline/records-archive";
import { createDaemon, type StagentDaemon } from "../../daemon/server";

const ARCHIVED = "已交付归档";
const ARCHIVE_INCOMPLETE = "已合入（归档未完成，尚未标交付完成）";

function makeContract(
  lifecycle: "MERGED" | "AUDITED" | "EXECUTING",
  title = "p135 合同",
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "p1.35 archive_ok uncovered surfaces",
    acceptanceCriteria: ["ok"],
    writablePaths: ["src/**"],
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
    lifecycle_state: lifecycle,
    approval: {
      status: "APPROVED",
      approved_by: "tina",
      approved_at: "2026-12-04T00:00:00.000Z",
      approved_revision: draft.approval?.approved_revision ?? 1,
    },
  });
}

/** 把记录目录位置占成普通文件，使归档 / 补偿的 mkdir 失败（与 P0.16 同一模拟手法）。 */
function blockRecordsDir(repo: string, contractId: string): string {
  const target = recordsDir(repo, contractId);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, "blocking-file", "utf8");
  return target;
}

describe("TASK-P1.35 archive_ok 未覆盖面（Daemon）", () => {
  let repo: string;
  let daemon: StagentDaemon | null = null;
  let stateFrames: StateChangedPayload[] = [];

  function initGitRepo(): void {
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
  }

  function seedContract(contract: SoftwareContract): void {
    const dir = path.join(repo, ".stagent", "contracts");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, `${contract.contract_id}.json`),
      JSON.stringify(contract, null, 2),
      "utf8",
    );
  }

  async function startDaemon(): Promise<{ base: string; token: string }> {
    daemon = createDaemon({
      repoRoot: repo,
      startPort: 3740,
      endPort: 3749,
      enableCrashRecovery: false,
    });
    const info = await daemon.start();
    const original = daemon.broadcast.bind(daemon);
    vi.spyOn(daemon, "broadcast").mockImplementation(((
      type: string,
      payload?: unknown,
    ) => {
      if (type === "STATE_CHANGED") {
        stateFrames.push(payload as StateChangedPayload);
      }
      return original(type as never, payload);
    }) as typeof daemon.broadcast);
    return {
      base: `http://127.0.0.1:${info.port}`,
      token: daemon.getSessionToken() ?? "",
    };
  }

  async function compensate(
    base: string,
    token: string,
    contractId: string,
    method = "POST",
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const res = await fetch(
      `${base}/api/contracts/${encodeURIComponent(contractId)}/compensate-archive`,
      {
        method,
        headers: { authorization: `Bearer ${token}`, connection: "close" },
      },
    );
    return {
      status: res.status,
      body: (await res.json()) as Record<string, unknown>,
    };
  }

  function framesFor(contractId: string): StateChangedPayload[] {
    return stateFrames.filter((f) => f.contract_id === contractId);
  }

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p135-"));
    stateFrames = [];
    initGitRepo();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (daemon?.isRunning) await daemon.stop();
    daemon = null;
    safeRmSync(repo);
  });

  describe("显式补偿接口 POST /api/contracts/:id/compensate-archive", () => {
    it("MERGED + 归档失败 → 补偿成功，STATE_CHANGED.archive_ok=true、文案收敛已交付归档、Outbox 任务移除", async () => {
      const c = makeContract("MERGED", "补偿成功");
      seedContract(c);
      enqueueArchiveRetry(repo, {
        contract_id: c.contract_id,
        commit_sha: "sha-p135",
        failed_at: new Date().toISOString(),
        retry_count: 10,
        last_error: "simulated archive failure",
      });
      expect(readArchiveSignal(repo, c.contract_id)).toBe(false);

      const { base, token } = await startDaemon();
      const r = await compensate(base, token, c.contract_id);

      expect(r.status).toBe(200);
      expect(r.body["ok"]).toBe(true);
      expect(r.body["archive_ok"]).toBe(true);
      const terminal = r.body["deliveryTerminal"] as {
        delivery_complete: boolean;
        label: string;
      };
      expect(terminal.delivery_complete).toBe(true);
      expect(terminal.label).toBe(ARCHIVED);

      const frames = framesFor(c.contract_id);
      expect(frames.length).toBeGreaterThan(0);
      const last = frames[frames.length - 1]!;
      expect(last.archive_ok).toBe(true);
      expect(last.message).toBe(`补偿成功：${ARCHIVED}`);
      // 回执与随后推送一致
      expect(terminal.delivery_complete).toBe(last.archive_ok);

      expect(readArchiveSignal(repo, c.contract_id)).toBe(true);
      expect(getArchiveRetryTask(repo, c.contract_id)).toBeNull();
      const snap = loadPresentationSnapshot(repo).contracts[c.contract_id];
      expect(snap?.archive_ok).toBe(true);
      // 沿用 Outbox 任务里的提交号写入交付摘要
      const summary = JSON.parse(
        fs.readFileSync(
          path.join(recordsDir(repo, c.contract_id), "delivery-summary.json"),
          "utf8",
        ),
      ) as { commit_sha: string | null };
      expect(summary.commit_sha).toBe("sha-p135");
    });

    it("补偿再次失败 → 仍 archive_ok=false、不误报已交付", async () => {
      const c = makeContract("MERGED", "补偿失败");
      seedContract(c);
      blockRecordsDir(repo, c.contract_id);

      const { base, token } = await startDaemon();
      const r = await compensate(base, token, c.contract_id);

      expect(r.status).toBe(200);
      expect(r.body["ok"]).toBe(false);
      expect(r.body["archive_ok"]).toBe(false);
      const terminal = r.body["deliveryTerminal"] as {
        delivery_complete: boolean;
        label: string;
      };
      expect(terminal.delivery_complete).toBe(false);
      expect(terminal.label).not.toContain(ARCHIVED);

      const frames = framesFor(c.contract_id);
      const last = frames[frames.length - 1]!;
      expect(last.archive_ok).toBe(false);
      expect(last.message).toBe(`补偿失败：${ARCHIVE_INCOMPLETE}`);
      expect(last.message).not.toContain(ARCHIVED);
      expect(terminal.delivery_complete).toBe(last.archive_ok);
    });

    it("非 MERGED → 409，不调用补偿（不建记录目录、不广播）", async () => {
      const c = makeContract("AUDITED", "未合入");
      seedContract(c);
      const { base, token } = await startDaemon();
      const r = await compensate(base, token, c.contract_id);
      expect(r.status).toBe(409);
      expect(r.body["code"]).toBe("E_ARCHIVE_COMPENSATION_NOT_MERGED");
      expect(fs.existsSync(recordsDir(repo, c.contract_id))).toBe(false);
      expect(framesFor(c.contract_id)).toHaveLength(0);
    });

    it("已归档（archive_ok=true）→ 409，manifest 原样不动", async () => {
      const c = makeContract("MERGED", "已归档");
      seedContract(c);
      archiveContractRecords({
        repoRoot: repo,
        contract_id: c.contract_id,
        commit_sha: "sha-archived",
      });
      const manifest = auditManifestPath(repo, c.contract_id);
      const before = fs.readFileSync(manifest, "utf8");
      const { base, token } = await startDaemon();
      const r = await compensate(base, token, c.contract_id);
      expect(r.status).toBe(409);
      expect(r.body["code"]).toBe("E_ARCHIVE_ALREADY_CONFIRMED");
      expect(fs.readFileSync(manifest, "utf8")).toBe(before);
      expect(framesFor(c.contract_id)).toHaveLength(0);
    });

    it("manifest 读取异常（undefined，无法确认）→ 409，不补偿、损坏文件原样保留", async () => {
      const c = makeContract("MERGED", "无法确认");
      seedContract(c);
      const manifest = auditManifestPath(repo, c.contract_id);
      fs.mkdirSync(path.dirname(manifest), { recursive: true });
      fs.writeFileSync(manifest, "{not json", "utf8");
      expect(readArchiveSignal(repo, c.contract_id)).toBeUndefined();
      const listBefore = fs.readdirSync(path.dirname(manifest)).sort();

      const { base, token } = await startDaemon();
      const r = await compensate(base, token, c.contract_id);
      expect(r.status).toBe(409);
      expect(r.body["code"]).toBe("E_ARCHIVE_SIGNAL_UNREADABLE");
      expect(fs.readFileSync(manifest, "utf8")).toBe("{not json");
      expect(fs.readdirSync(path.dirname(manifest)).sort()).toEqual(listBefore);
      expect(framesFor(c.contract_id)).toHaveLength(0);
    });

    it("重复调用幂等：首次补偿成功，再次调用 409 且记录不变", async () => {
      const c = makeContract("MERGED", "幂等");
      seedContract(c);
      const { base, token } = await startDaemon();
      const first = await compensate(base, token, c.contract_id);
      expect(first.status).toBe(200);
      expect(first.body["ok"]).toBe(true);
      const manifest = auditManifestPath(repo, c.contract_id);
      const dir = recordsDir(repo, c.contract_id);
      const before = fs.readFileSync(manifest, "utf8");
      const listBefore = fs.readdirSync(dir).sort();
      const framesAfterFirst = framesFor(c.contract_id).length;

      const second = await compensate(base, token, c.contract_id);
      expect(second.status).toBe(409);
      expect(second.body["code"]).toBe("E_ARCHIVE_ALREADY_CONFIRMED");
      expect(fs.readFileSync(manifest, "utf8")).toBe(before);
      expect(fs.readdirSync(dir).sort()).toEqual(listBefore);
      expect(framesFor(c.contract_id)).toHaveLength(framesAfterFirst);
    });

    it("合同不存在 → 404；非 POST → 405；均不补偿", async () => {
      const c = makeContract("MERGED", "方法");
      seedContract(c);
      const { base, token } = await startDaemon();
      const missing = await compensate(base, token, "no-such-contract");
      expect(missing.status).toBe(404);
      const wrongMethod = await compensate(base, token, c.contract_id, "GET");
      expect(wrongMethod.status).toBe(405);
      expect(fs.existsSync(recordsDir(repo, c.contract_id))).toBe(false);
    });

    it("未带 Session Token → 401（沿用 /api/contracts 统一鉴权）", async () => {
      const c = makeContract("MERGED", "鉴权");
      seedContract(c);
      const { base } = await startDaemon();
      const res = await fetch(
        `${base}/api/contracts/${c.contract_id}/compensate-archive`,
        { method: "POST", headers: { connection: "close" } },
      );
      expect(res.status).toBe(401);
      expect(fs.existsSync(recordsDir(repo, c.contract_id))).toBe(false);
    });
  });

  describe("deliveryTerminal 与 STATE_CHANGED.archive_ok 同源一致（设计如此，补回归）", () => {
    // 合并接口回执按 merger 同一口径构造：publicDeliveryCopy({ archive_ok: archive.ok })；
    // 随后 emitContractUpdate → publishPresentationState 读 manifest 得出 archive_ok。
    for (const scenario of ["归档成功", "归档失败"] as const) {
      it(`合入${scenario}：回执 delivery_complete 与随后推送 archive_ok 一致`, async () => {
        const c = makeContract("MERGED", scenario);
        seedContract(c);
        if (scenario === "归档失败") blockRecordsDir(repo, c.contract_id);
        const archive = archiveContractRecords({
          repoRoot: repo,
          contract_id: c.contract_id,
          commit_sha: "sha-merge",
        });
        expect(archive.ok).toBe(scenario === "归档成功");
        const receipt = publicDeliveryCopy({
          lifecycle_state: "MERGED",
          archive_ok: archive.ok,
        });

        await startDaemon();
        daemon!.emitContractUpdate(c);
        const frames = framesFor(c.contract_id);
        expect(frames).toHaveLength(1);
        expect(frames[0]!.archive_ok).toBe(receipt.delivery_complete);
        if (scenario === "归档失败") {
          expect(frames[0]!.message).not.toContain(ARCHIVED);
        }
      });
    }
  });

  describe("DELIVERED 锁定（运行期不可达，Q1 / Q2 默认不改）", () => {
    it("合同 lifecycle 枚举不含 DELIVERED", () => {
      expect(lifecycleStateSchema.safeParse("DELIVERED").success).toBe(false);
    });

    it("真实 MERGED 合同即使 archive_ok=true：journey_archived=false，delivery_state 不出现 DELIVERED", async () => {
      const c = makeContract("MERGED", "少报不误报");
      seedContract(c);
      archiveContractRecords({ repoRoot: repo, contract_id: c.contract_id });
      await startDaemon();
      daemon!.emitContractUpdate(c);
      const frames = framesFor(c.contract_id);
      expect(frames).toHaveLength(1);
      expect(frames[0]!.archive_ok).toBe(true);
      expect(frames[0]!.journey_archived).toBe(false);
      expect(
        projectDeliveryState({ lifecycle_state: c.lifecycle_state }),
      ).not.toBe("DELIVERED");
    });
  });
});
