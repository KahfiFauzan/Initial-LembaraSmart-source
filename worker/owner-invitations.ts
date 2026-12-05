import { emailProviderReady, sendProviderEmail } from "./email-provider";
import { isDemoEmail } from "./local-access";
import { rateLimit, verifyPassword } from "./owner-team";

/**
 * Owner promotion requires: an existing authenticated Owner, a fresh check of
 * their OWN password, an email invitation, and an explicit acceptance while
 * logged into the recipient account. No recipient password is ever requested.
 */
type Person = { id: number; email: string; role: "owner" | "admin" | "user" };
type Invitation = {
  id: number; invited_email: string; invited_by: number; token_hash: string;
  status: string; expires_at: number; last_sent_at: number;
};
const TTL = 24 * 60 * 60 * 1000;
const COOLDOWN = 5 * 60 * 1000;
const MAX_PENDING = 10;
const json = (value: unknown, status = 200) =>
  Response.json(value, {status, headers: {"Cache-Control": "no-store"}});
const fail = (message: string, status = 400) => json({success: false, message}, status);
const normalize = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
const local = (url: URL) => url.hostname === "localhost" || url.hostname === "127.0.0.1";
const hex = (buffer: Uint8Array) => Array.from(buffer, n => n.toString(16).padStart(2, "0")).join("");
async function sha256(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
async function sendInvitation(env: Env, url: URL, email: string, token: string) {
  // URL fragment is never sent to the server in an HTTP request or Referer header.
  const link = url.origin + "/#owner_invite=" + token;
  if (!emailProviderReady(env)) {
    if (!local(url)) return false;
    console.log("[LEMBARASMART LOCAL] Undangan Owner untuk " + email + ": " + link);
    return true;
  }
  return sendProviderEmail(env, {
    to: email,
    subject: "Undangan Owner - LembaraSmart",
    text: "Kamu diundang menjadi Owner LembaraSmart, akses dengan kewenangan tertinggi.\n\n" +
      "Gunakan akun LembaraSmart terdaftar dan aktif dengan email: " + email + "\n" +
      "Buka tautan ini untuk menerima undangan: " + link + "\n\n" +
      "Tautan berlaku 24 jam dan hanya dapat dipakai sekali. Login dengan akunmu sendiri; " +
      "jangan pernah memberikan kata sandi kepada pengundang.\n" +
      "Jika tidak mengenali undangan ini, abaikan pesan dan hubungi pengelola.",
  });
}

export async function ownerInvitationsRoute(
  request: Request, env: Env, user: Person, url: URL
): Promise<Response | null> {
  const path = url.pathname, method = request.method;
  const management = path === "/api/owner/owner-invitations";
  const revoke = path.match(/^\/api\/owner\/owner-invitations\/([1-9]\d*)$/);
  const accept = path === "/api/owner-invitations/accept";
  if (!management && !revoke && !accept) return null;

  if (management || revoke) {
    if (user.role !== "owner") return fail("Hanya Owner yang boleh mengelola undangan Owner.", 403);

    if (management && method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT id,invited_email,status,expires_at,created_at,accepted_at " +
        "FROM owner_invitations ORDER BY id DESC LIMIT 100"
      ).all();
      return json({success: true, data: rows.results});
    }

    if (revoke && method === "DELETE") {
      const result = await env.DB.prepare(
        "UPDATE owner_invitations SET status='revoked' WHERE id=? AND status='pending'"
      ).bind(Number(revoke[1])).run();
      if (!result.meta.changes) return fail("Undangan sudah digunakan atau tidak ditemukan.", 404);
      return json({success: true, message: "Undangan Owner berhasil dibatalkan."});
    }

    if (!management || method !== "POST") return fail("Metode tidak didukung.", 405);
    const payload = await request.json().catch(() => null) as {email?: unknown; password?: unknown} | null;
    const email = normalize(payload?.email);
    const password = typeof payload?.password === "string" ? payload.password : "";
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.endsWith("@example.com") || isDemoEmail(email)) {
      return fail("Pilih email akun anggota atau Admin terdaftar yang valid.");
    }
    if (email === normalize(user.email)) return fail("Akun Owner saat ini tidak dapat diundang lagi.", 409);
    if (password.length < 10 || password.length > 128) {
      return fail("Masukkan password LembaraSmart Owner yang sedang login (bukan password calon Owner).");
    }
    if (!local(url) && !emailProviderReady(env)) {
      return fail("Pengiriman undangan belum dikonfigurasi di Worker.", 503);
    }
    if (!await rateLimit(env.DB, user.id)) {
      return fail("Terlalu banyak percobaan. Coba lagi dalam 15 menit.", 429);
    }
    const actor = await env.DB.prepare(
      "SELECT password_hash,password_salt FROM users WHERE id=?"
    ).bind(user.id).first<{password_hash: string; password_salt: string}>();
    if (!actor) return fail("Akun Owner tidak ditemukan.", 404);
    if (!/^[a-f0-9]{64}$/i.test(actor.password_hash ?? "") || !actor.password_salt) {
      return fail("Akun Owner ini belum mempunyai password LembaraSmart. " +
        "Buka Profil & Keamanan, buat password lewat OTP email, lalu login kembali.", 409);
    }
    if (!await verifyPassword(password, actor.password_salt, actor.password_hash)) {
      await rateLimit(env.DB, user.id, true);
      return fail("Password Owner yang sedang login tidak cocok. " +
        "Jangan gunakan password calon Owner atau password akun Google.", 403);
    }
    const target = await env.DB.prepare(
      "SELECT u.id,u.role,u.must_complete_setup,o.user_id AS owner_id " +
      "FROM users u LEFT JOIN owner_accounts o ON o.user_id=u.id WHERE LOWER(u.email)=?"
    ).bind(email).first<{id: number; role: string; must_complete_setup: number; owner_id: number | null}>();
    if (!target) return fail("Email belum memiliki akun. Calon Owner perlu daftar dan verifikasi email terlebih dahulu.", 404);
    if (target.owner_id !== null || target.role === "owner") return fail("Akun ini sudah menjadi Owner.", 409);
    if (target.must_complete_setup !== 0) return fail("Calon Owner perlu menyelesaikan aktivasi akun terlebih dahulu.", 409);

    const capacity = await env.DB.prepare("SELECT COUNT(*) AS count FROM owner_accounts")
      .first<{count: number}>();
    if ((capacity?.count ?? 0) >= 10) return fail("Batas maksimal 10 Owner sudah tercapai.", 409);
    const now = Date.now();
    const previous = await env.DB.prepare(
      "SELECT id,status,last_sent_at FROM owner_invitations WHERE invited_email=?"
    ).bind(email).first<Invitation>();
    if (previous?.status === "pending" && now - previous.last_sent_at < COOLDOWN) {
      return fail("Undangan baru saja dibuat. Coba lagi setelah 5 menit.", 429);
    }
    const pending = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM owner_invitations WHERE status='pending' AND expires_at>?"
    ).bind(now).first<{count: number}>();
    if ((pending?.count ?? 0) >= MAX_PENDING && previous?.status !== "pending") {
      return fail("Batas undangan Owner aktif sudah tercapai. Batalkan yang tidak digunakan.", 429);
    }

    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await sha256(token);
    await env.DB.prepare(
      "INSERT INTO owner_invitations(invited_email,invited_by,token_hash,status,expires_at,last_sent_at,accepted_by,accepted_at) " +
      "VALUES(?,?,?,'pending',?,?,NULL,NULL) " +
      "ON CONFLICT(invited_email) DO UPDATE SET invited_by=excluded.invited_by, " +
      "token_hash=excluded.token_hash,status='pending',expires_at=excluded.expires_at, " +
      "last_sent_at=excluded.last_sent_at,accepted_by=NULL,accepted_at=NULL"
    ).bind(email,user.id,tokenHash,now+TTL,now).run();
    if (!await sendInvitation(env,url,email,token)) {
      await env.DB.prepare(
        "UPDATE owner_invitations SET status='revoked' " +
        "WHERE invited_email=? AND token_hash=? AND status='pending'"
      ).bind(email,tokenHash).run();
      return fail("Email belum berhasil diproses oleh penyedia email. Periksa EmailJS/Gmail.", 502);
    }
    return json({success:true,message:local(url) && !emailProviderReady(env)
      ? "Undangan dibuat untuk tester lokal. Buka tautan dari terminal Worker."
      : "Undangan Owner telah diterima oleh layanan email. Periksa kotak masuk penerima."});
  }

  if (method !== "POST") return fail("Metode tidak didukung.", 405);
  const payload = await request.json().catch(() => null) as {token?:unknown} | null;
  const token = typeof payload?.token === "string" ? payload.token.trim() : "";
  if (!/^[a-f0-9]{64}$/.test(token)) return fail("Tautan undangan tidak valid.", 400);
  const hashed = await sha256(token);
  const now = Date.now();
  const invitation = await env.DB.prepare(
    "SELECT id,invited_email,invited_by,token_hash,status,expires_at " +
    "FROM owner_invitations WHERE token_hash=?"
  ).bind(hashed).first<Invitation>();
  if (!invitation || invitation.status !== "pending" || invitation.expires_at <= now) {
    return fail("Tautan sudah dipakai, dibatalkan, atau kedaluwarsa.", 410);
  }
  if (normalize(invitation.invited_email) !== normalize(user.email)) {
    return fail("Login menggunakan email yang menerima undangan Owner ini.", 403);
  }
  if (isDemoEmail(user.email) || normalize(user.email).endsWith("@example.com")) {
    return fail("Akun dummy tidak dapat menerima akses Owner tambahan.", 403);
  }
  if (user.role === "owner") return fail("Akun ini sudah memiliki akses Owner.", 409);

  try {
    // D1 batch is atomic: owner grant, one-time consumption, audit, session
    // invalidation must all succeed. Never trust a role from the request body.
    const result = await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO owner_accounts(slot,user_id) " +
        "SELECT MAX(3,(SELECT COALESCE(MAX(slot),2)+1 FROM owner_accounts)),? " +
        "WHERE (SELECT COALESCE(MAX(slot),0) FROM owner_accounts)<10 " +
        "AND NOT EXISTS(SELECT 1 FROM owner_accounts WHERE user_id=?) " +
        "AND EXISTS(SELECT 1 FROM users WHERE id=? AND LOWER(email)=? AND must_complete_setup=0) " +
        "AND EXISTS(SELECT 1 FROM owner_invitations i " +
        "JOIN users inviter ON inviter.id=i.invited_by " +
        "LEFT JOIN owner_accounts io ON io.user_id=inviter.id " +
        "WHERE i.id=? AND i.token_hash=? AND i.status='pending' AND i.expires_at>? " +
        "AND LOWER(i.invited_email)=? AND (io.user_id IS NOT NULL OR inviter.role='owner'))"
      ).bind(user.id,user.id,user.id,normalize(user.email),invitation.id,hashed,now,normalize(user.email)),
      env.DB.prepare(
        "UPDATE owner_invitations SET status='accepted',accepted_by=?,accepted_at=? " +
        "WHERE id=? AND token_hash=? AND status='pending' AND expires_at>? " +
        "AND EXISTS(SELECT 1 FROM owner_accounts WHERE user_id=?)"
      ).bind(user.id,now,invitation.id,hashed,now,user.id),
      env.DB.prepare(
        "INSERT INTO owner_role_audit(actor_id,target_id,action,created_at) " +
        "SELECT invited_by,?,'promote',? FROM owner_invitations " +
        "WHERE id=? AND status='accepted' AND accepted_by=?"
      ).bind(user.id,now,invitation.id,user.id),
      env.DB.prepare(
        "DELETE FROM sessions WHERE user_id=? AND EXISTS(" +
        "SELECT 1 FROM owner_invitations WHERE id=? AND status='accepted' AND accepted_by=?)"
      ).bind(user.id,invitation.id,user.id)
    ]);
    if (!result[0]?.meta.changes || !result[1]?.meta.changes || !result[2]?.meta.changes) {
      return fail("Akses belum dapat diaktifkan. Periksa batas Owner dan status akun.", 409);
    }
    return json({success:true,message:"Undangan diterima. Akses Owner aktif. Silakan login kembali."});
  } catch {
    return fail("Gagal mengaktifkan Owner. Pastikan migrasi database sudah diterapkan.", 409);
  }
}
