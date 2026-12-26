import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Candidate archives are immutable historical artifacts, not active source.
 * Only docs/ and the explicitly versioned R-7 candidate archive tree are
 * non-code paths. Unknown paths remain code changes (fail closed).
 */
export function classifyChangedPaths(paths) {
  if (!Array.isArray(paths) || paths.length === 0) {
    return {
      code: true,
      candidateArchive: false,
      category: "fail-safe",
      reason: "empty diff; fail-safe full run",
    };
  }

  const normalized = paths.map((value) =>
    String(value).replaceAll("\\", "/"),
  );
  const hasCandidateArchive = normalized.some((file) =>
    file.startsWith("governance/r7/candidates/"),
  );
  const codePaths = normalized.filter(
    (file) =>
      !file.startsWith("docs/") &&
      !file.startsWith("governance/r7/candidates/"),
  );

  if (codePaths.length > 0) {
    return {
      code: true,
      candidateArchive: hasCandidateArchive,
      category: "code",
      reason: `${codePaths.length} active/unknown path(s)`,
    };
  }

  const hasDocs = normalized.some((file) => file.startsWith("docs/"));
  const category =
    hasDocs && hasCandidateArchive
      ? "docs-and-candidate-archive-only"
      : hasCandidateArchive
        ? "candidate-archive-only"
        : "docs-only";

  return {
    code: false,
    candidateArchive: hasCandidateArchive,
    category,
    reason: category,
  };
}

function main() {
  const event = process.env.EVENT ?? "";
  let result;

  if (event !== "pull_request") {
    result = {
      code: true,
      candidateArchive: false,
      category: "code",
      reason: "non-PR event; always full run",
    };
  } else {
    try {
      const output = execFileSync(
        "git",
        [
          "diff",
          "--name-only",
          "-z",
          `${process.env.BASE_SHA}...${process.env.HEAD_SHA}`,
        ],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      );
      const paths = output.split("\0").filter(Boolean);
      result = classifyChangedPaths(paths);
    } catch {
      result = {
        code: true,
        candidateArchive: false,
        category: "fail-safe",
        reason: "diff failed; fail-safe full run",
      };
    }
  }

  const value = String(result.code);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      [
        `code=${value}`,
        `candidate_archive=${String(result.candidateArchive)}`,
        "",
      ].join(String.fromCharCode(10)),
    );
  }
  console.log(`decision: code=${value} (${result.reason})`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main();
}
