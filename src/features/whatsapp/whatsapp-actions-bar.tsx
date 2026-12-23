// src/features/whatsapp/whatsapp-actions-bar.tsx
"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  sendReceiptWhatsAppAction,
  sendReminderWhatsAppAction,
} from "@/features/whatsapp/actions";

export function SendReceiptWhatsAppButton({ donationId }: { donationId: string }) {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => {
          setStatus(null);
          startTransition(async () => {
            const res = await sendReceiptWhatsAppAction(donationId);
            setStatus(
              res.ok
                ? `Sent (${res.data.wamid ?? "queued"})`
                : res.error
            );
          });
        }}
      >
        {pending ? "Sending…" : "WhatsApp Receipt"}
      </Button>
      {status && <span className="text-[11px] text-muted-foreground">{status}</span>}
    </div>
  );
}

export function SendReminderWhatsAppButton({
  donorId,
  defaultAmount = 1100,
  defaultPurpose = "Monthly Gau Grass Seva",
}: {
  donorId: string;
  defaultAmount?: number;
  defaultPurpose?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => {
          setStatus(null);
          const nextMonth = new Date(Date.now() + 7 * 86400000)
            .toLocaleDateString("en-IN");
          startTransition(async () => {
            const res = await sendReminderWhatsAppAction({
              donorId,
              amountInr: defaultAmount,
              purpose: defaultPurpose,
              dueDate: nextMonth,
            });
            setStatus(
              res.ok
                ? `Reminder sent (${res.data.wamid ?? "queued"})`
                : res.error
            );
          });
        }}
      >
        {pending ? "Reminding…" : "WhatsApp Reminder"}
      </Button>
      {status && <span className="text-[11px] text-muted-foreground">{status}</span>}
    </div>
  );
}