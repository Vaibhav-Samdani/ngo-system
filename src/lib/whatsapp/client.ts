/**
 * Minimal, direct client for the WhatsApp Business Cloud API (Meta Graph API).
 * No third-party WhatsApp wrapper — plain HTTP calls, per the brief.
 *
 * Setup checklist (do this once, in Meta's dashboards, before any code here
 * will work):
 *   1. Create a Meta Developer account + a Business app at developers.facebook.com.
 *   2. Add the "WhatsApp" product to the app.
 *   3. In WhatsApp > API Setup, note the temporary Phone Number ID and test token,
 *      then generate a permanent token: Business Settings > System Users > create
 *      a system user > assign the WhatsApp app with "manage" access > generate token
 *      with whatsapp_business_messaging + whatsapp_business_management scopes.
 *   4. Verify a real sending number (Business Settings > Accounts > WhatsApp Accounts)
 *      and set it as WHATSAPP_PHONE_NUMBER_ID's phone number.
 *   5. Submit message templates (receipt, thank-you, reminder, appeal, festival
 *      greeting) under WhatsApp Manager > Message Templates. Each must be
 *      APPROVED before it can be sent — this cannot be skipped or faked.
 *   6. Point the app's Webhook (WhatsApp > Configuration) at
 *      POST /api/whatsapp/webhook, subscribe to the "messages" field, and use
 *      WHATSAPP_WEBHOOK_VERIFY_TOKEN for the verification handshake.
 */

const API_VERSION = process.env.WHATSAPP_API_VERSION ?? "v22.0";
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;

function assertConfigured() {
  if (!PHONE_NUMBER_ID || !ACCESS_TOKEN) {
    throw new Error(
      "WhatsApp is not configured: set WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN."
    );
  }
}

type GraphApiSuccess = {
  messaging_product: "whatsapp";
  contacts: Array<{ input: string; wa_id: string }>;
  messages: Array<{ id: string }>;
};

type GraphApiError = {
  error: { message: string; type: string; code: number; error_subcode?: number };
};

async function callGraphApi(body: Record<string, unknown>): Promise<GraphApiSuccess> {
  assertConfigured();
  const res = await fetch(
    `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    }
  );

  const json = (await res.json()) as GraphApiSuccess | GraphApiError;

  if (!res.ok || "error" in json) {
    const err = json as GraphApiError;
    throw new WhatsAppApiError(
      err.error?.message ?? `WhatsApp API request failed (${res.status})`,
      err.error?.code,
      err.error?.error_subcode
    );
  }

  return json;
}

export class WhatsAppApiError extends Error {
  constructor(message: string, public code?: number, public subcode?: number) {
    super(message);
    this.name = "WhatsAppApiError";
  }
}

/** E.164 phone number, e.g. "+919812345678" -> digits-only "919812345678" for the API. */
/** Normalizes a 10-digit Indian number ("9812345678") or E.164 ("+919812345678") -> "919812345678" for Meta Graph API. */
function toWaId(phoneNumber: string) {
  const digits = phoneNumber.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

/**
 * Sends an approved template message. Required for: the first contact with a
 * donor, anything sent outside the 24h customer-service window (reminders,
 * appeals, festival greetings), and OTPs. `components` carries the template's
 * variable substitutions in Meta's documented shape.
 */
export async function sendTemplateMessage(params: {
  to: string;
  templateName: string;
  languageCode: string; // e.g. "en" or "en_US" — must match what you submitted for approval
  components?: Array<Record<string, unknown>>;
}) {
  return callGraphApi({
    to: toWaId(params.to),
    type: "template",
    template: {
      name: params.templateName,
      language: { code: params.languageCode },
      components: params.components ?? [],
    },
  });
}

/**
 * Free-form text message. Only deliverable within 24h of the donor's last
 * message to you (the "customer service window") — e.g. a reply in an active
 * support conversation. Never use this for receipts/reminders/appeals.
 */
export async function sendTextMessage(params: { to: string; body: string }) {
  return callGraphApi({
    to: toWaId(params.to),
    type: "text",
    text: { preview_url: false, body: params.body },
  });
}

/** Sends a PDF (e.g. a donation receipt) as a document attachment via template. */
export async function sendTemplateWithDocument(params: {
  to: string;
  templateName: string;
  languageCode: string;
  documentLink: string; // a publicly reachable HTTPS URL to the PDF
  documentFilename: string;
  bodyParams?: string[];
}) {
  return callGraphApi({
    to: toWaId(params.to),
    type: "template",
    template: {
      name: params.templateName,
      language: { code: params.languageCode },
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: { link: params.documentLink, filename: params.documentFilename },
            },
          ],
        },
        ...(params.bodyParams?.length
          ? [
              {
                type: "body",
                parameters: params.bodyParams.map((text) => ({ type: "text", text })),
              },
            ]
          : []),
      ],
    },
  });
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null) {
  if (!signatureHeader || !process.env.WHATSAPP_APP_SECRET) return false;
  const crypto = require("node:crypto") as typeof import("node:crypto");
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", process.env.WHATSAPP_APP_SECRET).update(rawBody).digest("hex");
  // Timing-safe compare.
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
