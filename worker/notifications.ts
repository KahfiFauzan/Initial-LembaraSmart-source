/** Member notifications and due-date reminders for LembaraSmart. */
import { emailProviderReady, sendProviderEmail } from "./email-provider";
type Member = { id: number };
type ReminderEnv = Env & {
  APP_BASE_URL?: string;
};
type DueLoan = {
  id: number;
  user_id: number;
  duration_days: number;
  due_at: number;
  title: string;
  email: string;
  display_name: string;
};
const DAY = 86_400_000;
const WIB_OFFSET = 7 * 60 * 60 * 1000;
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** A single reminder when the due time approaches; each loan has one reminder record. */
export function reminderLeadDays(_duration: number): number {
  return 1;
}

export function daysUntilWibDate(now: number, dueAt: number): number {
  return Math.floor((dueAt + WIB_OFFSET) / DAY) - Math.floor((now + WIB_OFFSET) / DAY);
}

/**
 * The hourly scheduler only checks eligibility; it does NOT send hourly emails.
 * 2-7 day loans: first check within 24 hours of the exact deadline (H-1).
 * One-day loans: first check within 6 hours of the exact deadline.
 * All reminders are unique per loan, with retry only after a failed send.
 */
export function shouldRemind(now: number, dueAt: number, duration: number): boolean {
  if (dueAt <= now || duration < 1 || duration > 7) return false;
  const remainingMs = dueAt - now;
  const leadMs = duration === 1 ? 6 * 60 * 60_000 : DAY;
  return remainingMs <= leadMs;
}

export async function addNotification(
  db: D1Database,
  userId: number,
  loanId: number | null,
  kind: string,
  title: string,
  body: string,
  createdAt = Date.now(),
): Promise<void> {
  await db.prepare(`
    INSERT OR IGNORE INTO user_notifications
      (user_id, loan_id, kind, title, body, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(userId, loanId, kind, title, body, createdAt).run();
}

/**
 * Populate notices for staff accounts activated after a member already filed
 * pending loans. SQL authorization ensures demo/unverified users never receive
 * staff messages. Safe to repeat; per-recipient uniqueness prevents duplicates.
 */
export async function backfillPendingStaffNotifications(
  db: D1Database,
  staffUserId: number,
): Promise<void> {
  const eligible = await db.prepare(`SELECT u.id FROM users u
    LEFT JOIN owner_accounts oa ON oa.user_id=u.id
    WHERE u.id=? AND u.must_complete_setup=0
      AND (oa.user_id IS NOT NULL OR u.role='admin')
      AND lower(u.email) NOT IN ('owner@example.com','admin@example.com','rexxazstore@example.com')`)
    .bind(staffUserId).first<{id:number}>();
  if (!eligible) return;
  await db.prepare(`INSERT OR IGNORE INTO user_notifications
      (user_id,loan_id,kind,title,body,created_at)
    SELECT ?,l.id,'staff-loan-request','Pengajuan peminjaman baru',
      borrower.display_name || ' mengajukan "' || book.title || '" selama ' ||
      l.duration_days || ' hari. Periksa menu Sirkulasi.',
      ?
    FROM loan_requests l
    JOIN users borrower ON borrower.id=l.user_id
    JOIN books book ON book.id=l.book_id
    WHERE l.status='pending' AND l.user_id<>?
    ORDER BY l.requested_at DESC LIMIT 150`)
    .bind(staffUserId,Date.now(),staffUserId).run();
}

export async function notificationsRoute(
  request: Request,
  db: D1Database,
  member: Member,
  url: URL,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/notifications")) return null;

  if (request.method === "GET" && url.pathname === "/api/notifications") {
    const list = await db.prepare(`
      SELECT id, loan_id, kind, title, body, created_at, read_at
      FROM user_notifications
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC LIMIT 50
    `).bind(member.id).all();
    const count = await db.prepare(`
      SELECT COUNT(*) AS count FROM user_notifications
      WHERE user_id = ? AND read_at IS NULL
    `).bind(member.id).first<{ count: number }>();
    return json({ success: true, data: list.results, unread: count?.count ?? 0 });
  }

  if (request.method === "PATCH" && url.pathname === "/api/notifications/read-all") {
    await db.prepare(`
      UPDATE user_notifications SET read_at = ?
      WHERE user_id = ? AND read_at IS NULL
    `).bind(Date.now(), member.id).run();
    return json({ success: true, message: "Semua notifikasi ditandai dibaca." });
  }

  const match = url.pathname.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (request.method === "PATCH" && match) {
    const notificationId = Number(match[1]);
    await db.prepare(`
      UPDATE user_notifications SET read_at = ?
      WHERE id = ? AND user_id = ? AND read_at IS NULL
    `).bind(Date.now(), notificationId, member.id).run();
    return json({ success: true });
  }

  return json({ success: false, message: "Endpoint notifikasi tidak ditemukan." }, 404);
}

function dateInWib(timestamp: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

function appUrl(env: ReminderEnv, checkoutOrigin?: string): string | null {
  const source = env.APP_BASE_URL || checkoutOrigin;
  if (!source) return null;
  try {
    const url = new URL(source);
    if (url.protocol !== "https:" && url.hostname !== "localhost") return null;
    return url.origin;
  } catch {
    return null;
  }
}

async function sendReminderEmail(
  env: ReminderEnv,
  loan: DueLoan,
  _leadDays: number,
  checkoutOrigin?: string,
): Promise<boolean> {
  if (!emailProviderReady(env)) return false;
  const origin = appUrl(env, checkoutOrigin);
  const days = loan.duration_days === 1 ? "6 jam" : "1 hari (H-1)";
  const appLine = origin ? `\n\nBuka LembaraSmart: ${origin}` : "";
  return sendProviderEmail(env, {
    to: loan.email,
    subject: `LembaraSmart - ${days} menuju batas pengembalian`,
    text: `Halo ${loan.display_name},\n\nBuku "${loan.title}" perlu dikembalikan pada ${dateInWib(loan.due_at)} WIB. Sisa waktu: ${days}. Silakan kembalikan buku tepat waktu.${appLine}\n\nPesan otomatis LembaraSmart.`,
  });
}

/** Schedule one near-deadline reminder per active loan. Failed email attempts are retried. */
export async function runDueReminders(
  env: ReminderEnv,
  now = Date.now(),
  onlyLoanId?: number,
  checkoutOrigin?: string,
): Promise<void> {
  const candidates = await env.DB.prepare(`
    SELECT l.id, l.user_id, l.duration_days, l.due_at,
      b.title, u.email, u.display_name
    FROM loan_requests l
    JOIN books b ON b.id = l.book_id
    JOIN users u ON u.id = l.user_id
    WHERE l.status = 'active' AND l.due_at IS NOT NULL
      ${onlyLoanId ? "AND l.id = ?" : ""}
    ORDER BY l.due_at ASC LIMIT 400
  `);
  const result = await (onlyLoanId ? candidates.bind(onlyLoanId) : candidates).all<DueLoan>();

  for (const loan of result.results) {
    const threshold = reminderLeadDays(loan.duration_days);

    if (loan.due_at <= now) {
      await addNotification(env.DB, loan.user_id, loan.id, "loan-overdue",
        "Pengembalian melewati tenggat",
        `Buku ${loan.title} melewati batas pengembalian. Silakan hubungi petugas perpustakaan.`, now);
      continue;
    }
    if (!shouldRemind(now, loan.due_at, loan.duration_days)) continue;

    await env.DB.prepare(`
      INSERT OR IGNORE INTO loan_reminders (loan_id, reminder_days, created_at)
      VALUES (?, ?, ?)
    `).bind(loan.id, threshold, now).run();
    await addNotification(env.DB, loan.user_id, loan.id, "loan-reminder",
      loan.duration_days === 1 ? "Pengingat pengembalian: 6 jam lagi" : "Pengingat pengembalian: H-1",
      `Buku ${loan.title} perlu dikembalikan pada ${dateInWib(loan.due_at)} WIB.`, now);

    // Atomic claim: avoid two workers sending the same email simultaneously.
    if (!emailProviderReady(env)) continue;
    const claim = await env.DB.prepare(`
      UPDATE loan_reminders
      SET email_attempted_at = ?, email_attempts = email_attempts + 1
      WHERE loan_id = ? AND email_sent_at IS NULL
        AND (email_attempted_at IS NULL OR email_attempted_at < ?)
    `).bind(now, loan.id, now - 60 * 60_000).run();
    if (!claim.meta.changes) continue;

    if (await sendReminderEmail(env, loan, threshold, checkoutOrigin)) {
      await env.DB.prepare(`
        UPDATE loan_reminders SET email_sent_at = ? WHERE loan_id = ?
      `).bind(Date.now(), loan.id).run();
    }
  }
}
