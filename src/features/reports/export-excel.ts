import ExcelJS from "exceljs";
import type { getFinancialReportsData } from "./actions";

type ReportsPayload = Awaited<ReturnType<typeof getFinancialReportsData>>;

export async function downloadReportsExcel(params: {
  fromDate: string;
  toDate: string;
  data: ReportsPayload;
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "NGO Accounting System";

  // Sheet 1: Income & Expenditure
  const ieSheet = wb.addWorksheet("Income & Expenditure");
  ieSheet.addRow(["Income & Expenditure", `${params.fromDate} to ${params.toDate}`]);
  ieSheet.addRow(["Account Code", "Account Name", "Type", "Amount (INR)"]);
  for (const r of params.data.incomeAndExpenditure.incomeRows) {
    ieSheet.addRow([r.code, r.name, "INCOME", r.amount]);
  }
  for (const r of params.data.incomeAndExpenditure.expenseRows) {
    ieSheet.addRow([r.code, r.name, "EXPENSE", r.amount]);
  }
  ieSheet.addRow([
    "",
    "Surplus / (Deficit)",
    "",
    params.data.incomeAndExpenditure.surplusOrDeficit,
  ]);

  // Sheet 2: Balance Sheet
  const bsSheet = wb.addWorksheet("Balance Sheet");
  bsSheet.addRow(["Balance Sheet as of", params.toDate]);
  bsSheet.addRow(["Section", "Code", "Account", "Balance (INR)"]);
  for (const r of params.data.balanceSheet.assets) {
    bsSheet.addRow(["Asset", r.code, r.name, r.balance]);
  }
  for (const r of params.data.balanceSheet.liabilities) {
    bsSheet.addRow(["Liability", r.code, r.name, r.balance]);
  }
  for (const r of params.data.balanceSheet.equity) {
    bsSheet.addRow(["Fund / Equity", r.code, r.name, r.balance]);
  }

  // Sheet 3: Trial Balance
  const tbSheet = wb.addWorksheet("Trial Balance");
  tbSheet.addRow(["Code", "Account", "Type", "Debit (INR)", "Credit (INR)"]);
  for (const r of params.data.trialBalance) {
    tbSheet.addRow([r.code, r.name, r.type, r.debit, r.credit]);
  }

  // Sheet 4: Fund-wise Report
  const fundSheet = wb.addWorksheet("Fund Report");
  fundSheet.addRow(["Code", "Fund Name", "Restricted", "Income", "Expense", "Net"]);
  for (const r of params.data.fundReport) {
    fundSheet.addRow([r.code, r.name, r.isRestricted ? "Yes" : "No", r.income, r.expense, r.net]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ngo-financial-reports-${params.fromDate}-to-${params.toDate}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}