import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/whatsapp/client";

/**
 * GET — Meta's one-time webhook verification handshake. In the Meta App
 * Dashboard (WhatsApp > Configuration > Webhook), set the Callback URL to
 * this route and the Verify Token to WHATSAPP_WEBHOOK_VERIFY_TOKEN.
 */
export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse("Verification failed", { status: 403 });
}

/**
 * POST — delivery status updates (sent/delivered/read/failed) for messages
 * we sent, and inbound messages from donors (e.g. STOP/consent replies).
 * Meta signs every POST body with X-Hub-Signature-256; verify before trusting it.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  if (!verifyWebhookSignature(rawBody, signature)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const payload = JSON.parse(rawBody);

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;

      // --- Delivery status updates for messages we sent ---
      for (const status of value.statuses ?? []) {
        const metaMessageId: string = status.id;
        const newStatus = String(status.status).toUpperCase(); // sent | delivered | read | failed
        const timestamp = status.timestamp ? new Date(Number(status.timestamp) * 1000) : new Date();

        await db.whatsAppMessage
          .updateMany({
            where: { metaMessageId },
            data: {
              status: ["SENT", "DELIVERED", "READ", "FAILED"].includes(newStatus) ? (newStatus as any) : undefined,
              deliveredAt: newStatus === "DELIVERED" ? timestamp : undefined,
              readAt: newStatus === "READ" ? timestamp : undefined,
              errorDetail: status.errors?.[0]?.title,
            },
          })
          .catch(() => {
            /* message id not found locally — ignore, nothing to update */
          });
      }

      // --- Inbound messages from donors: look for opt-out keywords ---
      for (const message of value.messages ?? []) {
        if (message.type !== "text") continue;
        const body: string = message.text?.body ?? "";
        const from: string = message.from;

        if (/^(stop|unsubscribe)$/i.test(body.trim())) {
          await db.donor.updateMany({ where: { phone: { contains: from.slice(-10) } }, data: { whatsappOptIn: false } });
        }
      }
    }
  }

  // Meta requires a fast 200 OK regardless of what we did with the payload.
  return NextResponse.json({ received: true });
}
