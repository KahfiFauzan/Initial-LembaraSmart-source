/**
 * Private Owner analytics: source of truth is actual loan handoff (issued_at),
 * not requests (requested_at). Historical data remains untouched.
 * Calendar periods use Asia/Jakarta (UTC+07:00), no DST.
 */
type Actor = { id: number; role: "owner" | "admin" | "user" };
type Bucket = { key: string; count: number };
type DayRow = { key: string; count: number };
type OwnerOverview = {
  issued_today: number; issued_yesterday: number;
  issued_week: number; issued_prev_week: number;
  issued_month: number; issued_prev_month: number;
  issued_year: number; issued_prev_year: number;
  issued_all_time: number; active_loans: number;
  pending_loans: number; overdue_loans: number;
  avg_loan_days: number | null; avg_actual_days: number | null;
};
const DAY = 86_400_000;
const WIB_OFFSET = 7 * 3_600_000;
const codeDate = (ms: number) => new Date(ms + WIB_OFFSET).toISOString().slice(0, 10);
const dateAt = (y: number, m: number, d: number) => Date.UTC(y, m, d) - WIB_OFFSET;
const weekday = (ms: number) => new Date(ms + WIB_OFFSET).getUTCDay();
const json = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
});
const number = (value: unknown) => Number(value ?? 0);

function rowsToMap(rows: DayRow[]): Map<string, number> {
  return new Map(rows.map(row => [row.key, number(row.count)]));
}
function buckets(start: number, count: number, unit: "day" | "week" | "month" | "year",
  values: Map<string, number>): Bucket[] {
  const items: Bucket[] = [];
  for (let i = 0; i < count; i++) {
    const x = new Date(start + WIB_OFFSET);
    const day = unit === "month" ? dateAt(x.getUTCFullYear(), x.getUTCMonth() + i, 1)
      : unit === "year" ? dateAt(x.getUTCFullYear() + i, 0, 1)
      : start + i * (unit === "week" ? 7 * DAY : DAY);
    const key = codeDate(day).slice(0, unit === "year" ? 4 : unit === "month" ? 7 : 10);
    items.push({ key, count: values.get(key) ?? 0 });
  }
  return items;
}

export async function ownerAnalyticsRoute(
  request: Request, env: Env, actor: Actor
): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/api/owner/analytics") return null;
  if (actor.role !== "owner") return json({
    success: false, message: "Laporan analitik hanya tersedia untuk Owner."
  }, 403);
  if (request.method !== "GET") return json({
    success: false, message: "Metode tidak diizinkan."
  }, 405);

  const now = Date.now();
  const today = new Date(now + WIB_OFFSET);
  const midnight = dateAt(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const yesterday = midnight - DAY;
  const currentWeek = midnight - (weekday(midnight) + 6) % 7 * DAY; // Monday, WIB
  const prevWeek = currentWeek - 7 * DAY;
  const month = dateAt(today.getUTCFullYear(), today.getUTCMonth(), 1);
  const prevMonth = dateAt(today.getUTCFullYear(), today.getUTCMonth() - 1, 1);
  const year = dateAt(today.getUTCFullYear(), 0, 1);
  const prevYear = dateAt(today.getUTCFullYear() - 1, 0, 1);

  // Count issued books; pending requests must never inflate borrowing metrics.
  const overview = await env.DB.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_today,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_yesterday,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_week,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_prev_week,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_month,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_prev_month,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_year,
      COALESCE(SUM(CASE WHEN issued_at >= ? AND issued_at < ? THEN 1 ELSE 0 END),0) issued_prev_year,
      COUNT(issued_at) issued_all_time,
      COALESCE(SUM(CASE WHEN status='active' THEN 1 ELSE 0 END),0) active_loans,
      COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) pending_loans,
      COALESCE(SUM(CASE WHEN status='active' AND due_at < ? THEN 1 ELSE 0 END),0) overdue_loans,
      ROUND(AVG(CASE WHEN issued_at IS NOT NULL THEN duration_days END),1) avg_loan_days,
      ROUND(AVG(CASE WHEN issued_at IS NOT NULL AND returned_at >= issued_at
        THEN (returned_at - issued_at) / 86400000.0 END),1) avg_actual_days
    FROM loan_requests
  `).bind(
    midnight,midnight + DAY,
    yesterday,midnight,
    currentWeek,currentWeek + 7 * DAY,
    prevWeek,currentWeek,
    month,dateAt(today.getUTCFullYear(),today.getUTCMonth() + 1,1),
    prevMonth,month,
    year,dateAt(today.getUTCFullYear() + 1,0,1),
    prevYear,year,now
  ).first<OwnerOverview>();

  // 365 days of real handoff records support selectable 3/7/14/30/60/90-day charts.
  // The existing weekly chart still covers the last eight calendar weeks.
  const oldestWeek = currentWeek - 7 * 7 * DAY;
  const dailyStart = midnight - 364 * DAY;
  const daily = await env.DB.prepare(`
    SELECT strftime('%Y-%m-%d',issued_at/1000,'unixepoch','+7 hours') key,
      COUNT(*) count
    FROM loan_requests WHERE issued_at IS NOT NULL AND issued_at >= ?
    GROUP BY key ORDER BY key
  `).bind(dailyStart).all<DayRow>();
  const monthlyStart = dateAt(today.getUTCFullYear(), today.getUTCMonth() - 23, 1);
  const monthly = await env.DB.prepare(`
    SELECT strftime('%Y-%m',issued_at/1000,'unixepoch','+7 hours') key,
      COUNT(*) count
    FROM loan_requests WHERE issued_at IS NOT NULL AND issued_at >= ?
    GROUP BY key ORDER BY key
  `).bind(monthlyStart).all<DayRow>();
  const yearlyStart = dateAt(today.getUTCFullYear() - 4, 0, 1);
  const yearly = await env.DB.prepare(`
    SELECT strftime('%Y',issued_at/1000,'unixepoch','+7 hours') key,
      COUNT(*) count
    FROM loan_requests WHERE issued_at IS NOT NULL AND issued_at >= ?
    GROUP BY key ORDER BY key
  `).bind(yearlyStart).all<DayRow>();

  const dayCounts = rowsToMap(daily.results);
  const weekCounts = new Map<string, number>();
  for (const [key, count] of dayCounts) {
    const [y,m,d] = key.split("-").map(Number);
    const point = dateAt(y,m - 1,d);
    const monday = point - (weekday(point) + 6) % 7 * DAY;
    const w = codeDate(monday);
    weekCounts.set(w,(weekCounts.get(w) ?? 0) + count);
  }

  const topBooks = await env.DB.prepare(`
    SELECT b.id,b.title,b.author,COUNT(l.id) borrow_count,
      ROUND(AVG(l.duration_days),1) avg_requested_days,
      ROUND(AVG(CASE WHEN l.returned_at >= l.issued_at
        THEN (l.returned_at - l.issued_at) / 86400000.0 END),1) avg_actual_days
    FROM loan_requests l JOIN books b ON b.id=l.book_id
    WHERE l.issued_at IS NOT NULL
    GROUP BY b.id ORDER BY borrow_count DESC,b.title COLLATE NOCASE ASC
    LIMIT 10
  `).all();
  const latestBooks = await env.DB.prepare(`
    SELECT id,title,author,isbn,category,stock,created_at
    FROM books ORDER BY datetime(created_at) DESC,id DESC LIMIT 8
  `).all();

  return json({
    success: true,
    data: {
      timezone: "Asia/Jakarta",
      overview: overview ?? {},
      trends: {
        daily: buckets(dailyStart,365,"day",dayCounts),
        weekly: buckets(oldestWeek,8,"week",weekCounts),
        monthly: buckets(monthlyStart,24,"month",rowsToMap(monthly.results)),
        yearly: buckets(yearlyStart,5,"year",rowsToMap(yearly.results)),
      },
      top_books: topBooks.results,
      latest_books: latestBooks.results,
    }
  });
}
