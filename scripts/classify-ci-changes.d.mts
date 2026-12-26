export interface CiChangeClassification {
  code: boolean;
  category: "fail-safe" | "code" | "docs-only" | "candidate-archive-only" | "docs-and-candidate-archive-only";
  reason: string;
}

export declare function classifyChangedPaths(
  paths: readonly string[],
): CiChangeClassification;
