// Runtime bindings; regenerate types locally with npm run cf-typegen.
interface Env {
  DB: D1Database;
  BOOK_COVERS: KVNamespace;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  PASSWORD_RESET_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  LOGIN_EMAIL_OTP_ENABLED?: string;
  APP_BASE_URL?: string;
}
