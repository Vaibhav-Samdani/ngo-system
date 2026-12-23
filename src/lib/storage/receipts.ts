import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Local-disk receipt storage — fine for development, NOT for production.
 * In production, swap this module for an S3/R2/Blob client that returns a
 * short-lived signed URL: WhatsApp's Graph API must fetch the PDF over a
 * public HTTPS URL to attach it to a message, so "localhost" paths will
 * never work past this machine.
 */
const STORAGE_DIR = path.join(process.cwd(), "storage", "receipts");

export async function saveReceiptPdf(donationId: string, pdf: Buffer): Promise<string> {
  await mkdir(STORAGE_DIR, { recursive: true });
  const filePath = path.join(STORAGE_DIR, `${donationId}.pdf`);
  await writeFile(filePath, pdf);
  return `${donationId}.pdf`; // stored as DonationReceipt.pdfPath
}

export async function readReceiptPdf(pdfPath: string): Promise<Buffer> {
  return readFile(path.join(STORAGE_DIR, pdfPath));
}

export function getPublicReceiptUrl(donationId: string) {
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return `${base}/api/receipts/${donationId}`;
}
