import { z } from "zod";

export const RFI_SCHEMA_VERSION = "1.0.0" as const;

export const RfiContractIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, "contract_id contains unsupported characters");

export const RfiIdSchema = z.string().uuid();

export const RfiKindSchema = z.enum(["CLARIFICATION", "SCOPE_CHANGE"]);
export const RfiStateSchema = z.enum([
  "OPEN",
  "ANSWERED",
  "REJECTED",
  "CLOSED",
]);
export const RfiResolutionSchema = z.enum(["CLARIFICATION", "SCOPE_CHANGE"]);

export const RfiHistoryEntrySchema = z
  .object({
    event: z.enum(["OPENED", "ANSWERED", "REJECTED", "CLOSED"]),
    actor: z.enum(["WORKER", "USER"]),
    at: z.string().datetime(),
    detail: z.string().max(2000).optional(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    const expectedActor = entry.event === "OPENED" ? "WORKER" : "USER";
    if (entry.actor !== expectedActor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["actor"],
        message: `${entry.event} events must be recorded by ${expectedActor}`,
      });
    }
  });

export const RfiRecordSchema = z
  .object({
    schema_version: z.literal(RFI_SCHEMA_VERSION),
    rfi_id: RfiIdSchema,
    contract_id: RfiContractIdSchema,
    kind: RfiKindSchema,
    question: z.string().min(1).max(4000),
    impact_assessment: z.string().min(1).max(4000),
    affected_nodes: z.array(z.string().min(1).max(128)).max(100),
    evidence_refs: z.array(z.string().min(1).max(256)).max(100),
    state: RfiStateSchema,
    created_at: z.string().datetime(),
    created_by: z.literal("WORKER"),
    answer: z.string().min(1).max(8000).optional(),
    resolution: RfiResolutionSchema.optional(),
    answered_at: z.string().datetime().optional(),
    answered_by: z.literal("USER").optional(),
    rejection_reason: z.string().min(1).max(4000).optional(),
    rejected_at: z.string().datetime().optional(),
    rejected_by: z.literal("USER").optional(),
    closed_at: z.string().datetime().optional(),
    closed_by: z.literal("USER").optional(),
    history: z.array(RfiHistoryEntrySchema).min(1).max(100),
  })
  .strict()
  .superRefine((rfi, ctx) => {
    if (rfi.history[0]?.event !== "OPENED") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["history", 0, "event"],
        message: "RFI history must begin with OPENED",
      });
    }
    const lastEvent = rfi.history[rfi.history.length - 1]?.event;
    const expectedLastEvent = {
      OPEN: "OPENED",
      ANSWERED: "ANSWERED",
      REJECTED: "REJECTED",
      CLOSED: "CLOSED",
    }[rfi.state];
    if (lastEvent !== expectedLastEvent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["history"],
        message: `RFI history must end with ${expectedLastEvent}`,
      });
    }
    if (
      rfi.state === "ANSWERED" &&
      (!rfi.answer ||
        !rfi.resolution ||
        !rfi.answered_at ||
        rfi.answered_by !== "USER")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["state"],
        message: "ANSWERED RFI requires a user answer and resolution",
      });
    }
    const rejectedMetadataMissing =
      !rfi.rejection_reason ||
      !rfi.rejected_at ||
      rfi.rejected_by !== "USER";
    if (rfi.state === "REJECTED" && rejectedMetadataMissing) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["state"],
        message: "REJECTED RFI requires a user rejection reason",
      });
    }
    if (
      rfi.state === "CLOSED" &&
      (!rfi.closed_at || rfi.closed_by !== "USER")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["state"],
        message: "CLOSED RFI requires closed_at",
      });
    }
  });

export type RfiRecord = z.infer<typeof RfiRecordSchema>;
export type RfiState = z.infer<typeof RfiStateSchema>;
export type RfiKind = z.infer<typeof RfiKindSchema>;
export type RfiResolution = z.infer<typeof RfiResolutionSchema>;

export const StagentRaiseRfiSchema = z
  .object({
    kind: RfiKindSchema,
    question: z.string().trim().min(1).max(4000),
    impact_assessment: z.string().trim().min(1).max(4000),
    affected_nodes: z
      .array(z.string().trim().min(1).max(128))
      .max(100)
      .default([]),
    evidence_refs: z
      .array(z.string().trim().min(1).max(256))
      .max(100)
      .default([]),
  })
  .strict();

export type StagentRaiseRfiInput = z.input<typeof StagentRaiseRfiSchema>;

export const RfiAnswerInputSchema = z
  .object({
    answer: z.string().trim().min(1).max(8000),
    resolution: RfiResolutionSchema,
  })
  .strict();

export type RfiAnswerInput = z.infer<typeof RfiAnswerInputSchema>;

export const RfiRejectInputSchema = z
  .object({
    reason: z.string().trim().min(1).max(4000),
  })
  .strict();

export type RfiRejectInput = z.infer<typeof RfiRejectInputSchema>;

export class RfiIllegalTransitionError extends Error {
  readonly code = "E_RFI_ILLEGAL_TRANSITION";

  constructor(from: RfiState, action: RfiTransitionAction["action"]) {
    super(`RFI transition is not allowed: ${from} -> ${action}`);
    this.name = "RfiIllegalTransitionError";
  }
}

export class RfiNotFoundError extends Error {
  readonly code = "E_RFI_NOT_FOUND";

  constructor(contractId: string, rfiId: string) {
    super(`RFI ${rfiId} was not found for contract ${contractId}`);
    this.name = "RfiNotFoundError";
  }
}

export type RfiTransitionAction =
  | { action: "ANSWER"; answer: string; resolution: RfiResolution; at?: string }
  | { action: "REJECT"; reason: string; at?: string }
  | { action: "CLOSE"; at?: string };

/** 纯状态机：只接受 OPEN→ANSWERED|REJECTED、ANSWERED|REJECTED→CLOSED。 */
export function transitionRfi(
  current: RfiRecord,
  transition: RfiTransitionAction,
): RfiRecord {
  const at = transition.at ?? new Date().toISOString();
  let next: RfiRecord;

  if (current.state === "OPEN" && transition.action === "ANSWER") {
    next = {
      ...current,
      state: "ANSWERED",
      answer: transition.answer.trim(),
      resolution: transition.resolution,
      answered_at: at,
      answered_by: "USER",
      history: [
        ...current.history,
        {
          event: "ANSWERED",
          actor: "USER",
          at,
          detail: transition.resolution,
        },
      ],
    };
  } else if (current.state === "OPEN" && transition.action === "REJECT") {
    next = {
      ...current,
      state: "REJECTED",
      rejection_reason: transition.reason.trim(),
      rejected_at: at,
      rejected_by: "USER",
      history: [
        ...current.history,
        {
          event: "REJECTED",
          actor: "USER",
          at,
          detail: transition.reason.trim(),
        },
      ],
    };
  } else if (
    (current.state === "ANSWERED" || current.state === "REJECTED") &&
    transition.action === "CLOSE"
  ) {
    next = {
      ...current,
      state: "CLOSED",
      closed_at: at,
      closed_by: "USER",
      history: [...current.history, { event: "CLOSED", actor: "USER", at }],
    };
  } else {
    throw new RfiIllegalTransitionError(current.state, transition.action);
  }

  return RfiRecordSchema.parse(next);
}
