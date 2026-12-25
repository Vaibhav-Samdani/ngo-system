"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { validateCheckerReason } from "@/lib/checker-rules";
import { postExpenseToLedger } from "@/lib/accounting/post-ledger";

const expenseModeSchema = z.enum([
  "CASH",
  "BANK_TRANSFER",
  "CHEQUE",
  "UPI",
  "CARD",
  "ONLINE_GATEWAY",
]);

const createExpenseSchema = z.object({
  description: z.string().trim().min(2, "Description is required").max(300),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  fundId: z.string().min(1, "Fund is required"),
  categoryAccountId: z.string().min(1, "Expense account is required"),
  paidFrom: expenseModeSchema,
  expenseDate: z.union([z.string(), z.date()]).optional(),
  vendor: z.string().trim().max(150).optional().or(z.literal("")),
  approvalNote: z.string().trim().max(500).optional().or(z.literal("")),
});

const cancelExpenseSchema = z.object({
  expenseId: z.string().min(1, "Expense ID is required"),
  reason: z.string().trim().min(3, "Cancellation reason is required").max(500),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export async function getExpensesSnapshot() {
  await requirePermission("expense:read");

  const [expenses, funds, expenseAccounts] = await Promise.all([
    db.expense.findMany({
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: 100,
      include: {
        fund: { select: { id: true, code: true, name: true, isRestricted: true } },
        recordedBy: { select: { name: true, username: true } },
        journalEntry: { select: { entryNumber: true } },
      },
    }),
    db.fund.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, isRestricted: true },
    }),
    db.account_.findMany({
      where: { type: "EXPENSE", isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  const accountById = new Map(expenseAccounts.map((a) => [a.id, a]));

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const mappedExpenses = expenses.map((e) => {
    const account = accountById.get(e.categoryAccountId);
    return {
      id: e.id,
      expenseNumber: e.expenseNumber,
      description: e.description,
      amount: Number(e.amount) || 0,
      fundId: e.fundId,
      fundName: e.fund.name,
      categoryAccountId: e.categoryAccountId,
      categoryLabel: account
        ? `${account.code} — ${account.name}`
        : e.categoryAccountId,
      paidFrom: e.paidFrom,
      expenseDate: e.expenseDate.toISOString(),
      vendor: e.vendor,
      status: e.status as "RECORDED" | "CANCELLED",
      cancelledReason: e.cancelledReason,
      recordedByName: e.recordedBy.name,
      entryNumber: e.journalEntry?.entryNumber ?? null,
      fund: e.fund,
      recordedBy: e.recordedBy,
    };
  });

  const activeExpenses = mappedExpenses.filter((e) => e.status !== "CANCELLED");
  const totalExpenses = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const thisMonthExpenses = activeExpenses
    .filter((e) => {
      const d = new Date(e.expenseDate);
      return d >= monthStart && d < nextMonthStart;
    })
    .reduce((sum, e) => sum + e.amount, 0);
  const cashExpenses = activeExpenses
    .filter((e) => e.paidFrom === "CASH")
    .reduce((sum, e) => sum + e.amount, 0);
  const bankExpenses = totalExpenses - cashExpenses;

  return {
    funds,
    expenseAccounts,
    expenses: mappedExpenses,
    summary: {
      totalExpenses,
      thisMonthExpenses,
      count: activeExpenses.length,
      cashExpenses,
      bankExpenses,
      recordedCount: activeExpenses.length,
      cancelledCount: mappedExpenses.length - activeExpenses.length,
    },
  };
}

export async function createExpense(input: CreateExpenseInput) {
  const actor = await requirePermission("expense:create");

  const parsed = createExpenseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid expense input.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const amountNum = Number(parsed.data.amount);
  const expenseDate = parsed.data.expenseDate
    ? new Date(parsed.data.expenseDate)
    : new Date();
  const expenseNumber = `EXP-${expenseDate.getFullYear()}-${Date.now().toString().slice(-6)}`;

  try {
    const created = await db.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          expenseNumber,
          description: parsed.data.description,
          amount: amountNum,
          fundId: parsed.data.fundId,
          categoryAccountId: parsed.data.categoryAccountId,
          paidFrom: parsed.data.paidFrom,
          expenseDate,
          vendor: parsed.data.vendor || null,
          status: "RECORDED",
          recordedById: actor.id,
        },
      });

      // Automatically post DR Expense Account / CR Cash in Hand (1001)
      await postExpenseToLedger(tx, {
        expenseId: expense.id,
        expenseNumber: expense.expenseNumber,
        description: expense.description,
        fundId: expense.fundId,
        categoryAccountId: expense.categoryAccountId,
        amount: expense.amount,
        expenseDate: expense.expenseDate,
        postedById: actor.id,
      });

      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "CREATE",
          entityType: "Expense",
          entityId: expense.id,
          newValue: {
            expenseNumber: expense.expenseNumber,
            amount: amountNum,
            paidFrom: expense.paidFrom,
            approvalNote: parsed.data.approvalNote || null,
          },
        },
      });

      return expense;
    });

    revalidatePath("/expenses");
    revalidatePath("/accounting");
    revalidatePath("/accounting/accounts");
    return {
      ok: true as const,
      data: { id: created.id, expenseNumber: created.expenseNumber },
    };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save expense.",
    };
  }
}

export const recordExpense = createExpense;

export async function cancelExpense(
  expenseIdOrInput: string | { expenseId: string; reason: string },
  reasonArg?: string
) {
  const actor = await requirePermission("expense:cancel");

  const rawInput =
    typeof expenseIdOrInput === "string"
      ? { expenseId: expenseIdOrInput, reason: reasonArg ?? "" }
      : expenseIdOrInput;

  const parsed = cancelExpenseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Cancellation reason is required.",
    };
  }

  const existing = await db.expense.findUnique({
    where: { id: parsed.data.expenseId },
    include: { journalEntry: { select: { id: true, status: true } } },
  });
  if (!existing) {
    return { ok: false as const, error: "Expense not found." };
  }
  if (existing.status === "CANCELLED") {
    return { ok: false as const, error: "Expense is already cancelled." };
  }

  const check = validateCheckerReason({
    amount: Number(existing.amount),
    reason: parsed.data.reason,
  });
  if (!check.ok) {
    return { ok: false as const, error: check.error };
  }

  await db.$transaction(async (tx) => {
    await tx.expense.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelledReason: parsed.data.reason,
      },
    });

    // Exclude the cancelled expense's journal entry from posted balances
    if (existing.journalEntry && existing.journalEntry.status === "POSTED") {
      await tx.journalEntry.update({
        where: { id: existing.journalEntry.id },
        data: { status: "REVERSED" },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "CANCEL",
        entityType: "Expense",
        entityId: existing.id,
        previousValue: { status: existing.status },
        newValue: {
          status: "CANCELLED",
          cancelledReason: parsed.data.reason,
        },
      },
    });
  });

  revalidatePath("/expenses");
  revalidatePath("/accounting");
  revalidatePath("/accounting/accounts");
  return { ok: true as const, data: { id: existing.id } };
}