/**
 * TASK-P1.48：阶段 1 OFFLINE 真实有效——Key 门禁解耦与 DENY 缺省锁定（桩宿主）。
 *
 * - P148-P1/P2：无 OPENAI_API_KEY / LLM_API_KEY 时 SANDBOX_ENFORCED OpenHands 合同
 *   runWorker 仍到达桩宿主；secretFiles 空；networkPolicy=DENY；占位客户端无隐式模型能力。
 * - P148-P2：executeContainerCli 缺省 networkPolicy=DENY；非白名单 env 拒绝；
 *   不把 OPENAI_API_KEY 当普通 Env 直通。
 * - 真实无出站（curl/DNS/直连 IP）属隔离环境手工脚本 + docs/ledger/p1-48-evidence/，
 *   本文件不启容器、不做真实模型调用、不注入密钥、不打开出站。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeRepoTrustRecord } from "../../daemon/worker/threat-guard";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import {
  ContractOrchestrator,
  E_SANDBOX_MODEL_CLIENT_PLACEHOLDER,
  createSandboxModelClientPlaceholder,
} from "../../daemon/pipeline/orchestrator";
import {
  createContractDraft,
  softwareContractSchema,
  type SoftwareContract,
} from "../../src/lib/contract.schema";
import type {
  ContainerHostPort,
  SandboxRunInput,
} from "../../daemon/worker/sandbox/container-host";
import {
  executeContainerCli,
  splitContainerEnvAndSecrets,
} from "../../daemon/worker/sandbox/container-cli-executor";
import {
  OPENHANDS_WORKER_ADAPTER_ID,
  createDefaultWorkerRegistry,
} from "../../daemon/worker/default-worker-registry";
import { OPENHANDS_DEFAULT_TIMEOUT_MS } from "../../daemon/worker/cli-host/openhands-adapter";

function git(cwd: string, args: string[]): string {
  const out = execFileSync("git", args, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (args[0] === "init") {
    writeRepoTrustRecord({
      repoRoot: cwd,
      confirmedBy: "test-fixture",
      source: "cli:stagent-trust",
    });
  }
  return out;
}

const KEY_ENVS = [
  "OPENAI_API_KEY",
  "LLM_API_KEY",
  "ANTHROPIC_API_KEY",
  "CURSOR_API_KEY",
] as const;

describe("TASK-P1.48：OFFLINE / DENY 无 Key 进围栏（桩）", () => {
  let repo: string;
  let store: ContractStore;
  const savedEnv: Record<string, string | undefined> = {};

  function makeContract(options: {
    title: string;
    adapterId?: string;
    controlMode?: "GATEWAY_ENFORCED" | "SANDBOX_ENFORCED";
  }): SoftwareContract {
    const draft = createContractDraft({
      title: options.title,
      description: "p1-48 offline no-egress",
      acceptanceCriteria: ["pass"],
      writablePaths: ["src/**"],
      ...(options.adapterId
        ? {
            workerSpec: {
              adapter_id: options.adapterId,
              control_mode: options.controlMode ?? "SANDBOX_ENFORCED",
            },
          }
        : {}),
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
    return softwareContractSchema.parse({
      ...draft,
      lifecycle_state: "PENDING_APPROVAL",
      approval: { status: "PENDING_REVIEW" },
    });
  }

  function stubHost(available: boolean): {
    host: ContainerHostPort;
    calls: SandboxRunInput[];
  } {
    const calls: SandboxRunInput[] = [];
    return {
      calls,
      host: {
        kind: available ? "docker/stub" : "docker/unavailable",
        isAvailable: () => available,
        run: async (input) => {
          calls.push(input);
          return {
            exitCode: 0,
            via: "exit",
            durationMs: 1,
            stdout: "stub-ok",
            stderr: "",
          };
        },
      },
    };
  }

  beforeEach(() => {
    for (const k of KEY_ENVS) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p148-"));
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", "t@example.com"]);
    git(repo, ["config", "user.name", "T"]);
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "init"]);
    store = new ContractStore(repo);
  });

  afterEach(() => {
    for (const k of KEY_ENVS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    vi.restoreAllMocks();
    try {
      fs.rmSync(repo, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("前置：OpenHands 仍登记 SANDBOX_ENFORCED（判定语义未改）", () => {
    const entry = createDefaultWorkerRegistry().get(
      OPENHANDS_WORKER_ADAPTER_ID,
    );
    expect(entry?.control_mode).toBe("SANDBOX_ENFORCED");
  });

  it("P148-P2：无托管密钥时 OpenHands runWorker 到达桩宿主；DENY；无 secretFiles；不因缺 OPENAI_API_KEY 失败", async () => {
    const { host, calls } = stubHost(true);
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost: host,
    });
    const contract = makeContract({
      title: "p148 openhands offline without managed key",
      adapterId: OPENHANDS_WORKER_ADAPTER_ID,
      controlMode: "SANDBOX_ENFORCED",
    });
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");

    let thrown: unknown;
    try {
      await orchestrator.runWorker(contract.contract_id, {
        skipDesignStep: true,
        twoPhase: { obligations: [], waived: [] },
      });
    } catch (error) {
      thrown = error;
    }

    expect(String((thrown as Error | undefined)?.message ?? "")).not.toContain(
      "OPENAI_API_KEY is not configured",
    );
    expect(calls).toHaveLength(1);
    const input = calls[0]!;
    expect(input.secretFiles ?? []).toEqual([]);
    expect(input.networkPolicy).toBe("DENY");
    expect(input.timeoutMs).toBe(OPENHANDS_DEFAULT_TIMEOUT_MS);
  });

  it("P148-P2：占位客户端调用即抛且 fetch 零调用（无隐式模型能力）", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const client = createSandboxModelClientPlaceholder(
      OPENHANDS_WORKER_ADAPTER_ID,
    );
    await expect(
      client.generateChanges(
        {} as unknown as Parameters<typeof client.generateChanges>[0],
      ),
    ).rejects.toMatchObject({ code: E_SANDBOX_MODEL_CLIENT_PLACEHOLDER });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("P148-P2：executeContainerCli 缺省 networkPolicy=DENY，且到达宿主", async () => {
    const { host, calls } = stubHost(true);
    fs.writeFileSync(path.join(repo, "src", "preset-out.txt"), "x\n");
    const outcome = await executeContainerCli({
      host,
      worktreeRoot: repo,
      argv: ["sh", "-c", "echo ok"],
      expectedArtifacts: ["src/preset-out.txt"],
      declaredControlMode: "SANDBOX_ENFORCED",
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.networkPolicy).toBe("DENY");
    expect(outcome.evidenceControlMode).toBe("SANDBOX_ENFORCED");
    expect(outcome.sandbox?.via).toBe("exit");
  });

  it("P148-P2：OPENAI_API_KEY 走 secret 文件拆分，不进 plainEnv；非白名单键拒绝", () => {
    const split = splitContainerEnvAndSecrets({
      PATH: "/usr/bin",
      OPENAI_API_KEY: "sk-test-not-used",
    });
    expect(split.plainEnv).toEqual({ PATH: "/usr/bin" });
    expect(split.secretFiles).toHaveLength(1);
    expect(split.secretFiles[0]!.containerPath).toContain("OPENAI_API_KEY");
    expect(split.secretFiles[0]!.pathEnvKey).toBe("OPENAI_API_KEY_FILE");
    expect(() =>
      splitContainerEnvAndSecrets({ EVIL_KEY: "nope" }),
    ).toThrowError(/non-allowlisted key/);
  });
});
