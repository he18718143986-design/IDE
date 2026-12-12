import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  defaultSingleWorkerResponsibilityMatrix,
  responsibilityMatrixSchema,
  type ResponsibilityMatrix,
} from "../../src/lib/responsibility-matrix.schema";

/**
 * Ensure the v0.1 descriptive responsibility matrix exists.
 * Existing user-edited files are validated and never overwritten.
 */
export function ensureDefaultResponsibilityMatrix(
  repoRoot: string,
): ResponsibilityMatrix {
  const directory = path.resolve(repoRoot, ".stagent", "project");
  const file = path.join(directory, "responsibility-matrix.json");
  if (fs.existsSync(file)) {
    return responsibilityMatrixSchema.parse(
      JSON.parse(fs.readFileSync(file, "utf8")) as unknown,
    );
  }

  const matrix = defaultSingleWorkerResponsibilityMatrix();
  fs.mkdirSync(directory, { recursive: true });
  const temp = `${file}.tmp-${randomUUID()}`;
  try {
    fs.writeFileSync(temp, JSON.stringify(matrix, null, 2) + "\n", {
      encoding: "utf8",
      flag: "wx",
    });
    try {
      // A competing Daemon may have created the first file after our exists check.
      fs.linkSync(temp, file);
      return matrix;
    } catch (error) {
      if (!fs.existsSync(file)) throw error;
      return responsibilityMatrixSchema.parse(
        JSON.parse(fs.readFileSync(file, "utf8")) as unknown,
      );
    }
  } finally {
    try {
      fs.rmSync(temp, { force: true });
    } catch {
      /* best effort temp cleanup */
    }
  }
}
