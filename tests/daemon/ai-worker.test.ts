import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import { safeRmSync } from "../helpers/tmp";
import os from "node:os";
import path from "node:path";

import {
  AiWorker,
  WorkerScopeError,
  WorkerRollbackError,
  WorkerBudgetExceededError,
  type WorkerModelClient,
} from "../../daemon/worker/ai-worker";
import { ScopedWorktreeGateway } from "../../daemon/mcp/gateway";
import { CostMonitor } from "../../daemon/guard/cost-monitor";
import { ContractOrchestrator } from "../../daemon/pipeline/orchestrator";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  createContractDraft,
  softwareContractSchema,
} from "../../src/lib/contract.schema";
import {
  createMockContainerHost,
  createMockSandboxAiWorkerRegistry,
} from "../helpers/a2-mock-execution";
import { git } from "../helpers/git";

const fakeClient = (
  changes: Array<{ path: string; content: string }>,
): WorkerModelClient => ({
  generateChanges: async () => ({
    changes,
    log: ["生成改动"],
    usage: { inputTokens: 120, outputTokens: 80 },
  }),
});

describe("M5-fix / 受控 AI Worker", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-worker-"));
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.writeFileSync(path.join(root, "src", "a.ts"), "export const a = 1;\n");
  });

  afterEach(() => {
    safeRmSync(root);
  });

  const makeContract = (
    overrides: { maxCostMinorUnits?: number; maxToolCalls?: number } = {},
  ) => {
    const draft = createContractDraft({
      title: "worker task",
      description: "add b",
      acceptanceCriteria: ["build passes"],
      writablePaths: ["src/**"],
      ...(overrides.maxCostMinorUnits === undefined
        ? {}
        : { maxCostMinorUnits: overrides.maxCostMinorUnits }),
    });
    const parsed = softwareContractSchema.parse({
      ...draft,
      worker_spec: {
        ...draft.worker_spec,
        control_mode: "SANDBOX_ENFORCED",
      },
      creation_mode: "SEALED_SPEC",
      lifecycle_state: "EXECUTING",
      approval: {
        status: "APPROVED",
        approved_by: "tester",
        approved_at: new Date().toISOString(),
      },
    });
    if (overrides.maxToolCalls !== undefined) {
      return softwareContractSchema.parse({
        ...parsed,
        authorization: {
          ...parsed.authorization,
          budget_limits: {
            ...parsed.authorization.budget_limits,
            max_tool_calls: overrides.maxToolCalls,
          },
        },
      });
    }
    return parsed;
  };

  it("授权范围内改动：经网关写入并记录用量", async () => {
    const contract = makeContract();
    const costMonitor = new CostMonitor({
      maxCostMinorUnits: 10_000,
      currency: "CNY",
      statePath: path.join(root, ".stagent", "guard", "cost.json"),
    });
    const gateway = new ScopedWorktreeGateway(root, contract, { costMonitor });
    const worker = new AiWorker({
      gateway,
      costMonitor,
      modelClient: fakeClient([
        { path: "src/b.ts", content: "export const b = 2;\n" },
      ]),
    });

    const result = await worker.run();
    expect(result.applied).toBe(true);
    expect(result.blockers).toHaveLength(0);
    expect(fs.readFileSync(path.join(root, "src", "b.ts"), "utf8")).toContain(
      "export const b = 2",
    );
    expect(costMonitor.getTotals().totalTokens).toBe(200);
    expect(
      fs.existsSync(path.join(root, ".stagent", "guard", "cost.json")),
    ).toBe(true);
  });

  it("越权路径整批拒绝，且不落任何文件", async () => {
    const contract = makeContract();
    const costMonitor = new CostMonitor();
    const gateway = new ScopedWorktreeGateway(root, contract, { costMonitor });
    const worker = new AiWorker({
      gateway,
      costMonitor,
      modelClient: fakeClient([
        { path: "src/b.ts", content: "ok" },
        { path: "package.json", content: "{}" },
      ]),
    });

    await expect(worker.run()).rejects.toBeInstanceOf(WorkerScopeError);
    expect(fs.existsSync(path.join(root, "src", "b.ts"))).toBe(false);
  });

  it("超出文件数预算整批拒绝", async () => {
    const contract = makeContract();
    const limited = softwareContractSchema.parse({
      ...contract,
      authorization: {
        ...contract.authorization,
        budget_limits: {
          ...contract.authorization.budget_limits,
          max_file_modifications: 1,
        },
      },
    });
    const costMonitor = new CostMonitor();
    const gateway = new ScopedWorktreeGateway(root, limited, { costMonitor });
    const worker = new AiWorker({
      gateway,
      costMonitor,
      modelClient: fakeClient([
        { path: "src/b.ts", content: "1" },
        { path: "src/c.ts", content: "2" },
      ]),
    });

    await expect(worker.run()).rejects.toBeInstanceOf(WorkerScopeError);
    expect(fs.existsSync(path.join(root, "src", "b.ts"))).toBe(false);
  });

  it("费用预检失败时不调用模型（E_BUDGET_EXCEEDED）", async () => {
    const contract = makeContract({ maxCostMinorUnits: 0 });
    let called = false;
    const costMonitor = new CostMonitor({
      maxCostMinorUnits: 0,
      currency: "CNY",
    });
    const gateway = new ScopedWorktreeGateway(root, contract, { costMonitor });
    const worker = new AiWorker({
      gateway,
      costMonitor,
      modelClient: {
        generateChanges: async () => {
          called = true;
          return {
            changes: [],
            log: [],
            usage: { inputTokens: 0, outputTokens: 0 },
          };
        },
      },
    });

    await expect(worker.run()).rejects.toMatchObject({
      code: "E_BUDGET_EXCEEDED",
    });
    expect(called).toBe(false);
  });

  describe("TASK-P1.28 / P128-P2：Worker 多文件事务写入与逆序回滚", () => {
    it("授权能力缺失（缺少 read_file 或 delete_file）时首个写入前拒写，零文件落盘", async () => {
      const contract = makeContract();
      const costMonitor = new CostMonitor();
      const gateway = new ScopedWorktreeGateway(root, contract, {
        costMonitor,
      });
      // 仅挂载 write_file，缺少 read_file 与 delete_file 回滚能力
      const worker = new AiWorker({
        gateway,
        costMonitor,
        exposedTools: ["stagent_write_file"],
        modelClient: fakeClient([
          { path: "src/b.ts", content: "export const b = 2;\n" },
        ]),
      });

      const err = await worker.run().catch((e) => e);
      expect(err).toBeInstanceOf(WorkerScopeError);
      expect((err as WorkerScopeError).code).toBe("E_UNAUTHORIZED_TOOL");
      // 零文件写入
      expect(fs.existsSync(path.join(root, "src", "b.ts"))).toBe(false);
    });

    it("第二/后续文件写失败时逆序恢复已改文件并移除本轮新建文件", async () => {
      const contract = makeContract();
      const costMonitor = new CostMonitor();
      const gateway = new ScopedWorktreeGateway(root, contract, {
        costMonitor,
      });

      // 原始状态：src/a.ts 存在
      expect(fs.readFileSync(path.join(root, "src", "a.ts"), "utf8")).toBe(
        "export const a = 1;\n",
      );

      // 拦截 gateway.callTool：第 1 次 write (src/a.ts) 成功，第 2 次 write (src/b.ts) 成功，第 3 次 write (src/c.ts) 失败
      const origCallTool = gateway.callTool.bind(gateway);
      let writeAttempts = 0;
      gateway.callTool = async (name, input, options) => {
        if (name === "stagent_write_file") {
          writeAttempts++;
          if (writeAttempts === 3) {
            return {
              isError: true,
              content: [
                { type: "text", text: "simulated disk failure on 3rd file" },
              ],
              error: {
                code: "EIO",
                message: "simulated disk failure on 3rd file",
              },
            };
          }
        }
        return origCallTool(name, input, options);
      };

      const worker = new AiWorker({
        gateway,
        costMonitor,
        modelClient: fakeClient([
          { path: "src/a.ts", content: "export const a = 99;\n" },
          { path: "src/b.ts", content: "export const b = 2;\n" },
          { path: "src/c.ts", content: "export const c = 3;\n" },
        ]),
      });

      const failure = await worker.run().catch((e) => e);
      expect(failure).toBeInstanceOf(WorkerScopeError);
      expect((failure as WorkerScopeError).message).toContain(
        "simulated disk failure on 3rd file",
      );

      // 验证逆序回滚结果：
      // 1. 已修改文件 src/a.ts 恢复为初始版本
      expect(fs.readFileSync(path.join(root, "src", "a.ts"), "utf8")).toBe(
        "export const a = 1;\n",
      );
      // 2. 本轮新建文件 src/b.ts 被成功移除
      expect(fs.existsSync(path.join(root, "src", "b.ts"))).toBe(false);
      // 3. 失败文件 src/c.ts 从未落盘
      expect(fs.existsSync(path.join(root, "src", "c.ts"))).toBe(false);
    });

    it("回滚阶段本身失败时显式抛出 WorkerRollbackError 并报告受影响路径", async () => {
      const contract = makeContract();
      const costMonitor = new CostMonitor();
      const gateway = new ScopedWorktreeGateway(root, contract, {
        costMonitor,
      });

      const origCallTool = gateway.callTool.bind(gateway);
      let writeAttempts = 0;
      let rollbackAttempts = 0;
      gateway.callTool = async (name, input, options) => {
        if (name === "stagent_write_file") {
          writeAttempts++;
          if (writeAttempts === 2) {
            // 第二个文件写失败，触发回滚
            return {
              isError: true,
              content: [
                { type: "text", text: "write failure triggers rollback" },
              ],
              error: {
                code: "EIO",
                message: "write failure triggers rollback",
              },
            };
          }
          if (writeAttempts > 2) {
            // 这是回滚阶段恢复 src/a.ts 的写入，模拟回滚二次失败
            rollbackAttempts++;
            return {
              isError: true,
              content: [{ type: "text", text: "rollback restore failure" }],
              error: { code: "EPERM", message: "rollback restore failure" },
            };
          }
        }
        return origCallTool(name, input, options);
      };

      const worker = new AiWorker({
        gateway,
        costMonitor,
        modelClient: fakeClient([
          { path: "src/a.ts", content: "export const a = 99;\n" },
          { path: "src/b.ts", content: "export const b = 2;\n" },
        ]),
      });

      const failure = await worker.run().catch((e) => e);
      expect(failure).toBeInstanceOf(WorkerRollbackError);
      const rbErr = failure as WorkerRollbackError;
      expect(rbErr.code).toBe("E_ROLLBACK_FAILED");
      expect(rbErr.failedRollbacks).toHaveLength(1);
      expect(rbErr.failedRollbacks[0]?.path).toBe("src/a.ts");
      expect(rbErr.failedRollbacks[0]?.error).toContain(
        "rollback restore failure",
      );
      expect(rbErr.writeError.message).toContain(
        "write failure triggers rollback",
      );
      expect(rollbackAttempts).toBe(1);
    });

    it("TASK-P1.29 / P129-P1：多文件写入因预算熔断且回滚失败时，保持 WorkerBudgetExceededError 并携带 failedRollbacks 清单", async () => {
      const contract = makeContract({ maxToolCalls: 1 });
      const costMonitor = new CostMonitor();
      const gateway = new ScopedWorktreeGateway(root, contract, {
        costMonitor,
      });

      const worker = new AiWorker({
        gateway,
        costMonitor,
        modelClient: fakeClient([
          { path: "src/a.ts", content: "export const a = 99;\n" },
          { path: "src/b.ts", content: "export const b = 2;\n" },
        ]),
      });

      const failure = await worker.run().catch((e) => e);
      expect(failure).toBeInstanceOf(WorkerBudgetExceededError);
      const budgetErr = failure as WorkerBudgetExceededError;
      expect(budgetErr.code).toBe("E_BUDGET_EXCEEDED");
      expect(budgetErr.context.stage).toBe("TOOL_WRITE");
      expect(budgetErr.failedRollbacks).toBeDefined();
      expect(budgetErr.failedRollbacks).toHaveLength(1);
      expect(budgetErr.failedRollbacks?.[0]?.path).toBe("src/a.ts");
      expect(budgetErr.failedRollbacks?.[0]?.error).toContain("budget");
      expect(budgetErr.message).toContain("rollback incomplete for 1 file(s)");
      // 验证磁盘残留与清单吻合：首个文件已写入且未回滚删除成功，次个文件未创建
      expect(fs.existsSync(path.join(root, "src", "a.ts"))).toBe(true);
      expect(fs.existsSync(path.join(root, "src", "b.ts"))).toBe(false);
    });
  });
});

describe("M5-fix / 编排器 runWorker", () => {
  let repo: string;
  let containerHost: ReturnType<typeof createMockContainerHost>;

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-worker-flow-"));
    containerHost = createMockContainerHost();
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
  });

  afterEach(() => {
    safeRmSync(repo);
  });

  it("审批后运行 Worker，改动落入 Worktree，随后验证通过进入 AUDITED", async () => {
    const draft = createContractDraft({
      title: "flow",
      description: "add b",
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
    const contract = softwareContractSchema.parse({
      ...draft,
      creation_mode: "SEALED_SPEC",
      lifecycle_state: "PENDING_APPROVAL",
      approval: { status: "PENDING_REVIEW" },
    });
    new ContractStore(repo).save(contract);

    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost,
      verificationContainerHost: containerHost,
      registry: createMockSandboxAiWorkerRegistry(),
    });
    await orchestrator.approve(contract.contract_id, "tina");

    const result = await orchestrator.runWorker(contract.contract_id, {
      modelClient: fakeClient([
        { path: "src/b.ts", content: "export const b = 2;\n" },
      ]),
    });
    expect(result.applied).toBe(true);

    const worktreeFile = path.join(
      repo,
      ".stagent",
      "worktrees",
      `task-${contract.contract_id}`,
      "src",
      "b.ts",
    );
    expect(fs.existsSync(worktreeFile)).toBe(true);

    const outcome = await orchestrator.execute(contract.contract_id);
    expect(outcome.contract.lifecycle_state).toBe("AUDITED");
    expect(outcome.evidence.verdict.status).toBe("PASSED");
  });
});
