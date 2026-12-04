import { backfillPendingStaffNotifications } from "./notifications";
/** Invitation-only admin promotion. All mutations are authenticated and same-origin. */
type InviteEnv = Env & { RESEND_API_KEY?: string; MAIL_FROM?: string };
type InviteUser = { id: number; email: string; role: "user" | "admin" | "owner" };
type InviteRow = {
  id: number; invited_email: string; status: string; token_hash: string;
  expires_at: number; last_sent_at: number;
};
const INVITE_TTL = 48 * 60 * 60 * 1000;
const COOLDOWN = 5 * 60 * 1000;
const MAX_PENDING = 25;

function res(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
function fail(message: string, status = 400): Response { return res({ success: false, message }, status); }
function norm(raw: unknown): string { return typeof raw === "string" ? raw.trim().toLowerCase() : ""; }
function local(url: URL): boolean { return url.hostname === "localhost" || url.hostname === "127.0.0.1"; }
function hex(bytes: Uint8Array): string { return [...bytes].map(b => b.toString(16).padStart(2, "0")).join(""); }
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return hex(new Uint8Array(digest));
}
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char] || char);
}
async function sendInvite(env: InviteEnv, url: URL, email: string, token: string): Promise<boolean> {
  // Fragment never reaches the Worker or a third-party HTTP referrer.
  const inviteUrl = `${url.origin}/#admin_invite=${token}`;
  if (local(url) && (!env.RESEND_API_KEY || !env.MAIL_FROM)) {
    console.log(`[LEMBARASMART LOCAL] Undangan Admin untuk ${email}: ${inviteUrl}`);
    return true;
  }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [email],
        subject: "Undangan Admin - LembaraSmart",
        text: `Kamu diundang menjadi Admin LembaraSmart.\n\nBuka tautan berikut untuk menerima undangan: ${inviteUrl}\n\nGunakan akun dengan email ${email}. Jika belum punya akun, daftar dan verifikasi email terlebih dahulu. Undangan berlaku 48 jam. Jika tidak mengenali undangan ini, abaikan email.`,
        html: `<div style="font:15px Arial,sans-serif;color:#112d46;background:#f6f3eb;padding:28px;max-width:560px"><img src="${escapeHtml(url.origin)}/lembarasmart-horizontal.png" alt="LembaraSmart" width="180"><h2>Undangan menjadi Admin</h2><p>Kamu diundang menjadi Admin LembaraSmart menggunakan <b>${escapeHtml(email)}</b>.</p><p><a href="${escapeHtml(inviteUrl)}" style="background:#112d46;color:#fff;padding:12px 18px;display:inline-block;text-decoration:none;border-radius:6px">Terima undangan</a></p><p>Masuk atau daftar dan verifikasi email yang sama. Undangan berlaku 48 jam.</p><p>Abaikan email ini jika kamu tidak mengenal pengirim.</p></div>`,
      }),
    });
    if (!r.ok) console.error("Pengiriman undangan Admin gagal; status:", r.status);
    return r.ok;
  } catch { return false; }
}

export async function adminInvitationsRoute(request: Request, envInput: Env, user: InviteUser, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method;
  const env = envInput as InviteEnv;
  const ownerPath = path === "/api/owner/admin-invitations";
  const revoke = path.match(/^\/api\/owner\/admin-invitations\/([1-9]\d*)$/);
  const accepting = path === "/api/admin-invitations/accept";
  if (!ownerPath && !revoke && !accepting) return null;

  if (ownerPath || revoke) {
    if (user.role !== "owner") return fail("Hanya Owner yang boleh mengelola undangan Admin.", 403);
    if (method === "GET" && ownerPath) {
      const list = await env.DB.prepare(`SELECT id,invited_email,status,expires_at,created_at,accepted_at
        FROM admin_invitations ORDER BY id DESC LIMIT 100`).all();
      return res({ success: true, data: list.results });
    }
    if (method === "DELETE" && revoke) {
      const changed = await env.DB.prepare("UPDATE admin_invitations SET status='revoked' WHERE id=? AND status='pending'")
        .bind(Number(revoke[1])).run();
      if (!changed.meta.changes) return fail("Undangan tidak ditemukan atau sudah selesai.", 404);
      return res({ success: true, message: "Undangan telah dibatalkan." });
    }
    if (method !== "POST" || !ownerPath) return fail("Metode tidak didukung.", 405);
    const input = await request.json().catch(() => null) as { email?: unknown } | null;
    const email = norm(input?.email);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith("@example.com")) {
      return fail("Masukkan alamat email calon Admin yang valid.");
    }
    if (email === norm(user.email)) return fail("Owner tidak perlu mengundang dirinya sendiri.");
    if (!local(url) && (!env.RESEND_API_KEY || !env.MAIL_FROM)) {
      return fail("Pengiriman email belum dikonfigurasi di Worker.", 503);
    }
    const account = await env.DB.prepare(`SELECT u.role, o.user_id AS owner_id
      FROM users u LEFT JOIN owner_accounts o ON o.user_id=u.id WHERE u.email=?`)
      .bind(email).first<{ role: string; owner_id: number | null }>();
    if (account?.owner_id || account?.role === "admin") {
      return fail("Email ini sudah mempunyai akses Owner/Admin.", 409);
    }
    const now = Date.now();
    const old = await env.DB.prepare("SELECT id, status, expires_at, last_sent_at FROM admin_invitations WHERE invited_email=?")
      .bind(email).first<InviteRow>();
    if (old?.status === "pending" && now - old.last_sent_at < COOLDOWN) {
      return fail("Undangan baru saja dikirim. Coba lagi setelah 5 menit.", 429);
    }
    const pending = await env.DB.prepare("SELECT COUNT(*) AS count FROM admin_invitations WHERE status='pending' AND expires_at>?")
      .bind(now).first<{ count: number }>();
    if ((pending?.count ?? 0) >= MAX_PENDING && old?.status !== "pending") {
      return fail("Jumlah undangan aktif sudah mencapai batas. Batalkan undangan yang tidak digunakan.", 429);
    }
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await sha256(token);
    await env.DB.prepare(`INSERT INTO admin_invitations(invited_email,invited_by,token_hash,status,expires_at,last_sent_at,accepted_by,accepted_at)
      VALUES(?,?,?,'pending',?,?,NULL,NULL)
      ON CONFLICT(invited_email) DO UPDATE SET invited_by=excluded.invited_by,
      token_hash=excluded.token_hash,status='pending',expires_at=excluded.expires_at,
      last_sent_at=excluded.last_sent_at,accepted_by=NULL,accepted_at=NULL`)
      .bind(email, user.id, tokenHash, now + INVITE_TTL, now).run();
    if (!(await sendInvite(env, url, email, token))) {
      await env.DB.prepare("UPDATE admin_invitations SET status='revoked' WHERE invited_email=? AND token_hash=? AND status='pending'")
        .bind(email, tokenHash).run();
      return fail("Undangan tidak berhasil dikirim. Cek konfigurasi email.", 502);
    }
    return res({ success: true, message: local(url) && (!env.RESEND_API_KEY || !env.MAIL_FROM)
      ? "Undangan dibuat. Untuk mode lokal, lihat tautan pada terminal Worker."
      : "Undangan telah dikirim ke email calon Admin." });
  }

  if (accepting) {
    if (method !== "POST") return fail("Metode tidak didukung.", 405);
    if (user.role === "owner") return fail("Akun Owner tidak dapat menerima undangan Admin.", 403);
    const input = await request.json().catch(() => null) as { token?: unknown } | null;
    const token = typeof input?.token === "string" ? input.token.trim() : "";
    if (!/^[0-9a-f]{64}$/.test(token)) return fail("Tautan undangan tidak valid.");
    const tokenHash = await sha256(token);
    const now = Date.now();
    const invitation = await env.DB.prepare(`SELECT id,invited_email,status,expires_at FROM admin_invitations
      WHERE token_hash=?`).bind(tokenHash).first<InviteRow>();
    if (!invitation || invitation.status !== "pending" || invitation.expires_at <= now) {
      return fail("Undangan telah kedaluwarsa, dibatalkan, atau digunakan.", 410);
    }
    if (norm(invitation.invited_email) !== norm(user.email)) {
      return fail("Masuk menggunakan alamat email yang menerima undangan ini.", 403);
    }
    // In one D1 transaction, require invitation to still be valid and link it to the matching user.
    const results = await env.DB.batch([
      env.DB.prepare(`UPDATE users SET role='admin' WHERE id=? AND email=? AND must_complete_setup=0
        AND NOT EXISTS(SELECT 1 FROM owner_accounts WHERE user_id=?)
        AND EXISTS(SELECT 1 FROM admin_invitations WHERE id=? AND token_hash=? AND status='pending' AND expires_at>?)`)
        .bind(user.id, user.email, user.id, invitation.id, tokenHash, now),
      env.DB.prepare(`UPDATE admin_invitations SET status='accepted', accepted_by=?, accepted_at=?
        WHERE id=? AND token_hash=? AND status='pending'
        AND EXISTS(SELECT 1 FROM users WHERE id=? AND role='admin')`)
        .bind(user.id, now, invitation.id, tokenHash, user.id),
    ]);
    if (!results[0].meta.changes || !results[1].meta.changes) return fail("Undangan gagal diaktifkan. Silakan coba login kembali.", 409);
    try { await backfillPendingStaffNotifications(env.DB,user.id); }
    catch { console.error("Gagal menyiapkan notifikasi Admin baru."); }
    return res({ success: true, message: "Undangan diterima. Akun sekarang memiliki akses Admin." });
  }
  return null;
}
