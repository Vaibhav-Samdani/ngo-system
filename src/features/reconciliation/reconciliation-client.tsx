"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createBankAccount,
  importBankStatementRows,
  matchBankTransaction,
  unmatchBankTransaction,
} from "@/features/reconciliation/actions";
import { parseStatementFile } from "@/features/reconciliation/parser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, Link2, Unlink, Landmark } from "lucide-react";

type BankAccountRow = {
  id: string;
  ledgerAccountId: string;
  ledgerLabel: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscOrSwift: string | null;
  currentBalance: number;
};

type AssetOption = { id: string; code: string; name: string };

type BankTxRow = {
  id: string;
  transactionDate: string;
  description: string;
  referenceNumber: string | null;
  debit: number | null;
  credit: number | null;
  source: string;
  importBatchId: string | null;
  matchedJournalEntryLineId: string | null;
  reconciliationStatus: "UNMATCHED" | "MATCHED" | "PENDING_REVIEW";
};

type LedgerLineRow = {
  id: string;
  entryNumber: string;
  entryDate: string;
  narration: string;
  sourceType: string;
  side: "DEBIT" | "CREDIT";
  amount: number;
  isMatched: boolean;
};

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);

export function ReconciliationClient({
  bankAccounts,
  assetAccounts,
  activeAccountId,
  summary,
  bankTransactions,
  candidateLedgerLines,
}: {
  bankAccounts: BankAccountRow[];
  assetAccounts: AssetOption[];
  activeAccountId: string | null;
  summary: {
    statementBalance: number;
    ledgerBalance: number;
    reconciledTotal: number;
    unmatchedBankCount: number;
    unmatchedLedgerCount: number;
    difference: number;
  };
  bankTransactions: BankTxRow[];
  candidateLedgerLines: LedgerLineRow[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [selectedMatchByTx, setSelectedMatchByTx] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add bank account form
  const [showAddBank, setShowAddBank] = useState(bankAccounts.length === 0);
  const [ledgerAccountId, setLedgerAccountId] = useState(assetAccounts[0]?.id ?? "");
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscOrSwift, setIfscOrSwift] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");

  // Import state
  const [uploading, setUploading] = useState(false);

  const handleSelectBankAccount = (id: string) => {
    router.push(`/reconciliation?bankAccountId=${encodeURIComponent(id)}`);
  };

  const handleCreateBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const res = await createBankAccount({
      ledgerAccountId,
      bankName,
      accountName,
      accountNumber,
      ifscOrSwift: ifscOrSwift || undefined,
      currentBalance: Number(openingBalance) || 0,
    });
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({ type: "ok", text: "Bank account added." });
    setBankName("");
    setAccountName("");
    setAccountNumber("");
    setIfscOrSwift("");
    setShowAddBank(false);
    router.push(`/reconciliation?bankAccountId=${encodeURIComponent(res.data.id)}`);
    router.refresh();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeAccountId) return;

    setMessage(null);
    setUploading(true);
    try {
      const rows = await parseStatementFile(file);
      if (rows.length === 0) {
        setMessage({
          type: "err",
          text: "No valid rows found. Ensure headers include Date, Description, and Debit/Credit.",
        });
        return;
      }

      const res = await importBankStatementRows({
        bankAccountId: activeAccountId,
        fileName: file.name,
        rows,
      });

      if (!res.ok) {
        setMessage({ type: "err", text: res.error });
        return;
      }

      setMessage({
        type: "ok",
        text: `Imported ${res.data.importedCount} rows (Batch ${res.data.batchId}). Review & match below — no ledger entries were auto-posted.`,
      });
      router.refresh();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to parse statement",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleMatch = async (bankTransactionId: string) => {
    const journalEntryLineId = selectedMatchByTx[bankTransactionId];
    if (!journalEntryLineId) {
      setMessage({ type: "err", text: "Choose a ledger entry line to match first." });
      return;
    }
    setBusyId(bankTransactionId);
    setMessage(null);
    const res = await matchBankTransaction({
      bankTransactionId,
      journalEntryLineId,
    });
    setBusyId(null);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({ type: "ok", text: "Transaction matched." });
    router.refresh();
  };

  const handleUnmatch = async (bankTransactionId: string) => {
    setBusyId(bankTransactionId);
    setMessage(null);
    const res = await unmatchBankTransaction(bankTransactionId);
    setBusyId(null);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({ type: "ok", text: "Transaction unmatched." });
    router.refresh();
  };

  const openLedgerLines = candidateLedgerLines.filter((l) => !l.isMatched);

  return (
    <div className="space-y-6">
      {/* Bank Selector + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-border rounded-[var(--radius-card)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Landmark size={18} className="text-primary" />
          <select
            value={activeAccountId ?? ""}
            onChange={(e) => handleSelectBankAccount(e.target.value)}
            className="rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
            disabled={bankAccounts.length === 0}
          >
            {bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bankName} — {b.accountName} ({b.accountNumber})
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowAddBank((v) => !v)}
          >
            {showAddBank ? "Close Bank Form" : "Add Bank Account"}
          </Button>
        </div>

        {activeAccountId && (
          <label className="inline-flex items-center gap-2 cursor-pointer rounded-[var(--radius-button)] bg-primary text-white px-4 py-2 text-sm font-medium hover:opacity-95">
            <Upload size={16} />
            {uploading ? "Importing…" : "Upload CSV / XLSX Statement"}
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
        )}
      </div>

      {showAddBank && (
        <form
          onSubmit={handleCreateBankAccount}
          className="bg-surface border border-border rounded-[var(--radius-card)] p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="text-xs font-medium block mb-1">Ledger Account *</label>
            <select
              value={ledgerAccountId}
              onChange={(e) => setLedgerAccountId(e.target.value)}
              required
              className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
            >
              {assetAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Bank Name *</label>
            <Input
              placeholder="HDFC Bank"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Account Name *</label>
            <Input
              placeholder="NGO FCRA / General Account"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Account Number *</label>
            <Input
              placeholder="50200012345678"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">IFSC / SWIFT</label>
            <Input
              placeholder="HDFC0001234"
              value={ifscOrSwift}
              onChange={(e) => setIfscOrSwift(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Opening Statement Balance</label>
            <Input
              type="number"
              step="0.01"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <Button type="submit">Save Bank Account</Button>
          </div>
        </form>
      )}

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

      {/* Reconciliation Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Statement Balance</p>
          <p className="text-lg font-semibold font-mono mt-1">{fmt(summary.statementBalance)}</p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Ledger Balance</p>
          <p className="text-lg font-semibold font-mono mt-1">{fmt(summary.ledgerBalance)}</p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Reconciled Net</p>
          <p className="text-lg font-semibold font-mono mt-1">{fmt(summary.reconciledTotal)}</p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Unmatched Rows</p>
          <p className="text-lg font-semibold font-mono mt-1">
            {summary.unmatchedBankCount} bank / {summary.unmatchedLedgerCount} ledger
          </p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Difference</p>
          <p
            className={`text-lg font-semibold font-mono mt-1 ${
              Math.round(summary.difference * 100) === 0 ? "text-success" : "text-error"
            }`}
          >
            {fmt(summary.difference)}
          </p>
        </div>
      </div>

      {/* Imported Bank Transactions & Manual Matching */}
      <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-hidden">
        <div className="p-4 border-b border-border flex flex-wrap justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Bank Statement Transactions</h2>
            <p className="text-xs text-text-secondary">
              Columns supported: Date, Description/Narration, Reference, Debit/Withdrawal, Credit/Deposit.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Description / Ref</th>
                <th className="p-3 text-right">Debit</th>
                <th className="p-3 text-right">Credit</th>
                <th className="p-3">Status</th>
                <th className="p-3">Match Ledger Entry</th>
              </tr>
            </thead>
            <tbody>
              {bankTransactions.map((t) => {
                const matchedLine = candidateLedgerLines.find(
                  (l) => l.id === t.matchedJournalEntryLineId
                );
                return (
                  <tr key={t.id} className="border-b border-border/40 last:border-0">
                    <td className="p-3 whitespace-nowrap">
                      {new Date(t.transactionDate).toLocaleDateString("en-IN")}
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{t.description}</div>
                      {t.referenceNumber && (
                        <div className="text-xs font-mono text-text-muted">
                          Ref: {t.referenceNumber}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono">
                      {t.debit ? fmt(t.debit) : "—"}
                    </td>
                    <td className="p-3 text-right font-mono">
                      {t.credit ? fmt(t.credit) : "—"}
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${
                          t.reconciliationStatus === "MATCHED"
                            ? "bg-success/15 text-success"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {t.reconciliationStatus}
                      </span>
                    </td>
                    <td className="p-3 min-w-[290px]">
                      {t.reconciliationStatus === "MATCHED" ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono truncate">
                            {matchedLine
                              ? `${matchedLine.entryNumber} (${fmt(matchedLine.amount)})`
                              : "Matched"}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busyId === t.id}
                            onClick={() => handleUnmatch(t.id)}
                            className="text-xs gap-1 shrink-0"
                          >
                            <Unlink size={13} /> Unmatch
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedMatchByTx[t.id] ?? ""}
                            onChange={(e) =>
                              setSelectedMatchByTx((prev) => ({
                                ...prev,
                                [t.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-2 py-1.5 text-xs"
                          >
                            <option value="">Select ledger line…</option>
                            {openLedgerLines.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.entryNumber} · {l.side} {fmt(l.amount)} · {l.narration}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busyId === t.id}
                            onClick={() => handleMatch(t.id)}
                            className="text-xs gap-1 shrink-0"
                          >
                            <Link2 size={13} /> Match
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {bankTransactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-text-secondary">
                    No bank statement rows imported yet. Upload a CSV or XLSX file above.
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