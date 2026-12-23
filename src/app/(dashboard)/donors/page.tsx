import Link from "next/link";
import { Plus } from "lucide-react";
import { searchDonors } from "@/features/donors/actions";
import { Button } from "@/components/ui/button";

export default async function DonorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const donors = await searchDonors(q);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Donors</h1>
        <Link href="/donors/new">
          <Button><Plus size={16} /> Add donor</Button>
        </Link>
      </div>

      <form className="max-w-sm">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by name, phone, email or code…"
          className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
        />
      </form>

      <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-muted border-b border-border">
              <th className="py-2 px-4 font-medium">Code</th>
              <th className="py-2 px-4 font-medium">Name</th>
              <th className="py-2 px-4 font-medium">Phone</th>
              <th className="py-2 px-4 font-medium">WhatsApp</th>
            </tr>
          </thead>
          <tbody>
            {donors.map((d) => (
              <tr key={d.id} className="border-b border-border/60 last:border-0 hover:bg-border/10">
                <td className="py-2 px-4">
                  <Link href={`/donors/${d.id}`} className="text-primary font-medium">{d.donorCode}</Link>
                </td>
                <td className="py-2 px-4">{d.name}</td>
                <td className="py-2 px-4 text-text-secondary">{d.phone ?? "—"}</td>
                <td className="py-2 px-4">{d.whatsappOptIn ? "Opted in" : "Not opted in"}</td>
              </tr>
            ))}
            {donors.length === 0 && (
              <tr><td colSpan={4} className="py-8 text-center text-text-muted">No donors found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
