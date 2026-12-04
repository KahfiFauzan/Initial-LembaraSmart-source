import { useState } from "react";
import type { FormEvent } from "react";
import type { User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import "./AccountSetup.css";

type Props = { user: User; onComplete: () => void };

export default function AccountSetup({ user, onComplete }: Props) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [stage, setStage] = useState<"email" | "verify">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api("/api/account/setup/request", jsonRequest("POST", { email }));
      setNotice(result.message || "Kode sudah diminta.");
      setStage("verify");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mengirim kode OTP.");
    } finally { setBusy(false); }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password belum sama.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/api/account/setup/confirm", jsonRequest("POST", {
        email, code, new_password: newPassword,
      }));
      setNewPassword("");
      setConfirmPassword("");
      onComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verifikasi akun gagal.");
    } finally { setBusy(false); }
  }

  return (
    <section className="ls-onboarding" aria-labelledby="setup-title">
      <div className="ls-onboarding-brand">
        <img src="/lembarasmart-horizontal.png" alt="LembaraSmart" />
      </div>
      <p className="ls-onboarding-kicker">AKTIVASI AKUN {user.role === "owner" ? "OWNER" : "ADMIN"}</p>
      <h1 id="setup-title">Amankan akun sebelum mulai.</h1>
      <p className="ls-onboarding-intro">
        Kamu masuk dengan akun contoh <strong>{user.email}</strong>. Ganti ke Gmail pribadimu,
        verifikasi dengan OTP, lalu buat kata sandi baru. Akses pengelolaan baru aktif setelah selesai.
      </p>
      <div className="ls-onboarding-steps">
        <span className={stage === "email" ? "active" : ""}>01 · Email baru</span>
        <span className={stage === "verify" ? "active" : ""}>02 · OTP & kata sandi</span>
      </div>
      {notice && <p className="ls-onboarding-notice" role="status">{notice}</p>}
      {error && <p className="ls-onboarding-error" role="alert">{error}</p>}
      {stage === "email" ? (
        <form className="ls-onboarding-form" onSubmit={requestCode}>
          <label htmlFor="ls-new-email">Alamat email baru (Gmail)</label>
          <input id="ls-new-email" type="email" required autoComplete="email"
            placeholder="nama@gmail.com" value={email} maxLength={254}
            onChange={(e) => setEmail(e.target.value.toLowerCase().trim())} />
          <button className="button button-primary" disabled={busy} type="submit">
            {busy ? "Mengirim kode..." : "Kirim kode verifikasi"}
          </button>
        </form>
      ) : (
        <form className="ls-onboarding-form" onSubmit={verifyCode}>
          <p className="ls-onboarding-target">Kode dikirim ke <strong>{email}</strong></p>
          <label htmlFor="ls-email-code">Kode verifikasi 6 digit</label>
          <input id="ls-email-code" required inputMode="numeric" autoComplete="one-time-code"
            placeholder="000000" minLength={6} maxLength={6} pattern="[0-9]{6}"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          <label htmlFor="ls-new-password">Password baru</label>
          <input id="ls-new-password" required type="password" autoComplete="new-password"
            minLength={10} maxLength={128} value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)} />
          <p className="ls-onboarding-hint">Minimal 10 karakter, kombinasi huruf dan angka. Berbeda dari password sementara.</p>
          <label htmlFor="ls-confirm-password">Ulangi password baru</label>
          <input id="ls-confirm-password" required type="password" autoComplete="new-password"
            minLength={10} maxLength={128} value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)} />
          <button className="button button-primary" disabled={busy} type="submit">
            {busy ? "Memverifikasi..." : "Verifikasi dan aktifkan akun"}
          </button>
          <button className="ls-onboarding-back" type="button" disabled={busy} onClick={() => {
            setStage("email");setError("");setNotice("");setCode("");
          }}>Ganti email tujuan</button>
        </form>
      )}
      <p className="ls-onboarding-footer">
        Untuk pengujian lokal tanpa layanan email, kode OTP dicetak di terminal Worker.
        Untuk website online, OTP dikirim ke email baru melalui penyedia email yang dikonfigurasi.
      </p>
    </section>
  );
}
