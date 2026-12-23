// src/app/api/receipts/[receiptNumber]/pdf/route.ts
import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";
import { verifyReceiptToken } from "@/lib/receipt-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "_");
}

function toPdfAscii(text: string): string {
  return text.replace(/₹/g, "INR ");
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ receiptNumber: string }> }
) {
  try {
    const { receiptNumber } = await context.params;
    const code = decodeURIComponent(receiptNumber).trim().toUpperCase();
    const token = req.nextUrl.searchParams.get("t");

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

    if (!donation) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    const canonicalReceiptNo =
      donation.receipt?.receiptNumber ?? donation.receiptNumber;
    const showPan = verifyReceiptToken(canonicalReceiptNo, token);

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const drawText = (
      text: string,
      x: number,
      y: number,
      size = 12,
      isBold = false
    ) => {
      page.drawText(toPdfAscii(text), {
        x,
        y,
        size,
        font: isBold ? bold : font,
        color: rgb(0.1, 0.1, 0.1),
      });
    };

    drawText("Maharana Pratap Gau Upchar Kendra", 50, 780, 18, true);
    drawText(
      "Sanganer, Bhilwara, Rajasthan · Official Donation Receipt",
      50,
      758,
      11
    );
    drawText(`Receipt No: ${canonicalReceiptNo}`, 50, 715, 12, true);
    drawText(
      `Date: ${new Date(donation.donationDate).toLocaleDateString("en-IN")}`,
      350,
      715,
      12
    );
    drawText(
      `Donor: ${donation.donor.name} (${donation.donor.donorCode})`,
      50,
      680,
      12
    );
    drawText(`Fund: ${donation.fund.name}`, 50, 655, 12);
    drawText(`Mode: ${donation.mode}`, 50, 630, 12);
    drawText(
      `Amount: INR ${Number(donation.amount).toLocaleString("en-IN")}`,
      50,
      600,
      14,
      true
    );
    drawText(
      `80G Status: ${
        donation.receipt?.is80GEligible
          ? showPan && donation.donor.panOrTaxId
            ? `Eligible (PAN: ${donation.donor.panOrTaxId})`
            : "Eligible"
          : "Standard"
      }`,
      50,
      572,
      11
    );

    const bytes = await pdfDoc.save();
    const safeName = sanitizeFilenamePart(canonicalReceiptNo || "receipt");

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Receipt PDF generation failed:", err);
    return NextResponse.json(
      { error: "Failed to generate PDF receipt" },
      { status: 500 }
    );
  }
}