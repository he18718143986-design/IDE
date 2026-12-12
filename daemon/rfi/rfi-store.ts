import fs from "node:fs";
import path from "node:path";
import { writeJsonAtomic } from "../../src/lib/state-machine";
import {
  RfiSchema,
  transitionRfi,
  type Rfi,
  type RfiRaisedBy,
  type RfiTransitionEvent,
} from "../../src/lib/rfi.schema";

export const RFI_ROOT = ".stagent/rfis" as const;
export type RfiStoreErrorCode = "E_RFI_NOT_FOUND" | "E_RFI_ALREADY_EXISTS" | "E_RFI_INVALID_PATH" | "E_RFI_INVALID";

export class RfiStoreError extends Error {
  readonly code: RfiStoreErrorCode;
  constructor(code: RfiStoreErrorCode, message: string) {
    super("[" + code + "] " + message);
    this.name = "RfiStoreError";
    this.code = code;
  }
}

function safeSegment(value: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value) || value.includes("..")) {
    throw new RfiStoreError("E_RFI_INVALID_PATH", "RFI identifiers must be safe path segments");
  }
  return value;
}

export function rfiFilePath(repoRoot: string, contractId: string, rfiId: string): string {
  return path.join(path.resolve(repoRoot), RFI_ROOT, safeSegment(contractId), safeSegment(rfiId) + ".json");
}

export function createRfi(repoRoot: string, input: {
  rfi_id: string; contract_id: string; raised_by: RfiRaisedBy; question: string;
  evidence_refs?: string[]; affected_nodes?: string[]; impact_assessment?: string;
}): Rfi {
  const target = rfiFilePath(repoRoot, input.contract_id, input.rfi_id);
  if (fs.existsSync(target)) throw new RfiStoreError("E_RFI_ALREADY_EXISTS", "RFI id already exists");
  const now = new Date().toISOString();
  const rfi = RfiSchema.parse({
    schema_version: "1.0.0",
    ...input,
    status: "OPEN",
    created_at: now,
    updated_at: now,
    history: [{
      at: now,
      actor: input.raised_by === "worker" ? "worker" : input.raised_by === "user" ? "user" : "system",
      action: "OPENED",
    }],
  });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  writeJsonAtomic(target, rfi);
  return rfi;
}

export function readRfi(repoRoot: string, contractId: string, rfiId: string): Rfi | null {
  const target = rfiFilePath(repoRoot, contractId, rfiId);
  if (!fs.existsSync(target)) return null;
  try {
    return RfiSchema.parse(JSON.parse(fs.readFileSync(target, "utf8")));
  } catch (error) {
    if (error instanceof RfiStoreError) throw error;
    throw new RfiStoreError("E_RFI_INVALID", "stored RFI is invalid: " + (error as Error).message);
  }
}

export function listRfis(repoRoot: string, contractId: string): Rfi[] {
  const dir = path.join(path.resolve(repoRoot), RFI_ROOT, safeSegment(contractId));
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => readRfi(repoRoot, contractId, entry.name.slice(0, -5)))
    .filter((rfi): rfi is Rfi => rfi !== null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

function applyTransition(repoRoot: string, contractId: string, rfiId: string, event: RfiTransitionEvent): Rfi {
  const current = readRfi(repoRoot, contractId, rfiId);
  if (!current) throw new RfiStoreError("E_RFI_NOT_FOUND", "RFI not found");
  const next = transitionRfi(current, event);
  writeJsonAtomic(rfiFilePath(repoRoot, contractId, rfiId), next);
  return next;
}

export function answerRfi(repoRoot: string, contractId: string, rfiId: string, input: {
  answer: string; resolution: "CLARIFICATION" | "SCOPE_CHANGE";
}): Rfi {
  return applyTransition(repoRoot, contractId, rfiId, { type: "ANSWER", actor: "user", ...input });
}
export function rejectRfi(repoRoot: string, contractId: string, rfiId: string, reason?: string): Rfi {
  return applyTransition(repoRoot, contractId, rfiId, { type: "REJECT", actor: "user", ...(reason ? { reason } : {}) });
}
export function closeRfi(repoRoot: string, contractId: string, rfiId: string): Rfi {
  return applyTransition(repoRoot, contractId, rfiId, { type: "CLOSE", actor: "user" });
}
