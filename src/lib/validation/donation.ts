import { z } from "zod";

export const donationSchema = z.object({
  donorName: z.string().trim().min(2, "Donor name is required").max(120),
  donorPhone: z
    .string()
    .trim()
    .min(10, "Enter a valid mobile number")
    .max(20, "Mobile number is too long"),
  fundId: z.string().cuid("Select a valid fund"),
  amount: z.coerce
    .number()
    .positive("Amount must be greater than zero")
    .max(100000000),
  mode: z.enum([
    "CASH",
    "BANK_TRANSFER",
    "CHEQUE",
    "UPI",
    "CARD",
    "ONLINE_GATEWAY",
  ]),
  donationDate: z.coerce.date(),
  sendWhatsAppReceipt: z.boolean().default(true),
});

export type DonationInput = z.infer<typeof donationSchema>;