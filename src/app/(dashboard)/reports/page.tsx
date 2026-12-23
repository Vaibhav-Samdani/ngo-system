import { getFinancialReportsData } from "@/features/reports/actions";
import { getFinancialYearRange } from "@/features/reports/fy";
import { ReportsClient } from "@/features/reports/reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const fy = getFinancialYearRange();
  const initialData = await getFinancialReportsData({
    fromDate: fy.fromDate,
    toDate: fy.toDate,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Financial Reports</h1>
        <p className="text-sm text-text-secondary">
          Receipts & Payments, Income & Expenditure, Balance Sheet, Trial Balance, Fund-wise, and Donor-wise reports.
        </p>
      </div>

      <ReportsClient
        initialData={initialData}
        initialFrom={fy.fromDate}
        initialTo={fy.toDate}
      />
    </div>
  );
}