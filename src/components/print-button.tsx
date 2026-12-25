
"use client";

import { useTransition } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordReceiptReissue } from "@/features/donations/receipt-actions";

interface DownloadReceiptButtonProps {
  donationId: string;
  receiptNumber: string;
}

export function PrintReceiptButton({
  donationId,
  receiptNumber,
}: DownloadReceiptButtonProps) {
  const [isPending, startTransition] = useTransition();

  const handleDownload = () => {
    startTransition(async () => {
      try {
        // 1. Generate PDF through API
        const response = await fetch(
          `/api/receipt-pdf?no=${encodeURIComponent(receiptNumber)}`
        );

        if (!response.ok) {
          const error = await response.json().catch(() => null);
          throw new Error(
            error?.error || "Failed to download receipt."
          );
        }

        // 2. Convert response into PDF Blob
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);

        // 3. Record receipt reissue
        await recordReceiptReissue(donationId);

        // 4. Trigger PDF download
        const link = document.createElement("a");
        link.href = url;
        link.download = `${receiptNumber.replace(
          /[^A-Za-z0-9_-]/g,
          "_"
        )}.pdf`;

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // 5. Release memory
        window.URL.revokeObjectURL(url);

      } catch (error) {
        console.error("Receipt download failed:", error);

        window.alert(
          error instanceof Error
            ? error.message
            : "Unable to download receipt."
        );
      }
    });
  };

  return (
    <Button
      type="button"
      disabled={isPending}
      onClick={handleDownload}
    >
      <Download size={14} className="mr-1.5" />

      {isPending ? "Generating PDF..." : "Download PDF"}
    </Button>
  );
}
