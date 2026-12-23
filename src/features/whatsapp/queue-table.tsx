"use client";

import { useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { retryFailedWhatsAppMessage } from "@/features/whatsapp/actions";

export type WhatsAppQueueRow = {
  id: string;
  toPhoneNumber: string;
  messageType: string;
  status: "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED";
  retryCount: number;
  errorDetail: string | null;
  donorOptIn: boolean;
  hasDonorPhone: boolean;
};

export function WhatsAppQueueTable({ rows }: { rows: WhatsAppQueueRow[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const onRetry = (id: string) => {
    setFeedback(null);
    setPendingId(id);
    startTransition(async () => {
      const res = await retryFailedWhatsAppMessage(id);
      setFeedback(res.ok ? "Message re-dispatched." : res.error ?? "Retry failed.");
      setPendingId(null);
    });
  };

  return (
    <div className="space-y-2">
      {feedback && <p className="text-xs text-text-secondary">{feedback}</p>}
      <div className="overflow-x-auto rounded border border-border bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-background text-text-secondary">
            <tr>
              <th className="p-3">Phone (10-digit DB)</th>
              <th className="p-3">Type</th>
              <th className="p-3">Status</th>
              <th className="p-3">Opt-In</th>
              <th className="p-3">Retries</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const canRetry = r.status === "FAILED" && r.donorOptIn && r.hasDonorPhone;
              return (
                <tr key={r.id} className="border-b border-border/60 last:border-none">
                  <td className="p-3 font-mono">{r.toPhoneNumber}</td>
                  <td className="p-3">{r.messageType}</td>
                  <td className="p-3 font-mono">{r.status}</td>
                  <td className="p-3">{r.donorOptIn && r.hasDonorPhone ? "Eligible" : "Blocked"}</td>
                  <td className="p-3 font-mono">{r.retryCount}</td>
                  <td className="p-3 text-right">
                    {r.status === "FAILED" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!canRetry || (isPending && pendingId === r.id)}
                        onClick={() => onRetry(r.id)}
                      >
                        <RotateCcw size={12} className="mr-1" />
                        {isPending && pendingId === r.id ? "Retrying…" : "Retry"}
                      </Button>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}