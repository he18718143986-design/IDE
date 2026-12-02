/**
 * TASK-P1.23 专项测试：意图编译器鲁棒性三条（P123-P1～P123-P4）。
 * 覆盖：
 * 1. P123-P1 可观测性：rawText 摘要与 zod issues 脱敏落盘 daemon.jsonl（kind: compiler_schema_failure_debug）；
 * 2. P123-P2 Schema 预处理容错：undefined 回填 null、evidence 字符串数组包装、剥离无害多余字段；
 * 3. P123-P3 回合内带反馈微重试：第 1 次失败携带诊断自愈、真网络错误不重试、重试限 1 次。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { safeRmSync } from "../helpers/tmp";
import {
  buildCompilerOutputSchema,
  assembleCompilerOutput,
  type CompilerSchemaEnums,
} from "../../src/lib/journey/compiler-output-schema";
import {
  createOpenAiCompilerClient,
  extractSchemaFailureInfo,
} from "../../daemon/supervisor/intent-compiler/openai-compiler-client";
import { clearRuntimeKey, setRuntimeKey } from "../../daemon/worker/key-store";
import type { IntentCompilerModelRequest } from "../../daemon/supervisor/intent-compiler/compile-loop";

const h = vi.hoisted(() => ({
  generateObject: vi.fn(),
  createOpenAI: vi.fn(),
}));

vi.mock("ai", () => ({
  generateObject: h.generateObject,
}));

vi.mock("@ai-sdk/openai", () => ({
  createOpenAI: h.createOpenAI,
}));

const enums: CompilerSchemaEnums = {
  ua: ["U1"],
  ub: ["U1"],
  ids: [],
  rej: [],
};

const makeRequest = (): IntentCompilerModelRequest => ({
  system: "system prompt",
  prompt: "用户说：我要一个任务看板",
  enums,
  temperature: 0,
});

describe("P1.23 意图编译器鲁棒性三条专项", () => {
  beforeEach(() => {
    clearRuntimeKey();
    h.generateObject.mockReset();
    h.createOpenAI.mockReset();
    h.createOpenAI.mockImplementation(
      (opts: { apiKey: string; baseURL?: string }) => (modelId: string) => ({
        modelId,
        apiKey: opts.apiKey,
        baseURL: opts.baseURL,
      }),
    );
  });

  afterEach(() => {
    clearRuntimeKey();
  });

  describe("P123-P2：Schema 预处理容错与验收语义不变量", () => {
    it("容错：undefined 自动回填 null（revival 与 project_anchor）并通过校验", () => {
      const schema = buildCompilerOutputSchema(enums);
      const raw = {
        quotes: [{ qid: "q1", from: "U1", text: "任务看板" }],
        ops: [
          {
            op: "upsert_module",
            source: "user_said",
            item: {
              id: "new:board",
              name: "看板",
              purpose: "展示状态",
              user_visible: true,
              kind: "new" as const,
              // project_anchor 省略 (undefined)
            },
            evidence: [{ qid: "q1" }],
            // revival 省略 (undefined)
          },
        ],
      };
      const parsed = schema.safeParse(raw);
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      const op = parsed.data.ops[0] as unknown as Record<string, unknown>;
      const item = op["item"] as Record<string, unknown>;
      expect(op["revival"]).toBeNull();
      expect(item["project_anchor"]).toBeNull();
    });

    it("容错：evidence 兼容字符串数组自动包装为 [{ qid: string }]", () => {
      const schema = buildCompilerOutputSchema(enums);
      const raw = {
        quotes: [{ qid: "q1", from: "U1", text: "任务看板" }],
        ops: [
          {
            op: "upsert_module",
            source: "user_said",
            item: {
              id: "new:board",
              name: "看板",
              purpose: "展示状态",
              user_visible: true,
              kind: "new" as const,
              project_anchor: null,
            },
            evidence: ["q1"], // 字符串数组
            revival: null,
          },
        ],
      };
      const parsed = schema.safeParse(raw);
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      const op = parsed.data.ops[0] as unknown as Record<string, unknown>;
      expect(op["evidence"]).toEqual([{ qid: "q1" }]);
    });

    it("容错：剥离顶层与 op 内部无害多余字段（thinking, notes, explanation）", () => {
      const schema = buildCompilerOutputSchema(enums);
      const raw = {
        thinking: "模型思考步骤",
        notes: "用户要看板",
        quotes: [{ qid: "q1", from: "U1", text: "任务看板" }],
        ops: [
          {
            op: "upsert_module",
            source: "user_said",
            explanation: "添加看板模块",
            item: {
              id: "new:board",
              name: "看板",
              purpose: "展示状态",
              user_visible: true,
              kind: "new" as const,
              project_anchor: null,
              comment: "内部注释",
            },
            evidence: [{ qid: "q1" }],
            revival: null,
          },
        ],
      };
      const parsed = schema.safeParse(raw);
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      expect(
        (parsed.data as unknown as Record<string, unknown>)["thinking"],
      ).toBeUndefined();
      expect(
        (parsed.data as unknown as Record<string, unknown>)["notes"],
      ).toBeUndefined();
    });

    it("不变量：禁忌字段（partner_hint / base_revision）不被预处理吃掉，维持组装拒绝", () => {
      const aliasMap = new Map([["U1", "T1"]]);
      const batch = { batchAliases: ["U1"], batchTurnIds: ["T1"] };
      const rawWithPartnerHint = {
        partner_hint: "越权回流",
        quotes: [{ qid: "q1", from: "U1", text: "任务看板" }],
        ops: [
          {
            op: "upsert_module",
            source: "user_said",
            item: {
              id: "new:board",
              name: "看板",
              purpose: "展示状态",
              user_visible: true,
              kind: "new" as const,
              project_anchor: null,
            },
            evidence: [{ qid: "q1" }],
            revival: null,
          },
        ],
      };
      const res = assembleCompilerOutput(
        rawWithPartnerHint,
        aliasMap,
        1,
        batch,
        enums,
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.subreason).toBe("assemble.partner_hint_forbidden");
      }
    });

    it("不变量：必填业务字段缺失依然拒绝（fail-closed）", () => {
      const schema = buildCompilerOutputSchema(enums);
      const rawWithoutName = {
        quotes: [{ qid: "q1", from: "U1", text: "任务看板" }],
        ops: [
          {
            op: "upsert_module",
            source: "user_said",
            item: {
              id: "new:board",
              // 缺少 name
              purpose: "展示状态",
              user_visible: true,
              kind: "new" as const,
              project_anchor: null,
            },
            evidence: [{ qid: "q1" }],
            revival: null,
          },
        ],
      };
      expect(schema.safeParse(rawWithoutName).success).toBe(false);
    });
  });

  describe("P123-P3：回合内带反馈微重试机制", () => {
    it("自愈：第 1 次 schema 失败，第 2 次微重试携带诊断自愈成功", async () => {
      setRuntimeKey("sk-test-key", "test-model");
      const schemaErr = new Error(
        "No object generated: response did not match schema.",
      );
      (schemaErr as unknown as Record<string, unknown>)["issues"] = [
        {
          path: ["ops", 0, "revival"],
          message: "Missing required field",
          code: "invalid_type",
        },
      ];
      (schemaErr as unknown as Record<string, unknown>)["text"] =
        '{"quotes":[],"ops":[]}';

      h.generateObject.mockRejectedValueOnce(schemaErr).mockResolvedValueOnce({
        object: { marker: "healed_output" },
        usage: { inputTokens: 10, outputTokens: 20 },
      });

      const client = createOpenAiCompilerClient();
      const res = await client.generate(makeRequest());

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.raw).toEqual({ marker: "healed_output" });
        expect(res.model_id).toBe("test-model");
      }
      expect(h.generateObject).toHaveBeenCalledTimes(2);

      const secondCallPrompt = (
        h.generateObject.mock.calls[1]![0] as { prompt: string }
      ).prompt;
      expect(secondCallPrompt).toContain(
        "Previous attempt failed schema validation",
      );
      expect(secondCallPrompt).toContain("ops.0.revival");
    });

    it("真网络错误不触发微重试，只调用 1 次", async () => {
      setRuntimeKey("sk-test-key", "test-model");
      h.generateObject.mockRejectedValue(
        new Error("connect ECONNREFUSED 127.0.0.1:443"),
      );

      const client = createOpenAiCompilerClient();
      const res = await client.generate(makeRequest());

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toBe("network");
        expect(res.detail).toContain("ECONNREFUSED");
      }
      expect(h.generateObject).toHaveBeenCalledTimes(1);
    });

    it("重试限 1 次：连续失败后立即返回 schema，严禁循环", async () => {
      setRuntimeKey("sk-test-key", "test-model");
      h.generateObject.mockRejectedValue(
        new Error("No object generated: response did not match schema."),
      );

      const client = createOpenAiCompilerClient();
      const res = await client.generate(makeRequest());

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(!res.ok && res.reason).toBe("schema");
      }
      expect(h.generateObject).toHaveBeenCalledTimes(2);
    });
  });

  describe("P123-P1：可观测性与密钥脱敏落盘", () => {
    it("彻底失败时脱敏落盘 daemon.jsonl（kind: compiler_schema_failure_debug）", async () => {
      const tmpRepo = fs.mkdtempSync(
        path.join(os.tmpdir(), "stagent-p123-test-"),
      );
      try {
        const secretKey = "sk-super-secret-key-abcdef";
        setRuntimeKey(secretKey, "test-model");

        const schemaErr = new Error(
          `TypeValidationError with key: ${secretKey}`,
        );
        (schemaErr as unknown as Record<string, unknown>)["text"] =
          `{"raw":"leaked ${secretKey}"}`;
        (schemaErr as unknown as Record<string, unknown>)["issues"] = [
          {
            path: ["ops", 0, "item", "name"],
            message: `Invalid input with ${secretKey}`,
            code: "invalid_type",
          },
        ];

        h.generateObject.mockRejectedValue(schemaErr);

        const client = createOpenAiCompilerClient({ repoRoot: tmpRepo });
        const res = await client.generate(makeRequest());

        expect(res.ok).toBe(false);
        expect(!res.ok && res.reason).toBe("schema");

        const logFile = path.join(tmpRepo, ".stagent", "logs", "daemon.jsonl");
        expect(fs.existsSync(logFile)).toBe(true);

        const lines = fs.readFileSync(logFile, "utf8").trim().split("\n");
        const debugRecord = JSON.parse(lines[lines.length - 1]!);

        expect(debugRecord.kind).toBe("compiler_schema_failure_debug");
        expect(debugRecord.level).toBe("warn");
        expect(debugRecord.detail.model_id).toBe("test-model");
        expect(debugRecord.detail.attempts).toBe(2);
        expect(debugRecord.detail.reason).toBe("schema");

        // 密钥脱敏验证
        expect(debugRecord.detail.detail).not.toContain(secretKey);
        expect(debugRecord.detail.detail).toContain("[REDACTED]");
        expect(debugRecord.detail.raw_text_summary).not.toContain(secretKey);
        expect(debugRecord.detail.raw_text_summary).toContain("[REDACTED]");
        expect(debugRecord.detail.issues[0].message).not.toContain(secretKey);
        expect(debugRecord.detail.issues[0].message).toContain("[REDACTED]");
        expect(debugRecord.detail.issues[0].path).toEqual([
          "ops",
          0,
          "item",
          "name",
        ]);
      } finally {
        safeRmSync(tmpRepo);
      }
    });

    it("extractSchemaFailureInfo 正确提取 rawText 与 issues 结构", () => {
      const err = {
        message: "Validation failed",
        text: '{"some":"raw"}',
        issues: [{ path: ["ops", 0], message: "required", code: "custom" }],
      };
      const info = extractSchemaFailureInfo(err);
      expect(info.raw_text_summary).toBe('{"some":"raw"}');
      expect(info.issues).toHaveLength(1);
      expect(info.feedback).toContain("ops.0: required");
    });
  });
});
