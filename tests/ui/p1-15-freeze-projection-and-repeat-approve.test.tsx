// @vitest-environment jsdom
/**
 * TASK-P1.15：冻结投影同步 + 确认开工不重复批准。
 * 覆盖：官方冻结回写后按中栏重建仍显示已冻结；已自动批准 / 已非
 * PENDING_APPROVAL 时不调用 approveContract（不打出 409）；仍待批准时可正常批准。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { stubOfflineFetch } from "../../src/tests/setup";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import { DaemonApiError } from "../../src/lib/daemon-api";
import {
  formatBudgetPlain,
  scopePlanDigest,
  type ScopePlan,
} from "../../src/lib/journey/scope-plan";
import type { ProjectPlan } from "../../src/lib/project/project-plan";
import { resetConfirmSchemeTransactionsForTest } from "../../src/lib/journey/confirm-scheme-atomic";
import {
  schemeDraftFromMidpane,
  type SchemeMidpaneView,
} from "../../src/lib/journey/scheme-draft";
import { safeRmSync } from "../helpers/tmp";
import {
  casWriteSchemeLedger,
  emptyLedgerState,
  emptySchemeDraftV2,
  markSchemeDraftFrozenCas,
  readSchemeLedger,
} from "../../daemon/supervisor/intent-compiler/scheme-ledger-store";

const seedContract = softwareContractSchema.parse({
  ...createContractDraft({
    title: "登录页改版",
    description: "把登录页的按钮换成圆角，并补空状态提示。",
    acceptanceCriteria: ["登录页能打开"],
    writablePaths: ["src/**"],
  }),
  lifecycle_state: "EXECUTING",
  approval: {
    status: "APPROVED",
    approved_by: "local-user",
    approved_at: "2026-10-21T00:00:00.000Z",
    approved_revision: 1,
  },
});

function compliantScopePlan(revision: number): ScopePlan {
  const plan: ScopePlan = {
    scheme_revision: revision,
    plan_digest: "",
    areas: [
      {
        id: "area-0",
        label: "登录页",
        why: "因为要改登录页按钮和空状态",
        module_ids: ["mod-0"],
        kind: "change_existing",
        paths: ["src/pages/login/**"],
        excluded_by_user: false,
      },
    ],
    never_touch: [{ label: "密码与钥匙文件", paths: [".env*"] }],
    needs_approval: [],
    verification: {
      commands: [],
      plain: ["登录页能打开且按钮是圆角"],
      manual_only: true,
    },
    budget: {
      limits: {
        max_file_modifications: 10,
        max_total_diff_lines: 2000,
        max_duration_seconds: 1800,
        max_verification_retries: 3,
        max_command_executions: 40,
        max_tool_calls: 200,
      },
      plain: formatBudgetPlain({
        max_file_modifications: 10,
        max_duration_seconds: 1800,
      }),
    },
    grade: { ok: true, rejected: [] },
  };
  const withDigest: ScopePlan = { ...plan, plan_digest: "" };
  withDigest.plan_digest = scopePlanDigest(withDigest);
  return withDigest;
}

function makeProjectPlan(): ProjectPlan {
  return {
    schema_version: "1.0.0",
    project_id: "proj-login",
    plan_revision: 1,
    architecture_baseline_ref: {
      baseline_id: "pab-1",
      baseline_revision: 1,
      baseline_digest: "digest-pab-1",
    },
    scheme_id: "scheme-login",
    scheme_revision: 1,
    milestones: [
      {
        milestone_id: "ms-1",
        title: "先改登录页",
        exit_acceptance_ids: ["acc-1"],
        contract_ids: ["cs-login"],
      },
    ],
    contracts: [
      {
        stub_id: "cs-login",
        milestone_id: "ms-1",
        kind: "feature",
        origin: "scheme",
        title: "登录页按钮与空状态",
        scheme_item_ids: ["g1"],
        acceptance_ids: ["acc-1"],
        area_hints: ["auth"],
        depends_on: [],
        size_estimate: { files: 4, diff_lines: 120, minutes: 30 },
        status: "planned",
        contract_id: null,
      },
    ],
    graveyard: [],
  };
}

const midpane: SchemeMidpaneView = {
  available: true,
  scheme_id: "scheme-login",
  scheme_revision: 1,
  frozen: false,
  title: "登录页",
  summary: "把登录页的按钮换成圆角，并补一个空状态提示。",
  goals: [{ id: "g1", text: "登录页按钮圆角并有空状态" }],
  modules: [{ id: "m1", name: "登录页" }],
  decisions: [],
  conflicts: [],
  acceptance: [{ id: "a1", text: "登录页能打开且按钮是圆角" }],
};

const api = vi.hoisted(() => {
  const contracts: SoftwareContract[] = [];
  return {
    contracts,
    planReady: false,
    decomposeError: null as Error | null,
    freezeSchemeSnapshot: vi.fn(
      async (
        _conn: unknown,
        input: { confirmation_id: string },
      ): Promise<{
        snapshot_id: string;
        digest: string;
        idempotent: boolean;
      }> => ({
        snapshot_id: `snap-${input.confirmation_id}`,
        digest: "digest-frozen",
        idempotent: false,
      }),
    ),
    decomposeProjectPlan: vi.fn(),
    preflightScope: vi.fn(),
    createContractWithAdmission: vi.fn(),
    approveContract: vi.fn(),
    createTaskGraph: vi.fn(),
    runWorker: vi.fn(),
    listContracts: vi.fn(async () => contracts.slice()),
    getProjectPlan: vi.fn(),
  };
});

function asApproved(contract: SoftwareContract): SoftwareContract {
  return {
    ...contract,
    contract_id: contract.contract_id || "ctr-started",
    lifecycle_state: "APPROVED",
    approval: {
      status: "APPROVED",
      approved_by: "auto",
      approved_at: "2026-11-30T00:00:00.000Z",
      approved_revision: contract.revision ?? 1,
    },
  };
}

vi.mock("@/lib/daemon-api", async (orig) => {
  const real = await orig<typeof import("@/lib/daemon-api")>();
  api.preflightScope.mockImplementation(
    async (_conn: unknown, input: { stub_id?: string }) => ({
      scope_plan: compliantScopePlan(1),
      stub_id: input.stub_id ?? null,
    }),
  );
  api.decomposeProjectPlan.mockImplementation(
    async (_conn: unknown, input: { pab: unknown }) => {
      if (api.decomposeError) throw api.decomposeError;
      api.planReady = true;
      return { ok: true, plan: makeProjectPlan(), pab: input.pab };
    },
  );
  api.getProjectPlan.mockImplementation(async () => {
    if (!api.planReady) {
      throw new real.DaemonApiError(404, "计划尚未生成");
    }
    const plan = makeProjectPlan();
    return {
      ok: true,
      plan,
      next_stub_id: "cs-login",
      next_stub: plan.contracts[0],
    };
  });
  api.createContractWithAdmission.mockImplementation(
    async (_conn: unknown, contract: SoftwareContract) => {
      const saved = {
        ...contract,
        contract_id: contract.contract_id || "ctr-started",
      };
      api.contracts = [
        ...api.contracts.filter((c) => c.contract_id !== saved.contract_id),
        saved,
      ];
      return { contract: saved, admission: null };
    },
  );
  api.approveContract.mockResolvedValue(undefined);
  api.createTaskGraph.mockResolvedValue({
    schema_version: "1.0",
    graph_id: "g1",
    contract_id: "ctr-started",
    generated_at: "2026-11-24T00:00:00.000Z",
    updated_at: "2026-11-24T00:00:00.000Z",
    revision: 1,
    functional_tree: [],
    nodes: [{ node_id: "n1" }],
    fingerprints: [],
    issues: [],
    progress: { total: 1, illuminated: 0, percent: 0, by_state: {} },
  });
  api.runWorker.mockResolvedValue({
    applied: true,
    changes: [],
    log: ["worker-ok"],
    usage: { inputTokens: 0, outputTokens: 0 },
    blockers: [],
  });

  return {
    ...real,
    fetchHealth: vi.fn(async () => ({
      status: "ok",
      port: 0,
      repoRoot: "/tmp/p115-login",
      currentBranch: "main",
    })),
    fetchProtection: vi.fn(async () => ({
      mode: "VIBE",
      entries: [],
      corrupt: null,
      round: {
        roundId: "round-test",
        startedAt: "2026-10-21T00:00:00.000Z",
        pending: [],
        approvedFiles: [],
      },
      checkpoint: null,
    })),
    fetchProtectionRecommendations: vi.fn(async () => []),
    listContracts: (...args: unknown[]) => api.listContracts(...args),
    fetchPresentationSnapshot: vi.fn(async () => ({
      version: 1,
      updated_at: null,
      contracts: {},
    })),
    fetchArchGraph: vi.fn(async () => {
      throw new Error("no graph in test");
    }),
    fetchRepoTree: vi.fn(async () => ({
      root: "/tmp/p115-login",
      files: ["src/pages/login.tsx", "package.json"],
    })),
    fetchSettings: vi.fn(async () => ({ configured: false })),
    fetchSchemeMidpane: vi.fn(async () => midpane),
    previewSchemeItemBacklinks: vi.fn(async () => ({
      ok: true,
      items: [],
      quotes: [],
      covered_count: 0,
      uncovered_count: 0,
    })),
    preflightScope: (...args: unknown[]) => api.preflightScope(...args),
    freezeSchemeSnapshot: (...args: unknown[]) =>
      api.freezeSchemeSnapshot(...args),
    decomposeProjectPlan: (...args: unknown[]) =>
      api.decomposeProjectPlan(...args),
    getProjectPlan: (...args: unknown[]) => api.getProjectPlan(...args),
    createContractWithAdmission: (...args: unknown[]) =>
      api.createContractWithAdmission(...args),
    approveContract: (...args: unknown[]) => api.approveContract(...args),
    createTaskGraph: (...args: unknown[]) => api.createTaskGraph(...args),
    runWorker: (...args: unknown[]) => api.runWorker(...args),
    listChatAdapters: vi.fn(async () => []),
    listChatSessions: vi.fn(async () => []),
  };
});

vi.mock("@monaco-editor/react", () => ({
  default: (p: { value: string }) => (
    <textarea data-testid="monaco" value={p.value} readOnly />
  ),
}));

vi.mock("@/hooks/use-daemon-stream", () => ({
  useDaemonStream: () => ({
    status: "closed",
    logs: [],
    alerts: [],
    terminal: [],
    dismissAlert: () => {},
    clearLogs: () => {},
    clearTerminal: () => {},
  }),
}));

const { Route } = await import("../../src/routes/index");
const Console = Route.options.component as React.ComponentType;

async function openStudio() {
  fireEvent.click(screen.getByTestId("activity-workbench"));
  const item = await screen.findByRole("button", { name: /登录页改版/ });
  fireEvent.click(item);
  expect(await screen.findByTestId("scheme-review-pane")).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByTestId("scheme-confirm")).not.toBeDisabled();
  });
}

async function confirmSchemeStartsPlanning() {
  fireEvent.click(screen.getByTestId("scheme-confirm"));
  await waitFor(() => {
    expect(screen.getByTestId("project-map-pane")).toBeInTheDocument();
  });
}

function rejectRepeatApprove() {
  api.approveContract.mockImplementation(async () => {
    throw new DaemonApiError(409, "当前状态不允许批准", {
      code: "E_INVALID_STATE_TRANSITION",
    });
  });
}

describe("P115-P1 冻结投影同步（台账回写 + 刷新重建）", () => {
  let tmp: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p115-ledger-"));
  });

  afterEach(() => {
    try {
      safeRmSync(tmp);
    } catch {
      // 临时目录残留不影响断言
    }
  });

  it("markSchemeDraftFrozenCas 回写 draft.frozen 且不 bump scheme_revision；无台账不新建空壳；已冻结幂等", () => {
    const missing = markSchemeDraftFrozenCas(tmp);
    expect(missing).toEqual({
      ok: true,
      revision: 0,
      already_frozen: false,
      skipped_missing_ledger: true,
    });
    expect(readSchemeLedger(tmp)).toBeNull();

    const written = casWriteSchemeLedger(tmp, {
      expectedPrevRevision: 0,
      next: emptyLedgerState({
        draft: emptySchemeDraftV2({
          scheme_id: "scheme-active",
          scheme_revision: 4,
          frozen: false,
          title: "逾期看板",
        }),
      }),
      journal: null,
      modelId: "p115-test",
      promptVersion: "p115-test",
      offline: false,
    });
    expect(written.ok).toBe(true);

    const marked = markSchemeDraftFrozenCas(tmp);
    expect(marked).toEqual({
      ok: true,
      revision: 4,
      already_frozen: false,
      skipped_missing_ledger: false,
    });
    const ledger = readSchemeLedger(tmp);
    expect(ledger?.state.draft.frozen).toBe(true);
    expect(ledger?.state.draft.scheme_revision).toBe(4);
    expect(ledger?.state.draft.title).toBe("逾期看板");

    const again = markSchemeDraftFrozenCas(tmp);
    expect(again).toEqual({
      ok: true,
      revision: 4,
      already_frozen: true,
      skipped_missing_ledger: false,
    });
    expect(readSchemeLedger(tmp)?.state.draft.scheme_revision).toBe(4);
  });

  it("刷新或按中栏重建草案：midpane.frozen=true 且无 previous 时仍显示已冻结", () => {
    const view: SchemeMidpaneView = {
      ...midpane,
      frozen: true,
    };
    const rebuilt = schemeDraftFromMidpane(view, null);
    expect(rebuilt).not.toBeNull();
    expect(rebuilt?.frozen).toBe(true);
    expect(rebuilt?.scheme_id).toBe("scheme-login");
  });

  it("同会话 previous.frozen=true 时不被中栏 false 覆盖（setSchemeDraft 行为保持）", () => {
    const previous = schemeDraftFromMidpane({ ...midpane, frozen: true }, null);
    expect(previous?.frozen).toBe(true);
    const afterRefreshFromStalePane = schemeDraftFromMidpane(
      { ...midpane, frozen: false },
      previous,
    );
    expect(afterRefreshFromStalePane).toBe(previous);
    expect(afterRefreshFromStalePane?.frozen).toBe(true);
  });
});

describe("P115-P2 / P115-P3 确认开工不重复批准", () => {
  beforeEach(() => {
    resetConfirmSchemeTransactionsForTest();
    api.planReady = false;
    api.decomposeError = null;
    api.contracts.splice(0, api.contracts.length, seedContract);
    api.freezeSchemeSnapshot.mockClear();
    api.decomposeProjectPlan.mockClear();
    api.preflightScope.mockClear();
    api.createContractWithAdmission.mockClear();
    api.approveContract.mockClear();
    api.createTaskGraph.mockClear();
    api.runWorker.mockClear();
    api.createContractWithAdmission.mockImplementation(
      async (_conn: unknown, contract: SoftwareContract) => {
        const saved = {
          ...contract,
          contract_id: contract.contract_id || "ctr-started",
        };
        api.contracts = [
          ...api.contracts.filter((c) => c.contract_id !== saved.contract_id),
          saved,
        ];
        return { contract: saved, admission: null };
      },
    );
    api.approveContract.mockResolvedValue(undefined);
    stubOfflineFetch([
      "/api/supervisor/journey",
      "/api/supervisor/scheme-midpane",
      "/api/project/plan",
      "/api/chat/adapters",
      "/api/chat/sessions",
      "/api/graph",
      "/api/preview/real/status",
      "/api/playtest/reference-snapshots",
      "/api/baseline",
      "/api/playtest/status",
      "/api/knowledge/modules",
      "/api/supervisor/surface-log",
    ]);
  });

  it("P115-P3：仍处于 PENDING_APPROVAL 时确认开工仍可正常批准", async () => {
    render(<Console />);
    await openStudio();
    await confirmSchemeStartsPlanning();
    fireEvent.click(screen.getByTestId("project-map-confirm-start"));
    await waitFor(() => {
      expect(api.runWorker).toHaveBeenCalledTimes(1);
    });
    expect(api.createContractWithAdmission).toHaveBeenCalledTimes(1);
    expect(api.approveContract).toHaveBeenCalledTimes(1);
  });

  it("P115-P2：已 AUTO_APPROVED 时不再调用 approveContract，不打出 409", async () => {
    api.createContractWithAdmission.mockImplementation(
      async (_conn: unknown, contract: SoftwareContract) => {
        const saved = asApproved(contract);
        api.contracts = [
          ...api.contracts.filter((c) => c.contract_id !== saved.contract_id),
          saved,
        ];
        return {
          contract: saved,
          admission: {
            decision: "AUTO_APPROVED" as const,
            contract: saved,
            protectedFiles: [],
            entryNames: [],
          },
        };
      },
    );
    rejectRepeatApprove();

    render(<Console />);
    await openStudio();
    await confirmSchemeStartsPlanning();
    fireEvent.click(screen.getByTestId("project-map-confirm-start"));
    await waitFor(() => {
      expect(api.runWorker).toHaveBeenCalledTimes(1);
    });
    expect(api.createContractWithAdmission).toHaveBeenCalledTimes(1);
    expect(api.approveContract).not.toHaveBeenCalled();
    expect(screen.queryByTestId("scheme-error")).toBeNull();
  });

  it("P115-P2：合同已离开 PENDING_APPROVAL 时不调用 approveContract，不打出 409", async () => {
    api.createContractWithAdmission.mockImplementation(
      async (_conn: unknown, contract: SoftwareContract) => {
        const saved = {
          ...asApproved(contract),
          lifecycle_state: "EXECUTING" as const,
        };
        api.contracts = [
          ...api.contracts.filter((c) => c.contract_id !== saved.contract_id),
          saved,
        ];
        return { contract: saved, admission: null };
      },
    );
    rejectRepeatApprove();

    render(<Console />);
    await openStudio();
    await confirmSchemeStartsPlanning();
    fireEvent.click(screen.getByTestId("project-map-confirm-start"));
    await waitFor(() => {
      expect(api.runWorker).toHaveBeenCalledTimes(1);
    });
    expect(api.approveContract).not.toHaveBeenCalled();
    expect(screen.queryByTestId("scheme-error")).toBeNull();
  });
});
