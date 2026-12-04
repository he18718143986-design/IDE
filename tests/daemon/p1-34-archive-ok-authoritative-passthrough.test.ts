/**
 * TASK-P1.34：archive_ok 权威透传修证（Daemon 侧）。
 * 覆盖 DoD P134-P2 / P134-P3：只读派生、MERGED 文案按信号、载荷透传、
 * 旧快照兼容、合同列表旁路映射、启动自愈后重投影收敛。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import {
  humanMessageFor,
  projectContract,
  readArchiveSignal,
  toStateChangedPayload,
} from "../../daemon/state/presentation-projector";
import {
  loadPresentationSnapshot,
  presentationStatePath,
} from "../../daemon/state/presentation-store";
import {
  auditManifestPath,
  writeAuditManifest,
} from "../../daemon/guard/audit-manifest";
import {
  archiveContractRecords,
  enqueueArchiveRetry,
} from "../../daemon/pipeline/records-archive";
import { createDaemon, type StagentDaemon } from "../../daemon/server";

const ARCHIVED = "已交付归档";
const ARCHIVE_INCOMPLETE = "已合入（归档未完成，尚未标交付完成）";
const UNCONFIRMED = "已合入项目";

function makeContract(
  lifecycle: "MERGED" | "AUDITED" | "EXECUTING",
  title = "p134 合同",
): SoftwareContract {
  const draft = createContractDraft({
    title,
    description: "p1.34 archive_ok passthrough",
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

describe("TASK-P1.34 archive_ok 权威透传（Daemon）", () => {
  let repo: string;

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p134-"));
  });

  afterEach(() => {
    safeRmSync(repo);
  });

  describe("readArchiveSignal：audit-manifest 只读派生", () => {
    it("manifest 存在且 contract_id 一致 → true", () => {
      const r = archiveContractRecords({
        repoRoot: repo,
        contract_id: "c-ok",
        commit_sha: "sha-1",
      });
      expect(r.ok).toBe(true);
      expect(readArchiveSignal(repo, "c-ok")).toBe(true);
    });

    it("manifest 缺失（归档失败 / 未归档）→ false", () => {
      expect(readArchiveSignal(repo, "c-missing")).toBe(false);
    });

    it("manifest 损坏 → undefined（无法确认，不猜）", () => {
      const target = auditManifestPath(repo, "c-corrupt");
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "{not json", "utf8");
      expect(readArchiveSignal(repo, "c-corrupt")).toBeUndefined();
    });

    it("manifest contract_id 不一致 → false（与 Outbox 防重同口径）", () => {
      writeAuditManifest(repo, { contract_id: "c-other", snapshot: {} });
      const src = auditManifestPath(repo, "c-other");
      const dst = auditManifestPath(repo, "c-mismatch");
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
      expect(readArchiveSignal(repo, "c-mismatch")).toBe(false);
    });

    it("只读：派生前后 records 目录内容不变", () => {
      archiveContractRecords({ repoRoot: repo, contract_id: "c-ro" });
      const target = auditManifestPath(repo, "c-ro");
      const before = fs.readFileSync(target, "utf8");
      const dir = path.dirname(target);
      const listBefore = fs.readdirSync(dir).sort();
      readArchiveSignal(repo, "c-ro");
      readArchiveSignal(repo, "c-absent");
      expect(fs.readFileSync(target, "utf8")).toBe(before);
      expect(fs.readdirSync(dir).sort()).toEqual(listBefore);
      expect(
        fs.existsSync(path.dirname(auditManifestPath(repo, "c-absent"))),
      ).toBe(false);
    });
  });

  describe("projectContract / toStateChangedPayload：MERGED 文案与载荷按信号", () => {
    const merged = makeContract("MERGED", "登录页");

    it("archive_ok=true → 已交付归档，载荷带 archive_ok=true", () => {
      const rec = projectContract(merged, { archive_ok: true });
      expect(rec?.message).toBe(`登录页：${ARCHIVED}`);
      expect(rec?.archive_ok).toBe(true);
      expect(toStateChangedPayload(rec!).archive_ok).toBe(true);
      expect(toStateChangedPayload(rec!).message).toBe(`登录页：${ARCHIVED}`);
    });

    it("archive_ok=false（归档失败）→ 不误报已交付", () => {
      const rec = projectContract(merged, { archive_ok: false });
      expect(rec?.message).toBe(`登录页：${ARCHIVE_INCOMPLETE}`);
      expect(rec?.message).not.toContain(ARCHIVED);
      expect(toStateChangedPayload(rec!).archive_ok).toBe(false);
    });

    it("信号缺失（无法确认）→ 保守文案，载荷不带 archive_ok", () => {
      const rec = projectContract(merged, {});
      expect(rec?.message).toBe(`登录页：${UNCONFIRMED}`);
      expect(rec?.message).not.toContain(ARCHIVED);
      expect(rec && "archive_ok" in rec).toBe(false);
      expect("archive_ok" in toStateChangedPayload(rec!)).toBe(false);
    });

    it("非 MERGED：文案与载荷不变，即使误传 archive_ok 也忽略", () => {
      const audited = makeContract("AUDITED", "登录页");
      const plain = projectContract(audited, { evidence: { can_merge: true } });
      const withSignal = projectContract(audited, {
        evidence: { can_merge: true },
        archive_ok: true,
      });
      expect(plain).not.toBeNull();
      expect(withSignal?.message).toBe(plain?.message);
      expect(withSignal && "archive_ok" in withSignal).toBe(false);
      const { persisted_at: _a, ...p1 } = toStateChangedPayload(plain!);
      const { persisted_at: _b, ...p2 } = toStateChangedPayload(withSignal!);
      expect(p2).toEqual(p1);
    });

    it("PRESENTATION_MESSAGES 表本身不改：humanMessageFor(MERGED) 仍为已交付归档", () => {
      expect(humanMessageFor("MERGED")).toBe(ARCHIVED);
    });
  });

  describe("presentation-store：旧快照兼容与字段校验", () => {
    it("旧快照无 archive_ok 字段时照常读取（按缺省）", () => {
      const file = presentationStatePath(repo);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        JSON.stringify({
          version: 1,
          updated_at: "2026-12-01T00:00:00.000Z",
          contracts: {
            legacy: {
              contract_id: "legacy",
              presentation_state: "MERGED",
              lifecycle_state: "MERGED",
              approval_status: "APPROVED",
              message: ARCHIVED,
              updated_at: "2026-12-01T00:00:00.000Z",
            },
          },
        }),
        "utf8",
      );
      const snap = loadPresentationSnapshot(repo);
      expect(snap.contracts["legacy"]).toBeDefined();
      expect(snap.contracts["legacy"]?.archive_ok).toBeUndefined();
    });

    it("archive_ok 非布尔时该记录不被采信", () => {
      const file = presentationStatePath(repo);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        JSON.stringify({
          version: 1,
          updated_at: "2026-12-01T00:00:00.000Z",
          contracts: {
            bad: {
              contract_id: "bad",
              presentation_state: "MERGED",
              lifecycle_state: "MERGED",
              approval_status: "APPROVED",
              message: ARCHIVED,
              updated_at: "2026-12-01T00:00:00.000Z",
              archive_ok: "yes",
            },
          },
        }),
        "utf8",
      );
      expect(loadPresentationSnapshot(repo).contracts["bad"]).toBeUndefined();
    });
  });

  describe("Daemon 集成：合同列表旁路映射与启动自愈后重投影", () => {
    let daemon: StagentDaemon | null = null;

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

    async function startDaemon(
      enableCrashRecovery = false,
    ): Promise<{ base: string; token: string }> {
      // 启动自愈（含归档 Outbox）挂在崩溃恢复开关下，生产默认开启
      daemon = createDaemon({
        repoRoot: repo,
        startPort: 3720,
        endPort: 3729,
        enableCrashRecovery,
      });
      const info = await daemon.start();
      return {
        base: `http://127.0.0.1:${info.port}`,
        token: daemon.getSessionToken() ?? "",
      };
    }

    afterEach(async () => {
      if (daemon?.isRunning) await daemon.stop();
      daemon = null;
    });

    it("GET /api/contracts：合同本体不加字段，archive_ok_by_contract 按 manifest 给出", async () => {
      initGitRepo();
      const archived = makeContract("MERGED", "已归档");
      const failed = makeContract("MERGED", "归档失败");
      const audited = makeContract("AUDITED", "未合入");
      seedContract(archived);
      seedContract(failed);
      seedContract(audited);
      archiveContractRecords({
        repoRoot: repo,
        contract_id: archived.contract_id,
      });

      const { base, token } = await startDaemon();
      const res = await fetch(`${base}/api/contracts`, {
        headers: { authorization: `Bearer ${token}`, connection: "close" },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        contracts: Array<Record<string, unknown>>;
        archive_ok_by_contract: Record<string, boolean>;
      };
      expect(body.contracts).toHaveLength(3);
      for (const c of body.contracts) {
        expect("archive_ok" in c).toBe(false);
      }
      expect(body.archive_ok_by_contract).toEqual({
        [archived.contract_id]: true,
        [failed.contract_id]: false,
      });
    });

    it("GET /api/contracts：无可确认的 MERGED 合同时不输出 archive_ok_by_contract（响应形状同旧版）", async () => {
      initGitRepo();
      seedContract(makeContract("AUDITED", "未合入"));
      const { base, token } = await startDaemon();
      const res = await fetch(`${base}/api/contracts`, {
        headers: { authorization: `Bearer ${token}`, connection: "close" },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      expect("archive_ok_by_contract" in body).toBe(false);
      expect(Array.isArray(body["contracts"])).toBe(true);
    });

    it("启动：旧快照无条件「已交付归档」被按权威信号更正；Outbox 补偿成功后收敛为已交付归档", async () => {
      initGitRepo();
      const healed = makeContract("MERGED", "补偿收敛");
      const stale = makeContract("MERGED", "旧快照");
      seedContract(healed);
      seedContract(stale);
      // 归档失败后入 Outbox，等待启动自愈
      enqueueArchiveRetry(repo, {
        contract_id: healed.contract_id,
        commit_sha: "sha-p134",
        failed_at: new Date().toISOString(),
        last_error: "simulated archive failure",
      });
      // 旧版本 Daemon 落下的快照：MERGED 一律「已交付归档」、无 archive_ok
      const file = presentationStatePath(repo);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const legacy = (id: string) => ({
        contract_id: id,
        presentation_state: "MERGED",
        lifecycle_state: "MERGED",
        approval_status: "APPROVED",
        message: ARCHIVED,
        updated_at: "2026-12-01T00:00:00.000Z",
      });
      fs.writeFileSync(
        file,
        JSON.stringify({
          version: 1,
          updated_at: "2026-12-01T00:00:00.000Z",
          contracts: {
            [healed.contract_id]: legacy(healed.contract_id),
            [stale.contract_id]: legacy(stale.contract_id),
          },
        }),
        "utf8",
      );

      await startDaemon(true);
      const report = daemon?.getPersistenceRecoveryReport();
      expect(
        report?.archiveSelfHealing?.succeeded.map((x) => x.contract_id),
      ).toContain(healed.contract_id);
      const snap = loadPresentationSnapshot(repo);
      const h = snap.contracts[healed.contract_id];
      const s = snap.contracts[stale.contract_id];
      expect(h?.archive_ok).toBe(true);
      expect(h?.message).toBe(`补偿收敛：${ARCHIVED}`);
      expect(s?.archive_ok).toBe(false);
      expect(s?.message).toBe(`旧快照：${ARCHIVE_INCOMPLETE}`);
      expect(s?.message).not.toContain(ARCHIVED);
    });
  });
});
