import { z } from "zod";

export const userRoleSchema = z.enum([
  "ADMIN",
  "ACCOUNTANT",
  "DATA_ENTRY_OPERATOR",
]);

const tenDigitPhoneSchema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number")
  .optional()
  .or(z.literal(""));

const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(40)
  .regex(/^[a-z0-9._-]+$/i, "Use letters, numbers, dots, underscores, or hyphens")
  .transform((v) => v.toLowerCase());

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  username: usernameSchema,
  email: z.string().trim().email("Enter a valid email address").transform((v) => v.toLowerCase()),
  phoneNumber: tenDigitPhoneSchema,
  role: userRoleSchema.default("DATA_ENTRY_OPERATOR"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .optional(),
});

export const updateUserSchema = z.object({
  userId: z.string().min(1, "User ID is required"),
  name: z.string().trim().min(2, "Name is required").max(120),
  username: usernameSchema.optional(),
  phoneNumber: tenDigitPhoneSchema,
  role: userRoleSchema,
  isActive: z.boolean(),
});

export const resetPasswordSchema = z.object({
  userId: z.string().min(1, "User ID is required"),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;