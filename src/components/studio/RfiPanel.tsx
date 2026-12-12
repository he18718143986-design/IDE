import { useEffect, useState } from "react";
import type { DaemonConnection } from "../../lib/daemon-api";
import {
  answerRfi,
  closeRfi,
  fetchRfis,
  rejectRfi,
} from "../../lib/daemon-api";
import type { RfiRecord } from "../../lib/rfi.schema";

export interface RfiPanelProps {
  conn: DaemonConnection | null;
  contractId: string;
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function RfiPanel({ conn, contractId }: RfiPanelProps) {
  const [rfis, setRfis] = useState<RfiRecord[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!conn) {
      setRfis([]);
      return;
    }
    const load = async () => {
      try {
        const next = await fetchRfis(conn, contractId);
        if (!cancelled) {
          setRfis(next);
          setError(null);
        }
      } catch (cause) {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "读取澄清请求失败");
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [conn, contractId]);

  const run = async (rfiId: string, action: () => Promise<RfiRecord>) => {
    setBusyId(rfiId);
    setError(null);
    try {
      const changed = await action();
      setRfis((current) =>
        current.map((item) =>
          item.rfi_id === changed.rfi_id ? changed : item,
        ),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "更新澄清请求失败");
    } finally {
      setBusyId(null);
    }
  };

  const openCount = rfis.filter((rfi) => rfi.status === "OPEN").length;

  return (
    <section
      data-testid="rfi-panel"
      className="space-y-3 rounded border border-border bg-card p-3"
    >
      <header className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">施工澄清请求（RFI）</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Worker 可以边施工边登记规格疑问；这不会触发全合同暂停。
          </p>
        </div>
        <span className="rounded border border-border px-2 py-0.5 text-[10px]">
          {openCount} 项待答复
        </span>
      </header>

      {!conn ? (
        <p className="text-xs text-muted-foreground">
          连接 Daemon 后显示施工澄清请求。
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {conn && rfis.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          目前没有 Worker 提交的澄清请求。
        </p>
      ) : null}

      {rfis.map((rfi) => {
        const answerText = answers[rfi.rfi_id] ?? "";
        const busy = busyId === rfi.rfi_id;
        return (
          <article
            key={rfi.rfi_id}
            data-testid={`rfi-card-${rfi.rfi_id}`}
            className="space-y-2 rounded border border-border/70 p-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-xs">RFI {rfi.rfi_id.slice(0, 8)}</strong>
              <span className="text-[10px] text-muted-foreground">
                {rfi.status}
              </span>
              <span className="ml-auto text-[10px] text-muted-foreground">
                {formatTime(rfi.created_at)}
              </span>
            </div>
            <p className="whitespace-pre-wrap text-xs">{rfi.question}</p>
            <p className="text-[11px] text-muted-foreground">
              影响评估：{rfi.impact_assessment}
            </p>
            {rfi.affected_nodes.length > 0 ? (
              <p className="text-[10px] text-muted-foreground">
                相关节点（审计标记，不自动暂停）：
                {rfi.affected_nodes.join("、")}
              </p>
            ) : null}
            {rfi.evidence_refs.length > 0 ? (
              <p className="break-all text-[10px] text-muted-foreground">
                依据：{rfi.evidence_refs.join(" · ")}
              </p>
            ) : null}

            {rfi.status === "OPEN" ? (
              <div className="space-y-2 border-t border-border pt-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-muted-foreground">
                    答复
                  </span>
                  <textarea
                    value={answerText}
                    rows={2}
                    maxLength={4000}
                    disabled={busy}
                    onChange={(event) =>
                      setAnswers((current) => ({
                        ...current,
                        [rfi.rfi_id]: event.target.value,
                      }))
                    }
                    className="w-full rounded border border-border bg-background p-2 text-xs"
                    placeholder="说明现有合同下应如何理解，或指出这属于范围变更。"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || answerText.trim().length < 2}
                    onClick={() =>
                      void run(rfi.rfi_id, () =>
                        answerRfi(conn!, contractId, rfi.rfi_id, {
                          answer: answerText,
                          resolution: "CLARIFICATION",
                        }),
                      )
                    }
                    className="rounded bg-primary px-3 py-1.5 text-[11px] text-primary-foreground disabled:opacity-40"
                  >
                    按现有合同澄清
                  </button>
                  <button
                    type="button"
                    disabled={busy || answerText.trim().length < 2}
                    onClick={() =>
                      void run(rfi.rfi_id, () =>
                        answerRfi(conn!, contractId, rfi.rfi_id, {
                          answer: answerText,
                          resolution: "SCOPE_CHANGE",
                        }),
                      )
                    }
                    className="rounded border border-amber-500/60 px-3 py-1.5 text-[11px] disabled:opacity-40"
                  >
                    属于范围变更
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(rfi.rfi_id, () =>
                        rejectRfi(
                          conn!,
                          contractId,
                          rfi.rfi_id,
                          answerText.trim() || "暂不答复该问题。",
                        ),
                      )
                    }
                    className="rounded border border-border px-3 py-1.5 text-[11px] disabled:opacity-40"
                  >
                    暂不答复
                  </button>
                </div>
              </div>
            ) : null}

            {rfi.status === "ANSWERED" ? (
              <div className="space-y-1 border-t border-border pt-2">
                <p className="whitespace-pre-wrap text-xs">{rfi.answer}</p>
                {rfi.resolution === "CLARIFICATION" ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    这是现有合同的解释性澄清；Worker 可以继续，不改变授权范围。
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    这是范围变更记录，不构成施工授权。必须另行通过 SchemePatch
                    和合同修订/重签。
                  </p>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(rfi.rfi_id, () =>
                      closeRfi(conn!, contractId, rfi.rfi_id),
                    )
                  }
                  className="rounded border border-border px-3 py-1 text-[11px] disabled:opacity-40"
                >
                  关闭 RFI
                </button>
              </div>
            ) : null}

            {rfi.status === "REJECTED" ? (
              <div className="space-y-1 border-t border-border pt-2">
                <p className="text-xs">暂不答复：{rfi.rejected_reason}</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(rfi.rfi_id, () =>
                      closeRfi(conn!, contractId, rfi.rfi_id),
                    )
                  }
                  className="rounded border border-border px-3 py-1 text-[11px] disabled:opacity-40"
                >
                  关闭 RFI
                </button>
              </div>
            ) : null}

            {rfi.status === "CLOSED" ? (
              <p className="text-[11px] text-muted-foreground">
                已关闭；历史答复与事件记录保留。
              </p>
            ) : null}
          </article>
        );
      })}
    </section>
  );
}
