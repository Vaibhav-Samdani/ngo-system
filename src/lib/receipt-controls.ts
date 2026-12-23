import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";

/** Indian PAN format: 5 letters, 4 digits, 1 letter (4th letter = entity type). */
export const panSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Enter a valid 10-character PAN (e.g. ABCDE1234F)");

export function isValidPan(pan?: string | null): boolean {
  if (!pan) return false;
  return panSchema.safeParse(pan).success;
}

/** Indian Financial Year runs April 1 to March 31 -> e.g. "2026-27". */
export function getIndianFinancialYearKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed; April = 3
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endShort}`;
}

/** Atomic sequential receipt generator inside a Prisma transaction. */
export async function allocateNextReceiptNumber(
  tx: Prisma.TransactionClient,
  donationDate = new Date()
): Promise<{ fyKey: string; receiptNumber: string }> {
  const fyKey = getIndianFinancialYearKey(donationDate);

  const seq = await tx.receiptSequence.upsert({
    where: { fyKey },
    update: { lastNumber: { increment: 1 } },
    create: { fyKey, lastNumber: 1 },
  });

  const padded = String(seq.lastNumber).padStart(5, "0");
  return {
    fyKey,
    receiptNumber: `RCPT-${fyKey}-${padded}`,
  };
}

/** Dispatch-only phone formatter: DB stays 10 digits; Meta API gets 91XXXXXXXXXX. */
export function toMetaRecipientPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return null;
}