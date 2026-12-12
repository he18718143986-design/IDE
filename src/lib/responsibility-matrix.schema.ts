import { z } from "zod";

export const RESPONSIBILITY_ROLES = [
  "REQUIREMENTS_AI",
  "SUPERVISOR",
  "ARCHITECT",
  "PLANNER",
  "WORKER",
  "REVIEWER",
  "VERIFIER",
  "MERGER",
  "RELEASE_MANAGER",
  "DAEMON",
  "USER",
] as const;
export const SINGLE_WORKER_REQUIRED_ROLES = ["SUPERVISOR", "WORKER", "DAEMON", "USER"] as const;

export const ResponsibilityPrincipalSchema = z.object({
  principal_id: z.string().trim().min(1).max(128),
  kind: z.enum(["AGENT", "SYSTEM", "HUMAN"]),
  label: z.string().trim().min(1).max(128),
}).strict();

export const ResponsibilityPermissionSchema = z.object({
  read: z.array(z.string().min(1)).default([]),
  write: z.array(z.string().min(1)).default([]),
  execute: z.array(z.string().min(1)).default([]),
  deny: z.array(z.string().min(1)).default([]),
}).strict();

export const ResponsibilityAccountabilitySchema = z.object({
  owns: z.array(z.string().min(1)).default([]),
  accountable_for: z.array(z.string().min(1)).default([]),
}).strict();

export const ResponsibilityAuthoritySchema = z.object({
  can_propose: z.array(z.string().min(1)).default([]),
  can_approve: z.array(z.string().min(1)).default([]),
  can_authorize: z.array(z.string().min(1)).default([]),
  can_revoke: z.array(z.string().min(1)).default([]),
  adr_refs: z.array(z.string().min(1)).optional(),
}).strict();

export const ResponsibilityAssignmentSchema = z.object({
  role: z.enum(RESPONSIBILITY_ROLES),
  principal: ResponsibilityPrincipalSchema,
  permission: ResponsibilityPermissionSchema,
  accountability: ResponsibilityAccountabilitySchema,
  authority: ResponsibilityAuthoritySchema,
}).strict();

export const ResponsibilityMatrixSchema = z.object({
  schema_version: z.literal("1.0.0"),
  mode: z.enum(["SINGLE_WORKER", "MULTI_AGENT"]),
  assignments: z.array(ResponsibilityAssignmentSchema).min(4),
}).strict().superRefine((matrix, ctx) => {
  // One Principal may hold more than one logical Role. Only duplicate assignments
  // of the exact same Role × Principal pair are invalid.
  const assignmentKeys = matrix.assignments.map((entry) => entry.role + ":" + entry.principal.principal_id);
  if (new Set(assignmentKeys).size !== assignmentKeys.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "role/principal assignment must be unique within a matrix" });
  }
  if (matrix.mode === "SINGLE_WORKER") {
    const roles = new Set(matrix.assignments.map((entry) => entry.role));
    for (const role of SINGLE_WORKER_REQUIRED_ROLES) {
      if (!roles.has(role)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "single-worker matrix is missing role " + role });
      }
    }
    if (matrix.assignments.filter((entry) => entry.role === "WORKER").length !== 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "single-worker matrix must contain exactly one WORKER" });
    }
  }
});

export type ResponsibilityMatrix = z.infer<typeof ResponsibilityMatrixSchema>;
export type ResponsibilityAssignment = z.infer<typeof ResponsibilityAssignmentSchema>;

/** Pure v0.1 default. This function does not persist or activate the matrix. */
export function buildDefaultResponsibilityMatrix(): ResponsibilityMatrix {
  return ResponsibilityMatrixSchema.parse({
    schema_version: "1.0.0",
    mode: "SINGLE_WORKER",
    assignments: [
      {
        role: "SUPERVISOR",
        principal: { principal_id: "supervisor-agent", kind: "AGENT", label: "Supervisor" },
        permission: {
          read: ["requirements", "scheme", "project-plan", "contract-draft"],
          write: ["scheme-proposal", "scope-proposal"],
          execute: [],
          deny: ["source-files", "protected-assets", "merge", "release"],
        },
        accountability: {
          owns: ["proposal-quality", "contract-draft-completeness"],
          accountable_for: ["proposal traceability", "acceptance criteria coverage"],
        },
        authority: {
          can_propose: ["scheme", "scope", "acceptance-criteria", "task-decomposition"],
          can_approve: [],
          can_authorize: [],
          can_revoke: [],
        },
      },
      {
        role: "WORKER",
        principal: { principal_id: "worker-default", kind: "AGENT", label: "Single Worker" },
        permission: {
          read: ["bound-contract", "authorized-worktree"],
          write: ["contract-writable-paths"],
          execute: ["contract-verification-aliases"],
          deny: ["scheme", "protected-assets", "contract-authorization", "merge", "release"],
        },
        accountability: {
          owns: ["implementation", "evidence-submission"],
          accountable_for: ["contract acceptance implementation", "accurate work reporting"],
        },
        authority: {
          can_propose: [],
          can_approve: [],
          can_authorize: [],
          can_revoke: [],
        },
      },
      {
        role: "DAEMON",
        principal: { principal_id: "stagent-daemon", kind: "SYSTEM", label: "Daemon / Gateway" },
        permission: {
          read: ["runtime-state", "contract", "evidence"],
          write: ["authorized-control-state", "audit-records", "evidence-validation"],
          execute: ["contract-verification-aliases", "deterministic-gates"],
          deny: ["unapproved-scope-expansion", "user-business-intent-rewrite"],
        },
        accountability: {
          owns: ["authorization-enforcement", "state-machine-integrity", "verification-execution"],
          accountable_for: ["scope enforcement", "audit completeness", "gate decisions"],
        },
        authority: {
          can_propose: [],
          can_approve: ["deterministic-gate-results"],
          can_authorize: ["per-contract-permission-enforcement"],
          can_revoke: ["expired-or-invalid-runtime-authorization"],
        },
      },
      {
        role: "USER",
        principal: { principal_id: "project-user", kind: "HUMAN", label: "Project User" },
        permission: {
          read: ["project", "scheme", "contract", "rfi", "evidence-summary"],
          write: ["business-intent", "approval-decisions", "rfi-answers", "acceptance-confirmations"],
          execute: [],
          deny: ["direct-daemon-state-file-edit"],
        },
        accountability: {
          owns: ["business-intent", "business-priority"],
          accountable_for: ["scope approvals", "clarification decisions", "final acceptance"],
        },
        authority: {
          can_propose: ["requirements-change", "scope-change"],
          can_approve: ["scheme-seal", "contract-start", "scope-change", "rfi-resolution", "playtest-acceptance", "merge", "release"],
          can_authorize: ["protected-resource-access"],
          can_revoke: ["pending-user-approval"],
        },
      },
    ],
  });
}
