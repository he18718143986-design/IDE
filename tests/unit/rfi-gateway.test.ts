import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { SoftwareContract } from "../../src/lib/contract.schema";
import { ScopedWorktreeGateway } from "../../daemon/mcp/gateway";
import { createRfiRecord } from "../../src/lib/rfi.schema";

const roots: string[] = [];
function makeRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-rfi-gateway-"));
  roots.push(root);
  return root;
}

function gatewayContract(): SoftwareContract {
  return {
    authorization: {
      budget_limits: {},
      execution_permissions: {
        allowed_commands: [],
        allowed_environment_variable_names: [],
        network_policy: "DENY",
        dependency_changes_allowed: false,
      },
    },
  } as unknown as SoftwareContract;
}

afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});

describe("Worker RFI Gateway", () => {
  it("exposes a write-only RFI tool bound to the active contract context", async () => {
    const root = makeRoot();
    const received: unknown[] = [];
    const record = createRfiRecord({
      rfi_id: "00000000-0000-4000-8000-000000000010",
      contract_id: "contract-current",
      raised_by: "WORKER",
      request: {
        question: "接口的默认分页大小没有写明，应按什么值处理？",
        evidence_refs: ["acceptance:ac-2"],
        affected_nodes: ["node-3"],
        impact_assessment: "可能影响接口性能和验收行为",
      },
      at: "2026-01-01T00:00:00.000Z",
    });
    const gateway = new ScopedWorktreeGateway(root, gatewayContract(), {
      onRaiseRfi: (input) => {
        received.push(input);
        return record;
      },
    });

    const definition = gateway
      .getToolDefinitions()
      .find((tool) => tool.name === "stagent_raise_rfi");
    expect(definition).toBeDefined();
    expect(definition?.inputSchema["required"]).toEqual([
      "question",
      "impact_assessment",
    ]);
    expect(definition?.inputSchema["properties"]).not.toHaveProperty(
      "contract_id",
    );
    expect(definition?.inputSchema["properties"]).not.toHaveProperty("answer");
    expect(definition?.inputSchema["properties"]).not.toHaveProperty(
      "resolution",
    );

    const result = await gateway.callTool("stagent_raise_rfi", {
      question: "接口的默认分页大小没有写明，应按什么值处理？",
      evidence_refs: ["acceptance:ac-2"],
      affected_nodes: ["node-3"],
      impact_assessment: "可能影响接口性能和验收行为",
    });

    expect(result.isError).toBe(false);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      question: "接口的默认分页大小没有写明，应按什么值处理？",
      evidence_refs: ["acceptance:ac-2"],
      affected_nodes: ["node-3"],
      impact_assessment: "可能影响接口性能和验收行为",
    });
    const response = JSON.parse(result.content[0]?.text ?? "{}") as Record<
      string,
      unknown
    >;
    expect(response).toMatchObject({
      rfi_id: record.rfi_id,
      contract_id: "contract-current",
      status: "OPEN",
      authorization_granted: false,
    });
    expect(gateway.getCallCounters().tool_calls).toBe(1);
    expect(gateway.getAuditLog().at(-1)).toMatchObject({
      tool: "stagent_raise_rfi",
      outcome: "SUCCESS",
    });
  });

  it("fails closed when RFI storage is not wired", async () => {
    const gateway = new ScopedWorktreeGateway(makeRoot(), gatewayContract());
    const result = await gateway.callTool("stagent_raise_rfi", {
      question: "接口的默认分页大小没有写明，应按什么值处理？",
      impact_assessment: "可能影响接口性能和验收行为",
    });
    expect(result.isError).toBe(true);
    expect(result.error?.code).toBe("E_RFI_NOT_WIRED");
  });
});
