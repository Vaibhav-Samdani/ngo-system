import type { db } from "@/lib/db";

type TransactionClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export async function generateNextDonorCode(
  tx: TransactionClient
): Promise<string> {
  const latest = await tx.donor.findFirst({
    orderBy: { createdAt: "desc" },
    select: { donorCode: true },
  });

  const match = latest?.donorCode?.match(/(\d+)$/);
  const parsed = match ? Number.parseInt(match[1] || "0", 10) : 0;
  const nextNumber = Number.isFinite(parsed) && parsed >= 0 ? parsed + 1 : 1;

  return `DNR-${String(nextNumber).padStart(5, "0")}`;
}