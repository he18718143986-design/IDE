import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import {
  buildDefaultResponsibilityMatrix,
  ResponsibilityMatrixSchema,
} from "../../src/lib/responsibility-matrix.schema";
import {
  readResponsibilityMatrix,
  writeResponsibilityMatrix,
} from "../../daemon/project/responsibility-matrix-store";

const roots: string[] = [];
function tempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-responsibility-"));
  roots.push(root);
  return root;
}
afterEach(() => { for (const root of roots.splice(0)) safeRmSync(root); });

describe("P1.89 responsibility matrix schema and store", () => {
  it("builds the four-corner single-worker responsibility matrix", () => {
    const matrix = buildDefaultResponsibilityMatrix();
    expect(matrix.mode).toBe("SINGLE_WORKER");
    expect(matrix.assignments.map((item) => item.role).sort())
      .toEqual(["DAEMON", "SUPERVISOR", "USER", "WORKER"]);
    expect(matrix.assignments.every((item) =>
      item.principal && item.permission && item.accountability && item.authority
    )).toBe(true);
  });

  it("rejects missing roles, duplicate role/principal assignments and unknown roles", () => {
    const matrix = buildDefaultResponsibilityMatrix();
    expect(ResponsibilityMatrixSchema.safeParse({
      ...matrix,
      assignments: matrix.assignments.filter((item) => item.role !== "WORKER"),
    }).success).toBe(false);
    const duplicatePair = {
      ...matrix,
      assignments: [...matrix.assignments, { ...matrix.assignments[0]! }],
    };
    expect(ResponsibilityMatrixSchema.safeParse(duplicatePair).success).toBe(false);

    const sharedPrincipalAcrossRoles = {
      ...matrix,
      assignments: matrix.assignments.map((item, index) =>
        index === 1 ? { ...item, principal: matrix.assignments[0]!.principal } : item
      ),
    };
    expect(ResponsibilityMatrixSchema.safeParse(sharedPrincipalAcrossRoles).success).toBe(true);
    expect(ResponsibilityMatrixSchema.safeParse({
      ...matrix,
      assignments: matrix.assignments.map((item) => ({ ...item, role: "INVALID" })),
    }).success).toBe(false);
  });

  it("persists only on explicit write and reads the stored document back", () => {
    const root = tempRoot();
    expect(readResponsibilityMatrix(root)).toBeNull();
    const written = writeResponsibilityMatrix(root, buildDefaultResponsibilityMatrix());
    const file = path.join(root, ".stagent", "project", "responsibility-matrix.json");
    expect(fs.existsSync(file)).toBe(true);
    expect(readResponsibilityMatrix(root)).toEqual(written);
  });

  it("keeps the Gateway independent of the matrix schema/store in v0.1", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "daemon/mcp/gateway.ts"), "utf8");
    expect(source).not.toContain("responsibility-matrix");
  });
});
