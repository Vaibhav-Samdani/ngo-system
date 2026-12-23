import { z } from "zod";

export const donorSchema = z.object({
  name: z.string().min(2, "Name is required").max(200),
  email: z.string().email().optional().or(z.literal("")),
  phone: z
    .string()
    .regex(/^\+?[1-9]\d{7,14}$/, "Enter a valid phone number in international format, e.g. +919812345678")
    .optional()
    .or(z.literal("")),
  whatsappOptIn: z.boolean().default(false),
  panOrTaxId: z.string().max(50).optional().or(z.literal("")),
  address: z.string().max(500).optional().or(z.literal("")),
  city: z.string().max(100).optional().or(z.literal("")),
  state: z.string().max(100).optional().or(z.literal("")),
  postalCode: z.string().max(20).optional().or(z.literal("")),
  country: z.string().max(100).default("India"),
  notes: z.string().max(1000).optional().or(z.literal("")),
});

export const tenDigitPhoneSchema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number")
  .optional()
  .or(z.literal(""));

export type DonorInput = z.infer<typeof donorSchema>;
