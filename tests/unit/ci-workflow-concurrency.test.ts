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
      [
        "concurrency:",
        "  group: ci-${{ github.event.pull_request.number || github.ref }}",
        "  cancel-in-progress: true",
      ].join("\n"),
    );
    expect(workflow.match(/^concurrency:/gm)).toHaveLength(1);
  });

  test("allocates one macOS job and leaves Ubuntu and Windows matrices intact", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );

    expect(
      workflow
        .split("\n")
        .filter((line) => line === "    runs-on: macos-latest"),
    ).toHaveLength(1);
    expect(
      workflow.split("os: [ubuntu-latest, windows-latest]").length - 1,
    ).toBe(4);
    expect(workflow).not.toContain(
      "os: [ubuntu-latest, macos-latest, windows-latest]",
    );
    expect(workflow).toContain("name: macOS validation (macos-latest)");
  });

  test("runs all four macOS validations and fails the aggregate gate on any failure", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );
    const macosJob = workflow.slice(workflow.indexOf("  macos-validation:"));

    for (const command of [
      "run: npm run lint",
      "run: npm run typecheck",
      "run: npx vitest run --project node --project dom",
      "run: npx vitest run tests/unit/task-c15b-rework-live-path.slow.test.ts --project node --maxWorkers 1 --testTimeout 600000 --hookTimeout 600000",
    ]) {
      expect(macosJob).toContain(command);
    }

    expect(macosJob.match(/continue-on-error: true/g)).toHaveLength(4);
    expect(macosJob).toContain("if: ${{ always() }}");
    expect(macosJob).toContain("id: macos-validation-gate");
    expect(macosJob).toContain('if [ "$result" != "success" ]');
    expect(macosJob).toContain('exit "$failed"');
  });

  test("runs the P1.66 lifecycle regression and starts non-macOS jobs after change detection", async () => {
    const workflow = await readFile(
      path.resolve(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );
    const macosJob = workflow.slice(workflow.indexOf("  macos-validation:"));
    const lifecycleIndex = macosJob.indexOf(
      "- name: P1.66 ModelGatewayChildHost lifecycle regression",
    );
    const firstFullValidationIndex = macosJob.indexOf("- name: Lint");

    expect(lifecycleIndex).toBeGreaterThan(-1);
    expect(lifecycleIndex).toBeLessThan(firstFullValidationIndex);
    expect(macosJob).toContain(
      "run: npx vitest run tests/unit/p1-66-model-gateway-child-host.test.ts --project node",
    );
    expect(macosJob).toContain(
      "P166_OUTCOME: ${{ steps.p166-lifecycle.outcome }}",
    );
    const parallelJobs = [
      "docs",
      "knowledge",
      "perf-gate",
      "lint",
      "typecheck",
      "test",
      "test-slow",
    ];
    for (const job of parallelJobs) {
      const jobBlock = workflow
        .split(`  ${job}:\n`)[1]
        ?.split(/\n {2}[\w-]+:\n/)[0];

      if (!jobBlock) {
        throw new Error(`Missing CI job: ${job}`);
      }
      expect(jobBlock).toContain("needs: [changes]");
      expect(jobBlock).toContain(
        "if: ${{ always() && needs.changes.result == 'success' }}",
      );
    }
    expect(macosJob).toContain("needs: changes");
    expect(macosJob).toContain("if: ${{ always() }}");
    expect(workflow).not.toContain(
      "needs.macos-validation.result == 'success'",
    );
  });
});
