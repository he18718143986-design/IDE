/**
 * TASK-P1.14：冻结后完整基线路径（标准档多模块）与影子开关官方接线。
 * 精简资格表不得放宽；不把本路径当成 large 档完整架构设计产品。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import { emptyDraft } from "../helpers/scheme-patch-fixtures";
import { createDaemon, type StagentDaemon } from "../../daemon/server";
import {
  architectureBaselinePath,
  isProjectArchitectureBaseline,
  readCurrentArchitectureBaseline,
  readCurrentArchitectureBaselineDocument,
} from "../../daemon/project/architecture-baseline-store";
import {
  assessFullReadyPabEligibility,
  assessMinimalReadyPabEligibility,
  ensureFullReadyPab,
  ensureMinimalReadyPab,
  resolvePabForDecompose,
} from "../../daemon/supervisor/pab/minimal-ready-pab";
import {
  casWriteSchemeLedger,
  emptyLedgerState,
  readSchemeLedger,
} from "../../daemon/supervisor/intent-compiler/scheme-ledger-store";
import type { SchemeDraftV2 } from "../../src/lib/journey/scheme-patch-types";
import type { ProjectPlan } from "../../src/lib/project/project-plan";
import type { ReadyPabView } from "../../daemon/supervisor/decomposer/decompose";
import {
  classifyTouchedTestPaths,
  executeBaselineRerun,
} from "../../daemon/guard/test-integrity";

function requestJson<T>(
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<{ status: number; raw: string; body: T }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: init.method ?? "GET",
        headers: init.headers ?? {},
      },
      (res) => {
        let raw = "";
        res.on("data", (c) => (raw += c));
        res.on("end", () => {
          let body: T;
          try {
            body = raw ? (JSON.parse(raw) as T) : ({} as T);
          } catch {
            body = raw as unknown as T;
          }
          resolve({ status: res.statusCode ?? 0, raw, body });
        });
      },
    );
    req.on("error", reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

function meta(id: string) {
  return {
    id,
    source: "user_said" as const,
    evidence: [] as [],
    user_pinned: false,
    updated_in_revision: 1,
  };
}

function eligibleSingleModuleScheme(
  overrides: Partial<SchemeDraftV2> = {},
): SchemeDraftV2 {
  return emptyDraft({
    frozen: true,
    size_hint: "standard",
    title: "登录页",
    goals: [{ ...meta("g-1"), text: "完成登录" }],
    modules: [
      {
        ...meta("m-1"),
        name: "登录页",
        purpose: "用户登录",
        user_visible: true,
        kind: "new",
      },
    ],
    acceptance: [{ ...meta("acc-1"), text: "能登录" }],
    ...overrides,
  });
}

function frozenStandardMultiModuleScheme(): SchemeDraftV2 {
  return eligibleSingleModuleScheme({
    title: "登录并记账",
    goals: [
      { ...meta("g-1"), text: "完成登录" },
      { ...meta("g-2"), text: "记下账户" },
    ],
    modules: [
      {
        ...meta("m-1"),
        name: "登录页",
        purpose: "用户登录",
        user_visible: true,
        kind: "new",
      },
      {
        ...meta("m-2"),
        name: "账户服务",
        purpose: "账户记账",
        user_visible: true,
        kind: "new",
      },
    ],
    acceptance: [
      { ...meta("acc-1"), text: "能登录" },
      { ...meta("acc-2"), text: "能记账" },
    ],
  });
}

function initGitRepo(root: string): string {
  git(root, ["init", "-b", "main"]);
  git(root, ["config", "user.name", "Stagent Test"]);
  git(root, ["config", "user.email", "test@stagent.local"]);
  fs.writeFileSync(
    path.join(root, "README.md"),
    "stagent p114 fixture\n",
    "utf8",
  );
  git(root, ["add", "README.md"]);
  git(root, ["commit", "-m", "chore: init"]);
  return git(root, ["rev-parse", "HEAD"]).trim();
}

function writeLedgerDraft(repoRoot: string, draft: SchemeDraftV2): void {
  const current = readSchemeLedger(repoRoot);
  const expectedPrevRevision = current?.state.draft.scheme_revision ?? 0;
  const written = casWriteSchemeLedger(repoRoot, {
    expectedPrevRevision,
    next: emptyLedgerState({ draft }),
    journal: null,
    modelId: "p114-test",
    promptVersion: "p114-test",
    offline: false,
  });
  if (!written.ok) {
    throw new Error(`casWriteSchemeLedger failed: ${written.reason}`);
  }
}

const repoFacts = {
  has_test_script: true,
  has_modules_yaml: true,
  existing_dirs: ["src"],
};

function listShadowLeftovers(worktreePath: string): string[] {
  const root = path.join(worktreePath, ".stagent", "tmp", "shadow-baselines");
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((name) => name.startsWith("shadow-"))
    .map((name) => path.join(root, name));
}

async function repoGitRunner(args: string[], cwd: string) {
  try {
    const stdout = execFileSync("git", args, {
      cwd,
      encoding: "utf-8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
    return { stdout, stderr: "", exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; status?: number };
    return {
      stdout: e.stdout ? String(e.stdout) : "",
      stderr: e.stderr ? String(e.stderr) : String(err),
      exitCode: typeof e.status === "number" ? e.status : 1,
    };
  }
}

describe("TASK-P1.14: 多模块冻结完整基线路径 + 影子开关接线", () => {
  describe("P114-P1 / P114-P3(a): 冻结后标准档多模块完整基线路径", () => {
    let repo: string;
    let daemon: StagentDaemon | null = null;

    beforeEach(() => {
      repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p114-pab-"));
    });

    afterEach(async () => {
      if (daemon?.isRunning) await daemon.stop();
      daemon = null;
      safeRmSync(repo);
    });

    it("精简资格表仍拒绝多模块；ensure-minimal 不写盘", () => {
      initGitRepo(repo);
      const scheme = frozenStandardMultiModuleScheme();
      writeLedgerDraft(repo, scheme);

      const eligibility = assessMinimalReadyPabEligibility(scheme);
      expect(eligibility.ok).toBe(false);
      if (!eligibility.ok) {
        expect(eligibility.code).toBe("E_PAB_NOT_READY");
        expect(eligibility.plain_message).toMatch(
          /多个模块|不是单个用户可见模块/,
        );
      }

      const ensured = ensureMinimalReadyPab({ projectRoot: repo, scheme });
      expect(ensured.ok).toBe(false);
      if (!ensured.ok) {
        expect(ensured.code).toBe("E_PAB_NOT_READY");
        expect(ensured.plain_message).toMatch(/多个模块|不是单个用户可见模块/);
      }
      expect(fs.existsSync(architectureBaselinePath(repo))).toBe(false);

      const oneVisiblePlusHidden = frozenStandardMultiModuleScheme();
      oneVisiblePlusHidden.modules[1]!.user_visible = false;
      expect(assessMinimalReadyPabEligibility(oneVisiblePlusHidden).ok).toBe(
        false,
      );
      const hiddenMsg = assessMinimalReadyPabEligibility(oneVisiblePlusHidden);
      expect(hiddenMsg.ok).toBe(false);
      if (!hiddenMsg.ok) {
        expect(hiddenMsg.plain_message).toMatch(/多个模块/);
      }
    });

    it("已冻结标准档多模块可经完整基线路径得到 ready PAB 并完成分解", async () => {
      initGitRepo(repo);
      const scheme = frozenStandardMultiModuleScheme();
      writeLedgerDraft(repo, scheme);

      const fullEligibility = assessFullReadyPabEligibility(scheme);
      expect(fullEligibility.ok).toBe(true);

      const ensured = ensureFullReadyPab({ projectRoot: repo, scheme });
      expect(ensured.ok).toBe(true);
      if (!ensured.ok) return;
      expect(ensured.created).toBe(true);
      expect(ensured.pab.status).toBe("ready");
      expect(ensured.pab.open_decisions ?? []).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ blocking: true })]),
      );

      const document = readCurrentArchitectureBaselineDocument(repo);
      expect(document).not.toBeNull();
      if (document && isProjectArchitectureBaseline(document)) {
        expect(document.mode).toBe("full");
        expect(document.status).toBe("ready");
        expect(
          document.components.map((item) => item.component_id).sort(),
        ).toEqual(["comp-m-1", "comp-m-2"]);
      }

      const resolved = resolvePabForDecompose({ projectRoot: repo });
      expect(resolved.failure).toBeUndefined();
      expect(resolved.pab?.status).toBe("ready");
      expect(resolved.pab?.baseline_digest).toBe(ensured.pab.baseline_digest);

      daemon = createDaemon({
        repoRoot: repo,
        startPort: 5200,
        endPort: 5209,
        consolePublicDir: null,
      });
      const info = await daemon.start();
      const token = daemon.getSessionToken();
      const base = `http://127.0.0.1:${info.port}`;
      const auth = {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      };

      const minimalHttp = await requestJson<{
        ok: boolean;
        code?: string;
        error?: string;
      }>(`${base}/api/project/architecture-baseline/ensure-minimal`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({}),
      });
      // 已有 ready 完整基线时，ensure-minimal 仍先过资格表，不得改写，也不放宽资格表。
      expect(minimalHttp.status).toBe(422);
      expect(minimalHttp.body.ok).toBe(false);
      expect(minimalHttp.body.code).toBe("E_PAB_NOT_READY");
      expect(minimalHttp.body.error).toMatch(/多个模块|不是单个用户可见模块/);

      const fullHttp = await requestJson<{
        ok: boolean;
        created: boolean;
        pab: ReadyPabView;
      }>(`${base}/api/project/architecture-baseline/ensure-full`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({}),
      });
      expect(fullHttp.status).toBe(200);
      expect(fullHttp.body.ok).toBe(true);
      expect(fullHttp.body.created).toBe(false);
      expect(fullHttp.body.pab.baseline_digest).toBe(
        ensured.pab.baseline_digest,
      );

      const dec = await requestJson<{
        ok: boolean;
        plan: ProjectPlan;
        model_calls: number;
        code?: string;
      }>(`${base}/api/project/plan/decompose`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          scheme,
          repo_facts: repoFacts,
          project_id: "proj-p114",
        }),
      });
      expect(dec.status).toBe(200);
      expect(dec.body.ok).toBe(true);
      expect(dec.body.model_calls).toBe(0);
      expect(dec.body.code).not.toBe("E_PAB_NOT_READY");
      expect(dec.body.plan.architecture_baseline_ref.baseline_digest).toBe(
        ensured.pab.baseline_digest,
      );
      expect(dec.body.plan.milestones).toHaveLength(1);
      expect(dec.body.plan.contracts).toHaveLength(1);
    });

    it("resolvePabForDecompose 在仓库为空时会走完整基线路径并让分解继续", async () => {
      initGitRepo(repo);
      const scheme = frozenStandardMultiModuleScheme();
      writeLedgerDraft(repo, scheme);
      expect(readCurrentArchitectureBaseline(repo)).toBeNull();

      const resolved = resolvePabForDecompose({ projectRoot: repo });
      expect(resolved.failure).toBeUndefined();
      expect(resolved.pab?.status).toBe("ready");
      const document = readCurrentArchitectureBaselineDocument(repo);
      expect(document && isProjectArchitectureBaseline(document)).toBe(true);
      if (document && isProjectArchitectureBaseline(document)) {
        expect(document.mode).toBe("full");
      }

      daemon = createDaemon({
        repoRoot: repo,
        startPort: 5210,
        endPort: 5219,
        consolePublicDir: null,
      });
      const info = await daemon.start();
      const token = daemon.getSessionToken();
      const dec = await requestJson<{
        ok: boolean;
        code?: string;
        plan?: ProjectPlan;
      }>(`http://127.0.0.1:${info.port}/api/project/plan/decompose`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          repo_facts: repoFacts,
          project_id: "proj-p114-empty",
        }),
      });
      expect(dec.status).toBe(200);
      expect(dec.body.ok).toBe(true);
      expect(dec.body.code).not.toBe("E_PAB_NOT_READY");
    });

    it("size_hint=large 仍不能走本卡完整基线路径，也不放宽精简资格表", () => {
      initGitRepo(repo);
      const scheme = frozenStandardMultiModuleScheme();
      scheme.size_hint = "large";
      writeLedgerDraft(repo, scheme);

      expect(assessMinimalReadyPabEligibility(scheme).ok).toBe(false);
      expect(assessFullReadyPabEligibility(scheme).ok).toBe(false);
      expect(ensureMinimalReadyPab({ projectRoot: repo, scheme }).ok).toBe(
        false,
      );
      expect(ensureFullReadyPab({ projectRoot: repo, scheme }).ok).toBe(false);
      const resolved = resolvePabForDecompose({ projectRoot: repo });
      expect(resolved.pab).toBeNull();
      expect(resolved.failure?.code).toBe("E_PAB_NOT_READY");
      expect(resolved.failure?.plain_message).toMatch(/规模较大|完整架构/);
      expect(fs.existsSync(architectureBaselinePath(repo))).toBe(false);
    });

    it("具备精简资格的单模块方案仍走精简路径，ensure-full 不改写成 mode=full", () => {
      initGitRepo(repo);
      const scheme = eligibleSingleModuleScheme();
      writeLedgerDraft(repo, scheme);

      expect(assessMinimalReadyPabEligibility(scheme).ok).toBe(true);
      expect(assessFullReadyPabEligibility(scheme).ok).toBe(false);

      const full = ensureFullReadyPab({ projectRoot: repo, scheme });
      expect(full.ok).toBe(false);
      expect(fs.existsSync(architectureBaselinePath(repo))).toBe(false);

      const resolved = resolvePabForDecompose({ projectRoot: repo });
      expect(resolved.pab?.status).toBe("ready");
      const document = readCurrentArchitectureBaselineDocument(repo);
      expect(document && isProjectArchitectureBaseline(document)).toBe(true);
      if (document && isProjectArchitectureBaseline(document)) {
        expect(document.mode).toBe("minimal");
        expect(document.components).toHaveLength(1);
      }
    });

    it("ensure-full 需鉴权；未密封方案不得写盘", async () => {
      initGitRepo(repo);
      writeLedgerDraft(repo, frozenStandardMultiModuleScheme());
      daemon = createDaemon({
        repoRoot: repo,
        startPort: 5220,
        endPort: 5229,
        consolePublicDir: null,
      });
      const info = await daemon.start();
      const url = `http://127.0.0.1:${info.port}/api/project/architecture-baseline/ensure-full`;
      const unauth = await requestJson<{ error?: string }>(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(unauth.status).toBe(401);
      expect(unauth.body.error).toBe("Unauthorized");

      const unsealed = eligibleSingleModuleScheme({ frozen: false });
      unsealed.modules = frozenStandardMultiModuleScheme().modules;
      writeLedgerDraft(repo, unsealed);
      const token = daemon.getSessionToken();
      const sealedFail = await requestJson<{ ok: boolean; code?: string }>(
        url,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      expect(sealedFail.status).toBe(422);
      expect(sealedFail.body.ok).toBe(false);
      expect(sealedFail.body.code).toBe("E_PAB_NOT_READY");
      expect(fs.existsSync(architectureBaselinePath(repo))).toBe(false);
    });
  });

  describe("P114-P2 / P114-P3(b): 官方调用形态影子接线", () => {
    it("编排器源码显式传入 useShadowWorktree: true，且精简资格表源码仍拒绝多模块", () => {
      const repoRoot = path.resolve(__dirname, "../..");
      const orchestrator = fs.readFileSync(
        path.join(repoRoot, "daemon/pipeline/orchestrator.ts"),
        "utf8",
      );
      expect(orchestrator).toMatch(/useShadowWorktree:\s*true/);
      const eligibilitySrc = fs.readFileSync(
        path.join(repoRoot, "daemon/supervisor/pab/minimal-ready-pab.ts"),
        "utf8",
      );
      expect(eligibilitySrc).toMatch(/scheme\.modules\.length !== 1/);
      expect(eligibilitySrc).toMatch(
        /这个需求涉及多个模块，不能用精简架构基线。/,
      );
      expect(eligibilitySrc).not.toMatch(/unfreeze/i);
    });

    it("官方调用形态（显式 useShadowWorktree: true）走影子工作树并在结束后销毁无残留", async () => {
      const dir = fs.mkdtempSync(
        path.join(os.tmpdir(), "stagent-p114-shadow-"),
      );
      try {
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
        execFileSync("git", ["config", "user.name", "P114 Tester"], {
          cwd: dir,
        });
        execFileSync("git", ["config", "user.email", "p114@example.com"], {
          cwd: dir,
        });
        fs.mkdirSync(path.join(dir, "tests", "unit"), { recursive: true });
        fs.writeFileSync(
          path.join(dir, "tests", "unit", "baseline.test.ts"),
          'import { it } from "vitest";\nit("baseline", () => {});\n',
        );
        execFileSync("git", ["add", "."], { cwd: dir });
        execFileSync("git", ["commit", "-q", "-m", "initial commit"], {
          cwd: dir,
        });
        execFileSync("git", ["checkout", "-q", "-b", "feature/worker-tamper"], {
          cwd: dir,
        });
        fs.writeFileSync(
          path.join(dir, "tests", "unit", "baseline.test.ts"),
          "// TAMPERED TEST CONTENT",
        );

        const classification = await classifyTouchedTestPaths({
          worktreePath: dir,
          baseRef: "main",
          gitRunner: repoGitRunner,
        });

        let executedCwd: string | undefined;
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
          gitRunner: repoGitRunner,
          runCommand: async (cmd) => {
            executedCwd = cmd.cwd;
            expect(cmd.cwd).toBeDefined();
            expect(cmd.cwd).not.toBe(dir);
            expect(cmd.cwd).toContain(
              `${path.sep}.stagent${path.sep}tmp${path.sep}shadow-baselines${path.sep}`,
            );
            const shadowFile = path.join(
              cmd.cwd!,
              "tests",
              "unit",
              "baseline.test.ts",
            );
            expect(fs.readFileSync(shadowFile, "utf-8")).toContain(
              'import { it } from "vitest";',
            );
            return { exitCode: 0, stdout: "PASS", stderr: "", timedOut: false };
          },
        });

        expect(rerun.triggered).toBe(true);
        expect(rerun.passed).toBe(true);
        expect(executedCwd).toBeDefined();
        expect(fs.existsSync(executedCwd!)).toBe(false);
        expect(listShadowLeftovers(dir)).toEqual([]);
        expect(
          fs.readFileSync(
            path.join(dir, "tests", "unit", "baseline.test.ts"),
            "utf-8",
          ),
        ).toBe("// TAMPERED TEST CONTENT");
      } finally {
        try {
          execFileSync("git", ["worktree", "prune"], { cwd: dir });
        } catch {
          // ignore
        }
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it("官方形态在影子里用候选产品代码跑基线测试，能抓住篡改测试掩盖的回归，且不改候选原位测试文件", async () => {
      const dir = fs.mkdtempSync(
        path.join(os.tmpdir(), "stagent-p114-shadow-reg-"),
      );
      try {
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
        execFileSync("git", ["config", "user.name", "P114 Tester"], {
          cwd: dir,
        });
        execFileSync("git", ["config", "user.email", "p114@example.com"], {
          cwd: dir,
        });
        fs.mkdirSync(path.join(dir, "src"), { recursive: true });
        fs.mkdirSync(path.join(dir, "tests", "unit"), { recursive: true });
        fs.writeFileSync(path.join(dir, "src", "a.js"), "exports.a = 1;\n");
        fs.writeFileSync(
          path.join(dir, "tests", "unit", "a.test.js"),
          "const fs = require('fs');\nconst path = require('path');\nconst content = fs.readFileSync(path.resolve(process.cwd(), 'src/a.js'), 'utf-8');\nif (!content.includes('exports.a = 1')) process.exit(1);\n",
        );
        execFileSync("git", ["add", "."], { cwd: dir });
        execFileSync("git", ["commit", "-q", "-m", "baseline a=1"], {
          cwd: dir,
        });
        execFileSync("git", ["checkout", "-q", "-b", "feature/worker-tamper"], {
          cwd: dir,
        });
        fs.writeFileSync(path.join(dir, "src", "a.js"), "exports.a = 2;\n");
        fs.writeFileSync(
          path.join(dir, "tests", "unit", "a.test.js"),
          "const fs = require('fs');\nconst path = require('path');\nconst content = fs.readFileSync(path.resolve(process.cwd(), 'src/a.js'), 'utf-8');\nif (!content.includes('exports.a = 2')) process.exit(1);\n",
        );

        const classification = await classifyTouchedTestPaths({
          worktreePath: dir,
          baseRef: "main",
          gitRunner: repoGitRunner,
        });

        let executedCwd: string | undefined;
        const rerun = await executeBaselineRerun({
          worktreePath: dir,
          baseRef: "main",
          classification,
          useShadowWorktree: true,
          verificationCommands: [
            {
              alias: "unit-test",
              executable: "node",
              args: ["-e", "require('./tests/unit/a.test.js');"],
              expected_exit_code: 0,
              timeout_seconds: 5,
            },
          ],
          gitRunner: repoGitRunner,
          runCommand: async (cmd) => {
            executedCwd = cmd.cwd;
            expect(cmd.cwd).toBeDefined();
            expect(cmd.cwd).not.toBe(dir);
            const { spawnSync } = await import("node:child_process");
            const spawned = spawnSync(cmd.executable, cmd.args, {
              cwd: cmd.cwd,
              encoding: "utf-8",
              timeout: (cmd.timeoutSeconds ?? 5) * 1000,
            });
            return {
              exitCode: spawned.status ?? 1,
              stdout: spawned.stdout ?? "",
              stderr: spawned.stderr ?? "",
              timedOut: spawned.signal === "SIGTERM",
            };
          },
        });

        expect(rerun.triggered).toBe(true);
        expect(rerun.passed).toBe(false);
        expect(rerun.failure_code).toBe("E_TEST_BASELINE_REGRESSION");
        expect(executedCwd).toBeDefined();
        expect(fs.existsSync(executedCwd!)).toBe(false);
        expect(listShadowLeftovers(dir)).toEqual([]);
        expect(fs.readFileSync(path.join(dir, "src", "a.js"), "utf-8")).toBe(
          "exports.a = 2;\n",
        );
        expect(
          fs.readFileSync(
            path.join(dir, "tests", "unit", "a.test.js"),
            "utf-8",
          ),
        ).toContain("exports.a = 2");
      } finally {
        try {
          execFileSync("git", ["worktree", "prune"], { cwd: dir });
        } catch {
          // ignore
        }
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it("影子创建失败返回 E_TEST_BASELINE_UNAVAILABLE 且无残留", async () => {
      const dir = fs.mkdtempSync(
        path.join(os.tmpdir(), "stagent-p114-shadow-fail-"),
      );
      try {
        execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
        execFileSync("git", ["config", "user.name", "P114 Tester"], {
          cwd: dir,
        });
        execFileSync("git", ["config", "user.email", "p114@example.com"], {
          cwd: dir,
        });
        fs.mkdirSync(path.join(dir, "tests", "unit"), { recursive: true });
        fs.writeFileSync(
          path.join(dir, "tests", "unit", "baseline.test.ts"),
          'import { it } from "vitest";\nit("baseline", () => {});\n',
        );
        execFileSync("git", ["add", "."], { cwd: dir });
        execFileSync("git", ["commit", "-q", "-m", "initial commit"], {
          cwd: dir,
        });

        let addAttemptedPath: string | undefined;
        const res = await executeBaselineRerun({
          worktreePath: dir,
          baseRef: "main",
          classification: {
            modifiedExistingTests: ["tests/unit/baseline.test.ts"],
            deletedExistingTests: [],
            addedTests: [],
            hasExistingTestMutation: true,
            weakenedTests: [],
          },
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
          gitRunner: async (args, cwd) => {
            if (args[0] === "worktree" && args[1] === "add") {
              addAttemptedPath = args[3];
              if (addAttemptedPath) {
                fs.mkdirSync(addAttemptedPath, { recursive: true });
                fs.writeFileSync(
                  path.join(addAttemptedPath, "leftover.txt"),
                  "x",
                );
              }
              return {
                stdout: "",
                stderr: "fatal: git worktree add failed: permission denied",
                exitCode: 1,
              };
            }
            return repoGitRunner(args, cwd);
          },
          runCommand: async () => {
            throw new Error(
              "runCommand should not be called when shadow add fails",
            );
          },
        });

        expect(res.triggered).toBe(true);
        expect(res.passed).toBe(false);
        expect(res.failure_code).toBe("E_TEST_BASELINE_UNAVAILABLE");
        expect(res.failure_reason).toContain("shadow worktree add");
        expect(addAttemptedPath).toBeDefined();
        expect(fs.existsSync(addAttemptedPath!)).toBe(false);
        expect(listShadowLeftovers(dir)).toEqual([]);
      } finally {
        try {
          execFileSync("git", ["worktree", "prune"], { cwd: dir });
        } catch {
          // ignore
        }
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});
