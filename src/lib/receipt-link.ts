// src/lib/receipt-link.ts
import "server-only";
import crypto from "crypto";

function getSecret(): string {
  const secret = process.env.RECEIPT_LINK_SECRET;
  if (!secret) {
    throw new Error("Missing RECEIPT_LINK_SECRET");
  }
  return secret;
}

export function signReceiptToken(receiptNumber: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(receiptNumber.trim().toUpperCase())
    .digest("base64url")
    .slice(0, 24);
}

export function verifyReceiptToken(
  receiptNumber: string,
  token?: string | null
): boolean {
  if (!token) return false;
  const expected = signReceiptToken(receiptNumber);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildPublicReceiptUrl(receiptNumber: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  const code = encodeURIComponent(receiptNumber.trim().toUpperCase());
  const sig = signReceiptToken(code);
  return `${base}/receipts/${code}?t=${sig}`;
}

export function buildReceiptPdfUrl(receiptNumber: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  const code = encodeURIComponent(receiptNumber.trim().toUpperCase());
  const sig = signReceiptToken(code);
  return `${base}/api/receipts/${code}/pdf?t=${sig}`;
}