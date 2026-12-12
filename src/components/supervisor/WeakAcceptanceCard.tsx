/** TASK-P1.86：验收条件质量不足时的中栏白话提示与对话入口。 */
export interface WeakAcceptanceCardProps {
  reasons: readonly string[];
  onRequestSupplement?: (() => void) | undefined;
  canSend?: boolean | undefined;
  busy?: boolean | undefined;
}

export function WeakAcceptanceCard({
  reasons,
  onRequestSupplement,
  canSend = false,
  busy = false,
}: WeakAcceptanceCardProps) {
  return (
    <section
      data-testid="weak-acceptance-card"
      role="alert"
      className="mb-3 rounded border border-amber-600/50 bg-amber-500/5 p-3"
    >
      <h3 className="text-sm font-semibold text-foreground">
        这些验收条件还缺少可自动核对的检查
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        请先补充清楚怎样验证每一项，再确认方案。系统不会替你自动修改验收条件。
      </p>
      {reasons.length > 0 ? (
        <ul
          data-testid="weak-acceptance-reasons"
          className="mt-2 list-disc space-y-1 pl-5 text-xs text-foreground"
        >
          {reasons.map((reason, index) => (
            <li key={`${index}-${reason}`}>{reason}</li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3">
        <button
          type="button"
          data-testid="weak-acceptance-request-supplement"
          disabled={!canSend || busy || !onRequestSupplement}
          onClick={onRequestSupplement}
          className="rounded border border-amber-700 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-950 disabled:opacity-40"
        >
          {busy ? "正在发送…" : "请 Supervisor 补充验收条件"}
        </button>
        {!canSend ? (
          <p className="mt-1 text-[10px] text-muted-foreground">
            请先在右侧开启一个方案对话，再使用此入口。
          </p>
        ) : null}
      </div>
    </section>
  );
}
