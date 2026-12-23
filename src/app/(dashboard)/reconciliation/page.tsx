import { getReconciliationSnapshot } from "@/features/reconciliation/actions";
import { ReconciliationClient } from "@/features/reconciliation/reconciliation-client";

export const dynamic = "force-dynamic";

export default async function ReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<{ bankAccountId?: string }>;
}) {
  const params = await searchParams;
  const data = await getReconciliationSnapshot(params.bankAccountId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Bank Reconciliation</h1>
        <p className="text-sm text-text-secondary">
          Manage bank accounts, import CSV/XLSX statements, and manually match transactions against posted ledger entries.
        </p>
      </div>

      <ReconciliationClient
        bankAccounts={data.bankAccounts}
        assetAccounts={data.assetAccounts}
        activeAccountId={data.activeAccountId}
        summary={data.summary}
        bankTransactions={data.bankTransactions}
        candidateLedgerLines={data.candidateLedgerLines}
      />
    </div>
  );
}