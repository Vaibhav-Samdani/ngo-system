export const EXPENSE_MAKER_CHECKER_THRESHOLD = 25000; // INR

export function validateCheckerReason(params: {
  amount: number;
  reason?: string | null;
}): { ok: boolean; error?: string } {
  if (
    params.amount >= EXPENSE_MAKER_CHECKER_THRESHOLD &&
    !params.reason?.trim()
  ) {
    return {
      ok: false,
      error: `Entries of ₹${EXPENSE_MAKER_CHECKER_THRESHOLD.toLocaleString("en-IN")} or more require an approval/reversal note.`,
    };
  }
  return { ok: true };
}