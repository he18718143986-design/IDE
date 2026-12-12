import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { writeJsonAtomic } from "../../src/lib/state-machine";
import {
  RfiAnswerInputSchema,
  RfiContractIdSchema,
  RfiRecordSchema,
  RfiRejectInputSchema,
  RfiNotFoundError,
  RfiIdSchema,
  StagentRaiseRfiSchema,
  transitionRfi,
  type RfiRecord,
  type RfiTransitionAction,
  type StagentRaiseRfiInput,
} from "../../src/lib/rfi.schema";

export const RFI_DIRECTORY = ".stagent/rfis" as const;

export class RfiStoreCorruptError extends Error {
  readonly code = "E_RFI_STORE_CORRUPT";

  constructor(filePath: string, cause?: unknown) {
    super(`RFI record is unreadable: ${filePath}`);
    this.name = "RfiStoreCorruptError";
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

function rfiRoot(repoRoot: string): string {
  return path.resolve(repoRoot, RFI_DIRECTORY);
}

function contractDirectory(repoRoot: string, contractId: string): string {
  const contract = RfiContractIdSchema.parse(contractId);
  const root = rfiRoot(repoRoot);
  const target = path.resolve(root, contract);
  if (!target.startsWith(root + path.sep)) {
    throw new Error("RFI contract directory escaped the RFI root");
  }
  return target;
}

function rfiFile(repoRoot: string, contractId: string, rfiId: string): string {
  const id = RfiIdSchema.parse(rfiId);
  return path.join(contractDirectory(repoRoot, contractId), `${id}.json`);
}

export function readRfi(
  repoRoot: string,
  contractId: string,
  rfiId: string,
): RfiRecord | null {
  const file = rfiFile(repoRoot, contractId, rfiId);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    const record = RfiRecordSchema.parse(parsed);
    if (record.contract_id !== contractId || record.rfi_id !== rfiId) {
      throw new Error("RFI identity does not match its storage path");
    }
    return record;
  } catch (err) {
    throw new RfiStoreCorruptError(file, err);
  }
}

export function listRfis(repoRoot: string, contractId: string): RfiRecord[] {
  const dir = contractDirectory(repoRoot, contractId);
  if (!fs.existsSync(dir)) return [];
  const names = fs.readdirSync(dir).filter((name) => name.endsWith(".json"));
  const records: RfiRecord[] = [];
  for (const name of names) {
    const id = name.slice(0, -".json".length);
    const record = readRfi(repoRoot, contractId, id);
    if (record) records.push(record);
  }
  return records.sort((left, right) =>
    right.created_at.localeCompare(left.created_at),
  );
}

/** 只追加 OPEN 记录；调用方必须提供 Gateway 绑定的合同 ID。 */
export function createRfi(
  repoRoot: string,
  contractId: string,
  input: StagentRaiseRfiInput,
  at = new Date().toISOString(),
): RfiRecord {
  const parsed = StagentRaiseRfiSchema.parse(input);
  const contract = RfiContractIdSchema.parse(contractId);
  const record = RfiRecordSchema.parse({
    schema_version: "1.0.0",
    rfi_id: randomUUID(),
    contract_id: contract,
    ...parsed,
    state: "OPEN",
    created_at: at,
    created_by: "WORKER",
    history: [{ event: "OPENED", actor: "WORKER", at }],
  });
  const dir = contractDirectory(repoRoot, contract);
  fs.mkdirSync(dir, { recursive: true });
  const file = rfiFile(repoRoot, contract, record.rfi_id);
  if (fs.existsSync(file)) throw new Error("RFI id collision");
  writeJsonAtomic(file, record);
  return record;
}

function updateRfi(
  repoRoot: string,
  contractId: string,
  rfiId: string,
  transition: RfiTransitionAction,
): RfiRecord {
  const current = readRfi(repoRoot, contractId, rfiId);
  if (!current) throw new RfiNotFoundError(contractId, rfiId);
  const next = transitionRfi(current, transition);
  writeJsonAtomic(rfiFile(repoRoot, contractId, rfiId), next);
  return next;
}

export function answerRfi(
  repoRoot: string,
  contractId: string,
  rfiId: string,
  input: unknown,
  at?: string,
): RfiRecord {
  const parsed = RfiAnswerInputSchema.parse(input);
  return updateRfi(repoRoot, contractId, rfiId, {
    action: "ANSWER",
    ...parsed,
    ...(at === undefined ? {} : { at }),
  });
}

export function rejectRfi(
  repoRoot: string,
  contractId: string,
  rfiId: string,
  input: unknown,
  at?: string,
): RfiRecord {
  const parsed = RfiRejectInputSchema.parse(input);
  return updateRfi(repoRoot, contractId, rfiId, {
    action: "REJECT",
    ...parsed,
    ...(at === undefined ? {} : { at }),
  });
}

export function closeRfi(
  repoRoot: string,
  contractId: string,
  rfiId: string,
  at?: string,
): RfiRecord {
  return updateRfi(repoRoot, contractId, rfiId, {
    action: "CLOSE",
    ...(at === undefined ? {} : { at }),
  });
}
