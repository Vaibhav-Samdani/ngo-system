import "server-only";
import { db } from "@/lib/db";
import { getAccountBalance } from "@/lib/accounting/ledger";
import { SYSTEM_ACCOUNT_CODES, getSystemAccountId } from "@/lib/accounting/chart-of-accounts";
import { startOfMonth, startOfYear, subMonths, format } from "date-fns";

/**
 * Every figure here is computed from JournalEntry/Donation/Expense rows —
 * nothing hardcoded, per the brief's explicit "no dummy charts" requirement.
 */
export async function getDashboardSummary() {
  const now = new Date();
  const monthStart = startOfMonth(now);
  const yearStart = startOfYear(now);

  const [cashAccountId, bankAccountId] = await Promise.all([
    getSystemAccountId(SYSTEM_ACCOUNT_CODES.CASH_IN_HAND),
    getSystemAccountId(SYSTEM_ACCOUNT_CODES.PRIMARY_BANK),
  ]);

  const [cashBalance, bankBalance, totalDonationsAgg, totalExpensesAgg, monthDonationsAgg, monthExpensesAgg, yearDonationsAgg, yearExpensesAgg] =
    await Promise.all([
      getAccountBalance(cashAccountId),
      getAccountBalance(bankAccountId),
      db.donation.aggregate({ where: { status: "RECORDED" }, _sum: { amount: true } }),
      db.expense.aggregate({ where: { status: "RECORDED" }, _sum: { amount: true } }),
      db.donation.aggregate({ where: { status: "RECORDED", donationDate: { gte: monthStart } }, _sum: { amount: true } }),
      db.expense.aggregate({ where: { status: "RECORDED", expenseDate: { gte: monthStart } }, _sum: { amount: true } }),
      db.donation.aggregate({ where: { status: "RECORDED", donationDate: { gte: yearStart } }, _sum: { amount: true } }),
      db.expense.aggregate({ where: { status: "RECORDED", expenseDate: { gte: yearStart } }, _sum: { amount: true } }),
    ]);

  return {
    cashBalance,
    bankBalance,
    totalDonations: Number(totalDonationsAgg._sum.amount ?? 0),
    totalExpenses: Number(totalExpensesAgg._sum.amount ?? 0),
    monthToDate: {
      donations: Number(monthDonationsAgg._sum.amount ?? 0),
      expenses: Number(monthExpensesAgg._sum.amount ?? 0),
    },
    yearToDate: {
      donations: Number(yearDonationsAgg._sum.amount ?? 0),
      expenses: Number(yearExpensesAgg._sum.amount ?? 0),
    },
  };
}

/** Last 6 months of donations vs. expenses, for the dashboard trend chart. */
export async function getMonthlyTrend() {
  const months = Array.from({ length: 6 }).map((_, i) => startOfMonth(subMonths(new Date(), 5 - i)));

  const rows = await Promise.all(
    months.map(async (monthStart) => {
      const monthEnd = startOfMonth(subMonths(monthStart, -1));
      const [donations, expenses] = await Promise.all([
        db.donation.aggregate({
          where: { status: "RECORDED", donationDate: { gte: monthStart, lt: monthEnd } },
          _sum: { amount: true },
        }),
        db.expense.aggregate({
          where: { status: "RECORDED", expenseDate: { gte: monthStart, lt: monthEnd } },
          _sum: { amount: true },
        }),
      ]);
      return {
        month: format(monthStart, "MMM yyyy"),
        donations: Number(donations._sum.amount ?? 0),
        expenses: Number(expenses._sum.amount ?? 0),
      };
    })
  );

  return rows;
}

export async function getRecentActivity(limit = 8) {
  const [donations, expenses] = await Promise.all([
    db.donation.findMany({
      where: { status: "RECORDED" },
      orderBy: { donationDate: "desc" },
      take: limit,
      include: { donor: true, fund: true },
    }),
    db.expense.findMany({
      where: { status: "RECORDED" },
      orderBy: { expenseDate: "desc" },
      take: limit,
      include: { fund: true },
    }),
  ]);

  const merged = [
    ...donations.map((d) => ({
      id: d.id,
      type: "donation" as const,
      date: d.donationDate,
      description: `${d.donor.name} — ${d.fund.name}`,
      amount: Number(d.amount),
    })),
    ...expenses.map((e) => ({
      id: e.id,
      type: "expense" as const,
      date: e.expenseDate,
      description: e.description,
      amount: -Number(e.amount),
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  return merged.slice(0, limit);
}
