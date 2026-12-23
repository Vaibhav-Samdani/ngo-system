"use client";

import { isValidPan, panSchema } from "@/lib/receipt-controls";

export function DonorPanInput({
  value,
  onChange,
  requiredFor80G = false,
}: {
  value: string;
  onChange: (next: string) => void;
  requiredFor80G?: boolean;
}) {
  const normalized = value.toUpperCase();
  const hasValue = normalized.trim().length > 0;
  const valid = hasValue ? isValidPan(normalized) : !requiredFor80G;
  const message =
    hasValue && !valid
      ? panSchema.safeParse(normalized).error?.issues[0]?.message
      : requiredFor80G && !hasValue
        ? "PAN is required for 80G-eligible receipts."
        : null;

  return (
    <div className="space-y-1">
      <label className="block text-xs font-medium text-text-secondary">
        PAN (80G) {requiredFor80G ? "*" : "(optional)"}
      </label>
      <input
        type="text"
        maxLength={10}
        value={normalized}
        placeholder="ABCDE1234F"
        onChange={(e) => onChange(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())}
        className="w-full rounded border border-border bg-surface px-3 py-2 text-sm font-mono uppercase"
      />
      {message && <p className="text-xs text-red-500">{message}</p>}
    </div>
  );
}