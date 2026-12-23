"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { donationSchema, type DonationInput } from "@/lib/validation/donation";
import { recordDonation } from "./actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Option = { id: string; label: string };

export function DonationForm({ funds }: { funds: Option[] }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    receiptNumber: string;
    donorId: string;
    isNewDonor: boolean;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DonationInput>({
    resolver: zodResolver(donationSchema),
    defaultValues: {
      donationDate: new Date(),
      mode: "CASH",
      sendWhatsAppReceipt: true,
    },
  });

  const onSubmit = async (values: DonationInput) => {
    setServerError(null);
    setSuccessInfo(null);
    const result = await recordDonation(values);
    if (!result.ok) {
      setServerError(result.error);
      return;
    }
    setSuccessInfo({
      receiptNumber: result.data.receiptNumber,
      donorId: result.data.donorId,
      isNewDonor: result.data.isNewDonor,
    });
    reset({
      donationDate: new Date(),
      mode: "CASH",
      sendWhatsAppReceipt: true,
    });
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-xl">
      {serverError && <p className="text-sm text-error">{serverError}</p>}
      {successInfo && (
        <div className="rounded-[var(--radius-button)] border border-success/40 bg-success/10 p-3 text-sm text-success space-y-1">
          <p>
            Donation recorded — receipt{" "}
            <strong className="font-mono">{successInfo.receiptNumber}</strong>
            {successInfo.isNewDonor ? " (new donor created)." : " (matched existing donor)."}
          </p>
          <p>
            Need to add GSTIN / PAN / TIN, email, or address?{" "}
            <Link
              href={`/donors/${successInfo.donorId}`}
              className="underline font-medium"
            >
              Edit donor details →
            </Link>
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-sm font-medium block mb-1">Donor Name *</label>
          <Input placeholder="e.g. Ramesh Sharma" {...register("donorName")} />
          {errors.donorName && (
            <p className="text-xs text-error mt-1">{errors.donorName.message}</p>
          )}
        </div>
        <div>
          <label className="text-sm font-medium block mb-1">Mobile Number *</label>
          <Input
            placeholder="e.g. 9876543210"
            inputMode="tel"
            {...register("donorPhone")}
          />
          {errors.donorPhone && (
            <p className="text-xs text-error mt-1">{errors.donorPhone.message}</p>
          )}
        </div>
      </div>

      <div>
        <label className="text-sm font-medium block mb-1">Fund *</label>
        <select
          {...register("fundId")}
          className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
        >
          <option value="">Select fund…</option>
          {funds.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        {errors.fundId && (
          <p className="text-xs text-error mt-1">{errors.fundId.message}</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-sm font-medium block mb-1">Amount (INR) *</label>
          <Input type="number" step="0.01" {...register("amount")} />
          {errors.amount && (
            <p className="text-xs text-error mt-1">{errors.amount.message}</p>
          )}
        </div>
        <div>
          <label className="text-sm font-medium block mb-1">Mode *</label>
          <select
            {...register("mode")}
            className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="CHEQUE">Cheque</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="ONLINE_GATEWAY">Online Gateway</option>
          </select>
        </div>
      </div>

      <div>
        <label className="text-sm font-medium block mb-1">Donation Date *</label>
        <Input
          type="date"
          defaultValue={new Date().toISOString().slice(0, 10)}
          {...register("donationDate")}
        />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          defaultChecked
          {...register("sendWhatsAppReceipt")}
          className="h-4 w-4"
        />
        Send receipt + thank-you via WhatsApp
      </label>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Recording…" : "Record Donation"}
      </Button>
    </form>
  );
}