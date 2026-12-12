/**
 * Shared verification quality primitives used by pre-seal acceptance review and runtime guards.
 * Pure functions only: no filesystem, process execution, or policy side effects.
 */
export type VerificationTestLanguage = "ts" | "js" | "tsx" | "jsx" | "py" | "go" | "rs";
const ASSERTION_PATTERNS: Record<VerificationTestLanguage, RegExp[]> = {
  ts: [/\bexpect\s*\(/g, /\bassert\s*\(/g, /\bassert\.\w+\s*\(/g],
  js: [/\bexpect\s*\(/g, /\bassert\s*\(/g, /\bassert\.\w+\s*\(/g],
  tsx: [/\bexpect\s*\(/g, /\bassert\s*\(/g],
  jsx: [/\bexpect\s*\(/g, /\bassert\s*\(/g],
  py: [/\bassert\b/g, /\bself\.assert\w+\s*\(/g, /\bpytest\.raises\s*\(/g],
  go: [/\b(?:assert|require|assertEq)\w*\s*\(/g, /\bt\.(?:Fatal|Error|Fail)/g],
  rs: [/\bassert(?:_eq|_ne|_lt|_gt)?!\s*\(/g],
};
function countMatches(text: string, patterns: RegExp[]): number {
  let total = 0;
  for (const pattern of patterns) {
    const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
    total += text.match(new RegExp(pattern.source, flags))?.length ?? 0;
  }
  return total;
}
export function countTestAssertions(text: string, language: VerificationTestLanguage): number {
  const key = language in ASSERTION_PATTERNS ? language : "ts";
  return countMatches(text, ASSERTION_PATTERNS[key]);
}
export function hasVerificationDeclarations(commands: readonly unknown[]): boolean {
  return commands.length > 0;
}
export interface AcceptanceQualityItem { id: string; text: string; check: "auto" | "playtest" | "both"; }
export interface AcceptanceQualityCommand { executable: string; args: readonly string[]; acceptance_ids?: readonly string[]; }
export interface AcceptanceQualityManual { acceptance_ids?: readonly string[]; }
export interface AcceptanceQualityIssue {
  acceptance_id: string | null;
  code: "UNMAPPED_AUTO_ACCEPTANCE" | "UNMAPPED_MANUAL_ACCEPTANCE" | "PLACEHOLDER_COMMAND";
  message: string;
}
export interface AcceptanceQualityResult { ok: boolean; issues: AcceptanceQualityIssue[]; }
export function isPlaceholderVerificationCommand(command: { executable: string; args: readonly string[] }): boolean {
  const executable = command.executable.trim().toLowerCase().replace(/\\/g, "/").split("/").pop() ?? "";
  if (["echo", "printf", "exit", "true", ":"].includes(executable)) return true;
  const joined = command.args.join(" ").trim().toLowerCase();
  return /^(?:echo(?:\s|$)|printf(?:\s|$)|exit(?:\s+0)?$|true$|:)$/.test(joined) ||
    /^(?:-c\s+)?(?:echo(?:\s|$)|printf(?:\s|$)|exit\s+0$|true$|:)$/s.test(joined);
}
/** Stable acceptance-id mapping; generic green commands do not imply requirement coverage. */
export function evaluateAcceptanceQuality(input: {
  acceptance: readonly AcceptanceQualityItem[];
  commands: readonly AcceptanceQualityCommand[];
  manualConfirmation?: AcceptanceQualityManual | null;
}): AcceptanceQualityResult {
  const issues: AcceptanceQualityIssue[] = [];
  for (const command of input.commands) {
    if (isPlaceholderVerificationCommand(command)) issues.push({
      acceptance_id: null, code: "PLACEHOLDER_COMMAND",
      message: `验证命令 ${command.executable} ${command.args.join(" ")} 是无效占位，不能作为验收证据`,
    });
  }
  const manualIds = new Set(input.manualConfirmation?.acceptance_ids ?? []);
  for (const item of input.acceptance) {
    const hasCommand = input.commands.some((command) =>
      !isPlaceholderVerificationCommand(command) && (command.acceptance_ids ?? []).includes(item.id));
    const hasManual = manualIds.has(item.id);
    if ((item.check === "auto" || item.check === "both") && !hasCommand) issues.push({
      acceptance_id: item.id, code: "UNMAPPED_AUTO_ACCEPTANCE",
      message: `验收项「${item.text}」没有绑定可执行验证命令`,
    });
    if ((item.check === "playtest" || item.check === "both") && !hasManual) issues.push({
      acceptance_id: item.id, code: "UNMAPPED_MANUAL_ACCEPTANCE",
      message: `验收项「${item.text}」没有绑定人工试玩确认`,
    });
  }
  return { ok: issues.length === 0, issues };
}
