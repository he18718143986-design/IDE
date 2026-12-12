import { z } from "zod";

export const RESPONSIBILITY_MATRIX_SCHEMA_VERSION = "1.0.0" as const;

export const ResponsibilityRoleSchema = z.enum([
  "SUPERVISOR",
  "WORKER",
  "DAEMON",
  "USER",
]);

export const ResponsibilityPrincipalSchema = z
  .object({
    principal_id: z.string().trim().min(1).max(128),
    display_name: z.string().trim().min(1).max(128),
    worker_id: z.string().trim().min(1).max(128).optional(),
  })
  .strict();

export const ResponsibilityAuthoritySchema = z
  .object({
    summary: z.string().trim().min(1).max(2000),
    /** 权限来源 ADR 可选；矩阵本身不创建或授予任何新权限。 */
    adr_ref: z.string().trim().min(1).max(256).optional(),
  })
  .strict();

export const ResponsibilityMatrixEntrySchema = z
  .object({
    role: ResponsibilityRoleSchema,
    principal: ResponsibilityPrincipalSchema,
    permission: z.array(z.string().trim().min(1).max(1000)).min(1).max(32),
    accountability: z
      .array(z.string().trim().min(1).max(1000))
      .min(1)
      .max(32),
    authority: ResponsibilityAuthoritySchema,
  })
  .strict()
  .superRefine((entry, ctx) => {
    if (entry.role === "WORKER" && !entry.principal.worker_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["principal", "worker_id"],
        message: "WORKER principal requires worker_id",
      });
    }
    if (
      entry.role !== "WORKER" &&
      entry.principal.worker_id !== undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["principal", "worker_id"],
        message: "worker_id is only valid for the WORKER role",
      });
    }
  });

export const ResponsibilityMatrixSchema = z
  .object({
    schema_version: z.literal(RESPONSIBILITY_MATRIX_SCHEMA_VERSION),
    updated_at: z.string().datetime(),
    entries: z.array(ResponsibilityMatrixEntrySchema).length(4),
  })
  .strict()
  .superRefine((matrix, ctx) => {
    const roles = matrix.entries.map((entry) => entry.role);
    const required = ResponsibilityRoleSchema.options;
    for (const role of required) {
      if (roles.filter((candidate) => candidate === role).length !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entries"],
          message: `Responsibility matrix must contain exactly one ${role} entry`,
        });
      }
    }
  });

export type ResponsibilityRole = z.infer<typeof ResponsibilityRoleSchema>;
export type ResponsibilityPrincipal = z.infer<
  typeof ResponsibilityPrincipalSchema
>;
export type ResponsibilityAuthority = z.infer<
  typeof ResponsibilityAuthoritySchema
>;
export type ResponsibilityMatrixEntry = z.infer<
  typeof ResponsibilityMatrixEntrySchema
>;
export type ResponsibilityMatrix = z.infer<
  typeof ResponsibilityMatrixSchema
>;

export interface BuildDefaultResponsibilityMatrixOptions {
  workerId?: string | undefined;
  updatedAt?: string | undefined;
}

/**
 * 单 Worker 默认四角：Supervisor / Worker / Daemon / User。
 * 这是责任说明，不是运行时权限来源或执行门禁。
 */
export function buildDefaultResponsibilityMatrix(
  options: BuildDefaultResponsibilityMatrixOptions = {},
): ResponsibilityMatrix {
  const workerId = options.workerId ?? "worker-1";
  const updatedAt = options.updatedAt ?? new Date().toISOString();

  return ResponsibilityMatrixSchema.parse({
    schema_version: RESPONSIBILITY_MATRIX_SCHEMA_VERSION,
    updated_at: updatedAt,
    entries: [
      {
        role: "SUPERVISOR",
        principal: {
          principal_id: "supervisor",
          display_name: "Supervisor",
        },
        permission: [
          "理解需求并提出方案",
          "编译结构化计划与验收建议",
        ],
        accountability: [
          "确保建议忠实于用户表达",
          "清楚呈现范围、风险与验收方式",
        ],
        authority: {
          summary: "仅建议与编译；不签署合同、不直接施工、不合入",
        },
      },
      {
        role: "WORKER",
        principal: {
          principal_id: workerId,
          display_name: "Worker",
          worker_id: workerId,
        },
        permission: [
          "在已批准合同与受控 Gateway 范围内执行任务",
          "读取授权 Worktree 上下文并提交执行结果",
          "为当前绑定合同创建 OPEN RFI",
        ],
        accountability: [
          "遵守合同范围、预算与验证要求",
          "如实报告改动、测试结果与阻塞问题",
        ],
        authority: {
          summary: "仅执行已授权工作；无权批准自身范围变化、签署或合入",
        },
      },
      {
        role: "DAEMON",
        principal: {
          principal_id: "daemon",
          display_name: "Daemon",
        },
        permission: [
          "执行合同状态、范围、令牌与受控工具校验",
          "持久化运行状态、RFI 与证据记录",
        ],
        accountability: [
          "确定性执行授权与状态转换",
          "拒绝越界操作并保留审计记录",
        ],
        authority: {
          summary: "系统运行时权威；只落实已有用户授权，不自行授予业务范围",
        },
      },
      {
        role: "USER",
        principal: {
          principal_id: "user",
          display_name: "User",
        },
        permission: [
          "确认方案与合同范围",
          "答复、驳回或关闭 RFI",
          "决定是否重新签署及是否合入",
        ],
        accountability: [
          "提供业务意图并决定范围变化",
          "对合同授权与最终交付作出人类决策",
        ],
        authority: {
          summary: "业务授权与最终交付决策主体",
        },
      },
    ],
  });
}
