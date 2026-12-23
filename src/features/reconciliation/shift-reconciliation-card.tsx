type Summary = {
  date: string;
  byMode: Record<string, number>;
  byFund: Array<{ code: string; name: string; total: number }>;
  accounts: {
    cash1001: { name: string; balance: number };
    bank1002: { name: string; balance: number };
  };
  variance: { cash: number; bank: number };
};

const fmtInr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);

export function ShiftReconciliationCard({ summary }: { summary: Summary }) {
  return (
    <section className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-primary">
            Shift Handover Reconciliation
          </h2>
          <p className="text-xs text-text-secondary">Date: {summary.date}</p>
        </div>
        <div className="flex gap-3 text-xs font-mono">
          <span className={summary.variance.cash === 0 ? "text-emerald-600" : "text-amber-600"}>
            1001 Cash Var: {fmtInr(summary.variance.cash)}
          </span>
          <span className={summary.variance.bank === 0 ? "text-emerald-600" : "text-amber-600"}>
            1002 Bank Var: {fmtInr(summary.variance.bank)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(["CASH", "UPI", "BANK_TRANSFER"] as const).map((mode) => (
          <div key={mode} className="rounded border border-border bg-background p-3">
            <div className="text-xs text-text-secondary">{mode.replace(/_/g, " ")}</div>
            <div className="mt-1 text-lg font-bold font-mono">
              {fmtInr(summary.byMode[mode] ?? 0)}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-sm">
        <div className="rounded border border-border p-3 space-y-1">
          <div className="text-xs font-medium text-text-secondary">Ledger Balances</div>
          <div className="flex justify-between font-mono text-xs">
            <span>1001 · {summary.accounts.cash1001.name}</span>
            <span>{fmtInr(summary.accounts.cash1001.balance)}</span>
          </div>
          <div className="flex justify-between font-mono text-xs">
            <span>1002 · {summary.accounts.bank1002.name}</span>
            <span>{fmtInr(summary.accounts.bank1002.balance)}</span>
          </div>
        </div>

        <div className="rounded border border-border p-3 space-y-1">
          <div className="text-xs font-medium text-text-secondary">Fund-Wise Totals</div>
          {summary.byFund.length === 0 ? (
            <div className="text-xs text-text-muted">No recorded donations for this date.</div>
          ) : (
            summary.byFund.map((f) => (
              <div key={f.code} className="flex justify-between font-mono text-xs">
                <span>{f.code} · {f.name}</span>
                <span>{fmtInr(f.total)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}