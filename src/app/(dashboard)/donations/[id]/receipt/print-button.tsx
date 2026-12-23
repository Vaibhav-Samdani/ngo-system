"use client";

import { useTransition } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordReceiptReissue } from "@/features/donations/receipt-actions";

export function PrintReceiptButton({ donationId }: { donationId: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          await recordReceiptReissue(donationId);
          window.print();
        })
      }
    >
      <Printer size={14} className="mr-1.5" />
      {isPending ? "Preparing…" : "Print / Save PDF"}
    </Button>
  );
}