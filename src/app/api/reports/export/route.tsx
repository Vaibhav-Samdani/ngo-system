import { NextRequest, NextResponse } from "next/server";
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { getFinancialReportsData } from "@/features/reports/actions";
import { getFinancialYearRange } from "@/features/reports/fy";
const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 10, fontFamily: "Helvetica" },
  title: { fontSize: 16, fontWeight: "bold", marginBottom: 4 },
  sub: { fontSize: 10, color: "#555", marginBottom: 16 },
  section: { fontSize: 12, fontWeight: "bold", marginTop: 12, marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: "#ddd" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, marginTop: 4, fontWeight: "bold" },
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const def = getFinancialYearRange();
  const fromDate = searchParams.get("from") || def.fromDate;
  const toDate = searchParams.get("to") || def.toDate;

  const data = await getFinancialReportsData({ fromDate, toDate });
  const fmt = (n: number) => `INR ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const pdfBuffer = await renderToBuffer(
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>NGO Financial Reports</Text>
        <Text style={styles.sub}>Period: {fromDate} to {toDate}</Text>

        <Text style={styles.section}>Income & Expenditure Summary</Text>
        <View style={styles.row}><Text>Total Income</Text><Text>{fmt(data.incomeAndExpenditure.totalIncome)}</Text></View>
        <View style={styles.row}><Text>Total Expenditure</Text><Text>{fmt(data.incomeAndExpenditure.totalExpenditure)}</Text></View>
        <View style={styles.totalRow}><Text>Surplus / (Deficit)</Text><Text>{fmt(data.incomeAndExpenditure.surplusOrDeficit)}</Text></View>

        <Text style={styles.section}>Receipts & Payments Summary</Text>
        <View style={styles.row}><Text>Total Receipts</Text><Text>{fmt(data.receiptsAndPayments.totalReceipts)}</Text></View>
        <View style={styles.row}><Text>Total Payments</Text><Text>{fmt(data.receiptsAndPayments.totalPayments)}</Text></View>

        <Text style={styles.section}>Balance Sheet Summary</Text>
        <View style={styles.row}><Text>Total Assets</Text><Text>{fmt(data.balanceSheet.totalAssets)}</Text></View>
        <View style={styles.totalRow}><Text>Total Liabilities & Funds</Text><Text>{fmt(data.balanceSheet.totalLiabilitiesAndFunds)}</Text></View>
      </Page>
    </Document>
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="ngo-reports-${fromDate}-to-${toDate}.pdf"`,
    },
  });
}