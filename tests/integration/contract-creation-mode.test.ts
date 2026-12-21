import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import { createDaemon, type StagentDaemon } from "../../daemon/server";
import {
  ContractStore,
  E_CREATION_MODE_IMMUTABLE,
} from "../../daemon/pipeline/contract-store";
import {
  createContractDraft,
  effectiveCreationMode,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import {
  EMPTY_DEMO_GATE,
  emptySchemeDraft,
  type SchemeDraft,
} from "../../src/lib/journey/scheme-draft";
import { resetConfirmSchemeTransactionsForTest } from "../../src/lib/journey/confirm-scheme-atomic";
import { buildScopePlan } from "../../daemon/supervisor/scope-plan-builder";
import {
  scopePlanToContractScope,
  type ScopePlan,
} from "../../src/lib/journey/scope-plan";

/**
 * TASK-P1.31（P131-P2）：合同 `creation_mode` 服务端判定、防伪造、写一次锁定、分级准入留痕与存量兼容。
 *
 * 起真 Daemon，走 `POST /api/contracts` 签署入口：
 * - 带 `confirmation_id`（先冻结快照）→ `SEALED_SPEC`；
 * - 不带 → `LEGACY_DIRECT`，按 Q1 降人工批准并留痕；
 * - 请求体自带 `creation_mode` 一律被服务端覆盖；
 * - 缺字段存量合同可读，按 `LEGACY_DIRECT` 语义处理，且已签署后不得事后补写。
 */

interface Created {
  contract: SoftwareContract;
  admission: { decision: string } | null;
}

describe("TASK-P1.31 合同 creation_mode（真 Daemon）", () => {
  let repo: string;
  let daemon: StagentDaemon | null = null;
  let base: string;
  let token: string;
  let sourceTurns: Array<{ turn_id: string; turn_text_sha256: string }> = [];

  beforeEach(async () => {
    resetConfirmSchemeTransactionsForTest();
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p131-mode-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);

    daemon = createDaemon({
      repoRoot: repo,
      // 3860–3869：避开既有测试端口段（3800–3809 / 3830 段等）
      startPort: 3860,
      endPort: 3869,
      enableCrashRecovery: false,
    });
    const info = await daemon.start();
    base = `http://127.0.0.1:${info.port}`;
    token = daemon.getSessionToken() ?? "";
    const registered = await call<{
      turn_id: string;
      turn_text_sha256: string;
    }>("POST", "/api/supervisor/turns", {
      text: "按项目维度汇总进度与预算，并对超期节点发出预警",
    });
    expect(registered.status).toBe(201);
    sourceTurns = [
      {
        turn_id: registered.body.turn_id,
        turn_text_sha256: registered.body.turn_text_sha256,
      },
    ];
  });

  afterEach(async () => {
    try {
      if (daemon?.isRunning) await daemon.stop();
    } catch {
      // 停服失败不该掩盖断言失败
    }
    daemon = null;
    try {
      safeRmSync(repo);
    } catch {
      // 临时目录残留不影响断言
    }
  });

  const auth = () => ({
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
    connection: "close",
  });

  async function call<T = Record<string, unknown>>(
    method: string,
    pathname: string,
    body?: unknown,
  ): Promise<{ status: number; body: T }> {
    const res = await fetch(`${base}${pathname}`, {
      method,
      headers: auth(),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return {
      status: res.status,
      body: (text.length > 0 ? JSON.parse(text) : {}) as T,
    };
  }

  function silentRecords(contractId: string): Array<Record<string, unknown>> {
    const file = path.join(repo, ".stagent", "silent-contracts.jsonl");
    if (!fs.existsSync(file)) return [];
    return fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .filter((r) => r["contract_id"] === contractId);
  }

  function makeScheme(): SchemeDraft {
    return emptySchemeDraft({
      title: "工程项目进度管控台",
      summary:
        "按项目维度汇总进度与预算，并对超期节点发出预警，支持月度报表导出。",
      modules: ["工程进度管控", "财务数据与预算"],
      mermaidFlow: "flowchart LR\n  A[录入进度] --> B[汇总]",
      business_input_rounds: 1,
      scheme_revision: 2,
      acceptance: [
        { id: "ac-1", text: "页面能打开并看到进度数字", check: "playtest" },
      ],
    });
  }

  /** 直签合同（无快照），可带伪造的 creation_mode */
  function directContract(forged?: string): Record<string, unknown> {
    const draft = createContractDraft({
      title: "直签",
      description: "P1.31 creation_mode",
      acceptanceCriteria: ["verify passes"],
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
    return {
      ...softwareContractSchema.parse({
        ...draft,
        lifecycle_state: "PENDING_APPROVAL",
        approval: { status: "PENDING_REVIEW" },
      }),
      ...(forged === undefined ? {} : { creation_mode: forged }),
    };
  }

  /** 与 scheme-confirm-http-injection 同构：按 ScopePlan 投影出可通过快照校验的合同 */
  function sealedContract(plan: ScopePlan, forged?: string) {
    const projected = scopePlanToContractScope(plan);
    const writable =
      projected.writable_paths.length > 0
        ? projected.writable_paths
        : ["src/**"];
    const manual = projected.verification_spec.manual_confirmation ?? {
      reason_required: true as const,
      capture_evidence: ["actor", "confirmed_at", "reason"] as Array<
        "actor" | "confirmed_at" | "reason"
      >,
    };
    const useManual =
      projected.verification_spec.commands.length === 0 ||
      Boolean(projected.verification_spec.manual_confirmation);
    const draft = createContractDraft({
      title: "确认后签署",
      description: "P1.31 creation_mode",
      acceptanceCriteria: ["verify passes"],
      writablePaths: writable,
      workerSpec: { control_mode: "SANDBOX_ENFORCED" },
      commands: projected.verification_spec.commands,
      ...(useManual ? { manualConfirmation: manual } : {}),
      strictlyForbiddenPaths: projected.forbidden_paths,
      maxFileModifications: projected.budget.max_file_modifications,
      maxDurationSeconds: projected.budget.max_duration_seconds,
      maxVerificationRetries: projected.budget.max_verification_retries,
    });
    const contract = softwareContractSchema.parse({
      ...draft,
      authorization: {
        ...draft.authorization,
        budget_limits: { ...projected.budget },
        file_system_scope: {
          ...draft.authorization.file_system_scope,
          writable_paths: writable,
          strictly_forbidden_paths: projected.forbidden_paths,
        },
      },
      verification_spec: {
        commands: projected.verification_spec.commands,
        ...(useManual ? { manual_confirmation: manual } : {}),
      },
      lifecycle_state: "PENDING_APPROVAL",
      approval: { status: "PENDING_REVIEW" },
    });
    return {
      ...contract,
      ...(forged === undefined ? {} : { creation_mode: forged }),
    };
  }

  it("快照分支（带 confirmation_id）→ SEALED_SPEC；请求体伪造 LEGACY_DIRECT 被覆盖，准入记录携带 creation_mode", async () => {
    const confirmationId = "scheme-confirm-p131-sealed-0001";
    const scheme = makeScheme();
    const plan = buildScopePlan({ repoRoot: repo, scheme });
    const frozen = await call("POST", "/api/supervisor/scheme/freeze", {
      confirmation_id: confirmationId,
      scheme,
      demo: EMPTY_DEMO_GATE,
      decision: {
        code: "OK",
        message: "未生成 Demo，按静态方案签署",
        demo_mode: "none" as const,
      },
      scope_plan: plan,
      source_turns: sourceTurns,
    });
    expect(frozen.status).toBe(201);

    const created = await call<Created>("POST", "/api/contracts", {
      contract: sealedContract(plan, "LEGACY_DIRECT"),
      confirmation_id: confirmationId,
    });
    expect(created.status).toBe(201);
    expect(created.body.contract.creation_mode).toBe("SEALED_SPEC");
    expect(created.body.admission?.decision).not.toBe("NEEDS_APPROVAL");
    const id = created.body.contract.contract_id;
    expect(new ContractStore(repo).get(id)?.creation_mode).toBe("SEALED_SPEC");

    const records = silentRecords(id);
    expect(records.length).toBeGreaterThan(0);
    for (const r of records) expect(r["creation_mode"]).toBe("SEALED_SPEC");
    expect(
      records.some(
        (r) => r["kind"] === "contract_pending_manual_legacy_direct",
      ),
    ).toBe(false);
  });

  it("直签（无 confirmation_id）→ LEGACY_DIRECT；请求体伪造 SEALED_SPEC / FAST_PATH 均被覆盖，降人工批准并留痕", async () => {
    for (const forged of ["SEALED_SPEC", "FAST_PATH", undefined]) {
      const created = await call<Created>("POST", "/api/contracts", {
        contract: directContract(forged),
      });
      expect(created.status).toBe(201);
      const c = created.body.contract;
      expect(c.creation_mode).toBe("LEGACY_DIRECT");
      expect(c.lifecycle_state).toBe("PENDING_APPROVAL");
      expect(created.body.admission?.decision).toBe("NEEDS_APPROVAL");
      expect(c.approval.approved_by).toBeUndefined();

      const records = silentRecords(c.contract_id);
      expect(records.some((r) => r["kind"] === "contract_auto_approved")).toBe(
        false,
      );
      const manual = records.filter(
        (r) => r["kind"] === "contract_pending_manual_legacy_direct",
      );
      expect(manual).toHaveLength(1);
      expect(manual[0]!["creation_mode"]).toBe("LEGACY_DIRECT");
    }
  });

  it("签署后 creation_mode 写一次锁定：显式批准不改值，事后改写被拒", async () => {
    const created = await call<Created>("POST", "/api/contracts", {
      contract: directContract(),
    });
    const id = created.body.contract.contract_id;
    const approved = await call<{ contract: SoftwareContract }>(
      "POST",
      `/api/contracts/${id}/approve`,
      { reviewer: "tina" },
    );
    expect(approved.status).toBe(200);
    expect(approved.body.contract.lifecycle_state).toBe("EXECUTING");
    expect(approved.body.contract.creation_mode).toBe("LEGACY_DIRECT");

    const store = new ContractStore(repo);
    const current = store.get(id)!;
    expect(() =>
      store.save({ ...current, creation_mode: "SEALED_SPEC" }),
    ).toThrow(E_CREATION_MODE_IMMUTABLE);
    expect(store.get(id)?.creation_mode).toBe("LEGACY_DIRECT");
  });

  it("缺字段存量合同：可读、按 LEGACY_DIRECT 语义处理，已签署后不得事后补写", async () => {
    const legacy = directContract() as SoftwareContract;
    delete (legacy as { creation_mode?: string }).creation_mode;
    const dir = path.join(repo, ".stagent", "contracts");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, `${legacy.contract_id}.json`),
      JSON.stringify(legacy),
    );

    const read = await call<{ contract: SoftwareContract }>(
      "GET",
      `/api/contracts/${legacy.contract_id}`,
    );
    expect(read.status).toBe(200);
    expect(read.body.contract.creation_mode).toBeUndefined();
    expect(effectiveCreationMode(read.body.contract)).toBe("LEGACY_DIRECT");

    const store = new ContractStore(repo);
    const stored = store.get(legacy.contract_id)!;
    expect(stored.creation_mode).toBeUndefined();
    expect(() =>
      store.save({ ...stored, creation_mode: "SEALED_SPEC" }),
    ).toThrow(E_CREATION_MODE_IMMUTABLE);
  });
});
