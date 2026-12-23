"use server";

import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";

export async function exportTallyDonationsCsv(params: {
  fromIso: string;
  toIso: string;
  fundCode?: string;
}) {
  await requirePermission("report:export");

  const rows = await db.donation.findMany({
    where: {
      status: "RECORDED",
      donationDate: {
        gte: new Date(`${params.fromIso}T00:00:00.000Z`),
        lte: new Date(`${params.toIso}T23:59:59.999Z`),
      },
      ...(params.fundCode ? { fund: { code: params.fundCode } } : {}),
    },
    include: {
      donor: { select: { name: true, panOrTaxId: true, phone: true } },
      fund: { select: { code: true, name: true } },
    },
    orderBy: { donationDate: "asc" },
  });

  const escapeCsv = (val: string | number | null | undefined) => {
    const s = String(val ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const header = [
    "Date",
    "Voucher No",
    "Ledger (Party)",
    "PAN",
    "Phone (10-digit)",
    "Fund Code",
    "Payment Mode",
    "Debit Ledger",
    "Credit Ledger",
    "Amount",
  ];

  const lines = [
    header.join(","),
    ...rows.map((r) => {
      const debitLedger =
        r.mode === "CASH" ? "Cash in Hand" : "Primary Bank Account";
      const creditLedger = r.fund.isRestricted
        ? "Restricted Fund Donations"
        : "General Donations";
      return [
        r.donationDate.toISOString().slice(0, 10),
        r.receiptNumber,
        r.donor.name,
        r.donor.panOrTaxId,
        r.donor.phone,
        r.fund.code,
        r.mode,
        debitLedger,
        creditLedger,
        Number(r.amount).toFixed(2),
      ]
        .map(escapeCsv)
        .join(",");
    }),
  ];

  return lines.join("\n");
}