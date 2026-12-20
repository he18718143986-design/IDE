/**
 * TASK #775 阶段 A：Docker 容器实例身份与生命周期 —— mock-only 单元测试。
 *
 * 纪律：全程注入 mock（createSync / spawn / removeSync / appendDaemonLog），
 * 不运行真实 Docker、不执行 docker inspect、不删除任何真实容器。
 *
 * 覆盖（阶段 A 动态验证矩阵）：
 * - 严格 Container ID 解析（仅 `<64 位小写 hex>\n`）；
 * - create 抛异常 → removeSync 调用 0 次 + 残留日志（ownership:unconfirmed /
 *   action:manual_review）+ 异常原文脱敏不泄漏；
 * - create 返回非法/空 ID、status null → 不执行任何删除；
 * - start 失败 → 仅按 create 返回的同一个 ID 清理；
 * - 正常退出 → create → start --attach → rm 顺序，且三处 ID 逐字节一致；
 * - 清理三态：status 0 → removed；null → uncertain；其他非零 → failed。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DockerContainerHost,
  classifyCleanupResult,
  parseContainerId,
  type DockerSyncResult,
} from "../../daemon/worker/cli-host/docker-container-host";
import type {
  ManagedProcess,
  ManagedProcessOptions,
} from "../../daemon/worker/cli-host/process-host";

const ID64 = "a".repeat(64);
const ID64_STDOUT = `${ID64}\n`;

function fakeProcess(
  overrides: Partial<ManagedProcess> = {},
): ManagedProcess {
  return {
    pid: 4242,
    lines: (async function* () {})(),
    exited: Promise.resolve({ code: 0, signal: null }),
    stop: async () => ({ via: "exit" as const, ms: 1 }),
    stderr: () => "",
    ...overrides,
  };
}

describe("parseContainerId：严格 64 位小写 hex + 单个 LF", () => {
  it("接受 <64hex>\\n", () => {
    expect(parseContainerId(ID64_STDOUT)).toBe(ID64);
  });

  it("拒绝无 LF", () => {
    expect(parseContainerId(ID64)).toBeNull();
  });

  it("拒绝 CRLF", () => {
    expect(parseContainerId(`${ID64}\r\n`)).toBeNull();
  });

  it("拒绝多个换行 / 额外空行", () => {
    expect(parseContainerId(`${ID64}\n\n`)).toBeNull();
  });

  it("拒绝前导空白", () => {
    expect(parseContainerId(` ${ID64}\n`)).toBeNull();
  });

  it("拒绝尾随空白", () => {
    expect(parseContainerId(`${ID64} \n`)).toBeNull();
  });

  it("拒绝截断（63 位）", () => {
    expect(parseContainerId(`${"a".repeat(63)}\n`)).toBeNull();
  });

  it("拒绝超长（65 位）", () => {
    expect(parseContainerId(`${"a".repeat(65)}\n`)).toBeNull();
  });

  it("拒绝非法字符", () => {
    expect(parseContainerId(`${"g".repeat(64)}\n`)).toBeNull();
  });

  it("拒绝大写 hex", () => {
    expect(parseContainerId(`${"A".repeat(64)}\n`)).toBeNull();
  });

  it("拒绝多 token", () => {
    expect(parseContainerId(`${ID64} extra\n`)).toBeNull();
  });

  it("拒绝空串", () => {
    expect(parseContainerId("")).toBeNull();
  });
});

describe("classifyCleanupResult：清理三态（失败关闭，不依赖 stderr）", () => {
  it("status 0 → removed", () => {
    expect(classifyCleanupResult({ status: 0, stdout: "", stderr: "" })).toBe(
      "removed",
    );
  });

  it("status null → uncertain", () => {
    expect(
      classifyCleanupResult({ status: null, stdout: "", stderr: "" }),
    ).toBe("uncertain");
  });

  it("非零 + stderr 含 No such container → 仍为 failed（不据此推断成功）", () => {
    expect(
      classifyCleanupResult({
        status: 1,
        stdout: "",
        stderr: `Error response from daemon: No such container: ${ID64}`,
      }),
    ).toBe("failed");
  });

  it("其它非零 → failed", () => {
    expect(
      classifyCleanupResult({ status: 125, stdout: "", stderr: "any error" }),
    ).toBe("failed");
  });
});

describe("生命周期（mock 注入，无真实 Docker）", () => {
  let tmpDir: string;
  let worktree: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-lifecycle-"));
    worktree = path.join(tmpDir, "worktree");
    fs.mkdirSync(worktree, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function makeHost(opts: {
    createSync: (args: string[]) => DockerSyncResult;
    spawn?: (opts: ManagedProcessOptions) => ManagedProcess;
    removeSync?: (id: string) => DockerSyncResult;
  }): {
    host: DockerContainerHost;
    removeCalls: string[];
    logs: Array<{ kind: string; detail: unknown }>;
  } {
    const removeCalls: string[] = [];
    const logs: Array<{ kind: string; detail: unknown }> = [];
    const host = new DockerContainerHost({
      forceAvailable: true,
      repoRoot: tmpDir,
      namePrefix: "t",
      createSync: opts.createSync,
      removeSync:
        opts.removeSync ??
        ((id) => {
          removeCalls.push(id);
          return { status: 0, stdout: "", stderr: "" };
        }),
      spawn: opts.spawn ?? (() => fakeProcess()),
      appendDaemonLog: (_root, event) => {
        logs.push({ kind: event.kind, detail: event.detail });
      },
    });
    return { host, removeCalls, logs };
  }

  it("create 抛异常 → removeSync 0 次、unverified_residue、残留日志脱敏", async () => {
    const rawSecret = "sk-abcdefgh12345678";
    const { host, removeCalls, logs } = makeHost({
      createSync: () => {
        throw new Error(`create exploded ${rawSecret}`);
      },
      spawn: () => {
        throw new Error("spawn must not be reached");
      },
    });

    const outcome = await host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] });

    expect(outcome.via).toBe("rejected");
    expect(outcome.containerCleanup).toBe("unverified_residue");
    expect(removeCalls).toHaveLength(0);

    const residue = logs.find(
      (l) => l.kind === "sandbox.container_residue_unverified",
    );
    expect(residue).toBeTruthy();
    const detail = residue!.detail as Record<string, unknown>;
    expect(detail["ownership"]).toBe("unconfirmed");
    expect(detail["action"]).toBe("manual_review");
    // 敏感原文不得泄漏（脱敏后只留占位符 / sk-[REDACTED]）
    expect(JSON.stringify(logs)).not.toContain(rawSecret);
    expect(JSON.stringify(detail["error"])).toContain("[REDACTED]");
  });

  it("create 返回非法 ID → 不删除、unverified_residue", async () => {
    const { host, removeCalls } = makeHost({
      createSync: () => ({ status: 0, stdout: "not-a-64hex-id\n", stderr: "" }),
      spawn: () => {
        throw new Error("spawn must not be reached");
      },
    });

    const outcome = await host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] });

    expect(outcome.via).toBe("rejected");
    expect(outcome.containerCleanup).toBe("unverified_residue");
    expect(removeCalls).toHaveLength(0);
  });

  it("create 返回空 stdout → 不删除、unverified_residue", async () => {
    const { host, removeCalls } = makeHost({
      createSync: () => ({ status: 0, stdout: "", stderr: "" }),
      spawn: () => {
        throw new Error("spawn must not be reached");
      },
    });

    const outcome = await host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] });

    expect(outcome.containerCleanup).toBe("unverified_residue");
    expect(removeCalls).toHaveLength(0);
  });

  it("create status null → 不删除、unverified_residue", async () => {
    const { host, removeCalls } = makeHost({
      createSync: () => ({
        status: null,
        stdout: "",
        stderr: "",
        error: "ETIMEDOUT",
      }),
      spawn: () => {
        throw new Error("spawn must not be reached");
      },
    });

    const outcome = await host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] });

    expect(outcome.via).toBe("rejected");
    expect(outcome.containerCleanup).toBe("unverified_residue");
    expect(removeCalls).toHaveLength(0);
  });

  it("start 失败 → 只按 create 返回的同一个 ID 清理", async () => {
    const { host, removeCalls } = makeHost({
      createSync: () => ({ status: 0, stdout: ID64_STDOUT, stderr: "" }),
      spawn: () => {
        throw new Error("spawn exploded");
      },
    });

    const outcome = await host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] });

    expect(outcome.via).toBe("rejected");
    expect(removeCalls).toHaveLength(1);
    expect(removeCalls[0]).toBe(ID64);
    expect(outcome.containerCleanup).toBe("removed");
  });

  it("正常退出 → create → start --attach → rm 顺序，且 ID 逐字节一致", async () => {
    const events: string[] = [];
    const startArgvs: string[][] = [];
    const createArgvs: string[][] = [];
    const { host, removeCalls } = makeHost({
      createSync: (args) => {
        events.push("create");
        createArgvs.push(args);
        return { status: 0, stdout: ID64_STDOUT, stderr: "" };
      },
      spawn: (opts) => {
        events.push("start");
        startArgvs.push(opts.args);
        return fakeProcess();
      },
      removeSync: (id) => {
        events.push("rm");
        removeCalls.push(id);
        return { status: 0, stdout: "", stderr: "" };
      },
    });

    const outcome = await host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] });

    expect(outcome.via).toBe("exit");
    expect(outcome.exitCode).toBe(0);
    expect(outcome.containerCleanup).toBe("removed");

    // 顺序：create → start → rm
    expect(events).toEqual(["create", "start", "rm"]);

    // create argv：动词为 create，且不含 --rm
    expect(createArgvs).toHaveLength(1);
    expect(createArgvs[0]![0]).toBe("create");
    expect(createArgvs[0]).not.toContain("--rm");

    // start argv：["start", "--attach", ID]
    expect(startArgvs).toHaveLength(1);
    expect(startArgvs[0]).toEqual(["start", "--attach", ID64]);

    // rm：同一个 ID
    expect(removeCalls).toHaveLength(1);
    expect(removeCalls[0]).toBe(ID64);
  });

  it.each([
    ["nonzero rm status", { status: 1, stdout: "", stderr: "permission denied" }, "failed"],
    ["indeterminate rm status", { status: null, stdout: "", stderr: "", error: "ETIMEDOUT" }, "uncertain"],
  ] as const)(
    "normal command exit is not successful when cleanup is %s",
    async (_label, cleanupResult, expectedStatus) => {
      const { host, logs } = makeHost({
        createSync: () => ({ status: 0, stdout: ID64_STDOUT, stderr: "" }),
        removeSync: () => cleanupResult,
      });

      await expect(
        host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] }),
      ).rejects.toThrow(
        `docker rm -f did not confirm removal for verified container ID (${expectedStatus})`,
      );
      const failure = logs.find(
        (entry) => entry.kind === "sandbox.container_cleanup_failed",
      );
      expect(failure).toBeTruthy();
      const detail = failure!.detail as Record<string, unknown>;
      expect(detail["containerId"]).toBe(ID64);
      expect(detail["ownership"]).toBe("verified");
      expect(detail["cleanupStatus"]).toBe(expectedStatus);
      expect(detail["action"]).toBe("manual_review");
    },
  );

  it("removeSync throws → uncertain cleanup is audited and the run rejects", async () => {
    const { host, logs } = makeHost({
      createSync: () => ({ status: 0, stdout: ID64_STDOUT, stderr: "" }),
      removeSync: () => {
        throw new Error("rm transport failure");
      },
    });

    await expect(
      host.run({ worktreeRoot: worktree, argv: ["echo", "hi"] }),
    ).rejects.toThrow(
      "docker rm -f did not confirm removal for verified container ID (uncertain)",
    );
    expect(logs).toContainEqual(
      expect.objectContaining({
        kind: "sandbox.container_cleanup_failed",
        detail: expect.objectContaining({
          containerId: ID64,
          cleanupStatus: "uncertain",
          action: "manual_review",
        }),
      }),
    );
  });

  it("docker create preserves the original run isolation and scoped mount arguments", () => {
    const host = new DockerContainerHost({
      forceAvailable: true,
      image: "example/verification@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      imagePullPolicy: "never",
      memoryLimit: "1536m",
      cpus: "1.5",
      pidsLimit: 128,
      capAdd: ["DAC_OVERRIDE"],
      verificationRuntimeNodeModulesOverlay: true,
    });
    const args = host.buildArgs(
      {
        worktreeRoot: worktree,
        argv: ["node", "-e", "process.exit(0)"],
        networkPolicy: "DENY",
        mountMode: "readonly_enforced",
        scope: { writable_paths: [] },
        mounts: [{ source: worktree, target: "/input", readonly: true }],
        env: { STAGENT_TEST_FLAG: "1" },
      },
      "stagent-create-args-test",
    );

    expect(args[0]).toBe("create");
    expect(args).not.toContain("--rm");
    expect(args).toContain("--pull=never");
    expect(args).toContain("--network");
    expect(args[args.indexOf("--network") + 1]).toBe("none");
    expect(args).toContain("--cap-drop");
    expect(args[args.indexOf("--cap-drop") + 1]).toBe("ALL");
    expect(args).toContain("--cap-add");
    expect(args[args.indexOf("--cap-add") + 1]).toBe("DAC_OVERRIDE");
    expect(args).toContain("--security-opt");
    expect(args[args.indexOf("--security-opt") + 1]).toBe("no-new-privileges");
    expect(args).toContain("--pids-limit");
    expect(args[args.indexOf("--pids-limit") + 1]).toBe("128");
    expect(args).toContain("--memory");
    expect(args[args.indexOf("--memory") + 1]).toBe("1536m");
    expect(args).toContain("--cpus");
    expect(args[args.indexOf("--cpus") + 1]).toBe("1.5");
    expect(args).toContain("--tmpfs");
    expect(args).toContain("/work/node_modules:rw,noexec,nosuid,nodev");
    expect(args).toContain("/work/.tmp:rw,noexec,nosuid,nodev");
    expect(args).toContain("-w");
    expect(args[args.indexOf("-w") + 1]).toBe("/work");
    expect(args).toContain("-e");
    expect(args).toContain("STAGENT_TEST_FLAG=1");
    expect(args).toContain("-v");
    expect(args.some((arg) => arg.endsWith(":/input:ro"))).toBe(true);
    expect(args).toContain("example/verification@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    expect(args.slice(-3)).toEqual(["node", "-e", "process.exit(0)"]);
  });

});
