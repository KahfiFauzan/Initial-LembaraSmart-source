import { notificationsRoute, runDueReminders, backfillPendingStaffNotifications } from "./notifications";
import { isDemoEmail, isDirectLocalRequest } from "./local-access";
import { accountSetupRequired, accountSetupRoute } from "./account-setup";
import { adminInvitationsRoute } from "./admin-invitations";
import { registrationRoute } from "./registration";
import { circulationRoute } from "./circulation";
import { memberCirculationRoute } from "./member-circulation";
import { libraryPaymentsRoute } from "./library-payments";
import { rackRoute } from "./racks";
import { firebaseGoogleRoute } from "./firebase-auth";
import { emailLoginOtpEnabled, requestEmailLoginOtp, verifyEmailLoginOtpRoute } from "./email-login-otp";

type Role = "user" | "admin" | "owner";

type User = {
  id: number;
  display_name: string;
  email: string;
  role: Role;
};

type Account = User & {
  password_hash: string;
  password_salt: string;
};

type Book = {
  id: number;
  title: string;
  author: string;
  isbn: string;
  category: string;
  stock: number;
  synopsis: string;
  page_count: number | null;
  replacement_price_idr: number | null;
  cover_url: string | null;
  archived_at: string | null;
};

type BookInput = Pick<
  Book,
  "title" | "author" | "isbn" | "category" | "stock" | "synopsis" | "page_count" | "replacement_price_idr"
>;

const COOKIE = "ls_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const PASSWORD_ITERATIONS = 210_000;
const MAX_IMAGE = 2 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function json(
  data: unknown,
  status = 200,
  headers?: HeadersInit
): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function fail(message: string, status = 400): Response {
  return json({ success: false, message }, status);
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) =>
    value.toString(16).padStart(2, "0")
  ).join("");
}

function randomHex(count: number): string {
  return hex(
    crypto.getRandomValues(new Uint8Array(count))
  );
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return hex(new Uint8Array(digest));
}

async function passwordHash(
  password: string,
  salt: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256
  );

  return hex(new Uint8Array(bits));
}

function constantTimeEqual(
  a: string,
  b: string
): boolean {
  if (a.length !== b.length) return false;

  let difference = 0;

  for (let i = 0; i < a.length; i++) {
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return difference === 0;
}

function cookieValue(request: Request): string | null {
  const cookies = request.headers.get("Cookie") || "";

  const match = cookies.match(
    /(?:^|;\s*)ls_session=([a-f0-9]{64})(?:;|$)/
  );

  return match?.[1] || null;
}

function cookieHeader(
  token: string,
  url: URL,
  maxAge: number
): string {
  const secure =
    url.protocol === "https:" ? "; Secure" : "";

  return (
    `${COOKIE}=${token}; HttpOnly; Path=/; ` +
    `SameSite=Strict; Max-Age=${maxAge}${secure}`
  );
}

async function createSession(
  env: Env,
  userId: number,
  url: URL
): Promise<string> {
  const token = randomHex(32);
  const tokenHash = await sha256(token);

  await env.DB.prepare(`
    INSERT INTO sessions
      (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `)
    .bind(
      tokenHash,
      userId,
      Date.now() + SESSION_SECONDS * 1000
    )
    .run();

  return cookieHeader(
    token,
    url,
    SESSION_SECONDS
  );
}

async function getUser(
  request: Request,
  env: Env
): Promise<User | null> {
  const token = cookieValue(request);

  if (!token) return null;


  return env.DB.prepare(`
    SELECT
      u.id,
      u.display_name,
      u.email,
      CASE
        WHEN o.user_id IS NOT NULL THEN 'owner'
        ELSE u.role
      END AS role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN owner_accounts o ON o.user_id = u.id
    WHERE s.token_hash = ?
      AND s.expires_at > ?
  `)
  .bind(await sha256(token), Date.now())
  .first<User>();

}

async function hasGoogleLinked(
  db: D1Database,
  userId: number
): Promise<boolean> {
  const row = await db.prepare(
    "SELECT 1 AS linked FROM firebase_identities WHERE user_id = ? LIMIT 1"
  ).bind(userId).first<{ linked: number }>();

  return Boolean(row?.linked);
}


// Throttle failed logins by address and account without exposing whether an email exists.
// Uses the existing password_reset_limits table as a generic rate-limit store.
async function loginLimitKeys(request: Request, email: string): Promise<string[]> {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  return Promise.all([
    sha256("login-ip:" + ip),
    sha256("login-account:" + email),
  ]);
}
async function tooManyLogins(db: D1Database, keys: string[]): Promise<boolean> {
  const now = Date.now();
  for (let i = 0; i < keys.length; i++) {
    const entry = await db.prepare(
      "SELECT window_started,counter FROM password_reset_limits WHERE key_hash=?"
    ).bind(keys[i]).first<{window_started:number;counter:number}>();
    if (entry && now - entry.window_started < 15 * 60_000 && entry.counter >= (i === 0 ? 20 : 8)) return true;
  }
  return false;
}
async function recordFailedLogin(db: D1Database, keys: string[]): Promise<void> {
  const now = Date.now();
  for (const key of keys) {
    await db.prepare(`INSERT INTO password_reset_limits(key_hash,window_started,counter)
      VALUES(?,?,1)
      ON CONFLICT(key_hash) DO UPDATE SET
      counter=CASE WHEN excluded.window_started-window_started>=900000 THEN 1 ELSE counter+1 END,
      window_started=CASE WHEN excluded.window_started-window_started>=900000 THEN excluded.window_started ELSE window_started END`
    ).bind(key,now).run();
  }
}

function correctOrigin(
  request: Request,
  url: URL
): boolean {
  const origin = request.headers.get("Origin");

  const fetchSite = request.headers.get(
    "Sec-Fetch-Site"
  );

  if (origin && origin !== url.origin) {
    return false;
  }

  if (
    fetchSite &&
    fetchSite !== "same-origin" &&
    fetchSite !== "none"
  ) {
    return false;
  }

  return true;
}

function parseBook(
  value: unknown
): {
  value?: BookInput;
  message?: string;
} {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {
      message: "Data buku harus objek JSON.",
    };
  }

  const raw = value as Record<string, unknown>;

  const title =
    typeof raw.title === "string"
      ? raw.title.trim()
      : "";

  const author =
    typeof raw.author === "string"
      ? raw.author.trim()
      : "";

  const isbn =
    typeof raw.isbn === "string"
      ? raw.isbn
          .replace(/[\s-]/g, "")
          .toUpperCase()
      : "";

  const category =
    typeof raw.category === "string"
      ? raw.category.trim()
      : "";

  const stock = raw.stock;
  const synopsis = typeof raw.synopsis === "string" ? raw.synopsis.trim() : "";
  const pageCount = raw.page_count === undefined || raw.page_count === null || raw.page_count === ""
    ? null : raw.page_count;
  const replacementPrice = raw.replacement_price_idr === undefined || raw.replacement_price_idr === null || raw.replacement_price_idr === "" ? null : raw.replacement_price_idr;

  if (replacementPrice !== null &&
    (typeof replacementPrice !== "number" || !Number.isInteger(replacementPrice) ||
     replacementPrice < 1000 || replacementPrice > 100000000))
    return { message: "Harga penggantian harus rupiah bulat Rp1.000–Rp100.000.000, atau dikosongkan." };
  if (synopsis.length > 3000) return { message: "Sinopsis maksimal 3000 karakter." };
  if (pageCount !== null &&
    (typeof pageCount !== "number" || !Number.isInteger(pageCount) ||
     pageCount < 1 || pageCount > 10000)) {
    return { message: "Jumlah halaman harus angka bulat 1–10000 atau dikosongkan." };
  }

  if (!title || title.length > 200) {
    return {
      message:
        "Judul wajib diisi (maksimal 200 karakter).",
    };
  }

  if (!author || author.length > 150) {
    return {
      message:
        "Penulis wajib diisi (maksimal 150 karakter).",
    };
  }

  if (!/^(?:\d{13}|\d{9}[\dX])$/.test(isbn)) {
    return {
      message:
        "ISBN harus berformat 10 atau 13 karakter; kode internal belum didukung.",
    };
  }

  if (!category || category.length > 80) {
    return {
      message: "Kategori tidak valid.",
    };
  }

  if (
    typeof stock !== "number" ||
    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > 10000
  ) {
    return {
      message: "Stok harus angka bulat 0â€“10000.",
    };
  }

  return {
    value: {
      title,
      author,
      isbn,
      category,
      stock,
      synopsis,
      page_count: pageCount as number | null,
      replacement_price_idr: replacementPrice as number | null,
    },
  };
}

function imageLooksValid(
  bytes: Uint8Array,
  type: string
): boolean {
  if (type === "image/jpeg") {
    return (
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[2] === 255
    );
  }

  if (type === "image/png") {
    return (
      bytes[0] === 137 &&
      bytes[1] === 80 &&
      bytes[2] === 78 &&
      bytes[3] === 71
    );
  }

  if (type === "image/webp") {
    return (
      String.fromCharCode(...bytes.slice(0, 4)) ===
        "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) ===
        "WEBP"
    );
  }

  return false;
}


// PASSWORD RECOVERY HELPERS

type PasswordResetEnv = Env & {
  PASSWORD_RESET_SECRET?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
};

const RESET_TTL = 5 * 60 * 1000;
const RESET_COOLDOWN = 60 * 1000;
const RESET_WINDOW = 15 * 60 * 1000;

function resetEmail(value: unknown): string {
  return typeof value === "string"
    ? value.trim().toLowerCase()
    : "";
}

function isLocalRequest(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

function resetEnv(env: Env): PasswordResetEnv {
  return env as PasswordResetEnv;
}

async function resetHmac(
  env: Env,
  input: string
): Promise<string> {
  const secret = resetEnv(env).PASSWORD_RESET_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("PASSWORD_RESET_SECRET missing");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(input)
  );

  return hex(new Uint8Array(digest));
}

function createOtp(): string {
  const numbers = new Uint32Array(1);

  const max =
    Math.floor(4294967296 / 1000000) * 1000000;

  do {
    crypto.getRandomValues(numbers);
  } while (numbers[0] >= max);

  return String(numbers[0] % 1000000)
    .padStart(6, "0");
}

async function resetRateLimit(
  env: Env,
  request: Request,
  action: "request" | "confirm"
): Promise<boolean> {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    "local-test";

  const key = await resetHmac(
    env,
    action + ":" + ip
  );

  const now = Date.now();

  await env.DB.prepare(
    "INSERT INTO password_reset_limits " +
    "(key_hash, window_started, counter) " +
    "VALUES (?, ?, 1) " +
    "ON CONFLICT(key_hash) DO UPDATE SET " +
    "counter = CASE WHEN " +
    "excluded.window_started - window_started >= ? " +
    "THEN 1 ELSE counter + 1 END, " +
    "window_started = CASE WHEN " +
    "excluded.window_started - window_started >= ? " +
    "THEN excluded.window_started " +
    "ELSE window_started END"
  )
    .bind(key, now, RESET_WINDOW, RESET_WINDOW)
    .run();

  const row = await env.DB.prepare(
    "SELECT counter FROM password_reset_limits " +
    "WHERE key_hash = ?"
  )
    .bind(key)
    .first<{ counter: number }>();

  const maximum =
    action === "request" ? 10 : 30;

  return (row?.counter || 0) <= maximum;
}

async function sendResetEmail(
  env: Env,
  email: string,
  code: string,
  url: URL
): Promise<"email" | "local" | false> {
  const config = resetEnv(env);
  const local = isLocalRequest(url);

  // The development fallback is deliberately only used when NO mail provider
  // is configured. Once Resend is configured, a delivery failure must not
  // silently fall back to logging an OTP.
  if (!config.RESEND_API_KEY || !config.MAIL_FROM) {
    if (!local) return false;
    console.log("[LEMBARASMART LOCAL] Kode reset untuk " + email + ": " + code);
    return "local";
  }

  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.MAIL_FROM,
        to: [email],
        subject: "Kode pemulihan akun LembaraSmart",
        text: "Halo,\n\nKode OTP untuk mengatur ulang password LembaraSmart: " +
          code + "\n\nKode berlaku 5 menit. Jangan bagikan kepada siapa pun. " +
          "Abaikan email ini jika kamu tidak meminta reset password.\n",
      }),
    });
    if (!result.ok) {
      // Resend can reject an OTP while the public recovery endpoint still
      // returns an anti-enumeration response. Keep diagnostics in Worker logs.
      // Never log OTP values, recipient email addresses or API keys.
      const reason = result.status === 403 && /@resend\.dev\b/i.test(config.MAIL_FROM)
        ? "test sender limited to the Resend account's own email or domain unverified"
        : result.status === 401
          ? "API key rejected"
          : result.status === 429
            ? "rate limit or sending quota exceeded"
            : result.status === 403
              ? "sender/domain not authorized"
              : "provider rejected the request";
      console.error("LembaraSmart reset OTP Resend rejected:", result.status, reason);
      return false;
    }
    // HTTP 2xx means Resend accepted the request, not mailbox delivery.
    console.info("LembaraSmart reset OTP accepted by email provider.");
    return "email";
  } catch (error) {
    console.error("Email reset gagal dikirim:", error);
    return false;
  }
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runDueReminders(env));
  },
  async fetch(
    request: Request,
    env: Env
  ): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      // Tolak perubahan data lintas origin.
      if (
        ["POST", "PATCH", "PUT", "DELETE"].includes(
          method
        ) &&
        !correctOrigin(request, url)
      ) {
        return fail(
          "Permintaan lintas origin ditolak.",
          403
        );
      }

      // --------------------------------------
      // HEALTH CHECK
      // --------------------------------------
      if (
        method === "GET" &&
        path === "/api/health"
      ) {
        return json({
          success: true,
          message: "LembaraSmart API berjalan",
        });
      }

      // Firebase Google: verifikasi signature token dan pertahankan role D1.
      const google = await firebaseGoogleRoute(
        request, env, url,
        () => getUser(request, env),
        (id) => createSession(env, id, url)
      );
      if (google) return google;

      // Pendaftaran baru diverifikasi via email OTP sebelum user dibuat.
      const registration = await registrationRoute(
        request, env, url, (id) => createSession(env, id, url)
      );
      if (registration) return registration;

      // Complete password-based login only after the email OTP is verified.
      const emailLoginConfirmation = await verifyEmailLoginOtpRoute(
        request, env, url, (userId) => createSession(env,userId,url)
      );
      if (emailLoginConfirmation) return emailLoginConfirmation;

      // --------------------------------------
      // LOGIN
      // --------------------------------------
      if (
        method === "POST" &&
        path === "/api/auth/login"
      ) {
        const body = await request
          .json()
          .catch(() => null) as
          | Record<string, unknown>
          | null;

        const email =
          typeof body?.email === "string"
            ? body.email.trim().toLowerCase()
            : "";

        const password =
          typeof body?.password === "string"
            ? body.password
            : "";

        if (!email || !password) {
          return fail(
            "Isi email dan kata sandi."
          );
        }

        if (isDemoEmail(email) && !isDirectLocalRequest(request, url)) {
          return fail("Akun dummy hanya dapat digunakan melalui localhost.", 403);
        }

        // Apply limits before costly PBKDF2 comparison.
        const loginKeys = await loginLimitKeys(request, email);
        if (await tooManyLogins(env.DB, loginKeys)) {
          return fail("Terlalu banyak percobaan login. Coba lagi dalam 15 menit.", 429);
        }

        const account = await env.DB.prepare(
          "SELECT u.id, u.display_name, u.email, " +
          "CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role, " +
          "u.password_hash, u.password_salt " +
          "FROM users u LEFT JOIN owner_accounts o ON o.user_id = u.id " +
          "WHERE u.email = ?"
        )
          .bind(email)
          .first<Account>();

        if (
          !account ||
          !constantTimeEqual(
            await passwordHash(
              password,
              account.password_salt
            ),
            account.password_hash
          )
        ) {
          await recordFailedLogin(env.DB, loginKeys);
          return fail(
            "Email atau kata sandi salah.",
            401
          );
        }

        // Successful password authentication clears account-specific failures.
        await env.DB.prepare("DELETE FROM password_reset_limits WHERE key_hash=?")
          .bind(loginKeys[1]).run();

        // OTP is opt-in so existing deployments cannot be locked out until
        // Resend and required D1 migration have been configured. Google OAuth
        // already verifies its own provider identity.
        if (emailLoginOtpEnabled(env) && !isDemoEmail(account.email)) {
          return requestEmailLoginOtp(request,env,url,account.id,account.email);
        }

        const sessionCookie =
          await createSession(
            env,
            account.id,
            url
          );

        const user: User = {
          id: account.id,
          display_name: account.display_name,
          email: account.email,
          role: account.role,
        };

        return json(
          {
            success: true,
            user,
            setup_required: await accountSetupRequired(env.DB, account.id),
            google_linked: await hasGoogleLinked(env.DB, account.id),
          },
          200,
          {
            "Set-Cookie": sessionCookie,
          }
        );
      }

      // --------------------------------------
      // LOGOUT
      // --------------------------------------
      if (
        method === "POST" &&
        path === "/api/auth/logout"
      ) {
        const token = cookieValue(request);

        if (token) {
          await env.DB.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
          `)
            .bind(await sha256(token))
            .run();
        }

        return json(
          { success: true },
          200,
          {
            "Set-Cookie": cookieHeader(
              "",
              url,
              0
            ),
          }
        );
      }

      // --------------------------------------

      // PASSWORD RECOVERY ROUTES

      if (
        method === "POST" &&
        path === "/api/auth/forgot-password"
      ) {
        const config = resetEnv(env);
        const local = isLocalRequest(url);

        if (
          !config.PASSWORD_RESET_SECRET ||
          config.PASSWORD_RESET_SECRET.length < 32
        ) {
          return fail(
            "Pemulihan password belum dikonfigurasi.",
            503
          );
        }

        if (
          !local &&
          (!config.RESEND_API_KEY || !config.MAIL_FROM)
        ) {
          return fail(
            "Pengiriman OTP belum aktif. Periksa RESEND_API_KEY dan MAIL_FROM di .dev.vars folder LembaraSmart yang sedang berjalan, lalu restart npm run dev.",
            503
          );
        }

        const raw = await request.json()
          .catch(() => null) as {
            email?: unknown;
          } | null;

        const email = resetEmail(raw?.email);

        if (
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
          return fail("Masukkan email yang valid.");
        }

        if (
          !(await resetRateLimit(
            env,
            request,
            "request"
          ))
        ) {
          return fail(
            "Terlalu banyak permintaan. Coba lagi nanti.",
            429
          );
        }

        // Keep identical responses for known/unknown addresses to prevent
        // revealing registered accounts. Delivery describes the configured
        // channel, not whether a specific account exists.
        const delivery = local && (!config.RESEND_API_KEY || !config.MAIL_FROM)
          ? "local" : "email";
        const genericMessage = delivery === "local"
          ? "Mode pengujian: jika email terdaftar, kode OTP ada di terminal Worker (bukan Gmail)."
          : "Jika email terdaftar, cek Inbox atau Spam untuk kode pemulihan dalam beberapa menit.";

        const account = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ?"
        )
          .bind(email)
          .first<{ id: number }>();

        if (!account) {
          return json({
            success: true,
            message: genericMessage,
            delivery,
          });
        }

        const now = Date.now();

        const previous = await env.DB.prepare(
          "SELECT last_sent_at " +
          "FROM password_reset_codes " +
          "WHERE user_id = ?"
        )
          .bind(account.id)
          .first<{ last_sent_at: number }>();

        // A logged-in member can receive the actual cooldown status for
        // their own account; never reveal it for arbitrary email addresses.
        const authenticated = await getUser(request, env);
        const selfRecovery = authenticated?.id === account.id;
        if (
          previous &&
          now - previous.last_sent_at < RESET_COOLDOWN
        ) {
          return json({
            success: true,
            message: selfRecovery
              ? "Kode sebelumnya baru diminta. Tunggu 60 detik sebelum meminta kode baru, lalu periksa Inbox dan Spam."
              : genericMessage,
            delivery,
          });
        }

        const code = createOtp();

        const hash = await resetHmac(
          env,
          account.id + ":" + code
        );

        await env.DB.prepare(
          "INSERT INTO password_reset_codes " +
          "(user_id, code_hash, expires_at, " +
          "attempts, last_sent_at) " +
          "VALUES (?, ?, ?, 0, ?) " +
          "ON CONFLICT(user_id) DO UPDATE SET " +
          "code_hash = excluded.code_hash, " +
          "expires_at = excluded.expires_at, " +
          "attempts = 0, " +
          "last_sent_at = excluded.last_sent_at"
        )
          .bind(
            account.id,
            hash,
            now + RESET_TTL,
            now
          )
          .run();

        const sent = await sendResetEmail(
          env,
          email,
          code,
          url
        );

        if (!sent) {
          // Do not disclose whether an arbitrary email address is registered.
          // Only an authenticated member resetting their OWN email may learn
          // that Resend rejected the send; this session already proves account ownership.
          await env.DB.prepare(
            "DELETE FROM password_reset_codes " +
            "WHERE user_id = ? AND code_hash = ?"
          )
            .bind(account.id, hash)
            .run();
          if (selfRecovery) {
            return fail(
              "Kode OTP belum terkirim. Resend menolak permintaan atau mengalami gangguan. Jika memakai onboarding@resend.dev, gunakan email akun Resend untuk pengujian; untuk Gmail lain, verifikasi domain pengirim di Resend. Periksa Resend > Logs.",
              502
            );
          }
        }

        return json({
          success: true,
          message: selfRecovery && sent === "email"
            ? "Resend sudah menerima permintaan pengiriman OTP. Ini belum menjamin email masuk ke Inbox; periksa juga Spam dan status Delivered pada Resend > Emails."
            : genericMessage,
          delivery,
        });
      }

      if (
        method === "POST" &&
        path === "/api/auth/reset-password"
      ) {
        const config = resetEnv(env);

        if (
          !config.PASSWORD_RESET_SECRET ||
          config.PASSWORD_RESET_SECRET.length < 32
        ) {
          return fail(
            "Pemulihan password belum dikonfigurasi.",
            503
          );
        }

        if (
          !(await resetRateLimit(
            env,
            request,
            "confirm"
          ))
        ) {
          return fail(
            "Terlalu banyak percobaan. Coba lagi nanti.",
            429
          );
        }

        const raw = await request.json()
          .catch(() => null) as {
            email?: unknown;
            code?: unknown;
            password?: unknown;
          } | null;

        const email = resetEmail(raw?.email);

        const code =
          typeof raw?.code === "string"
            ? raw.code.trim()
            : "";

        const password =
          typeof raw?.password === "string"
            ? raw.password
            : "";

        if (
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          !/^\d{6}$/.test(code) ||
          password.length < 10 ||
          password.length > 128
        ) {
          return fail(
            "Isi email, kode 6 digit, dan " +
            "password baru 10-128 karakter."
          );
        }

        const account = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ?"
        )
          .bind(email)
          .first<{ id: number }>();

        if (!account) {
          return fail(
            "Kode salah atau kedaluwarsa."
          );
        }

        const reset = await env.DB.prepare(
          "SELECT code_hash, expires_at, attempts " +
          "FROM password_reset_codes " +
          "WHERE user_id = ?"
        )
          .bind(account.id)
          .first<{
            code_hash: string;
            expires_at: number;
            attempts: number;
          }>();

        if (
          !reset ||
          reset.expires_at <= Date.now() ||
          reset.attempts >= 5
        ) {
          return fail(
            "Kode salah atau kedaluwarsa."
          );
        }

        const expected = await resetHmac(
          env,
          account.id + ":" + code
        );

        if (
          !constantTimeEqual(
            expected,
            reset.code_hash
          )
        ) {
          await env.DB.prepare(
            "UPDATE password_reset_codes " +
            "SET attempts = attempts + 1 " +
            "WHERE user_id = ? AND attempts < 5"
          )
            .bind(account.id)
            .run();

          return fail(
            "Kode salah atau kedaluwarsa."
          );
        }

        const salt = randomHex(16);
        const hash = await passwordHash(
          password,
          salt
        );

        const consumed = await env.DB.prepare(
          "DELETE FROM password_reset_codes " +
          "WHERE user_id = ? " +
          "AND code_hash = ? " +
          "AND expires_at > ? " +
          "AND attempts < 5"
        )
          .bind(
            account.id,
            expected,
            Date.now()
          )
          .run();

        if (!consumed.meta.changes) {
          return fail(
            "Kode salah atau sudah digunakan."
          );
        }

        await env.DB.batch([
          env.DB.prepare(
            "UPDATE users " +
            "SET password_hash = ?, " +
            "password_salt = ? WHERE id = ?"
          ).bind(
            hash,
            salt,
            account.id
          ),

          env.DB.prepare(
            "DELETE FROM sessions WHERE user_id = ?"
          ).bind(account.id),
        ]);

        return json({
          success: true,
          message:
            "Password berhasil diganti. " +
            "Silakan login kembali.",
        });
      }

      // SELF-SERVICE ACCOUNT PROFILE. Never accept role/email/user_id from clients.
      // The HTTP-only D1 session identifies the account being updated.
      if (
        (path === "/api/account/profile" && (method === "GET" || method === "PATCH")) ||
        (path === "/api/account/password" && method === "POST")
      ) {
        const viewer = await getUser(request, env);
        if (!viewer || (isDemoEmail(viewer.email) && !isDirectLocalRequest(request, url))) {
          return fail("Masuk ke akun LembaraSmart dahulu.", 401);
        }
        if (await accountSetupRequired(env.DB, viewer.id)) {
          return fail("Selesaikan aktivasi akun sebelum mengubah profil.", 403);
        }

        if (path === "/api/account/profile" && method === "GET") {
          const passwordRecord = await env.DB.prepare(
            "SELECT password_hash FROM users WHERE id=?"
          ).bind(viewer.id).first<{ password_hash: string }>();
          return json({
            success: true,
            user: viewer,
            has_password: Boolean(passwordRecord && /^[a-f0-9]{64}$/i.test(passwordRecord.password_hash)),
            google_linked: await hasGoogleLinked(env.DB, viewer.id),
          });
        }

        const body = await request.json().catch(() => null) as Record<string,unknown> | null;
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return fail("Data formulir tidak valid.");
        }

        if (path === "/api/account/profile") {
          const displayName = typeof body.display_name === "string"
            ? body.display_name.trim().replace(/\s+/g, " ") : "";
          if (displayName.length < 2 || displayName.length > 50) {
            return fail("Nama profil harus 2-50 karakter.");
          }
          const updated = await env.DB.prepare(
            "UPDATE users SET display_name=? WHERE id=?"
          ).bind(displayName,viewer.id).run();
          if (!updated.meta.changes) return fail("Profil tidak ditemukan.",404);
          return json({
            success:true, message:"Nama profil berhasil diperbarui.",
            user:{...viewer,display_name:displayName},
          });
        }

        const currentPassword = typeof body.current_password === "string"
          ? body.current_password : "";
        const nextPassword = typeof body.new_password === "string"
          ? body.new_password : "";
        if (nextPassword.length < 10 || nextPassword.length > 128) {
          return fail("Password baru harus terdiri dari 10-128 karakter.");
        }
        if (!currentPassword) return fail("Masukkan password LembaraSmart saat ini.");
        const currentRecord = await env.DB.prepare(
          "SELECT password_hash,password_salt FROM users WHERE id=?"
        ).bind(viewer.id).first<{password_hash:string;password_salt:string}>();
        if (!currentRecord) return fail("Akun tidak ditemukan.",404);
        if (!/^[a-f0-9]{64}$/i.test(currentRecord.password_hash)) {
          return fail("Akun Google ini belum memiliki password LembaraSmart. Buat password dengan verifikasi email OTP, bukan password Google.",409);
        }
        const keys = await loginLimitKeys(request,viewer.email);
        if (await tooManyLogins(env.DB,keys)) {
          return fail("Terlalu banyak percobaan. Coba lagi dalam 15 menit.",429);
        }
        const candidate = await passwordHash(currentPassword,currentRecord.password_salt);
        if (!constantTimeEqual(candidate,currentRecord.password_hash)) {
          await recordFailedLogin(env.DB,keys);
          return fail("Password LembaraSmart saat ini salah.",401);
        }
        if (currentPassword === nextPassword) {
          return fail("Password baru harus berbeda dari password sebelumnya.");
        }
        const salt = randomHex(16);
        const hashed = await passwordHash(nextPassword,salt);
        await env.DB.batch([
          env.DB.prepare("UPDATE users SET password_hash=?,password_salt=? WHERE id=?")
            .bind(hashed,salt,viewer.id),
          env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(viewer.id),
          env.DB.prepare("DELETE FROM password_reset_codes WHERE user_id=?").bind(viewer.id),
        ]);
        await env.DB.prepare("DELETE FROM password_reset_limits WHERE key_hash=?")
          .bind(keys[1]).run();
        return json({
          success:true,
          message:"Password LembaraSmart berhasil diubah. Semua sesi lama telah ditutup. Silakan masuk kembali.",
        },200,{"Set-Cookie":cookieHeader("",url,0)});
      }

      // CURRENT USER
      // --------------------------------------
      if (
        method === "GET" &&
        path === "/api/auth/me"
      ) {
        const sessionUser = await getUser(request, env);
        const currentUser = sessionUser && isDemoEmail(sessionUser.email) &&
          !isDirectLocalRequest(request, url) ? null : sessionUser;

        return json({
          success: true,
          user: currentUser,
          setup_required: currentUser ? await accountSetupRequired(env.DB, currentUser.id) : false,
          google_linked: currentUser
            ? await hasGoogleLinked(env.DB, currentUser.id)
            : false,
        });
      }

      // --------------------------------------
      // MENAMPILKAN SAMPUL DARI KV
      // --------------------------------------
      const coverMatch = path.match(
        /^\/api\/covers\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/
      );

      if (
        method === "GET" &&
        coverMatch
      ) {
        const key = coverMatch[1];

        const image =
          await env.BOOK_COVERS.get(
            key,
            "arrayBuffer"
          );

        if (!image) {
          return fail(
            "Sampul tidak ditemukan.",
            404
          );
        }

        const extension = key
          .split(".")
          .pop();

        const contentType =
          extension === "png"
            ? "image/png"
            : extension === "webp"
              ? "image/webp"
              : "image/jpeg";

        return new Response(image, {
          headers: {
            "Content-Type": contentType,
            "X-Content-Type-Options":
              "nosniff",
            "Cache-Control":
              "public, max-age=3600",
          },
        });
      }

      // --------------------------------------
      // KATALOG PUBLIK
      // --------------------------------------
      if (
        method === "GET" &&
        path === "/api/books"
      ) {
        const result =
          await env.DB.prepare(`
            SELECT
              id,
              title,
              author,
              isbn,
              category,
              stock,
              synopsis,
              page_count,
              replacement_price_idr,
              cover_url,
              archived_at
            FROM books
            WHERE archived_at IS NULL
            ORDER BY id DESC
          `).all<Book>();

        return json({
          success: true,
          data: result.results,
          total: result.results.length,
        });
      }

      // Semua endpoint berikut membutuhkan login.
      const user = await getUser(
        request,
        env
      );

      if (!user) {
        return fail(
          "Silakan login terlebih dahulu.",
          401
        );
      }
      if (isDemoEmail(user.email) && !isDirectLocalRequest(request, url)) {
        return fail("Akun dummy hanya dapat digunakan melalui localhost.", 403);
      }

      const setup = await accountSetupRoute(request, env, url, user);
      if (setup) return setup;
      // Akun staff demo belum punya hak operasional sampai email & password diganti.
      if (await accountSetupRequired(env.DB, user.id)) {
        return fail("Selesaikan aktivasi akun: verifikasi email baru dan ganti password dahulu.", 403);
      }

      const adminInvite = await adminInvitationsRoute(request, env, user, url);
      if (adminInvite) return adminInvite;

      // QR, permohonan buku fisik, dan pengembalian; otorisasi dari sesi D1.
      const noticeResponse = await notificationsRoute(request, env.DB, user, url);
      if (noticeResponse) return noticeResponse;

      const rackResponse = await rackRoute(request, env, user, url);
      if (rackResponse) return rackResponse;

      const payments = await libraryPaymentsRoute(request, env, user, url);
      if (payments) return payments;

      const membership = await memberCirculationRoute(request, env, user, url);
      if (membership) return membership;

      const circulation = await circulationRoute(request, env, user, url);
      if (circulation) return circulation;

      // OWNER: MELIHAT SEMUA PENGGUNA
      if (method === "GET" && path === "/api/owner/users") {
        if (user.role !== "owner") {
          return fail(
            "Hanya Owner yang dapat melihat daftar akun.",
            403
          );
        }

        const result = await env.DB.prepare(
          "SELECT u.id, u.display_name, u.email, u.created_at, " +
          "CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role " +
          "FROM users u LEFT JOIN owner_accounts o ON o.user_id = u.id " +
          "ORDER BY u.id ASC"
        ).all();

        return json({
          success: true,
          data: result.results,
        });
      }

      // OWNER: UBAH USER MENJADI ADMIN / SEBALIKNYA
      const roleMatch = path.match(
        /^\/api\/owner\/users\/([1-9]\d*)\/role$/
      );

      if (method === "PATCH" && roleMatch) {
        if (user.role !== "owner") {
          return fail(
            "Hanya Owner yang dapat mengubah role.",
            403
          );
        }

        const targetId = Number(roleMatch[1]);

        const body = await request.json().catch(() => null) as
          | { role?: unknown }
          | null;

        const nextRole = body?.role;

        if (nextRole !== "admin" && nextRole !== "user") {
          return fail(
            "Role yang diizinkan hanya admin atau user."
          );
        }

        if (targetId === user.id) {
          return fail(
            "Role Owner utama tidak bisa diubah sendiri.",
            403
          );
        }

        const target = await env.DB.prepare(
          "SELECT u.id, u.display_name, " +
          "CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role " +
          "FROM users u LEFT JOIN owner_accounts o ON o.user_id = u.id " +
          "WHERE u.id = ?"
        )
          .bind(targetId)
          .first<{
            id: number;
            display_name: string;
            role: Role;
          }>();

        if (!target) {
          return fail("Pengguna tidak ditemukan.", 404);
        }

        if (target.role === "owner") {
          return fail(
            "Akun Owner utama tidak dapat diubah.",
            403
          );
        }

        const updated = await env.DB.prepare(
          "UPDATE users SET role = ? WHERE id = ? " +
          "AND NOT EXISTS (SELECT 1 FROM owner_accounts WHERE user_id = ?)"
        )
          .bind(nextRole, targetId, targetId)
          .run();

        if (!updated.meta.changes) {
          return fail(
            "Akun tidak dapat diperbarui.",
            409
          );
        }
        if (nextRole === "admin") {
          try { await backfillPendingStaffNotifications(env.DB,targetId); }
          catch { console.error("Gagal menyiapkan notifikasi Admin yang baru dipromosikan."); }
        }

        return json({
          success: true,
          message:
            nextRole === "admin"
              ? "Akun berhasil dijadikan Admin."
              : "Akses Admin berhasil dicabut.",
        });
      }

      // --------------------------------------
      // GET FAVORITES
      // --------------------------------------
      if (
        method === "GET" &&
        path === "/api/favorites"
      ) {
        const result =
          await env.DB.prepare(`
            SELECT
              b.id,
              b.title,
              b.author,
              b.isbn,
              b.category,
              b.stock,
              b.synopsis,
              b.page_count,
              b.cover_url,
              b.archived_at
            FROM favorites f
            JOIN books b
              ON b.id = f.book_id
            WHERE f.user_id = ?
              AND b.archived_at IS NULL
            ORDER BY
              f.created_at DESC,
              b.id DESC
          `)
            .bind(user.id)
            .all<Book>();

        return json({
          success: true,
          data: result.results,
        });
      }

      // --------------------------------------
      // ADD / REMOVE FAVORITE
      // --------------------------------------
      const favoriteMatch = path.match(
        /^\/api\/favorites\/([1-9]\d*)$/
      );

      if (
        favoriteMatch &&
        method === "POST"
      ) {
        const bookId = Number(
          favoriteMatch[1]
        );

        const exists =
          await env.DB.prepare(`
            SELECT id
            FROM books
            WHERE id = ?
              AND archived_at IS NULL
          `)
            .bind(bookId)
            .first();

        if (!exists) {
          return fail(
            "Buku tidak ditemukan atau sedang diarsipkan.",
            404
          );
        }

        await env.DB.prepare(`
          INSERT OR IGNORE INTO favorites
            (user_id, book_id)
          VALUES (?, ?)
        `)
          .bind(user.id, bookId)
          .run();

        return json({
          success: true,
          message:
            "Buku ditambahkan ke favorit.",
        });
      }

      if (
        favoriteMatch &&
        method === "DELETE"
      ) {
        await env.DB.prepare(`
          DELETE FROM favorites
          WHERE user_id = ?
            AND book_id = ?
        `)
          .bind(
            user.id,
            Number(favoriteMatch[1])
          )
          .run();

        return json({
          success: true,
          message:
            "Buku dihapus dari favorit.",
        });
      }

      // ======================================
      // SEMUA FITUR DI BAWAH KHUSUS ADMIN
      // ======================================
      if (user.role !== "admin" && user.role !== "owner") {
        return fail(
          "Hanya admin dan owner yang boleh melakukan operasi ini.",
          403
        );
      }

      // --------------------------------------
      // GET SEMUA BUKU UNTUK ADMIN
      // --------------------------------------
      if (
        method === "GET" &&
        path === "/api/admin/books"
      ) {
        const result =
          await env.DB.prepare(`
            SELECT
              id,
              title,
              author,
              isbn,
              category,
              stock,
              synopsis,
              page_count,
              replacement_price_idr,
              cover_url,
              archived_at
            FROM books
            ORDER BY id DESC
          `).all<Book>();

        return json({
          success: true,
          data: result.results,
        });
      }

      // --------------------------------------
      // ADMIN: TAMBAH BUKU
      // --------------------------------------
      if (
        method === "POST" &&
        path === "/api/books"
      ) {
        const raw = await request
          .json()
          .catch(() => null);

        const parsed = parseBook(raw);

        if (!parsed.value) {
          return fail(
            parsed.message ||
              "Data buku tidak valid."
          );
        }

        const {
          title,
          author,
          isbn,
          category,
          stock,
          synopsis,
          page_count,
          replacement_price_idr,
        } = parsed.value;

        try {
          const inserted =
            await env.DB.prepare(`
              INSERT INTO books
                (
                  title,
                  author,
                  isbn,
                  category,
                  stock,
                  synopsis,
                  page_count,
                  replacement_price_idr
                )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `)
              .bind(
                title,
                author,
                isbn,
                category,
                stock,
                synopsis,
                page_count,
                replacement_price_idr
              )
              .run();

          return json(
            {
              success: true,
              message:
                "Buku ditambahkan.",
              id: inserted.meta.last_row_id,
            },
            201
          );
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.includes(
              "UNIQUE constraint failed"
            )
          ) {
            return fail(
              "ISBN sudah digunakan.",
              409
            );
          }

          throw error;
        }
      }

      // --------------------------------------
      // ADMIN: EDIT BUKU
      // --------------------------------------
      const editMatch = path.match(
        /^\/api\/books\/([1-9]\d*)$/
      );

      if (
        method === "PATCH" &&
        editMatch
      ) {
        const bookId = Number(
          editMatch[1]
        );

        const parsed = parseBook(
          await request
            .json()
            .catch(() => null)
        );

        if (!parsed.value) {
          return fail(
            parsed.message ||
              "Data buku tidak valid."
          );
        }

        const {
          title,
          author,
          isbn,
          category,
          stock,
          synopsis,
          page_count,
          replacement_price_idr,
        } = parsed.value;

        try {
          const updated =
            await env.DB.prepare(`
              UPDATE books
              SET
                title = ?,
                author = ?,
                isbn = ?,
                category = ?,
                stock = ?,
                synopsis = ?,
                page_count = ?,
                replacement_price_idr = ?,
                updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `)
              .bind(
                title,
                author,
                isbn,
                category,
                stock,
                synopsis,
                page_count,
                replacement_price_idr,
                bookId
              )
              .run();

          if (!updated.meta.changes) {
            return fail(
              "Buku tidak ditemukan.",
              404
            );
          }

          return json({
            success: true,
            message:
              "Data buku berhasil diperbarui.",
          });
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.includes(
              "UNIQUE constraint failed"
            )
          ) {
            return fail(
              "ISBN sudah digunakan buku lain.",
              409
            );
          }

          throw error;
        }
      }

      // --------------------------------------
      // ADMIN: ARSIP / PULIHKAN
      // --------------------------------------
      const archiveMatch = path.match(
        /^\/api\/books\/([1-9]\d*)\/(archive|restore)$/
      );

      if (
        method === "PATCH" &&
        archiveMatch
      ) {
        const id = Number(
          archiveMatch[1]
        );

        const archive =
          archiveMatch[2] === "archive";

        const result =
          await env.DB.prepare(`
            UPDATE books
            SET
              archived_at = ${
                archive
                  ? "CURRENT_TIMESTAMP"
                  : "NULL"
              },
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `)
            .bind(id)
            .run();

        if (!result.meta.changes) {
          return fail(
            "Buku tidak ditemukan.",
            404
          );
        }

        return json({
          success: true,
          message: archive
            ? "Buku diarsipkan."
            : "Buku dipulihkan.",
        });
      }

      // --------------------------------------
      // ADMIN: UPLOAD / GANTI SAMPUL
      // --------------------------------------
      const uploadMatch = path.match(
        /^\/api\/books\/([1-9]\d*)\/cover\/?$/
      );

      if (
        method === "POST" &&
        uploadMatch
      ) {
        const id = Number(
          uploadMatch[1]
        );

        const existing =
          await env.DB.prepare(`
            SELECT id, cover_url
            FROM books
            WHERE id = ?
          `)
            .bind(id)
            .first<{
              id: number;
              cover_url: string | null;
            }>();

        if (!existing) {
          return fail(
            "Buku tidak ditemukan.",
            404
          );
        }

        const data = await request
          .formData()
          .catch(() => null);

        const file = data?.get("cover");

        if (!(file instanceof File)) {
          return fail(
            "Pilih foto sampul terlebih dahulu."
          );
        }

        const extension =
          IMAGE_TYPES[file.type];

        if (!extension) {
          return fail(
            "Gunakan JPG, PNG, atau WebP."
          );
        }

        if (
          file.size < 1 ||
          file.size > MAX_IMAGE
        ) {
          return fail(
            "Ukuran gambar maksimal 2 MB."
          );
        }

        const buffer =
          await file.arrayBuffer();

        if (
          !imageLooksValid(
            new Uint8Array(buffer),
            file.type
          )
        ) {
          return fail(
            "Isi file gambar tidak sesuai format."
          );
        }

        const key =
          `${crypto.randomUUID()}.${extension}`;

        const coverUrl =
          `/api/covers/${key}`;

        await env.BOOK_COVERS.put(
          key,
          buffer
        );

        try {
          await env.DB.prepare(`
            UPDATE books
            SET
              cover_url = ?,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `)
            .bind(coverUrl, id)
            .run();
        } catch (error) {
          await env.BOOK_COVERS.delete(
            key
          );

          throw error;
        }

        if (
          existing.cover_url?.startsWith(
            "/api/covers/"
          )
        ) {
          try {
            await env.BOOK_COVERS.delete(
              existing.cover_url.slice(
                "/api/covers/".length
              )
            );
          } catch (error) {
            console.warn(
              "Sampul lama belum terhapus:",
              error
            );
          }
        }

        return json({
          success: true,
          message:
            "Sampul berhasil diunggah.",
          cover_url: coverUrl,
        });
      }

      return fail(
        "Endpoint tidak ditemukan.",
        404
      );
    } catch (error) {
      console.error(
        "LembaraSmart API error:",
        error
      );

      return fail(
        "Terjadi kesalahan server.",
        500
      );
    }
  },
};
