import { z } from "zod";

export const expenseSchema = z.object({
  description: z.string().trim().min(3, "Description is required").max(250),
  amount: z.coerce
    .number()
    .positive("Amount must be greater than zero")
    .max(100000000),
  fundId: z.string().cuid("Select a valid fund"),
  categoryAccountId: z.string().cuid("Select an expense category"),
  paidFrom: z.enum([
    "CASH",
    "BANK_TRANSFER",
    "CHEQUE",
    "UPI",
    "CARD",
    "ONLINE_GATEWAY",
  ]),
  expenseDate: z.coerce.date(),
  vendor: z.string().trim().max(120).optional(),
});

export type ExpenseInput = z.infer<typeof expenseSchema>;