import "server-only";
import { db } from "@/lib/db";
import type {
  Prisma,
  JournalEntrySourceType,
  EntrySide,
} from "@/generated/prisma/client";

/**
 * The ONE place in the app allowed to write a JournalEntry. Every feature
 * (donations, expenses, manual entries, reconciliation adjustments) posts
 * through `postJournalEntry` so the "debits === credits" rule is enforced in
 * exactly one spot, not re-implemented per feature.
 */

export class UnbalancedEntryError extends Error {
  constructor(debitTotal: string, creditTotal: string) {
    super(`Journal entry is not balanced: debits=${debitTotal} credits=${creditTotal}`);
    this.name = "UnbalancedEntryError";
  }
}

export type JournalLineInput = {
  accountId: string;
  fundId?: string;
  side: EntrySide;
  amount: number | string; // decimal string preferred to avoid float rounding
  memo?: string;
};

export type PostJournalEntryInput = {
  narration: string;
  sourceType: JournalEntrySourceType;
  postedById: string;
  entryDate?: Date;
  lines: JournalLineInput[];
  /** Link back to the record that caused this posting (one of these, or neither for a manual entry). */
  donationId?: string;
  expenseId?: string;
};

async function nextSequence(tx: Prisma.TransactionClient, prefix: string) {
  const year = new Date().getFullYear();
  const likePattern = `${prefix}-${year}-%`;
  const last = await tx.$queryRaw<Array<{ max: string | null }>>`
    SELECT MAX("entryNumber") as max FROM "JournalEntry" WHERE "entryNumber" LIKE ${likePattern}
  `;
  // Fallback path used for donation receipt / expense numbers via a generic helper below.
  const lastNumber = last[0]?.max ? parseInt(last[0].max.split("-").pop() ?? "0", 10) : 0;
  return `${prefix}-${year}-${String(lastNumber + 1).padStart(6, "0")}`;
}

/**
 * Posts a balanced journal entry inside a single DB transaction. Throws
 * UnbalancedEntryError if debits !== credits — callers must fix their line
 * construction, this function will never "auto-balance" or silently adjust
 * an amount.
 */
export async function postJournalEntry(
  input: PostJournalEntryInput,
  existingTx?: Prisma.TransactionClient
) {
  const run = async (tx: Prisma.TransactionClient) => {
    const debitTotal = input.lines
      .filter((l) => l.side === "DEBIT")
      .reduce((sum, l) => sum + Number(l.amount), 0);
    const creditTotal = input.lines
      .filter((l) => l.side === "CREDIT")
      .reduce((sum, l) => sum + Number(l.amount), 0);

    // Compare at integer-paisa precision to avoid floating point drift.
    if (Math.round(debitTotal * 100) !== Math.round(creditTotal * 100)) {
      throw new UnbalancedEntryError(debitTotal.toFixed(2), creditTotal.toFixed(2));
    }
    if (input.lines.length < 2) {
      throw new Error("A journal entry needs at least two lines (one debit, one credit).");
    }

    const entryNumber = await nextSequence(tx, "JE");

    return tx.journalEntry.create({
      data: {
        entryNumber,
        entryDate: input.entryDate ?? new Date(),
        narration: input.narration,
        sourceType: input.sourceType,
        postedById: input.postedById,
        donationId: input.donationId,
        expenseId: input.expenseId,
        lines: {
          create: input.lines.map((l) => ({
            accountId: l.accountId,
            fundId: l.fundId,
            side: l.side,
            amount: l.amount,
            memo: l.memo,
          })),
        },
      },
      include: { lines: true },
    });
  };

  return existingTx ? run(existingTx) : db.$transaction(run);
}

/**
 * Reverses a posted journal entry with an equal-and-opposite entry, rather
 * than editing or deleting it — preserving a complete audit trail as the
 * brief requires ("posted entries must not be silently edited or deleted").
 */
export async function reverseJournalEntry(params: {
  journalEntryId: string;
  reason: string;
  postedById: string;
}) {
  return db.$transaction(async (tx) => {
    const original = await tx.journalEntry.findUniqueOrThrow({
      where: { id: params.journalEntryId },
      include: { lines: true },
    });

    if (original.status === "REVERSED") {
      throw new Error("This journal entry has already been reversed.");
    }

    const reversal = await postJournalEntry(
      {
        narration: `Reversal of ${original.entryNumber}: ${params.reason}`,
        sourceType: "REVERSAL",
        postedById: params.postedById,
        lines: original.lines.map((l) => ({
          accountId: l.accountId,
          fundId: l.fundId ?? undefined,
          side: l.side === "DEBIT" ? "CREDIT" : "DEBIT",
          amount: l.amount,
          memo: `Reversal — ${l.memo ?? ""}`.trim(),
        })),
      },
      tx
    );

    await tx.journalEntry.update({
      where: { id: original.id },
      data: { status: "REVERSED", reversedById: reversal.id },
    });

    return reversal;
  });
}

/** Net balance of one ledger account as of a given date (defaults to now). */
export async function getAccountBalance(accountId: string, asOf: Date = new Date()) {
  const account = await db.account_.findUniqueOrThrow({ where: { id: accountId } });

  const lines = await db.journalEntryLine.findMany({
    where: {
      accountId,
      journalEntry: { entryDate: { lte: asOf }, status: "POSTED" },
    },
    select: { side: true, amount: true },
  });

  const debits = lines.filter((l) => l.side === "DEBIT").reduce((s, l) => s + Number(l.amount), 0);
  const credits = lines.filter((l) => l.side === "CREDIT").reduce((s, l) => s + Number(l.amount), 0);

  // Asset/Expense accounts grow on the debit side; Liability/Equity/Income on credit.
  const isDebitNormal = account.type === "ASSET" || account.type === "EXPENSE";
  return isDebitNormal ? debits - credits : credits - debits;
}

/** Generic human-readable sequence generator reused by donations/expenses (RCPT-, EXP-). */
export async function nextDocumentNumber(prefix: "RCPT" | "EXP") {
  const year = new Date().getFullYear();
  if (prefix === "RCPT") {
    const last = await db.donation.findFirst({
      where: { receiptNumber: { startsWith: `RCPT-${year}-` } },
      orderBy: { receiptNumber: "desc" },
      select: { receiptNumber: true },
    });
    const n = last ? parseInt(last.receiptNumber.split("-").pop() ?? "0", 10) : 0;
    return `RCPT-${year}-${String(n + 1).padStart(5, "0")}`;
  }
  const last = await db.expense.findFirst({
    where: { expenseNumber: { startsWith: `EXP-${year}-` } },
    orderBy: { expenseNumber: "desc" },
    select: { expenseNumber: true },
  });
  const n = last ? parseInt(last.expenseNumber.split("-").pop() ?? "0", 10) : 0;
  return `EXP-${year}-${String(n + 1).padStart(6, "0")}`;
}
