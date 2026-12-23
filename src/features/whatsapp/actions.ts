// src/features/whatsapp/actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import {
  sendDonationReceiptTemplate,
  sendDonationReminderTemplate,
} from "@/lib/whatsapp";

export async function sendReceiptWhatsAppAction(donationId: string) {
  const actor = await requirePermission("whatsapp:send");

  const donation = await db.donation.findUnique({
    where: { id: donationId },
    include: {
      donor: true,
      fund: true,
      receipt: true,
    },
  });

  if (!donation) {
    return { ok: false as const, error: "Donation not found." };
  }
  if (donation.status === "CANCELLED") {
    return { ok: false as const, error: "Cannot send receipt for a cancelled donation." };
  }
  if (!donation.donor.phone) {
    return { ok: false as const, error: "Donor has no mobile number recorded." };
  }
  if (!donation.donor.whatsappOptIn) {
    return { ok: false as const, error: "Donor has not opted in for WhatsApp messages." };
  }

  const receiptNumber = donation.receipt?.receiptNumber ?? donation.receiptNumber;
  const hasPan = Boolean(donation.donor.panOrTaxId);
  const status80G = donation.receipt?.is80GEligible
    ? hasPan
      ? `Eligible (PAN: ${donation.donor.panOrTaxId})`
      : "Eligible (PAN pending)"
    : "Standard";

  try {
    const sent = await sendDonationReceiptTemplate({
      phone: donation.donor.phone,
      donorName: donation.donor.name,
      amountInr: Number(donation.amount).toLocaleString("en-IN"),
      receiptNumber,
      donationDate: new Date(donation.donationDate).toLocaleDateString("en-IN"),
      fundName: donation.fund.name,
      status80G,
    });

    await db.activityLog.create({
      data: {
        userId: actor.id,
        action: "WHATSAPP_RECEIPT_SENT",
        entityType: "Donation",
        entityId: donation.id,
        newValue: {
          template: "donation_receipt_80g",
          wamid: sent.wamid,
          pageUrl: sent.pageUrl,
          pdfUrl: sent.pdfUrl,
        },
      },
    });

    revalidatePath("/donations");
    revalidatePath(`/donors/${donation.donorId}`);
    return { ok: true as const, data: sent };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send WhatsApp receipt.";
    return { ok: false as const, error: message };
  }
}

export async function sendReminderWhatsAppAction(input: {
  donorId: string;
  amountInr: number;
  purpose: string;
  dueDate: string;
}) {
  const actor = await requirePermission("whatsapp:send");

  const donor = await db.donor.findUnique({ where: { id: input.donorId } });
  if (!donor) {
    return { ok: false as const, error: "Donor not found." };
  }
  if (!donor.phone || !donor.whatsappOptIn) {
    return {
      ok: false as const,
      error: "Donor needs a valid phone number and WhatsApp opt-in.",
    };
  }

  try {
    const sent = await sendDonationReminderTemplate({
      phone: donor.phone,
      donorName: donor.name,
      amountInr: input.amountInr.toLocaleString("en-IN"),
      purpose: input.purpose.trim() || "Gau Seva Pledge",
      dueDate: input.dueDate,
      referenceCode: donor.donorCode,
    });

    await db.activityLog.create({
      data: {
        userId: actor.id,
        action: "WHATSAPP_REMINDER_SENT",
        entityType: "Donor",
        entityId: donor.id,
        newValue: {
          template: "donation_reminder_due",
          wamid: sent.wamid,
          purpose: input.purpose,
          dueDate: input.dueDate,
        },
      },
    });

    revalidatePath(`/donors/${donor.id}`);
    return { ok: true as const, data: sent };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send WhatsApp reminder.";
    return { ok: false as const, error: message };
  }
}