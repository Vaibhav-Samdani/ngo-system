"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { recordExpense, cancelExpense } from "@/features/expenses/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RotateCcw } from "lucide-react";

type ExpenseRow = {
  id: string;
  expenseNumber: string;
  description: string;
  amount: number;
  fundId: string;
  fundName: string;
  categoryAccountId: string;
  categoryLabel: string;
  paidFrom: string;
  expenseDate: string;
  vendor: string | null;
  status: "RECORDED" | "CANCELLED";
  cancelledReason: string | null;
  recordedByName: string;
  entryNumber: string | null;
};

type Option = { id: string; code: string; name: string };

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);

export function ExpensesClient({
  expenses,
  funds,
  expenseAccounts,
  summary,
}: {
  expenses: ExpenseRow[];
  funds: Option[];
  expenseAccounts: Option[];
  summary: { totalExpenses: number; thisMonthExpenses: number; count: number };
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Form state
  const [description, setDescription] = useState("");
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [fundId, setFundId] = useState(funds[0]?.id ?? "");
  const [categoryAccountId, setCategoryAccountId] = useState(
    expenseAccounts[0]?.id ?? ""
  );
  const [paidFrom, setPaidFrom] = useState<
    "CASH" | "BANK_TRANSFER" | "CHEQUE" | "UPI" | "CARD" | "ONLINE_GATEWAY"
  >("BANK_TRANSFER");
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [submitting, setSubmitting] = useState(false);

  // Filter state
  const [search, setSearch] = useState("");
  const [fundFilter, setFundFilter] = useState("ALL");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);

    const res = await recordExpense({
      description,
      vendor: vendor || undefined,
      amount: Number(amount),
      fundId,
      categoryAccountId,
      paidFrom,
      expenseDate: new Date(expenseDate),
    });

    setSubmitting(false);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }

    setMessage({
      type: "ok",
      text: `Expense ${res.data.expenseNumber} recorded and posted to ledger.`,
    });
    setDescription("");
    setVendor("");
    setAmount("");
    router.refresh();
  };

  const handleCancel = async (id: string, expenseNumber: string) => {
    const reason = window.prompt(`Reason for cancelling ${expenseNumber}:`);
    if (!reason) return;
    setMessage(null);

    const res = await cancelExpense(id, reason);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({
      type: "ok",
      text: `Expense ${expenseNumber} cancelled and journal entry reversed.`,
    });
    router.refresh();
  };

  const filtered = expenses.filter((e) => {
    if (fundFilter !== "ALL" && e.fundId !== fundFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.description.toLowerCase().includes(q) ||
      e.expenseNumber.toLowerCase().includes(q) ||
      (e.vendor ?? "").toLowerCase().includes(q) ||
      e.categoryLabel.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Total Expenses</p>
          <p className="text-xl font-semibold font-mono mt-1">
            {fmt(summary.totalExpenses)}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">This Month</p>
          <p className="text-xl font-semibold font-mono mt-1">
            {fmt(summary.thisMonthExpenses)}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Active Entries</p>
          <p className="text-xl font-semibold font-mono mt-1">{summary.count}</p>
        </div>
      </div>

      {message && (
        <div
          className={`text-sm p-3 rounded-[var(--radius-button)] border ${
            message.type === "ok"
              ? "border-success/40 bg-success/10 text-success"
              : "border-error/40 bg-error/10 text-error"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Record Expense Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-surface border border-border rounded-[var(--radius-card)] p-5 space-y-4"
      >
        <h2 className="text-base font-semibold">Record Expense</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="text-xs font-medium block mb-1">
              Description *
            </label>
            <Input
              placeholder="e.g. Monthly office electricity bill"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              Vendor / Payee
            </label>
            <Input
              placeholder="e.g. JVVNL / Local Supplier"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="text-xs font-medium block mb-1">
              Amount (INR) *
            </label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Category *</label>
            <select
              value={categoryAccountId}
              onChange={(e) => setCategoryAccountId(e.target.value)}
              required
              className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
            >
              {expenseAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Fund *</label>
            <select
              value={fundId}
              onChange={(e) => setFundId(e.target.value)}
              required
              className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              Paid From *
            </label>
            <select
              value={paidFrom}
              onChange={(e) =>
                setPaidFrom(e.target.value as typeof paidFrom)
              }
              className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">Cheque</option>
              <option value="CARD">Card</option>
              <option value="ONLINE_GATEWAY">Online Gateway</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Date *</label>
            <Input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />
          </div>
        </div>

        <Button type="submit" disabled={submitting}>
          {submitting ? "Recording…" : "Record Expense"}
        </Button>
      </form>

      {/* Expense Register */}
      <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-hidden">
        <div className="p-4 border-b border-border flex flex-wrap gap-3 items-center justify-between">
          <h2 className="text-base font-semibold">Expense Register</h2>
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Search expenses…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56"
            />
            <select
              value={fundFilter}
              onChange={(e) => setFundFilter(e.target.value)}
              className="rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="ALL">All Funds</option>
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Expense #</th>
                <th className="p-3">Date</th>
                <th className="p-3">Description / Vendor</th>
                <th className="p-3">Category</th>
                <th className="p-3">Fund</th>
                <th className="p-3">Mode</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Amount</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id} className="border-b border-border/40 last:border-0">
                  <td className="p-3 font-mono whitespace-nowrap">
                    {e.expenseNumber}
                    {e.entryNumber && (
                      <div className="text-[10px] text-text-muted">
                        {e.entryNumber}
                      </div>
                    )}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    {new Date(e.expenseDate).toLocaleDateString("en-IN")}
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{e.description}</div>
                    {e.vendor && (
                      <div className="text-xs text-text-secondary">
                        Payee: {e.vendor}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-text-secondary">{e.categoryLabel}</td>
                  <td className="p-3">{e.fundName}</td>
                  <td className="p-3 whitespace-nowrap">{e.paidFrom}</td>
                  <td className="p-3">
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        e.status === "RECORDED"
                          ? "bg-success/15 text-success"
                          : "bg-error/15 text-error"
                      }`}
                    >
                      {e.status}
                    </span>
                  </td>
                  <td className="p-3 text-right font-mono font-medium whitespace-nowrap">
                    {fmt(e.amount)}
                  </td>
                  <td className="p-3 text-right">
                    {e.status === "RECORDED" && (
                      <Button
                        variant="outline"
                        onClick={() => handleCancel(e.id, e.expenseNumber)}
                        className="text-xs gap-1"
                      >
                        <RotateCcw size={13} /> Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="p-6 text-center text-text-secondary"
                  >
                    No expenses found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}