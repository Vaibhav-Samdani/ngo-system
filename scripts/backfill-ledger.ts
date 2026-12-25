import "dotenv/config";
import { Prisma } from "../src/generated/prisma/client";
import { db } from "../src/lib/db";

async function main() {
  const [cashAccount, donationIncome, adminExpense, actor] = await Promise.all([
    db.account_.findUnique({ where: { code: "1001" } }),
    db.account_.findUnique({ where: { code: "4001" } }),
    db.account_.findUnique({ where: { code: "5002" } }),
    db.user.findFirst({ orderBy: { createdAt: "asc" } }),
  ]);

  if (!cashAccount || !donationIncome || !adminExpense) {
    throw new Error("Missing seed accounts 1001, 4001, or 5002.");
  }
  if (!actor) {
    throw new Error("No user found for postedById.");
  }

  const [donations, expenses, existingJes] = await Promise.all([
    db.donation.findMany({
      where: { status: { not: "CANCELLED" } },
      orderBy: { donationDate: "asc" },
    }),
    db.expense.findMany({
      where: { status: { not: "CANCELLED" } },
      orderBy: { expenseDate: "asc" },
    }),
    db.journalEntry.findMany({
      select: { donationId: true, expenseId: true },
    }),
  ]);

  const postedDonationIds = new Set(
    existingJes.map((j) => j.donationId).filter((id): id is string => Boolean(id))
  );
  const postedExpenseIds = new Set(
    existingJes.map((j) => j.expenseId).filter((id): id is string => Boolean(id))
  );

  let donationsPosted = 0;
  for (const d of donations) {
    if (postedDonationIds.has(d.id)) continue;
    const amt = new Prisma.Decimal(d.amount);

    await db.journalEntry.create({
      data: {
        entryNumber: `JE-BF-DON-${d.id.slice(-8)}`,
        entryDate: d.donationDate,
        narration: `Backfill Donation ${d.receiptNumber}`,
        sourceType: "DONATION",
        status: "POSTED",
        donationId: d.id,
        postedById: actor.id,
        lines: {
          create: [
            {
              accountId: cashAccount.id,
              fundId: d.fundId,
              side: "DEBIT",
              amount: amt,
              memo: "Cash in Hand (Donation)",
            },
            {
              accountId: donationIncome.id,
              fundId: d.fundId,
              side: "CREDIT",
              amount: amt,
              memo: "Donation Income",
            },
          ],
        },
      },
    });
    donationsPosted++;
  }

  let expensesPosted = 0;
  for (const e of expenses) {
    if (postedExpenseIds.has(e.id)) continue;
    const amt = new Prisma.Decimal(e.amount);
    const expenseAccountId = e.categoryAccountId || adminExpense.id;

    await db.journalEntry.create({
      data: {
        entryNumber: `JE-BF-EXP-${e.id.slice(-8)}`,
        entryDate: e.expenseDate,
        narration: `Backfill Expense ${e.expenseNumber} — ${e.description}`,
        sourceType: "EXPENSE",
        status: "POSTED",
        expenseId: e.id,
        postedById: actor.id,
        lines: {
          create: [
            {
              accountId: expenseAccountId,
              fundId: e.fundId,
              side: "DEBIT",
              amount: amt,
              memo: e.description,
            },
            {
              accountId: cashAccount.id,
              fundId: e.fundId,
              side: "CREDIT",
              amount: amt,
              memo: "Paid from Cash in Hand",
            },
          ],
        },
      },
    });
    expensesPosted++;
  }

  console.log(
    `Found ${donations.length} donations, ${expenses.length} expenses. Backfilled ${donationsPosted} donations and ${expensesPosted} expenses.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });