import Papa from "papaparse";
import ExcelJS from "exceljs";

export type ParsedStatementRow = {
  transactionDate: string;
  description: string;
  referenceNumber?: string;
  debit: number | null;
  credit: number | null;
};

function parseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/[₹,\s]/g, "").trim();
  if (!cleaned || cleaned === "-") return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function normalizeRowsFromObjects(
  records: Array<Record<string, unknown>>
): ParsedStatementRow[] {
  const out: ParsedStatementRow[] = [];

  for (const rec of records) {
    const lowerMap = new Map<string, unknown>();
    for (const [k, v] of Object.entries(rec)) {
      lowerMap.set(k.trim().toLowerCase(), v);
    }

    const rawDate =
      lowerMap.get("date") ??
      lowerMap.get("txn date") ??
      lowerMap.get("transaction date") ??
      lowerMap.get("value date");
    const description = String(
      lowerMap.get("description") ??
        lowerMap.get("narration") ??
        lowerMap.get("particulars") ??
        ""
    ).trim();
    const ref = String(
      lowerMap.get("reference") ??
        lowerMap.get("ref") ??
        lowerMap.get("chq/ref no") ??
        lowerMap.get("reference number") ??
        ""
    ).trim();

    const debit = parseAmount(
      lowerMap.get("debit") ??
        lowerMap.get("withdrawal") ??
        lowerMap.get("dr")
    );
    const credit = parseAmount(
      lowerMap.get("credit") ??
        lowerMap.get("deposit") ??
        lowerMap.get("cr")
    );

    if (!rawDate || !description || (debit === null && credit === null)) {
      continue;
    }

    const parsedDate = new Date(String(rawDate));
    if (Number.isNaN(parsedDate.getTime())) continue;

    out.push({
      transactionDate: parsedDate.toISOString(),
      description,
      referenceNumber: ref || undefined,
      debit,
      credit,
    });
  }

  return out;
}

export async function parseStatementFile(file: File): Promise<ParsedStatementRow[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();

  if (ext === "csv") {
    const text = await file.text();
    const result = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
    });
    return normalizeRowsFromObjects(result.data);
  }

  if (ext === "xlsx" || ext === "xls") {
    const buf = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buf);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const headers: string[] = [];
    const records: Array<Record<string, unknown>> = [];

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell, colNumber) => {
          headers[colNumber] = String(cell.value ?? "").trim();
        });
        return;
      }
      const record: Record<string, unknown> = {};
      row.eachCell((cell, colNumber) => {
        const key = headers[colNumber];
        if (key) {
          const val =
            typeof cell.value === "object" && cell.value !== null && "text" in cell.value
              ? (cell.value as { text: string }).text
              : cell.value;
          record[key] = val;
        }
      });
      records.push(record);
    });

    return normalizeRowsFromObjects(records);
  }

  throw new Error("Unsupported file format. Upload a .csv or .xlsx statement.");
}