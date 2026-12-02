/**
 * TASK-J.46：模型失败日志留下原因原文，并抹掉钥匙。
 * 不打真实网络。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMPILER_DEBOUNCE_MS,
  IntentCompileLoop,
} from "../../daemon/supervisor/intent-compiler/compile-loop";
import { clearRuntimeKey, setRuntimeKey } from "../../daemon/worker/key-store";
import { state } from "../helpers/scheme-patch-fixtures";

const ENV_KEYS = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "STAGENT_MODEL",
  "STAGENT_PROVIDER",
] as const;

describe("J.46 编译器模型失败日志", () => {
  const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      const value = process.env[key];
      if (value !== undefined) saved[key] = value;
      else delete saved[key];
      delete process.env[key];
    }
    clearRuntimeKey();
  });

  afterEach(() => {
    clearRuntimeKey();
    for (const key of ENV_KEYS) {
      const value = saved[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("原因码仍是 network，client_detail 留下原文且钥匙已抹掉，不写台账", async () => {
    const runtimeKey = "runtime-key-not-sk-998877";
    const skToken = "sk-abcdefghijklmnopqrst";
    setRuntimeKey(runtimeKey);
    const logs: Record<string, unknown>[] = [];
    let casWrites = 0;
    const timers: { fn: () => void; ms: number }[] = [];
    const ledger = state({ scheme_revision: 5 });
    const transcript = [
      { turn_id: "T5", role: "user" as const, text: "我要一个登录页" },
    ];
    const loop = new IntentCompileLoop({
      getState: () => ledger,
      getTranscript: () => transcript,
      getTranscriptView: () => ({
        get: (id: string) =>
          id === "T5"
            ? {
                turn_id: "T5",
                role: "user" as const,
                seq: 5,
                text: "我要一个登录页",
                text_sha256: "0".repeat(64),
              }
            : undefined,
      }),
      hasModelKey: () => true,
      modelClient: {
        async generate() {
          return {
            ok: false as const,
            reason: "network" as const,
            detail: `connect ECONNREFUSED ${runtimeKey} ${skToken}`,
          };
        },
      },
      casWrite: async () => {
        casWrites += 1;
        return { ok: true, revision: 6 };
      },
      onLog: (entry) => {
        logs.push(entry);
      },
      randomNonce: () => "aabbccdd",
      setTimeoutFn: (fn, ms) => {
        timers.push({ fn: fn as () => void, ms });
        return timers.length;
      },
      clearTimeoutFn: () => undefined,
      newId: () => "ITEM-1",
    });

    loop.notifyUserTurnCommitted("T5");
    const due = timers.filter((t) => t.ms === COMPILER_DEBOUNCE_MS);
    timers.length = 0;
    for (const t of due) t.fn();

    await vi.waitFor(() => {
      expect(logs.some((entry) => entry["kind"] === "compiler_failure")).toBe(
        true,
      );
    });

    const failure = logs.find((entry) => entry["kind"] === "compiler_failure");
    expect(failure).toMatchObject({
      stage: "model",
      detail: "network",
    });
    expect(failure?.["client_detail"]).toBe(
      "connect ECONNREFUSED [REDACTED] [REDACTED]",
    );
    expect(String(failure?.["client_detail"])).not.toContain(runtimeKey);
    expect(String(failure?.["client_detail"])).not.toContain(skToken);
    expect(casWrites).toBe(0);
  });

  it("schema 失败的 detail 是 schema，client_detail 留原文，不得标 network", async () => {
    setRuntimeKey("runtime-key-schema");
    const logs: Record<string, unknown>[] = [];
    const timers: { fn: () => void; ms: number }[] = [];
    const ledger = state({ scheme_revision: 5 });
    const transcript = [
      { turn_id: "T5", role: "user" as const, text: "我要一个登录页" },
    ];
    const loop = new IntentCompileLoop({
      getState: () => ledger,
      getTranscript: () => transcript,
      getTranscriptView: () => ({
        get: (id: string) =>
          id === "T5"
            ? {
                turn_id: "T5",
                role: "user" as const,
                seq: 5,
                text: "我要一个登录页",
                text_sha256: "0".repeat(64),
              }
            : undefined,
      }),
      hasModelKey: () => true,
      modelClient: {
        async generate() {
          return {
            ok: false as const,
            reason: "schema" as const,
            detail: "No object generated: response did not match schema.",
          };
        },
      },
      casWrite: async () => ({ ok: true, revision: 6 }),
      onLog: (entry) => {
        logs.push(entry);
      },
      randomNonce: () => "aabbccdd",
      setTimeoutFn: (fn, ms) => {
        timers.push({ fn: fn as () => void, ms });
        return timers.length;
      },
      clearTimeoutFn: () => undefined,
      newId: () => "ITEM-1",
    });

    loop.notifyUserTurnCommitted("T5");
    const due = timers.filter((t) => t.ms === COMPILER_DEBOUNCE_MS);
    timers.length = 0;
    for (const t of due) t.fn();

    await vi.waitFor(() => {
      expect(logs.some((entry) => entry["kind"] === "compiler_failure")).toBe(
        true,
      );
    });

    const failure = logs.find((entry) => entry["kind"] === "compiler_failure");
    expect(failure).toMatchObject({
      stage: "model",
      detail: "schema",
    });
    expect(failure?.["detail"]).not.toBe("network");
    expect(failure?.["client_detail"]).toBe(
      "No object generated: response did not match schema.",
    );
  });
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { safeRmSync } from "../helpers/tmp";
import { appendCompilerSchemaFailureDebugLog } from "../../daemon/core/debug-log";

describe("P123-P1 校验失败可观测性脱敏日志", () => {
  it("appendCompilerSchemaFailureDebugLog 写入 daemon.jsonl，密钥脱敏，长输出截断", () => {
    const tmpRepo = fs.mkdtempSync(
      path.join(os.tmpdir(), "stagent-p123-log-test-"),
    );
    try {
      const secretKey = "sk-super-secret-key-123456";
      const bearerToken = "Bearer secret-bearer-token-abc";
      appendCompilerSchemaFailureDebugLog(tmpRepo, {
        model_id: "test-model",
        attempts: 2,
        reason: "schema",
        detail: `failed with key: ${secretKey} and ${bearerToken}`,
        raw_text_summary: `raw output containing ${secretKey} and ${"x".repeat(3000)}`,
        issues: [
          {
            path: ["ops", 0, "revival"],
            message: `Required field missing with ${secretKey}`,
            code: "invalid_type",
          },
        ],
      });

      const logFile = path.join(tmpRepo, ".stagent", "logs", "daemon.jsonl");
      expect(fs.existsSync(logFile)).toBe(true);
      const lines = fs.readFileSync(logFile, "utf8").trim().split("\n");
      const record = JSON.parse(lines[lines.length - 1]!);

      expect(record.kind).toBe("compiler_schema_failure_debug");
      expect(record.level).toBe("warn");
      expect(record.detail.model_id).toBe("test-model");
      expect(record.detail.attempts).toBe(2);
      expect(record.detail.reason).toBe("schema");

      // 验证密钥已被脱敏
      expect(record.detail.detail).not.toContain(secretKey);
      expect(record.detail.detail).toContain("[REDACTED]");
      expect(record.detail.raw_text_summary).not.toContain(secretKey);
      expect(record.detail.raw_text_summary).toContain("[REDACTED]");
      expect(record.detail.issues[0].message).not.toContain(secretKey);
      expect(record.detail.issues[0].message).toContain("[REDACTED]");

      // 验证长度已截断（不超过 2100 字符）
      expect(record.detail.raw_text_summary.length).toBeLessThan(2100);
    } finally {
      safeRmSync(tmpRepo);
    }
  });
});
