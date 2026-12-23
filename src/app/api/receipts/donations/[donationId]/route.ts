import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readReceiptPdf } from "@/lib/storage/receipts";

/**
 * Serves a receipt PDF by donation id. Intentionally unauthenticated so the
 * WhatsApp Graph API (an external server) can fetch it when attaching the
 * receipt to a message — the donationId (a cuid) is the access control here.
 * In production, prefer short-lived signed URLs from your object store
 * instead of this route, and consider rotating/expiring the link.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ donationId: string }> }) {
  const { donationId } = await params;
  const receipt = await db.donationReceipt.findUnique({ where: { donationId } });
  if (!receipt) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const pdf = await readReceiptPdf(receipt.pdfPath);
  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="receipt-${donationId}.pdf"`,
    },
  });
}
