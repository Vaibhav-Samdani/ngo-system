/**
 * Database seed: creates the chart of accounts, a default fund, and one admin
 * user with a username/password credential so the system is usable on first deploy.
 *
 * Run with: npm run db:seed
 */
import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, AccountType } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const ADMIN_USERNAME = "admin";
const ADMIN_EMAIL = "vaibhavsamdani25@gmail.com";
const ADMIN_PHONE = "9079245896";
const ADMIN_PASSWORD = process.env.ADMIN_SEED_PASSWORD ?? "ChangeMe@123";

async function main() {
  // --- Account categories & chart of accounts -------------------------------
  const categories = [
    { name: "Cash & Bank", type: AccountType.ASSET },
    { name: "Donation Income", type: AccountType.INCOME },
    { name: "Program Expenses", type: AccountType.EXPENSE },
    { name: "Administrative Expenses", type: AccountType.EXPENSE },
    { name: "Liabilities", type: AccountType.LIABILITY },
    { name: "Equity / Fund Balance", type: AccountType.EQUITY },
  ] as const;

  const categoryByName = new Map<string, string>();
  for (const c of categories) {
    const row = await prisma.accountCategory.upsert({
      where: { name: c.name },
      update: {},
      create: c,
    });
    categoryByName.set(c.name, row.id);
  }

  const accounts: Array<{
    code: string;
    name: string;
    type: AccountType;
    category: string;
    isSystem?: boolean;
  }> = [
    { code: "1001", name: "Cash in Hand", type: AccountType.ASSET, category: "Cash & Bank", isSystem: true },
    { code: "1002", name: "Primary Bank Account", type: AccountType.ASSET, category: "Cash & Bank", isSystem: true },
    { code: "4001", name: "General Donations", type: AccountType.INCOME, category: "Donation Income" },
    { code: "4002", name: "Restricted Fund Donations", type: AccountType.INCOME, category: "Donation Income" },
    { code: "5001", name: "Program Expenses", type: AccountType.EXPENSE, category: "Program Expenses" },
    { code: "5002", name: "Administrative Expenses", type: AccountType.EXPENSE, category: "Administrative Expenses" },
    { code: "5003", name: "WhatsApp / Communication Costs", type: AccountType.EXPENSE, category: "Administrative Expenses" },
    { code: "3001", name: "Accumulated Fund Balance", type: AccountType.EQUITY, category: "Equity / Fund Balance" },
  ];

  const accountIdByCode = new Map<string, string>();
  for (const a of accounts) {
    const row = await prisma.account_.upsert({
      where: { code: a.code },
      update: {},
      create: {
        code: a.code,
        name: a.name,
        type: a.type,
        isSystem: a.isSystem ?? false,
        categoryId: categoryByName.get(a.category)!,
      },
    });
    accountIdByCode.set(a.code, row.id);
  }

  await prisma.bankAccount.upsert({
    where: { ledgerAccountId: accountIdByCode.get("1002")! },
    update: {},
    create: {
      ledgerAccountId: accountIdByCode.get("1002")!,
      bankName: "Replace with your bank",
      accountName: "Maharana Pratap Gau Upchar Kendra Primary Account",
      accountNumber: "000000000000",
      currentBalance: 0,
    },
  });

  // --- Funds -----------------------------------------------------------------
  await prisma.fund.upsert({
    where: { code: "GENERAL" },
    update: {},
    create: { code: "GENERAL", name: "General Fund", isRestricted: false },
  });

  // --- Admin user + credential password -------------------------------------
  const adminUser = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {
      name: "Vaibhav Samdani",
      username: ADMIN_USERNAME,
      displayUsername: ADMIN_USERNAME,
      emailVerified: true,
      phoneNumber: ADMIN_PHONE,
      phoneNumberVerified: true,
      role: "ADMIN",
      isActive: true,
    },
    create: {
      name: "Vaibhav Samdani",
      username: ADMIN_USERNAME,
      displayUsername: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      emailVerified: true,
      phoneNumber: ADMIN_PHONE,
      phoneNumberVerified: true,
      role: "ADMIN",
      isActive: true,
    },
  });

  const hashedPassword = await hashPassword(ADMIN_PASSWORD);
  const existingCredential = await prisma.account.findFirst({
    where: {
      userId: adminUser.id,
      providerId: "credential",
    },
    orderBy: { createdAt: "asc" },
  });

  if (existingCredential) {
    await prisma.account.update({
      where: { id: existingCredential.id },
      data: {
        accountId: adminUser.id,
        password: hashedPassword,
      },
    });
  } else {
    await prisma.account.create({
      data: {
        userId: adminUser.id,
        accountId: adminUser.id,
        providerId: "credential",
        password: hashedPassword,
      },
    });
  }

  console.log(
    `Seed complete: chart of accounts, General fund, @${ADMIN_USERNAME} (${ADMIN_EMAIL}) with password "${ADMIN_PASSWORD}".`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });