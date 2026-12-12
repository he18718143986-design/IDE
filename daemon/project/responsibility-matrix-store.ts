import fs from "node:fs";
import path from "node:path";
import { writeJsonAtomic } from "../../src/lib/state-machine";
import {
  ResponsibilityMatrixSchema,
  type ResponsibilityMatrix,
} from "../../src/lib/responsibility-matrix.schema";

export const RESPONSIBILITY_MATRIX_RELATIVE_PATH = ".stagent/project/responsibility-matrix.json";

export class ResponsibilityMatrixStoreError extends Error {
  readonly code = "E_RESPONSIBILITY_MATRIX_INVALID";
  constructor(message: string) {
    super(message);
    this.name = "ResponsibilityMatrixStoreError";
  }
}

export function responsibilityMatrixPath(repoRoot: string): string {
  return path.join(path.resolve(repoRoot), RESPONSIBILITY_MATRIX_RELATIVE_PATH);
}

/** No auto-bootstrap: absence is distinct from an invalid stored document. */
export function readResponsibilityMatrix(repoRoot: string): ResponsibilityMatrix | null {
  const target = responsibilityMatrixPath(repoRoot);
  if (!fs.existsSync(target)) return null;
  try {
    return ResponsibilityMatrixSchema.parse(JSON.parse(fs.readFileSync(target, "utf8")));
  } catch (error) {
    throw new ResponsibilityMatrixStoreError((error as Error).message);
  }
}

/** Explicit write only. Gateway and merge gates do not import this store in v0.1. */
export function writeResponsibilityMatrix(repoRoot: string, input: ResponsibilityMatrix): ResponsibilityMatrix {
  const matrix = ResponsibilityMatrixSchema.parse(input);
  writeJsonAtomic(responsibilityMatrixPath(repoRoot), matrix);
  return matrix;
}
