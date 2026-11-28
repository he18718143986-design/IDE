import type { LifecycleState } from "@/lib/contract.schema";
import type { ExecutionStatus, FileNode } from "./workspace-types";

/** 已批准（Worktree 已建或在用）的生命周期状态：编辑区应绑定 Worktree */
export const APPROVED_STATES: ReadonlySet<LifecycleState> = new Set([
  "PREPARING",
  "EXECUTING",
  "VERIFYING",
  "PENDING_RESUME",
  "AUDITED",
]);

/**
 * 将合同 LifecycleState 降维映射为工作区执行状态（Worker 执行视角）。
 *
 * ⚠️ 语义核准与架构约束（TASK-P1.7 · ACCEPT-P16-01）：
 * - 本函数专属于底层 Worker 编码/测试执行视角（worker-only）；
 * - AUDITED 态映射为 DONE，仅表明 Worker 施工产物已就绪且门禁通过；
 * - 严禁 UI 呈现层将本函数的 DONE 误用为端到端交付终态（delivery terminal）；
 * - 端到端交付状态请统一通过 publicDeliveryCopy({ lifecycle_state, archive_ok }).delivery_complete 判定。
 */
export function toExecutionStatus(state: LifecycleState): ExecutionStatus {
  switch (state) {
    case "PREPARING":
    case "EXECUTING":
    case "VERIFYING":
      return "EXECUTING";
    case "PENDING_RESUME":
      return "PAUSED";
    case "AUDITED":
    case "MERGED":
      return "DONE";
    default:
      return "IDLE";
  }
}

/** 把扁平路径列表（来自架构雷达）组装成文件树 */
export function buildFileTree(paths: string[]): FileNode[] {
  const root: FileNode[] = [];
  for (const full of [...paths].sort()) {
    const parts = full.split("/").filter(Boolean);
    let level = root;
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join("/");
      const isLeaf = i === parts.length - 1;
      let node = level.find((n) => n.name === name);
      if (!node) {
        node = isLeaf ? { name, path } : { name, path, children: [] };
        level.push(node);
      }
      if (!isLeaf) {
        if (!node.children) node.children = [];
        level = node.children;
      }
    });
  }
  return root;
}
