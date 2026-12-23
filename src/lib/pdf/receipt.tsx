import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { format } from "date-fns";

// Colors lifted from the Phase 1 "Clarity Enterprise" direction so receipts
// feel like the same product as the app, not a generic invoice template.
const COLORS = {
  primary: "#1A5F7A",
  text: "#1E2A32",
  muted: "#5B6B76",
  border: "#E2E8EC",
};

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, color: COLORS.text, fontFamily: "Helvetica" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 24 },
  orgName: { fontSize: 16, fontWeight: 700, color: COLORS.primary },
  orgMeta: { fontSize: 8, color: COLORS.muted, marginTop: 2 },
  receiptTitle: { fontSize: 14, fontWeight: 700, textAlign: "right" },
  receiptMeta: { fontSize: 9, color: COLORS.muted, textAlign: "right", marginTop: 2 },
  divider: { borderBottomWidth: 1, borderBottomColor: COLORS.border, marginVertical: 16 },
  row: { flexDirection: "row", marginBottom: 6 },
  label: { width: 140, color: COLORS.muted },
  value: { flex: 1, fontWeight: 700 },
  amountBox: {
    marginTop: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  amountLabel: { fontSize: 11, color: COLORS.muted },
  amountValue: { fontSize: 18, fontWeight: 700, color: COLORS.primary },
  footer: { marginTop: 40, fontSize: 8, color: COLORS.muted, lineHeight: 1.5 },
});

export type ReceiptData = {
  orgName: string;
  orgAddress?: string;
  orgTaxRegistrationNote?: string; // e.g. "80G Registration No. XXXX — donations are tax-deductible under Indian law"
  receiptNumber: string;
  donationDate: Date;
  donorName: string;
  donorAddress?: string;
  donorPanOrTaxId?: string;
  fundName: string;
  mode: string;
  amount: number;
  currency?: string;
};

function ReceiptDocument(data: ReceiptData) {
  const currency = data.currency ?? "INR";
  const formattedAmount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(data.amount);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.orgName}>{data.orgName}</Text>
            {data.orgAddress ? <Text style={styles.orgMeta}>{data.orgAddress}</Text> : null}
          </View>
          <View>
            <Text style={styles.receiptTitle}>DONATION RECEIPT</Text>
            <Text style={styles.receiptMeta}>No. {data.receiptNumber}</Text>
            <Text style={styles.receiptMeta}>{format(data.donationDate, "dd MMM yyyy")}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.row}>
          <Text style={styles.label}>Received from</Text>
          <Text style={styles.value}>{data.donorName}</Text>
        </View>
        {data.donorAddress ? (
          <View style={styles.row}>
            <Text style={styles.label}>Address</Text>
            <Text style={styles.value}>{data.donorAddress}</Text>
          </View>
        ) : null}
        {data.donorPanOrTaxId ? (
          <View style={styles.row}>
            <Text style={styles.label}>PAN / Tax ID</Text>
            <Text style={styles.value}>{data.donorPanOrTaxId}</Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text style={styles.label}>Fund</Text>
          <Text style={styles.value}>{data.fundName}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Mode of payment</Text>
          <Text style={styles.value}>{data.mode.replace(/_/g, " ")}</Text>
        </View>

        <View style={styles.amountBox}>
          <Text style={styles.amountLabel}>Amount received</Text>
          <Text style={styles.amountValue}>{formattedAmount}</Text>
        </View>

        <Text style={styles.footer}>
          {data.orgTaxRegistrationNote ??
            "Replace this line with your organization's tax-registration note before issuing receipts in production."}
          {"\n"}This is a system-generated receipt and does not require a signature.
        </Text>
      </Page>
    </Document>
  );
}

export async function generateReceiptPdf(data: ReceiptData): Promise<Buffer> {
  return renderToBuffer(<ReceiptDocument {...data} />);
}
