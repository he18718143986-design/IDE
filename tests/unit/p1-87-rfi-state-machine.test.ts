import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import { answerRfi, closeRfi, createRfi, readRfi, rejectRfi } from "../../daemon/rfi/rfi-store";
import { RfiTransitionError } from "../../src/lib/rfi.schema";

const roots: string[] = [];
function tempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-rfi-unit-"));
  roots.push(root);
  return root;
}
afterEach(() => { for (const root of roots.splice(0)) safeRmSync(root); });

describe("P1.87 RFI lifecycle", () => {
  it("appends answer and close events without mutating prior history", () => {
    const root = tempRoot();
    const opened = createRfi(root, {
      rfi_id: "rfi-1",
      contract_id: "contract-1",
      raised_by: "worker",
      question: "验收文案中的导出是否包含 CSV？",
      affected_nodes: ["node-2"],
    });
    const answered = answerRfi(root, "contract-1", "rfi-1", {
      answer: "仅包含 CSV，不包含 PDF。",
      resolution: "CLARIFICATION",
    });
    expect(opened.status).toBe("OPEN");
    expect(opened.history).toHaveLength(1);
    expect(answered.status).toBe("ANSWERED");
    expect(answered.history).toHaveLength(2);
    const closed = closeRfi(root, "contract-1", "rfi-1");
    expect(closed.status).toBe("CLOSED");
    expect(closed.history).toHaveLength(3);
    expect(readRfi(root, "contract-1", "rfi-1")?.history).toEqual(closed.history);
  });

  it("rejects illegal transitions and supports OPEN to REJECTED to CLOSED", () => {
    const root = tempRoot();
    createRfi(root, {
      rfi_id: "rfi-2",
      contract_id: "contract-1",
      raised_by: "worker",
      question: "确认日期口径",
    });
    const rejected = rejectRfi(root, "contract-1", "rfi-2", "该问题不需要变更");
    expect(rejected.status).toBe("REJECTED");
    expect(() => answerRfi(root, "contract-1", "rfi-2", {
      answer: "late",
      resolution: "CLARIFICATION",
    })).toThrow(RfiTransitionError);
    expect(closeRfi(root, "contract-1", "rfi-2").status).toBe("CLOSED");
  });

  it("records SCOPE_CHANGE without touching a contract document or execution token", () => {
    const root = tempRoot();
    const dir = path.join(root, ".stagent", "contracts");
    fs.mkdirSync(dir, { recursive: true });
    const contractPath = path.join(dir, "contract-3.json");
    const original = JSON.stringify({
      contract_id: "contract-3",
      writable_paths: ["src/**"],
      plan_digest: "digest-a",
      exec_token: "token-a",
    });
    fs.writeFileSync(contractPath, original);
    createRfi(root, {
      rfi_id: "rfi-3",
      contract_id: "contract-3",
      raised_by: "worker",
      question: "是否要新增 PDF 导出？",
    });
    const answered = answerRfi(root, "contract-3", "rfi-3", {
      answer: "需要新增 PDF 导出。",
      resolution: "SCOPE_CHANGE",
    });
    expect(answered.resolution).toBe("SCOPE_CHANGE");
    expect(fs.readFileSync(contractPath, "utf8")).toBe(original);
    expect(answered.status).toBe("ANSWERED");
  });

  it("rejects unsafe path segments", () => {
    const root = tempRoot();
    expect(() => createRfi(root, {
      rfi_id: "../outside",
      contract_id: "contract-1",
      raised_by: "worker",
      question: "bad",
    })).toThrow();
  });
});
