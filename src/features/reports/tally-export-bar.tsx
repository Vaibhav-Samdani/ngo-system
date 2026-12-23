"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function TallyExportBar({
  funds,
}: {
  funds: Array<{ code: string; name: string }>;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [fund, setFund] = useState("");

  const href = `/api/reports/tally-donations?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${fund ? `&fund=${encodeURIComponent(fund)}` : ""}`;

  return (
    <div className="flex flex-wrap items-end gap-3 rounded border border-border bg-surface p-3">
      <div>
        <label className="block text-[11px] text-text-secondary">From</label>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded border border-border bg-background px-2 py-1.5 text-xs" />
      </div>
      <div>
        <label className="block text-[11px] text-text-secondary">To</label>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded border border-border bg-background px-2 py-1.5 text-xs" />
      </div>
      <div>
        <label className="block text-[11px] text-text-secondary">Fund</label>
        <select value={fund} onChange={(e) => setFund(e.target.value)} className="rounded border border-border bg-background px-2 py-1.5 text-xs">
          <option value="">All Funds</option>
          {funds.map((f) => (
            <option key={f.code} value={f.code}>{f.code} · {f.name}</option>
          ))}
        </select>
      </div>
      <a href={href}>
        <Button type="button" size="sm">
          <Download size={14} className="mr-1.5" />
          Export Tally CSV
        </Button>
      </a>
    </div>
  );
}