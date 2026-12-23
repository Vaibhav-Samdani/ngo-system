"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recordDonation, type RecordDonationInput } from "@/features/donations/actions";

type DonorOption = { id: string; name: string; donorCode: string; panOrTaxId: string | null };
type FundOption = { id: string; code: string; name: string };
type DonationRow = {
  id: string;
  receiptNumber: string;
  donationDate: string;
  amount: number;
  mode: string;
  status: string;
  is80GEligible: boolean;
  donorName: string;
  donorCode: string;
  donorPhone: string | null;
  fundCode: string;
  fundName: string;
};

const fmtInr = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

export function DonationsWorkspace({
  donors,
  funds,
  donations,
}: {
  donors: DonorOption[];
  funds: FundOption[];
  donations: DonationRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [openForm, setOpenForm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [donorId, setDonorId] = useState(donors[0]?.id ?? "");
  const [fundId, setFundId] = useState(funds[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<RecordDonationInput["mode"]>("CASH");
  const [donationDate, setDonationDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [issue80G, setIssue80G] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    startTransition(async () => {
      const res = await recordDonation({
        donorId,
        fundId,
        amount: Number(amount),
        mode,
        donationDate,
        issue80G,
      });

      if (!res.ok) {
        setMessage(res.error);
        return;
      }

      setAmount("");
      setOpenForm(false);
      setMessage(`Recorded ${res.data.receiptNumber}.`);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-primary">Donations</h1>
          {/* <p className="text-xs text-text-secondary">
            Record donations and open on-the-fly 80G receipts directly from PostgreSQL
          </p> */}
        </div>
        <Button type="button" onClick={() => setOpenForm((v) => !v)}>
          <Plus size={14} className="mr-1.5" />
          {openForm ? "Close form" : "Record donation"}
        </Button>
      </div>

      {message && (
        <div className="rounded border border-border bg-surface px-3 py-2 text-xs text-text">
          {message}
        </div>
      )}

      {openForm && (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label className="block text-xs text-text-secondary mb-1">Donor</label>
            <select
              value={donorId}
              onChange={(e) => setDonorId(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
              required
            >
              {donors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.donorCode} · {d.name} {d.panOrTaxId ? `(${d.panOrTaxId})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-text-secondary mb-1">Fund</label>
            <select
              value={fundId}
              onChange={(e) => setFundId(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
              required
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} · {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-text-secondary mb-1">Amount (INR)</label>
            <Input
              type="number"
              step="0.01"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1100"
              required
            />
          </div>

          <div>
            <label className="block text-xs text-text-secondary mb-1">Payment Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as RecordDonationInput["mode"])}
              className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="CASH">CASH</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">BANK_TRANSFER</option>
              <option value="CHEQUE">CHEQUE</option>
              <option value="CARD">CARD</option>
              <option value="ONLINE_GATEWAY">ONLINE_GATEWAY</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-text-secondary mb-1">Date</label>
            <Input
              type="date"
              value={donationDate}
              onChange={(e) => setDonationDate(e.target.value)}
              required
            />
          </div>

          <div className="flex items-end justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-text-secondary pb-2">
              <input
                type="checkbox"
                checked={issue80G}
                onChange={(e) => setIssue80G(e.target.checked)}
              />
              80G eligible (if PAN on file)
            </label>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save donation"}
            </Button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-background text-xs text-text-secondary">
            <tr>
              <th className="p-3">Receipt No</th>
              <th className="p-3">Date</th>
              <th className="p-3">Donor</th>
              <th className="p-3">Fund</th>
              <th className="p-3">Mode</th>
              <th className="p-3 text-right">Amount</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {donations.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-xs text-text-muted">
                  No donations recorded yet. Click &ldquo;Record donation&rdquo; to add the first entry.
                </td>
              </tr>
            ) : (
              donations.map((d) => (
                <tr
                  key={d.id}
                  className="border-b border-border/60 last:border-none hover:bg-background/50"
                >
                  <td className="p-3 font-mono text-xs">{d.receiptNumber}</td>
                  <td className="p-3 text-xs text-text-secondary">
                    {new Date(d.donationDate).toLocaleDateString("en-IN")}
                  </td>
                  <td className="p-3">
                    <div className="font-medium text-text">{d.donorName}</div>
                    <div className="font-mono text-[11px] text-text-muted">
                      {d.donorCode}
                      {d.donorPhone ? ` · ${d.donorPhone}` : ""}
                    </div>
                  </td>
                  <td className="p-3 text-xs">
                    <span className="font-mono">{d.fundCode}</span>
                    <span className="text-text-muted"> · {d.fundName}</span>
                  </td>
                  <td className="p-3 text-xs">{d.mode.replace(/_/g, " ")}</td>
                  <td className="p-3 text-right font-mono font-medium">
                    {fmtInr(d.amount)}
                  </td>
                  <td className="p-3 text-xs font-mono">{d.status}</td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <Link
                      href={`/donations/${d.id}/receipt`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4 hover:opacity-80"
                    >
                      <Printer size={12} />
                      {d.is80GEligible ? "View / Print 80G Receipt" : "View / Print Receipt"}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}