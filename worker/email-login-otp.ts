/**
 * Optional second-factor email OTP after a successful LembaraSmart password check.
 * Enable with LOGIN_EMAIL_OTP_ENABLED="true" when email delivery is ready.
 * Google OAuth sessions already have provider authentication and skip this step.
 */
import { accountSetupRequired } from "./account-setup";

type LoginOtpEnv = Env & {
  LOGIN_EMAIL_OTP_ENABLED?: string;
  PASSWORD_RESET_SECRET?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
};
type LinkedUser = {
  id: number;
  display_name: string;
  email: string;
  role: "user" | "admin" | "owner";
};

const TTL = 5 * 60_000;
const COOLDOWN = 60_000;
const WINDOW = 15 * 60_000;
const encoder = new TextEncoder();

const response = (body: unknown, status = 200, headers: HeadersInit = {}): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const reject = (message: string, status = 400): Response =>
  response({ success: false, message }, status);
const normalize = (email: unknown): string =>
  typeof email === "string" ? email.trim().toLowerCase() : "";
const bytesHex = (b: Uint8Array): string =>
  Array.from(b, v => v.toString(16).padStart(2, "0")).join("");

export function emailLoginOtpEnabled(env: Env): boolean {
  return (env as LoginOtpEnv).LOGIN_EMAIL_OTP_ENABLED === "true";
}

async function hashCode(env: LoginOtpEnv, value: string): Promise<string> {
  const secret = env.PASSWORD_RESET_SECRET;
  if (!secret || secret.length < 32) throw Error("LOGIN OTP secret missing");
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return bytesHex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

function createCode(): string {
  const values = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / 1_000_000) * 1_000_000;
  do { crypto.getRandomValues(values); } while (values[0] >= limit);
  return String(values[0] % 1_000_000).padStart(6, "0");
}

async function validRate(env: LoginOtpEnv, key: string, maximum: number): Promise<boolean> {
  const identifier = await hashCode(env, "login-otp-limit:" + key);
  const now = Date.now();
  await env.DB.prepare(`
    INSERT INTO password_reset_limits(key_hash,window_started,counter) VALUES (?,?,1)
    ON CONFLICT(key_hash) DO UPDATE SET
      counter=CASE WHEN excluded.window_started-window_started>=? THEN 1 ELSE counter+1 END,
      window_started=CASE WHEN excluded.window_started-window_started>=?
        THEN excluded.window_started ELSE window_started END
  `).bind(identifier,now,WINDOW,WINDOW).run();
  const record = await env.DB.prepare("SELECT counter FROM password_reset_limits WHERE key_hash=?")
    .bind(identifier).first<{counter:number}>();
  return (record?.counter || 0) <= maximum;
}

/** Called only AFTER successful verification of the existing local password. */
export async function requestEmailLoginOtp(
  request: Request, envInput: Env, url: URL, userId: number, email: string
): Promise<Response> {
  const env = envInput as LoginOtpEnv;
  if (!emailLoginOtpEnabled(envInput)) return reject("OTP login belum diaktifkan.", 503);
  if (!env.PASSWORD_RESET_SECRET || env.PASSWORD_RESET_SECRET.length < 32) {
    return reject("Secret OTP login belum dikonfigurasi.", 503);
  }

  const local = ["localhost","127.0.0.1"].includes(url.hostname);
  const configured = Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
  if (!configured && !local) return reject(
    "Email OTP untuk login belum dikonfigurasi di server. Hubungi pengelola.",503
  );

  const ip = request.headers.get("CF-Connecting-IP") || "local-test";
  if (!await validRate(env, "request:" + userId + ":" + ip, 8)) {
    return reject("Terlalu banyak permintaan OTP. Coba lagi dalam 15 menit.", 429);
  }

  const last = await env.DB.prepare(
    "SELECT expires_at,last_sent_at FROM email_login_otps WHERE user_id=?"
  ).bind(userId).first<{expires_at:number;last_sent_at:number}>();
  const now = Date.now();
  if (last && last.expires_at > now && now - last.last_sent_at < COOLDOWN) {
    return response({
      success: true, pending_otp: true, email,
      delivery: configured ? "email" : "local",
      message: configured
        ? "Gunakan kode login yang sudah dikirim. Tunggu 60 detik sebelum meminta kode baru."
        : "Mode lokal: gunakan kode login sebelumnya dari terminal Worker."
    });
  }

  const code = createCode();
  const codeHash = await hashCode(env, "email-login:" + userId + ":" + code);
  await env.DB.prepare(`
    INSERT INTO email_login_otps(user_id,code_hash,expires_at,attempts,last_sent_at)
    VALUES(?,?,?,0,?)
    ON CONFLICT(user_id) DO UPDATE SET
      code_hash=excluded.code_hash,expires_at=excluded.expires_at,
      attempts=0,last_sent_at=excluded.last_sent_at
  `).bind(userId,codeHash,now+TTL,now).run();

  let delivered = false;
  if (!configured && local) {
    console.log("[LEMBARASMART LOCAL] OTP masuk untuk " + email + ": " + code);
    delivered = true;
  } else {
    try {
      const reply = await fetch("https://api.resend.com/emails", {
        method:"POST",
        headers:{
          Authorization:"Bearer " + env.RESEND_API_KEY,
          "Content-Type":"application/json"
        },
        body:JSON.stringify({
          from:env.MAIL_FROM,to:[email],
          subject:"Kode login LembaraSmart",
          text:"Kode OTP masuk LembaraSmart: "+code+
            "\nBerlaku selama 5 menit. Jangan bagikan kode ini. "+
            "Jika kamu tidak mencoba login, abaikan email ini."
        })
      });
      delivered = reply.ok;
      if (!reply.ok) console.error("Login OTP email provider error",reply.status);
    } catch (error) {
      console.error("Login OTP delivery failed",error);
    }
  }
  if (!delivered) {
    await env.DB.prepare(
      "DELETE FROM email_login_otps WHERE user_id=? AND code_hash=?"
    ).bind(userId,codeHash).run();
    return reject("Kode OTP gagal dikirim. Periksa konfigurasi dan domain pengirim email.",502);
  }
  return response({
    success:true,pending_otp:true,email,delivery:configured?"email":"local",
    message:configured
      ? "Kode masuk 6 digit sudah dikirim ke email. Buka Gmail di HP, lalu cek Inbox atau Spam."
      : "Mode lokal: kode masuk ada di terminal Worker, bukan inbox Gmail."
  });
}

export async function verifyEmailLoginOtpRoute(
  request: Request, envInput: Env, url: URL,
  issueCookie: (userId: number) => Promise<string>
): Promise<Response | null> {
  if (request.method !== "POST" || url.pathname !== "/api/auth/login/verify-otp") return null;
  if (!emailLoginOtpEnabled(envInput)) return reject("OTP login tidak aktif.",404);
  const env = envInput as LoginOtpEnv;
  if (!env.PASSWORD_RESET_SECRET || env.PASSWORD_RESET_SECRET.length < 32) {
    return reject("Secret OTP login belum dikonfigurasi.",503);
  }
  const payload = await request.json().catch(() => null) as Record<string,unknown> | null;
  const email = normalize(payload?.email);
  const code = typeof payload?.code === "string" ? payload.code.trim() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return reject("Masukkan email dan kode 6 digit yang benar.");
  }

  const ip = request.headers.get("CF-Connecting-IP") || "local-test";
  if (!await validRate(env, "verify:" + ip, 30)) {
    return reject("Terlalu banyak percobaan. Coba 15 menit lagi.",429);
  }

  const user = await env.DB.prepare(`
    SELECT u.id,u.display_name,u.email,
      CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role
    FROM users u LEFT JOIN owner_accounts o ON o.user_id=u.id
    WHERE lower(u.email)=?
  `).bind(email).first<LinkedUser>();
  if (!user) return reject("Kode OTP tidak valid atau kedaluwarsa.",400);

  const otp = await env.DB.prepare(
    "SELECT code_hash,expires_at,attempts FROM email_login_otps WHERE user_id=?"
  ).bind(user.id).first<{code_hash:string;expires_at:number;attempts:number}>();
  if (!otp || otp.expires_at<=Date.now() || otp.attempts>=5) {
    return reject("Kode OTP tidak valid atau kedaluwarsa.",400);
  }

  const changed = await env.DB.prepare(`
    UPDATE email_login_otps SET attempts=attempts+1
    WHERE user_id=? AND expires_at>? AND attempts<5
  `).bind(user.id,Date.now()).run();
  if (!changed.meta.changes) return reject("Kode OTP tidak valid atau kedaluwarsa.",400);
  const expected = await hashCode(env, "email-login:" + user.id + ":" + code);
  if (expected !== otp.code_hash) return reject("Kode OTP tidak valid atau kedaluwarsa.",400);

  // One-time code: only the first successful consumer receives a session.
  const consumed = await env.DB.prepare(`
    DELETE FROM email_login_otps WHERE user_id=? AND code_hash=?
      AND expires_at>? AND attempts<=5
  `).bind(user.id,expected,Date.now()).run();
  if (!consumed.meta.changes) return reject("Kode sudah dipakai atau kedaluwarsa.",400);

  const googleLinked = await env.DB.prepare(
    "SELECT 1 AS yes FROM firebase_identities WHERE user_id=?"
  ).bind(user.id).first();
  return response({
    success:true,user,
    setup_required:await accountSetupRequired(env.DB,user.id),
    google_linked:Boolean(googleLinked),
    message:"Verifikasi login berhasil."
  },200,{"Set-Cookie":await issueCookie(user.id)});
}
