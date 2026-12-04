/**
 * TASK-P1.36：SANDBOX_ENFORCED + OpenHands 派工修证（负向与回归）。
 *
 * - P136-P1：沙箱档不构造需 OPENAI_API_KEY 的托管客户端，改用失败关闭占位客户端；
 *   内置 GATEWAY_ENFORCED 档缺钥报错原文与先后顺序不变。
 * - P136-P2：DockerContainerHost 缺省镜像等于 OPENHANDS_IMAGE 摘要引用。
 * - P136-P3：官方工厂显式传入 OPENHANDS_DEFAULT_TIMEOUT_MS（900_000）。
 * - P136-P4：known_limitations 不再同时出现「均不挂载」与「随根目录挂载」，secret 一行不动。
 * - P136-P5：无 OPENAI_API_KEY / LLM_API_KEY 时 OpenHands 沙箱合同 runWorker 到达桩宿主 run，
 *   secretFiles 为空、DENY、timeoutMs=900000；宿主不可用仍 E_ADAPTER_SANDBOX_LOCKED。
 *
 * 全部用桩宿主，不启动容器、不做真实模型调用、不注入密钥、不打开出站。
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
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host";
import {
  OPENHANDS_CAPABILITY,
  OPENHANDS_DEFAULT_TIMEOUT_MS,
  OPENHANDS_IMAGE,
} from "../../daemon/worker/cli-host/openhands-adapter";
import {
  OPENHANDS_WORKER_ADAPTER_ID,
  createDefaultWorkerRegistry,
} from "../../daemon/worker/default-worker-registry";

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

const KEY_ENVS = ["OPENAI_API_KEY", "LLM_API_KEY"] as const;

describe("TASK-P1.36：SANDBOX_ENFORCED + OpenHands 派工修证", () => {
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
      description: "p1-36 sandbox dispatch remediation",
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
            stdout: "",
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
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p136-"));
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

  it("前置：默认注册表中 OpenHands 登记为 SANDBOX_ENFORCED（判定语义未改）", () => {
    const entry = createDefaultWorkerRegistry().get(
      OPENHANDS_WORKER_ADAPTER_ID,
    );
    expect(entry?.control_mode).toBe("SANDBOX_ENFORCED");
  });

  it("P136-P1 / P136-P3 / P136-P5：无托管密钥时 OpenHands 沙箱合同 runWorker 到达桩宿主 run（secretFiles 为空、DENY、timeoutMs=900000）", async () => {
    const { host, calls } = stubHost(true);
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost: host,
    });
    const contract = makeContract({
      title: "openhands sandbox without managed key",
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

    // 关键：不再在进入宿主前因缺 OPENAI_API_KEY 失败
    expect(String((thrown as Error | undefined)?.message ?? "")).not.toContain(
      "OPENAI_API_KEY is not configured",
    );
    expect(calls).toHaveLength(1);
    const input = calls[0]!;
    expect(input.secretFiles ?? []).toEqual([]);
    expect(input.networkPolicy).toBe("DENY");
    expect(input.timeoutMs).toBe(900_000);
    expect(input.timeoutMs).toBe(OPENHANDS_DEFAULT_TIMEOUT_MS);
  });

  it("P136-P1：占位客户端调用即抛错，且不发出任何网络请求", async () => {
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

  it("P136-P1 / P136-P5：内置 GATEWAY_ENFORCED 合同缺钥仍抛原文", async () => {
    const orchestrator = new ContractOrchestrator({ repoRoot: repo });
    const contract = makeContract({ title: "builtin gateway without key" });
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");

    await expect(
      orchestrator.runWorker(contract.contract_id, {
        skipDesignStep: true,
        twoPhase: { obligations: [], waived: [] },
      }),
    ).rejects.toThrow(
      "OPENAI_API_KEY is not configured; set it via the console settings or the Daemon environment.",
    );
  });

  it("P136-P5：宿主不可用时 OpenHands 沙箱合同仍 E_ADAPTER_SANDBOX_LOCKED，桩宿主零调用", async () => {
    const { host, calls } = stubHost(false);
    const orchestrator = new ContractOrchestrator({
      repoRoot: repo,
      containerHost: host,
    });
    const contract = makeContract({
      title: "openhands sandbox host unavailable",
      adapterId: OPENHANDS_WORKER_ADAPTER_ID,
      controlMode: "SANDBOX_ENFORCED",
    });
    store.save(contract);
    await orchestrator.approve(contract.contract_id, "tina");

    await expect(
      orchestrator.runWorker(contract.contract_id, {
        skipDesignStep: true,
        twoPhase: { obligations: [], waived: [] },
      }),
    ).rejects.toMatchObject({
      name: "WorkerDispatchError",
      code: "E_ADAPTER_SANDBOX_LOCKED",
    });
    expect(calls).toHaveLength(0);
  });

  it("P136-P2：DockerContainerHost 缺省镜像等于 OPENHANDS_IMAGE 摘要引用；显式传 image 不受影响", () => {
    const defaultHost = new DockerContainerHost();
    expect((defaultHost as unknown as { image: string }).image).toBe(
      OPENHANDS_IMAGE,
    );
    expect(OPENHANDS_IMAGE).toMatch(/@sha256:[0-9a-f]{64}$/);
    const explicitHost = new DockerContainerHost({
      image: "example/image:tag",
    });
    expect((explicitHost as unknown as { image: string }).image).toBe(
      "example/image:tag",
    );
  });

  it("P136-P3：OPENHANDS_DEFAULT_TIMEOUT_MS 为 900_000", () => {
    expect(OPENHANDS_DEFAULT_TIMEOUT_MS).toBe(900_000);
  });

  it("P136-P4：known_limitations 无「均不挂载」与「随根目录挂载」矛盾表述，secret 一行不动", () => {
    const lines = OPENHANDS_CAPABILITY.known_limitations;
    const all = lines.join("\n");
    expect(all.includes("均不挂载") && all.includes("随根目录挂载")).toBe(
      false,
    );
    expect(all).not.toContain("均不挂载");
    expect(
      lines.some((line) => line.includes("tmpfs") && line.includes(".git")),
    ).toBe(true);
    expect(lines).toContain(
      "模型 API Key 经只读 secret 文件挂载注入（约定路径 /run/secrets/LLM_API_KEY，并以 LLM_API_KEY_FILE 指向该路径；不以普通 Env 明文直通）；打开该文件的容器进程仍可读明文，docker inspect Env 不再承载该键值——不宣称绝对不可读",
    );
  });
});
