import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  defaultSingleWorkerResponsibilityMatrix,
  responsibilityMatrixSchema,
} from "../../src/lib/responsibility-matrix.schema";
import { ensureDefaultResponsibilityMatrix } from "../../daemon/project/responsibility-matrix-store";

describe("responsibility matrix schema", () => {
  it("generates the four single-worker principals with distinct authority", () => {
    const matrix = defaultSingleWorkerResponsibilityMatrix(
      "2026-01-01T00:00:00.000Z",
    );
    expect(matrix.entries.map((entry) => entry.role)).toEqual([
      "SUPERVISOR",
      "WORKER",
      "DAEMON",
      "USER",
    ]);
    expect(
      matrix.entries.find((entry) => entry.role === "SUPERVISOR")?.authority,
    ).toEqual(["PROPOSE"]);
    expect(
      matrix.entries.find((entry) => entry.role === "WORKER")?.authority,
    ).toEqual([]);
    expect(
      matrix.entries.find((entry) => entry.role === "USER")?.authority,
    ).toContain("APPROVE");
    expect(matrix.activation).toBe("DESCRIPTIVE_ONLY");
  });

  it("rejects role and principal kind mismatches", () => {
    const matrix = defaultSingleWorkerResponsibilityMatrix();
    const invalid = {
      ...matrix,
      entries: matrix.entries.map((entry) =>
        entry.role === "WORKER"
          ? { ...entry, principal: { kind: "HUMAN", id: "user:worker" } }
          : entry,
      ),
    };
    expect(responsibilityMatrixSchema.safeParse(invalid).success).toBe(false);
  });

  it("persists the default artifact once and never overwrites an existing matrix", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "stagent-responsibility-"),
    );
    try {
      const file = path.join(
        root,
        ".stagent",
        "project",
        "responsibility-matrix.json",
      );
      const first = ensureDefaultResponsibilityMatrix(root);
      const original = fs.readFileSync(file, "utf8");
      const second = ensureDefaultResponsibilityMatrix(root);
      expect(second.matrix_id).toBe(first.matrix_id);
      expect(fs.readFileSync(file, "utf8")).toBe(original);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
