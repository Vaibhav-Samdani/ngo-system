import { getChartOfAccounts } from "@/features/accounts/actions";
import { AccountsClient } from "@/features/accounts/accounts-client";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const data = await getChartOfAccounts();
  return (
    <AccountsClient
      initialCategories={data.categories}
      initialAccounts={data.accounts}
    />
  );
}