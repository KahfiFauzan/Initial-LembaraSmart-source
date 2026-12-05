import { emailProviderReady, sendProviderEmail } from "./email-provider";
import { isDemoEmail } from "./local-access";
import {LOCAL_BORROW_TEST_MS} from "./local-two-minute-borrow";

/**
 * Transactional member receipt for a book actually handed over by staff.
 * One durable outbox row per loan; dispatch can be retried by Cron if EmailJS
 * rejects the first attempt. Does not send for pending/approved-only requests.
 */
type MailEnv = Env & { APP_BASE_URL?: string };
type CheckoutLoan = {
  id: number; title: string; copy_code: string | null; duration_days: number;
  issued_at: number; due_at: number; email: string; display_name: string;
};
const RETRY_MS = 60 * 60_000;
const formatWib = (timestamp: number): string => new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", dateStyle: "full", timeStyle: "short"
}).format(new Date(timestamp)) + " WIB";
function appLink(env: MailEnv, checkoutOrigin?: string): string {
  const raw = env.APP_BASE_URL || checkoutOrigin;
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.hostname !== "localhost" &&
        url.hostname !== "127.0.0.1") return "";
    return "\n\nBuka Pinjaman Saya: " + url.origin;
  } catch { return ""; }
}
export async function queueLoanCheckoutEmail(db: D1Database, loanId: number, now = Date.now()): Promise<void> {
  await db.prepare(
    "INSERT OR IGNORE INTO loan_checkout_emails(loan_id,created_at) VALUES(?,?)"
  ).bind(loanId,now).run();
}

export async function sendPendingCheckoutEmails(
  env: MailEnv, now = Date.now(), onlyLoanId?: number, origin?: string
): Promise<void> {
  if (!emailProviderReady(env)) return;
  const query = env.DB.prepare(
    "SELECT e.loan_id AS id,b.title,c.copy_code,l.duration_days,l.issued_at,l.due_at," +
    "u.email,u.display_name FROM loan_checkout_emails e " +
    "JOIN loan_requests l ON l.id=e.loan_id JOIN books b ON b.id=l.book_id " +
    "LEFT JOIN book_copies c ON c.id=l.copy_id " +
    "JOIN users u ON u.id=l.user_id " +
    "WHERE e.email_sent_at IS NULL AND l.status='active' AND l.issued_at IS NOT NULL AND LOWER(u.email) NOT IN ('owner@example.com','admin@example.com','rexxazstore@example.com') " +
    (onlyLoanId ? "AND e.loan_id=? " : "") +
    "ORDER BY e.created_at ASC LIMIT 100"
  );
  const loans = await (onlyLoanId ? query.bind(onlyLoanId) : query).all<CheckoutLoan>();
  for (const loan of loans.results) {
    if (isDemoEmail(loan.email)) continue;
    const claim = await env.DB.prepare(
      "UPDATE loan_checkout_emails " +
      "SET email_attempted_at=?,email_attempts=email_attempts+1 " +
      "WHERE loan_id=? AND email_sent_at IS NULL " +
      "AND (email_attempted_at IS NULL OR email_attempted_at < ?) " +
      "AND EXISTS(SELECT 1 FROM loan_requests WHERE id=? AND status='active')"
    ).bind(now,loan.id,now-RETRY_MS,loan.id).run();
    if (!claim.meta.changes) continue;
    const durationLabel=loan.duration_days===1&&
      loan.due_at-loan.issued_at===LOCAL_BORROW_TEST_MS?
      "2 menit (UJI LOKAL)":loan.duration_days+" hari";
    const sent = await sendProviderEmail(env,{
      to: loan.email,
      subject: "LembaraSmart - Bukti peminjaman buku #" + loan.id,
      text: "Halo " + loan.display_name + ",\n\n" +
        "Buku berikut sudah berhasil diserahkan oleh petugas LembaraSmart.\n\n" +
        "Judul: " + loan.title + "\n" +
        "Nomor transaksi: #" + loan.id + "\n" +
        "Kode eksemplar: " + (loan.copy_code || "-") + "\n" +
        "Tanggal pinjam: " + formatWib(loan.issued_at) + "\n" +
        "Lama pinjam: " + durationLabel + "\n" +
        "Batas pengembalian: " + formatWib(loan.due_at) +
        "\n\nSimpan informasi ini sebagai bukti peminjaman. Kembalikan buku melalui petugas sebelum jatuh tempo." +
        appLink(env, origin) +
        "\n\nPesan otomatis LembaraSmart."
    });
    if (sent) {
      await env.DB.prepare(
        "UPDATE loan_checkout_emails SET email_sent_at=? " +
        "WHERE loan_id=? AND email_sent_at IS NULL AND email_attempted_at=?"
      ).bind(Date.now(),loan.id,now).run();
    }
  }
}
