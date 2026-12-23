// src/app/receipts/page.tsx
import Link from "next/link";
import { db } from "@/lib/db";
import { signReceiptToken } from "@/lib/receipt-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

function maskPhone(phone?: string | null): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `XXXXXX${digits.slice(-4)}`;
}

export default async function PublicReceiptLookupPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const query = q.trim();
  const digitsOnly = query.replace(/\D/g, "");

  let results: Array<{
    id: string;
    receiptNumber: string;
    donationDate: Date;
    amount: unknown;
    status: string;
    donorName: string;
    donorPhone: string | null;
    fundName: string;
    is80GEligible: boolean;
  }> = [];

  if (query.length >= 3) {
    const donations = await db.donation.findMany({
      where: {
        status: { not: "CANCELLED" },
        OR: [
          {
            receiptNumber: { equals: query.toUpperCase(), mode: "insensitive" },
          },
          {
            receipt: {
              is: {
                receiptNumber: {
                  equals: query.toUpperCase(),
                  mode: "insensitive",
                },
              },
            },
          },
          ...(digitsOnly.length >= 10
            ? [
                {
                  donor: {
                    is: { phone: { endsWith: digitsOnly.slice(-10) } },
                  },
                },
              ]
            : []),
        ],
      },
      orderBy: { donationDate: "desc" },
      take: 25,
      include: {
        donor: { select: { name: true, phone: true } },
        fund: { select: { name: true } },
        receipt: { select: { receiptNumber: true, is80GEligible: true } },
      },
    });

    results = donations.map((d) => ({
      id: d.id,
      receiptNumber: d.receipt?.receiptNumber ?? d.receiptNumber,
      donationDate: d.donationDate,
      amount: d.amount,
      status: d.status,
      donorName: d.donor.name,
      donorPhone: d.donor.phone,
      fundName: d.fund.name,
      is80GEligible: Boolean(d.receipt?.is80GEligible),
    }));
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-12 space-y-6">
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-wider text-amber-700">
          Maharana Pratap Gau Upchar Kendra · Sanganer
        </p>
        <h1 className="text-2xl font-semibold">Find Your Donation Receipt</h1>
        <p className="text-sm text-muted-foreground">
          Enter your receipt number (e.g. RCP-2026-00042) or 10-digit mobile
          number.
        </p>
      </div>

      <form method="GET" className="flex gap-2">
        <Input
          name="q"
          defaultValue={query}
          placeholder="Receipt no. or 10-digit mobile number"
          required
          minLength={3}
        />
        <Button type="submit">Search</Button>
      </form>

      {query.length >= 3 && (
        <div className="space-y-3">
          {results.length === 0 ? (
            <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
              No receipts found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item) => {
              const token = signReceiptToken(item.receiptNumber);
              const viewHref = `/receipts/${encodeURIComponent(
                item.receiptNumber,
              )}?t=${token}`;
              const pdfHref = `/api/receipt-pdf?no=${encodeURIComponent(item.receiptNumber)}`;

              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
                >
                  <div className="space-y-0.5">
                    <div className="font-mono text-sm font-semibold">
                      {item.receiptNumber}
                    </div>
                    <div className="text-sm">
                      {item.donorName} · {maskPhone(item.donorPhone)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.fundName} ·{" "}
                      {new Date(item.donationDate).toLocaleDateString("en-IN")}{" "}
                      · ₹{Number(item.amount).toLocaleString("en-IN")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={viewHref}>
                      <Button type="button" variant="outline" size="sm">
                        View
                      </Button>
                    </Link>
                    <a
                      href={pdfHref}
                    >
                      <Button type="button">Download PDF</Button>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </main>
  );
}
