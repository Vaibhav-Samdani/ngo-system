import { notFound } from "next/navigation";
import { getOnTheFlyReceipt } from "@/features/donations/receipt-data";
import { PrintReceiptButton } from "@/components/print-button";

export const dynamic = "force-dynamic";

// --------------------------------------------------
// AMOUNT IN WORDS
// --------------------------------------------------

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
    if (n < 20) return ones[n] || "";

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

// --------------------------------------------------
// RECEIPT PAGE
// --------------------------------------------------

export default async function DonationReceiptPage({
  params,
}: {
  params: Promise<{ receiptNumber: string }>;
}) {
  const { receiptNumber } = await params;
  const receipt = await getOnTheFlyReceipt(receiptNumber);

  if (!receipt) notFound();

  // ------------------------------------------------
  // FORMATTED DATA
  // ------------------------------------------------

  const numericAmount = Number(receipt.amount);

  const formattedAmount = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numericAmount) ? numericAmount : 0);

  const donationDate = new Date(receipt.donationDate)
    .toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })
    .replace(/\//g, " - ");

  const paymentMode = receipt.mode.replace(/_/g, " ");

  const donorAddress = receipt.donor.address?.trim() || "";
  const donorPhone = receipt.donor.phone?.trim() || "N/A";

  const purpose = receipt.purpose?.trim() || "";
  const description = receipt.description?.trim() || "";

  return (
    <main className="min-h-screen bg-gray-100 px-3 py-6 print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl space-y-4">
        {/* ------------------------------------------ */}
        {/* PAGE ACTIONS */}
        {/* ------------------------------------------ */}

        <div className="flex items-center justify-between print:hidden">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              Donation Receipt
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Receipt #{receipt.receiptNumber}
            </p>
          </div>

          <PrintReceiptButton
            donationId={receipt.id}
            receiptNumber={receipt.receiptNumber}
          />
        </div>

        {/* ------------------------------------------ */}
        {/* RECEIPT */}
        {/* ------------------------------------------ */}

        <article className="receipt-paper border border-gray-200 bg-white p-4 text-gray-800 shadow-sm sm:p-6">
          {/* ORGANIZATION HEADER */}

          <header className="space-y-2 border-2 border-red-600 px-3 py-4 text-center">
            <h1 className="text-xl font-bold uppercase tracking-wide text-red-600 sm:text-2xl">
              {receipt.orgName}
            </h1>

            <p className="text-xs font-semibold sm:text-sm">
              Trust Reg. No: COOP/2022/BHILWARA/202022
            </p>

            <p className="text-xs text-gray-700 sm:text-sm">
              Bhilwara, Phone: 8112266291
            </p>
          </header>

          {/* RECEIPT TITLE */}

          <div className="mt-2 bg-red-600 py-2 text-center text-white">
            <h2 className="text-lg font-bold">Donation Receipt</h2>
          </div>

          {/* DATE AND RECEIPT NUMBER */}

          <section className="flex flex-col justify-between gap-2 py-5 text-sm sm:flex-row">
            <p>
              <strong>Date:</strong> {donationDate}
            </p>

            <p className="sm:text-right">
              <strong>Receipt Number:</strong>{" "}
              <span className="font-bold">{receipt.receiptNumber}</span>
            </p>
          </section>

          {/* DONOR INFORMATION */}

          <section className="text-sm">
            <div className="border-b border-dotted border-gray-400 py-3">
              <strong>Mr./Mrs.:</strong> {receipt.donor.name}
            </div>

            {donorAddress && (
              <div className="break-words border-b border-dotted border-gray-400 py-3">
                <strong>Address:</strong> {donorAddress}
              </div>
            )}

            <div className="border-b border-dotted border-gray-400 py-3">
              <strong>Phone:</strong> {donorPhone}
            </div>
          </section>

          {/* DONATION DETAILS TABLE */}

          <section className="mt-3">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-red-600 text-white">
                  <th className="w-[11%] border border-gray-900 px-2 py-3 text-center">
                    Sr.
                  </th>

                  <th className="border border-gray-900 px-3 py-3 text-left">
                    Donation Type
                  </th>

                  <th className="w-[25%] border border-gray-900 px-2 py-3 text-right">
                    Amount
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td className="border border-gray-900 px-2 py-3 text-center">
                    1
                  </td>

                  <td className="break-words border border-gray-900 px-3 py-3">
                    {receipt.fund.name}
                  </td>

                  <td className="border border-gray-900 px-2 py-3 text-right tabular-nums">
                    {formattedAmount}
                  </td>
                </tr>
              </tbody>

              <tfoot>
                <tr className="font-bold">
                  <td
                    colSpan={2}
                    className="border border-gray-900 px-3 py-3 text-right"
                  >
                    Total
                  </td>

                  <td className="border border-gray-900 px-2 py-3 text-right tabular-nums">
                    {formattedAmount}
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* AMOUNT IN WORDS AND PAYMENT MODE */}

          <section className="mt-3 grid grid-cols-1 gap-2 border border-gray-300 bg-gray-50 p-3 text-sm sm:grid-cols-2 sm:gap-4">
            <div className="break-words">
              <p className="mb-1 font-bold text-gray-700">Amount in Words</p>

              <p className="leading-relaxed">{amountInWords(numericAmount)}</p>
            </div>

            <div className="sm:text-right">
              <p className="mb-1 font-bold text-gray-700">Payment Mode</p>

              <p className="capitalize">{paymentMode}</p>
            </div>
          </section>

          {/* PURPOSE AND DESCRIPTION */}

          {/* {(purpose || description) && ( */}
            <section className="mt-3 space-y-2 border border-gray-300 p-3 text-sm">
              <div className="break-words">
                <strong className="text-gray-700">Purpose:</strong>{" "}
              {purpose && (
                  <>{purpose}</>
                )}
                </div>

              {description && (
                <div className="break-words">
                  <strong className="text-gray-700">Description:</strong>{" "}
                  <span className="whitespace-pre-wrap">{description}</span>
                </div>
              )}
            </section>
          {/* )} */}

          {/* BANK DETAILS AND SIGNATURE */}

          <section className="mt-5 grid grid-cols-1 border border-gray-300 bg-amber-50 sm:grid-cols-2">
            {/* BANK DETAILS */}

            <div className="space-y-3 p-3 text-sm sm:p-4">
              <h3 className="border-b-2 border-red-600 pb-2 font-bold uppercase">
                Cash / Cheque / Online
              </h3>

              <p>
                <strong>A/c. Name:</strong> TRUST NAME OR ORGANIZATION NAME
              </p>

              <p>
                <strong>Bank Name:</strong> BANK NAME
              </p>

              <p>
                <strong>A/c. No.:</strong> ACCOUNT NUMBER
              </p>

              <p>
                <strong>IFSC Code:</strong> IFSC CODE
              </p>
            </div>

            {/* AUTHORIZED SIGNATURE */}

            <div className="flex min-h-[200px] flex-col justify-between border-t border-gray-300 p-4 sm:border-l sm:border-t-0">
              <div className="text-right">
                <p className="text-sm font-bold uppercase">
                  President / Secretary / Trustee
                </p>

                <div className="ml-auto mt-4 w-32 border-b border-gray-500" />
              </div>

              <div className="space-y-5 text-right">
                <p className="text-sm font-bold uppercase">Signature</p>

                <div>
                  <p className="text-sm font-bold uppercase">
                    {receipt.orgName}
                  </p>

                  <p className="mt-1 text-sm text-gray-700">Bhilwara</p>
                </div>
              </div>
            </div>
          </section>
        </article>

        {/* FOOTER */}

        <p className="text-center text-xs text-gray-500 print:hidden">
          Please retain this receipt for your records.
        </p>
      </div>

      {/* -------------------------------------------- */}
      {/* PRINT STYLES */}
      {/* -------------------------------------------- */}

      <style>{`
        @page {
          size: A4 portrait;
          margin: 10mm;
        }

        @media print {
          html,
          body {
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
          }

          main {
            min-height: 0 !important;
            padding: 0 !important;
            background: white !important;
          }

          main > div {
            max-width: none !important;
            width: 100% !important;
            margin: 0 !important;
            gap: 0 !important;
          }

          .receipt-paper {
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }

          .print\\:hidden {
            display: none !important;
          }

          article,
          section,
          header,
          table,
          tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>
    </main>
  );
}