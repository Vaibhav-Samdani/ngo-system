import { getDonorWithHistory } from "@/features/donors/actions";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import Link from "next/link";

export default async function DonorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const donor = await getDonorWithHistory(id);
  const totalGiven = donor.donations
    .filter((d) => d.status === "RECORDED")
    .reduce((sum, d) => sum + Number(d.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">{donor.name}</h1>
          <p className="text-sm text-text-secondary">{donor.donorCode} · {donor.phone ?? "No phone on file"}</p>
        </div>
        <Link href={`/donors/${donor.id}/edit`} className="text-sm text-primary font-medium">Edit</Link>
      </div>

      <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4 flex gap-8">
        <div>
          <div className="text-xs text-text-muted">Total given (lifetime)</div>
          <div className="text-lg font-semibold font-financial text-success">{formatCurrency(totalGiven)}</div>
        </div>
        <div>
          <div className="text-xs text-text-muted">Donations recorded</div>
          <div className="text-lg font-semibold font-financial">{donor.donations.length}</div>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-muted border-b border-border">
              <th className="py-2 px-4 font-medium">Date</th>
              <th className="py-2 px-4 font-medium">Receipt</th>
              <th className="py-2 px-4 font-medium">Fund</th>
              <th className="py-2 px-4 font-medium">Status</th>
              <th className="py-2 px-4 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {donor.donations.map((d) => (
              <tr key={d.id} className="border-b border-border/60 last:border-0">
                <td className="py-2 px-4">{format(d.donationDate, "dd MMM yyyy")}</td>
                <td className="py-2 px-4">
                  {d.receipt ? (
                    <a href={`/api/receipts/${d.id}`} target="_blank" className="text-primary">{d.receiptNumber}</a>
                  ) : d.receiptNumber}
                </td>
                <td className="py-2 px-4">{d.fund.name}</td>
                <td className="py-2 px-4">
                  <span className={d.status === "RECORDED" ? "text-success" : "text-error"}>{d.status}</span>
                </td>
                <td className="py-2 px-4 text-right font-financial">{formatCurrency(Number(d.amount))}</td>
              </tr>
            ))}
            {donor.donations.length === 0 && (
              <tr><td colSpan={5} className="py-8 text-center text-text-muted">No donations recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
