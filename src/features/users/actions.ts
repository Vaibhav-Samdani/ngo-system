"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/lib/db";
import { requirePermission, type Role } from "@/lib/rbac";
import {
  createUserSchema,
  resetPasswordSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
} from "@/lib/validation/user";
import type { ActionResult } from "@/features/donors/actions";

function normalizeTenDigitPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return null;
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function getUsersSnapshot() {
  const currentUser = await requirePermission("user:manage");

  const users = await db.user.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      phoneNumber: true,
      emailVerified: true,
      role: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: {
          sessions: true,
          recordedDonations: true,
          recordedExpenses: true,
          postedJournalEntries: true,
        },
      },
    },
  });

  return {
    currentUserId: currentUser.id,
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      email: u.email,
      phoneNumber: u.phoneNumber,
      emailVerified: u.emailVerified,
      role: u.role as Role,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      activeSessions: u._count.sessions,
      activityCount:
        u._count.recordedDonations +
        u._count.recordedExpenses +
        u._count.postedJournalEntries,
    })),
  };
}

export async function createStaffUser(
  input: CreateUserInput
): Promise<ActionResult<{ id: string }>> {
  const admin = await requirePermission("user:manage");

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Validation failed",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const data = parsed.data;
  const normalizedUsername = normalizeUsername(data.username);
  const normalizedEmail = data.email.trim().toLowerCase();
  const normalizedPhone = normalizeTenDigitPhone(data.phoneNumber);

  if (data.phoneNumber && !normalizedPhone) {
    return { ok: false, error: "Phone number must be a valid 10-digit number." };
  }

  const [existingEmail, existingUsername] = await Promise.all([
    db.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
    db.user.findUnique({ where: { username: normalizedUsername }, select: { id: true } }),
  ]);

  if (existingEmail) {
    return { ok: false, error: "A user with this email already exists." };
  }
  if (existingUsername) {
    return { ok: false, error: "This username is already taken." };
  }

  if (normalizedPhone) {
    const existingPhone = await db.user.findUnique({
      where: { phoneNumber: normalizedPhone },
      select: { id: true },
    });
    if (existingPhone) {
      return { ok: false, error: "A user with this phone number already exists." };
    }
  }

  const createdUserId = randomUUID();
  const hashedPassword = data.password ? await hashPassword(data.password) : null;
  const now = new Date();

  await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id: createdUserId,
        name: data.name.trim(),
        username: normalizedUsername,
        displayUsername: data.username.trim(),
        email: normalizedEmail,
        emailVerified: true,
        phoneNumber: normalizedPhone,
        phoneNumberVerified: false,
        role: data.role,
        isActive: true,
      },
    });

    if (hashedPassword) {
      await tx.account.create({
        data: {
          id: randomUUID(),
          userId: createdUserId,
          accountId: createdUserId,
          providerId: "credential",
          password: hashedPassword,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: admin.id,
        action: "CREATE",
        entityType: "User",
        entityId: createdUserId,
        newValue: {
          name: data.name.trim(),
          username: normalizedUsername,
          email: normalizedEmail,
          phoneNumber: normalizedPhone,
          role: data.role,
          hasPassword: Boolean(hashedPassword),
        },
      },
    });
  });

  revalidatePath("/users");
  return { ok: true, data: { id: createdUserId } };
}

export async function updateStaffUser(
  input: UpdateUserInput
): Promise<ActionResult<{ id: string }>> {
  const admin = await requirePermission("user:manage");

  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Validation failed",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const data = parsed.data;
  const before = await db.user.findUniqueOrThrow({ where: { id: data.userId } });

  if (data.userId === admin.id) {
    if (!data.isActive) {
      return { ok: false, error: "You cannot deactivate your own account." };
    }
    if (data.role !== "ADMIN") {
      return { ok: false, error: "You cannot remove your own ADMIN role." };
    }
  }

  const normalizedUsername = data.username
    ? normalizeUsername(data.username)
    : before.username;

  if (normalizedUsername !== before.username) {
    const conflict = await db.user.findUnique({
      where: { username: normalizedUsername },
      select: { id: true },
    });
    if (conflict && conflict.id !== data.userId) {
      return { ok: false, error: "Username is already assigned to another user." };
    }
  }

  const normalizedPhone = normalizeTenDigitPhone(data.phoneNumber);
  if (data.phoneNumber && !normalizedPhone) {
    return { ok: false, error: "Phone number must be a valid 10-digit number." };
  }

  if (normalizedPhone && normalizedPhone !== before.phoneNumber) {
    const conflict = await db.user.findUnique({
      where: { phoneNumber: normalizedPhone },
      select: { id: true },
    });
    if (conflict && conflict.id !== data.userId) {
      return { ok: false, error: "Phone number is already assigned to another user." };
    }
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.user.update({
      where: { id: data.userId },
      data: {
        name: data.name.trim(),
        username: normalizedUsername,
        displayUsername: data.username?.trim() || before.displayUsername,
        phoneNumber: normalizedPhone,
        role: data.role,
        isActive: data.isActive,
        },
    });

    if (!data.isActive) {
      await tx.session.deleteMany({ where: { userId: data.userId } });
    }

    await tx.activityLog.create({
      data: {
        userId: admin.id,
        action: "UPDATE",
        entityType: "User",
        entityId: row.id,
        previousValue: {
          name: before.name,
          username: before.username,
          phoneNumber: before.phoneNumber,
          role: before.role,
          isActive: before.isActive,
        },
        newValue: {
          name: row.name,
          username: row.username,
          phoneNumber: row.phoneNumber,
          role: row.role,
          isActive: row.isActive,
        },
      },
    });

    return row;
  });

  revalidatePath("/users");
  return { ok: true, data: { id: updated.id } };
}

export async function resetStaffPassword(
  userId: string,
  newPassword: string
): Promise<ActionResult<{ id: string }>> {
  const admin = await requirePermission("user:manage");

  const parsed = resetPasswordSchema.safeParse({ userId, newPassword });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password.",
    };
  }

  const target = await db.user.findUnique({
    where: { id: parsed.data.userId },
    select: { id: true, username: true },
  });
  if (!target) {
    return { ok: false, error: "User not found." };
  }

  const hashedPassword = await hashPassword(parsed.data.newPassword);

  await db.$transaction(async (tx) => {
    const existingCred = await tx.account.findFirst({
      where: { userId: target.id, providerId: "credential" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    if (existingCred) {
      await tx.account.update({
        where: { id: existingCred.id },
        data: { accountId: target.id, password: hashedPassword },
      });
    } else {
      await tx.account.create({
        data: {
          id: randomUUID(),
          userId: target.id,
          accountId: target.id,
          providerId: "credential",
          password: hashedPassword,
        },
      });
    }

    await tx.session.deleteMany({ where: { userId: target.id } });

    await tx.activityLog.create({
      data: {
        userId: admin.id,
        action: "UPDATE",
        entityType: "UserPassword",
        entityId: target.id,
        newValue: { resetBy: admin.username, targetUsername: target.username },
      },
    });
  });

  revalidatePath("/users");
  return { ok: true, data: { id: target.id } };
}

export async function toggleUserActive(
  userId: string
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  const admin = await requirePermission("user:manage");

  if (userId === admin.id) {
    return { ok: false, error: "You cannot deactivate your own account." };
  }

  const target = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const nextActive = !target.isActive;

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        isActive: nextActive,
        },
    });

    if (!nextActive) {
      await tx.session.deleteMany({ where: { userId } });
    }

    await tx.activityLog.create({
      data: {
        userId: admin.id,
        action: "UPDATE",
        entityType: "User",
        entityId: userId,
        previousValue: { isActive: target.isActive },
        newValue: { isActive: nextActive },
      },
    });
  });

  revalidatePath("/users");
  return { ok: true, data: { id: userId, isActive: nextActive } };
}

export async function revokeUserSessions(
  userId: string
): Promise<ActionResult<{ revokedCount: number }>> {
  const admin = await requirePermission("user:manage");

  const deleted = await db.session.deleteMany({ where: { userId } });

  await db.activityLog.create({
    data: {
      userId: admin.id,
      action: "UPDATE",
      entityType: "UserSession",
      entityId: userId,
      newValue: { revokedSessions: deleted.count },
    },
  });

  revalidatePath("/users");
  return { ok: true, data: { revokedCount: deleted.count } };
}