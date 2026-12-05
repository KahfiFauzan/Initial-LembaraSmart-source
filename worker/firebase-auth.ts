/**
 * Firebase Google Sign-In -> verified D1 session.
 * Email/password + OTP tetap di D1; hanya identitas Google yang dikelola Firebase.
 * Tidak pernah mempercayai UID, email, atau role yang dikirim tanpa token valid.
 */
import { createRemoteJWKSet, jwtVerify } from "jose";
import { accountSetupRequired } from "./account-setup";
import { addNotification } from "./notifications";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

type Role = "user" | "admin" | "owner";
type LibraryUser = {
  id: number;
  display_name: string;
  email: string;
  role: Role;
};
type FirebaseEnv = Env & { FIREBASE_PROJECT_ID?: string };
const MAX_TOKEN_SIZE = 16000;

function answer(value: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}
function reject(message: string, status = 400): Response {
  return answer({ success: false, message }, status);
}

async function validateGoogleToken(token: string, projectId: string) {
  // Proyek harus dari konfigurasi Worker, BUKAN dari request pengguna.
  const { payload } = await jwtVerify(token, GOOGLE_JWKS, {
    algorithms: ["RS256"],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    clockTolerance: 5,
  });

  const now = Math.floor(Date.now() / 1000);
  const firebase = payload.firebase as
    | { sign_in_provider?: unknown }
    | undefined;

  const uid = typeof payload.sub === "string" ? payload.sub : "";
  const email = typeof payload.email === "string"
    ? payload.email.trim().toLowerCase()
    : "";
  const authTime = payload.auth_time;

  if (
    !uid || uid.length > 128 ||
    !email || email.length > 254 || !email.includes("@") ||
    payload.email_verified !== true ||
    firebase?.sign_in_provider !== "google.com" ||
    typeof payload.iat !== "number" || payload.iat > now + 5 ||
    typeof authTime !== "number" || authTime > now + 5 || authTime <= 0
  ) {
    throw new Error("Akun Google belum terverifikasi atau token tidak sesuai.");
  }

  const displayName = typeof payload.name === "string"
    ? payload.name.trim().slice(0, 50)
    : "";

  return { uid, email, displayName: (displayName || email.split("@")[0] || "Pembaca").slice(0, 50) };
}

async function existingAccount(db: D1Database, email: string) {
  return db.prepare(`
    SELECT u.id,u.display_name,u.email,
      CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role
    FROM users u LEFT JOIN owner_accounts o ON o.user_id=u.id
    WHERE lower(u.email)=?
  `).bind(email).first<LibraryUser>();
}

async function linkedAccount(db: D1Database, uid: string) {
  return db.prepare(`
    SELECT u.id,u.display_name,u.email,
      CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role
    FROM firebase_identities fi
    JOIN users u ON u.id=fi.user_id
    LEFT JOIN owner_accounts o ON o.user_id=u.id
    WHERE fi.firebase_uid=?
  `).bind(uid).first<LibraryUser>();
}

export async function firebaseGoogleRoute(
  request: Request,
  env: Env,
  url: URL,
  getSessionUser: () => Promise<LibraryUser | null>,
  issueCookie: (userId: number) => Promise<string>
): Promise<Response | null> {
  const { pathname } = url;
  if (
    request.method !== "POST" ||
    (pathname !== "/api/auth/firebase/google" &&
     pathname !== "/api/auth/firebase/link")
  ) return null;

  const projectId = (env as FirebaseEnv).FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return reject(
    "FIREBASE_PROJECT_ID belum diatur pada Cloudflare Worker.", 503
  );

  const body = await request.json().catch(() => null) as
    | { idToken?: unknown }
    | null;
  const token = body?.idToken;
  if (typeof token !== "string" || token.length < 30 || token.length > MAX_TOKEN_SIZE) {
    return reject("Token Firebase tidak valid.", 400);
  }

  let verified: Awaited<ReturnType<typeof validateGoogleToken>>;
  try {
    verified = await validateGoogleToken(token, projectId);
  } catch {
    return reject("Verifikasi Google gagal. Silakan login ulang.", 401);
  }

  // Link identitas Google ke akun yang sudah login dengan password D1.
  // Khusus akun Owner/Admin lama: tidak pernah mengklaim hak akses hanya
  // berdasarkan kesamaan alamat email tanpa sesi login D1 terlebih dahulu.
  if (pathname === "/api/auth/firebase/link") {
    const current = await getSessionUser();
    if (!current) return reject("Login dengan password terlebih dahulu.", 401);
    if (await accountSetupRequired(env.DB, current.id)) return reject("Selesaikan aktivasi akun dahulu.", 403);
    if (current.email.toLowerCase() !== verified.email) {
      return reject("Email Google harus sama dengan email akun LembaraSmart.", 403);
    }

    const associated = await linkedAccount(env.DB, verified.uid);
    if (associated && associated.id !== current.id) {
      return reject("Akun Google sudah terhubung ke anggota lain.", 409);
    }

    const mapped = await env.DB.prepare(
      "SELECT firebase_uid FROM firebase_identities WHERE user_id=?"
    ).bind(current.id).first<{ firebase_uid: string }>();
    if (mapped && mapped.firebase_uid !== verified.uid) {
      return reject("Akun ini sudah terhubung ke Google yang berbeda.", 409);
    }
    if (!mapped) {
      try {
        await env.DB.prepare(`
          INSERT INTO firebase_identities(firebase_uid,user_id,provider)
          VALUES (?,?,'google.com')
        `).bind(verified.uid,current.id).run();
      } catch {
        return reject("Akun Google tidak dapat dihubungkan.", 409);
      }
    }
    return answer({ success: true, message: "Google berhasil dihubungkan.", user: current });
  }

  let user = await linkedAccount(env.DB, verified.uid);
  let createdNewAccount = false;
  if (user && user.email.toLowerCase() !== verified.email) {
    return reject("Email akun Google berubah. Hubungi petugas untuk memperbarui akun.", 409);
  }

  if (!user) {
    const existing = await existingAccount(env.DB, verified.email);
    if (existing) {
      // A verified Google account may claim its *own* ordinary Gmail member
      // account without a second profile-level "Link Google" button.
      // Never promote or auto-link owner/admin or incomplete setup accounts.
      // Google OAuth's verified email is the sole identity evidence here.
      const isGmail = /@(gmail\.com|googlemail\.com)$/i.test(verified.email);
      if (existing.role !== "user" || !isGmail ||
          await accountSetupRequired(env.DB, existing.id)) {
        return reject(
          "Email ini sudah terdaftar. Untuk akun petugas atau email non-Gmail, masuk menggunakan email dan password LembaraSmart.",
          409
        );
      }

      const linked = await env.DB.prepare(
        "SELECT firebase_uid FROM firebase_identities WHERE user_id=?"
      ).bind(existing.id).first<{ firebase_uid: string }>();
      if (linked && linked.firebase_uid !== verified.uid) {
        return reject("Email ini sudah terhubung ke akun Google yang berbeda.", 409);
      }

      if (!linked) {
        try {
          // Guard the INSERT itself against concurrent role elevation.
          const result = await env.DB.prepare(`
            INSERT INTO firebase_identities(firebase_uid,user_id,provider)
            SELECT ?,u.id,'google.com' FROM users u
            LEFT JOIN owner_accounts o ON o.user_id=u.id
            WHERE u.id=? AND lower(u.email)=? AND u.role='user'
              AND u.must_complete_setup=0 AND o.user_id IS NULL
          `).bind(verified.uid, existing.id, verified.email).run();
          if (!result.meta.changes) {
            return reject("Akun tidak memenuhi syarat untuk login Google otomatis.", 403);
          }
        } catch {
          // Parallel attempts with the same Google account can be idempotent.
          const concurrent = await linkedAccount(env.DB, verified.uid);
          if (!concurrent || concurrent.id !== existing.id) {
            return reject("Akun Google tidak dapat dihubungkan ke email ini.", 409);
          }
        }
      }
      user = await linkedAccount(env.DB, verified.uid);
    } else {
      // Tidak ada password lokal yang dapat dipakai Google-only user.
    // Diset dengan nilai yang tidak mungkin cocok dengan PBKDF2 hex 64 karakter.
    const blockedPasswordHash = `!google:${crypto.randomUUID()}`;
    const randomSalt = crypto.randomUUID().replace(/-/g, "");

    // D1 batch atomik. Jika email baru saja digunakan request lain,
    // pembuatan user + binding di-rollback, sehingga tidak mengklaim akun lama.
    try {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO users(display_name,email,password_hash,password_salt,role)
          VALUES (?,?,?,?,'user')
        `).bind(verified.displayName,verified.email,blockedPasswordHash,randomSalt),
        env.DB.prepare(`
          INSERT INTO firebase_identities(firebase_uid,user_id,provider)
          SELECT ?,id,'google.com' FROM users WHERE email=?
        `).bind(verified.uid,verified.email),
      ]);
    } catch {
      return reject(
        "Tidak bisa membuat akun Google. Periksa apakah email sudah dipakai.", 409
      );
    }
      user = await linkedAccount(env.DB, verified.uid);
      createdNewAccount = true;
    }
  }

  if (!user) return reject("Tidak dapat memuat akun LembaraSmart.", 500);
  if (createdNewAccount) {
    try { await addNotification(env.DB,user.id,null,"welcome","Selamat bergabung di LembaraSmart",
      "Jelajahi koleksi buku, simpan bacaan favorit, dan mulailah membangun kebiasaan membaca."); }
    catch { console.error("Gagal mencatat notifikasi selamat datang akun Google."); }
  }
  return answer({ success: true, user, new_account: createdNewAccount, message: "Login Google berhasil." }, 200, {
    "Set-Cookie": await issueCookie(user.id),
  });
}
