"use server";

import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import {
  createBankAccountSchema,
  importStatementSchema,
  type CreateBankAccountInput,
  type ImportStatementInput,
} from "@/lib/validation/reconciliation";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/donors/actions";

export async function getReconciliationSnapshot(selectedBankAccountId?: string) {
  await requirePermission("reconciliation:read");

  const [bankAccounts, assetAccounts] = await Promise.all([
    db.bankAccount.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      include: {
        ledgerAccount: { select: { id: true, code: true, name: true, type: true } },
      },
    }),
    db.account_.findMany({
      where: { type: "ASSET", isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  const activeAccount =
    bankAccounts.find((b) => b.id === selectedBankAccountId) ?? bankAccounts[0] ?? null;

  if (!activeAccount) {
    return {
      bankAccounts: bankAccounts.map((b) => ({
        id: b.id,
        ledgerAccountId: b.ledgerAccountId,
        ledgerLabel: `${b.ledgerAccount.code} — ${b.ledgerAccount.name}`,
        bankName: b.bankName,
        accountName: b.accountName,
        accountNumber: b.accountNumber,
        ifscOrSwift: b.ifscOrSwift,
        currentBalance: Number(b.currentBalance),
      })),
      assetAccounts,
      activeAccountId: null,
      summary: {
        statementBalance: 0,
        ledgerBalance: 0,
        reconciledTotal: 0,
        unmatchedBankCount: 0,
        unmatchedLedgerCount: 0,
        difference: 0,
      },
      bankTransactions: [],
      candidateLedgerLines: [],
    };
  }

  const [bankTransactions, postedLedgerLines, alreadyMatchedIds] = await Promise.all([
    db.bankTransaction.findMany({
      where: { bankAccountId: activeAccount.id },
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
      take: 300,
    }),
    db.journalEntryLine.findMany({
      where: {
        accountId: activeAccount.ledgerAccountId,
        journalEntry: { status: "POSTED" },
      },
      orderBy: { journalEntry: { entryDate: "desc" } },
      take: 300,
      include: {
        journalEntry: {
          select: { entryNumber: true, entryDate: true, narration: true, sourceType: true },
        },
      },
    }),
    db.bankTransaction.findMany({
      where: {
        bankAccountId: activeAccount.id,
        matchedJournalEntryLineId: { not: null },
      },
      select: { matchedJournalEntryLineId: true },
    }),
  ]);

  const matchedLineSet = new Set(
    alreadyMatchedIds
      .map((r) => r.matchedJournalEntryLineId)
      .filter((id): id is string => Boolean(id))
  );

  // Ledger balance (ASSET is debit-normal)
  const ledgerBalance = postedLedgerLines.reduce((sum, l) => {
    const amt = Number(l.amount);
    return sum + (l.side === "DEBIT" ? amt : -amt);
  }, 0);

  // Bank statement net movement (credit = inflow, debit = outflow)
  const statementNet = bankTransactions.reduce((sum, t) => {
    return sum + Number(t.credit ?? 0) - Number(t.debit ?? 0);
  }, 0);

  const reconciledTotal = bankTransactions
    .filter((t) => t.reconciliationStatus === "MATCHED")
    .reduce((sum, t) => sum + Number(t.credit ?? 0) - Number(t.debit ?? 0), 0);

  const unmatchedBankCount = bankTransactions.filter(
    (t) => t.reconciliationStatus !== "MATCHED"
  ).length;

  const candidateLedgerLines = postedLedgerLines.map((l) => ({
    id: l.id,
    entryNumber: l.journalEntry.entryNumber,
    entryDate: l.journalEntry.entryDate.toISOString(),
    narration: l.journalEntry.narration,
    sourceType: l.journalEntry.sourceType,
    side: l.side,
    amount: Number(l.amount),
    isMatched: matchedLineSet.has(l.id),
  }));

  const unmatchedLedgerCount = candidateLedgerLines.filter((l) => !l.isMatched).length;

  const statementBalance = Number(activeAccount.currentBalance) + statementNet;

  return {
    bankAccounts: bankAccounts.map((b) => ({
      id: b.id,
      ledgerAccountId: b.ledgerAccountId,
      ledgerLabel: `${b.ledgerAccount.code} — ${b.ledgerAccount.name}`,
      bankName: b.bankName,
      accountName: b.accountName,
      accountNumber: b.accountNumber,
      ifscOrSwift: b.ifscOrSwift,
      currentBalance: Number(b.currentBalance),
    })),
    assetAccounts,
    activeAccountId: activeAccount.id,
    summary: {
      statementBalance,
      ledgerBalance,
      reconciledTotal,
      unmatchedBankCount,
      unmatchedLedgerCount,
      difference: statementBalance - ledgerBalance,
    },
    bankTransactions: bankTransactions.map((t) => ({
      id: t.id,
      transactionDate: t.transactionDate.toISOString(),
      description: t.description,
      referenceNumber: t.referenceNumber,
      debit: t.debit ? Number(t.debit) : null,
      credit: t.credit ? Number(t.credit) : null,
      source: t.source,
      importBatchId: t.importBatchId,
      matchedJournalEntryLineId: t.matchedJournalEntryLineId,
      reconciliationStatus: t.reconciliationStatus,
    })),
    candidateLedgerLines,
  };
}

export async function createBankAccount(
  input: CreateBankAccountInput
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("reconciliation:write");
  const parsed = createBankAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bank account details",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const existing = await db.bankAccount.findUnique({
    where: { ledgerAccountId: parsed.data.ledgerAccountId },
  });
  if (existing) {
    return {
      ok: false,
      error: "This ledger account is already linked to a bank account.",
    };
  }

  const account = await db.bankAccount.create({
    data: {
      ledgerAccountId: parsed.data.ledgerAccountId,
      bankName: parsed.data.bankName,
      accountName: parsed.data.accountName,
      accountNumber: parsed.data.accountNumber,
      ifscOrSwift: parsed.data.ifscOrSwift || null,
      currentBalance: parsed.data.currentBalance,
    },
  });

  await db.activityLog.create({
    data: {
      userId: user.id,
      action: "CREATE",
      entityType: "BankAccount",
      entityId: account.id,
      newValue: {
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        ledgerAccountId: account.ledgerAccountId,
      },
    },
  });

  revalidatePath("/reconciliation");
  return { ok: true, data: { id: account.id } };
}

export async function importBankStatementRows(
  input: ImportStatementInput
): Promise<ActionResult<{ importedCount: number; batchId: string }>> {
  const user = await requirePermission("reconciliation:write");
  const parsed = importStatementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid statement rows",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const batchId = `IMP-${randomUUID().slice(0, 8).toUpperCase()}`;

  await db.$transaction(async (tx) => {
    await tx.bankTransaction.createMany({
      data: parsed.data.rows.map((r) => ({
        bankAccountId: parsed.data.bankAccountId,
        transactionDate: r.transactionDate,
        description: r.description,
        referenceNumber: r.referenceNumber || null,
        debit: r.debit,
        credit: r.credit,
        source: "IMPORTED",
        importBatchId: batchId,
        reconciliationStatus: "UNMATCHED",
      })),
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        action: "CREATE",
        entityType: "BankStatementImport",
        entityId: batchId,
        newValue: {
          bankAccountId: parsed.data.bankAccountId,
          fileName: parsed.data.fileName,
          importedCount: parsed.data.rows.length,
        },
      },
    });
  });

  revalidatePath("/reconciliation");
  return {
    ok: true,
    data: { importedCount: parsed.data.rows.length, batchId },
  };
}

export async function matchBankTransaction(params: {
  bankTransactionId: string;
  journalEntryLineId: string;
  notes?: string;
}): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("reconciliation:write");

  try {
    await db.$transaction(async (tx) => {
      const [bankTx, ledgerLine] = await Promise.all([
        tx.bankTransaction.findUniqueOrThrow({
          where: { id: params.bankTransactionId },
        }),
        tx.journalEntryLine.findUniqueOrThrow({
          where: { id: params.journalEntryLineId },
          include: { journalEntry: true },
        }),
      ]);

      if (ledgerLine.journalEntry.status !== "POSTED") {
        throw new Error("Only POSTED journal entry lines can be matched.");
      }

      if (
        bankTx.matchedJournalEntryLineId &&
        bankTx.matchedJournalEntryLineId !== ledgerLine.id
      ) {
        throw new Error("This bank transaction is already matched to another entry.");
      }

      const existingMatch = await tx.bankTransaction.findFirst({
        where: {
          matchedJournalEntryLineId: ledgerLine.id,
          id: { not: bankTx.id },
        },
      });
      if (existingMatch) {
        throw new Error("This ledger entry line is already matched to another bank row.");
      }

      await tx.bankTransaction.update({
        where: { id: bankTx.id },
        data: {
          matchedJournalEntryLineId: ledgerLine.id,
          reconciliationStatus: "MATCHED",
        },
      });

      await tx.bankReconciliation.create({
        data: {
          bankTransactionId: bankTx.id,
          matchedByUserId: user.id,
          matchType: "MANUAL",
          notes: params.notes?.trim() || null,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entityType: "BankTransaction",
          entityId: bankTx.id,
          newValue: {
            matchedJournalEntryLineId: ledgerLine.id,
            status: "MATCHED",
          },
        },
      });
    });

    revalidatePath("/reconciliation");
    return { ok: true, data: { id: params.bankTransactionId } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to match transaction",
    };
  }
}

export async function unmatchBankTransaction(
  bankTransactionId: string
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("reconciliation:write");

  await db.$transaction(async (tx) => {
    const before = await tx.bankTransaction.findUniqueOrThrow({
      where: { id: bankTransactionId },
    });

    await tx.bankTransaction.update({
      where: { id: bankTransactionId },
      data: {
        matchedJournalEntryLineId: null,
        reconciliationStatus: "UNMATCHED",
      },
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        action: "UPDATE",
        entityType: "BankTransaction",
        entityId: bankTransactionId,
        previousValue: {
          matchedJournalEntryLineId: before.matchedJournalEntryLineId,
          status: before.reconciliationStatus,
        },
        newValue: {
          matchedJournalEntryLineId: null,
          status: "UNMATCHED",
        },
      },
    });
  });

  revalidatePath("/reconciliation");
  return { ok: true, data: { id: bankTransactionId } };
}