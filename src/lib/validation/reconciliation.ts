import { z } from "zod";

export const createBankAccountSchema = z.object({
  ledgerAccountId: z.string().cuid("Select a ledger account"),
  bankName: z.string().trim().min(2, "Bank name is required").max(120),
  accountName: z.string().trim().min(2, "Account name is required").max(120),
  accountNumber: z.string().trim().min(4, "Account number is required").max(40),
  ifscOrSwift: z.string().trim().max(20).optional(),
  currentBalance: z.coerce.number().min(0).default(0),
});

export const importedBankRowSchema = z.object({
  transactionDate: z.coerce.date(),
  description: z.string().trim().min(1).max(300),
  referenceNumber: z.string().trim().max(100).optional(),
  debit: z.number().nonnegative().nullable(),
  credit: z.number().nonnegative().nullable(),
});

export const importStatementSchema = z.object({
  bankAccountId: z.string().cuid(),
  fileName: z.string().trim().min(1).max(200),
  rows: z.array(importedBankRowSchema).min(1, "No valid rows found in statement"),
});

export type CreateBankAccountInput = z.infer<typeof createBankAccountSchema>;
export type ImportStatementInput = z.infer<typeof importStatementSchema>;