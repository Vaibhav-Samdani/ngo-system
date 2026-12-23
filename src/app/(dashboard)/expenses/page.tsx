import { getExpensesSnapshot } from "@/features/expenses/actions";
import { ExpensesClient } from "@/features/expenses/expenses-client";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const data = await getExpensesSnapshot();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Expenses</h1>
        <p className="text-sm text-text-secondary">
          Record operational and program expenses with automatic double-entry
          ledger posting and reversal-based cancellations.
        </p>
      </div>

      <ExpensesClient
        expenses={data.expenses}
        funds={data.funds}
        expenseAccounts={data.expenseAccounts}
        summary={data.summary}
      />
    </div>
  );
}