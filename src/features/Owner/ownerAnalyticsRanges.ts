/** Chart ranges are reporting windows, NOT maximum borrowing durations. */
export type Period = "daily" | "weekly" | "monthly" | "yearly";
export type Bucket = { key: string; count: number };
export type ReportWindow =
  | "d3" | "d7" | "d14" | "d30" | "d60" | "d90"
  | "m6" | "m12" | "m24" | "y5";
export type ReportMode = {
  key: ReportWindow;
  label: string;
  description: string;
};
export const REPORT_MODES: ReportMode[] = [
  { key: "d3", label: "3 hari", description: "3 hari terakhir • per hari" },
  { key: "d7", label: "7 hari", description: "7 hari terakhir • per hari" },
  { key: "d14", label: "14 hari", description: "14 hari terakhir • per hari" },
  { key: "d30", label: "1 bulan", description: "30 hari terakhir • per 7 hari" },
  { key: "d60", label: "2 bulan", description: "60 hari terakhir • per 7 hari" },
  { key: "d90", label: "3 bulan", description: "90 hari terakhir • per 7 hari" },
  { key: "m6", label: "6 bulan", description: "6 bulan kalender terakhir • per bulan" },
  { key: "m12", label: "12 bulan", description: "12 bulan kalender terakhir • per bulan" },
  { key: "m24", label: "24 bulan", description: "24 bulan kalender terakhir • per bulan" },
  { key: "y5", label: "5 tahun", description: "5 tahun kalender terakhir • per tahun" },
];

/** Group genuine daily handoffs in rolling 7-day chunks. No fabricated activity. */
function weeklyChunks(daily: Bucket[], count: number): Bucket[] {
  const values = daily.slice(-count);
  const groups: Bucket[] = [];
  for (let i = 0; i < values.length; i += 7) {
    const chunk = values.slice(i, i + 7);
    if (chunk.length) {
      groups.push({
        key: chunk[0].key,
        count: chunk.reduce((sum, point) => sum + point.count, 0),
      });
    }
  }
  return groups;
}

export function selectReportWindow(
  trends: Record<Period, Bucket[]>,
  window: ReportWindow,
): { mode: Period; buckets: Bucket[]; total: number } {
  let mode: Period = "daily";
  let buckets: Bucket[];
  switch (window) {
    case "d3": buckets = trends.daily.slice(-3); break;
    case "d7": buckets = trends.daily.slice(-7); break;
    case "d14": buckets = trends.daily.slice(-14); break;
    case "d30": mode = "weekly"; buckets = weeklyChunks(trends.daily, 30); break;
    case "d60": mode = "weekly"; buckets = weeklyChunks(trends.daily, 60); break;
    case "d90": mode = "weekly"; buckets = weeklyChunks(trends.daily, 90); break;
    case "m6": mode = "monthly"; buckets = trends.monthly.slice(-6); break;
    case "m12": mode = "monthly"; buckets = trends.monthly.slice(-12); break;
    case "m24": mode = "monthly"; buckets = trends.monthly.slice(-24); break;
    case "y5": mode = "yearly"; buckets = trends.yearly.slice(-5); break;
  }
  return {
    mode,
    buckets,
    total: buckets.reduce((sum, point) => sum + point.count, 0),
  };
}
