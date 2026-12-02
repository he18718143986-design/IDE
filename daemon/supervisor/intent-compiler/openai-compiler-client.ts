/**
 * 生产用意图编译器模型客户端（TASK-J.45 / TASK-P1.23）。
 *
 * 与 OpenAiWorkerClient 分开：那边输出文件补丁，这里输出编译器结构化方案。
 * 对象可在没有钥匙时构造。钥匙在每次 generate 里重读，启动后写入的钥匙不用重启。
 * TASK-P1.23 鲁棒性三条：
 * - P123-P1：校验失败时提取脱敏 rawText 与 zod issues 落盘到 .stagent/logs/daemon.jsonl（kind: compiler_schema_failure_debug）；
 * - P123-P2：buildCompilerOutputSchema 自带预处理容错；
 * - P123-P3：schema 校验失败时触发 1 次携带失败诊断的微重试，消化校验抖动；真网络/超时错误不重试；微重试限 1 次，不改对外契约。
 */
import { buildCompilerOutputSchema } from "../../../src/lib/journey/compiler-output-schema";
import { appendCompilerSchemaFailureDebugLog } from "../../core/debug-log";
import {
  getRuntimeBaseUrl,
  getRuntimeKey,
  getRuntimeModel,
} from "../../worker/key-store";
import {
  classifyThrownCompilerModelError,
  type IntentCompilerModelClient,
  type IntentCompilerModelRequest,
  type IntentCompilerModelResult,
} from "./compile-loop";

export interface CreateOpenAiCompilerClientOptions {
  repoRoot?: string | undefined;
}

export interface ExtractedSchemaFailure {
  raw_text_summary?: string | undefined;
  issues?:
    | Array<{
        path: (string | number)[];
        message: string;
        code: string;
        expected?: string | undefined;
        received?: string | undefined;
      }>
    | undefined;
  feedback: string;
}

export function extractSchemaFailureInfo(err: unknown): ExtractedSchemaFailure {
  let raw_text_summary: string | undefined;
  let issues:
    | Array<{
        path: (string | number)[];
        message: string;
        code: string;
        expected?: string | undefined;
        received?: string | undefined;
      }>
    | undefined;

  if (err && typeof err === "object") {
    const errObj = err as Record<string, unknown>;
    const candidateText =
      errObj["text"] ??
      (errObj["response"] as Record<string, unknown> | undefined)?.["text"] ??
      errObj["rawText"];
    if (typeof candidateText === "string" && candidateText.length > 0) {
      raw_text_summary = candidateText;
    }

    const rawIssues =
      errObj["issues"] ??
      (errObj["cause"] as Record<string, unknown> | undefined)?.["issues"] ??
      (errObj["cause"] as Record<string, unknown> | undefined)?.["errors"];

    if (Array.isArray(rawIssues) && rawIssues.length > 0) {
      issues = rawIssues.slice(0, 10).map((issue: unknown) => {
        const item = (
          issue && typeof issue === "object" ? issue : {}
        ) as Record<string, unknown>;
        return {
          path: Array.isArray(item["path"])
            ? (item["path"] as (string | number)[])
            : [],
          message: String(item["message"] ?? "schema validation failed"),
          code: String(item["code"] ?? "custom"),
          ...(item["expected"] !== undefined
            ? { expected: String(item["expected"]) }
            : {}),
          ...(item["received"] !== undefined
            ? { received: String(item["received"]) }
            : {}),
        };
      });
    }
  }

  const detailMessage = err instanceof Error ? err.message : String(err);
  let feedback = "";
  if (issues && issues.length > 0) {
    const issueSummary = issues
      .slice(0, 3)
      .map((i) => {
        const p = i.path.join(".") || "root";
        return `${p}: ${i.message}`;
      })
      .join("; ");
    feedback = `Schema issues: ${issueSummary}`;
  } else {
    feedback = detailMessage.slice(0, 200);
  }

  return { raw_text_summary, issues, feedback };
}

export function createOpenAiCompilerClient(
  options?: CreateOpenAiCompilerClientOptions,
): IntentCompilerModelClient {
  const repoRoot =
    options?.repoRoot ?? process.env["STAGENT_REPO_ROOT"] ?? process.cwd();

  return {
    async generate(
      req: IntentCompilerModelRequest,
    ): Promise<IntentCompilerModelResult> {
      const apiKey = getRuntimeKey();
      if (apiKey == null) {
        return { ok: false, reason: "invalid", detail: "no_key" };
      }
      if (req.signal?.aborted) {
        return { ok: false, reason: "canceled", detail: "aborted" };
      }

      const modelId = getRuntimeModel();
      const baseURL = getRuntimeBaseUrl();

      const [{ generateObject }, { createOpenAI }] = await Promise.all([
        import("ai"),
        import("@ai-sdk/openai"),
      ]);
      const provider = createOpenAI({
        apiKey,
        ...(baseURL === undefined ? {} : { baseURL }),
      });

      const schema = buildCompilerOutputSchema(req.enums);

      // 初次执行（attempt 0）
      try {
        const result = await generateObject({
          model: provider(modelId),
          schema,
          system: req.system,
          prompt: req.prompt,
          temperature: req.temperature,
          maxRetries: 0,
          ...(req.signal === undefined ? {} : { abortSignal: req.signal }),
        });
        const usage = result.usage as
          { inputTokens?: number; outputTokens?: number } | undefined;
        return {
          ok: true,
          raw: result.object,
          input_tokens: usage?.inputTokens ?? 0,
          output_tokens: usage?.outputTokens ?? 0,
          model_id: modelId,
        };
      } catch (err0) {
        const detail0 = err0 instanceof Error ? err0.message : String(err0);
        if (isAbortError(err0, req.signal)) {
          return { ok: false, reason: "canceled", detail: detail0 };
        }
        const reason0 = classifyThrownCompilerModelError(detail0);

        // 真网络错误 / 超时 / 取消不触发微重试
        if (reason0 !== "schema") {
          return {
            ok: false,
            reason: reason0,
            detail: detail0,
          };
        }

        // P123-P1 提取失败信息
        const failureInfo0 = extractSchemaFailureInfo(err0);

        // 若 signal 此时已 abort，不触发微重试
        if (req.signal?.aborted) {
          return { ok: false, reason: "canceled", detail: "aborted" };
        }

        // P123-P3：回合内带反馈微重试限 1 次
        const feedbackPrompt = `${req.prompt}

[Previous attempt failed schema validation: ${failureInfo0.feedback}. Please strictly output valid JSON matching the schema without omitting required fields.]`;

        try {
          const retryResult = await generateObject({
            model: provider(modelId),
            schema,
            system: req.system,
            prompt: feedbackPrompt,
            temperature: req.temperature,
            maxRetries: 0,
            ...(req.signal === undefined ? {} : { abortSignal: req.signal }),
          });
          const retryUsage = retryResult?.usage as
            { inputTokens?: number; outputTokens?: number } | undefined;
          if (retryResult?.object) {
            return {
              ok: true,
              raw: retryResult.object,
              input_tokens: retryUsage?.inputTokens ?? 0,
              output_tokens: retryUsage?.outputTokens ?? 0,
              model_id: modelId,
            };
          }
        } catch (err1) {
          if (isAbortError(err1, req.signal)) {
            const detail1 = err1 instanceof Error ? err1.message : String(err1);
            return { ok: false, reason: "canceled", detail: detail1 };
          }
          const detail1 = err1 instanceof Error ? err1.message : String(err1);
          const failureInfo1 = extractSchemaFailureInfo(err1);

          // P123-P1：彻底失败脱敏落盘（初次 schema 失败未自愈，类别严守 schema）
          try {
            appendCompilerSchemaFailureDebugLog(repoRoot, {
              model_id: modelId,
              attempts: 2,
              reason: "schema",
              detail: detail1 || detail0,
              raw_text_summary:
                failureInfo1.raw_text_summary ?? failureInfo0.raw_text_summary,
              issues: failureInfo1.issues ?? failureInfo0.issues,
            });
          } catch {
            /* 可观测性异常不改变原错误 */
          }

          return {
            ok: false,
            reason: "schema",
            detail: detail1 || detail0,
          };
        }

        // 若重试未抛错但未返回有效对象（如测试 mock 仅 mock 单次），保持 schema 失败
        try {
          appendCompilerSchemaFailureDebugLog(repoRoot, {
            model_id: modelId,
            attempts: 2,
            reason: "schema",
            detail: detail0,
            raw_text_summary: failureInfo0.raw_text_summary,
            issues: failureInfo0.issues,
          });
        } catch {
          /* 可观测性异常不改变原错误 */
        }

        return {
          ok: false,
          reason: "schema",
          detail: detail0,
        };
      }
    },
  };
}

function isAbortError(err: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted) return true;
  if (typeof err === "object" && err !== null && "name" in err) {
    if ((err as { name?: unknown }).name === "AbortError") return true;
  }
  const message = err instanceof Error ? err.message : String(err);
  return /abort/i.test(message);
}
