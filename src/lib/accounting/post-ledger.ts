import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

type TxClient = Prisma.TransactionClient;

async function getSystemAccountId(tx: TxClient, code: string) {
  const account = await tx.account_.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!account) {
    throw new Error(`Missing system ledger account with code "${code}".`);
  }
  return account.id;
}

/**
 * Posts a donation directly to the double-entry ledger:
 *   DR Cash in Hand (1001)
 *   CR Donation Income (4001)
 */
export async function postDonationToLedger(
  tx: TxClient,
  input: {
    donationId: string;
    receiptNumber: string;
    fundId: string;
    amount: Prisma.Decimal | string | number;
    donationDate: Date;
    postedById: string;
  }
) {
  const existing = await tx.journalEntry.findUnique({
    where: { donationId: input.donationId },
    select: { id: true },
  });
  if (existing) return existing;

  const [cashAccountId, donationIncomeId] = await Promise.all([
    getSystemAccountId(tx, "1001"),
    getSystemAccountId(tx, "4001"),
  ]);

  const amt = new Prisma.Decimal(input.amount);

  return tx.journalEntry.create({
    data: {
      entryNumber: `JE-DON-${input.donationId.slice(-8)}`,
      entryDate: input.donationDate,
      narration: `Donation ${input.receiptNumber}`,
      sourceType: "DONATION",
      status: "POSTED",
      donationId: input.donationId,
      postedById: input.postedById,
      lines: {
        create: [
          {
            accountId: cashAccountId,
            fundId: input.fundId,
            side: "DEBIT",
            amount: amt,
            memo: "Cash in Hand (Donation)",
          },
          {
            accountId: donationIncomeId,
            fundId: input.fundId,
            side: "CREDIT",
            amount: amt,
            memo: "Donation Income",
          },
        ],
      },
    },
  });
}

/**
 * Posts an expense directly to the double-entry ledger:
 *   DR Chosen Expense Account (falls back to 5002)
 *   CR Cash in Hand (1001)
 */
export async function postExpenseToLedger(
  tx: TxClient,
  input: {
    expenseId: string;
    expenseNumber: string;
    description: string;
    fundId: string;
    categoryAccountId?: string | null;
    amount: Prisma.Decimal | string | number;
    expenseDate: Date;
    postedById: string;
  }
) {
  const existing = await tx.journalEntry.findUnique({
    where: { expenseId: input.expenseId },
    select: { id: true },
  });
  if (existing) return existing;

  const cashAccountId = await getSystemAccountId(tx, "1001");
  const expenseAccountId =
    input.categoryAccountId || (await getSystemAccountId(tx, "5002"));

  const amt = new Prisma.Decimal(input.amount);

  return tx.journalEntry.create({
    data: {
      entryNumber: `JE-EXP-${input.expenseId.slice(-8)}`,
      entryDate: input.expenseDate,
      narration: `Expense ${input.expenseNumber} — ${input.description}`,
      sourceType: "EXPENSE",
      status: "POSTED",
      expenseId: input.expenseId,
      postedById: input.postedById,
      lines: {
        create: [
          {
            accountId: expenseAccountId,
            fundId: input.fundId,
            side: "DEBIT",
            amount: amt,
            memo: input.description,
          },
          {
            accountId: cashAccountId,
            fundId: input.fundId,
            side: "CREDIT",
            amount: amt,
            memo: "Paid from Cash in Hand",
          },
        ],
      },
    },
  });
}

/**
 * Optional: run once for existing rows or call from an admin sync button.
 */
export async function backfillMissingLedgerEntries(actorId: string) {
  return db.$transaction(async (tx) => {
    const [donations, expenses, existingJes] = await Promise.all([
      tx.donation.findMany({
        where: { status: { not: "CANCELLED" } },
        orderBy: { donationDate: "asc" },
      }),
      tx.expense.findMany({
        where: { status: { not: "CANCELLED" } },
        orderBy: { expenseDate: "asc" },
      }),
      tx.journalEntry.findMany({
        select: { donationId: true, expenseId: true },
      }),
    ]);

    const postedDonations = new Set(
      existingJes.map((j) => j.donationId).filter((id): id is string => Boolean(id))
    );
    const postedExpenses = new Set(
      existingJes.map((j) => j.expenseId).filter((id): id is string => Boolean(id))
    );

    let donationsPosted = 0;
    for (const d of donations) {
      if (postedDonations.has(d.id)) continue;
      await postDonationToLedger(tx, {
        donationId: d.id,
        receiptNumber: d.receiptNumber,
        fundId: d.fundId,
        amount: d.amount,
        donationDate: d.donationDate,
        postedById: actorId,
      });
      donationsPosted++;
    }

    let expensesPosted = 0;
    for (const e of expenses) {
      if (postedExpenses.has(e.id)) continue;
      await postExpenseToLedger(tx, {
        expenseId: e.id,
        expenseNumber: e.expenseNumber,
        description: e.description,
        fundId: e.fundId,
        categoryAccountId: e.categoryAccountId,
        amount: e.amount,
        expenseDate: e.expenseDate,
        postedById: actorId,
      });
      expensesPosted++;
    }

    return { donationsPosted, expensesPosted };
  });
}