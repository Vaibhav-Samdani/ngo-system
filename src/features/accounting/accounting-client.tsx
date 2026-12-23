"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createLedgerAccount,
  postManualJournalEntry,
  reversePostedEntry,
  getGeneralLedger,
} from "@/features/accounting/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, RotateCcw } from "lucide-react";

type AccountRow = {
  id: string;
  code: string;
  name: string;
  type: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
  categoryId: string;
  categoryName: string;
  isSystem: boolean;
  debitTotal: number;
  creditTotal: number;
  balance: number;
};

type CategoryRow = { id: string; name: string; type: string };
type FundRow = {
  id: string;
  code: string;
  name: string;
  isRestricted: boolean;
  income: number;
  expense: number;
  balance: number;
};

type EntryRow = {
  id: string;
  entryNumber: string;
  entryDate: string;
  narration: string;
  sourceType: string;
  status: string;
  postedByName: string;
  lines: Array<{
    id: string;
    accountId: string;
    accountCode: string;
    accountName: string;
    accountType: string;
    fundName: string | null;
    side: "DEBIT" | "CREDIT";
    amount: number;
    memo: string | null;
  }>;
};

type LedgerResult = {
  account: { code: string; name: string; type: string };
  openingBalance: number;
  closingBalance: number;
  rows: Array<{
    id: string;
    entryNumber: string;
    entryDate: string;
    narration: string;
    sourceType: string;
    fundName: string | null;
    debit: number;
    credit: number;
    balance: number;
  }>;
};

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);

type Tab =
  | "coa"
  | "journal"
  | "new-entry"
  | "ledger"
  | "trial-balance"
  | "funds";

export function AccountingClient({
  categories,
  accounts,
  funds,
  entries,
}: {
  categories: CategoryRow[];
  accounts: AccountRow[];
  funds: FundRow[];
  entries: EntryRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("coa");
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [accCode, setAccCode] = useState("");
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountRow["type"]>("EXPENSE");
  const [accCat, setAccCat] = useState(categories[0]?.id ?? "");
  const [savingAcc, setSavingAcc] = useState(false);

  const [jeDate, setJeDate] = useState(new Date().toISOString().slice(0, 10));
  const [jeNarration, setJeNarration] = useState("");
  const [jeLines, setJeLines] = useState<
    Array<{ accountId: string; fundId: string; side: "DEBIT" | "CREDIT"; amount: string; memo: string }>
  >([
    { accountId: "", fundId: "", side: "DEBIT", amount: "", memo: "" },
    { accountId: "", fundId: "", side: "CREDIT", amount: "", memo: "" },
  ]);
  const [postingJe, setPostingJe] = useState(false);

  const [sourceFilter, setSourceFilter] = useState("ALL");

  const [ledgerAccountId, setLedgerAccountId] = useState(accounts[0]?.id ?? "");
  const [ledgerFrom, setLedgerFrom] = useState(`${new Date().getFullYear()}-04-01`);
  const [ledgerTo, setLedgerTo] = useState(new Date().toISOString().slice(0, 10));
  const [ledgerData, setLedgerData] = useState<LedgerResult | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const debitSum = jeLines
    .filter((l) => l.side === "DEBIT")
    .reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const creditSum = jeLines
    .filter((l) => l.side === "CREDIT")
    .reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const isBalanced =
    debitSum > 0 && Math.round(debitSum * 100) === Math.round(creditSum * 100);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSavingAcc(true);
    const res = await createLedgerAccount({
      code: accCode,
      name: accName,
      type: accType,
      categoryId: accCat,
    });
    setSavingAcc(false);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({ type: "ok", text: `Account ${accCode} created.` });
    setAccCode("");
    setAccName("");
    router.refresh();
  };

  const handlePostJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!isBalanced) {
      setMessage({ type: "err", text: "Debits must equal credits before posting." });
      return;
    }
    setPostingJe(true);
    const res = await postManualJournalEntry({
      entryDate: jeDate,
      narration: jeNarration,
      lines: jeLines.map((l) => ({
        accountId: l.accountId,
        fundId: l.fundId || undefined,
        side: l.side,
        amount: Number(l.amount),
        memo: l.memo || undefined,
      })),
    });
    setPostingJe(false);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({
      type: "ok",
      text: `Journal entry ${res.data.entryNumber} posted successfully.`,
    });
    setJeNarration("");
    setJeLines([
      { accountId: "", fundId: "", side: "DEBIT", amount: "", memo: "" },
      { accountId: "", fundId: "", side: "CREDIT", amount: "", memo: "" },
    ]);
    router.refresh();
  };

  const handleReverse = async (entryId: string, entryNumber: string) => {
    const reason = window.prompt(`Reason for reversing ${entryNumber}:`);
    if (!reason) return;
    setMessage(null);
    const res = await reversePostedEntry(entryId, reason);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setMessage({ type: "ok", text: `Entry ${entryNumber} reversed.` });
    router.refresh();
  };

  const handleLoadLedger = async () => {
    if (!ledgerAccountId) return;
    setLoadingLedger(true);
    setMessage(null);
    try {
      const data = await getGeneralLedger({
        accountId: ledgerAccountId,
        fromDate: ledgerFrom,
        toDate: ledgerTo,
      });
      setLedgerData(data);
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load ledger",
      });
    } finally {
      setLoadingLedger(false);
    }
  };

  const filteredEntries =
    sourceFilter === "ALL"
      ? entries
      : entries.filter((e) => e.sourceType === sourceFilter);

  const tbDebitTotal = accounts.reduce((s, a) => {
    const isDebit = a.type === "ASSET" || a.type === "EXPENSE";
    const val = isDebit ? (a.balance > 0 ? a.balance : 0) : a.balance < 0 ? -a.balance : 0;
    return s + val;
  }, 0);

  const tbCreditTotal = accounts.reduce((s, a) => {
    const isDebit = a.type === "ASSET" || a.type === "EXPENSE";
    const val = !isDebit ? (a.balance > 0 ? a.balance : 0) : a.balance < 0 ? -a.balance : 0;
    return s + val;
  }, 0);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "coa", label: "Chart of Accounts" },
    { id: "journal", label: "Journal Register" },
    { id: "new-entry", label: "New Journal Entry" },
    { id: "ledger", label: "General Ledger" },
    { id: "trial-balance", label: "Trial Balance" },
    { id: "funds", label: "Fund Ledger" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              setMessage(null);
            }}
            className={`px-3 py-1.5 text-sm font-medium rounded-[var(--radius-button)] transition-colors ${
              tab === t.id
                ? "bg-primary text-white"
                : "text-text-secondary hover:bg-border/40 hover:text-text"
            }`}
          >
            {t.label}
          </button>
        ))}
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

      {tab === "coa" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddAccount}
            className="bg-surface border border-border rounded-[var(--radius-card)] p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="text-xs font-medium block mb-1">Code</label>
              <Input
                placeholder="5004"
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Account Name</label>
              <Input
                placeholder="Office Rent"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Type</label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountRow["type"])}
                className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="ASSET">Asset</option>
                <option value="LIABILITY">Liability</option>
                <option value="EQUITY">Equity / Fund</option>
                <option value="INCOME">Income</option>
                <option value="EXPENSE">Expense</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Category</label>
              <select
                value={accCat}
                onChange={(e) => setAccCat(e.target.value)}
                className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={savingAcc}>
              {savingAcc ? "Adding…" : "Add Account"}
            </Button>
          </form>

          <div className="overflow-x-auto bg-surface border border-border rounded-[var(--radius-card)]">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-text-secondary">
                <tr>
                  <th className="p-3">Code</th>
                  <th className="p-3">Account Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Type</th>
                  <th className="p-3 text-right">Current Balance</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-b border-border/50 last:border-0">
                    <td className="p-3 font-mono">{a.code}</td>
                    <td className="p-3 font-medium">
                      {a.name}{" "}
                      {a.isSystem && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-border/60 ml-1">
                          System
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-text-secondary">{a.categoryName}</td>
                    <td className="p-3">{a.type}</td>
                    <td className="p-3 text-right font-mono">{fmt(a.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "journal" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-sm text-text-secondary">Filter Source:</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-[var(--radius-button)] border border-border bg-surface px-3 py-1.5 text-sm"
            >
              <option value="ALL">All</option>
              <option value="DONATION">Donations</option>
              <option value="EXPENSE">Expenses</option>
              <option value="MANUAL">Manual</option>
              <option value="REVERSAL">Reversals</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredEntries.map((e) => (
              <div
                key={e.id}
                className="bg-surface border border-border rounded-[var(--radius-card)] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-sm mr-2">
                      {e.entryNumber}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-border/60 mr-2">
                      {e.sourceType}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        e.status === "POSTED"
                          ? "bg-success/15 text-success"
                          : "bg-error/15 text-error"
                      }`}
                    >
                      {e.status}
                    </span>
                    <p className="text-sm text-text-secondary mt-1">
                      {new Date(e.entryDate).toLocaleDateString("en-IN")} — {e.narration}
                    </p>
                  </div>
                  {e.status === "POSTED" && e.sourceType !== "REVERSAL" && (
                    <Button
                      variant="outline"
                      onClick={() => handleReverse(e.id, e.entryNumber)}
                      className="text-xs gap-1"
                    >
                      <RotateCcw size={14} /> Reverse
                    </Button>
                  )}
                </div>

                <table className="w-full text-xs border-t border-border/60 pt-2">
                  <thead className="text-left text-text-muted">
                    <tr>
                      <th className="py-1.5">Account</th>
                      <th className="py-1.5">Fund</th>
                      <th className="py-1.5 text-right">Debit</th>
                      <th className="py-1.5 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.lines.map((l) => (
                      <tr key={l.id} className="border-t border-border/30">
                        <td className="py-1.5">
                          <span className="font-mono mr-1.5">{l.accountCode}</span>
                          {l.accountName}
                        </td>
                        <td className="py-1.5 text-text-secondary">{l.fundName ?? "—"}</td>
                        <td className="py-1.5 text-right font-mono">
                          {l.side === "DEBIT" ? fmt(l.amount) : ""}
                        </td>
                        <td className="py-1.5 text-right font-mono">
                          {l.side === "CREDIT" ? fmt(l.amount) : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {filteredEntries.length === 0 && (
              <p className="text-sm text-text-secondary">No journal entries found.</p>
            )}
          </div>
        </div>
      )}

      {tab === "new-entry" && (
        <form
          onSubmit={handlePostJournal}
          className="bg-surface border border-border rounded-[var(--radius-card)] p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium block mb-1">Entry Date *</label>
              <Input
                type="date"
                value={jeDate}
                onChange={(e) => setJeDate(e.target.value)}
                required
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-sm font-medium block mb-1">Narration *</label>
              <Input
                placeholder="e.g. Opening cash balance or fund transfer"
                value={jeNarration}
                onChange={(e) => setJeNarration(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            {jeLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                <select
                  value={line.accountId}
                  onChange={(e) => {
                    const copy = [...jeLines];
                    copy[idx]!.accountId = e.target.value;
                    setJeLines(copy);
                  }}
                  required
                  className="md:col-span-4 rounded-[var(--radius-button)] border border-border bg-surface px-2.5 py-2 text-sm"
                >
                  <option value="">Select account…</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>

                <select
                  value={line.fundId}
                  onChange={(e) => {
                    const copy = [...jeLines];
                    copy[idx]!.fundId = e.target.value;
                    setJeLines(copy);
                  }}
                  className="md:col-span-3 rounded-[var(--radius-button)] border border-border bg-surface px-2.5 py-2 text-sm"
                >
                  <option value="">No fund</option>
                  {funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                <select
                  value={line.side}
                  onChange={(e) => {
                    const copy = [...jeLines];
                    copy[idx]!.side = e.target.value as "DEBIT" | "CREDIT";
                    setJeLines(copy);
                  }}
                  className="md:col-span-2 rounded-[var(--radius-button)] border border-border bg-surface px-2.5 py-2 text-sm"
                >
                  <option value="DEBIT">Debit</option>
                  <option value="CREDIT">Credit</option>
                </select>

                <Input
                  type="number"
                  step="0.01"
                  placeholder="Amount"
                  value={line.amount}
                  onChange={(e) => {
                    const copy = [...jeLines];
                    copy[idx]!.amount = e.target.value;
                    setJeLines(copy);
                  }}
                  required
                  className="md:col-span-2"
                />

                <button
                  type="button"
                  disabled={jeLines.length <= 2}
                  onClick={() => setJeLines(jeLines.filter((_, i) => i !== idx))}
                  className="md:col-span-1 text-text-muted hover:text-error disabled:opacity-30 flex justify-center"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setJeLines([
                  ...jeLines,
                  { accountId: "", fundId: "", side: "DEBIT", amount: "", memo: "" },
                ])
              }
              className="gap-1.5"
            >
              <Plus size={16} /> Add Line
            </Button>

            <div className="text-sm flex flex-wrap items-center gap-4">
              <span>
                Debits: <strong className="font-mono">{fmt(debitSum)}</strong>
              </span>
              <span>
                Credits: <strong className="font-mono">{fmt(creditSum)}</strong>
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded font-medium ${
                  isBalanced
                    ? "bg-success/15 text-success"
                    : "bg-error/15 text-error"
                }`}
              >
                {isBalanced ? "Balanced" : `Diff: ${fmt(Math.abs(debitSum - creditSum))}`}
              </span>
            </div>
          </div>

          <Button type="submit" disabled={postingJe || !isBalanced}>
            {postingJe ? "Posting…" : "Post Journal Entry"}
          </Button>
        </form>
      )}

      {tab === "ledger" && (
        <div className="space-y-4">
          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="text-xs font-medium block mb-1">Account</label>
              <select
                value={ledgerAccountId}
                onChange={(e) => setLedgerAccountId(e.target.value)}
                className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">From Date</label>
              <Input
                type="date"
                value={ledgerFrom}
                onChange={(e) => setLedgerFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">To Date</label>
              <Input
                type="date"
                value={ledgerTo}
                onChange={(e) => setLedgerTo(e.target.value)}
              />
            </div>
            <Button onClick={handleLoadLedger} disabled={loadingLedger}>
              {loadingLedger ? "Loading…" : "View Ledger"}
            </Button>
          </div>

          {ledgerData && (
            <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
              <div className="p-4 border-b border-border flex flex-wrap justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {ledgerData.account.code} — {ledgerData.account.name} ({ledgerData.account.type})
                </span>
                <span>
                  Opening: <strong className="font-mono">{fmt(ledgerData.openingBalance)}</strong>{" "}
                  | Closing:{" "}
                  <strong className="font-mono">{fmt(ledgerData.closingBalance)}</strong>
                </span>
              </div>
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left text-text-secondary">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Entry #</th>
                    <th className="p-3">Narration</th>
                    <th className="p-3 text-right">Debit</th>
                    <th className="p-3 text-right">Credit</th>
                    <th className="p-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerData.rows.map((r) => (
                    <tr key={r.id} className="border-b border-border/40 last:border-0">
                      <td className="p-3">{new Date(r.entryDate).toLocaleDateString("en-IN")}</td>
                      <td className="p-3 font-mono">{r.entryNumber}</td>
                      <td className="p-3">{r.narration}</td>
                      <td className="p-3 text-right font-mono">{r.debit ? fmt(r.debit) : ""}</td>
                      <td className="p-3 text-right font-mono">{r.credit ? fmt(r.credit) : ""}</td>
                      <td className="p-3 text-right font-mono">{fmt(r.balance)}</td>
                    </tr>
                  ))}
                  {ledgerData.rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-text-secondary">
                        No transactions in this date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "trial-balance" && (
        <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Code</th>
                <th className="p-3">Account</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-right">Debit Balance</th>
                <th className="p-3 text-right">Credit Balance</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => {
                const isDebit = a.type === "ASSET" || a.type === "EXPENSE";
                const dr = isDebit ? (a.balance > 0 ? a.balance : 0) : a.balance < 0 ? -a.balance : 0;
                const cr = !isDebit ? (a.balance > 0 ? a.balance : 0) : a.balance < 0 ? -a.balance : 0;
                return (
                  <tr key={a.id} className="border-b border-border/40">
                    <td className="p-3 font-mono">{a.code}</td>
                    <td className="p-3 font-medium">{a.name}</td>
                    <td className="p-3 text-text-secondary">{a.type}</td>
                    <td className="p-3 text-right font-mono">{dr ? fmt(dr) : ""}</td>
                    <td className="p-3 text-right font-mono">{cr ? fmt(cr) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-border/20 font-semibold border-t border-border">
              <tr>
                <td colSpan={3} className="p-3">
                  Total{" "}
                  <span
                    className={`ml-2 text-xs px-2 py-0.5 rounded ${
                      Math.round(tbDebitTotal * 100) === Math.round(tbCreditTotal * 100)
                        ? "bg-success/15 text-success"
                        : "bg-error/15 text-error"
                    }`}
                  >
                    {Math.round(tbDebitTotal * 100) === Math.round(tbCreditTotal * 100)
                      ? "Balanced"
                      : "Unbalanced"}
                  </span>
                </td>
                <td className="p-3 text-right font-mono">{fmt(tbDebitTotal)}</td>
                <td className="p-3 text-right font-mono">{fmt(tbCreditTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {tab === "funds" && (
        <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3">Fund Code</th>
                <th className="p-3">Fund Name</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-right">Total Income</th>
                <th className="p-3 text-right">Total Expenses</th>
                <th className="p-3 text-right">Available Balance</th>
              </tr>
            </thead>
            <tbody>
              {funds.map((f) => (
                <tr key={f.id} className="border-b border-border/40 last:border-0">
                  <td className="p-3 font-mono">{f.code}</td>
                  <td className="p-3 font-medium">{f.name}</td>
                  <td className="p-3">{f.isRestricted ? "Restricted" : "Unrestricted"}</td>
                  <td className="p-3 text-right font-mono">{fmt(f.income)}</td>
                  <td className="p-3 text-right font-mono">{fmt(f.expense)}</td>
                  <td className="p-3 text-right font-mono font-semibold">{fmt(f.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}