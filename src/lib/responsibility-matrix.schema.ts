import { z } from "zod";

export const responsibilityRoleSchema = z.enum([
  "SUPERVISOR",
  "WORKER",
  "DAEMON",
  "USER",
]);
export type ResponsibilityRole = z.infer<typeof responsibilityRoleSchema>;

export const responsibilityPrincipalSchema = z.object({
  kind: z.enum(["AGENT", "SYSTEM", "HUMAN"]),
  id: z.string().trim().min(1).max(160),
});
export type ResponsibilityPrincipal = z.infer<
  typeof responsibilityPrincipalSchema
>;

export const responsibilityPermissionSchema = z.enum([
  "READ_REQUIREMENTS",
  "READ_SCHEME",
  "PROPOSE_SCHEME",
  "PROPOSE_CONTRACT",
  "READ_CONTRACT_SCOPE",
  "READ_WORKTREE",
  "WRITE_WITHIN_SCOPE",
  "RUN_ALLOWED_COMMANDS",
  "RAISE_RFI",
  "ANSWER_RFI",
  "RUN_VERIFICATION",
  "PERSIST_EVIDENCE",
  "ENFORCE_POLICY",
  "CONTROL_LIFECYCLE",
  "APPROVE_CONTRACT",
  "AUTHORIZE_PROTECTED_ASSET",
  "ACCEPT_DELIVERY",
]);
export type ResponsibilityPermission = z.infer<
  typeof responsibilityPermissionSchema
>;

export const responsibilityAuthoritySchema = z.enum([
  "PROPOSE",
  "APPROVE",
  "REJECT",
  "ADJUDICATE",
  "TRIGGER_VERIFIED_TRANSITION",
  "AUTHORIZE_PROTECTED_ASSET",
  "ACCEPT_DELIVERY",
]);
export type ResponsibilityAuthority = z.infer<
  typeof responsibilityAuthoritySchema
>;

export const responsibilityEntrySchema = z.object({
  entry_id: z.string().trim().min(1).max(160),
  scope: z.enum(["SYSTEM", "CONTRACT"]),
  role: responsibilityRoleSchema,
  principal: responsibilityPrincipalSchema,
  permissions: z.array(responsibilityPermissionSchema),
  accountability: z.array(z.string().trim().min(1).max(500)).min(1),
  authority: z.array(responsibilityAuthoritySchema),
});
export type ResponsibilityEntry = z.infer<typeof responsibilityEntrySchema>;

export const responsibilityMatrixSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    matrix_id: z.string().trim().min(1).max(160),
    mode: z.enum(["SINGLE_WORKER", "MULTI_AGENT"]),
    activation: z.literal("DESCRIPTIVE_ONLY"),
    generated_at: z.string().datetime(),
    entries: z.array(responsibilityEntrySchema).min(4),
  })
  .superRefine((matrix, ctx) => {
    const entryIds = new Set<string>();
    const rolePrincipals = new Set<string>();
    for (const [index, entry] of matrix.entries.entries()) {
      if (entryIds.has(entry.entry_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entries", index, "entry_id"],
          message: "entry_id must be unique",
        });
      }
      entryIds.add(entry.entry_id);
      const binding = `${entry.role}:${entry.principal.kind}:${entry.principal.id}`;
      if (rolePrincipals.has(binding)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entries", index, "principal"],
          message: "role/principal binding must be unique",
        });
      }
      rolePrincipals.add(binding);

      const expectedKind =
        entry.role === "USER"
          ? "HUMAN"
          : entry.role === "DAEMON"
            ? "SYSTEM"
            : "AGENT";
      if (entry.principal.kind !== expectedKind) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entries", index, "principal", "kind"],
          message: `${entry.role} must bind to a ${expectedKind} principal`,
        });
      }
    }

    if (matrix.mode === "SINGLE_WORKER") {
      const roles = new Set(matrix.entries.map((entry) => entry.role));
      for (const role of ["SUPERVISOR", "WORKER", "DAEMON", "USER"] as const) {
        if (!roles.has(role)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["entries"],
            message: `single-worker matrix missing ${role}`,
          });
        }
      }
    }
  });
export type ResponsibilityMatrix = z.infer<typeof responsibilityMatrixSchema>;

/** v0.1 descriptive default: four principals, no Gateway enforcement. */
export function defaultSingleWorkerResponsibilityMatrix(
  generatedAt = new Date().toISOString(),
): ResponsibilityMatrix {
  return responsibilityMatrixSchema.parse({
    schema_version: "1.0.0",
    matrix_id: "default-single-worker",
    mode: "SINGLE_WORKER",
    activation: "DESCRIPTIVE_ONLY",
    generated_at: generatedAt,
    entries: [
      {
        entry_id: "system-supervisor",
        scope: "SYSTEM",
        role: "SUPERVISOR",
        principal: { kind: "AGENT", id: "supervisor:default" },
        permissions: [
          "READ_REQUIREMENTS",
          "READ_SCHEME",
          "PROPOSE_SCHEME",
          "PROPOSE_CONTRACT",
        ],
        accountability: ["方案与合同提案的完整性及需求依据"],
        authority: ["PROPOSE"],
      },
      {
        entry_id: "system-worker",
        scope: "SYSTEM",
        role: "WORKER",
        principal: { kind: "AGENT", id: "worker:default" },
        permissions: [
          "READ_CONTRACT_SCOPE",
          "READ_WORKTREE",
          "WRITE_WITHIN_SCOPE",
          "RUN_ALLOWED_COMMANDS",
          "RAISE_RFI",
        ],
        accountability: ["授权范围内的实现、施工自测与 RFI 原始记录"],
        authority: [],
      },
      {
        entry_id: "system-daemon",
        scope: "SYSTEM",
        role: "DAEMON",
        principal: { kind: "SYSTEM", id: "daemon:local" },
        permissions: [
          "READ_REQUIREMENTS",
          "READ_SCHEME",
          "READ_CONTRACT_SCOPE",
          "READ_WORKTREE",
          "RUN_VERIFICATION",
          "PERSIST_EVIDENCE",
          "ENFORCE_POLICY",
          "CONTROL_LIFECYCLE",
        ],
        accountability: ["确定性门禁、物理验证、审计记录与状态转换"],
        authority: ["ADJUDICATE", "TRIGGER_VERIFIED_TRANSITION"],
      },
      {
        entry_id: "system-user",
        scope: "SYSTEM",
        role: "USER",
        principal: { kind: "HUMAN", id: "user:owner" },
        permissions: [
          "READ_REQUIREMENTS",
          "READ_SCHEME",
          "ANSWER_RFI",
          "APPROVE_CONTRACT",
          "AUTHORIZE_PROTECTED_ASSET",
          "ACCEPT_DELIVERY",
        ],
        accountability: ["业务意图确认、受保护资产授权与交付接受"],
        authority: [
          "APPROVE",
          "REJECT",
          "AUTHORIZE_PROTECTED_ASSET",
          "ACCEPT_DELIVERY",
        ],
      },
    ],
  });
}
