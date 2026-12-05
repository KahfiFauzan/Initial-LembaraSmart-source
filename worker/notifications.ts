/** Member notifications and due-date reminders for LembaraSmart. */
import { emailProviderReady, sendProviderEmail } from "./email-provider";
import {LOCAL_BORROW_TEST_MS} from "./local-two-minute-borrow";
type Member = { id: number };
type ReminderEnv = Env & {
  APP_BASE_URL?: string;
};
type DueLoan = {
  id: number;
  user_id: number;
  duration_days: number;
  issued_at: number | null;
  due_at: number;
  title: string;
  email: string;
  display_name: string;
};
const DAY = 86_400_000;
const WIB_OFFSET = 7 * 60 * 60 * 1000;
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Eligible reminder stages. Each stage is sent once per loan, never hourly. */
export type ReminderStage = "H3" | "H1" | "H6";
export function reminderLeadDays(duration: number): number {
  return duration >= 5 ? 3 : 1;
}

export function daysUntilWibDate(now: number, dueAt: number): number {
  return Math.floor((dueAt + WIB_OFFSET) / DAY) - Math.floor((now + WIB_OFFSET) / DAY);
}

/**
 * 5-7 day loans: H-3 followed by H-1. 2-4 days: H-1 only.
 * One-day loans: six hours before the precise deadline.
 * A stage is only eligible in its own window; no late H-3 at H-1.
 */
export function reminderStage(now: number, dueAt: number, duration: number): ReminderStage | null {
  if (duration < 1 || duration > 7 || dueAt <= now) return null;
  const remaining = dueAt - now;
  if (duration === 1) return remaining <= 6 * 60 * 60_000 ? "H6" : null;
  if (remaining <= DAY) return "H1";
  if (duration >= 5 && remaining <= 3 * DAY) return "H3";
  return null;
}

export function shouldRemind(now: number, dueAt: number, duration: number): boolean {
  return reminderStage(now, dueAt, duration) !== null;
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
  stage: ReminderStage,
  checkoutOrigin?: string,
): Promise<boolean> {
  if (!emailProviderReady(env)) return false;
  const origin = appUrl(env, checkoutOrigin);
  const lead = stage === "H3" ? "3 hari (H-3)"
    : stage === "H1" ? "1 hari (H-1)" : "6 jam";
  const appLine = origin ? `\n\nBuka LembaraSmart: ${origin}` : "";
  return sendProviderEmail(env, {
    to: loan.email,
    subject: `LembaraSmart - ${lead} menuju batas pengembalian`,
    text: `Halo ${loan.display_name},\n\nBuku "${loan.title}" perlu dikembalikan pada ${dateInWib(loan.due_at)} WIB. Sisa waktu: ${lead}. Silakan kembalikan buku tepat waktu.${appLine}\n\nPesan otomatis LembaraSmart.`,
  });
}

/** Each Cron run checks eligibility; one H-3 and one H-1 may be sent for
 * longer loans. Failed emails may retry inside the same stage window.
 */
export async function runDueReminders(
  env: ReminderEnv,
  now = Date.now(),
  onlyLoanId?: number,
  checkoutOrigin?: string,
): Promise<void> {
  const candidates = env.DB.prepare(`
    SELECT l.id, l.user_id, l.duration_days, l.issued_at, l.due_at,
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
    if (loan.due_at <= now) {
      await addNotification(env.DB, loan.user_id, loan.id, "loan-overdue",
        "Pengembalian melewati tenggat",
        `Buku ${loan.title} melewati batas pengembalian. Silakan hubungi petugas perpustakaan.`, now);
      continue;
    }
    // A two-minute LOCAL TEST loan does not have a real H-1 or H-6 window.
    // Keep the genuine overdue notification above, but skip early reminders.
    if(loan.duration_days===1&&loan.issued_at!==null&&
      loan.due_at-loan.issued_at===LOCAL_BORROW_TEST_MS)continue;
    const stage = reminderStage(now, loan.due_at, loan.duration_days);
    if (!stage) continue;

    // Composite primary key (loan_id, stage): H-3 never consumes the H-1 slot.
    await env.DB.prepare(`
      INSERT OR IGNORE INTO loan_reminder_steps (loan_id, stage, created_at)
      VALUES (?, ?, ?)
    `).bind(loan.id, stage, now).run();
    const label = stage === "H6" ? "6 jam lagi" : stage === "H3" ? "H-3" : "H-1";
    await addNotification(env.DB, loan.user_id, loan.id,
      "loan-reminder-" + stage.toLowerCase(),
      "Pengingat pengembalian: " + label,
      `Buku ${loan.title} perlu dikembalikan pada ${dateInWib(loan.due_at)} WIB.`, now);

    if (!emailProviderReady(env)) continue;
    // Atomic claim and 1-hour retry limit: concurrent Crons cannot send twice.
    const claim = await env.DB.prepare(`
      UPDATE loan_reminder_steps
      SET email_attempted_at=?, email_attempts=email_attempts+1
      WHERE loan_id=? AND stage=? AND email_sent_at IS NULL
        AND (email_attempted_at IS NULL OR email_attempted_at < ?)
        AND EXISTS(SELECT 1 FROM loan_requests
                   WHERE id=? AND status='active' AND due_at>?)
    `).bind(now, loan.id, stage, now - 60 * 60_000, loan.id, now).run();
    if (!claim.meta.changes) continue;

    if (await sendReminderEmail(env, loan, stage, checkoutOrigin)) {
      await env.DB.prepare(`
        UPDATE loan_reminder_steps SET email_sent_at=?
        WHERE loan_id=? AND stage=? AND email_sent_at IS NULL
          AND email_attempted_at=?
      `).bind(Date.now(), loan.id, stage, now).run();
    }
  }
}
