import { z } from "zod";

const safeSegment = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9._-]+$/)
  .refine(
    (value) => value !== "." && value !== "..",
    "path segment must not be . or ..",
  );

export const rfiResolutionSchema = z.enum(["CLARIFICATION", "SCOPE_CHANGE"]);
export type RfiResolution = z.infer<typeof rfiResolutionSchema>;

export const rfiStatusSchema = z.enum([
  "OPEN",
  "ANSWERED",
  "REJECTED",
  "CLOSED",
]);
export type RfiStatus = z.infer<typeof rfiStatusSchema>;

export const rfiActorSchema = z.enum(["WORKER", "USER", "DAEMON"]);
export type RfiActor = z.infer<typeof rfiActorSchema>;

export const rfiHistoryEventSchema = z.object({
  event: z.enum(["RAISED", "ANSWERED", "REJECTED", "CLOSED"]),
  at: z.string().datetime(),
  actor: rfiActorSchema,
  note: z.string().max(4000).optional(),
  resolution: rfiResolutionSchema.optional(),
});
export type RfiHistoryEvent = z.infer<typeof rfiHistoryEventSchema>;

export const raiseRfiInputSchema = z.object({
  question: z.string().trim().min(8).max(4000),
  evidence_refs: z
    .array(z.string().trim().min(1).max(1000))
    .max(100)
    .default([]),
  affected_nodes: z
    .array(z.string().trim().min(1).max(200))
    .max(200)
    .default([]),
  impact_assessment: z.string().trim().min(4).max(4000),
});
export type RaiseRfiInput = z.infer<typeof raiseRfiInputSchema>;

export const answerRfiInputSchema = z.object({
  answer: z.string().trim().min(2).max(4000),
  resolution: rfiResolutionSchema,
});
export type AnswerRfiInput = z.infer<typeof answerRfiInputSchema>;

export const rejectRfiInputSchema = z.object({
  reason: z.string().trim().min(2).max(4000),
});

export const rfiSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    rfi_id: z.string().uuid(),
    contract_id: safeSegment,
    raised_by: z.literal("WORKER"),
    question: z.string().min(8).max(4000),
    evidence_refs: z.array(z.string().min(1).max(1000)),
    affected_nodes: z.array(z.string().min(1).max(200)),
    impact_assessment: z.string().min(4).max(4000),
    answer: z.string().nullable(),
    resolution: rfiResolutionSchema.nullable(),
    rejected_reason: z.string().nullable(),
    status: rfiStatusSchema,
    /** RFI is a clarification record, never an authorization primitive. */
    authorization_granted: z.literal(false),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
    history: z.array(rfiHistoryEventSchema).min(1),
  })
  .superRefine((record, ctx) => {
    if (
      record.status === "OPEN" &&
      (record.answer !== null ||
        record.resolution !== null ||
        record.rejected_reason !== null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "OPEN RFI cannot have an answer, resolution, or rejection reason",
      });
    }
    if (
      record.status === "ANSWERED" &&
      (!record.answer || !record.resolution || record.rejected_reason !== null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "ANSWERED RFI requires answer and resolution only",
      });
    }
    if (
      record.status === "REJECTED" &&
      (!record.rejected_reason ||
        record.answer !== null ||
        record.resolution !== null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "REJECTED RFI requires a rejection reason and no answer",
      });
    }
    if (record.status === "CLOSED") {
      const wasAnswered =
        record.answer !== null &&
        record.resolution !== null &&
        record.rejected_reason === null;
      const wasRejected =
        record.rejected_reason !== null &&
        record.answer === null &&
        record.resolution === null;
      if (!wasAnswered && !wasRejected) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "CLOSED RFI must preserve either its answer/resolution or rejection reason",
        });
      }
    }
    if (record.authorization_granted !== false) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "RFI records can never grant authorization",
      });
    }
  });
export type RfiRecord = z.infer<typeof rfiSchema>;

export class RfiTransitionError extends Error {
  readonly code = "E_RFI_TRANSITION";
  constructor(message: string) {
    super(message);
    this.name = "RfiTransitionError";
  }
}

export function createRfiRecord(input: {
  rfi_id: string;
  contract_id: string;
  raised_by: "WORKER";
  request: RaiseRfiInput;
  at: string;
}): RfiRecord {
  return rfiSchema.parse({
    schema_version: "1.0.0",
    rfi_id: input.rfi_id,
    contract_id: input.contract_id,
    raised_by: input.raised_by,
    question: input.request.question,
    evidence_refs: [...input.request.evidence_refs],
    affected_nodes: [...input.request.affected_nodes],
    impact_assessment: input.request.impact_assessment,
    answer: null,
    resolution: null,
    rejected_reason: null,
    status: "OPEN",
    authorization_granted: false,
    created_at: input.at,
    updated_at: input.at,
    history: [
      {
        event: "RAISED",
        at: input.at,
        actor: "WORKER",
        note: input.request.question,
      },
    ],
  });
}

export function answerRfiRecord(
  current: RfiRecord,
  input: AnswerRfiInput,
  at: string,
): RfiRecord {
  if (current.status !== "OPEN")
    throw new RfiTransitionError(`Cannot answer RFI in ${current.status}`);
  return rfiSchema.parse({
    ...current,
    answer: input.answer,
    resolution: input.resolution,
    rejected_reason: null,
    status: "ANSWERED",
    authorization_granted: false,
    updated_at: at,
    history: [
      ...current.history,
      {
        event: "ANSWERED",
        at,
        actor: "USER",
        note: input.answer,
        resolution: input.resolution,
      },
    ],
  });
}

export function rejectRfiRecord(
  current: RfiRecord,
  reason: string,
  at: string,
): RfiRecord {
  if (current.status !== "OPEN")
    throw new RfiTransitionError(`Cannot reject RFI in ${current.status}`);
  const note = reason.trim();
  if (note.length < 2)
    throw new RfiTransitionError("A rejection reason is required");
  return rfiSchema.parse({
    ...current,
    answer: null,
    resolution: null,
    rejected_reason: note,
    status: "REJECTED",
    authorization_granted: false,
    updated_at: at,
    history: [
      ...current.history,
      { event: "REJECTED", at, actor: "USER", note },
    ],
  });
}

export function closeRfiRecord(current: RfiRecord, at: string): RfiRecord {
  if (current.status !== "ANSWERED" && current.status !== "REJECTED") {
    throw new RfiTransitionError(`Cannot close RFI in ${current.status}`);
  }
  return rfiSchema.parse({
    ...current,
    status: "CLOSED",
    authorization_granted: false,
    updated_at: at,
    history: [...current.history, { event: "CLOSED", at, actor: "USER" }],
  });
}
