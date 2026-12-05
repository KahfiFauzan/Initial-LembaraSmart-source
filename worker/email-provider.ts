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
          to_email: mail.to,
          subject: mail.subject,
          message: mail.text,
        },
      }),
    });
    if (!result.ok) {
      // Avoid logging OTP, recipient, request body, keys, provider error text.
      console.error("EmailJS rejected a LembaraSmart email; HTTP", result.status);
    }
    return result.ok;
  } catch {
    console.error("EmailJS could not be reached by LembaraSmart.");
    return false;
  }
}
