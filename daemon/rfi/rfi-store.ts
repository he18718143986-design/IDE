import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  answerRfiInputSchema,
  createRfiRecord,
  answerRfiRecord,
  closeRfiRecord,
  raiseRfiInputSchema,
  rejectRfiInputSchema,
  rejectRfiRecord,
  rfiSchema,
  type AnswerRfiInput,
  type RaiseRfiInput,
  type RfiRecord,
} from "../../src/lib/rfi.schema";

function safeSegment(value: string): string {
  if (
    !/^[A-Za-z0-9._-]{1,160}$/.test(value) ||
    value === "." ||
    value === ".."
  ) {
    throw new Error("Invalid RFI path segment");
  }
  return value;
}

export class RfiStore {
  private readonly root: string;
  private readonly queues = new Map<string, Promise<void>>();

  constructor(repoRoot: string) {
    this.root = path.resolve(repoRoot, ".stagent", "rfis");
  }

  private directory(contractId: string): string {
    return path.join(this.root, safeSegment(contractId));
  }

  private file(contractId: string, rfiId: string): string {
    const dir = this.directory(contractId);
    const file = path.resolve(dir, `${safeSegment(rfiId)}.json`);
    if (!file.startsWith(dir + path.sep))
      throw new Error("RFI path escaped store");
    return file;
  }

  private read(contractId: string, rfiId: string): RfiRecord | null {
    const file = this.file(contractId, rfiId);
    if (!fs.existsSync(file)) return null;
    return rfiSchema.parse(
      JSON.parse(fs.readFileSync(file, "utf8")) as unknown,
    );
  }

  private write(record: RfiRecord): void {
    const file = this.file(record.contract_id, record.rfi_id);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp-${randomUUID()}`;
    try {
      fs.writeFileSync(
        temp,
        JSON.stringify(rfiSchema.parse(record), null, 2) + "\n",
        { encoding: "utf8", flag: "wx" },
      );
      fs.renameSync(temp, file);
    } finally {
      try {
        fs.rmSync(temp, { force: true });
      } catch {
        /* best effort temp cleanup */
      }
    }
  }

  private async withLock<T>(
    key: string,
    work: () => T | Promise<T>,
  ): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.queues.set(key, current);
    await previous;
    try {
      return await work();
    } finally {
      release();
      if (this.queues.get(key) === current) this.queues.delete(key);
    }
  }

  create(contractId: string, input: RaiseRfiInput): RfiRecord {
    const parsed = raiseRfiInputSchema.parse(input);
    const now = new Date().toISOString();
    const record = createRfiRecord({
      rfi_id: randomUUID(),
      contract_id: safeSegment(contractId),
      raised_by: "WORKER",
      request: parsed,
      at: now,
    });
    this.write(record);
    return record;
  }

  list(contractId: string): RfiRecord[] {
    const dir = this.directory(contractId);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .map((name) => {
        const id = name.slice(0, -5);
        const record = this.read(contractId, id);
        if (!record) throw new Error(`RFI file disappeared during list: ${id}`);
        return record;
      })
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async answer(
    contractId: string,
    rfiId: string,
    input: AnswerRfiInput,
  ): Promise<RfiRecord> {
    const parsed = answerRfiInputSchema.parse(input);
    return this.withLock(`${contractId}/${rfiId}`, () => {
      const current = this.read(contractId, rfiId);
      if (!current) throw new Error("RFI not found");
      const next = answerRfiRecord(current, parsed, new Date().toISOString());
      this.write(next);
      return next;
    });
  }

  async reject(
    contractId: string,
    rfiId: string,
    reason: string,
  ): Promise<RfiRecord> {
    const parsed = rejectRfiInputSchema.parse({ reason });
    return this.withLock(`${contractId}/${rfiId}`, () => {
      const current = this.read(contractId, rfiId);
      if (!current) throw new Error("RFI not found");
      const next = rejectRfiRecord(
        current,
        parsed.reason,
        new Date().toISOString(),
      );
      this.write(next);
      return next;
    });
  }

  async close(contractId: string, rfiId: string): Promise<RfiRecord> {
    return this.withLock(`${contractId}/${rfiId}`, () => {
      const current = this.read(contractId, rfiId);
      if (!current) throw new Error("RFI not found");
      const next = closeRfiRecord(current, new Date().toISOString());
      this.write(next);
      return next;
    });
  }
}
