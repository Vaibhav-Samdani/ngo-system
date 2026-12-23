"use client";

import { useState } from "react";

import { getFinancialReportsData } from "@/features/reports/actions";
import { getFinancialYearRange } from "@/features/reports/fy";


import { downloadReportsExcel } from "@/features/reports/export-excel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Download, Printer, FileText } from "lucide-react";

type ReportsData = Awaited<ReturnType<typeof getFinancialReportsData>>;
type ReportTab = "ie" | "rp" | "bs" | "tb" | "funds" | "donors";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);

export function ReportsClient({
  initialData,
  initialFrom,
  initialTo,
}: {
  initialData: ReportsData;
  initialFrom: string;
  initialTo: string;
}) {
  const currentFy = getFinancialYearRange();
  const prevFy = getFinancialYearRange(
    Number(currentFy.fromDate.slice(0, 4)) - 1
  );

  const [tab, setTab] = useState<ReportTab>("ie");
  const [fromDate, setFromDate] = useState(initialFrom);
  const [toDate, setToDate] = useState(initialTo);
  const [data, setData] = useState<ReportsData>(initialData);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const applyRange = async (nextFrom: string, nextTo: string) => {
    setFromDate(nextFrom);
    setToDate(nextTo);
    setLoading(true);
    try {
      const fresh = await getFinancialReportsData({
        fromDate: nextFrom,
        toDate: nextTo,
      });
      setData(fresh);
    } finally {
      setLoading(false);
    }
  };

  const handleExcel = async () => {
    setExporting(true);
    try {
      await downloadReportsExcel({ fromDate, toDate, data });
    } finally {
      setExporting(false);
    }
  };

  const pdfHref = `/api/reports/export?format=pdf&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`;

  const tabs: Array<{ id: ReportTab; label: string }> = [
    { id: "ie", label: "Income & Expenditure" },
    { id: "rp", label: "Receipts & Payments" },
    { id: "bs", label: "Balance Sheet" },
    { id: "tb", label: "Trial Balance" },
    { id: "funds", label: "Fund-wise" },
    { id: "donors", label: "Donor-wise" },
  ];

  return (
    <div className="space-y-6">
      {/* Filters & Export Controls */}
      <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs font-medium block mb-1">Financial Year</label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => applyRange(currentFy.fromDate, currentFy.toDate)}
                className="text-xs"
              >
                {currentFy.fyLabel}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => applyRange(prevFy.fromDate, prevFy.toDate)}
                className="text-xs"
              >
                {prevFy.fyLabel}
              </Button>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">From</label>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">To</label>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <Button
            type="button"
            onClick={() => applyRange(fromDate, toDate)}
            disabled={loading}
          >
            {loading ? "Updating…" : "Run Report"}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleExcel}
            disabled={exporting}
            className="gap-1.5"
          >
            <Download size={15} /> {exporting ? "Exporting…" : "Excel"}
          </Button>
          <a
            href={pdfHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-button)] border border-border px-3 py-2 text-sm font-medium hover:bg-border/40"
          >
            <FileText size={15} /> PDF
          </a>
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer size={15} /> Print
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3 print:hidden">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-sm font-medium rounded-[var(--radius-button)] ${
              tab === t.id
                ? "bg-primary text-white"
                : "text-text-secondary hover:bg-border/40 hover:text-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Income & Expenditure */}
      {tab === "ie" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
            <h2 className="font-semibold mb-3">Income</h2>
            <table className="w-full text-sm">
              <tbody>
                {data.incomeAndExpenditure.incomeRows.map((r) => (
                  <tr key={r.code} className="border-b border-border/40">
                    <td className="py-2 font-mono text-xs">{r.code}</td>
                    <td className="py-2">{r.name}</td>
                    <td className="py-2 text-right font-mono">{fmt(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold border-t border-border">
                  <td colSpan={2} className="pt-3">Total Income</td>
                  <td className="pt-3 text-right font-mono">
                    {fmt(data.incomeAndExpenditure.totalIncome)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
            <h2 className="font-semibold mb-3">Expenditure</h2>
            <table className="w-full text-sm">
              <tbody>
                {data.incomeAndExpenditure.expenseRows.map((r) => (
                  <tr key={r.code} className="border-b border-border/40">
                    <td className="py-2 font-mono text-xs">{r.code}</td>
                    <td className="py-2">{r.name}</td>
                    <td className="py-2 text-right font-mono">{fmt(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold border-t border-border">
                  <td colSpan={2} className="pt-3">Total Expenditure</td>
                  <td className="pt-3 text-right font-mono">
                    {fmt(data.incomeAndExpenditure.totalExpenditure)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="md:col-span-2 bg-surface border border-border rounded-[var(--radius-card)] p-4 flex justify-between items-center font-semibold">
            <span>Surplus / (Deficit)</span>
            <span className="font-mono text-lg">
              {fmt(data.incomeAndExpenditure.surplusOrDeficit)}
            </span>
          </div>
        </div>
      )}

      {/* Receipts & Payments */}
      {tab === "rp" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
            <h2 className="font-semibold mb-3">Receipts (Cash & Bank Inflows)</h2>
            <table className="w-full text-sm">
              <tbody>
                {data.receiptsAndPayments.receipts.map((r) => (
                  <tr key={r.source} className="border-b border-border/40">
                    <td className="py-2">{r.source}</td>
                    <td className="py-2 text-right font-mono">{fmt(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold border-t border-border">
                  <td className="pt-3">Total Receipts</td>
                  <td className="pt-3 text-right font-mono">
                    {fmt(data.receiptsAndPayments.totalReceipts)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
            <h2 className="font-semibold mb-3">Payments (Cash & Bank Outflows)</h2>
            <table className="w-full text-sm">
              <tbody>
                {data.receiptsAndPayments.payments.map((r) => (
                  <tr key={r.source} className="border-b border-border/40">
                    <td className="py-2">{r.source}</td>
                    <td className="py-2 text-right font-mono">{fmt(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold border-t border-border">
                  <td className="pt-3">Total Payments</td>
                  <td className="pt-3 text-right font-mono">
                    {fmt(data.receiptsAndPayments.totalPayments)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Balance Sheet */}
      {tab === "bs" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
            <h2 className="font-semibold mb-3">Assets</h2>
            <table className="w-full text-sm">
              <tbody>
                {data.balanceSheet.assets.map((r) => (
                  <tr key={r.code} className="border-b border-border/40">
                    <td className="py-2 font-mono text-xs">{r.code}</td>
                    <td className="py-2">{r.name}</td>
                    <td className="py-2 text-right font-mono">{fmt(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold border-t border-border">
                  <td colSpan={2} className="pt-3">Total Assets</td>
                  <td className="pt-3 text-right font-mono">
                    {fmt(data.balanceSheet.totalAssets)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4 space-y-4">
            <div>
              <h2 className="font-semibold mb-3">Liabilities & Fund Balances</h2>
              <table className="w-full text-sm">
                <tbody>
                  {data.balanceSheet.liabilities.map((r) => (
                    <tr key={r.code} className="border-b border-border/40">
                      <td className="py-2 font-mono text-xs">{r.code}</td>
                      <td className="py-2">{r.name}</td>
                      <td className="py-2 text-right font-mono">{fmt(r.balance)}</td>
                    </tr>
                  ))}
                  {data.balanceSheet.equity.map((r) => (
                    <tr key={r.code} className="border-b border-border/40">
                      <td className="py-2 font-mono text-xs">{r.code}</td>
                      <td className="py-2">{r.name}</td>
                      <td className="py-2 text-right font-mono">{fmt(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold border-t border-border">
                    <td colSpan={2} className="pt-3">Total Liabilities & Funds</td>
                    <td className="pt-3 text-right font-mono">
                      {fmt(data.balanceSheet.totalLiabilitiesAndFunds)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Trial Balance */}
      {tab === "tb" && (
        <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Code</th>
                <th className="p-3">Account</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-right">Debit</th>
                <th className="p-3 text-right">Credit</th>
              </tr>
            </thead>
            <tbody>
              {data.trialBalance.map((r) => (
                <tr key={r.code} className="border-b border-border/40">
                  <td className="p-3 font-mono">{r.code}</td>
                  <td className="p-3">{r.name}</td>
                  <td className="p-3">{r.type}</td>
                  <td className="p-3 text-right font-mono">{r.debit ? fmt(r.debit) : ""}</td>
                  <td className="p-3 text-right font-mono">{r.credit ? fmt(r.credit) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Fund-wise */}
      {tab === "funds" && (
        <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Code</th>
                <th className="p-3">Fund</th>
                <th className="p-3 text-right">Income</th>
                <th className="p-3 text-right">Expense</th>
                <th className="p-3 text-right">Net</th>
              </tr>
            </thead>
            <tbody>
              {data.fundReport.map((r) => (
                <tr key={r.code} className="border-b border-border/40">
                  <td className="p-3 font-mono">{r.code}</td>
                  <td className="p-3">{r.name}</td>
                  <td className="p-3 text-right font-mono">{fmt(r.income)}</td>
                  <td className="p-3 text-right font-mono">{fmt(r.expense)}</td>
                  <td className="p-3 text-right font-mono font-semibold">{fmt(r.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Donor-wise */}
      {tab === "donors" && (
        <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Donor Code</th>
                <th className="p-3">Donor Name</th>
                <th className="p-3">PAN / Tax ID</th>
                <th className="p-3 text-right">Donations</th>
                <th className="p-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.donorReport.map((r) => (
                <tr key={r.donorId} className="border-b border-border/40">
                  <td className="p-3 font-mono">{r.donorCode}</td>
                  <td className="p-3">{r.name}</td>
                  <td className="p-3 font-mono">{r.panOrTaxId ?? "—"}</td>
                  <td className="p-3 text-right font-mono">{r.count}</td>
                  <td className="p-3 text-right font-mono font-semibold">{fmt(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}