import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, test } from "vitest";

describe("CI workflow concurrency and macOS runner allocation", () => {
  test("uses a PR-specific group and cancels superseded workflow runs", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );

    expect(workflow).toContain(
      "concurrency:\\n  group: ci-${{ github.event.pull_request.number || github.ref }}\\n  cancel-in-progress: true",
    );
    expect(workflow.match(/^concurrency:/gm)).toHaveLength(1);
  });

  test("allocates one macOS job and leaves Ubuntu and Windows matrices intact", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );

    expect(workflow.match(/^    runs-on: macos-latest$/gm)).toHaveLength(1);
    expect(workflow.match(/os: \\[ubuntu-latest, windows-latest\\]/g)).toHaveLength(4);
    expect(workflow).not.toContain("os: [ubuntu-latest, macos-latest, windows-latest]");
    expect(workflow).toContain("name: macOS validation (macos-latest)");
  });

  test("runs all four macOS validations and fails the aggregate gate on any failure", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );

    for (const command of [
      "run: npm run lint",
      "run: npm run typecheck",
      "run: npx vitest run --project node --project dom",
      "run: npx vitest run tests/unit/task-c15b-rework-live-path.slow.test.ts --project node --maxWorkers 1 --testTimeout 600000 --hookTimeout 600000",
    ]) {
      expect(workflow).toContain(command);
    }

    expect(workflow.match(/continue-on-error: true/g)).toHaveLength(4);
    expect(workflow).toContain("if: ${{ always() }}");
    expect(workflow).toContain("id: macos-validation-gate");
    expect(workflow).toContain('if [ "$result" != "success" ]');
    expect(workflow).toContain('exit "$failed"');
  });
});
