/**
 * Send LembaraSmart messages via EmailJS, exclusively from Cloudflare Worker.
 * EmailJS template fields:
 *    To Email = {{to_email}}
 *    Subject  = {{subject}}
 *    Content  = {{message}} (double braces: HTML-escaped)
 * Connected Gmail is the sender, not the visitor.
 */
type EmailJsEnv = Env & {
  EMAILJS_SERVICE_ID?: string;
  EMAILJS_TEMPLATE_ID?: string;
  EMAILJS_PUBLIC_KEY?: string;
  EMAILJS_PRIVATE_KEY?: string;
};
export type OutboundMail = { to: string; subject: string; text: string };

export function emailProviderReady(env: Env): boolean {
  const config = env as EmailJsEnv;
  return Boolean(
    config.EMAILJS_SERVICE_ID?.trim() &&
    config.EMAILJS_TEMPLATE_ID?.trim() &&
    config.EMAILJS_PUBLIC_KEY?.trim() &&
    config.EMAILJS_PRIVATE_KEY?.trim()
  );
}

/** Successful HTTP means API accepted the request, not Gmail delivery. */
export async function sendProviderEmail(env: Env, mail: OutboundMail): Promise<boolean> {
  if (!emailProviderReady(env)) return false;
  const config = env as EmailJsEnv;
  try {
    const result = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: config.EMAILJS_SERVICE_ID,
        template_id: config.EMAILJS_TEMPLATE_ID,
        user_id: config.EMAILJS_PUBLIC_KEY,
        accessToken: config.EMAILJS_PRIVATE_KEY,
        template_params: {
          // Accept both the recommended {{to_email}} template field and
          // EmailJS's default {{email}} field, so older templates still work.
          to_email: mail.to,
          email: mail.to,
          subject: mail.subject,
          message: mail.text,
        },
      }),
    });
    if (!result.ok) {
      // Provider errors may contain user emails or message contents.
      // Classify known failures without logging raw response or OTP.
      let reason = "Periksa konfigurasi akun EmailJS dan Email History.";
      if (result.status === 403) {
        reason = "EmailJS Account > Security: aktifkan Server-side, simpan, cek Private Key.";
      } else if (result.status === 422) {
        const body = await result.text().catch(() => "");
        reason = /recipients?\s+address/i.test(body)
          ? "Alamat penerima kosong/tidak valid: pada template, isi To Email = {{to_email}} lalu Save."
          : "Periksa variabel penerima, To Email, dan pengaturan template EmailJS.";
      } else if (result.status === 412) {
        reason = "Periksa koneksi Gmail di EmailJS > Email Services.";
      } else if (result.status === 429) {
        reason = "Batas request EmailJS tercapai; tunggu sebelum mencoba lagi.";
      }
      console.error("EmailJS rejected a LembaraSmart email; HTTP", result.status, reason);
    }
    return result.ok;
  } catch {
    console.error("EmailJS could not be reached by LembaraSmart.");
    return false;
  }
}
