"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth"; // adjust to your session helper if wrapped
import { headers } from "next/headers";
import {
  createAccountSchema,
  createCategorySchema,
  updateAccountSchema,
} from "@/lib/validation/account";

async function requireAccountingUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    throw new Error("Unauthorized");
  }
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) {
    throw new Error("Account inactive");
  }
  if (user.role !== "ADMIN" && user.role !== "ACCOUNTANT") {
    throw new Error("Forbidden: Accountant or Admin role required");
  }
  return user;
}

export async function getChartOfAccounts() {
  await requireAccountingUser();

  const [categories, accounts, lineTotals] = await Promise.all([
    db.accountCategory.findMany({
      orderBy: [{ type: "asc" }, { name: "asc" }],
    }),
    db.account_.findMany({
      include: {
        category: true,
        _count: { select: { journalLines: true } },
      },
      orderBy: [{ code: "asc" }],
    }),
    db.journalEntryLine.groupBy({
      by: ["accountId", "side"],
      where: { journalEntry: { status: "POSTED" } },
      _sum: { amount: true },
    }),
  ]);

  const balanceMap = new Map<string, Prisma.Decimal>();
  for (const row of lineTotals) {
    const current = balanceMap.get(row.accountId) ?? new Prisma.Decimal(0);
    const amt = row._sum.amount ?? new Prisma.Decimal(0);
    balanceMap.set(
      row.accountId,
      row.side === "DEBIT" ? current.add(amt) : current.sub(amt)
    );
  }

  return {
    categories,
    accounts: accounts.map((acc) => {
      const signed = balanceMap.get(acc.id) ?? new Prisma.Decimal(0);
      // Normal balance display: DEBIT-normal for ASSET/EXPENSE, CREDIT-normal for LIABILITY/EQUITY/INCOME
      const normalBalance =
        acc.type === "ASSET" || acc.type === "EXPENSE" ? signed : signed.neg();

      return {
        id: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        categoryId: acc.categoryId,
        categoryName: acc.category.name,
        isSystem: acc.isSystem,
        isActive: acc.isActive,
        journalLineCount: acc._count.journalLines,
        balance: normalBalance.toFixed(2),
      };
    }),
  };
}

export async function createAccountCategory(input: unknown) {
  const actor = await requireAccountingUser();
  const parsed = createCategorySchema.parse(input);

  const category = await db.accountCategory.create({
    data: parsed,
  });

  await db.activityLog.create({
    data: {
      userId: actor.id,
      action: "CREATE",
      entityType: "AccountCategory",
      entityId: category.id,
      newValue: parsed,
    },
  });

  revalidatePath("/accounting/accounts");
  return category;
}

export async function createLedgerAccount(input: unknown) {
  const actor = await requireAccountingUser();
  const parsed = createAccountSchema.parse(input);

  const category = await db.accountCategory.findUnique({
    where: { id: parsed.categoryId },
  });
  if (!category) {
    throw new Error("Account category not found");
  }
  if (category.type !== parsed.type) {
    throw new Error("Account type must match the selected category type");
  }

  const existingCode = await db.account_.findUnique({
    where: { code: parsed.code },
    select: { id: true },
  });
  if (existingCode) {
    throw new Error(`Account code "${parsed.code}" already exists`);
  }

  const account = await db.account_.create({
    data: {
      code: parsed.code,
      name: parsed.name,
      type: parsed.type,
      categoryId: parsed.categoryId,
      isSystem: parsed.isSystem,
    },
  });

  await db.activityLog.create({
    data: {
      userId: actor.id,
      action: "CREATE",
      entityType: "Account_",
      entityId: account.id,
      newValue: {
        code: account.code,
        name: account.name,
        type: account.type,
        categoryId: account.categoryId,
      },
    },
  });

  revalidatePath("/accounting/accounts");
  revalidatePath("/accounting");
  return account;
}

export async function updateLedgerAccount(input: unknown) {
  const actor = await requireAccountingUser();
  const parsed = updateAccountSchema.parse(input);

  const existing = await db.account_.findUnique({
    where: { id: parsed.id },
  });
  if (!existing) {
    throw new Error("Account not found");
  }

  const category = await db.accountCategory.findUnique({
    where: { id: parsed.categoryId },
  });
  if (!category || category.type !== existing.type) {
    throw new Error("Category type does not match account type");
  }

  if (existing.isSystem && !parsed.isActive) {
    throw new Error("System accounts cannot be deactivated");
  }

  const updated = await db.account_.update({
    where: { id: parsed.id },
    data: {
      name: parsed.name,
      categoryId: parsed.categoryId,
      isActive: parsed.isActive,
    },
  });

  await db.activityLog.create({
    data: {
      userId: actor.id,
      action: "UPDATE",
      entityType: "Account_",
      entityId: updated.id,
      previousValue: {
        name: existing.name,
        categoryId: existing.categoryId,
        isActive: existing.isActive,
      },
      newValue: {
        name: updated.name,
        categoryId: updated.categoryId,
        isActive: updated.isActive,
      },
    },
  });

  revalidatePath("/accounting/accounts");
  revalidatePath("/accounting");
  return updated;
}

export async function deleteLedgerAccount(accountId: string) {
  const actor = await requireAccountingUser();
  if (actor.role !== "ADMIN") {
    throw new Error("Only Admins can delete accounts");
  }

  const existing = await db.account_.findUnique({
    where: { id: accountId },
    include: {
      _count: {
        select: {
          journalLines: true,
          cashTransactions: true,
        },
      },
      bankAccount: { select: { id: true } },
    },
  });

  if (!existing) throw new Error("Account not found");
  if (existing.isSystem) throw new Error("System accounts cannot be deleted");
  if (
    existing._count.journalLines > 0 ||
    existing._count.cashTransactions > 0 ||
    existing.bankAccount
  ) {
    throw new Error(
      "Cannot delete an account with posted entries or bank/cash links. Deactivate it instead."
    );
  }

  await db.account_.delete({ where: { id: accountId } });

  await db.activityLog.create({
    data: {
      userId: actor.id,
      action: "DELETE",
      entityType: "Account_",
      entityId: accountId,
      previousValue: { code: existing.code, name: existing.name },
    },
  });

  revalidatePath("/accounting/accounts");
  revalidatePath("/accounting");
}