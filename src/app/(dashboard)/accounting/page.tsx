import { getAccountingSnapshot } from "@/features/accounting/actions";
import { AccountingClient } from "@/features/accounting/accounting-client";

export const dynamic = "force-dynamic";

export default async function AccountingPage() {
  const data = await getAccountingSnapshot();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Accounting</h1>
        <p className="text-sm text-text-secondary">
          Double-entry Chart of Accounts, Journal Register, General Ledger, Trial Balance, and Fund Balances.
        </p>
      </div>

      <AccountingClient
        categories={data.categories}
        accounts={data.accounts}
        funds={data.funds}
        entries={data.entries}
      />
    </div>
  );
}