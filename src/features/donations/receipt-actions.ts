"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";

export async function recordReceiptReissue(donationId: string) {
  const actor = await requirePermission("donation:read");

  const updated = await db.$transaction(async (tx) => {
    const donation = await tx.donation.findUnique({
      where: { id: donationId },
      include: { donor: true, receipt: true },
    });
    if (!donation) return null;

    const receipt = donation.receipt
      ? await tx.donationReceipt.update({
          where: { id: donation.receipt.id },
          data: {
            issuedCount: { increment: 1 },
            lastIssuedAt: new Date(),
          },
        })
      : await tx.donationReceipt.create({
          data: {
            donationId: donation.id,
            receiptNumber: donation.receiptNumber,
            panSnapshot: donation.donor.panOrTaxId,
            is80GEligible: Boolean(donation.donor.panOrTaxId),
            issuedCount: 1,
            lastIssuedAt: new Date(),
          },
        });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "EXPORT",
        entityType: "DonationReceipt",
        entityId: receipt.id,
        newValue: {
          receiptNumber: receipt.receiptNumber,
          issuedCount: receipt.issuedCount,
          mode: "ON_THE_FLY",
        },
      },
    });

    return receipt;
  });

  revalidatePath(`/donations/${donationId}/receipt`);
  return updated;
}