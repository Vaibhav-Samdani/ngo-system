"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ListOrdered, Printer, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  recordDonation,
  type RecordDonationInput,
} from "@/features/donations/actions";

type DonorLookup = {
  id: string;
  name: string;
  donorCode: string;
  phone: string | null;
  panOrTaxId: string | null;
};

type FundOption = {
  id: string;
  code: string;
  name: string;
};

export function DonationEntryForm({
  donors,
  funds,
}: {
  donors: DonorLookup[];
  funds: FundOption[];
}) {
  const [isPending, startTransition] = useTransition();

  const [donorId, setDonorId] = useState<string | undefined>(undefined);
  const [donorName, setDonorName] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorPan, setDonorPan] = useState("");
  const [donorAddress, setDonorAddress] = useState("");
  const [fundId, setFundId] = useState(funds[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<RecordDonationInput["mode"]>("CASH");

  const [purpose, setPurpose] = useState("");
  const [description, setDescription] = useState("");

  const [donationDate, setDonationDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [issue80G, setIssue80G] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{
    id: string;
    receiptNumber: string;
    donorCode: string;
    createdNewDonor: boolean;
  } | null>(null);

  const matchedDonor = useMemo(() => {
    const cleanPhone = donorPhone.replace(/\D/g, "");
    if (cleanPhone.length === 10) {
      return donors.find((d) => d.phone === cleanPhone) ?? null;
    }
    const cleanPan = donorPan.trim().toUpperCase();
    if (cleanPan.length === 10) {
      return (
        donors.find((d) => d.panOrTaxId?.toUpperCase() === cleanPan) ?? null
      );
    }
    return null;
  }, [donors, donorPhone, donorPan]);

  const handlePhoneChange = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 10);
    setDonorPhone(digits);

    if (digits.length === 10) {
      const hit = donors.find((d) => d.phone === digits);
      if (hit) {
        setDonorId(hit.id);
        setDonorName(hit.name);
        if (hit.panOrTaxId) setDonorPan(hit.panOrTaxId);
        return;
      }
    }
    setDonorId(undefined);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(null);

    startTransition(async () => {
      const res = await recordDonation({
        donorId: matchedDonor?.id ?? donorId,
        donorName,
        donorPhone,
        donorEmail,
        donorPan,
        donorAddress,
        whatsappOptIn,
        fundId,
        amount: Number(amount),
        mode,
        donationDate,
        purpose,
        description,
        issue80G,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setSaved(res.data);
      setAmount("");
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">
            Record Donation
          </h1>
          <p className="text-xs text-text-secondary">
            Matches existing donors by phone or PAN; creates a new donor only
            when none exists.
          </p>
        </div>
        <Link href="/donations/list">
          <Button type="button" variant="outline" size="sm">
            <ListOrdered size={14} className="mr-1.5" />
            Donations List
          </Button>
        </Link>
      </div>

      {error && (
        <div className="rounded border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-600">
          {error}
        </div>
      )}

      {saved && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs">
          <div>
            Saved{" "}
            <span className="font-mono font-semibold">
              {saved.receiptNumber}
            </span>{" "}
            under <span className="font-mono">{saved.donorCode}</span> (
            {saved.createdNewDonor
              ? "new donor created"
              : "existing donor reused"}
            ).
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/receipts/${encodeURIComponent(saved.receiptNumber)}`}
              className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
            >
              <Printer size={13} />
              View / Print Receipt
            </Link>
            <Link
              href="/donations/list"
              className="font-medium text-text-secondary underline underline-offset-4"
            >
              View List
            </Link>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 md:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Mobile Number (10 digits)
            </label>
            <Input
              type="tel"
              inputMode="numeric"
              value={donorPhone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="9876543210"
            />
            <p className="mt-1 text-[11px] text-text-muted">
              {matchedDonor
                ? `Existing donor: ${matchedDonor.donorCode} (${matchedDonor.name})`
                : "No match yet — new donor will be created on save"}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Donor Name *
            </label>
            <Input
              type="text"
              required
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
              placeholder="Full name"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              PAN (80G)
            </label>
            <Input
              type="text"
              maxLength={10}
              value={donorPan}
              onChange={(e) => setDonorPan(e.target.value.toUpperCase())}
              placeholder="ABCDE1234F"
              className="font-mono uppercase"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Email (optional)
            </label>
            <Input
              type="email"
              value={donorEmail}
              onChange={(e) => setDonorEmail(e.target.value)}
              placeholder="donor@example.com"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Address (optional)
            </label>
            <Input
              type="text"
              value={donorAddress}
              onChange={(e) => setDonorAddress(e.target.value)}
              placeholder="Sanganer, Bhilwara"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Fund *
            </label>
            <select
              required
              value={fundId}
              onChange={(e) => setFundId(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} · {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Amount (INR) *
            </label>
            <Input
              type="number"
              step="0.01"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1100"
            />
          </div>

          {/* Donation Purpose */}
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Donation Purpose
            </label>
            <Input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Birthday, Anniversary, Gau Seva, etc."
            />
          </div>

          {/* Donation Description */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Description (optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Additional details about this donation..."
              rows={3}
              maxLength={1000}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Payment Mode *
            </label>
            <select
              value={mode}
              onChange={(e) =>
                setMode(e.target.value as RecordDonationInput["mode"])
              }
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
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Donation Date *
            </label>
            <Input
              type="date"
              required
              value={donationDate}
              onChange={(e) => setDonationDate(e.target.value)}
            />
          </div>

          <div className="flex flex-col justify-center gap-2 sm:col-span-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={issue80G}
                onChange={(e) => setIssue80G(e.target.checked)}
              />
              Mark receipt as 80G eligible (requires PAN)
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
              />
              Donor opted in for WhatsApp receipt updates
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button type="submit" disabled={isPending}>
            <Save size={14} className="mr-1.5" />
            {isPending ? "Saving…" : "Save Donation"}
          </Button>
        </div>
      </form>
    </div>
  );
}
