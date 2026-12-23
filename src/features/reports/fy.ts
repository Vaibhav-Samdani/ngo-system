export type ReportRange = {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  fyLabel: string;
};

export function getFinancialYearRange(fyStartYear?: number): ReportRange {
  const now = new Date();
  const defaultStart =
    now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const startYear = fyStartYear ?? defaultStart;
  return {
    fromDate: `${startYear}-04-01`,
    toDate: `${startYear + 1}-03-31`,
    fyLabel: `FY ${startYear}-${String(startYear + 1).slice(-2)}`,
  };
}