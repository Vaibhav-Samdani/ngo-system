import { NextResponse } from "next/server";
import { exportTallyDonationsCsv } from "@/features/reports/export-tally-csv";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const fromIso = searchParams.get("from") ?? new Date().toISOString().slice(0, 10);
  const toIso = searchParams.get("to") ?? new Date().toISOString().slice(0, 10);
  const fundCode = searchParams.get("fund") || undefined;

  const csv = await exportTallyDonationsCsv({ fromIso, toIso, fundCode });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tally-donations-${fromIso}-to-${toIso}.csv"`,
    },
  });
}