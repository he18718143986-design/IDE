import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createContractDraft } from "../../src/lib/contract.schema";
import {
  OpenHandsSandboxAdapter,
  parseOpenHandsManagedWriteOutput,
} from "../../daemon/worker/cli-host/openhands-adapter";
import type {
  ContainerHostPort,
  SandboxRunOutcome,
} from "../../daemon/worker/sandbox/container-host";
import type {
  AdapterTaskInput,
} from "../../daemon/worker/worker-adapter.interface";
import { applyTPhaseManagedChanges } from "../../daemon/pipeline/orchestrator";
import {
  ScopedWorktreeGateway,
  type PhaseOverlay,
} from "../../daemon/mcp/gateway";
import { buildTPhaseOverlay } from "../../daemon/pipeline/two-phase";
import {
  runTwoPhaseConstruction,
} from "../../daemon/pipeline/two-phase-runner";

const worktrees: string[] = [];

function makeWorktree(): string {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "openhands-managed-write-"),
  );
  worktrees.push(root);
  fs.mkdirSync(path.join(root, "tests", "stagent"), { recursive: true });
  fs.mkdirSync(path.join(root, ".git"), { recursive: true });
  fs.mkdirSync(path.join(root, ".stagent"), { recursive: true });
  return root;
}

afterEach(() => {
  for (const root of worktrees.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function makeContract(
  maxVerificationRetries = 1,
  writablePaths: string[] = ["tests/stagent/**"],
) {
  return createContractDraft({
    title: "OpenHands T-phase managed writes",
    description:
      "Return obligation test contents through the managed write envelope",
    acceptanceCriteria: [
      "T-phase obligation test file is materialized through Gateway",
    ],
    writablePaths,
    workerSpec: {
      adapter_id: "stagent.openhands.sandbox.v0",
      runtime_kind: "EXTERNAL_CLI",
      control_mode: "SANDBOX_ENFORCED",
    },
    maxVerificationRetries,
    commands: [
      {
        alias: "test",
        executable: "node",
        args: ["-e", "process.exit(0)"],
        expected_exit_code: 0,
        timeout_seconds: 30,
      },
    ],
  });
}

function makeTask(
  root: string,
  phase: "t" | "i",
): AdapterTaskInput {
  return {
    contract: makeContract(),
    contract_revision: 1,
    worktree_root: root,
    system_prompt:
      phase === "t"
        ? "STAGENT_MANAGED_WRITE_PHASE=T. Return the managed write JSON."
        : "I phase verification: do not return managed writes.",
    exposed_tools: [],
  };
}

function makeHost(
  stdout: string,
  mountMode: "readonly_enforced" | "scoped",
): ContainerHostPort {
  const outcome: SandboxRunOutcome = {
    exitCode: 0,
    stdout,
    stderr: "",
    via: "exit",
    durationMs: 1,
    mountMode,
  };
  return {
    kind: "mock/docker",
    isAvailable: () => true,
    run: async () => outcome,
  } as unknown as ContainerHostPort;
}

async function runAdapter(
  root: string,
  stdout: string,
  mountMode: "readonly_enforced" | "scoped" = "readonly_enforced",
  phase: "t" | "i" = "t",
) {
  const adapter = new OpenHandsSandboxAdapter({
    host: makeHost(stdout, mountMode),
    mountMode,
    networkPolicy: "DENY",
  });
  return adapter.run(makeTask(root, phase));
}

describe("OpenHands T-phase managed write output", () => {
  it("parses valid changes JSON only in T readonly mode", async () => {
    const root = makeWorktree();
    const payload = {
      changes: [
        {
          path: "tests/stagent/ACC-1.test.ts",
          content: [
            "import { expect, it } from 'vitest';",
            "it('red', () => expect(true).toBe(false));",
            "",
          ].join("\n"),
        },
      ],
      log: ["generated obligation test ACC-1"],
    };

    const result = await runAdapter(
      root,
      "OpenHands final answer:\n" + JSON.stringify(payload),
    );

    expect(result.changes).toEqual(payload.changes);
    expect(result.log).toContain("worker-log: generated obligation test ACC-1");
    expect(result.log).toContain(
      "openhands: managed_write_output status=accepted count=1",
    );
    expect(
      fs.existsSync(path.join(root, payload.changes[0]!.path)),
    ).toBe(false);
  });

  it("distinguishes missing from malformed changes JSON", async () => {
    const root = makeWorktree();
    const missing = parseOpenHandsManagedWriteOutput(
      "OpenHands completed without a structured result.",
      root,
    );
    const malformed = parseOpenHandsManagedWriteOutput(
      '{"changes": [',
      root,
    );

    expect(missing).toMatchObject({ status: "missing", changes: [] });
    expect(malformed).toMatchObject({
      status: "invalid-json",
      changes: [],
    });

    const missingOutcome = await runAdapter(
      root,
      "OpenHands completed without a structured result.",
    );
    const malformedOutcome = await runAdapter(root, '{"changes": [');
    expect(missingOutcome.changes).toEqual([]);
    expect(missingOutcome.log).toContain(
      "openhands: managed_write_output status=missing count=0",
    );
    expect(malformedOutcome.changes).toEqual([]);
    expect(malformedOutcome.log).toContain(
      "openhands: managed_write_output status=invalid-json count=0",
    );
  });

  it.each([
    {
      path: "/tmp/outside.test.ts",
      reason: "absolute-or-platform-path",
    },
    {
      path: "../outside.test.ts",
      reason: "traversal-or-noncanonical-segment",
    },
  ])(
    "rejects the entire changes batch for unsafe path $path",
    async ({ path: unsafePath, reason }) => {
      const root = makeWorktree();
      const payload = {
        changes: [
          { path: "tests/stagent/valid.test.ts", content: "valid" },
          { path: unsafePath, content: "must not apply" },
        ],
        log: [],
      };

      const result = await runAdapter(root, JSON.stringify(payload));

      expect(result.changes).toEqual([]);
      expect(result.log).toContain(
        "openhands: managed_write_output status=invalid-path count=0 reason=" +
          reason,
      );
      expect(
        fs.existsSync(path.join(root, "tests/stagent/valid.test.ts")),
      ).toBe(false);
    },
  );

  it.skipIf(process.platform === "win32")(
    "rejects a symlink component even when it points inside the worktree",
    async () => {
      const root = makeWorktree();
      const target = path.join(root, "tests", "stagent", "real");
      fs.mkdirSync(target, { recursive: true });
      fs.symlinkSync(
        target,
        path.join(root, "tests", "stagent", "inside-link"),
        "dir",
      );
      const result = await runAdapter(
        root,
        JSON.stringify({
          changes: [
            {
              path: "tests/stagent/inside-link/escape.test.ts",
              content: "must not apply",
            },
          ],
          log: [],
        }),
      );

      expect(result.changes).toEqual([]);
      expect(result.log).toContain(
        "openhands: managed_write_output status=invalid-path count=0 " +
          "reason=symlink-component",
      );
    },
  );

  it("does not parse managed writes for a readonly I-phase task", async () => {
    const root = makeWorktree();
    const result = await runAdapter(
      root,
      JSON.stringify({
        changes: [
          {
            path: "tests/stagent/ACC-3.test.ts",
            content: "must be ignored in I phase",
          },
        ],
        log: [],
      }),
      "readonly_enforced",
      "i",
    );

    expect(result.changes).toEqual([]);
    expect(
      result.log.some((line) => line.includes("managed_write_output")),
    ).toBe(false);
  });

  it("keeps non-T scoped behavior unchanged", async () => {
    const root = makeWorktree();
    const result = await runAdapter(
      root,
      JSON.stringify({
        changes: [
          {
            path: "tests/stagent/ACC-2.test.ts",
            content: "ignored outside T",
          },
        ],
        log: [],
      }),
      "scoped",
    );

    expect(result.changes).toEqual([]);
    expect(
      result.log.some((line) => line.includes("managed_write_output")),
    ).toBe(false);
  });
});

describe("T changes are preflighted and applied through Gateway", () => {
  it("validates the whole batch before the first Gateway call", async () => {
    const root = makeWorktree();
    const callTool = vi.fn(async () => ({ isError: false, content: [] }));
    const gateway = {
      getWorktreeRoot: () => root,
      callTool,
    } as unknown as ScopedWorktreeGateway;

    await expect(
      applyTPhaseManagedChanges(
        gateway,
        [
          { path: "tests/stagent/ACC-1.test.ts", content: "valid" },
          { path: "../escape.test.ts", content: "invalid" },
        ],
        ["tests/stagent/ACC-1.test.ts"],
      ),
    ).rejects.toThrow(/batch rejected/);

    expect(callTool).not.toHaveBeenCalled();
  });

  it("writes T changes through the real ScopedWorktreeGateway", async () => {
    const root = makeWorktree();
    const contract = makeContract();
    const testPath = "tests/stagent/ACC-REAL.test.ts";
    const gateway = new ScopedWorktreeGateway(root, contract, {
      phaseOverlay: buildTPhaseOverlay(
        [testPath],
        contract.authorization.file_system_scope.writable_paths,
      ),
    });

    await applyTPhaseManagedChanges(
      gateway,
      [{ path: testPath, content: "export const obligation = true;\n" }],
      [testPath],
    );

    expect(fs.readFileSync(path.join(root, testPath), "utf8")).toBe(
      "export const obligation = true;\n",
    );
    expect(gateway.getModifiedFiles()).toContain(testPath);
    expect(
      gateway.getAuditLog().some(
        (entry) =>
          entry.tool === "stagent_write_file" && entry.outcome === "SUCCESS",
      ),
    ).toBe(true);
  });

  it.skipIf(process.platform === "win32")(
    "rechecks symlink components before the first Gateway write",
    async () => {
      const root = makeWorktree();
      const target = path.join(root, "tests", "stagent", "real");
      fs.mkdirSync(target, { recursive: true });
      fs.symlinkSync(
        target,
        path.join(root, "tests", "stagent", "gateway-link"),
        "dir",
      );
      const callTool = vi.fn(async () => ({ isError: false, content: [] }));
      const gateway = {
        getWorktreeRoot: () => root,
        callTool,
      } as unknown as ScopedWorktreeGateway;

      await expect(
        applyTPhaseManagedChanges(
          gateway,
          [
            {
              path: "tests/stagent/gateway-link/escaped.test.ts",
              content: "must not apply",
            },
          ],
          ["tests/stagent/gateway-link/escaped.test.ts"],
        ),
      ).rejects.toThrow(/symlink path component/);
      expect(callTool).not.toHaveBeenCalled();
    },
  );

  it("applies each authorized obligation file through Gateway", async () => {
    const root = makeWorktree();
    const callTool = vi.fn(async () => ({ isError: false, content: [] }));
    const gateway = {
      getWorktreeRoot: () => root,
      callTool,
    } as unknown as ScopedWorktreeGateway;

    await applyTPhaseManagedChanges(
      gateway,
      [
        { path: "tests/stagent/ACC-1.test.ts", content: "first" },
        { path: "tests/stagent/ACC-2.test.ts", content: "second" },
      ],
      ["tests/stagent/ACC-1.test.ts", "tests/stagent/ACC-2.test.ts"],
    );

    expect(callTool).toHaveBeenNthCalledWith(1, "stagent_write_file", {
      path: "tests/stagent/ACC-1.test.ts",
      content: "first",
    });
    expect(callTool).toHaveBeenNthCalledWith(2, "stagent_write_file", {
      path: "tests/stagent/ACC-2.test.ts",
      content: "second",
    });
  });

  it("surfaces Gateway refusal for the T retry path", async () => {
    const root = makeWorktree();
    const callTool = vi.fn(async () => ({
      isError: true,
      content: [{ type: "text", text: "scope denied" }],
    }));
    const gateway = {
      getWorktreeRoot: () => root,
      callTool,
    } as unknown as ScopedWorktreeGateway;

    await expect(
      applyTPhaseManagedChanges(
        gateway,
        [{ path: "tests/stagent/ACC-1.test.ts", content: "content" }],
        ["tests/stagent/ACC-1.test.ts"],
      ),
    ).rejects.toThrow(/ScopedWorktreeGateway/);
  });
});

describe("T-phase managed writes are visible to I-phase verification", () => {
  it(
    "writes through the real Gateway in T and reads the file in I",
    async () => {
      const repoRoot = makeWorktree();
      const contract = makeContract();
      const testPath = "tests/stagent/ACC-I-VISIBLE.test.ts";
      const contents = "export const tPhaseArtifact = 'available-to-i';\n";
      let iReadContents: string | undefined;

      const result = await runTwoPhaseConstruction(
        {
          contract,
          repoRoot,
          buildGateway: (overlay) =>
            new ScopedWorktreeGateway(repoRoot, contract, {
              phaseOverlay: overlay,
            }),
          commitRedSha: async () => "red-sha",
        },
        {
          obligations: [
            { acceptance_id: "ACC-1", test_path: testPath, level: "unit" },
          ],
          runT: async (gateway) => {
            await applyTPhaseManagedChanges(
              gateway,
              [{ path: testPath, content: contents }],
              [testPath],
            );
          },
          runI: async () => {
            iReadContents = fs.readFileSync(
              path.join(repoRoot, testPath),
              "utf8",
            );
          },
          readObligationReport: (phase) =>
            phase === "t"
              ? {
                  schema: "stagent-obligation-report-v1",
                  test_count: 1,
                  assertion_failures: 1,
                  collection_or_compile_errors: 0,
                }
              : {
                  schema: "stagent-obligation-report-v1",
                  test_count: 1,
                  assertion_failures: 0,
                  collection_or_compile_errors: 0,
                },
        },
      );

      expect(result.can_merge).toBe(true);
      expect(result.t_attempts).toBe(1);
      expect(result.i_attempts).toBe(1);
      expect(iReadContents).toBe(contents);
    },
  );
});

describe("two-phase runner retries failed T attempts", () => {
  it("skips report after failed T and locks partial writes for I", async () => {
    const repoRoot = makeWorktree();
    const contract = makeContract(1);
    const testPath = "tests/stagent/ACC-1.test.ts";
    const built: Array<{
      overlay: PhaseOverlay | undefined;
      gateway: ScopedWorktreeGateway;
    }> = [];
    const reportPhases: Array<"t" | "i"> = [];
    let tCalls = 0;

    const result = await runTwoPhaseConstruction(
      {
        contract,
        repoRoot,
        buildGateway: (overlay) => {
          const files: string[] = [];
          let activeOverlay = overlay;
          const gateway = {
            getModifiedFiles: () => files,
            setPhaseOverlay: (value: PhaseOverlay | undefined) => {
              activeOverlay = value;
            },
            getPhaseOverlay: () => activeOverlay,
            getWorktreeRoot: () => repoRoot,
            callTool: vi.fn(async () => {
              if (tCalls === 1) {
                return {
                  isError: true,
                  content: [{ type: "text", text: "scope denied" }],
                };
              }
              files.push(testPath);
              return { isError: false, content: [] };
            }),
          } as unknown as ScopedWorktreeGateway;
          built.push({ overlay, gateway });
          return gateway;
        },
        commitRedSha: async () => "red-sha",
      },
      {
        obligations: [
          { acceptance_id: "ACC-1", test_path: testPath, level: "unit" },
        ],
        runT: async (gateway) => {
          tCalls += 1;
          await applyTPhaseManagedChanges(
            gateway,
            [{ path: testPath, content: "export const obligation = true;\n" }],
            [testPath],
          );
        },
        runI: async () => undefined,
        readObligationReport: (phase) => {
          reportPhases.push(phase);
          return phase === "t"
            ? {
                schema: "stagent-obligation-report-v1",
                test_count: 1,
                assertion_failures: 1,
                collection_or_compile_errors: 0,
              }
            : {
                schema: "stagent-obligation-report-v1",
                test_count: 1,
                assertion_failures: 0,
                collection_or_compile_errors: 0,
              };
        },
      },
    );

    expect(result.can_merge).toBe(true);
    expect(result.t_attempts).toBe(2);
    expect(result.i_attempts).toBe(1);
    expect(tCalls).toBe(2);
    expect(reportPhases).toEqual(["t", "i"]);
    expect(result.reason_codes).not.toContain("VERIFICATION_RETRY_LIMIT");
    const iBuild = built.find(
      (entry) => entry.overlay?.testWriteAllowlist?.length === 0,
    );
    expect(iBuild?.overlay?.extraForbidden).toContain(testPath);
  });
});
