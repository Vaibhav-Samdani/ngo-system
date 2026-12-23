// src/app/api/receipt-pdf/route.ts
import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("no") ?? "";
  const code = raw.trim().toUpperCase();

  if (!code) {
    return NextResponse.json({ error: "Missing receipt number" }, { status: 400 });
  }

  const donation = await db.donation.findFirst({
    where: {
      status: { not: "CANCELLED" },
      OR: [
        { receiptNumber: { equals: code, mode: "insensitive" } },
        { receipt: { is: { receiptNumber: { equals: code, mode: "insensitive" } } } },
      ],
    },
    include: { donor: true, fund: true, receipt: true },
  });

  if (!donation) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const canonical = donation.receipt?.receiptNumber ?? donation.receiptNumber;
  const safeName = canonical.replace(/[^A-Za-z0-9_-]/g, "_");

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const draw = (text: string, x: number, y: number, size = 12, isBold = false) =>
    page.drawText(text.replace(/₹/g, "INR "), {
      x,
      y,
      size,
      font: isBold ? bold : font,
      color: rgb(0.1, 0.1, 0.1),
    });

  draw("Maharana Pratap Gau Upchar Kendra", 50, 780, 18, true);
  draw("Sanganer, Bhilwara, Rajasthan", 50, 758, 11);
  draw(`Receipt No: ${canonical}`, 50, 715, 12, true);
  draw(`Date: ${new Date(donation.donationDate).toLocaleDateString("en-IN")}`, 350, 715, 12);
  draw(`Donor: ${donation.donor.name} (${donation.donor.donorCode})`, 50, 680, 12);
  draw(`Fund: ${donation.fund.name}`, 50, 655, 12);
  draw(`Mode: ${donation.mode}`, 50, 630, 12);
  draw(`Amount: INR ${Number(donation.amount).toLocaleString("en-IN")}`, 50, 600, 14, true);

  const bytes = await pdfDoc.save();

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}