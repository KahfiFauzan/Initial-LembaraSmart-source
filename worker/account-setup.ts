import { isDirectLocalRequest } from "./local-access";
import { backfillPendingStaffNotifications } from "./notifications";
/** First-login staff activation. Works with the existing D1 users and sessions. */
type SetupEnv = Env & {
  PASSWORD_RESET_SECRET?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
};
type SetupUser = { id: number; email: string; display_name: string; role: string };
const TTL = 5 * 60_000;
const COOLDOWN = 60_000;
const bytes = new TextEncoder();
const response = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message: string, status = 400) => response({ success: false, message }, status);
const hex = (b: Uint8Array) => Array.from(b, n => n.toString(16).padStart(2, "0")).join("");
const normalize = (v: unknown) => typeof v === "string" ? v.trim().toLowerCase() : "";
const localHost = (url: URL) => ["localhost", "127.0.0.1"].includes(url.hostname);

async function hmac(env: SetupEnv, value: string): Promise<string> {
  if (!env.PASSWORD_RESET_SECRET || env.PASSWORD_RESET_SECRET.length < 32) throw new Error("PASSWORD_RESET_SECRET not configured");
  const key = await crypto.subtle.importKey("raw", bytes.encode(env.PASSWORD_RESET_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes.encode(value))));
}
async function pbkdf2(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", bytes.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: bytes.encode(salt), iterations: 210_000, hash: "SHA-256" }, key, 256)));
}
function otp(): string {
  const n = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / 1_000_000) * 1_000_000;
  do { crypto.getRandomValues(n); } while (n[0] >= limit);
  return String(n[0] % 1_000_000).padStart(6, "0");
}
function safeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function sendCode(env: SetupEnv, url: URL, email: string, code: string): Promise<"local" | "email" | false> {
  if (localHost(url) && (!env.RESEND_API_KEY || !env.MAIL_FROM)) {
    console.log(`[LEMBARASMART LOCAL] OTP verifikasi email baru ${email}: ${code}`);
    return "local";
  }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.MAIL_FROM, to: [email],
        subject: "Verifikasi email baru LembaraSmart",
        text: `Kode verifikasi email baru LembaraSmart: ${code}\nBerlaku 5 menit. Jangan berikan kode kepada siapa pun.`,
        html: `<div style="background:#f6f3eb;padding:24px;font-family:Arial,sans-serif;color:#112d46"><img src="${url.origin}/lembarasmart-horizontal.png" width="190" alt="LembaraSmart"><h2>Verifikasi email baru</h2><p>Masukkan kode berikut untuk mengaktifkan akun:</p><h1 style="letter-spacing:8px">${code}</h1><p>Berlaku 5 menit. Jangan bagikan kode ini.</p></div>`
      }),
    });
    if (!result.ok) console.error("Account setup email status:", result.status);
    return result.ok ? "email" : false;
  } catch { return false; }
}

export async function accountSetupRequired(db: D1Database, userId: number): Promise<boolean> {
  const row = await db.prepare("SELECT must_complete_setup AS pending FROM users WHERE id=?")
    .bind(userId).first<{ pending: number }>();
  return row?.pending === 1;
}

export async function accountSetupRoute(request: Request, envInput: Env, url: URL, user: SetupUser): Promise<Response | null> {
  const path = url.pathname;
  if (request.method !== "POST" || !["/api/account/setup/request", "/api/account/setup/confirm"].includes(path)) return null;
  const env = envInput as SetupEnv;
  if (!(await accountSetupRequired(env.DB, user.id))) return fail("Akun sudah aktif.", 409);
  // Restrict registration to an authenticated seeded account, never a regular Owner/Admin.
  const isDemoOwner = user.role === "owner" && user.email.toLowerCase() === "owner@example.com";
  const isDemoAdmin = user.role === "admin" && user.email.toLowerCase() === "admin@example.com";
  if (!isDemoOwner && !isDemoAdmin) return fail("Hanya akun dummy yang dapat mendaftarkan akun staff baru.", 403);
  if (!isDirectLocalRequest(request, url)) return fail("Pendaftaran lewat akun dummy hanya tersedia di localhost, bukan ngrok atau hosting publik.", 403);
  if (!env.PASSWORD_RESET_SECRET || env.PASSWORD_RESET_SECRET.length < 32) return fail("Secret verifikasi email belum dikonfigurasi.", 503);
  if (isDemoOwner) {
    const owner = await env.DB.prepare("SELECT user_id FROM owner_accounts WHERE slot=2").first();
    if (owner) return fail("Owner pribadi sudah terdaftar. Silakan login dengan akun Owner pribadi.", 409);
  }
  const payload = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fail("Data tidak valid.");
  const email = normalize(payload.email);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith("@example.com") || email === user.email.toLowerCase()) {
    return fail("Gunakan alamat email pribadimu yang baru dan valid.");
  }
  if (!localHost(url) && (!env.RESEND_API_KEY || !env.MAIL_FROM)) return fail("Layanan email belum dikonfigurasi.", 503);
  const used = await env.DB.prepare("SELECT id FROM users WHERE email=? AND id<>?")
    .bind(email, user.id).first();
  if (used) return fail("Email sudah digunakan akun lain.", 409);

  const now = Date.now();
  const old = await env.DB.prepare("SELECT new_email,code_hash,expires_at,last_sent_at,attempts FROM pending_account_emails WHERE user_id=?")
    .bind(user.id).first<{ new_email: string; code_hash: string; expires_at: number; last_sent_at: number; attempts: number }>();

  if (path.endsWith("/request")) {
    // Throttle by account; prevents a seeded account from spamming mail requests.
    const key = await hmac(env, `setup-limit:${user.id}`);
    const windowMs = 15 * 60_000;
    await env.DB.prepare(`INSERT INTO password_reset_limits(key_hash,window_started,counter) VALUES(?,?,1)
      ON CONFLICT(key_hash) DO UPDATE SET counter=CASE WHEN excluded.window_started-window_started>=? THEN 1 ELSE counter+1 END,
      window_started=CASE WHEN excluded.window_started-window_started>=? THEN excluded.window_started ELSE window_started END`)
      .bind(key, now, windowMs, windowMs).run();
    const limit = await env.DB.prepare("SELECT counter FROM password_reset_limits WHERE key_hash=?")
      .bind(key).first<{ counter: number }>();
    if ((limit?.counter || 0) > 6) return fail("Batas pengiriman kode tercapai. Coba 15 menit lagi.", 429);
    if (old && now - old.last_sent_at < COOLDOWN) return fail("Tunggu 60 detik sebelum meminta kode lagi.", 429);
    const code = otp();
    const hash = await hmac(env, `setup:${user.id}:${email}:${code}`);
    const delivery = await sendCode(env, url, email, code);
    if (!delivery) return fail("Kode tidak dapat dikirim. Periksa konfigurasi email.", 502);
    try {
      await env.DB.prepare(`INSERT INTO pending_account_emails(user_id,new_email,code_hash,expires_at,attempts,last_sent_at)
        VALUES(?,?,?,?,0,?) ON CONFLICT(user_id) DO UPDATE SET new_email=excluded.new_email,
        code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0,last_sent_at=excluded.last_sent_at`)
        .bind(user.id, email, hash, now + TTL, now).run();
    } catch { return fail("Email sedang digunakan untuk verifikasi lain.", 409); }
    return response({
      success: true, delivery,
      message: delivery === "local"
        ? "Mode pengujian lokal: OTP hanya ada di terminal Worker, bukan inbox Gmail."
        : "Kode OTP untuk akun baru sudah dikirim melalui email. Periksa Inbox atau Spam."
    });
  }

  const code = typeof payload.code === "string" ? payload.code.trim() : "";
  const password = typeof payload.new_password === "string" ? payload.new_password : "";
  if (!/^\d{6}$/.test(code)) return fail("Kode OTP harus 6 digit.");
  if (password.length < 10 || password.length > 128 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return fail("Password baru harus 10–128 karakter, mengandung huruf dan angka.");
  }
  if (!old || old.new_email !== email || old.expires_at <= now || old.attempts >= 5) return fail("OTP sudah kedaluwarsa. Kirim ulang kode.", 410);
  // Count failures before validating to limit OTP guessing.
  await env.DB.prepare("UPDATE pending_account_emails SET attempts=attempts+1 WHERE user_id=? AND attempts<5")
    .bind(user.id).run();
  const expected = await hmac(env, `setup:${user.id}:${email}:${code}`);
  if (!safeEq(old.code_hash, expected)) return fail("Kode OTP salah.", 400);
  const displayName = typeof payload.display_name === "string" ? payload.display_name.trim() : "";
  if (displayName.length < 2 || displayName.length > 80) return fail("Nama akun harus 2–80 karakter.");
  const current = await env.DB.prepare("SELECT password_hash,password_salt FROM users WHERE id=?")
    .bind(user.id).first<{ password_hash: string; password_salt: string }>();
  if (!current) return fail("Akun dummy tidak ditemukan.", 404);
  if (safeEq(await pbkdf2(password, current.password_salt), current.password_hash)) {
    return fail("Password baru harus berbeda dengan password dummy.");
  }
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pbkdf2(password, salt);
  const accountRole = isDemoOwner ? "user" : "admin";
  // Validate OTP again in SQL: the new staff account must only be inserted if
  // the logged-in demo account has a valid, unused OTP for that exact email.
  // D1 batch runs atomically, so failure never leaves a partial Owner grant.
  const insert = env.DB.prepare(`INSERT INTO users
    (display_name,email,password_hash,password_salt,role,must_complete_setup)
    SELECT ?,?,?,?,?,0
    WHERE EXISTS (SELECT 1 FROM pending_account_emails
      WHERE user_id=? AND new_email=? AND code_hash=? AND expires_at>? AND attempts<=5)
    ${isDemoOwner ? "AND NOT EXISTS (SELECT 1 FROM owner_accounts WHERE slot=2)" : ""}`)
    .bind(displayName, email, hash, salt, accountRole, user.id, email, expected, Date.now());
  const commands = [insert];
  if (isDemoOwner) {
    commands.push(env.DB.prepare(`INSERT INTO owner_accounts(slot,user_id)
      SELECT 2,id FROM users WHERE email=?
      AND EXISTS (SELECT 1 FROM pending_account_emails
        WHERE user_id=? AND new_email=? AND code_hash=? AND expires_at>? AND attempts<=5)
      AND NOT EXISTS (SELECT 1 FROM owner_accounts WHERE slot=2)`)
      .bind(email, user.id, email, expected, Date.now()));
  }
  commands.push(
    env.DB.prepare("DELETE FROM pending_account_emails WHERE user_id=?").bind(user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id),
  );
  try {
    const updated = await env.DB.batch(commands);
    if (!updated[0].meta.changes || (isDemoOwner && !updated[1].meta.changes)) {
      return fail("Pendaftaran tidak dapat dilanjutkan. OTP mungkin kedaluwarsa atau Owner sudah terdaftar.", 409);
    }
  } catch {
    return fail("Akun gagal dibuat. Pastikan email belum dipakai dan migrasi D1 sudah dijalankan.", 409);
  }
  // A personal Owner/Admin may have been created after older requests.
  // These notices are idempotent and do not interrupt account activation.
  try {
    const newlyCreated = await env.DB.prepare("SELECT id FROM users WHERE email=?")
      .bind(email).first<{id:number}>();
    if (newlyCreated) await backfillPendingStaffNotifications(env.DB,newlyCreated.id);
  } catch {
    console.error("Gagal menyiapkan notifikasi pengajuan untuk staff baru.");
  }
  return response({ success: true, message: isDemoOwner
    ? "Owner pribadi berhasil dibuat. Akun dummy tetap tersedia di localhost. Silakan login dengan email dan password baru."
    : "Admin pribadi berhasil dibuat. Akun dummy tetap tersedia di localhost. Silakan login dengan email dan password baru." }, 200);
}
