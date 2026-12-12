import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildDefaultResponsibilityMatrix,
  ResponsibilityMatrixSchema,
} from "../../src/lib/responsibility-matrix.schema";
import {
  getOrCreateDefaultResponsibilityMatrix,
  readResponsibilityMatrix,
  responsibilityMatrixPath,
  writeResponsibilityMatrix,
} from "../../daemon/project/responsibility-matrix-store";

describe("TASK-P1.89 Responsibility Matrix five-tuple", () => {
  let tempRoot: string | null = null;

  afterEach(() => {
    if (!tempRoot) return;
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup in restricted runners.
    }
    tempRoot = null;
  });

  it("requires all five tuple dimensions and rejects an invalid Role", () => {
    const valid = buildDefaultResponsibilityMatrix({
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
    expect(ResponsibilityMatrixSchema.parse(valid)).toEqual(valid);

    const missingPermission = structuredClone(valid);
    missingPermission.entries[0]!.permission = [];
    expect(() =>
      ResponsibilityMatrixSchema.parse(missingPermission),
    ).toThrow();

    const invalidRole = structuredClone(valid) as unknown as {
      entries: Array<Record<string, unknown>>;
    };
    invalidRole.entries[0]!.role = "AUDITOR";
    expect(() => ResponsibilityMatrixSchema.parse(invalidRole)).toThrow();

    const missingAuthority = structuredClone(valid) as unknown as {
      entries: Array<Record<string, unknown>>;
    };
    delete missingAuthority.entries[0]!["authority"];
    expect(() =>
      ResponsibilityMatrixSchema.parse(missingAuthority),
    ).toThrow();
  });

  it("rejects every missing tuple dimension and duplicate roles", () => {
    const valid = buildDefaultResponsibilityMatrix();

    for (const dimension of [
      "role",
      "principal",
      "permission",
      "accountability",
      "authority",
    ] as const) {
      const malformed = structuredClone(valid) as unknown as {
        entries: Array<Record<string, unknown>>;
      };
      delete malformed.entries[0]![dimension];
      expect(() => ResponsibilityMatrixSchema.parse(malformed)).toThrow();
    }

    const duplicateRole = structuredClone(valid);
    duplicateRole.entries[1]!.role = duplicateRole.entries[0]!.role;
    expect(() =>
      ResponsibilityMatrixSchema.parse(duplicateRole),
    ).toThrow();
  });

  it("builds the single Worker four-corner default and passes the same Schema", () => {
    const matrix = buildDefaultResponsibilityMatrix({
      workerId: "worker-main",
      updatedAt: "2026-12-13T00:00:00.000Z",
    });

    expect(matrix.entries.map((entry) => entry.role).sort()).toEqual([
      "DAEMON",
      "SUPERVISOR",
      "USER",
      "WORKER",
    ]);
    expect(matrix.entries).toHaveLength(4);
    const workers = matrix.entries.filter((entry) => entry.role === "WORKER");
    expect(workers).toHaveLength(1);
    expect(workers[0]?.principal.worker_id).toBe("worker-main");
    expect(ResponsibilityMatrixSchema.parse(matrix)).toEqual(matrix);
  });

  it("allows Authority.adr_ref to be omitted or supplied without changing validity", () => {
    const matrix = buildDefaultResponsibilityMatrix();
    const withoutRef = {
      ...matrix,
      entries: matrix.entries.map((entry) => ({
        ...entry,
        authority: { summary: entry.authority.summary },
      })),
    };
    const withRef = {
      ...matrix,
      entries: matrix.entries.map((entry) => ({
        ...entry,
        authority: {
          ...entry.authority,
          adr_ref: "ADR-0018",
        },
      })),
    };

    expect(ResponsibilityMatrixSchema.parse(withoutRef)).toBeTruthy();
    expect(ResponsibilityMatrixSchema.parse(withRef)).toBeTruthy();
  });

  it("writes and reads the matrix byte-for-byte equivalent; default creation is missing-only", () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p189-matrix-"));
    const matrix = buildDefaultResponsibilityMatrix({
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
    const written = writeResponsibilityMatrix(tempRoot, matrix);
    expect(written).toEqual(matrix);
    expect(readResponsibilityMatrix(tempRoot)).toEqual(matrix);
    expect(fs.existsSync(responsibilityMatrixPath(tempRoot))).toBe(true);

    const existing = getOrCreateDefaultResponsibilityMatrix(tempRoot, {
      workerId: "must-not-replace-existing",
    });
    expect(existing).toEqual(matrix);
    expect(readResponsibilityMatrix(tempRoot)).toEqual(matrix);
  });

  it("creates the documented default only when the store is absent", () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p189-default-"));
    expect(readResponsibilityMatrix(tempRoot)).toBeNull();

    const created = getOrCreateDefaultResponsibilityMatrix(tempRoot, {
      workerId: "worker-only",
      updatedAt: "2026-12-13T00:00:00.000Z",
    });

    expect(
      created.entries.filter((entry) => entry.role === "WORKER"),
    ).toHaveLength(1);
    expect(
      created.entries.find((entry) => entry.role === "WORKER")?.principal
        .worker_id,
    ).toBe("worker-only");
    expect(readResponsibilityMatrix(tempRoot)).toEqual(created);
  });

  it("does not wire the responsibility matrix into Gateway or execution policy", () => {
    const gatewayPath = path.resolve(
      process.cwd(),
      "daemon",
      "mcp",
      "gateway.ts",
    );
    const gatewaySource = fs.readFileSync(gatewayPath, "utf8");
    expect(gatewaySource).not.toContain("responsibility-matrix");
    expect(gatewaySource).not.toContain("ResponsibilityMatrix");
  });
});
