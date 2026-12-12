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
      commands: [
        { executable: "npm", args: ["test"], acceptance_ids: ["a1", "a3"] },
      ],
      manualConfirmation: { acceptance_ids: ["a2", "a3"] },
    });
    expect(result).toEqual({ ok: true, issues: [] });
  });

  it("rejects missing mappings and no-op commands", () => {
    const result = evaluateAcceptanceQuality({
      acceptance: [{ id: "a1", text: "必须验证", check: "auto" }],
      commands: [
        { executable: "echo", args: ["looks good"], acceptance_ids: ["a1"] },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((x) => x.code)).toContain("PLACEHOLDER_COMMAND");
    expect(result.issues.map((x) => x.code)).toContain(
      "UNMAPPED_AUTO_ACCEPTANCE",
    );
  });

  it("shares language-specific assertion counting with test-integrity", () => {
    expect(countTestAssertions("it('x',()=>expect(1).toBe(1))", "ts")).toBe(1);
    expect(countTestAssertions("assert value == 1", "py")).toBe(1);
  });

  it("requires a NEGATIVE scenario when any scheme decision is high risk", () => {
    const acceptance = [
      {
        id: "a1",
        text: "正常路径",
        check: "auto" as const,
        scenario: "POSITIVE" as const,
      },
    ];
    expect(
      evaluateAcceptanceQuality({
        acceptance,
        commands: [
          { executable: "npm", args: ["test"], acceptance_ids: ["a1"] },
        ],
        highRisk: true,
      }).issues,
    ).toContainEqual(
      expect.objectContaining({ code: "MISSING_NEGATIVE_SCENARIO" }),
    );

    const withNegative = [
      ...acceptance,
      {
        id: "a2",
        text: "拒绝未授权修改",
        check: "auto" as const,
        scenario: "NEGATIVE" as const,
      },
    ];
    expect(
      evaluateAcceptanceQuality({
        acceptance: withNegative,
        commands: [
          { executable: "npm", args: ["test"], acceptance_ids: ["a1", "a2"] },
        ],
        highRisk: true,
      }).ok,
    ).toBe(true);
  });

  it("detects package-manager aliases whose scripts only echo", () => {
    expect(
      isPlaceholderVerificationCommand(
        { executable: "npm", args: ["test"] },
        { test: "echo placeholder" },
      ),
    ).toBe(true);
    expect(
      isPlaceholderVerificationCommand(
        { executable: "npm", args: ["test"] },
        { test: "vitest run" },
      ),
    ).toBe(false);
    expect(
      isPlaceholderVerificationCommand(
        { executable: "npm", args: ["test"] },
        { test: "echo test runner starts && vitest run" },
      ),
    ).toBe(false);
  });

  it("detects no-op commands but not real test runners", () => {
    expect(
      isPlaceholderVerificationCommand({ executable: "echo", args: ["ok"] }),
    ).toBe(true);
    expect(
      isPlaceholderVerificationCommand({
        executable: "sh",
        args: ["-c", "exit 0"],
      }),
    ).toBe(true);
    expect(
      isPlaceholderVerificationCommand({ executable: "npm", args: ["test"] }),
    ).toBe(false);
  });
});
