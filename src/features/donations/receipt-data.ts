import "server-only";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";

export async function getOnTheFlyReceipt(receiptNumber: string) {
  // await requirePermission("donation:read");

  const donation = await db.donation.findUnique({
    where: { receiptNumber },
    include: {
      donor: true,
      fund: true,
      recordedBy: { select: { name: true, username: true } },
      receipt: true,
    },
  });

  if (!donation) return null;

  return {
    id: donation.id,
    receiptNumber: donation.receipt?.receiptNumber ?? donation.receiptNumber,
    donationDate: donation.donationDate.toISOString(),
    status: donation.status,
    amount: Number(donation.amount),
    mode: donation.mode,
    purpose: donation.purpose ?? null,
    description: donation.description ?? null,
    orgName:
      process.env.NEXT_PUBLIC_ORG_NAME ??
      "Maharana Pratap Gau Upchar Kendra, Sanganer",
    donor: {
      donorCode: donation.donor.donorCode,
      name: donation.donor.name,
      phone: donation.donor.phone,
      email: donation.donor.email,
      panOrTaxId: donation.receipt?.panSnapshot ?? donation.donor.panOrTaxId,
      address: donation.donor.address,
      city: donation.donor.city,
      state: donation.donor.state,
      postalCode: donation.donor.postalCode,
    },
    fund: {
      code: donation.fund.code,
      name: donation.fund.name,
      isRestricted: donation.fund.isRestricted,
    },
    is80GEligible: donation.receipt?.is80GEligible ?? false,
    issuedCount: donation.receipt?.issuedCount ?? 1,
    lastIssuedAt: donation.receipt?.lastIssuedAt?.toISOString() ?? null,
    recordedBy: donation.recordedBy.name,
  };
}