/**
 * TASK-C.15b / EO-08：ReworkCounter 接入 Daemon 活路径（慢速套件）
 * - 3 轮 execute 在 D-A 下会触发九条底线真实层，CI 需单 worker + 长超时
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import { safeRmSync } from "../helpers/tmp";
import { createMockContainerHost } from "../helpers/a2-mock-execution";
import os from "node:os";
import path from "node:path";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import { assertionIdFromText } from "../../daemon/guard/assertion-identity";
import { loadReworkCounter } from "../../daemon/guard/rework-store";
import { git } from "../helpers/git";

function pendingContract(options: {
  title: string;
  acceptance?: string[];
  command: { executable: string; args: string[] };
  maxRetries?: number;
}): SoftwareContract {
  const draft = createContractDraft({
    title: options.title,
    description: "C.15b live path",
    acceptanceCriteria: options.acceptance ?? ["按钮可点"],
    writablePaths: ["src/**"],
    workerSpec: { control_mode: "SANDBOX_ENFORCED" },
    commands: [
      {
        alias: "verify",
        executable: options.command.executable,
        args: options.command.args,
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ],
    ...(options.maxRetries === undefined
      ? {}
      : { maxVerificationRetries: options.maxRetries }),
  });
  return softwareContractSchema.parse({
    ...draft,
    lifecycle_state: "PENDING_APPROVAL",
    approval: { status: "PENDING_REVIEW" },
  });
}

describe(
  "TASK-C.15b live path / orchestrator slow",
  { timeout: 600_000 },
  () => {
    let repo: string;
    let store: ContractStore;
    let orchestrator: ContractOrchestrator;

    beforeEach(() => {
      repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-c15b-orch-"));
      git(repo, ["init", "-q", "-b", "main"]);
      git(repo, ["config", "user.email", "t@example.com"]);
      git(repo, ["config", "user.name", "T"]);
      fs.mkdirSync(path.join(repo, "src"), { recursive: true });
      fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
      git(repo, ["add", "."]);
      git(repo, ["commit", "-q", "-m", "init"]);
      store = new ContractStore(repo);
      const containerHost = createMockContainerHost();
      orchestrator = new ContractOrchestrator({

        repoRoot: repo,

        containerHost,

        verificationContainerHost: containerHost,

      });
    });

    afterEach(() => {
      safeRmSync(repo);
    });

    // TASK-P1.69：从默认 unit 套件拆出的慢例；用例逻辑与断言逐字搬迁。
    // prettier-ignore
    it("断言失败 3 轮 → escalated + PENDING_RESUME + delivery ESCALATED_HUMAN", async () => {
    const contract = pendingContract({
      title: "escalate",
      acceptance: ["按钮可点"],
      // 默认 3；第 3 次会同时触达 LoopGuard，仍须计返工并升格
      maxRetries: 3,
      command: { executable: "node", args: ["-e", "process.exit(1)"] },
    });
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");
    const id = assertionIdFromText("按钮可点");

    const r1 = await orchestrator.execute(contract.contract_id);
    expect(r1.rework?.counts[id]).toBe(1);
    expect(r1.rework?.phase).toBe("rework");
    expect(r1.delivery_state).toBe("REWORK_REQUIRED");
    expect(r1.contract.lifecycle_state).toBe("EXECUTING");

    const r2 = await orchestrator.execute(contract.contract_id);
    expect(r2.rework?.counts[id]).toBe(2);
    expect(r2.rework?.phase).toBe("rework");
    expect(r2.delivery_state).toBe("REWORK_REQUIRED");
    expect(r2.contract.lifecycle_state).toBe("EXECUTING");

    const r3 = await orchestrator.execute(contract.contract_id);
    expect(r3.rework?.counts[id]).toBe(3);
    expect(r3.rework?.phase).toBe("escalated");
    expect(r3.delivery_state).toBe("ESCALATED_HUMAN");
    expect(r3.contract.lifecycle_state).toBe("PENDING_RESUME");

    const disk = loadReworkCounter(repo, contract.contract_id)?.snapshot();
    expect(disk?.phase).toBe("escalated");
    expect(disk?.counts[id]).toBe(3);
  });
  },
);
