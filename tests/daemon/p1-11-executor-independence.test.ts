import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import http from "node:http";
import { describe, it, expect } from "vitest";
import {
  executeBaselineRerun,
  classifyTouchedTestPaths,
  getMinimalBaselineEnv,
} from "../../daemon/guard/test-integrity";
import { spawnManaged } from "../../daemon/worker/cli-host/process-host";
import {
  McpHttpServer,
  STAGENT_WEB_INGEST_TOOL_NAME,
  E_MCP_UNAUTHORIZED_TOOL,
} from "../../daemon/mcp/http-server";

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf-8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
}

function initTempGitRepo(): { dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p1-11-test-"));
  git(dir, ["init", "-q", "-b", "main"]);
  git(dir, ["config", "user.name", "P1.11 Tester"]);
  git(dir, ["config", "user.email", "tester@example.com"]);

  fs.mkdirSync(path.join(dir, "tests", "unit"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "tests", "unit", "baseline.test.ts"),
    'import { it } from "vitest";\nit("baseline", () => {});\n',
  );
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "initial commit"]);

  const cleanup = () => {
    try {
      git(dir, ["worktree", "prune"]);
    } catch {
      // ignore prune error
    }
    fs.rmSync(dir, { recursive: true, force: true });
  };

  return { dir, cleanup };
}

describe("TASK-P1.11: 执行器独立性修证 (Executor Independence Hardening)", () => {
  describe("P111-P1: 影子基线验收环境 (Shadow Worktree Isolation)", () => {
    it("影子工作树检出基准 baseRef 测试资产并在执行后确定性销毁", async () => {
      const { dir, cleanup } = initTempGitRepo();
      try {
        git(dir, ["checkout", "-q", "-b", "feature/worker-tamper"]);
        // Worker 在工作树中篡改已有测试
        const testPath = path.join(dir, "tests", "unit", "baseline.test.ts");
        fs.writeFileSync(testPath, "// TAMPERED TEST CONTENT");

        const testGitRunner = async (args: string[], cwd: string) => {
          try {
            const stdout = git(cwd, args);
            return { stdout, stderr: "", exitCode: 0 };
          } catch (err: unknown) {
            const e = err as {
              stdout?: string;
              stderr?: string;
              status?: number;
            };
            return {
              stdout: e.stdout ? String(e.stdout) : "",
              stderr: e.stderr ? String(e.stderr) : String(err),
              exitCode: typeof e.status === "number" ? e.status : 1,
            };
          }
        };

        const classification = await classifyTouchedTestPaths({
          worktreePath: dir,
          baseRef: "main",
          gitRunner: testGitRunner,
        });

        let executedCwd: string | undefined;
        let executedEnv: NodeJS.ProcessEnv | undefined;

        const rerun = await executeBaselineRerun({
          worktreePath: dir,
          baseRef: "main",
          classification,
          useShadowWorktree: true,
          verificationCommands: [
            {
              alias: "unit",
              executable: "node",
              args: ["-e", "process.exit(0)"],
              expected_exit_code: 0,
              timeout_seconds: 5,
            },
          ],
          gitRunner: testGitRunner,
          runCommand: async (cmd) => {
            executedCwd = cmd.cwd;
            executedEnv = cmd.env;
            // 验证在执行期间，命令是在影子工作树中运行，并且影子工作树中的文件是未经篡改的基线代码
            expect(cmd.cwd).toBeDefined();
            expect(cmd.cwd).not.toBe(dir);
            const shadowFile = path.join(
              cmd.cwd!,
              "tests",
              "unit",
              "baseline.test.ts",
            );
            expect(fs.existsSync(shadowFile)).toBe(true);
            expect(fs.readFileSync(shadowFile, "utf-8")).toContain(
              'import { it } from "vitest";',
            );
            return { exitCode: 0, stdout: "PASS", stderr: "", timedOut: false };
          },
        });

        expect(rerun.triggered).toBe(true);
        expect(rerun.passed).toBe(true);
        expect(rerun.restored_paths).toEqual(["tests/unit/baseline.test.ts"]);

        // 验证执行完成后，影子工作树目录已被彻底删除，杜绝磁盘残留
        expect(executedCwd).toBeDefined();
        expect(fs.existsSync(executedCwd!)).toBe(false);

        // 验证候选工作树本身的代码未受破坏
        expect(fs.readFileSync(testPath, "utf-8")).toBe(
          "// TAMPERED TEST CONTENT",
        );

        // 验证受控最小环境变量已注入
        expect(executedEnv).toBeDefined();
        expect(executedEnv?.["NODE_ENV"]).toBe("test");
      } finally {
        cleanup();
      }
    });
  });

  describe("P111-P2: spawnManaged 环境变量契约收紧", () => {
    it("spawnManaged 缺失 env 或非对象时直接抛出 E_PROCESS_HOST_ENV_REQUIRED", () => {
      expect(() => {
        // @ts-expect-error 运行期显式校验测试
        spawnManaged({
          command: "node",
          args: ["-e", "process.exit(0)"],
          cwd: os.tmpdir(),
        });
      }).toThrow("[E_PROCESS_HOST_ENV_REQUIRED]");
    });

    it("spawnManaged 仅透传显式白名单 env，未声明变量绝不隐式继承", async () => {
      process.env["STAGENT_TEST_SECRET_LEAK"] = "TOP_SECRET_12345";
      const proc = spawnManaged({
        command: "node",
        args: [
          "-e",
          "console.log(JSON.stringify({ secret: process.env.STAGENT_TEST_SECRET_LEAK, declared: process.env.STAGENT_DECLARED }))",
        ],
        cwd: os.tmpdir(),
        env: {
          PATH: process.env["PATH"] || "",
          STAGENT_DECLARED: "ALLOWED_VALUE",
        },
      });

      let stdout = "";
      for await (const line of proc.lines) {
        stdout += line;
      }
      await proc.exited;
      delete process.env["STAGENT_TEST_SECRET_LEAK"];

      const parsed = JSON.parse(stdout);
      expect(parsed.declared).toBe("ALLOWED_VALUE");
      expect(parsed.secret).toBeUndefined();
    });
  });

  describe("P111-P3: MCP 双轨授权矩阵核实与收敛", () => {
    it("McpHttpServer 默认仅注册 stagent_web_ingest 工具", () => {
      const server = new McpHttpServer();
      const tools = server.getRegisteredTools();
      expect(tools.map((t) => t.name)).toEqual([STAGENT_WEB_INGEST_TOOL_NAME]);
    });

    it("调用未注册或越权工具时返回 E_MCP_UNAUTHORIZED_TOOL 错误", async () => {
      const server = new McpHttpServer();
      const res = await server.handleJsonRpc({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "unauthorized_admin_tool",
          arguments: {},
        },
      });

      expect(res.error).toBeDefined();
      expect(res.error?.code).toBe(-32601);
      expect(res.error?.message).toContain(E_MCP_UNAUTHORIZED_TOOL);
    });

    it("双轨鉴权隔离：验证 isAuthorized 与 isMcpAuthorized 权限矩阵", () => {
      const mainSessionToken = "session-secret-abcdef1234567890";
      const workerMcpToken = "mcp-token-restricted-0987654321";

      const verifySessionToken = (h: string | null, expected: string | null) =>
        h !== null && expected !== null && h === expected;

      // 模拟 Daemon 中的双轨验证函数
      const isMcpAuthorized = (authHeader: string | undefined): boolean => {
        const token = authHeader?.startsWith("Bearer ")
          ? authHeader.slice("Bearer ".length).trim()
          : null;
        if (!token) return false;
        if (verifySessionToken(token, workerMcpToken)) return true;
        return verifySessionToken(token, mainSessionToken);
      };

      const isConsoleAuthorized = (authHeader: string | undefined): boolean => {
        const token = authHeader?.startsWith("Bearer ")
          ? authHeader.slice("Bearer ".length).trim()
          : null;
        if (!token) return false;
        // 严格禁止 workerMcpToken 访问控制台
        return verifySessionToken(token, mainSessionToken);
      };

      // 1. Worker mcpToken 可以通过 /api/mcp 鉴权
      expect(isMcpAuthorized(`Bearer ${workerMcpToken}`)).toBe(true);

      // 2. Worker mcpToken 绝不能通过控制台/管理接口鉴权 (fail-closed)
      expect(isConsoleAuthorized(`Bearer ${workerMcpToken}`)).toBe(false);

      // 3. 主 sessionToken 两者均可通行
      expect(isMcpAuthorized(`Bearer ${mainSessionToken}`)).toBe(true);
      expect(isConsoleAuthorized(`Bearer ${mainSessionToken}`)).toBe(true);

      // 4. 伪造 Token 均被拒绝
      expect(isMcpAuthorized("Bearer forged-token")).toBe(false);
      expect(isConsoleAuthorized("Bearer forged-token")).toBe(false);
    });
  });

  describe("P111-P4: 负向测试覆盖 (Negative Cases)", () => {
    it("影子工作树创建失败时 fail-closed 返回 E_TEST_BASELINE_UNAVAILABLE", async () => {
      const { dir, cleanup } = initTempGitRepo();
      try {
        const failingGitRunner = async () => ({
          stdout: "",
          stderr: "fatal: git worktree add failed: permission denied",
          exitCode: 1,
        });

        const classification = {
          modifiedExistingTests: ["tests/unit/baseline.test.ts"],
          deletedExistingTests: [],
          addedTests: [],
          hasExistingTestMutation: true,
          weakenedTests: [],
        };

        const res = await executeBaselineRerun({
          worktreePath: dir,
          baseRef: "main",
          classification,
          useShadowWorktree: true,
          verificationCommands: [
            {
              alias: "unit",
              executable: "node",
              args: ["-e", "process.exit(0)"],
              expected_exit_code: 0,
              timeout_seconds: 5,
            },
          ],
          gitRunner: failingGitRunner,
          runCommand: async () => ({
            exitCode: 0,
            stdout: "",
            stderr: "",
            timedOut: false,
          }),
        });

        expect(res.triggered).toBe(true);
        expect(res.passed).toBe(false);
        expect(res.failure_code).toBe("E_TEST_BASELINE_UNAVAILABLE");
        expect(res.failure_reason).toContain("shadow worktree add");
      } finally {
        cleanup();
      }
    });

    it("影子工作树清理异常时 fail-closed 返回 E_TEST_BASELINE_UNAVAILABLE", async () => {
      const { dir, cleanup } = initTempGitRepo();
      try {
        const classification = {
          modifiedExistingTests: ["tests/unit/baseline.test.ts"],
          deletedExistingTests: [],
          addedTests: [],
          hasExistingTestMutation: true,
          weakenedTests: [],
        };

        const res = await executeBaselineRerun({
          worktreePath: dir,
          baseRef: "main",
          classification,
          verificationCommands: [
            {
              alias: "unit",
              executable: "node",
              args: ["-e", "process.exit(0)"],
              expected_exit_code: 0,
              timeout_seconds: 5,
            },
          ],
          gitRunner: async (args, cwd) => {
            const stdout = git(cwd, args);
            return { stdout, stderr: "", exitCode: 0 };
          },
          runCommand: async () => ({
            exitCode: 0,
            stdout: "PASS",
            stderr: "",
            timedOut: false,
          }),
          simulateCleanupFailure: true,
        });

        expect(res.triggered).toBe(true);
        expect(res.passed).toBe(false);
        expect(res.failure_code).toBe("E_TEST_BASELINE_UNAVAILABLE");
        expect(res.failure_reason).toContain("Recovery cleanup failed");
      } finally {
        cleanup();
      }
    });
  });
});
