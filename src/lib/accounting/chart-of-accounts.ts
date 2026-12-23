import "server-only";
import { db } from "@/lib/db";

/**
 * System ledger-account codes the application depends on structurally
 * (donation posting, expense posting). Seeded by prisma/seed.ts — if someone
 * renames/deletes these in the chart of accounts, lookups fail loudly here
 * rather than posting to the wrong account silently.
 */
export const SYSTEM_ACCOUNT_CODES = {
  CASH_IN_HAND: "1001",
  PRIMARY_BANK: "1002",
  GENERAL_DONATION_INCOME: "4001",
  RESTRICTED_DONATION_INCOME: "4002",
} as const;

export async function getSystemAccountId(code: (typeof SYSTEM_ACCOUNT_CODES)[keyof typeof SYSTEM_ACCOUNT_CODES]) {
  const account = await db.account_.findUnique({ where: { code } });
  if (!account) {
    throw new Error(
      `Required system ledger account (code ${code}) is missing. Re-run the database seed or restore it in Chart of Accounts.`
    );
  }
  return account.id;
}

/** Maps a payment mode to the asset account a donation/expense should hit. */
export async function getCashOrBankAccountId(mode: "CASH" | "BANK_TRANSFER" | "CHEQUE" | "UPI" | "CARD" | "ONLINE_GATEWAY") {
  return mode === "CASH"
    ? getSystemAccountId(SYSTEM_ACCOUNT_CODES.CASH_IN_HAND)
    : getSystemAccountId(SYSTEM_ACCOUNT_CODES.PRIMARY_BANK);
}
