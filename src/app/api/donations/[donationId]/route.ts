// src/app/api/donations/[donationId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ donationId: string }> }
) {
  await requirePermission("donation:read");
  const { donationId } = await context.params;

  const donation = await db.donation.findUnique({
    where: { id: donationId },
    include: {
      donor: {
        select: {
          id: true,
          donorCode: true,
          name: true,
          phone: true,
          email: true,
          panOrTaxId: true,
        },
      },
      fund: {
        select: { id: true, code: true, name: true },
      },
      receipt: {
        select: { id: true, receiptNumber: true, is80GEligible: true },
      },
    },
  });

  if (!donation) {
    return NextResponse.json({ error: "Donation not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, data: donation });
}