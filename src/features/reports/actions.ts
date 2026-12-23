"use server";

import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import type { AccountType } from "@/generated/prisma/client";

// export type ReportRange = {
//   fromDate: string; // YYYY-MM-DD
//   toDate: string; // YYYY-MM-DD
//   fyLabel: string;
// };

// export function getFinancialYearRange(fyStartYear?: number): ReportRange {
//   const now = new Date();
//   const defaultStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
//   const startYear = fyStartYear ?? defaultStart;
//   return {
//     fromDate: `${startYear}-04-01`,
//     toDate: `${startYear + 1}-03-31`,
//     fyLabel: `FY ${startYear}-${String(startYear + 1).slice(-2)}`,
//   };
// }

export async function getFinancialReportsData(params: {
  fromDate: string;
  toDate: string;
}) {
  await requirePermission("report:read");

  const from = new Date(`${params.fromDate}T00:00:00.000Z`);
  const to = new Date(`${params.toDate}T23:59:59.999Z`);

  const [accounts, funds, periodLines, cumulativeLines, donations, expenses] =
    await Promise.all([
      db.account_.findMany({
        where: { isActive: true },
        orderBy: { code: "asc" },
        include: { category: { select: { name: true } } },
      }),
      db.fund.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      db.journalEntryLine.findMany({
        where: {
          journalEntry: { status: "POSTED", entryDate: { gte: from, lte: to } },
        },
        select: {
          accountId: true,
          fundId: true,
          side: true,
          amount: true,
          journalEntry: { select: { sourceType: true } },
        },
      }),
      db.journalEntryLine.findMany({
        where: {
          journalEntry: { status: "POSTED", entryDate: { lte: to } },
        },
        select: { accountId: true, fundId: true, side: true, amount: true },
      }),
      db.donation.findMany({
        where: {
          status: "RECORDED",
          donationDate: { gte: from, lte: to },
        },
        include: {
          donor: { select: { id: true, donorCode: true, name: true, panOrTaxId: true } },
          fund: { select: { id: true, code: true, name: true } },
        },
        orderBy: { donationDate: "desc" },
      }),
      db.expense.findMany({
        where: {
          status: "RECORDED",
          expenseDate: { gte: from, lte: to },
        },
        include: {
          fund: { select: { id: true, code: true, name: true } },
        },
        orderBy: { expenseDate: "desc" },
      }),
    ]);

  const accountById = new Map(accounts.map((a) => [a.id, a]));

  // Period debit/credit per account
  const periodTotals = new Map<string, { dr: number; cr: number }>();
  for (const l of periodLines) {
    const t = periodTotals.get(l.accountId) ?? { dr: 0, cr: 0 };
    const amt = Number(l.amount);
    if (l.side === "DEBIT") t.dr += amt;
    else t.cr += amt;
    periodTotals.set(l.accountId, t);
  }

  // Cumulative balance as of `to` (for Balance Sheet & Trial Balance)
  const cumTotals = new Map<string, { dr: number; cr: number }>();
  for (const l of cumulativeLines) {
    const t = cumTotals.get(l.accountId) ?? { dr: 0, cr: 0 };
    const amt = Number(l.amount);
    if (l.side === "DEBIT") t.dr += amt;
    else t.cr += amt;
    cumTotals.set(l.accountId, t);
  }

  // 1. Receipts & Payments (Cash 1001 + Bank 1002 or ASSET cash/bank codes)
  const cashBankAccounts = accounts.filter(
    (a) => a.type === "ASSET" && (a.code === "1001" || a.code === "1002" || a.category.name.toLowerCase().includes("cash") || a.category.name.toLowerCase().includes("bank"))
  );
  const cashBankIds = new Set(cashBankAccounts.map((a) => a.id));

  const receiptsBySource = new Map<string, number>();
  const paymentsBySource = new Map<string, number>();
  let totalReceipts = 0;
  let totalPayments = 0;

  for (const l of periodLines) {
    if (!cashBankIds.has(l.accountId)) continue;
    const amt = Number(l.amount);
    const key = l.journalEntry.sourceType;
    if (l.side === "DEBIT") {
      receiptsBySource.set(key, (receiptsBySource.get(key) ?? 0) + amt);
      totalReceipts += amt;
    } else {
      paymentsBySource.set(key, (paymentsBySource.get(key) ?? 0) + amt);
      totalPayments += amt;
    }
  }

  // 2. Income & Expenditure
  const incomeRows = accounts
    .filter((a) => a.type === "INCOME")
    .map((a) => {
      const t = periodTotals.get(a.id) ?? { dr: 0, cr: 0 };
      return { code: a.code, name: a.name, amount: t.cr - t.dr };
    });

  const expenseRows = accounts
    .filter((a) => a.type === "EXPENSE")
    .map((a) => {
      const t = periodTotals.get(a.id) ?? { dr: 0, cr: 0 };
      return { code: a.code, name: a.name, amount: t.dr - t.cr };
    });

  const totalIncome = incomeRows.reduce((s, r) => s + r.amount, 0);
  const totalExpenditure = expenseRows.reduce((s, r) => s + r.amount, 0);
  const surplusOrDeficit = totalIncome - totalExpenditure;

  // 3. Balance Sheet (as of `to`)
  const balanceSheetSide = (type: AccountType, debitNormal: boolean) =>
    accounts
      .filter((a) => a.type === type)
      .map((a) => {
        const t = cumTotals.get(a.id) ?? { dr: 0, cr: 0 };
        const balance = debitNormal ? t.dr - t.cr : t.cr - t.dr;
        return { code: a.code, name: a.name, balance };
      });

  const assets = balanceSheetSide("ASSET", true);
  const liabilities = balanceSheetSide("LIABILITY", false);
  const equity = balanceSheetSide("EQUITY", false);

  const totalAssets = assets.reduce((s, r) => s + r.balance, 0);
  const totalLiabilities = liabilities.reduce((s, r) => s + r.balance, 0);
  const totalEquity = equity.reduce((s, r) => s + r.balance, 0) + surplusOrDeficit;

  // 4. Trial Balance
  const trialBalance = accounts.map((a) => {
    const t = cumTotals.get(a.id) ?? { dr: 0, cr: 0 };
    const isDebit = a.type === "ASSET" || a.type === "EXPENSE";
    const net = isDebit ? t.dr - t.cr : t.cr - t.dr;
    return {
      code: a.code,
      name: a.name,
      type: a.type,
      debit: isDebit ? Math.max(net, 0) : Math.max(-net, 0),
      credit: !isDebit ? Math.max(net, 0) : Math.max(-net, 0),
    };
  });

  // 5. Donor-wise summary
  const donorMap = new Map<
    string,
    { donorId: string; donorCode: string; name: string; panOrTaxId: string | null; count: number; total: number }
  >();
  for (const d of donations) {
    const prev = donorMap.get(d.donorId) ?? {
      donorId: d.donor.id,
      donorCode: d.donor.donorCode,
      name: d.donor.name,
      panOrTaxId: d.donor.panOrTaxId,
      count: 0,
      total: 0,
    };
    prev.count += 1;
    prev.total += Number(d.amount);
    donorMap.set(d.donorId, prev);
  }

  // 6. Fund-wise summary
  const fundTotals = new Map<string, { income: number; expense: number }>();
  for (const l of periodLines) {
    if (!l.fundId) continue;
    const acc = accountById.get(l.accountId);
    if (!acc) continue;
    const t = fundTotals.get(l.fundId) ?? { income: 0, expense: 0 };
    const amt = Number(l.amount);
    if (acc.type === "INCOME") t.income += l.side === "CREDIT" ? amt : -amt;
    if (acc.type === "EXPENSE") t.expense += l.side === "DEBIT" ? amt : -amt;
    fundTotals.set(l.fundId, t);
  }

  const fundReport = funds.map((f) => {
    const t = fundTotals.get(f.id) ?? { income: 0, expense: 0 };
    return {
      code: f.code,
      name: f.name,
      isRestricted: f.isRestricted,
      income: t.income,
      expense: t.expense,
      net: t.income - t.expense,
    };
  });

  return {
    receiptsAndPayments: {
      receipts: Array.from(receiptsBySource.entries()).map(([source, amount]) => ({ source, amount })),
      payments: Array.from(paymentsBySource.entries()).map(([source, amount]) => ({ source, amount })),
      totalReceipts,
      totalPayments,
      netCashFlow: totalReceipts - totalPayments,
    },
    incomeAndExpenditure: {
      incomeRows,
      expenseRows,
      totalIncome,
      totalExpenditure,
      surplusOrDeficit,
    },
    balanceSheet: {
      assets,
      liabilities,
      equity,
      totalAssets,
      totalLiabilitiesAndFunds: totalLiabilities + totalEquity,
    },
    trialBalance,
    donorReport: Array.from(donorMap.values()).sort((a, b) => b.total - a.total),
    fundReport,
    donationsCount: donations.length,
    expensesCount: expenses.length,
  };
}