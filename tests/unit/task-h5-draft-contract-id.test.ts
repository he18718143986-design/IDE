/**
 * TASK-H.5：最小成功草案 → 非空 contract_id 可回读；打断创建 → 不可签署成功态。
 */
import fs from "node:fs";
import { safeRmSync } from "../helpers/tmp";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ContractStore,
  E_CREATION_MODE_IMMUTABLE,
} from "../../daemon/pipeline/contract-store";
import {
  E_DRAFT_CONTRACT_ID_MISSING,
  DraftContractIdError,
  persistJourneyDraft,
  requireDraftContractId,
  journeyDraftSuccessFields,
} from "../../daemon/supervisor/journey/draft-contract-id";
import { orchestrateJourney } from "../../daemon/supervisor/journey/orchestrate";
import {
  createContractDraft,
  softwareContractSchema,
} from "../../src/lib/contract.schema";
import type { ContractDraftGenerated } from "../../daemon/supervisor/draft-generator";

const tmpDirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-h5-"));
  tmpDirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    try {
      safeRmSync(d);
    } catch {
      /* ignore */
    }
  }
});

function makeDraft(overrides?: { wipeId?: boolean }): ContractDraftGenerated {
  const draft = createContractDraft({
    title: "H5 草案",
    description: "contract_id 不丢",
    acceptanceCriteria: ["ok"],
    writablePaths: ["docs/**"],
    commands: [
      {
        alias: "verify",
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 10,
      },
    ],
  });
  let contract = softwareContractSchema.parse(draft);
  if (overrides?.wipeId) {
    contract = { ...contract, contract_id: "" as unknown as string };
  }
  return {
    generated: true,
    contract,
    plan: {
      title: contract.intent.title,
      description: contract.intent.description,
      acceptance_criteria: [...contract.intent.acceptance_criteria],
      writable_paths: ["docs/**"],
      readonly_paths: [],
      strictly_forbidden_paths: [],
      dirty_exclusions: [],
      commands: [],
      budget: {
        max_file_modifications: 10,
        max_total_diff_lines: 500,
        max_duration_seconds: 600,
        max_verification_retries: 3,
      },
      protected_files: [],
      protected_entry_names: [],
      needs_protection_approval: false,
      unresolved_questions: [],
    },
    rationale: ["test"],
    unresolved_questions: [],
    model_calls: 0,
  };
}

describe("TASK-H.5 draft contract_id", () => {
  it("最小成功草案 → 响应含非空 contract_id 且可读回同 id 合同", async () => {
    const root = tmp();
    const store = new ContractStore(root);
    const draft = makeDraft();
    const persisted = persistJourneyDraft(store, draft);
    expect(persisted.contract_id.length).toBeGreaterThan(0);
    expect(store.get(persisted.contract_id)?.contract_id).toBe(
      persisted.contract_id,
    );

    const result = await orchestrateJourney({
      message: "帮我做一个登录页",
      repoRoot: root,
      contractStore: store,
      runDraft: async () => makeDraft(),
    });
    expect(result.contract_id).toBeTruthy();
    expect(result.code).toBeUndefined();
    expect(journeyDraftSuccessFields(result.contract_id!).contract_id).toBe(
      result.contract_id,
    );
    expect(store.get(result.contract_id!)?.contract_id).toBe(
      result.contract_id,
    );
  });

  it("故意打断创建（空 id）→ 不得出现无 id 却可签署的成功态", async () => {
    expect(() => requireDraftContractId(makeDraft({ wipeId: true }))).toThrow(
      DraftContractIdError,
    );
    try {
      requireDraftContractId(makeDraft({ wipeId: true }));
    } catch (err) {
      expect(err).toMatchObject({ code: E_DRAFT_CONTRACT_ID_MISSING });
    }

    const root = tmp();
    const store = new ContractStore(root);
    const result = await orchestrateJourney({
      message: "帮我做一个登录页",
      repoRoot: root,
      contractStore: store,
      runDraft: async () => makeDraft({ wipeId: true }),
    });
    expect(result.contract_id).toBeUndefined();
    expect(result.code).toBe(E_DRAFT_CONTRACT_ID_MISSING);
    expect(result.draft).toBeUndefined();
    expect(store.list()).toHaveLength(0);
  });
});

/**
 * TASK-P1.31（P-429）：旅程草案阶段无快照绑定信息，不写 creation_mode；来源统一在签署入口
 * （POST /api/contracts）由服务端判定。写一次锁仅允许「未签署 DRAFT 首次赋值」，预标值与签署判定冲突即失败关闭。
 */
describe("TASK-P1.31 旅程草案 creation_mode（P-429 回归）", () => {
  function sign(
    store: ContractStore,
    contractId: string,
    mode: "SEALED_SPEC" | "LEGACY_DIRECT",
  ) {
    const current = store.get(contractId)!;
    return store.save(
      softwareContractSchema.parse({
        ...current,
        lifecycle_state: "PENDING_APPROVAL",
        approval: { status: "PENDING_REVIEW" },
        creation_mode: mode,
      }),
    );
  }

  it("旅程草案不带 creation_mode 落盘（DRAFT）", () => {
    const store = new ContractStore(tmp());
    const persisted = persistJourneyDraft(store, makeDraft());
    const stored = store.get(persisted.contract_id)!;
    expect(stored.lifecycle_state).toBe("DRAFT");
    expect(stored.creation_mode).toBeUndefined();
  });

  it("未签署 DRAFT 签署时首次赋值 SEALED_SPEC 放行，签署后不可改写", () => {
    const store = new ContractStore(tmp());
    const persisted = persistJourneyDraft(store, makeDraft());
    const signed = sign(store, persisted.contract_id, "SEALED_SPEC");
    expect(signed.creation_mode).toBe("SEALED_SPEC");
    expect(store.get(persisted.contract_id)?.creation_mode).toBe("SEALED_SPEC");
    expect(() => sign(store, persisted.contract_id, "LEGACY_DIRECT")).toThrow(
      E_CREATION_MODE_IMMUTABLE,
    );
  });

  it("草案预标值与签署入口判定冲突 → E_CREATION_MODE_IMMUTABLE 失败关闭（双向）", () => {
    for (const [pre, signedAs] of [
      ["LEGACY_DIRECT", "SEALED_SPEC"],
      ["SEALED_SPEC", "LEGACY_DIRECT"],
    ] as const) {
      const store = new ContractStore(tmp());
      const draft = makeDraft();
      const preMarked: ContractDraftGenerated = {
        ...draft,
        contract: softwareContractSchema.parse({
          ...draft.contract,
          creation_mode: pre,
        }),
      };
      const persisted = persistJourneyDraft(store, preMarked);
      expect(store.get(persisted.contract_id)?.creation_mode).toBe(pre);
      expect(() => sign(store, persisted.contract_id, signedAs)).toThrow(
        E_CREATION_MODE_IMMUTABLE,
      );
      // 失败关闭：落盘合同保持原 DRAFT 与预标值，不被部分改写
      const after = store.get(persisted.contract_id)!;
      expect(after.lifecycle_state).toBe("DRAFT");
      expect(after.creation_mode).toBe(pre);
    }
  });
});
