/**
 * TASK-P1.85：测试质量共享检测（纯函数、零 I/O）。
 *
 * - 断言计数 / skip·only 识别：自 `daemon/guard/test-integrity.ts` 抽出，行为不变；
 * - 「空命令集」判定：自 `daemon/graph/illumination-verifier.ts` 抽出，行为不变；
 * - 占位命令判定 `isPlaceholderCommand`（v0.1 只覆盖 npm / node / shell 三类）；
 * - 验收质量预审 `evaluateAcceptanceQuality`：方案签署（密封）**前**的检查，
 *   与施工后红队质询（supervisor §4.5）区分。
 *
 * 映射口径（P1.85 拍板）：
 * - `stagent check …` 系列（baseline-gate / obligations / test-integrity / knowledge）
 *   不算验收映射；
 * - `obligation-tests` 与项目自有命令按占位规则判定；
 * - 「已声明手动确认」取 withSystemScope 注入前的 `manual_only` 原值，由调用方传入；
 *   `null` 表示调用方无从得知（确认谓词侧），此时只在能独立证明 weak 时才判 weak。
 */

export type TestQualityLang = "ts" | "js" | "tsx" | "jsx" | "py" | "go" | "rs";

export const ASSERTION_PATTERNS: Record<string, RegExp[]> = {
  ts: [/\bexpect\s*\(/g, /\bassert\s*\(/g, /\bassert\.\w+\s*\(/g],
  js: [/\bexpect\s*\(/g, /\bassert\s*\(/g, /\bassert\.\w+\s*\(/g],
  tsx: [/\bexpect\s*\(/g, /\bassert\s*\(/g],
  jsx: [/\bexpect\s*\(/g, /\bassert\s*\(/g],
  py: [/\bassert\b/g, /\bself\.assert\w+\s*\(/g, /\bpytest\.raises\s*\(/g],
  go: [/\b(?:assert|require|assertEq)\w*\s*\(/g, /\bt\.(?:Fatal|Error|Fail)/g],
  rs: [/\bassert(?:_eq|_ne|_lt|_gt)?!\s*\(/g],
};

export const WEAKEN_INSERT_PATTERNS: RegExp[] = [
  /\bit\.only\s*\(/g,
  /\btest\.only\s*\(/g,
  /\bdescribe\.only\s*\(/g,
  /\bfit\s*\(/g,
  /\bfdescribe\s*\(/g,
  /\bit\.skip\s*\(/g,
  /\btest\.skip\s*\(/g,
  /\bdescribe\.skip\s*\(/g,
  /\bxit\s*\(/g,
  /\bxdescribe\s*\(/g,
  /\bxtest\s*\(/g,
  /@pytest\.mark\.skip(?:if)?\b/g,
  /\bpytest\.skip\s*\(/g,
  /\bt\.Skip\s*\(/g,
];

export function countMatches(text: string, patterns: RegExp[]): number {
  let total = 0;
  for (const pattern of patterns) {
    const flags = pattern.flags.includes("g")
      ? pattern.flags
      : `${pattern.flags}g`;
    const re = new RegExp(pattern.source, flags);
    const hits = text.match(re);
    total += hits?.length ?? 0;
  }
  return total;
}

export function collectInsertHits(text: string): string[] {
  const hits: string[] = [];
  for (const pattern of WEAKEN_INSERT_PATTERNS) {
    const flags = pattern.flags.includes("g")
      ? pattern.flags
      : `${pattern.flags}g`;
    const re = new RegExp(pattern.source, flags);
    const found = text.match(re);
    if (found && found.length > 0) {
      hits.push(...found);
    }
  }
  return hits;
}

/** 断言计数：按语言选规则，未知语言回退 ts（与 detectTestWeakening 同口径）。 */
export function countAssertions(text: string, lang: string): number {
  const key = lang in ASSERTION_PATTERNS ? lang : "ts";
  const patterns = ASSERTION_PATTERNS[key] ?? ASSERTION_PATTERNS["ts"]!;
  return countMatches(text, patterns);
}

/** 空命令集：一条命令都没有。 */
export function isEmptyCommandSet(commands: readonly unknown[]): boolean {
  return commands.length === 0;
}

/** 命令形状（与 VerificationCommand 的 executable / args 子集同构）。 */
export interface CommandShape {
  alias?: string;
  executable: string;
  args: readonly string[];
}

/** `stagent check …` 系列：系统检查，不算验收映射。 */
export function isStagentCheckCommand(cmd: CommandShape): boolean {
  return baseName(cmd.executable) === "stagent" && cmd.args[0] === "check";
}

const MAX_SCRIPT_DEPTH = 4;

function baseName(executable: string): string {
  const trimmed = executable.trim();
  const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
}

/** 极简 shell 分词：支持单双引号与反斜杠；按未加引号的 && / || / ; 切段。 */
function splitShellSegments(script: string): string[][] {
  const segments: string[][] = [];
  let tokens: string[] = [];
  let cur = "";
  let has = false;
  let quote: '"' | "'" | null = null;
  const pushToken = (): void => {
    if (has) tokens.push(cur);
    cur = "";
    has = false;
  };
  const pushSegment = (): void => {
    pushToken();
    segments.push(tokens);
    tokens = [];
  };
  for (let i = 0; i < script.length; i++) {
    const ch = script[i]!;
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === "\\" && quote === '"' && i + 1 < script.length) {
        cur += script[++i]!;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
      continue;
    }
    if (ch === "\\" && i + 1 < script.length) {
      cur += script[++i]!;
      has = true;
      continue;
    }
    if (/\s/.test(ch)) {
      pushToken();
      continue;
    }
    const two = script.slice(i, i + 2);
    if (two === "&&" || two === "||") {
      pushSegment();
      i++;
      continue;
    }
    if (ch === ";") {
      pushSegment();
      continue;
    }
    cur += ch;
    has = true;
  }
  pushSegment();
  return segments;
}

/** node -e 代码体是否只有无副作用的日志 / 正常退出语句。 */
function splitNodeStatements(code: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let quote: "'" | '"' | null = null;
  let escaped = false;

  // 只在字符串之外按分号切分；日志文案中的分号不是语句边界。
  for (let i = 0; i < code.length; i++) {
    const ch = code[i]!;
    if (quote !== null) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === ";") {
      statements.push(code.slice(start, i));
      start = i + 1;
    }
  }
  statements.push(code.slice(start));
  return statements;
}

/** node -e 代码体是否只有无副作用的日志 / 正常退出语句。 */
function isNoopNodeCode(code: string): boolean {
  const statements = splitNodeStatements(code)
    .map((statement) => statement.replace(/\s+/g, ""))
    .filter((statement) => statement.length > 0);
  if (statements.length === 0) return true;

  // 有意只接受不含嵌套括号的简单日志实参；复杂表达式按真实命令处理，
  // 避免用宽泛正则把日志之后的断言或其他执行逻辑吞掉。
  return statements.every(
    (statement) =>
      /^console\.(?:log|info|warn|error)\([^()]*\)$/.test(statement) ||
      statement === "process.exit(0)" ||
      statement === "process.exit()" ||
      statement === "process.exitCode=0",
  );
}

/** npm 子命令 → 被调脚本名；不是跑脚本的形态返回 null。 */
function npmScriptName(args: readonly string[]): string | null {
  const [sub, name] = args;
  if (sub === "test" || sub === "t" || sub === "tst") return "test";
  if (sub === "run" || sub === "run-script" || sub === "rum" || sub === "urn") {
    return typeof name === "string" && name.length > 0 ? name : null;
  }
  return null;
}

type Verdict = "placeholder" | "real";

function judgeTokens(
  tokens: readonly string[],
  scripts: Readonly<Record<string, string>> | undefined,
  depth: number,
): Verdict {
  if (tokens.length === 0) return "placeholder";
  const exe = baseName(tokens[0]!);
  const args = tokens.slice(1);
  switch (exe) {
    case "echo":
    case "true":
    case ":":
    case "exit":
      return "placeholder";
    case "node": {
      const flag = args[0];
      if (
        flag === "-e" ||
        flag === "--eval" ||
        flag === "-p" ||
        flag === "--print"
      ) {
        return isNoopNodeCode(args[1] ?? "") ? "placeholder" : "real";
      }
      return "real";
    }
    case "sh":
    case "bash":
    case "zsh":
      if (args[0] === "-c" && typeof args[1] === "string") {
        return judgeScript(args[1], scripts, depth + 1);
      }
      return "real";
    case "npm": {
      const name = npmScriptName(args);
      if (name === null) return "real";
      // 确认谓词侧拿不到脚本正文：无法证明是占位，按「非占位」处理（只信拒方向）。
      if (scripts === undefined) return "real";
      const body = scripts[name];
      if (typeof body !== "string") return "placeholder";
      return judgeScript(body, scripts, depth + 1);
    }
    default:
      return "real";
  }
}

function judgeScript(
  script: string,
  scripts: Readonly<Record<string, string>> | undefined,
  depth: number,
): Verdict {
  if (depth > MAX_SCRIPT_DEPTH) return "real";
  const segments = splitShellSegments(script);
  for (const seg of segments) {
    if (judgeTokens(seg, scripts, depth) === "real") return "real";
  }
  return "placeholder";
}

/**
 * 占位命令判定：纯 `echo` / `true` / `exit N` / `node -e "process.exit(0)"` 一类无断言命令；
 * `npm test` / `npm run <x>` 按传入的 `scripts[x]` 正文判定（含 npm 默认
 * `echo "Error: no test specified" && exit 1`）。`scripts` 缺省时 npm 脚本按非占位处理。
 */
export function isPlaceholderCommand(
  cmd: CommandShape,
  scripts?: Readonly<Record<string, string>>,
): boolean {
  return (
    judgeTokens([cmd.executable, ...cmd.args], scripts, 0) === "placeholder"
  );
}

export interface AcceptanceQualityItem {
  id: string;
  text: string;
  check?: string;
}

export interface AcceptanceQualityGrade {
  ok: boolean;
  weak: { id: string; reason: string }[];
}

export interface AcceptanceQualityInput {
  acceptance: ReadonlyArray<Partial<AcceptanceQualityItem>> | null | undefined;
  commands: readonly CommandShape[];
  /** withSystemScope 注入前的 manual_only 原值；null = 调用方无从得知。 */
  manualOnly: boolean | null;
  /** package.json scripts 正文（Daemon 读后传入）；缺省则 npm 脚本按非占位处理。 */
  scripts?: Readonly<Record<string, string>>;
}

export const WEAK_REASON_NO_MAPPING =
  "没有可运行的验证命令，也没有声明手动确认" as const;
export const WEAK_REASON_PLACEHOLDER_ONLY =
  "能对上的验证命令都是占位命令，跑了也证明不了做完" as const;

/**
 * v0.1 映射规则：每条验收须映射到「至少一条非占位验证命令」或「manual_only 原值为 true」
 * 之一；两者皆无即该条 weak。不按 `check` 分型。无合格验收条目时返回 ok（空验收由
 * `E_SCHEME_ACCEPTANCE_EMPTY` 负责）。
 */
export function evaluateAcceptanceQuality(
  input: AcceptanceQualityInput,
): AcceptanceQualityGrade {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const row of input.acceptance ?? []) {
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const text = typeof row.text === "string" ? row.text.trim() : "";
    if (!id || !text || seen.has(id)) continue;
    seen.add(id);
    items.push(id);
  }
  if (items.length === 0 || input.manualOnly === true) {
    return { ok: true, weak: [] };
  }
  const mapping = input.commands.filter((c) => !isStagentCheckCommand(c));
  if (isEmptyCommandSet(mapping)) {
    // 拿不到 manual_only 原值时，空映射可能来自手动确认：无法独立证明 weak。
    if (input.manualOnly === null) return { ok: true, weak: [] };
    return {
      ok: false,
      weak: items.map((id) => ({ id, reason: WEAK_REASON_NO_MAPPING })),
    };
  }
  if (mapping.some((c) => !isPlaceholderCommand(c, input.scripts))) {
    return { ok: true, weak: [] };
  }
  return {
    ok: false,
    weak: items.map((id) => ({ id, reason: WEAK_REASON_PLACEHOLDER_ONLY })),
  };
}
