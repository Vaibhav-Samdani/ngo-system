import { getDashboardSummary, getMonthlyTrend, getRecentActivity } from "@/lib/dashboard/queries";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";

export const dynamic = "force-dynamic"; // always fresh financial figures, never statically cached

export default async function DashboardPage() {
  const [summary, trend, recentActivity] = await Promise.all([
    getDashboardSummary(),
    getMonthlyTrend(),
    getRecentActivity(8),
  ]);

  const cards = [
    { label: "Total Donations", value: summary.totalDonations, tone: "text-success" },
    { label: "Total Expenses", value: summary.totalExpenses, tone: "text-error" },
    { label: "Cash Balance", value: summary.cashBalance, tone: "text-text" },
    { label: "Bank Balance", value: summary.bankBalance, tone: "text-text" },
  ];

  const maxTrendValue = Math.max(1, ...trend.flatMap((m) => [m.donations, m.expenses]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-text-secondary">
          {format(new Date(), "EEEE, d MMMM yyyy")} · Figures as of now
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
            <div className="text-xs text-text-muted">{c.label}</div>
            <div className={`text-xl md:text-2xl font-semibold font-financial mt-1 ${c.tone}`}>
              {formatCurrency(c.value)}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <h2 className="text-sm font-semibold mb-4">Monthly Overview (last 6 months)</h2>
          <div className="flex items-end gap-4 h-48">
            {trend.map((m) => (
              <div key={m.month} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full flex items-end gap-1 h-36">
                  <div
                    className="flex-1 bg-success/70 rounded-t-sm"
                    style={{ height: `${(m.donations / maxTrendValue) * 100}%` }}
                    title={`Donations: ${formatCurrency(m.donations)}`}
                  />
                  <div
                    className="flex-1 bg-error/60 rounded-t-sm"
                    style={{ height: `${(m.expenses / maxTrendValue) * 100}%` }}
                    title={`Expenses: ${formatCurrency(m.expenses)}`}
                  />
                </div>
                <span className="text-[10px] text-text-muted">{m.month}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-4 mt-3 text-xs text-text-secondary">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-success/70 inline-block rounded-sm" /> Donations</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-error/60 inline-block rounded-sm" /> Expenses</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <h2 className="text-sm font-semibold mb-4">Year to Date</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-text-secondary">Donations</dt>
              <dd className="font-financial font-medium text-success">{formatCurrency(summary.yearToDate.donations)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-text-secondary">Expenses</dt>
              <dd className="font-financial font-medium text-error">{formatCurrency(summary.yearToDate.expenses)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3">
              <dt className="text-text-secondary">Net</dt>
              <dd className="font-financial font-semibold">
                {formatCurrency(summary.yearToDate.donations - summary.yearToDate.expenses)}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
        <h2 className="text-sm font-semibold mb-3">Recent Transactions</h2>
        {recentActivity.length === 0 ? (
          <p className="text-sm text-text-muted py-6 text-center">No transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-text-muted border-b border-border">
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium">Description</th>
                  <th className="py-2 pr-4 font-medium">Type</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentActivity.map((row) => (
                  <tr key={row.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2 pr-4 whitespace-nowrap">{format(row.date, "dd MMM")}</td>
                    <td className="py-2 pr-4">{row.description}</td>
                    <td className="py-2 pr-4 capitalize text-text-secondary">{row.type}</td>
                    <td className={`py-2 text-right font-financial ${row.amount >= 0 ? "text-success" : "text-error"}`}>
                      {formatCurrency(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
