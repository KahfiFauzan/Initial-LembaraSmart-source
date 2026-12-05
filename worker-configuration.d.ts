// Runtime bindings; regenerate types locally with npm run cf-typegen.
interface Env {
  DB: D1Database;
  BOOK_COVERS: KVNamespace;
  EMAILJS_SERVICE_ID?: string;
  EMAILJS_TEMPLATE_ID?: string;
  EMAILJS_PUBLIC_KEY?: string;
  EMAILJS_PRIVATE_KEY?: string;
  PASSWORD_RESET_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  LOGIN_EMAIL_OTP_ENABLED?: string;
  APP_BASE_URL?: string;
}
