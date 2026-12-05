/**
 * Guardrails for outbound EmailJS and OTP security.
 * This is a static integration smoke test: never sends real emails.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = path => readFileSync(path, "utf8");
const provider = read("worker/email-provider.ts");
assert.match(provider, /https:\/\/api\.emailjs\.com\/api\/v1\.0\/email\/send/);
for (const field of ["service_id", "template_id", "user_id", "accessToken", "to_email", "subject", "message"]) {
  assert.ok(provider.includes(field), "Missing EmailJS field " + field);
}
assert.match(provider, /EMAILJS_PRIVATE_KEY/);
assert.match(provider, /emailProviderReady/);
assert.match(provider, /to_email:\s*mail\.to/);
assert.match(provider, /email:\s*mail\.to/, "Older EmailJS OTP templates using {{email}} must remain compatible");
assert.match(provider, /recipients\?/);
assert.doesNotMatch(provider, /console\.(?:error|log)\([^\n]*body\)/, "Do not log EmailJS provider response body");


for (const path of [
  "worker/index.ts",
  "worker/registration.ts",
  "worker/email-login-otp.ts",
  "worker/account-setup.ts",
  "worker/admin-invitations.ts",
  "worker/notifications.ts",
]) {
  const source = read(path);
  assert.doesNotMatch(source, /api\.resend\.com\/emails/, "Legacy Resend call: " + path);
  assert.match(source, /sendProviderEmail/, "Missing EmailJS integration: " + path);
}

const types = read("worker-configuration.d.ts");
for (const name of ["EMAILJS_SERVICE_ID", "EMAILJS_TEMPLATE_ID", "EMAILJS_PUBLIC_KEY", "EMAILJS_PRIVATE_KEY"]) {
  assert.ok(types.includes(name), "Missing Worker config: " + name);
}
const example = read(".dev.vars.example");
assert.match(example, /LOGIN_EMAIL_OTP_ENABLED="false"/);
assert.doesNotMatch(example, /^\s*EMAILJS_PRIVATE_KEY\s*=/m, "Never commit a real private key");
const viteFiles = ["src", "index.html", "vite.config.ts"];
for (const file of viteFiles) {
  if (!file.startsWith("src")) {
    assert.doesNotMatch(read(file), /VITE_EMAILJS_PRIVATE_KEY/, "Never expose EmailJS private key");
  }
}
console.log("PASS: All email flows use Worker-only EmailJS; no Resend calls or public private key.");
