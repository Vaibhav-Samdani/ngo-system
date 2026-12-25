import Link from "next/link";
import { Plus, Printer } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const fmtInr = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

export default async function DonationsListPage() {
  await requirePermission("donation:read");

  const donations = await db.donation.findMany({
    orderBy: [{ donationDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    include: {
      donor: {
        select: { name: true, donorCode: true, phone: true, panOrTaxId: true },
      },
      fund: { select: { code: true, name: true } },
      receipt: { select: { receiptNumber: true, is80GEligible: true } },
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-primary">Donations List</h1>
          <p className="text-xs text-text-secondary">
            Recorded donations with on-the-fly 80G receipts
          </p>
        </div>
        <Link href="/donations">
          <Button type="button" size="sm">
            <Plus size={14} className="mr-1.5" />
            Record Donation
          </Button>
        </Link>
      </div>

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
                  No donations recorded yet.
                </td>
              </tr>
            ) : (
              donations.map((d) => {
                const receiptNo = d.receipt?.receiptNumber ?? d.receiptNumber;
                const is80G =
                  d.receipt?.is80GEligible ?? Boolean(d.donor.panOrTaxId);

                return (
                  <tr
                    key={d.id}
                    className="border-b border-border/60 last:border-none hover:bg-background/50"
                  >
                    <td className="p-3 font-mono text-xs">{receiptNo}</td>
                    <td className="p-3 text-xs text-text-secondary">
                      {new Date(d.donationDate).toLocaleDateString("en-IN")}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-text">{d.donor.name}</div>
                      <div className="font-mono text-[11px] text-text-muted">
                        {d.donor.donorCode}
                        {d.donor.phone ? ` · ${d.donor.phone}` : ""}
                      </div>
                    </td>
                    <td className="p-3 text-xs">
                      <span className="font-mono">{d.fund.code}</span>
                      <span className="text-text-muted"> · {d.fund.name}</span>
                    </td>
                    <td className="p-3 text-xs">{d.mode.replace(/_/g, " ")}</td>
                    <td className="p-3 text-right font-mono font-medium">
                      {fmtInr(Number(d.amount))}
                    </td>
                    <td className="p-3 text-xs font-mono">{d.status}</td>
                    <td className="p-3 whitespace-nowrap text-right">
                      <Link
                        href={`/receipts/${encodeURIComponent(d.receiptNumber)}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4 hover:opacity-80"
                      >
                        <Printer size={12} />
                        {is80G ? "View / Print 80G Receipt" : "View / Print Receipt"}
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}