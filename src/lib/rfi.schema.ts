import { z } from "zod";

export const RFI_RESOLUTIONS = ["CLARIFICATION", "SCOPE_CHANGE"] as const;
export const RFI_STATUSES = ["OPEN", "ANSWERED", "REJECTED", "CLOSED"] as const;

const safeId = z.string().min(1).max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)
  .refine((value) => !value.includes(".."), "path traversal is not allowed");

export const RfiHistoryEntrySchema = z.object({
  at: z.string().datetime(),
  actor: z.enum(["worker", "user", "system"]),
  action: z.enum(["OPENED", "ANSWERED", "REJECTED", "CLOSED"]),
  note: z.string().max(4000).optional(),
}).strict();

export const RfiSchema = z.object({
  schema_version: z.literal("1.0.0"),
  rfi_id: safeId,
  contract_id: safeId,
  raised_by: z.enum(["worker", "supervisor", "user"]),
  question: z.string().trim().min(1).max(4000),
  evidence_refs: z.array(z.string().min(1).max(512)).max(100).default([]),
  affected_nodes: z.array(z.string().min(1).max(256)).max(100).default([]),
  impact_assessment: z.string().max(4000).default(""),
  answer: z.string().max(8000).optional(),
  resolution: z.enum(RFI_RESOLUTIONS).optional(),
  rejection_reason: z.string().max(4000).optional(),
  status: z.enum(RFI_STATUSES),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  history: z.array(RfiHistoryEntrySchema).min(1),
}).strict().superRefine((rfi, ctx) => {
  const actions = rfi.history.map((entry) => entry.action);
  if (actions[0] !== "OPENED") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "RFI history must start with OPENED" });
  }
  if (rfi.created_at !== rfi.history[0]?.at) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "created_at must match the opening event" });
  }
  if (rfi.updated_at !== rfi.history[rfi.history.length - 1]?.at) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "updated_at must match the latest history event" });
  }

  for (let index = 1; index < actions.length; index += 1) {
    const previous = actions[index - 1];
    const current = actions[index];
    const legal = (previous === "OPENED" && (current === "ANSWERED" || current === "REJECTED")) ||
      ((previous === "ANSWERED" || previous === "REJECTED") && current === "CLOSED");
    if (!legal) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "RFI history contains an illegal state transition" });
      break;
    }
  }

  const hasAnswerEvent = actions.includes("ANSWERED");
  const hasRejectEvent = actions.includes("REJECTED");
  if (hasAnswerEvent && hasRejectEvent) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "RFI cannot be both answered and rejected" });
  }
  if (hasAnswerEvent !== (typeof rfi.answer === "string" && rfi.answer.trim().length > 0 && rfi.resolution !== undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "answer and resolution must exist exactly when an answer event exists" });
  }
  if (!hasAnswerEvent && (rfi.answer !== undefined || rfi.resolution !== undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "unanswered RFI cannot carry an answer or resolution" });
  }

  const last = actions[actions.length - 1];
  const expectedLast: Record<RfiStatus, string> = {
    OPEN: "OPENED",
    ANSWERED: "ANSWERED",
    REJECTED: "REJECTED",
    CLOSED: "CLOSED",
  };
  if (last !== expectedLast[rfi.status]) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "RFI status does not match its latest history event" });
  }
  if (rfi.status === "CLOSED" && actions[actions.length - 2] !== "ANSWERED" && actions[actions.length - 2] !== "REJECTED") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "CLOSED must follow ANSWERED or REJECTED" });
  }
  if (rfi.status === "REJECTED" || (rfi.status === "CLOSED" && actions[actions.length - 2] === "REJECTED")) {
    if (rfi.answer !== undefined || rfi.resolution !== undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "rejected RFI cannot carry an answer or resolution" });
    }
  }
});

export type Rfi = z.infer<typeof RfiSchema>;
export type RfiResolution = (typeof RFI_RESOLUTIONS)[number];
export type RfiStatus = (typeof RFI_STATUSES)[number];
export type RfiRaisedBy = Rfi["raised_by"];
export type RfiTransitionEvent =
  | { type: "ANSWER"; actor: "user"; answer: string; resolution: RfiResolution }
  | { type: "REJECT"; actor: "user"; reason?: string }
  | { type: "CLOSE"; actor: "user" };

export const E_RFI_ILLEGAL_TRANSITION = "E_RFI_ILLEGAL_TRANSITION";

export class RfiTransitionError extends Error {
  readonly code = E_RFI_ILLEGAL_TRANSITION;
  constructor(message: string) {
    super(message);
    this.name = "RfiTransitionError";
  }
}

/** Pure append-only state transition; contract and execution authorization are intentionally absent. */
export function transitionRfi(rfiInput: Rfi, event: RfiTransitionEvent, at = new Date().toISOString()): Rfi {
  const current = RfiSchema.parse(rfiInput);
  let next: Rfi;
  if (event.type === "ANSWER") {
    if (current.status !== "OPEN") throw new RfiTransitionError("cannot answer RFI from " + current.status);
    const answer = event.answer.trim();
    if (!answer) throw new RfiTransitionError("answer cannot be empty");
    next = { ...current, answer, resolution: event.resolution, status: "ANSWERED" };
  } else if (event.type === "REJECT") {
    if (current.status !== "OPEN") throw new RfiTransitionError("cannot reject RFI from " + current.status);
    next = { ...current, ...(event.reason?.trim() ? { rejection_reason: event.reason.trim() } : {}), status: "REJECTED" };
  } else {
    if (current.status !== "ANSWERED" && current.status !== "REJECTED") {
      throw new RfiTransitionError("cannot close RFI from " + current.status);
    }
    next = { ...current, status: "CLOSED" };
  }
  const action = event.type === "ANSWER" ? "ANSWERED" : event.type === "REJECT" ? "REJECTED" : "CLOSED";
  const note = event.type === "ANSWER"
    ? event.resolution + ": " + event.answer.trim()
    : event.type === "REJECT" ? event.reason?.trim() : undefined;
  return RfiSchema.parse({
    ...next,
    updated_at: at,
    history: [...current.history, { at, actor: event.actor, action, ...(note ? { note } : {}) }],
  });
}
