import "server-only";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";

export async function getShiftReconciliationSummary(dateIso?: string) {
  await requirePermission("reconciliation:read");

  const day = dateIso ? new Date(dateIso) : new Date();
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);

  const [donations, ledgerAccounts] = await Promise.all([
    db.donation.findMany({
      where: {
        status: "RECORDED",
        donationDate: { gte: start, lte: end },
      },
      select: {
        amount: true,
        mode: true,
        fund: { select: { code: true, name: true } },
      },
    }),
    db.account_.findMany({
      where: { code: { in: ["1001", "1002"] } },
      include: {
        bankAccount: { select: { currentBalance: true } },
        journalLines: {
          where: { journalEntry: { status: "POSTED" } },
          select: { side: true, amount: true },
        },
      },
    }),
  ]);

  const byMode: Record<string, number> = {
    CASH: 0,
    UPI: 0,
    BANK_TRANSFER: 0,
    OTHER: 0,
  };
  const byFundMap = new Map<string, { code: string; name: string; total: number }>();

  for (const d of donations) {
    const amt = Number(d.amount);
    if (d.mode === "CASH") byMode.CASH += amt;
    else if (d.mode === "UPI") byMode.UPI += amt;
    else if (d.mode === "BANK_TRANSFER") byMode.BANK_TRANSFER += amt;
    else byMode.OTHER += amt;

    const existing = byFundMap.get(d.fund.code) ?? {
      code: d.fund.code,
      name: d.fund.name,
      total: 0,
    };
    existing.total += amt;
    byFundMap.set(d.fund.code, existing);
  }

  const ledgerBalances = Object.fromEntries(
    ledgerAccounts.map((acc) => {
      const net = acc.journalLines.reduce((sum, line) => {
        const val = Number(line.amount);
        return line.side === "DEBIT" ? sum + val : sum - val;
      }, 0);
      return [acc.code, { name: acc.name, balance: net }];
    })
  );

  const expectedCashInHand = byMode.CASH;
  const expectedBankSide = byMode.UPI + byMode.BANK_TRANSFER + byMode.OTHER;

  return {
    date: start.toISOString().slice(0, 10),
    byMode,
    byFund: Array.from(byFundMap.values()),
    accounts: {
      cash1001: ledgerBalances["1001"] ?? { name: "Cash in Hand", balance: 0 },
      bank1002: ledgerBalances["1002"] ?? { name: "Primary Bank Account", balance: 0 },
    },
    variance: {
      cash: (ledgerBalances["1001"]?.balance ?? 0) - expectedCashInHand,
      bank: (ledgerBalances["1002"]?.balance ?? 0) - expectedBankSide,
    },
  };
}