
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

// LembaraSmart Forgot Password Installer
// Jalankan SEKALI: node setup-forgot.cjs

const appFile = path.join("src", "App.tsx");
const workerFile = path.join("worker", "index.ts");
const componentFile = path.join("src", "ForgotPassword.tsx");
const cssFile = path.join("src", "ForgotPassword.css");
const migrationDir = "migrations";

function read(file) {
  if (!fs.existsSync(file)) {
    throw Error("File tidak ditemukan: " + file);
  }

  return fs.readFileSync(file, "utf8")
    .replace(/\r\n/g, "\n");
}

function replaceOne(text, before, after, label) {
  const count = text.split(before).length - 1;

  if (count !== 1) {
    throw Error(
      label + ": ditemukan " + count +
      " kali, seharusnya sekali. File belum diubah."
    );
  }

  return text.replace(before, after);
}

let app = read(appFile);
let worker = read(workerFile);

if (
  app.includes('import ForgotPassword from "./ForgotPassword";') ||
  worker.includes("PASSWORD RECOVERY ROUTES") ||
  fs.existsSync(componentFile) ||
  fs.existsSync(cssFile)
) {
  throw Error(
    "Fitur lupa password tampaknya sudah ada. " +
    "Jangan jalankan installer dua kali."
  );
}

// ========================================
// UPDATE APP.TSX
// ========================================

app = replaceOne(
  app,
  'import "./App.css";',
  'import "./App.css";\n' +
    'import ForgotPassword from "./ForgotPassword";',
  "Import ForgotPassword"
);

app = replaceOne(
  app,
  "export default function App() {",
  "export default function App() {\n" +
    "  const [forgotOpen, setForgotOpen] = useState(false);",
  "State ForgotPassword"
);

app = replaceOne(
  app,
  "        {/* FORM LOGIN / REGISTER */}",
  `        {forgotOpen && !user && (
          <ForgotPassword
            onBack={() => {
              setForgotOpen(false);
              setAuthMode("login");
              resetMessages();
            }}
          />
        )}

        {/* FORM LOGIN / REGISTER */}`,
  "Panel ForgotPassword"
);

app = replaceOne(
  app,
  '            <p className="form-switch">',
  `            {authMode === "login" && (
              <button
                className="forgot-link"
                type="button"
                onClick={() => {
                  resetMessages();
                  setAuthMode(null);
                  setForgotOpen(true);
                }}
              >
                Lupa password?
              </button>
            )}

            <p className="form-switch">`,
  "Tombol lupa password"
);

// ========================================
// WORKER: HELPER RESET PASSWORD
// ========================================

const helper = String.raw`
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
  return (
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1"
  );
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
): Promise<boolean> {
  const configuration = resetEnv(env);
  const local = isLocalRequest(url);

  if (local) {
    console.log(
      "[LEMBARASMART LOCAL] Kode reset untuk " +
      email + ": " + code
    );
  }

  if (
    !configuration.RESEND_API_KEY ||
    !configuration.MAIL_FROM
  ) {
    return local;
  }

  try {
    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " + configuration.RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: configuration.MAIL_FROM,
          to: [email],
          subject:
            "Kode Reset Password LembaraSmart",
          text:
            "Kode reset password LembaraSmart: " +
            code +
            "\nBerlaku 5 menit. " +
            "Jangan berikan kode ini kepada siapa pun.",
        }),
      }
    );

    if (!response.ok) {
      console.error(
        "Email provider error:",
        response.status
      );
    }

    return response.ok || local;
  } catch (error) {
    console.error(
      "Gagal mengirim email reset:",
      error
    );

    return local;
  }
}

`;

// ========================================
// WORKER: ENDPOINT LUPA PASSWORD
// ========================================

const routes = String.raw`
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
            "Pengiriman email belum dikonfigurasi.",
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

        const genericMessage =
          local && !config.RESEND_API_KEY
            ? "Mode lokal: jika email terdaftar, " +
              "lihat kode di terminal npm run dev."
            : "Jika email terdaftar, " +
              "kode pemulihan akan dikirim.";

        const account = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ?"
        )
          .bind(email)
          .first<{ id: number }>();

        if (!account) {
          return json({
            success: true,
            message: genericMessage,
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

        if (
          previous &&
          now - previous.last_sent_at < RESET_COOLDOWN
        ) {
          return json({
            success: true,
            message: genericMessage,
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
          await env.DB.prepare(
            "DELETE FROM password_reset_codes " +
            "WHERE user_id = ? AND code_hash = ?"
          )
            .bind(account.id, hash)
            .run();
        }

        return json({
          success: true,
          message: genericMessage,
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

`;

worker = replaceOne(
  worker,
  "export default {",
  helper + "export default {",
  "Helper pemulihan"
);

worker = replaceOne(
  worker,
  "      // CURRENT USER",
  routes + "      // CURRENT USER",
  "Endpoint pemulihan"
);

// ========================================
// HALAMAN FORGOT PASSWORD
// ========================================

const forgotComponent = String.raw`
import { useState } from "react";
import type { FormEvent } from "react";
import "./ForgotPassword.css";

type Props = {
  onBack: () => void;
};

type ApiMessage = {
  success: boolean;
  message?: string;
};

async function requestReset(
  path: string,
  payload: unknown
): Promise<ApiMessage> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const body = await response.json()
    .catch(() => null) as ApiMessage | null;

  if (!response.ok || !body?.success) {
    throw new Error(
      body?.message || "Permintaan gagal."
    );
  }

  return body;
}

export default function ForgotPassword({
  onBack,
}: Props) {
  const [stage, setStage] =
    useState<"email" | "code" | "done">("email");

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function send(
    event?: FormEvent<HTMLFormElement>
  ) {
    event?.preventDefault();

    if (busy) return;

    setBusy(true);
    setNotice("");
    setError("");

    try {
      const result = await requestReset(
        "/api/auth/forgot-password",
        { email }
      );

      setNotice(
        result.message ||
        "Periksa email untuk mendapatkan kode."
      );

      setStage("code");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal meminta kode."
      );
    } finally {
      setBusy(false);
    }
  }

  async function finish(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busy) return;

    if (password !== confirm) {
      setError(
        "Konfirmasi password tidak cocok."
      );
      return;
    }

    setBusy(true);
    setNotice("");
    setError("");

    try {
      const result = await requestReset(
        "/api/auth/reset-password",
        {
          email,
          code,
          password,
        }
      );

      setNotice(
        result.message ||
        "Password berhasil diperbarui."
      );

      setStage("done");
      setPassword("");
      setConfirm("");
      setCode("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Reset password gagal."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="forgot-panel">
      <span className="forgot-eyebrow">
        ACCOUNT RECOVERY
      </span>

      <h2>Lupa Password</h2>

      <p className="forgot-lead">
        {stage === "email"
          ? "Masukkan email akun LembaraSmart untuk meminta kode pemulihan."
          : stage === "code"
            ? "Masukkan kode 6 digit dan buat password baru."
            : "Password baru sudah tersimpan."}
      </p>

      {notice && (
        <p
          className="forgot-message forgot-success"
          role="status"
        >
          {notice}
        </p>
      )}

      {error && (
        <p
          className="forgot-message forgot-error"
          role="alert"
        >
          {error}
        </p>
      )}

      {stage === "email" && (
        <form
          className="forgot-form"
          onSubmit={(event) => void send(event)}
        >
          <label>
            Email terdaftar
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="nama@gmail.com"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
            />
          </label>

          <button
            className="button button-primary"
            disabled={busy}
          >
            {busy
              ? "Mengirim..."
              : "Minta Kode Reset"}
          </button>
        </form>
      )}

      {stage === "code" && (
        <form
          className="forgot-form"
          onSubmit={(event) => void finish(event)}
        >
          <label>
            Email
            <input
              type="email"
              value={email}
              readOnly
            />
          </label>

          <label>
            Kode 6 digit
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(event) =>
                setCode(event.target.value)
              }
            />
          </label>

          <label>
            Password baru (minimal 10 karakter)
            <input
              required
              type="password"
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
            />
          </label>

          <label>
            Ulangi password baru
            <input
              required
              type="password"
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              value={confirm}
              onChange={(event) =>
                setConfirm(event.target.value)
              }
            />
          </label>

          <button
            className="button button-primary"
            disabled={busy}
          >
            {busy
              ? "Memproses..."
              : "Ganti Password"}
          </button>

          <button
            type="button"
            className="forgot-secondary"
            disabled={busy}
            onClick={() => void send()}
          >
            Kirim ulang kode (setelah 60 detik)
          </button>
        </form>
      )}

      <button
        className="forgot-back"
        type="button"
        onClick={onBack}
      >
        {stage === "done"
          ? "Kembali ke Login"
          : "Kembali"}
      </button>
    </section>
  );
}
`;

// ========================================
// CSS FORGOT PASSWORD
// ========================================

const forgotCss = String.raw`
.forgot-panel {
  margin-top: 26px;
  padding: 30px;
  max-width: 620px;
  background: #fff;
  border: 1px solid #dfe8ef;
  border-radius: 12px;
  color: #17354d;
}

.forgot-eyebrow {
  color: #4f7995;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 1.6px;
}

.forgot-panel h2 {
  margin: 10px 0;
  font: 400 31px Georgia, serif;
}

.forgot-lead {
  margin: 0 0 24px;
  font-size: 13px;
  color: #71899b;
  line-height: 1.7;
}

.forgot-form {
  display: grid;
  gap: 16px;
}

.forgot-form label {
  display: grid;
  gap: 8px;
  font-size: 13px;
  font-weight: 650;
}

.forgot-form input {
  border: 1px solid #d7e1e9;
  border-radius: 8px;
  padding: 12px 13px;
  font: inherit;
  font-size: 14px;
  width: 100%;
  color: #163149;
  background: #fff;
}

.forgot-form input:focus {
  outline: 2px solid #8bb6d0;
  outline-offset: 1px;
}

.forgot-form input[readonly] {
  background: #f1f5f8;
  color: #678197;
}

.forgot-back,
.forgot-secondary,
.forgot-link {
  color: #2b698f;
  font: inherit;
  font-size: 13px;
  border: 0;
  background: transparent;
  cursor: pointer;
  padding: 5px 0;
  text-align: left;
  text-decoration: underline;
}

.forgot-back {
  margin-top: 19px;
}

.forgot-link {
  margin-top: 10px;
}

.forgot-secondary {
  margin-top: 1px;
}

.forgot-message {
  padding: 12px 14px;
  border-radius: 8px;
  font-size: 13px;
}

.forgot-success {
  background: #eaf7ef;
  color: #286647;
}

.forgot-error {
  background: #fff0f0;
  color: #9c3d32;
}

@media (max-width: 600px) {
  .forgot-panel {
    padding: 20px;
  }
}
`;

// ========================================
// MIGRASI DATABASE
// ========================================

const migrationSql = `
CREATE TABLE IF NOT EXISTS password_reset_codes (
  user_id INTEGER PRIMARY KEY
    REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_limits (
  key_hash TEXT PRIMARY KEY,
  window_started INTEGER NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0
);
`;

if (!fs.existsSync(migrationDir)) {
  throw Error("Folder migrations belum ada.");
}

const existingMigrations = fs
  .readdirSync(migrationDir)
  .filter((name) =>
    /^\d+_.+\.sql$/.test(name)
  );

if (
  existingMigrations.some((name) =>
    name.includes("password_reset")
  )
) {
  throw Error(
    "Migrasi password reset sudah ada."
  );
}

const lastNumber = existingMigrations.reduce(
  (max, name) =>
    Math.max(max, Number(name.split("_")[0])),
  0
);

const migrationFile = path.join(
  migrationDir,
  String(lastNumber + 1).padStart(4, "0") +
    "_password_reset.sql"
);

// ========================================
// BACKUP DAN SIMPAN
// ========================================

const stamp = new Date()
  .toISOString()
  .replace(/[:.]/g, "-");

for (const file of [appFile, workerFile]) {
  fs.copyFileSync(
    file,
    file + ".backup-" + stamp
  );
}

fs.writeFileSync(appFile, app, "utf8");
fs.writeFileSync(workerFile, worker, "utf8");

fs.writeFileSync(
  componentFile,
  forgotComponent.trimStart(),
  "utf8"
);

fs.writeFileSync(
  cssFile,
  forgotCss.trimStart(),
  "utf8"
);

fs.writeFileSync(
  migrationFile,
  migrationSql,
  "utf8"
);

// Secret otomatis untuk mode lokal.
// Jangan mengunggah file secret ke GitHub.

const secretsFile = fs.existsSync(".dev.vars")
  ? ".dev.vars"
  : fs.existsSync(".env")
    ? ".env"
    : ".dev.vars";

const variables = fs.existsSync(secretsFile)
  ? read(secretsFile)
  : "";

if (!/^PASSWORD_RESET_SECRET\s*=/m.test(variables)) {
  const secret =
    crypto.randomBytes(32).toString("hex");

  fs.appendFileSync(
    secretsFile,
    (variables && !variables.endsWith("\n")
      ? "\n"
      : "") +
      "PASSWORD_RESET_SECRET=" +
      secret +
      "\n"
  );
}

const gitignore = fs.existsSync(".gitignore")
  ? read(".gitignore")
  : "";

if (
  !gitignore.includes(".dev.vars*") ||
  !gitignore.includes(".env*")
) {
  fs.appendFileSync(
    ".gitignore",
    "\n.dev.vars*\n.env*\n"
  );
}

console.log("");
console.log("Setup Forgot Password berhasil.");
console.log("App.tsx dan worker/index.ts diperbarui.");
console.log("ForgotPassword.tsx berhasil dibuat.");
console.log("ForgotPassword.css berhasil dibuat.");
console.log("Migrasi dibuat:", migrationFile);
console.log("Backup kode lama berhasil dibuat.");
console.log("");
console.log("Selanjutnya jalankan:");
console.log(
  "npx wrangler d1 migrations apply lembarasmart-db --local"
);
console.log("npm run cf-typegen");
console.log("npx tsc --noEmit");
console.log("npm run dev");
