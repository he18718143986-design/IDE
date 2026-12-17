import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, test } from "vitest";

describe("CI workflow concurrency", () => {
  test("uses a PR-specific group and cancels superseded workflow runs", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );

    expect(workflow).toContain(
      "concurrency:\n  group: ci-${{ github.event.pull_request.number || github.ref }}\n  cancel-in-progress: true",
    );
    expect(workflow.match(/^concurrency:/gm)).toHaveLength(1);
  });
});
