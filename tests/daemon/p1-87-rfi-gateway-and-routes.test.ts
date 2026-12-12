import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import {
  createContractDraft,
  softwareContractSchema,
} from "../../src/lib/contract.schema";
import { createDaemon, type StagentDaemon } from "../../daemon/server";
import { ScopedWorktreeGateway } from "../../daemon/mcp/gateway";
import { mountWorkerTools } from "../../daemon/worker/worker-toolset";
import { resolveExposedTools } from "../../daemon/worker/session-task-injector";
import { createRfi, readRfi, RFI_DIRECTORY } from "../../daemon/rfi/rfi-store";
import type { RuntimeInterceptor } from "../../daemon/worker/runtime-interceptor";
import type { SoftwareContract } from "../../src/lib/contract.schema";

function makeContract(): SoftwareContract {
  const draft = createContractDraft({
    title: "P1.87 RFI test",
    description: "Verify the bounded RFI control-plane tool.",
    acceptanceCriteria: ["RFI does not grant scope."],
    writablePaths: ["src/**"],
    readonlyPaths: [],
    strictlyForbiddenPaths: [],
    commands: [
      {
        alias: "test",
        executable: "npm",
        args: ["test"],
        expected_exit_code: 0,
        timeout_seconds: 60,
      },
    ],
  });
  return softwareContractSchema.parse({
    ...draft,
    contract_id: "contract-rfi-test",
    lifecycle_state: "EXECUTING",
    approval: {
      status: "APPROVED",
      approved_by: "tester",
      approved_at: new Date().toISOString(),
    },
  });
}

function requestJson<T = Record<string, unknown>>(
  port: number,
  method: string,
  pathname: string,
  token?: string,
  body?: unknown,
): Promise<{ statusCode: number; body: T }> {
  return new Promise((resolve, reject) => {
    const rawBody = body === undefined ? undefined : JSON.stringify(body);
    const headers: Record<string, string> = {};
    if (token) headers["authorization"] = `Bearer ${token}`;
    if (rawBody !== undefined) {
      headers["content-type"] = "application/json";
      headers["content-length"] = String(Buffer.byteLength(rawBody));
    }
    const request = http.request(
      {
        host: "127.0.0.1",
        port,
        path: pathname,
        method,
        headers,
      },
      (response) => {
        let raw = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => (raw += chunk));
        response.on("end", () => {
          try {
            resolve({
              statusCode: response.statusCode ?? 0,
              body: JSON.parse(raw) as T,
            });
          } catch {
            resolve({
              statusCode: response.statusCode ?? 0,
              body: raw as unknown as T,
            });
          }
        });
      },
    );
    request.on("error", reject);
    if (rawBody !== undefined) request.write(rawBody);
    request.end();
  });
}

describe("TASK-P1.87 RFI Gateway and authenticated routes", () => {
  let repoRoot: string;
  let worktreeRoot: string;
  let contract: SoftwareContract;
  let daemon: StagentDaemon | null = null;

  beforeEach(() => {
    repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p187-repo-"));
    worktreeRoot = path.join(
      repoRoot,
      ".stagent",
      "worktrees",
      "task-rfi-test",
    );
    fs.mkdirSync(worktreeRoot, { recursive: true });
    fs.mkdirSync(path.join(worktreeRoot, "src", "auth"), { recursive: true });
    fs.writeFileSync(
      path.join(worktreeRoot, "src", "auth", "login.ts"),
      "// protected file\n",
    );
    fs.writeFileSync(
      path.join(repoRoot, ".stagent", "protection.json"),
      JSON.stringify({
        version: 1,
        entries: [
          {
            id: "pe-auth",
            name: "登录",
            patterns: ["src/auth/**"],
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    );
    contract = makeContract();
  });

  afterEach(async () => {
    if (daemon?.isRunning) await daemon.stop();
    daemon = null;
    try {
      fs.rmSync(repoRoot, { recursive: true, force: true });
    } catch {
      // Temp cleanup is best-effort in restricted runners.
    }
  });

  it("Worker creates only an OPEN RFI under the main repo and uses the bound contract", async () => {
    const gateway = new ScopedWorktreeGateway(worktreeRoot, contract);
    const tools = mountWorkerTools({
      gateway,
      exposedTools: resolveExposedTools(contract),
    });

    expect(tools.has("stagent_raise_rfi")).toBe(true);
    const result = await tools.raiseRfi({
      kind: "SCOPE_CHANGE",
      question: "The requested behavior appears to exceed the signed scope.",
      impact_assessment: "A new acceptance item may be needed.",
      affected_nodes: ["node-auth"],
    });

    expect(result.isError).toBe(false);
    const data = result.data as {
      rfi_id: string;
      contract_id: string;
      state: string;
    };
    expect(data.contract_id).toBe(contract.contract_id);
    expect(data.state).toBe("OPEN");

    const record = readRfi(repoRoot, contract.contract_id, data.rfi_id);
    expect(record?.state).toBe("OPEN");
    expect(record?.created_by).toBe("WORKER");
    expect(record?.history.map((entry) => entry.event)).toEqual(["OPENED"]);
    expect(
      fs.existsSync(
        path.join(
          repoRoot,
          RFI_DIRECTORY,
          contract.contract_id,
          `${data.rfi_id}.json`,
        ),
      ),
    ).toBe(true);
    expect(
      fs.existsSync(
        path.join(
          worktreeRoot,
          RFI_DIRECTORY,
          contract.contract_id,
          `${data.rfi_id}.json`,
        ),
      ),
    ).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, ".stagent", "evidence"))).toBe(
      false,
    );
  });

  it("does not let Worker choose another contract_id or answer/read RFI", async () => {
    const gateway = new ScopedWorktreeGateway(worktreeRoot, contract);
    const result = await gateway.callTool("stagent_raise_rfi", {
      contract_id: "contract-someone-else",
      kind: "CLARIFICATION",
      question: "A question",
      impact_assessment: "No scope change",
    });

    expect(result.isError).toBe(true);
    expect(result.error?.code).toBe("INVALID_INPUT");
    expect(
      fs.existsSync(
        path.join(repoRoot, RFI_DIRECTORY, "contract-someone-else"),
      ),
    ).toBe(false);
    const exposed = resolveExposedTools(contract);
    expect(exposed).toContain("stagent_raise_rfi");
    expect(exposed).not.toContain("stagent_answer_rfi");
    expect(exposed).not.toContain("stagent_list_rfis");
  });

  it("keeps the stopped execution guard and preserves PROTECTED_PATH after an RFI", async () => {
    const stoppedInterceptor = {
      isStopped: () => true,
      checkToolCall: vi.fn().mockReturnValue({
        allowed: false,
        violation: {
          code: "EXECUTION_STOPPED",
          reason: "受控执行已停止",
        },
      }),
    } as unknown as RuntimeInterceptor;
    const stoppedGateway = new ScopedWorktreeGateway(worktreeRoot, contract, {
      runtimeInterceptor: stoppedInterceptor,
    });
    const stopped = await stoppedGateway.callTool("stagent_raise_rfi", {
      kind: "CLARIFICATION",
      question: "A clarification is needed.",
      impact_assessment: "No scope change.",
    });
    expect(stopped.isError).toBe(true);
    expect(stopped.error?.code).toBe("E_UNSAFE_EXECUTION");
    expect(stoppedInterceptor.checkToolCall).toHaveBeenCalledWith(
      "stagent_declare_complete",
      {},
    );

    const allowedInterceptor = {
      isStopped: () => false,
      checkToolCall: vi.fn().mockReturnValue({ allowed: true }),
    } as unknown as RuntimeInterceptor;
    const gateway = new ScopedWorktreeGateway(worktreeRoot, contract, {
      runtimeInterceptor: allowedInterceptor,
    });
    const raised = await gateway.callTool("stagent_raise_rfi", {
      kind: "CLARIFICATION",
      question: "Does the protected login path need to change?",
      impact_assessment: "The current plan may be insufficient.",
    });
    expect(raised.isError).toBe(false);
    expect(allowedInterceptor.checkToolCall).toHaveBeenCalledWith(
      "stagent_declare_complete",
      {},
    );

    const write = await gateway.callTool("stagent_write_file", {
      path: "src/auth/login.ts",
      content: "// unauthorized change\n",
    });
    expect(write.isError).toBe(true);
    expect(write.error?.code).toBe("PROTECTED_PATH");
    expect(
      fs.readFileSync(
        path.join(worktreeRoot, "src", "auth", "login.ts"),
        "utf8",
      ),
    ).toBe("// protected file\n");
  });

  it("requires the main session token and SCOPE_CHANGE answer never mutates contract scope", async () => {
    const rfi = createRfi(repoRoot, contract.contract_id, {
      kind: "SCOPE_CHANGE",
      question: "Should another acceptance item be added?",
      impact_assessment: "The requested behavior may exceed the signed scope.",
    });
    const contractDir = path.join(repoRoot, ".stagent", "contracts");
    fs.mkdirSync(contractDir, { recursive: true });
    const contractPath = path.join(contractDir, `${contract.contract_id}.json`);
    // 使用完整合法合同夹具，避免 Daemon 启动恢复时读到非合同哨兵对象。
    fs.writeFileSync(contractPath, JSON.stringify(contract));

    daemon = createDaemon({
      repoRoot,
      startPort: 3870,
      endPort: 3875,
      autoShutdownSignals: false,
    });
    const info = await daemon.start();
    // Daemon 启动恢复可能规范化合同序列化或收敛运行态；以启动完成后的完整合同为基线，
    // 再验证 RFI 答复本身没有改写范围、版本或任何合同字段。
    const contractAfterDaemonStart = JSON.parse(
      fs.readFileSync(contractPath, "utf8"),
    );
    const unauthenticated = await requestJson(
      info.port,
      "GET",
      `/api/rfis?contract_id=${contract.contract_id}`,
    );
    expect(unauthenticated.statusCode).toBe(401);

    const token = daemon.getSessionToken();
    expect(token).toBeTruthy();
    const listed = await requestJson<{ rfis: Array<{ rfi_id: string }> }>(
      info.port,
      "GET",
      `/api/rfis?contract_id=${contract.contract_id}`,
      token ?? undefined,
    );
    expect(listed.statusCode).toBe(200);
    expect(listed.body.rfis.map((item) => item.rfi_id)).toContain(rfi.rfi_id);

    const unauthenticatedAnswer = await requestJson(
      info.port,
      "POST",
      `/api/rfis/${rfi.rfi_id}/answer`,
      undefined,
      {
        contract_id: contract.contract_id,
        answer: "This needs a scope update.",
        resolution: "SCOPE_CHANGE",
      },
    );
    expect(unauthenticatedAnswer.statusCode).toBe(401);

    const answered = await requestJson<{
      rfi: { state: string; resolution: string };
      requires_scheme_patch: boolean;
    }>(
      info.port,
      "POST",
      `/api/rfis/${rfi.rfi_id}/answer`,
      token ?? undefined,
      {
        contract_id: contract.contract_id,
        answer: "This needs a separate SchemePatch and re-sign.",
        resolution: "SCOPE_CHANGE",
      },
    );
    expect(answered.statusCode).toBe(200);
    expect(answered.body.rfi.state).toBe("ANSWERED");
    expect(answered.body.rfi.resolution).toBe("SCOPE_CHANGE");
    expect(answered.body.requires_scheme_patch).toBe(true);
    expect(JSON.parse(fs.readFileSync(contractPath, "utf8"))).toEqual(
      contractAfterDaemonStart,
    );
    expect(
      fs.existsSync(path.join(repoRoot, ".stagent", "scheme-patches")),
    ).toBe(false);

    const closed = await requestJson<{ rfi: { state: string } }>(
      info.port,
      "POST",
      `/api/rfis/${rfi.rfi_id}/close`,
      token ?? undefined,
      { contract_id: contract.contract_id },
    );
    expect(closed.statusCode).toBe(200);
    expect(closed.body.rfi.state).toBe("CLOSED");
    expect(JSON.parse(fs.readFileSync(contractPath, "utf8"))).toEqual(
      contractAfterDaemonStart,
    );
  });
});
