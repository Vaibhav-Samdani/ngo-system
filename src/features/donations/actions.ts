"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { allocateNextReceiptNumber, isValidPan } from "@/lib/receipt-controls";
import { postDonationToLedger } from "@/lib/accounting/post-ledger";

const donationModeSchema = z.enum([
  "CASH",
  "BANK_TRANSFER",
  "CHEQUE",
  "UPI",
  "CARD",
  "ONLINE_GATEWAY",
]);

const recordDonationSchema = z.object({
  donorId: z.string().optional(),
  donorName: z.string().trim().min(2, "Donor name is required").max(160),
  donorPhone: z.string().trim().optional().or(z.literal("")),
  donorEmail: z
    .string()
    .trim()
    .email("Invalid email")
    .optional()
    .or(z.literal("")),
  donorPan: z.string().trim().optional().or(z.literal("")),
  donorAddress: z.string().trim().max(300).optional().or(z.literal("")),
  whatsappOptIn: z.boolean().optional(),
  fundId: z.string().min(1, "Select a fund"),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  mode: donationModeSchema,
  donationDate: z.string().optional(),
  issue80G: z.boolean().optional(),
  purpose: z.string().trim().max(200).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export type RecordDonationInput = z.infer<typeof recordDonationSchema>;

function normalizePhone10(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return null;
}

export async function recordDonation(input: RecordDonationInput) {
  const actor = await requirePermission("donation:create");

  const parsed = recordDonationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid donation details.",
    };
  }

  const data = parsed.data;
  const normalizedPhone = normalizePhone10(data.donorPhone);
  if (data.donorPhone && !normalizedPhone) {
    return {
      ok: false as const,
      error: "Enter a valid 10-digit mobile number.",
    };
  }

  const normalizedPan = data.donorPan ? data.donorPan.toUpperCase() : null;
  if (normalizedPan && !isValidPan(normalizedPan)) {
    return {
      ok: false as const,
      error: "Enter a valid 10-character PAN (e.g. ABCDE1234F).",
    };
  }

  if (data.issue80G && !normalizedPan) {
    return {
      ok: false as const,
      error: "PAN is required to issue an 80G-eligible receipt.",
    };
  }

  const donationDate = data.donationDate
    ? new Date(data.donationDate)
    : new Date();
  const amountNum = Number(data.amount);

  try {
    const result = await db.$transaction(async (tx) => {
      // Match existing donor by ID, 10-digit phone, or PAN so duplicates are never inserted.
      let donor = data.donorId
        ? await tx.donor.findUnique({ where: { id: data.donorId } })
        : null;

      if (!donor && normalizedPhone) {
        donor = await tx.donor.findFirst({ where: { phone: normalizedPhone } });
      }

      if (!donor && normalizedPan) {
        donor = await tx.donor.findFirst({
          where: { panOrTaxId: normalizedPan },
        });
      }

      let createdNewDonor = false;

      if (!donor) {
        const suffix = randomUUID().slice(0, 6).toUpperCase();
        donor = await tx.donor.create({
          data: {
            donorCode: `DNR-${suffix}`,
            name: data.donorName,
            phone: normalizedPhone,
            email: data.donorEmail || null,
            panOrTaxId: normalizedPan,
            address: data.donorAddress || null,
            whatsappOptIn: Boolean(data.whatsappOptIn && normalizedPhone),
            isActive: true,
          },
        });
        createdNewDonor = true;
      } else {
        donor = await tx.donor.update({
          where: { id: donor.id },
          data: {
            name: donor.name || data.donorName,
            phone: donor.phone ?? normalizedPhone,
            email: donor.email ?? (data.donorEmail || null),
            panOrTaxId: donor.panOrTaxId ?? normalizedPan,
            address: donor.address ?? (data.donorAddress || null),
            whatsappOptIn: data.whatsappOptIn ? true : donor.whatsappOptIn,
          },
        });
      }

      const { receiptNumber } = await allocateNextReceiptNumber(
        tx,
        donationDate,
      );
      const effectivePan = donor.panOrTaxId ?? normalizedPan;
      const eligible80G = Boolean(data.issue80G && effectivePan);

      const donation = await tx.donation.create({
        data: {
          receiptNumber,
          donorId: donor.id,
          fundId: data.fundId,
          amount: amountNum,
          mode: data.mode,
          donationDate,
          status: "RECORDED",
          recordedById: actor.id,
          purpose: data.purpose || null,
          description: data.description || null,
        },
      });

      await tx.donationReceipt.create({
        data: {
          donationId: donation.id,
          receiptNumber,
          panSnapshot: effectivePan,
          is80GEligible: eligible80G,
          issuedCount: 1,
          lastIssuedAt: new Date(),
        },
      });

      // Automatically post DR Cash in Hand (1001) / CR Donation Income (4001)
      await postDonationToLedger(tx, {
        donationId: donation.id,
        receiptNumber: donation.receiptNumber,
        fundId: donation.fundId,
        amount: donation.amount,
        donationDate: donation.donationDate,
        postedById: actor.id,
      });

      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "CREATE",
          entityType: "Donation",
          entityId: donation.id,
          newValue: {
            receiptNumber,
            donorId: donor.id,
            donorCode: donor.donorCode,
            createdNewDonor,
            amount: amountNum,
            mode: data.mode,
            is80GEligible: eligible80G,
          },
        },
      });

      return {
        id: donation.id,
        receiptNumber: donation.receiptNumber,
        donorCode: donor.donorCode,
        createdNewDonor,
      };
    });

    revalidatePath("/donations");
    revalidatePath("/donations/list");
    revalidatePath("/accounting");
    revalidatePath("/accounting/accounts");
    return { ok: true as const, data: result };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save donation.",
    };
  }
}
