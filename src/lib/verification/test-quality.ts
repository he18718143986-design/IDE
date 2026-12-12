import type { VerificationCommand } from "../contract.schema";

export type TestIntegrityLang = "ts" | "js" | "tsx" | "jsx" | "py" | "go" | "rs";

export const ASSERTION_PATTERNS: Record<TestIntegrityLang, RegExp[]> = {
  ts: [/\bexpect\s*\(/g, /\bassert\s*\(/g, /\bassert\.\w+\s*\(/g],
  js: [/\bexpect\s*\(/g, /\bassert\s*\(/g, /\bassert\.\w+\s*\(/g],
  tsx: [/\bexpect\s*\(/g, /\bassert\s*\(/g],
  jsx: [/\bexpect\s*\(/g, /\bassert\s*\(/g],
  py: [/\bassert\b/g, /\bself\.assert\w+\s*\(/g, /\bpytest\.raises\s*\(/g],
  go: [/\b(?:assert|require|assertEq)\w*\s*\(/g, /\bt\.(?:Fatal|Error|Fail)/g],
  rs: [/\bassert(?:_eq|_ne|_lt|_gt)?!\s*\(/g],
};

export const WEAKEN_INSERT_PATTERNS: RegExp[] = [
  /\bit\.only\s*\(/g, /\btest\.only\s*\(/g, /\bdescribe\.only\s*\(/g,
  /\bfit\s*\(/g, /\bfdescribe\s*\(/g, /\bit\.skip\s*\(/g,
  /\btest\.skip\s*\(/g, /\bdescribe\.skip\s*\(/g, /\bxit\s*\(/g,
  /\bxdescribe\s*\(/g, /\bxtest\s*\(/g, /@pytest\.mark\.skip(?:if)?\b/g,
  /\bpytest\.skip\s*\(/g, /\bt\.Skip\s*\(/g,
];

export function countMatches(text: string, patterns: RegExp[]): number {
  let total = 0;
  for (const pattern of patterns) {
    const flags = pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g";
    total += text.match(new RegExp(pattern.source, flags))?.length ?? 0;
  }
  return total;
}

export function collectInsertHits(text: string): string[] {
  const hits: string[] = [];
  for (const pattern of WEAKEN_INSERT_PATTERNS) {
    const flags = pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g";
    const found = text.match(new RegExp(pattern.source, flags));
    if (found?.length) hits.push(...found);
  }
  return hits;
}

export function isVerificationCommandSetEmpty(mode: string, commands: readonly unknown[]): boolean {
  return mode === "COMMAND" && commands.length === 0;
}

function isPlaceholderScriptBody(body: string): boolean {
  const normalized = body.trim().replace(/\s+/g, " ");
  if (!normalized) return true;
  if (/^echo(?:\s+[^;&|]*)?$/i.test(normalized)) return true;
  if (/^(?:true|exit\s+0)$/i.test(normalized)) return true;
  if (/^node\s+-e\s+['"]?process\.exit\(0\)['"]?$/i.test(normalized)) return true;
  if (/^console\.(?:log|info|warn)\s*\([^;]*\);?$/i.test(normalized)) return true;
  if (/^echo\b.*(?:&&|;)\s*exit\s+1$/i.test(normalized)) return true;
  return false;
}

export function isPlaceholderCommand(
  command: Pick<VerificationCommand, "executable" | "args">,
  scripts: Readonly<Record<string, string>> = {},
): boolean {
  const executable = command.executable.trim().toLowerCase().replace(/\\/g, "/").split("/").pop() ?? "";
  const args = command.args.map((arg) => arg.trim());
  const joined = args.join(" ");
  if (["echo", "true"].includes(executable)) return true;
  if (executable === "exit" && args[0] === "0") return true;

  if (["npm", "npm.cmd", "pnpm", "yarn"].includes(executable)) {
    const scriptName = args[0] === "test" ? "test" : args[0] === "run" ? args[1] : undefined;
    return scriptName && typeof scripts[scriptName] === "string"
      ? isPlaceholderScriptBody(scripts[scriptName]!)
      : false;
  }

  if (executable === "node" && (args[0] === "-e" || args[0] === "--eval")) {
    const source = args.slice(1).join(" ").trim().replace(/^['"]|['"]$/g, "");
    return /^(?:process\.exit\(0\)|console\.(?:log|info|warn)\s*\([^;]*\);?)$/i.test(source);
  }

  if (["sh", "bash", "zsh", "cmd", "cmd.exe", "powershell", "pwsh"].includes(executable)) {
    const flag = args.findIndex((arg) => ["-c", "/c", "-command", "-Command"].includes(arg));
    if (flag >= 0) return isPlaceholderScriptBody(args.slice(flag + 1).join(" "));
  }
  return isPlaceholderScriptBody(joined) && /^(?:echo\b|true$|exit\s+0$)/i.test(joined);
}

export interface WeakAcceptance { id: string; reason: string; }
export interface AcceptanceQuality { ok: boolean; weak: WeakAcceptance[]; }

/** No v0.1 per-item command binding exists; compare each item with the shared contract command set. */
export function gradeAcceptanceQuality(
  acceptance: readonly { id: string }[],
  commands: readonly Pick<VerificationCommand, "executable" | "args">[],
  manualOnly: boolean,
  scripts: Readonly<Record<string, string>> = {},
): AcceptanceQuality {
  if (manualOnly || acceptance.length === 0) return { ok: true, weak: [] };
  // Daemon-side health/integrity checks are governance gates, not product acceptance evidence.
  const acceptanceCommands = commands.filter((command) => {
    const executable = command.executable.trim().toLowerCase().replace(/\\/g, "/").split("/").pop() ?? "";
    return !(executable === "stagent" && command.args[0]?.trim().toLowerCase() === "check");
  });
  if (acceptanceCommands.some((command) => !isPlaceholderCommand(command, scripts))) {
    return { ok: true, weak: [] };
  }
  return {
    ok: false,
    weak: acceptance.map((item) => ({
      id: item.id,
      reason: "没有可用于核对该验收项的有效验证命令，也未声明手动确认。",
    })),
  };
}
