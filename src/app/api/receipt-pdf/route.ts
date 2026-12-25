import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;

const RED = rgb(0.86, 0.12, 0.13);
const DARK = rgb(0.12, 0.12, 0.12);
const GREY = rgb(0.45, 0.45, 0.45);
const LIGHT_GREY = rgb(0.96, 0.96, 0.96);
const CREAM = rgb(1, 0.99, 0.91);
const WHITE = rgb(1, 1, 1);
const BORDER = rgb(0.25, 0.25, 0.25);

const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

// --------------------------------------------------
// AMOUNT IN WORDS (INDIAN NUMBERING SYSTEM)
// --------------------------------------------------

function amountInWords(amount: number): string {
  const ones = [
    "", "One", "Two", "Three", "Four", "Five",
    "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen",
    "Fifteen", "Sixteen", "Seventeen", "Eighteen",
    "Nineteen",
  ];

  const tens = [
    "", "", "Twenty", "Thirty", "Forty",
    "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
  ];

  function convert(n: number): string {
    if (n === 0) return "";
    if (n < 20) return ones[n];

    if (n < 100) {
      return `${tens[Math.floor(n / 10)]} ${ones[n % 10]}`.trim();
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

  const paiseTotal = Math.round(amount * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;

  return `${convert(rupees) || "Zero"} Rupees${
    paise > 0 ? ` and ${convert(paise)} Paise` : ""
  } Only`;
}

// --------------------------------------------------
// PDF ROUTE
// --------------------------------------------------

export async function GET(req: NextRequest) {
  try {
    const raw = req.nextUrl.searchParams.get("no") ?? "";
    const code = raw.trim().toUpperCase();

    if (!code) {
      return NextResponse.json(
        { error: "Missing receipt number" },
        { status: 400 }
      );
    }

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
      return NextResponse.json(
        { error: "Receipt not found" },
        { status: 404 }
      );
    }

    const canonical = donation.receipt?.receiptNumber ?? donation.receiptNumber;
    const safeName = canonical.replace(/[^A-Za-z0-9_-]/g, "_");

    const donorAddress =
      "address" in donation.donor ? String(donation.donor.address || "").trim() : "";
    const purpose =
      "purpose" in donation ? String(donation.purpose || "").trim() : "";
    const description =
      "description" in donation ? String(donation.description || "").trim() : "";
    const donorPhone = donation.donor.phone?.trim() || "N/A";

    const amount = Number(donation.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      return NextResponse.json(
        { error: "Invalid donation amount" },
        { status: 400 }
      );
    }

    const formattedAmount = amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const donationDate = new Date(donation.donationDate)
      .toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
      .replace(/\//g, " - ");

    const paymentMode = donation.mode.replace(/_/g, " ");

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const clean = (text: string) =>
      text
        .replace(/₹/g, "Rs. ")
        .replace(/[–—]/g, "-")
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/\u00A0/g, " ")
        .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");

    const wrapText = (
      text: string,
      font: PDFFont,
      size: number,
      maxWidth: number
    ): string[] => {
      const normalized = clean(text).replace(/\s+/g, " ").trim();
      if (!normalized) return [];
      const words = normalized.split(" ");
      const lines: string[] = [];
      let current = "";

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
      return lines;
    };

    const drawText = (
      text: string,
      x: number,
      y: number,
      size = 10,
      isBold = false,
      color = DARK,
      maxWidth?: number
    ) => {
      const content = clean(text);
      const font = isBold ? bold : regular;
      let finalSize = size;

      if (maxWidth) {
        while (font.widthOfTextAtSize(content, finalSize) > maxWidth && finalSize > 6) {
          finalSize -= 0.25;
        }
      }

      page.drawText(content, { x, y, size: finalSize, font, color });
    };

    const drawCentered = (
      text: string,
      centerX: number,
      y: number,
      size = 10,
      isBold = false,
      color = DARK,
      maxWidth?: number
    ) => {
      const font = isBold ? bold : regular;
      const content = clean(text);
      let finalSize = size;

      if (maxWidth) {
        while (font.widthOfTextAtSize(content, finalSize) > maxWidth && finalSize > 6) {
          finalSize -= 0.25;
        }
      }

      const width = font.widthOfTextAtSize(content, finalSize);
      page.drawText(content, { x: centerX - width / 2, y, size: finalSize, font, color });
    };

    const drawRight = (
      text: string,
      rightX: number,
      y: number,
      size = 10,
      isBold = false,
      color = DARK
    ) => {
      const font = isBold ? bold : regular;
      const content = clean(text);
      const width = font.widthOfTextAtSize(content, size);
      drawText(content, rightX - width, y, size, isBold, color);
    };

    const rect = (
      x: number,
      y: number,
      width: number,
      height: number,
      fill?: ReturnType<typeof rgb>,
      border?: ReturnType<typeof rgb>,
      borderWidth = 0.7
    ) => {
      page.drawRectangle({
        x,
        y,
        width,
        height,
        ...(fill ? { color: fill } : {}),
        ...(border ? { borderColor: border, borderWidth } : {}),
      });
    };

    const line = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color = BORDER,
      thickness = 0.7,
      dash?: number[]
    ) => {
      page.drawLine({
        start: { x: x1, y: y1 },
        end: { x: x2, y: y2 },
        color,
        thickness,
        ...(dash ? { dashArray: dash, dashPhase: 0 } : {}),
      });
    };

    // 1. ORGANIZATION HEADER
    rect(MARGIN, 718, CONTENT_WIDTH, 104, undefined, RED, 2);
    drawCentered(
      "MAHARANA PRATAP GAU SEVA SAMITI SANGANER",
      PAGE_WIDTH / 2,
      779,
      18,
      true,
      RED,
      CONTENT_WIDTH - 30
    );
    drawCentered("Trust Reg. No: COOP/2022/BHILWARA/202022", PAGE_WIDTH / 2, 754, 10, true);
    drawCentered("Bhilwara, Phone: 8112266291", PAGE_WIDTH / 2, 730, 10);

    // 2. RECEIPT TITLE BAR
    rect(MARGIN, 665, CONTENT_WIDTH, 39, RED);
    drawCentered("Receipt", PAGE_WIDTH / 2, 677, 15, true, WHITE);

    // 3. DATE AND RECEIPT NUMBER
    drawText(`Date: ${donationDate}`, MARGIN + 3, 635, 10, true);
    drawRight(`Receipt Number: ${canonical}`, PAGE_WIDTH - MARGIN - 3, 635, 12, true);

    // 4. DONOR INFORMATION
    const donorX = MARGIN;
    const donorRight = PAGE_WIDTH - MARGIN;

    drawText("Mr./Mrs.:", donorX, 585, 10, true);
    drawText(donation.donor.name, donorX + 55, 585, 10, false, DARK, CONTENT_WIDTH - 60);
    line(donorX, 575, donorRight, 575, GREY, 0.6, [1, 2]);

    if (donorAddress) {
      drawText("Address:", donorX, 550, 10, true);
      drawText(donorAddress, donorX + 55, 550, 10, false, DARK, CONTENT_WIDTH - 60);
      line(donorX, 540, donorRight, 540, GREY, 0.6, [1, 2]);
    }

    const phoneY = donorAddress ? 515 : 550;
    drawText("Phone:", donorX, phoneY, 10, true);
    drawText(donorPhone, donorX + 42, phoneY, 10);
    const phoneLineY = phoneY - 10;
    line(donorX, phoneLineY, donorRight, phoneLineY, GREY, 0.6, [1, 2]);

    // 5. DONATION TABLE
    const tableX = MARGIN;
    const tableTop = phoneLineY - 10;
    const col1 = tableX + 65;
    const col2 = tableX + 430;
    const tableRight = PAGE_WIDTH - MARGIN;
    const headerHeight = 32;
    const rowHeight = 35;
    const totalHeight = 35;
    const tableBottom = tableTop - headerHeight - rowHeight - totalHeight;

    rect(tableX, tableTop - headerHeight, CONTENT_WIDTH, headerHeight, RED);
    drawCentered("Sr.", tableX + 32, tableTop - 21, 11, true, WHITE);
    drawCentered("Donation Type", (col1 + col2) / 2, tableTop - 21, 11, true, WHITE);
    drawRight("Amount", tableRight - 10, tableTop - 21, 11, true, WHITE);

    const rowTop = tableTop - headerHeight;
    drawCentered("1", tableX + 32, rowTop - 23, 10);
    drawText(donation.fund.name, col1 + 6, rowTop - 23, 10, false, DARK, col2 - col1 - 14);
    drawRight(formattedAmount, tableRight - 8, rowTop - 23, 10);

    const totalTop = rowTop - rowHeight;
    drawRight("Total", col2 - 10, totalTop - 23, 12, true);
    drawRight(formattedAmount, tableRight - 8, totalTop - 23, 11, true);

    rect(tableX, tableBottom, CONTENT_WIDTH, tableTop - tableBottom, undefined, BORDER, 0.8);
    line(col1, tableBottom, col1, tableTop, BORDER);
    line(col2, tableBottom, col2, tableTop, BORDER);
    line(tableX, rowTop, tableRight, rowTop, BORDER);
    line(tableX, totalTop, tableRight, totalTop, BORDER);

    // 6. AMOUNT IN WORDS / PAYMENT MODE
    const amountBoxY = tableBottom - 48;
    rect(MARGIN, amountBoxY, CONTENT_WIDTH, 39, LIGHT_GREY, rgb(0.8, 0.8, 0.8), 0.6);

    const wordsLines = wrapText(`Amount in Words: ${amountInWords(amount)}`, regular, 9, 345);
    if (wordsLines.length <= 1) {
      drawText(wordsLines[0] ?? "", MARGIN + 9, amountBoxY + 15, 9, false, DARK, 345);
    } else {
      drawText(wordsLines[0], MARGIN + 9, amountBoxY + 22, 8.5, false, DARK, 345);
      drawText(wordsLines.slice(1).join(" "), MARGIN + 9, amountBoxY + 9, 8.5, false, DARK, 345);
    }
    drawRight(`Payment Mode: ${paymentMode}`, PAGE_WIDTH - MARGIN - 9, amountBoxY + 15, 9, true);

    // 7. PURPOSE & DESCRIPTION (wrapped)
    let detailsY = amountBoxY - 18;
    if (purpose) {
      const purposeLines = wrapText(`Purpose: ${purpose}`, bold, 9.5, CONTENT_WIDTH);
      for (const l of purposeLines) {
        drawText(l, MARGIN, detailsY, 9.5, true, DARK);
        detailsY -= 14;
      }
    }
    if (description) {
      const descLines = wrapText(`Description: ${description}`, regular, 9, CONTENT_WIDTH);
      for (const l of descLines) {
        drawText(l, MARGIN, detailsY, 9, false, DARK);
        detailsY -= 13;
      }
    }

    // 8. BANK DETAILS + SIGNATURE SECTION (matched typography & spacing)
    const bottomX = MARGIN;
    const bottomY = 55;
    const bottomW = CONTENT_WIDTH;
    const bottomH = 176;
    const middleX = bottomX + bottomW / 2;

    rect(bottomX, bottomY, bottomW, bottomH, CREAM, rgb(0.8, 0.8, 0.8), 0.8);
    line(middleX, bottomY, middleX, bottomY + bottomH, rgb(0.75, 0.75, 0.75), 1);

    // Left column: Bank Details
    const leftX = bottomX + 14;
    const leftLabelW = 68;
    const leftValueX = leftX + leftLabelW;
    const leftMaxW = middleX - leftValueX - 12;

    drawText("CASH / CHEQUE / ONLINE:", leftX, bottomY + bottomH - 28, 10.5, true, DARK);
    line(leftX, bottomY + bottomH - 36, middleX - 14, bottomY + bottomH - 36, RED, 2);

    const bankRows: Array<[string, string]> = [
      ["A/c. Name:", "MAHARANA PRATAP GAU SEVA SAMITI SANGANER"],
      ["Bank Name:", "BANK OF BARODA, SANGANER, BHILWARA"],
      ["A/c. No.:", "20760100010585"],
      ["IFSC Code:", "BARB0002456"],
    ];

    bankRows.forEach(([label, value], i) => {
      const rowY = bottomY + bottomH - 64 - i * 28;
      drawText(label, leftX, rowY, 9.5, true, DARK, leftLabelW);
      drawText(value, leftValueX, rowY, 9.5, false, DARK, leftMaxW);
    });

    // Right column: Authorized Signature
    const rightCenter = (middleX + bottomX + bottomW) / 2;
    const rightEdge = bottomX + bottomW - 14;
    const rightMaxW = bottomW / 2 - 28;

    drawCentered(
      "PRESIDENT / SECRETARY / TRUSTEE",
      rightCenter,
      bottomY + bottomH - 30,
      9.5,
      true,
      DARK,
      rightMaxW
    );

    line(
      rightCenter - 68,
      bottomY + bottomH - 74,
      rightCenter + 68,
      bottomY + bottomH - 74,
      GREY,
      0.8
    );

    drawCentered("SIGNATURE", rightCenter, bottomY + bottomH - 92, 9.5, true, DARK);

    drawCentered(
      "MAHARANA PRATAP GAU SEVA SAMITI SANGANER",
      rightCenter,
      bottomY + 30,
      9,
      true,
      DARK,
      rightMaxW
    );

    drawCentered("Bhilwara", rightCenter, bottomY + 15, 9.5, false, GREY);

    // 9. SAVE PDF
    const bytes = await pdfDoc.save();

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Receipt PDF generation error:", error);
    return NextResponse.json(
      { error: "Unable to generate receipt PDF" },
      { status: 500 }
    );
  }
}