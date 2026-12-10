/**
 * TASK-P1.73 DoD-(b)：assertExecTokenForWrite Scope Digest 比对 + Token Scope 变更拒写。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import {
  ExecTokenStore,
  E_EXEC_TOKEN_MISMATCH,
  digestWritableScope,
} from "../../daemon/core/exec-token";
import { ScopedWorktreeGateway } from "../../daemon/mcp/gateway";
import type { SoftwareContract } from "../../src/lib/contract.schema";

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "p173-scope-"));
}

function sampleContract(writable: string[]): SoftwareContract {
  return {
    contract_id: "c-p173-scope",
    schema_version: "1.2.0",
    contract_revision: 1,
    created_at: new Date().toISOString(),
    creator: "user",
    worker_spec: {
      adapter_id: "stagent.builtin.ai-sdk",
      runtime_kind: "MANAGED_TOOL_CALLING",
      control_mode: "GATEWAY_ENFORCED",
      adapter_version: "0.1.0",
    },
    lifecycle_state: "EXECUTING",
    intent: {
      title: "P173",
      description: "scope digest",
      acceptance_criteria: ["ok"],
      risk_level: "LOW",
    },
    authorization: {
      git: {
        base_branch: "main",
        task_branch: "task/c-p173-scope",
        target_branch: "main",
        use_worktree: true,
      },
      file_system_scope: {
        writable_paths: writable,
        readonly_paths: [],
        strictly_forbidden_paths: ["**/.git/**"],
      },
      budget_limits: {
        max_file_modifications: 10,
        max_total_diff_lines: 2000,
        max_duration_seconds: 60,
        max_verification_retries: 2,
      },
      cost_limits: {
        max_cost_minor_units: 100000,
        currency: "USD",
        pricing_version: "test",
        accounting_mode: "ESTIMATED",
      },
      execution_permissions: {
        allowed_commands: ["true"],
        allowed_environment_variable_names: [],
        network_policy: "DENY",
        dependency_changes_allowed: false,
      },
    },
    verification_spec: {
      commands: [
        {
          alias: "noop",
          executable: "true",
          args: [],
          expected_exit_code: 0,
          timeout_seconds: 10,
        },
      ],
    },
    approval: {
      status: "APPROVED",
      approved_by: "tina",
      approved_at: new Date().toISOString(),
    },
  } as SoftwareContract;
}

describe("TASK-P1.73 Scope Digest", () => {
  it("P173-B1：签发 digest 与请求 paths 一致时放行", () => {
    const store = new ExecTokenStore();
    const paths = ["src/**"];
    const issued = store.issueExecToken({
      contract_id: "c-p173-scope",
      worktree: "/wt",
      writable_paths: paths,
    });
    expect(issued.claims.writable_scope_digest).toBe(
      digestWritableScope(paths),
    );
    expect(() =>
      store.assertExecTokenForWrite({
        token: issued.token,
        contract_id: "c-p173-scope",
        worktree: "/wt",
        writable_paths: paths,
      }),
    ).not.toThrow();
  });

  it("P173-B2：Token Scope 变更后 Digest 不一致拒写", () => {
    const store = new ExecTokenStore();
    const issued = store.issueExecToken({
      contract_id: "c-p173-scope",
      worktree: "/wt",
      writable_paths: ["src/**"],
    });
    expect(() =>
      store.assertExecTokenForWrite({
        token: issued.token,
        contract_id: "c-p173-scope",
        worktree: "/wt",
        writable_paths: ["src/**", "docs/**"],
      }),
    ).toThrowError(/writable_scope_digest|E_EXEC_TOKEN_MISMATCH/);
  });

  it("P173-B3：Gateway 写路径在 Scope 变更后拒写", async () => {
    const wt = path.resolve(tmp());
    fs.mkdirSync(path.join(wt, "src"), { recursive: true });
    const store = new ExecTokenStore();
    const issued = store.issueExecToken({
      contract_id: "c-p173-scope",
      worktree: wt,
      writable_paths: ["src/**"],
    });
    const gw = new ScopedWorktreeGateway(
      wt,
      sampleContract(["src/**", "docs/**"]),
      { execToken: { store, getToken: () => issued.token } },
    );
    const res = await gw.callTool("stagent_write_file", {
      path: "src/a.ts",
      content: "x",
    });
    expect(res.isError).toBe(true);
    expect(res.error?.code).toBe(E_EXEC_TOKEN_MISMATCH);
    expect(fs.existsSync(path.join(wt, "src", "a.ts"))).toBe(false);
  });
});
