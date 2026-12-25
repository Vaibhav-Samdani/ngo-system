import { z } from "zod";

export const AccountTypeEnum = z.enum([
  "ASSET",
  "LIABILITY",
  "EQUITY",
  "INCOME",
  "EXPENSE",
]);

export const createAccountSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Code is required")
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers, or hyphens"),
  name: z.string().trim().min(2, "Name is required").max(120),
  type: AccountTypeEnum,
  categoryId: z.string().cuid("Select a valid category"),
  isSystem: z.boolean().optional().default(false),
});

export const updateAccountSchema = z.object({
  id: z.string().cuid(),
  name: z.string().trim().min(2).max(120),
  categoryId: z.string().cuid(),
  isActive: z.boolean(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: AccountTypeEnum,
});