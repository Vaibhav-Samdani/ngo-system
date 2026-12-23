// src/lib/whatsapp.ts
import "server-only";
import { signReceiptToken } from "@/lib/receipt-link";

export function toIndiaWaId(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
}

function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
}

export function buildReceiptSharePaths(receiptNumber: string) {
  const code = receiptNumber.trim().toUpperCase();
  const token = signReceiptToken(code);
  const base = getAppBaseUrl();
  return {
    pageUrl: `${base}/receipts/${encodeURIComponent(code)}?t=${token}`,
    pdfUrl: `${base}/api/receipt-pdf?no=${encodeURIComponent(code)}&t=${token}`,
    buttonSuffix: `${encodeURIComponent(code)}?t=${token}`,
  };
}

async function postCloudApi(payload: Record<string, unknown>) {
  const version = process.env.WHATSAPP_GRAPH_VERSION || "v27.0";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    throw new Error("Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN");
  }

  const res = await fetch(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error?.message ?? `WhatsApp Cloud API failed (${res.status})`
    );
  }

  return {
    wamid: (data?.messages?.[0]?.id as string | undefined) ?? null,
    waId: (data?.contacts?.[0]?.wa_id as string | undefined) ?? null,
  };
}

export async function sendDonationReceiptTemplate(input: {
  phone: string;
  donorName: string;
  amountInr: string;
  receiptNumber: string;
  donationDate: string;
  fundName: string;
  status80G: string;
}) {
  const links = buildReceiptSharePaths(input.receiptNumber);

  const result = await postCloudApi({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toIndiaWaId(input.phone),
    type: "template",
    template: {
      name: "donation_receipt_80g",
      language: { code: "en" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: input.donorName },
            { type: "text", text: input.amountInr },
            { type: "text", text: input.receiptNumber },
            { type: "text", text: input.donationDate },
            { type: "text", text: input.fundName },
            { type: "text", text: input.status80G },
          ],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: links.buttonSuffix }],
        },
      ],
    },
  });

  return { ...result, ...links };
}

export async function sendDonationReminderTemplate(input: {
  phone: string;
  donorName: string;
  amountInr: string;
  purpose: string;
  dueDate: string;
  referenceCode: string;
}) {
  const digits = input.phone.replace(/\D/g, "").slice(-10);

  return postCloudApi({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toIndiaWaId(digits),
    type: "template",
    template: {
      name: "donation_reminder_due",
      language: { code: "en" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: input.donorName },
            { type: "text", text: input.amountInr },
            { type: "text", text: input.purpose },
            { type: "text", text: input.dueDate },
            { type: "text", text: input.referenceCode },
          ],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: digits }],
        },
      ],
    },
  });
}