
import { notFound } from "next/navigation";
import { getOnTheFlyReceipt } from "@/features/donations/receipt-data";
import { PrintReceiptButton } from "./print-button";

export const dynamic = "force-dynamic";

function amountInWords(amount: number): string {
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six",
    "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
    "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];

  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty",
    "Sixty", "Seventy", "Eighty", "Ninety",
  ];

  function convert(n: number): string {
    if (n === 0) return "";
    if (n < 20) return ones[n];

    if (n < 100) {
      return [tens[Math.floor(n / 10)], ones[n % 10]]
        .filter(Boolean)
        .join(" ");
    }

    if (n < 1000) {
      return `${ones[Math.floor(n / 100)]} Hundred ${convert(n % 100)}`.trim();
    }

    if (n < 100000) {
      return `${convert(Math.floor(n / 1000))} Thousand ${convert(n % 1000)}`.trim();
    }

    if (n < 10000000) {
      return `${convert(Math.floor(n / 100000))} Lakh ${convert(n % 100000)}`.trim();
    }

    return `${convert(Math.floor(n / 10000000))} Crore ${convert(n % 10000000)}`.trim();
  }

  if (!Number.isFinite(amount) || amount < 0) {
    return "Invalid Amount";
  }

  const totalPaise = Math.round(amount * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  return `${convert(rupees) || "Zero"} Rupees${
    paise > 0 ? ` and ${convert(paise)} Paise` : ""
  } Only`;
}

export default async function DonationReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const receipt = await getOnTheFlyReceipt(id);

  if (!receipt) notFound();

  const formattedAmount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(receipt.amount);

  const donationDate = new Date(receipt.donationDate).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }
  );

  const paymentMode = receipt.mode.replace(/_/g, " ");

  return (
    <main className="min-h-screen bg-background px-4 py-6 md:py-8">
      <div className="mx-auto max-w-3xl space-y-4">

        {/* Page Actions */}
        <div className="flex items-center justify-between print:hidden">
          <div>
            <h2 className="text-sm font-semibold">Donation Receipt</h2>
            <p className="text-xs text-text-secondary mt-1">
              Issued #{receipt.issuedCount} · Official record
            </p>
          </div>

          <PrintReceiptButton donationId={receipt.id} />
        </div>

        {/* Receipt */}
        <article className="relative overflow-hidden bg-white text-slate-900 border border-slate-200 shadow-sm print:shadow-none print:border-0">

          {/* Top Accent */}
          <div className="h-2 bg-emerald-800" />

          <div className="p-5 sm:p-8 space-y-6">

            {/* Organization Header */}
            <header className="flex flex-col sm:flex-row justify-between gap-4 border-b-2 border-slate-800 pb-5">
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-[0.2em] font-semibold text-emerald-800">
                  Official Donation Acknowledgement
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  {receipt.orgName}
                </h1>

                <p className="text-sm text-slate-500">
                  Registered Non-Profit Organization
                </p>
              </div>

              <div className="sm:text-right space-y-1.5">
                <div className="inline-block border border-emerald-800 px-4 py-2 text-center">
                  <p className="text-[10px] uppercase tracking-widest text-emerald-800 font-semibold">
                    Receipt No.
                  </p>
                  <p className="font-mono font-bold text-sm mt-1">
                    {receipt.receiptNumber}
                  </p>
                </div>

                <p className="text-xs text-slate-500">
                  Date: {donationDate}
                </p>
              </div>
            </header>

            {/* Receipt Status */}
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold">Donation Details</h2>

              <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-800 border border-emerald-700 px-3 py-1">
                {receipt.status}
              </span>
            </div>

            {/* Donor Information */}
            <section className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Received with thanks from
                  </p>
                  <p className="font-semibold text-base">
                    {receipt.donor.name}
                  </p>
                </div>

                <div className="space-y-1 sm:text-right">
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Donor ID
                  </p>
                  <p className="font-mono text-sm font-medium">
                    {receipt.donor.donorCode}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Contact Number
                  </p>
                  <p className="text-sm">
                    {receipt.donor.phone || "Not provided"}
                  </p>
                </div>

                <div className="space-y-1 sm:text-right">
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    PAN / Tax ID
                  </p>
                  <p className="font-mono text-sm">
                    {receipt.donor.panOrTaxId || "Not provided"}
                  </p>
                </div>
              </div>
            </section>

            {/* Amount Section */}
            <section className="border-y border-slate-200 py-4 space-y-3">
              <div className="flex flex-col sm:flex-row justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Amount Received
                  </p>
                  <p className="text-3xl sm:text-4xl font-bold tracking-tight text-emerald-800 mt-1.5">
                    {formattedAmount}
                  </p>
                </div>

                <div className="sm:text-right">
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Payment Mode
                  </p>
                  <p className="font-semibold capitalize mt-1.5">
                    {paymentMode}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3">
                <p className="text-xs uppercase tracking-wider text-slate-500 mb-1.5">
                  Amount in Words
                </p>
                <p className="text-sm font-semibold capitalize">
                  {amountInWords(receipt.amount)}
                </p>
              </div>
            </section>

            {/* Fund Information */}
            <section className="space-y-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
                Donation Allocation
              </h3>

              <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 p-3">
                <div>
                  <p className="text-xs text-slate-500">Fund Name</p>
                  <p className="font-semibold text-sm mt-1">
                    {receipt.fund.name}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-slate-500">Fund Code</p>
                  <p className="font-mono text-sm font-semibold mt-1">
                    {receipt.fund.code}
                  </p>
                </div>
              </div>
            </section>

            {/* Declaration */}
            <section className="border-t border-slate-200 pt-3 space-y-1">
              <p className="text-xs text-slate-600 leading-relaxed">
                We sincerely thank you for your generous contribution.
                Your donation has been recorded in our accounting system
                and will be utilized for the designated charitable purposes
                of the organization.
              </p>

              {receipt.is80GEligible && (
                <p className="text-xs font-semibold text-emerald-800">
                  This donation is marked as eligible for Section 80G
                  tax deduction, subject to applicable statutory conditions
                  and valid approval of the organization.
                </p>
              )}
            </section>

            {/* Footer */}
            <footer className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-300">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">Recorded By</p>
                <p className="text-sm font-semibold">
                  {receipt.recordedBy}
                </p>
              </div>

              <div className="text-right space-y-6">
                <div>
                  <p className="text-xs text-slate-500">
                    For {receipt.orgName}
                  </p>
                </div>

                <div className="border-t border-slate-400 pt-2 inline-block min-w-36">
                  <p className="text-xs font-semibold">
                    Authorized Signatory
                  </p>
                </div>
              </div>
            </footer>

            {/* Receipt Disclaimer */}
            <div className="text-center border-t border-dashed border-slate-300 pt-3">
              <p className="text-[10px] text-slate-400">
                Computer-generated donation receipt.
                No physical signature is required unless specified by the organization.
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                Receipt Reference: {receipt.id}
              </p>
            </div>

          </div>
        </article>

        <p className="text-center text-xs text-text-secondary print:hidden">
          Please retain this receipt for your records.
        </p>
      </div>

      {/* Print Styles */}
      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 10mm;
          }

          body {
            background: white !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          main {
            min-height: auto !important;
            padding: 0 !important;
            background: white !important;
          }

          article {
            max-width: 100% !important;
            border: none !important;
            box-shadow: none !important;
          }
        }
      `}</style>
    </main>
  );
}
