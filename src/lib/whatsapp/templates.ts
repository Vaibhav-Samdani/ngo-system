/**
 * Central registry of the WhatsApp message templates this app sends.
 * `name` and `language` must exactly match an APPROVED template in
 * WhatsApp Manager — the Graph API rejects anything else at send time.
 * Keeping them here (instead of inline at each call site) means there is
 * exactly one place to update after a template edit/re-approval.
 */
export const WHATSAPP_TEMPLATES = {
  // OTP: { name: "ngo_login_otp", language: "en" },
  OTP: { name: "jaspers_market_order_confirmation_v1", language: "en_US" },
  DONATION_RECEIPT: { name: "ngo_donation_receipt", language: "en" },
  THANK_YOU: { name: "ngo_donation_thank_you", language: "en" },
  DONATION_REMINDER: { name: "ngo_donation_reminder", language: "en" },
  DONATION_APPEAL: { name: "ngo_donation_appeal", language: "en" },
  FESTIVAL_GREETING: { name: "ngo_festival_greeting", language: "en" },
} as const;

export type WhatsAppTemplateKey = keyof typeof WHATSAPP_TEMPLATES;
