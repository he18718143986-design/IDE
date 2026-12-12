import fs from "node:fs";
import path from "node:path";
import { writeJsonAtomic } from "../../src/lib/state-machine";
import {
  buildDefaultResponsibilityMatrix,
  ResponsibilityMatrixSchema,
  type ResponsibilityMatrix,
  type BuildDefaultResponsibilityMatrixOptions,
} from "../../src/lib/responsibility-matrix.schema";

export const RESPONSIBILITY_MATRIX_PROJECT_DIR = ".stagent/project" as const;
export const RESPONSIBILITY_MATRIX_FILENAME =
  "responsibility-matrix.json" as const;

export class ResponsibilityMatrixStoreError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "ResponsibilityMatrixStoreError";
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

export function responsibilityMatrixPath(repoRoot: string): string {
  return path.resolve(
    repoRoot,
    RESPONSIBILITY_MATRIX_PROJECT_DIR,
    RESPONSIBILITY_MATRIX_FILENAME,
  );
}

/** 缺少文件返回 null；已有但损坏的数据明确报错，不静默覆盖。 */
export function readResponsibilityMatrix(
  repoRoot: string,
): ResponsibilityMatrix | null {
  const target = responsibilityMatrixPath(repoRoot);
  if (!fs.existsSync(target)) return null;
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(target, "utf8"));
    return ResponsibilityMatrixSchema.parse(raw);
  } catch (err) {
    throw new ResponsibilityMatrixStoreError(
      `Responsibility matrix is unreadable: ${target}`,
      err,
    );
  }
}

export function writeResponsibilityMatrix(
  repoRoot: string,
  matrix: ResponsibilityMatrix,
): ResponsibilityMatrix {
  const validated = ResponsibilityMatrixSchema.parse(matrix);
  const dir = path.dirname(responsibilityMatrixPath(repoRoot));
  fs.mkdirSync(dir, { recursive: true });
  writeJsonAtomic(responsibilityMatrixPath(repoRoot), validated);
  return validated;
}

/**
 * 读取现有定义；只有文件缺失时生成单 Worker 四角默认值。
 * 不由 Gateway、Daemon 启动或执行门禁自动调用。
 */
export function getOrCreateDefaultResponsibilityMatrix(
  repoRoot: string,
  options: BuildDefaultResponsibilityMatrixOptions = {},
): ResponsibilityMatrix {
  const existing = readResponsibilityMatrix(repoRoot);
  if (existing) return existing;
  const generated = buildDefaultResponsibilityMatrix(options);
  return writeResponsibilityMatrix(repoRoot, generated);
}
