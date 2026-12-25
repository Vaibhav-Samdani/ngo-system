
"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";

export async function recordReceiptReissue(donationId: string) {
  if (!donationId || typeof donationId !== "string") {
    throw new Error("Invalid donation ID");
  }

  const updated = await db.$transaction(async (tx) => {
    const donation = await tx.donation.findUnique({
      where: { id: donationId },
      include: {
        donor: true,
        receipt: true,
      },
    });

    if (!donation) {
      throw new Error("Donation not found");
    }

    const now = new Date();

    const receipt = donation.receipt
      ? await tx.donationReceipt.update({
          where: { id: donation.receipt.id },
          data: {
            issuedCount: { increment: 1 },
            lastIssuedAt: now,
          },
        })
      : await tx.donationReceipt.create({
          data: {
            donationId: donation.id,
            receiptNumber: donation.receiptNumber,
            panSnapshot: donation.donor.panOrTaxId,
            is80GEligible: Boolean(donation.donor.panOrTaxId),
            issuedCount: 1,
            lastIssuedAt: now,
          },
        });

    // await tx.activityLog.create({
    //   data: {
    //     userId: "system-user", // Public / unauthenticated action
    //     action: "EXPORT",
    //     entityType: "DonationReceipt",
    //     entityId: receipt.id,
    //     newValue: {
    //       receiptNumber: receipt.receiptNumber,
    //       issuedCount: receipt.issuedCount,
    //       mode: "PUBLIC_ON_THE_FLY",
    //     },
    //   },
    // });

    return receipt;
  });

  revalidatePath(`/donations/${donationId}/receipt`);

  return updated;
}
