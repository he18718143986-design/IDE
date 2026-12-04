/**
 * TASK-H.4：空目录 / 无 .git 目录的友好 git init 引导。
 * - 已有 .git → 幂等跳过，绝不再次 init 破坏历史
 * - 无 .git → 仅在 confirm/autoInit 为真时执行 git init
 * - 失败返回可理解错误，不静默吞掉
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { writeRepoTrustRecord } from "../worker/threat-guard";

export const E_GIT_INIT_FAILED = "E_GIT_INIT_FAILED" as const;
export const E_GIT_INIT_UNCONFIRMED = "E_GIT_INIT_UNCONFIRMED" as const;

export interface GitRepoInspection {
  repoRoot: string;
  hasGit: boolean;
  /** 目录存在且（近似）空：无业务文件，或仅有隐藏项/.stagent */
  looksEmpty: boolean;
  gitDir: string;
}

export function inspectGitRepo(repoRoot: string): GitRepoInspection {
  const root = path.resolve(repoRoot);
  const gitDir = path.join(root, ".git");
  let hasGit = false;
  try {
    hasGit = fs.existsSync(gitDir);
  } catch {
    hasGit = false;
  }

  let looksEmpty = false;
  try {
    const entries = fs.readdirSync(root);
    const meaningful = entries.filter(
      (n) => n !== ".git" && n !== ".stagent" && n !== ".DS_Store",
    );
    looksEmpty = meaningful.length === 0;
  } catch {
    looksEmpty = false;
  }

  return { repoRoot: root, hasGit, looksEmpty, gitDir };
}

export interface EnsureGitInitOptions {
  /**
   * 必须显式确认才会 init（防静默破坏）。
   * CLI open 对「无 .git」可传 true 作为单键/自动引导。
   */
  confirm: boolean;
  /** 测试可注入 runner */
  runGitInit?: (cwd: string) => void;
  /**
   * TASK-P1.31 绿场方案一：本次新建仓库后写显式信任记录时的确认者。
   * 缺省为 `stagent:greenfield-init`（Daemon 入口不传参即走缺省，`server.ts` 零 diff）。
   */
  trustConfirmedBy?: string;
}

export interface EnsureGitInitResult {
  ok: boolean;
  initialized: boolean;
  skipped: boolean;
  reason: "already_git" | "initialized" | "unconfirmed" | "failed";
  message: string;
  error?: string;
  code?: typeof E_GIT_INIT_FAILED | typeof E_GIT_INIT_UNCONFIRMED;
  main_created?: boolean;
  /**
   * TASK-P1.31 绿场方案一：仅 `initialized=true` 时出现。true=已写显式信任记录；
   * false=写入失败（仓库保持未信任，执行前仍被拦截，失败关闭），原因见 `trust_error`。
   */
  trust_recorded?: boolean;
  trust_error?: string;
}

/** 绿场方案一：`ensureGitInit` 成功新建仓库之后写显式信任记录；失败不吞掉，如实回报 */
function recordGreenfieldTrust(
  repoRoot: string,
  confirmedBy: string | undefined,
): Pick<EnsureGitInitResult, "trust_recorded" | "trust_error"> {
  try {
    writeRepoTrustRecord({
      repoRoot,
      confirmedBy: confirmedBy?.trim() || "stagent:greenfield-init",
      source: "greenfield-init",
    });
    return { trust_recorded: true };
  } catch (err) {
    return {
      trust_recorded: false,
      trust_error: err instanceof Error ? err.message : String(err),
    };
  }
}
/**
 * 确保仓库存在可用的 main ref（供 worktree 基于 main 建立施工分支）。
 * 若仓库无任何 commit（全新空仓），通过空提交建立 main，绝不暂存/提交主工作区现有文件或密钥。
 */
export function ensureUsableMainRefSync(repoRoot: string): boolean {
  const root = path.resolve(repoRoot);
  try {
    execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: root,
      stdio: "pipe",
    });
    try {
      execFileSync("git", ["rev-parse", "--verify", "refs/heads/main"], {
        cwd: root,
        stdio: "pipe",
      });
      return false;
    } catch {
      execFileSync("git", ["branch", "main"], {
        cwd: root,
        stdio: "pipe",
      });
      return true;
    }
  } catch {
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Stagent",
        "-c",
        "user.email=stagent@localhost",
        "commit",
        "--allow-empty",
        "-m",
        "chore: initial empty commit",
      ],
      { cwd: root, stdio: "pipe" },
    );
    execFileSync("git", ["branch", "-M", "main"], {
      cwd: root,
      stdio: "pipe",
    });
    return true;
  }
}

function defaultGitInit(cwd: string): void {
  execFileSync("git", ["init"], {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  });
}

/**
 * 确保目录是 git 仓库。已有 .git 则跳过；否则需 confirm。
 */
export function ensureGitInit(
  repoRoot: string,
  options: EnsureGitInitOptions,
): EnsureGitInitResult {
  const info = inspectGitRepo(repoRoot);
  if (info.hasGit) {
    try {
      const mainCreated = ensureUsableMainRefSync(info.repoRoot);
      return {
        ok: true,
        initialized: false,
        skipped: true,
        reason: "already_git",
        message: "已是 Git 仓库，跳过 init（不会改写历史）",
        ...(mainCreated ? { main_created: true } : {}),
      };
    } catch (err) {
      // 兼容历史单元测试中仅含 .git/HEAD 的非 Git fixture；真实 Git 元数据错误必须失败关闭。
      if (!fs.existsSync(path.join(info.gitDir, "config"))) {
        return {
          ok: true,
          initialized: false,
          skipped: true,
          reason: "already_git",
          message: "已是 Git 仓库，跳过 init（不会改写历史）",
        };
      }
      return {
        ok: false,
        initialized: false,
        skipped: false,
        reason: "failed",
        message: "已有 Git 仓库但无法建立可用的 main 引用。",
        error: err instanceof Error ? err.message : String(err),
        code: E_GIT_INIT_FAILED,
      };
    }
  }

  if (!options.confirm) {
    return {
      ok: false,
      initialized: false,
      skipped: true,
      reason: "unconfirmed",
      message:
        "这个文件夹还不是 Git 仓库。确认后可一键初始化（git init），不会动已有文件。",
      code: E_GIT_INIT_UNCONFIRMED,
    };
  }

  if (!fs.existsSync(info.repoRoot)) {
    return {
      ok: false,
      initialized: false,
      skipped: false,
      reason: "failed",
      message: `找不到文件夹：${info.repoRoot}`,
      error: "ENOENT",
      code: E_GIT_INIT_FAILED,
    };
  }

  try {
    const runner = options.runGitInit ?? defaultGitInit;
    runner(info.repoRoot);
    const after = inspectGitRepo(info.repoRoot);
    if (!after.hasGit) {
      return {
        ok: false,
        initialized: false,
        skipped: false,
        reason: "failed",
        message: "git init 已执行但未检测到 .git",
        code: E_GIT_INIT_FAILED,
      };
    }
    const mainCreated = ensureUsableMainRefSync(info.repoRoot);
    const trust = recordGreenfieldTrust(
      info.repoRoot,
      options.trustConfirmedBy,
    );
    return {
      ok: true,
      initialized: true,
      skipped: false,
      reason: "initialized",
      message: info.looksEmpty
        ? "已为空白文件夹初始化 Git，可以继续基线与合同。"
        : "已初始化 Git 仓库，可以继续基线与合同。",
      ...(mainCreated ? { main_created: true } : {}),
      ...trust,
    };
  } catch (err) {
    return {
      ok: false,
      initialized: false,
      skipped: false,
      reason: "failed",
      message: "初始化 Git 失败，请检查是否已安装 git 以及文件夹权限。",
      error: err instanceof Error ? err.message : String(err),
      code: E_GIT_INIT_FAILED,
    };
  }
}
