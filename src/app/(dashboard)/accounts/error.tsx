// src/app/(dashboard)/accounting/error.tsx
"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AccountingError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const isForbidden = error.name === "ForbiddenError" || error.message.includes("Not permitted");

  return (
    <div className="mx-auto max-w-lg rounded-[var(--radius-card)] border border-border bg-surface p-6 space-y-3">
      <h2 className="text-base font-semibold text-primary">
        {isForbidden ? "Access restricted" : "Unable to load accounting"}
      </h2>
      <p className="text-xs text-text-secondary">
        {isForbidden
          ? "Your current role does not have accounting:read permission. Ask an admin to update your role or sign in with an ADMIN/ACCOUNTANT account."
          : error.message}
      </p>
      <Link href="/donations">
        <Button type="button" size="sm" variant="outline">
          Back to Donations
        </Button>
      </Link>
    </div>
  );
}