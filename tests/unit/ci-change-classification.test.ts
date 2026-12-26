import { describe, expect, it } from "vitest";
import { classifyChangedPaths } from "../../scripts/classify-ci-changes.mjs";

describe("CI changed-path classification", () => {
  it("keeps docs-only changes out of active code checks", () => {
    expect(classifyChangedPaths(["docs/specs/guide.md"])).toMatchObject({
      code: false,
      candidateArchive: false,
      category: "docs-only",
    });
  });

  it("classifies immutable R-7 candidate archives as artifacts, not active code", () => {
    expect(
      classifyChangedPaths([
        "governance/r7/candidates/R2.2.5/policy.json",
        "governance/r7/candidates/R2.2.5/tools/validate.mjs",
      ]),
    ).toMatchObject({
      code: false,
      candidateArchive: true,
      category: "candidate-archive-only",
    });
  });

  it("allows docs and candidate archive changes without classifying them as source", () => {
    expect(
      classifyChangedPaths([
        "docs/specs/policy.md",
        "governance/r7/candidates/R2.2.5/policy.json",
      ]),
    ).toMatchObject({
      code: false,
      candidateArchive: true,
      category: "docs-and-candidate-archive-only",
    });
  });

  it("still runs code checks for mixed active-source and archive changes", () => {
    expect(
      classifyChangedPaths([
        "src/lib/active.ts",
        "governance/r7/candidates/R2.2.5/policy.json",
      ]),
    ).toMatchObject({
      code: true,
      candidateArchive: true,
      category: "code",
    });
  });

  it("fails safe for unknown paths and empty diffs", () => {
    expect(classifyChangedPaths(["README.md"]).code).toBe(true);
    expect(classifyChangedPaths([])).toMatchObject({
      code: true,
      candidateArchive: false,
      category: "fail-safe",
    });
  });
});
