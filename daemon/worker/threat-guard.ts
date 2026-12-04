import fs from "node:fs";
import path from "node:path";

/**
 * TASK-W.4：执行前威胁守卫（G-01 / G-20）。
 *
 * 在**任何子进程创建之前**校验：
 * 1. 仓库信任（P1.31 三级：仅主仓库根显式信任记录达 TRUSTED，`.git` 存在不再等同信任）；
 * 2. 特权/系统管理命令（sudo/chown/mount/insmod…）；
 * 3. 访问 Worktree 之外的主机路径（绝对路径、`~`、`..` 逃逸）；
 * 4. 无法限制子进程的命令（nohup/setsid/daemon/tmux…）。
 *
 * 任一命中抛 `E_UNSAFE_EXECUTION`，调用方（orchestrator）据此跳过 gateway，
 * 因此不会产生任何子进程。
 */

export const E_UNSAFE_EXECUTION = "E_UNSAFE_EXECUTION";

export type ThreatCategory =
  | "UNTRUSTED_REPO"
  | "PRIVILEGED_COMMAND"
  | "HOST_PATH_ACCESS"
  | "UNBOUNDED_SUBPROCESS";

export interface ThreatAssessment {
  allowed: boolean;
  category?: ThreatCategory;
  reason: string;
}

export class ThreatGuardError extends Error {
  readonly code = E_UNSAFE_EXECUTION;
  readonly category: ThreatCategory;

  constructor(category: ThreatCategory, reason: string) {
    super(`[${E_UNSAFE_EXECUTION}] ${reason}`);
    this.name = "ThreatGuardError";
    this.category = category;
  }
}

/** 特权 / 系统管理命令：直接拒绝 */
const PRIVILEGED = new Set([
  "sudo",
  "su",
  "doas",
  "chown",
  "chgrp",
  "insmod",
  "rmmod",
  "modprobe",
  "mount",
  "umount",
  "systemctl",
  "launchctl",
  "diskutil",
  "dd",
  "mkfs",
  "iptables",
  "pfctl",
  "nvram",
  "shutdown",
  "reboot",
]);

/** 包装命令：真正的执行目标是后面的命令词 */
const WRAPPERS = new Set([
  "env",
  "xargs",
  "nice",
  "timeout",
  "caffeinate",
  "command",
]);

/** shell 的 -c 参数：后面第一个词同样要过特权检查 */
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);

/** 无法限制子进程（自守护/脱离会话）的命令 */
const UNBOUNDED = new Set([
  "nohup",
  "setsid",
  "daemon",
  "daemonize",
  "screen",
  "tmux",
  "systemd-run",
  "start",
  "at",
  "batch",
]);

function isWithin(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * TASK-P1.31（P131-P1）：仓库信任三级。
 *
 * - `UNKNOWN`：目录不是 Git 仓库，也没有有效的显式信任记录；
 * - `REVIEW_REQUIRED`：是 Git 仓库（`.git` 目录或 worktree 指针存在），但没有有效的显式信任记录——
 *   `.git` 存在**不再**等同信任，只把 `UNKNOWN` 提升为待审查；
 * - `TRUSTED`：主仓库根下有显式信任记录（`stagent trust` 或绿场初始化写入）。
 *
 * 判定一律锚定**主仓库根**：任务 Worktree 的 `.git` 是指针文件，经 `gitdir` / `commondir`
 * 解析回主仓库根后再读信任记录，因此任务 Worktree 不会因 `.git` 指针恒判已信任。
 */
export type RepoTrustLevel = "UNKNOWN" | "REVIEW_REQUIRED" | "TRUSTED";

export const REPO_TRUST_RECORD_VERSION = 1 as const;

/** 显式信任记录（写在主仓库根 `.stagent/trust.json`） */
export interface RepoTrustRecord {
  version: typeof REPO_TRUST_RECORD_VERSION;
  trusted: true;
  level: "TRUSTED";
  /** 主仓库根的规范化绝对路径；与当前判定根不一致即视为无效（防随仓库拷入的信任文件） */
  repo_root: string;
  confirmed_at: string;
  confirmed_by: string;
  /** 记录来源：手动 `stagent trust` 或 Stagent 绿场初始化 */
  source: "cli:stagent-trust" | "greenfield-init";
}

export interface RepoTrustResolution {
  level: RepoTrustLevel;
  /** 解析后的主仓库根（Worktree 已解析回主仓库） */
  repoRoot: string;
  /** 实际读取的信任记录路径 */
  markerPath: string;
  /** 非 TRUSTED 时的白话原因 */
  reason: string;
}

/** 信任记录文件位置：主仓库根下 `.stagent/trust.json` */
export function trustMarkerPath(repoRoot: string): string {
  return path.join(repoRoot, ".stagent", "trust.json");
}

function realpathOr(p: string): string {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
}

/**
 * 把任意路径（主仓库根或任务 Worktree）解析为主仓库根；纯文件读取，不产生子进程。
 * 解析失败时返回规范化的输入路径本身。
 */
export function resolveMainRepoRoot(repoOrWorktreeRoot: string): string {
  const root = realpathOr(repoOrWorktreeRoot);
  const dotGit = path.join(root, ".git");
  let stat: fs.Stats;
  try {
    stat = fs.statSync(dotGit);
  } catch {
    return root;
  }
  if (stat.isDirectory()) return root;
  // Worktree：`.git` 为指针文件 `gitdir: <主仓库>/.git/worktrees/<name>`
  try {
    const pointer = fs.readFileSync(dotGit, "utf-8");
    const m = /^gitdir:\s*(.+)\s*$/m.exec(pointer);
    if (!m) return root;
    const gitDir = path.resolve(root, (m[1] as string).trim());
    let commonDir = gitDir;
    try {
      const rel = fs
        .readFileSync(path.join(gitDir, "commondir"), "utf-8")
        .trim();
      if (rel) commonDir = path.resolve(gitDir, rel);
    } catch {
      // 无 commondir：按 <主仓库>/.git/worktrees/<name> 约定回退两级
      const parent = path.dirname(gitDir);
      if (path.basename(parent) === "worktrees")
        commonDir = path.dirname(parent);
    }
    if (path.basename(commonDir) !== ".git") return root;
    return realpathOr(path.dirname(commonDir));
  } catch {
    return root;
  }
}

function readTrustRecord(markerPath: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(markerPath, "utf-8")) as unknown;
  } catch {
    return undefined;
  }
}

function isValidTrustRecord(
  raw: unknown,
  repoRoot: string,
): raw is RepoTrustRecord {
  if (raw === null || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  if (r["trusted"] !== true || r["level"] !== "TRUSTED") return false;
  if (typeof r["confirmed_at"] !== "string" || !r["confirmed_at"]) return false;
  if (Number.isNaN(Date.parse(r["confirmed_at"] as string))) return false;
  if (
    typeof r["confirmed_by"] !== "string" ||
    !(r["confirmed_by"] as string).trim()
  ) {
    return false;
  }
  if (typeof r["repo_root"] !== "string") return false;
  return realpathOr(r["repo_root"] as string) === repoRoot;
}

/** 三级信任判定（P131-P1）；纯文件读取，不产生子进程 */
export function resolveRepoTrust(
  repoOrWorktreeRoot: string,
): RepoTrustResolution {
  const repoRoot = resolveMainRepoRoot(repoOrWorktreeRoot);
  const markerPath = trustMarkerPath(repoRoot);
  const raw = readTrustRecord(markerPath);
  if (raw !== undefined && isValidTrustRecord(raw, repoRoot)) {
    return { level: "TRUSTED", repoRoot, markerPath, reason: "" };
  }
  const hasGit = fs.existsSync(path.join(repoRoot, ".git"));
  const invalidRecord = raw !== undefined;
  if (hasGit) {
    return {
      level: "REVIEW_REQUIRED",
      repoRoot,
      markerPath,
      reason: invalidRecord
        ? "这个仓库的信任记录无效（缺字段或不属于当前目录），需要重新确认信任：在仓库目录运行 `stagent trust`"
        : "这个仓库还没确认信任：确认代码来源可靠后，在仓库目录运行 `stagent trust` 再执行验证命令",
    };
  }
  return {
    level: "UNKNOWN",
    repoRoot,
    markerPath,
    reason: "这个目录不是可识别的 Git 仓库，也没有信任记录，不能执行验证命令",
  };
}

/** 布尔签名保留：仅 `TRUSTED` 返回 true（`.git` 存在不再等同信任） */
export function isRepoTrusted(repoRoot: string): boolean {
  return resolveRepoTrust(repoRoot).level === "TRUSTED";
}

/**
 * 写显式信任记录（`stagent trust` 与绿场初始化共用）。只写主仓库根 `.stagent/trust.json`。
 */
export function writeRepoTrustRecord(params: {
  repoRoot: string;
  confirmedBy: string;
  source: RepoTrustRecord["source"];
  now?: Date;
}): RepoTrustRecord {
  const repoRoot = resolveMainRepoRoot(params.repoRoot);
  const confirmedBy = params.confirmedBy.trim();
  if (!confirmedBy) throw new Error("信任确认者不能为空");
  const record: RepoTrustRecord = {
    version: REPO_TRUST_RECORD_VERSION,
    trusted: true,
    level: "TRUSTED",
    repo_root: repoRoot,
    confirmed_at: (params.now ?? new Date()).toISOString(),
    confirmed_by: confirmedBy,
    source: params.source,
  };
  const marker = trustMarkerPath(repoRoot);
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  const tmp = `${marker}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, {
    mode: 0o600,
  });
  fs.renameSync(tmp, marker);
  ensureTrustRecordExcluded(repoRoot);
  return record;
}

/**
 * P131-P1（P-428 修卡）：信任记录写入后把 `.stagent/` 幂等登记进主仓库 `.git/info/exclude`，
 * 使 `.stagent/trust.json` 不出现在 `git status`、不被 `git add -A` 提交。
 * 与 `worktree-manager.ts` 的 `ensureStagentExcluded` 同口径（同一判定与同一追加内容），
 * 不改受跟踪的 `.gitignore`；`.git/info` 不存在时（非标准仓库）静默跳过，不影响信任判定。
 */
export function ensureTrustRecordExcluded(repoRoot: string): void {
  const excludePath = path.join(repoRoot, ".git", "info", "exclude");
  if (!fs.existsSync(path.dirname(excludePath))) return;
  const content = fs.existsSync(excludePath)
    ? fs.readFileSync(excludePath, "utf-8")
    : "";
  if (!content.includes(".stagent")) {
    fs.appendFileSync(excludePath, "\n# Stagent runtime\n.stagent/\n", "utf-8");
  }
}

function normalizeExecutable(executable: string): string {
  const base = executable.split(/[\\/]/).pop() ?? executable;
  return base.toLowerCase().replace(/\.(exe|cmd|bat)$/, "");
}

function shellScriptIndex(args: readonly string[]): number {
  for (let i = 0; i < args.length; i += 1) {
    // -c / -lc / -ec 等合并短选项
    if (/^-[A-Za-z]*c[A-Za-z]*$/.test(args[i] as string)) return i + 1;
  }
  return -1;
}

/** 按 ; && || | 拆分，并跳过脚本开头的 VAR=value 赋值 */
function splitShellSegments(script: string): string[][] {
  const withoutAssignments = script.replace(
    /^(\s*[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|[^\s;|&]+)\s*)+/,
    "",
  );
  return withoutAssignments
    .split(/(?:;|&&|\|\||\|)/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .map((segment) => segment.split(/\s+/));
}

/** 包装器自身需要吞掉值的选项 */
const OPTION_VALUE_FLAGS: Record<string, Set<string>> = {
  timeout: new Set(["-s", "--signal", "-k", "--kill-after"]),
  env: new Set(["-u", "--unset", "-C", "--chdir"]),
  nice: new Set(["-n", "--adjustment"]),
  xargs: new Set(["-I", "-n", "-P", "-L", "-s"]),
};

/**
 * 取包装命令/shell -c 后面的真实命令词。
 * 支持 env/xargs/nice/timeout/caffeinate/command 的常见选项形态；
 * shell 的 `-c`/`-lc`/`-ec` 会拆段并逐段检查，脚本内包装命令继续展开。
 */
function effectiveExecutables(
  executable: string,
  args: readonly string[],
  depth = 0,
): string[] {
  if (depth > 6) return [];
  const names: string[] = [];
  const current = normalizeExecutable(executable);
  names.push(current);

  if (SHELLS.has(current)) {
    const scriptIndex = shellScriptIndex(args);
    if (scriptIndex >= 0) {
      const script = args[scriptIndex] ?? "";
      for (const tokens of splitShellSegments(script)) {
        const [inner, ...rest] = tokens;
        if (!inner) continue;
        names.push(...effectiveExecutables(inner, rest, depth + 1));
      }
    }
    return names;
  }

  if (!WRAPPERS.has(current)) {
    // npx/bunx 后面的包名同样按可执行命令检查
    if (current === "npx" || current === "bunx") {
      const pkg = args.find((arg) => !arg.startsWith("-"));
      if (pkg) names.push(normalizeExecutable(pkg));
    }
    return names;
  }

  let index = 0;
  const valueFlags = OPTION_VALUE_FLAGS[current] ?? new Set<string>();
  while (index < args.length && args[index]?.startsWith("-")) {
    const flag = args[index] as string;
    index += valueFlags.has(flag) ? 2 : 1;
  }
  if (current === "timeout") {
    // timeout 的第一个位置参数是时长，之后才是命令
    index += 1;
  }
  if (current === "env") {
    while (index < args.length && (args[index] as string).includes("=")) {
      index += 1;
    }
  }
  const next = args[index];
  if (next) {
    names.push(...effectiveExecutables(next, args.slice(index + 1), depth + 1));
  }
  return names;
}

function isExistingOrFileLikePath(arg: string): boolean {
  if (!arg.startsWith("/")) return false;
  if (fs.existsSync(arg)) return true;
  const segments = arg.split("/").filter(Boolean);
  return segments.length >= 2 || arg.endsWith("/");
}

/**
 * 纯函数评估：不触碰子进程，可在执行前安全调用。
 * `repoTrusted` 由调用方用 `isRepoTrusted` 计算，便于测试与审计。
 */
export function assessCommandThreat(params: {
  executable: string;
  args: readonly string[];
  worktreeRoot: string;
  repoTrusted: boolean;
}): ThreatAssessment {
  if (!params.repoTrusted) {
    return {
      allowed: false,
      category: "UNTRUSTED_REPO",
      reason:
        "仓库还没确认信任（UNTRUSTED_REPO）：确认代码来源可靠后，在仓库目录运行 `stagent trust`，再允许执行验证命令",
    };
  }

  const names = effectiveExecutables(params.executable, params.args);
  const viaLauncher = names[0] === "npx" || names[0] === "bunx";
  for (const name of names) {
    if (PRIVILEGED.has(name) || (viaLauncher && name === "chmod")) {
      return {
        allowed: false,
        category: "PRIVILEGED_COMMAND",
        reason: `特权/系统管理命令被拒绝：${name} 不允许在合同执行中运行`,
      };
    }
    if (UNBOUNDED.has(name)) {
      return {
        allowed: false,
        category: "UNBOUNDED_SUBPROCESS",
        reason: `无法可靠回收子进程的命令被拒绝：${name} 会脱离受控进程树`,
      };
    }
  }

  const root = path.resolve(params.worktreeRoot);
  const hostPath = (candidate: string): ThreatAssessment | null => {
    const target = path.resolve(root, candidate);
    if (!isWithin(root, target)) {
      return {
        allowed: false,
        category: "HOST_PATH_ACCESS",
        reason: `命令参数试图访问 Worktree 之外的主机路径：${candidate}`,
      };
    }
    return null;
  };

  // chmod 只在目标位于 Worktree 外时拒绝（Worktree 内改权限是合法的）
  if (normalizeExecutable(params.executable) === "chmod") {
    const positional = params.args.filter((a) => !a.startsWith("-"));
    const modeLike = /^([0-7]{3,4}|[ugoa]*[+=,-][rwxXst]*)$/;
    const targets = positional.filter(
      (arg, index) => index > 0 || !modeLike.test(arg),
    );
    for (const target of targets) {
      const violation = hostPath(target);
      if (violation) return violation;
    }
    return { allowed: true, reason: "ok" };
  }

  for (let index = 0; index < params.args.length; index += 1) {
    const rawArg = params.args[index] as string;
    // vitest -t / --grep 后紧跟的是测试名模式，不是路径
    if (rawArg === "-t" || rawArg === "--grep") {
      index += 1;
      continue;
    }
    // 选项值也可能带主机路径（--prefix=/tmp），先取出 = 之后的部分
    const arg = rawArg.includes("=")
      ? (rawArg.split("=").slice(1).join("=") ?? rawArg)
      : rawArg;
    if (arg.startsWith("-") && !rawArg.includes("=")) continue;
    if (
      arg.startsWith("~") ||
      arg.startsWith("\\\\") ||
      /^[A-Za-z]:\\/.test(arg)
    ) {
      const violation = hostPath(arg);
      if (violation) return violation;
    }
    if (isExistingOrFileLikePath(arg)) {
      const violation = hostPath(arg);
      if (violation) return violation;
    }
    if (arg.split(/[\\/]/).includes("..")) {
      const violation = hostPath(arg);
      if (violation) return violation;
    }
  }

  return { allowed: true, reason: "ok" };
}

export function assertCommandSafe(params: {
  executable: string;
  args: readonly string[];
  worktreeRoot: string;
  repoTrusted: boolean;
}): void {
  const assessment = assessCommandThreat(params);
  if (!assessment.allowed) {
    throw new ThreatGuardError(
      assessment.category ?? "PRIVILEGED_COMMAND",
      assessment.reason,
    );
  }
}
