import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import { ScopedWorktreeGateway } from "../../daemon/mcp/gateway";
import { createContractDraft, softwareContractSchema } from "../../src/lib/contract.schema";
import { mountWorkerTools } from "../../daemon/worker/worker-toolset";
import { resolveExposedTools } from "../../daemon/worker/session-task-injector";
import { handleRfiRoutes } from "../../daemon/rfi/rfi-routes";
import { StagentDaemon } from "../../daemon/server";
import { readRfi, createRfi } from "../../daemon/rfi/rfi-store";

const roots: string[] = [];
function tempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-rfi-daemon-"));
  roots.push(root);
  return root;
}
afterEach(() => { for (const root of roots.splice(0)) safeRmSync(root); });

function contract() {
  const draft = createContractDraft({
    title: "RFI gateway contract",
    description: "Verify Worker RFI intake",
    acceptanceCriteria: ["RFI is recorded"],
    writablePaths: ["src/**"],
    readonlyPaths: ["docs/**"],
    strictlyForbiddenPaths: [".env*"],
    commands: [{
      alias: "noop", executable: "node", args: ["-e", "process.exit(0)"],
      expected_exit_code: 0, timeout_seconds: 5,
    }],
  });
  const approved = softwareContractSchema.parse({
    ...draft,
    lifecycle_state: "EXECUTING",
    approval: { status: "APPROVED", approved_by: "test", approved_at: new Date().toISOString() },
  });
  return softwareContractSchema.parse({
    ...approved,
    authorization: {
      ...approved.authorization,
      execution_permissions: { ...approved.authorization.execution_permissions, allowed_commands: ["noop"] },
    },
  });
}

function request(url: string): http.IncomingMessage {
  return { url } as http.IncomingMessage;
}

describe("P1.87 RFI Worker gateway and routes", () => {
  it("exposes a Worker-only write tool and derives contract_id/rfi_id server-side", async () => {
    const root = tempRoot();
    const activeContract = contract();
    const worktree = path.join(root, ".stagent", "worktrees", "task-rfi");
    fs.mkdirSync(worktree, { recursive: true });
    const gateway = new ScopedWorktreeGateway(worktree, activeContract);
    const exposedTools = resolveExposedTools(activeContract);
    const toolset = mountWorkerTools({ gateway, exposedTools });
    expect(toolset.has("stagent_raise_rfi")).toBe(true);
    const protectionDir = path.join(root, ".stagent");
    fs.mkdirSync(protectionDir, { recursive: true });
    fs.writeFileSync(path.join(protectionDir, "protection.json"), JSON.stringify({
      version: 1,
      entries: [{
        id: "auth-files",
        name: "登录",
        patterns: ["src/auth/**"],
        createdAt: new Date().toISOString(),
      }],
    }));

    const result = await toolset.raiseRfi({
      question: "接口字段的空值含义是什么？",
      evidence_refs: ["turn-12"],
      affected_nodes: ["node-4"],
      impact_assessment: "可能影响序列化兼容。",
    });
    expect(result.isError).not.toBe(true);
    const data = result.data as { rfi_id: string; contract_id: string; status: string };
    expect(data.contract_id).toBe(activeContract.contract_id);
    expect(data.rfi_id).toBeTruthy();
    expect(data.status).toBe("OPEN");
    expect(readRfi(root, activeContract.contract_id, data.rfi_id)?.status).toBe("OPEN");
    const protectedWrite = await gateway.callTool("stagent_write_file", {
      path: "src/auth/session.ts",
      content: "export const token = 'no';",
    });
    expect(protectedWrite.error?.code).toBe("PROTECTED_PATH");
    expect(fs.existsSync(path.join(root, ".stagent", "evidence"))).toBe(false);
    const tampered = await gateway.callTool("stagent_raise_rfi", {
      question: "bad", contract_id: "different-contract", rfi_id: "chosen-by-worker",
    }, { internal: true });
    expect(tampered.isError).toBe(true);
  });

  it("answers SCOPE_CHANGE as a record-only response requiring SchemePatch", async () => {
    const root = tempRoot();
    const originalContract = JSON.stringify({
      contract_id: "c-1", plan_digest: "original", writable_paths: ["src/**"], exec_token: "same-token",
    });
    const contractDir = path.join(root, ".stagent", "contracts");
    fs.mkdirSync(contractDir, { recursive: true });
    const contractPath = path.join(contractDir, "c-1.json");
    fs.writeFileSync(contractPath, originalContract);
    createRfi(root, { rfi_id: "rfi-api-1", contract_id: "c-1", raised_by: "worker", question: "新增 PDF 是否属于当前范围？" });
    let reply: { status?: number; body?: Record<string, unknown> } = {};
    const fakeServer = {
      repoRoot: root,
      sendJson: (_res: unknown, status: number, body: Record<string, unknown>) => { reply = { status, body }; },
      readJsonBody: async (_req: unknown) => ({ answer: "新增 PDF 属于范围扩展。", resolution: "SCOPE_CHANGE" }),
    } as unknown as StagentDaemon;
    await handleRfiRoutes(
      fakeServer, request("/api/rfis/c-1/rfi-api-1/answer"),
      {} as http.ServerResponse, "POST", "/api/rfis/c-1/rfi-api-1/answer",
    );
    expect(reply.status).toBe(200);
    expect(reply.body?.requires_scheme_patch).toBe(true);
    expect(reply.body?.authorization_changed).toBe(false);
    expect(fs.readFileSync(contractPath, "utf8")).toBe(originalContract);
  });

  it("rejects RFI API requests without the existing Bearer session token", async () => {
    const root = tempRoot();
    const daemon = Object.create(StagentDaemon.prototype) as StagentDaemon & {
      handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void>;
      sessionToken: string;
      host: string;
      repoRoot: string;
    };
    daemon.sessionToken = "expected-session-token";
    daemon.host = "127.0.0.1";
    daemon.repoRoot = root;

    const response = {
      statusCode: 200,
      body: "",
      on() { return this; },
      setHeader() { return this; },
      writeHead(statusCode: number) { this.statusCode = statusCode; return this; },
      end(body?: string) { this.body = body ?? ""; return this; },
    } as unknown as http.ServerResponse & { statusCode: number; body: string };

    const invokeHttpRequest = (daemon as unknown as {
      handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void>;
    }).handleHttpRequest.bind(daemon);
    await invokeHttpRequest(
      { url: "/api/rfis?contract_id=c-unauthorized", method: "GET", headers: { host: "127.0.0.1" } } as http.IncomingMessage,
      response,
    );
    expect(response.statusCode).toBe(401);
    expect(response.body).toContain("Unauthorized");
  });

  it("lists only the specified contract's RFI records", async () => {
    const root = tempRoot();
    createRfi(root, { rfi_id: "rfi-list-1", contract_id: "c-2", raised_by: "worker", question: "Q" });
    let reply: { status?: number; body?: { rfis?: unknown[] } } = {};
    const fakeServer = {
      repoRoot: root,
      sendJson: (_res: unknown, status: number, body: { rfis?: unknown[] }) => { reply = { status, body }; },
    } as unknown as StagentDaemon;
    await handleRfiRoutes(
      fakeServer, request("/api/rfis?contract_id=c-2"),
      {} as http.ServerResponse, "GET", "/api/rfis",
    );
    expect(reply.status).toBe(200);
    expect(reply.body?.rfis).toHaveLength(1);
  });
});
