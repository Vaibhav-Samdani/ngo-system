// src/features/donors/actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { donorSchema, type DonorInput } from "@/lib/validation/donor";

function normalizePhone10(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return null;
}

function normalizePan(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

async function nextDonorCode() {
  const rows = await db.donor.findMany({
    select: { donorCode: true },
  });

  let maxNum = 0;
  for (const row of rows) {
    const match = row.donorCode?.match(/^DNR-(\d+)$/i);
    if (!match) continue;
    const value = Number.parseInt(match[1], 10);
    if (Number.isFinite(value) && value > maxNum) {
      maxNum = value;
    }
  }

  return `DNR-${String(maxNum + 1).padStart(5, "0")}`;
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function createDonor(
  input: DonorInput
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("donor:write");

  const parsed = donorSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Validation failed",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const phone = normalizePhone10(parsed.data.phone);
  if (parsed.data.phone && !phone) {
    return { ok: false, error: "Enter a valid 10-digit mobile number." };
  }

  const panOrTaxId = normalizePan(parsed.data.panOrTaxId);
  const email = parsed.data.email?.trim() || null;
  const address = parsed.data.address?.trim() || null;

  if (phone) {
    const existingByPhone = await db.donor.findFirst({
      where: { phone },
      select: { id: true, donorCode: true, name: true },
    });
    if (existingByPhone) {
      return {
        ok: false,
        error: `Donor already exists with this phone (${existingByPhone.donorCode} · ${existingByPhone.name}).`,
      };
    }
  }

  if (panOrTaxId) {
    const existingByPan = await db.donor.findFirst({
      where: { panOrTaxId },
      select: { id: true, donorCode: true, name: true },
    });
    if (existingByPan) {
      return {
        ok: false,
        error: `Donor already exists with this PAN (${existingByPan.donorCode} · ${existingByPan.name}).`,
      };
    }
  }

  let donor;
  for (let attempt = 0; attempt < 3; attempt++) {
    const donorCode = await nextDonorCode();
    try {
      donor = await db.$transaction(async (tx) => {
        const created = await tx.donor.create({
          data: {
            ...parsed.data,
            donorCode,
            name: parsed.data.name.trim(),
            phone,
            email,
            panOrTaxId,
            address,
            whatsappOptIn: Boolean(parsed.data.whatsappOptIn && phone),
          },
        });

        await tx.activityLog.create({
          data: {
            userId: user.id,
            action: "CREATE",
            entityType: "Donor",
            entityId: created.id,
            newValue: { donorCode: created.donorCode, name: created.name },
          },
        });

        return created;
      });
      break;
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "P2002" && attempt < 2) {
        continue;
      }
      throw err;
    }
  }

  if (!donor) {
    return { ok: false, error: "Could not allocate a unique donor code." };
  }

  revalidatePath("/donors");
  revalidatePath("/donations");
  return { ok: true, data: { id: donor.id } };
}

export async function updateDonor(
  donorId: string,
  input: DonorInput
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("donor:write");

  const parsed = donorSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Validation failed",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const phone = normalizePhone10(parsed.data.phone);
  if (parsed.data.phone && !phone) {
    return { ok: false, error: "Enter a valid 10-digit mobile number." };
  }

  const panOrTaxId = normalizePan(parsed.data.panOrTaxId);
  const email = parsed.data.email?.trim() || null;
  const address = parsed.data.address?.trim() || null;

  const before = await db.donor.findUniqueOrThrow({ where: { id: donorId } });

  const donor = await db.$transaction(async (tx) => {
    const updated = await tx.donor.update({
      where: { id: donorId },
      data: {
        ...parsed.data,
        name: parsed.data.name.trim(),
        phone,
        email,
        panOrTaxId,
        address,
        whatsappOptIn: Boolean(parsed.data.whatsappOptIn && phone),
      },
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        action: "UPDATE",
        entityType: "Donor",
        entityId: updated.id,
        previousValue: JSON.parse(JSON.stringify(before)),
        newValue: JSON.parse(JSON.stringify(updated)),
      },
    });

    return updated;
  });

  revalidatePath("/donors");
  revalidatePath(`/donors/${donorId}`);
  revalidatePath(`/donors/${donorId}/edit`);
  return { ok: true, data: { id: donor.id } };
}

export async function searchDonors(query: string) {
  await requirePermission("donor:read");
  const trimmed = query.trim();

  if (!trimmed) {
    return db.donor.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }

  const digits = trimmed.replace(/\D/g, "");

  return db.donor.findMany({
    where: {
      isActive: true,
      OR: [
        { name: { contains: trimmed, mode: "insensitive" } },
        { donorCode: { contains: trimmed, mode: "insensitive" } },
        ...(digits ? [{ phone: { contains: digits } }] : []),
        { email: { contains: trimmed, mode: "insensitive" } },
        { panOrTaxId: { contains: trimmed.toUpperCase(), mode: "insensitive" } },
      ],
    },
    orderBy: { name: "asc" },
    take: 50,
  });
}

export async function getDonorWithHistory(donorId: string) {
  await requirePermission("donor:read");
  return db.donor.findUniqueOrThrow({
    where: { id: donorId },
    include: {
      donations: {
        orderBy: { donationDate: "desc" },
        include: { fund: true, receipt: true },
      },
    },
  });
}