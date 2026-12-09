import type { SoftwareContract } from "@/lib/contract.schema";
import {
  isZeroBaselineCommands,
  listNonStandardBaselineCommands,
  nonStandardShapeHint,
  ZERO_BASELINE_APPROVAL_HINT,
} from "@/lib/baseline-gate-display";
import { projectContractState } from "@/lib/state/contract-state-projection";

export interface ContractCardProps {
  contract: SoftwareContract;
  onApprove?: (contractId: string) => void;
  /** TASK-AUDITED.2：AUDITED+APPROVED 时「退回待批」 */
  onReturnToPending?: (contractId: string) => void;
  busy?: boolean;
  readonly?: boolean;
}

/** C.1 合同概览卡：Scope 摘要 + 预算 + 验证命令 + 审批入口 */
export function ContractCard({
  contract,
  onApprove,
  onReturnToPending,
  busy = false,
  readonly = false,
}: ContractCardProps) {
  const projection = projectContractState(contract);
  const scope = contract.authorization.file_system_scope;
  const budget = contract.authorization.budget_limits;
  const cost = contract.authorization.cost_limits;
  // 审批/退回是控制流守卫，读取权威字段字面量；TASK-AUDITED.2 接线自证扫描此写法。
  // 展示标签走投影 SDK，不在此私自映射 MERGED 文案。
  const canApprove =
    !readonly &&
    contract.lifecycle_state === "PENDING_APPROVAL" &&
    contract.approval.status === "PENDING_REVIEW";
  const canReturnToPending =
    !readonly &&
    contract.lifecycle_state === "AUDITED" &&
    contract.approval.status === "APPROVED";

  // TASK-P1.71（F6）：批准前可见性提示——不改 canApprove / onApprove / 审批接线。
  const commands = contract.verification_spec.commands;
  const showZeroBaselineHint = canApprove && isZeroBaselineCommands(commands);
  const nonStandardCommands = listNonStandardBaselineCommands(commands);

  return (
    <section className="rounded border border-border bg-card p-3">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{contract.intent.title}</h2>
        <span className="rounded border border-border px-2 py-0.5 text-[10px]">
          {projection.ui_copy.lifecycleLabel}
        </span>
        <span className="text-[10px] text-muted-foreground">
          审批：{contract.approval.status}
        </span>
        <span className="text-[10px] text-muted-foreground">
          风险：{contract.intent.risk_level}
        </span>
      </header>

      <p className="mt-2 text-xs text-muted-foreground">
        {contract.intent.description}
      </p>

      <dl className="mt-3 grid gap-2 text-[11px] md:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">
            可写路径（{scope.writable_paths.length}）
          </dt>
          <dd className="truncate">{scope.writable_paths.join(", ") || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            只读路径（{scope.readonly_paths.length}）
          </dt>
          <dd className="truncate">{scope.readonly_paths.join(", ") || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            严禁路径（{scope.strictly_forbidden_paths.length}）
          </dt>
          <dd className="truncate text-destructive">
            {scope.strictly_forbidden_paths.join(", ") || "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">验证命令</dt>
          <dd>
            {commands
              .map((c) => `${c.alias}: ${[c.executable, ...c.args].join(" ")}`)
              .join(" · ")}
          </dd>
          {nonStandardCommands.length > 0 ? (
            <ul
              className="mt-1 list-disc pl-4 text-[10px] text-amber-700 dark:text-amber-400"
              data-testid="baseline-nonstandard-hints"
            >
              {nonStandardCommands.map((c) => (
                <li
                  key={c.alias}
                  data-testid={`baseline-nonstandard-${c.alias}`}
                >
                  {nonStandardShapeHint(c.alias)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div>
          <dt className="text-muted-foreground">文件/时长预算</dt>
          <dd>
            最多 {budget.max_file_modifications} 文件 ·{" "}
            {budget.max_duration_seconds}s
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">费用上限</dt>
          <dd>
            {cost.max_cost_minor_units} {cost.currency}（{cost.accounting_mode}
            ）
          </dd>
        </div>
      </dl>

      {showZeroBaselineHint ? (
        <p
          className="mt-2 text-[11px] text-amber-700 dark:text-amber-400"
          data-testid="zero-baseline-approval-hint"
        >
          {ZERO_BASELINE_APPROVAL_HINT}
        </p>
      ) : null}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={!canApprove || busy}
          onClick={() => onApprove?.(contract.contract_id)}
          className="rounded bg-primary px-3 py-1.5 text-xs text-primary-foreground disabled:opacity-40"
        >
          {busy ? "处理中…" : "批准并开工"}
        </button>
        {canReturnToPending ? (
          <button
            type="button"
            data-testid="contract-return-to-pending"
            disabled={busy}
            onClick={() => onReturnToPending?.(contract.contract_id)}
            className="rounded border border-border px-3 py-1.5 text-xs disabled:opacity-40"
          >
            {busy ? "处理中…" : "退回待批"}
          </button>
        ) : null}
        <span className="text-[10px] text-muted-foreground">
          {canApprove
            ? "批准后合同进入只读锁定态，重新修改需再次审批"
            : canReturnToPending
              ? "退回后可再次「批准并开工」"
              : "当前状态不可审批"}
        </span>
      </div>
    </section>
  );
}
