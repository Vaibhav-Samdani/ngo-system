// src/app/receipts/[receiptNumber]/page.tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { verifyReceiptToken } from "@/lib/receipt-link";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function PublicReceiptDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ receiptNumber: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { receiptNumber } = await params;
  const { t } = await searchParams;
  const code = decodeURIComponent(receiptNumber).trim().toUpperCase();

  const donation = await db.donation.findFirst({
    where: {
      status: { not: "CANCELLED" },
      OR: [
        { receiptNumber: { equals: code, mode: "insensitive" } },
        {
          receipt: {
            is: { receiptNumber: { equals: code, mode: "insensitive" } },
          },
        },
      ],
    },
    include: {
      donor: true,
      fund: true,
      receipt: true,
    },
  });

  if (!donation) notFound();

  const canonicalReceiptNo =
    donation.receipt?.receiptNumber ?? donation.receiptNumber;
  const hasValidToken = verifyReceiptToken(canonicalReceiptNo, t);
  const pdfUrl = `/api/receipts/${encodeURIComponent(canonicalReceiptNo)}/pdf${
    t ? `?t=${encodeURIComponent(t)}` : ""
  }`;

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/receipts"
          className="text-sm underline text-muted-foreground"
        >
          ← Search another receipt
        </Link>
        <div className="flex gap-2">
          <a
            href={`/api/receipt-pdf?no=${encodeURIComponent(canonicalReceiptNo)}`}
          >
            <Button type="button">Download PDF</Button>
          </a>
        </div>
      </div>

      <article className="rounded-xl border p-6 md:p-8 space-y-6 bg-white text-stone-900">
        <div className="border-b pb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-amber-800">
              Official Donation Receipt
            </p>
            <h1 className="text-xl font-semibold">
              Maharana Pratap Gau Upchar Kendra
            </h1>
            <p className="text-xs text-stone-600">
              Sanganer, Bhilwara, Rajasthan
            </p>
          </div>
          <div className="text-right font-mono text-sm">
            <div>{canonicalReceiptNo}</div>
            <div className="text-xs text-stone-500">
              {new Date(donation.donationDate).toLocaleDateString("en-IN")}
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-stone-500">Donor Name</dt>
            <dd className="font-medium">{donation.donor.name}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Donor Code</dt>
            <dd className="font-mono">{donation.donor.donorCode}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Fund</dt>
            <dd className="font-medium">{donation.fund.name}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Payment Mode</dt>
            <dd>{donation.mode}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Amount Received</dt>
            <dd className="text-lg font-semibold">
              ₹{Number(donation.amount).toLocaleString("en-IN")}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">80G Tax Exemption</dt>
            <dd>
              {donation.receipt?.is80GEligible
                ? `Eligible${hasValidToken && donation.donor.panOrTaxId ? ` (PAN: ${donation.donor.panOrTaxId})` : ""}`
                : "Standard Receipt"}
            </dd>
          </div>
        </dl>

        {!hasValidToken && (
          <p className="rounded bg-stone-100 p-3 text-xs text-stone-600">
            Opened via direct receipt number. Links shared via WhatsApp include
            a signed token for full PAN verification.
          </p>
        )}
      </article>
    </main>
  );
}
