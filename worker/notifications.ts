/** Member notifications and due-date reminders for LembaraSmart. */
type Member = { id: number };
type ReminderEnv = Env & {
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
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

export function reminderLeadDays(duration: number): number {
  return duration >= 5 ? 3 : duration === 4 ? 2 : 1;
}

export function daysUntilWibDate(now: number, dueAt: number): number {
  return Math.floor((dueAt + WIB_OFFSET) / DAY) - Math.floor((now + WIB_OFFSET) / DAY);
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

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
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
  leadDays: number,
  checkoutOrigin?: string,
): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  const origin = appUrl(env, checkoutOrigin);
  const logo = origin
    ? `<img src="${escapeHtml(origin)}/lembarasmart-horizontal.png" alt="LembaraSmart" width="210" style="width:210px;max-width:100%;height:auto;display:block" />`
    : `<strong style="font-family:Georgia,serif;font-size:23px;color:#112D46">LembaraSmart</strong>`;
  const person = escapeHtml(loan.display_name);
  const title = escapeHtml(loan.title);
  const due = escapeHtml(dateInWib(loan.due_at));
  const days = leadDays === 1 ? "1 hari" : `${leadDays} hari`;
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F6F3EB;font-family:Arial,sans-serif;color:#112D46;padding:26px 12px">
    <div style="max-width:550px;margin:auto;background:white;border:1px solid #DCE4E6;padding:30px">
      ${logo}
      <div style="border-top:1px solid #DCE4E6;margin-top:24px;padding-top:22px">
        <p style="letter-spacing:2px;text-transform:uppercase;font-size:11px;color:#3B779A">Pengingat pengembalian</p>
        <h1 style="font:normal 30px Georgia,serif;margin:12px 0">Halo, ${person}.</h1>
        <p style="font-size:15px;line-height:1.7">Buku <strong>${title}</strong> akan memasuki batas pengembalian dalam <strong>${days}</strong>.</p>
        <p style="background:#F1F6F7;padding:15px;border-left:3px solid #3B779A;font-size:14px"><strong>Tenggat:</strong> ${due} WIB</p>
        <p style="font-size:14px;line-height:1.7">Silakan kembalikan ke petugas perpustakaan tepat waktu. Kamu juga bisa melihat status peminjaman melalui aplikasi.</p>
        ${origin ? `<p><a href="${escapeHtml(origin)}" style="color:#275F80;text-decoration:underline">Buka LembaraSmart</a></p>` : ""}
      </div>
      <p style="font-size:11px;line-height:1.6;color:#8093A3;margin-top:32px">Pesan otomatis LembaraSmart. Jangan membalas email ini.</p>
    </div></body></html>`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [loan.email],
        subject: `LembaraSmart — ${days} menuju batas pengembalian`,
        html,
        text: `Halo ${loan.display_name}, buku "${loan.title}" perlu dikembalikan pada ${dateInWib(loan.due_at)} WIB. Sisa waktu pengembalian: ${days}.`,
      }),
    });
    if (!response.ok) console.error("Email pengingat gagal dikirim; HTTP", response.status);
    return response.ok;
  } catch {
    console.error("Layanan email pengingat tidak dapat dihubungi.");
    return false;
  }
}

/** Schedule a single H-1/H-2/H-3 reminder per active loan. Failed email attempts are retried. */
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
    const daysRemaining = daysUntilWibDate(now, loan.due_at);
    const threshold = reminderLeadDays(loan.duration_days);

    if (loan.due_at <= now) {
      await addNotification(env.DB, loan.user_id, loan.id, "loan-overdue",
        "Pengembalian melewati tenggat",
        `Buku ${loan.title} melewati batas pengembalian. Silakan hubungi petugas perpustakaan.`, now);
      continue;
    }
    if (daysRemaining > threshold) continue;

    await env.DB.prepare(`
      INSERT OR IGNORE INTO loan_reminders (loan_id, reminder_days, created_at)
      VALUES (?, ?, ?)
    `).bind(loan.id, threshold, now).run();
    await addNotification(env.DB, loan.user_id, loan.id, "loan-reminder",
      `Pengingat pengembalian: H-${threshold}`,
      `Buku ${loan.title} perlu dikembalikan pada ${dateInWib(loan.due_at)} WIB.`, now);

    // Atomic claim: avoid two workers sending the same email simultaneously.
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) continue;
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
