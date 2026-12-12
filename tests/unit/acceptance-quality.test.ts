import { describe, expect, it } from "vitest";
import {
  countTestAssertions,
  evaluateAcceptanceQuality,
  isPlaceholderVerificationCommand,
} from "../../src/lib/verification/acceptance-quality";

describe("acceptance quality pre-seal", () => {
  it("maps auto, playtest, and both criteria by acceptance id", () => {
    const result = evaluateAcceptanceQuality({
      acceptance: [
        { id: "a1", text: "自动校验", check: "auto" },
        { id: "a2", text: "人工试玩", check: "playtest" },
        { id: "a3", text: "两者都要", check: "both" },
      ],
      commands: [{ executable: "npm", args: ["test"], acceptance_ids: ["a1", "a3"] }],
      manualConfirmation: { acceptance_ids: ["a2", "a3"] },
    });
    expect(result).toEqual({ ok: true, issues: [] });
  });

  it("rejects missing mappings and no-op commands", () => {
    const result = evaluateAcceptanceQuality({
      acceptance: [{ id: "a1", text: "必须验证", check: "auto" }],
      commands: [{ executable: "echo", args: ["looks good"], acceptance_ids: ["a1"] }],
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((x) => x.code)).toContain("PLACEHOLDER_COMMAND");
    expect(result.issues.map((x) => x.code)).toContain("UNMAPPED_AUTO_ACCEPTANCE");
  });

  it("shares language-specific assertion counting with test-integrity", () => {
    expect(countTestAssertions("it('x',()=>expect(1).toBe(1))", "ts")).toBe(1);
    expect(countTestAssertions("assert value == 1", "py")).toBe(1);
  });

  it("detects no-op commands but not real test runners", () => {
    expect(isPlaceholderVerificationCommand({ executable: "echo", args: ["ok"] })).toBe(true);
    expect(isPlaceholderVerificationCommand({ executable: "sh", args: ["-c", "exit 0"] })).toBe(true);
    expect(isPlaceholderVerificationCommand({ executable: "npm", args: ["test"] })).toBe(false);
  });
});
