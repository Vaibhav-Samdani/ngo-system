"use server";

import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import {
  postJournalEntry,
  reverseJournalEntry,
} from "@/lib/accounting/ledger";
import type { AccountType, EntrySide } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/features/donors/actions";

const createAccountSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(100),
  type: z.enum(["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"]),
  categoryId: z.string().cuid(),
});

const manualJournalSchema = z.object({
  entryDate: z.coerce.date(),
  narration: z.string().trim().min(3, "Narration is required").max(300),
  lines: z
    .array(
      z.object({
        accountId: z.string().cuid("Select an account"),
        fundId: z.string().optional(),
        side: z.enum(["DEBIT", "CREDIT"]),
        amount: z.coerce.number().positive("Amount must be > 0"),
        memo: z.string().max(150).optional(),
      })
    )
    .min(2, "Add at least two lines"),
});

export async function getAccountingSnapshot() {
  await requirePermission("accounting:read");

  const [categories, accounts, funds, entries] = await Promise.all([
    db.accountCategory.findMany({ orderBy: { name: "asc" } }),
    db.account_.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      include: { category: true },
    }),
    db.fund.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.journalEntry.findMany({
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      take: 100,
      include: {
        postedBy: { select: { name: true, email: true } },
        lines: {
          include: {
            account: { select: { code: true, name: true, type: true } },
            fund: { select: { code: true, name: true } },
          },
        },
      },
    }),
  ]);

  const postedLines = await db.journalEntryLine.findMany({
    where: { journalEntry: { status: "POSTED" } },
    select: { accountId: true, fundId: true, side: true, amount: true },
  });

  const accountTotals = new Map<string, { debit: number; credit: number }>();
  const fundTotals = new Map<string, { income: number; expense: number }>();
  const accountTypeById = new Map<string, AccountType>(
    accounts.map((a) => [a.id, a.type])
  );

  for (const l of postedLines) {
    const amt = Number(l.amount);
    const curr = accountTotals.get(l.accountId) ?? { debit: 0, credit: 0 };
    if (l.side === "DEBIT") curr.debit += amt;
    else curr.credit += amt;
    accountTotals.set(l.accountId, curr);

    if (l.fundId) {
      const fCurr = fundTotals.get(l.fundId) ?? { income: 0, expense: 0 };
      const accType = accountTypeById.get(l.accountId);
      if (accType === "INCOME") {
        fCurr.income += l.side === "CREDIT" ? amt : -amt;
      } else if (accType === "EXPENSE") {
        fCurr.expense += l.side === "DEBIT" ? amt : -amt;
      }
      fundTotals.set(l.fundId, fCurr);
    }
  }

  const accountsWithBalances = accounts.map((a) => {
    const t = accountTotals.get(a.id) ?? { debit: 0, credit: 0 };
    const isDebitNormal = a.type === "ASSET" || a.type === "EXPENSE";
    const balance = isDebitNormal ? t.debit - t.credit : t.credit - t.debit;
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      type: a.type,
      categoryId: a.categoryId,
      categoryName: a.category.name,
      isSystem: a.isSystem,
      debitTotal: t.debit,
      creditTotal: t.credit,
      balance,
    };
  });

  const fundsWithBalances = funds.map((f) => {
    const t = fundTotals.get(f.id) ?? { income: 0, expense: 0 };
    return {
      id: f.id,
      code: f.code,
      name: f.name,
      isRestricted: f.isRestricted,
      income: t.income,
      expense: t.expense,
      balance: t.income - t.expense,
    };
  });

  const serializedEntries = entries.map((e) => ({
    id: e.id,
    entryNumber: e.entryNumber,
    entryDate: e.entryDate.toISOString(),
    narration: e.narration,
    sourceType: e.sourceType,
    status: e.status,
    postedByName: e.postedBy.name,
    lines: e.lines.map((l) => ({
      id: l.id,
      accountId: l.accountId,
      accountCode: l.account.code,
      accountName: l.account.name,
      accountType: l.account.type,
      fundName: l.fund?.name ?? null,
      side: l.side,
      amount: Number(l.amount),
      memo: l.memo,
    })),
  }));

  return {
    categories,
    accounts: accountsWithBalances,
    funds: fundsWithBalances,
    entries: serializedEntries,
  };
}

export async function createLedgerAccount(input: {
  code: string;
  name: string;
  type: AccountType;
  categoryId: string;
}): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("accounting:write");
  const parsed = createAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid account details",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const existing = await db.account_.findUnique({
    where: { code: parsed.data.code },
  });
  if (existing) {
    return { ok: false, error: `Account code ${parsed.data.code} already exists.` };
  }

  const account = await db.account_.create({
    data: {
      code: parsed.data.code,
      name: parsed.data.name,
      type: parsed.data.type,
      categoryId: parsed.data.categoryId,
    },
  });

  await db.activityLog.create({
    data: {
      userId: user.id,
      action: "CREATE",
      entityType: "Account_",
      entityId: account.id,
      newValue: parsed.data,
    },
  });

  revalidatePath("/accounting");
  return { ok: true, data: { id: account.id } };
}

export async function postManualJournalEntry(input: {
  entryDate: string;
  narration: string;
  lines: Array<{
    accountId: string;
    fundId?: string;
    side: EntrySide;
    amount: number;
    memo?: string;
  }>;
}): Promise<ActionResult<{ id: string; entryNumber: string }>> {
  const user = await requirePermission("accounting:write");
  const parsed = manualJournalSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid journal entry",
    };
  }

  try {
    const entry = await postJournalEntry({
      entryDate: parsed.data.entryDate,
      narration: parsed.data.narration,
      sourceType: "MANUAL",
      postedById: user.id,
      lines: parsed.data.lines.map((l) => ({
        accountId: l.accountId,
        fundId: l.fundId || undefined,
        side: l.side,
        amount: l.amount,
        memo: l.memo || undefined,
      })),
    });

    await db.activityLog.create({
      data: {
        userId: user.id,
        action: "CREATE",
        entityType: "JournalEntry",
        entityId: entry.id,
        newValue: {
          entryNumber: entry.entryNumber,
          narration: entry.narration,
          lineCount: entry.lines.length,
        },
      },
    });

    revalidatePath("/accounting");
    revalidatePath("/dashboard");
    return { ok: true, data: { id: entry.id, entryNumber: entry.entryNumber } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to post journal entry",
    };
  }
}

export async function reversePostedEntry(
  journalEntryId: string,
  reason: string
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("accounting:write");
  if (!reason.trim()) {
    return { ok: false, error: "Please provide a reason for reversal." };
  }

  try {
    const reversal = await reverseJournalEntry({
      journalEntryId,
      reason: reason.trim(),
      postedById: user.id,
    });

    await db.activityLog.create({
      data: {
        userId: user.id,
        action: "CANCEL",
        entityType: "JournalEntry",
        entityId: journalEntryId,
        newValue: { reversalId: reversal.id, reason: reason.trim() },
      },
    });

    revalidatePath("/accounting");
    revalidatePath("/dashboard");
    return { ok: true, data: { id: reversal.id } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not reverse entry",
    };
  }
}

export async function getGeneralLedger(params: {
  accountId: string;
  fromDate: string;
  toDate: string;
}) {
  await requirePermission("accounting:read");

  const account = await db.account_.findUniqueOrThrow({
    where: { id: params.accountId },
  });
  const isDebitNormal = account.type === "ASSET" || account.type === "EXPENSE";

  const from = new Date(`${params.fromDate}T00:00:00.000Z`);
  const to = new Date(`${params.toDate}T23:59:59.999Z`);

  const [openingLines, periodLines] = await Promise.all([
    db.journalEntryLine.findMany({
      where: {
        accountId: params.accountId,
        journalEntry: { status: "POSTED", entryDate: { lt: from } },
      },
      select: { side: true, amount: true },
    }),
    db.journalEntryLine.findMany({
      where: {
        accountId: params.accountId,
        journalEntry: { status: "POSTED", entryDate: { gte: from, lte: to } },
      },
      include: {
        journalEntry: {
          select: { entryNumber: true, entryDate: true, narration: true, sourceType: true },
        },
        fund: { select: { name: true } },
      },
      orderBy: { journalEntry: { entryDate: "asc" } },
    }),
  ]);

  const openDebit = openingLines
    .filter((l) => l.side === "DEBIT")
    .reduce((s, l) => s + Number(l.amount), 0);
  const openCredit = openingLines
    .filter((l) => l.side === "CREDIT")
    .reduce((s, l) => s + Number(l.amount), 0);
  const openingBalance = isDebitNormal
    ? openDebit - openCredit
    : openCredit - openDebit;

  let running = openingBalance;
  const rows = periodLines.map((l) => {
    const amt = Number(l.amount);
    const debit = l.side === "DEBIT" ? amt : 0;
    const credit = l.side === "CREDIT" ? amt : 0;
    running += isDebitNormal ? debit - credit : credit - debit;
    return {
      id: l.id,
      entryNumber: l.journalEntry.entryNumber,
      entryDate: l.journalEntry.entryDate.toISOString(),
      narration: l.journalEntry.narration,
      sourceType: l.journalEntry.sourceType,
      fundName: l.fund?.name ?? null,
      debit,
      credit,
      balance: running,
    };
  });

  return {
    account: { code: account.code, name: account.name, type: account.type },
    openingBalance,
    closingBalance: running,
    rows,
  };
}