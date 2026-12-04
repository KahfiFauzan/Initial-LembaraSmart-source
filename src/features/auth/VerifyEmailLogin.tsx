import { useState } from "react";
import type { FormEvent } from "react";
import type { User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import "./VerifyRegistration.css";

type Props = {
  email: string;
  delivery: "email" | "local" | null;
  onBack: () => void;
  onVerified: (user: User, setupRequired: boolean, googleLinked: boolean) => Promise<void>;
};

/** Second step of email/password sign-in; a session exists only after OTP. */
export default function VerifyEmailLogin({ email, delivery, onVerified, onBack }: Props) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api("/api/auth/login/verify-otp",
        jsonRequest("POST", { email, code }));
      if (!result.user) throw Error("Verifikasi login belum selesai.");
      await onVerified(result.user, Boolean(result.setup_required), Boolean(result.google_linked));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kode OTP tidak dapat diverifikasi.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="verify-panel" aria-labelledby="verify-login-title">
    <span className="eyebrow light">VERIFIKASI MASUK</span>
    <h2 id="verify-login-title">Satu langkah lagi.</h2>
    <p>Masukkan kode enam digit yang diminta untuk <strong>{email}</strong>.</p>
    <div className={"verify-delivery" + (delivery === "local" ? " is-local" : "")} role="status">
      <strong>{delivery === "local" ? "Mode pengujian lokal" : "Periksa Gmail di HP"}</strong>
      <span>{delivery === "local"
        ? "Kode login ada di terminal Worker dan belum dikirim ke inbox Gmail."
        : "Buka Inbox atau Spam untuk kode OTP LembaraSmart. Kode berlaku selama 5 menit."}</span>
    </div>
    <form onSubmit={event => void verify(event)}>
      <label htmlFor="ls-login-otp">Kode login 6 digit</label>
      <input id="ls-login-otp" type="text" inputMode="numeric"
        autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
        value={code} onChange={event => setCode(event.target.value.replace(/\D/g,"").slice(0,6))}
        placeholder="000000" required />
      <button className="button button-primary" type="submit" disabled={busy || code.length !== 6}>
        {busy ? "Memverifikasi..." : "Verifikasi & Masuk"}
      </button>
    </form>
    {error && <p className="verify-error" role="alert">{error}</p>}
    <div className="verify-actions">
      <button type="button" onClick={onBack} disabled={busy}>
        Kembali ke login / kirim ulang kode
      </button>
    </div>
  </section>;
}
