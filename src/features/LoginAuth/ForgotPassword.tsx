
import { useState } from "react";
import type { FormEvent } from "react";
import "./ForgotPassword.css";


type Props = {
  onBack: () => void;
  initialEmail?: string;
  onComplete?: () => void;
};

type ApiMessage = {
  success: boolean;
  message?: string;
  delivery?: "email" | "local";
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
  initialEmail = "",
  onComplete,
}: Props) {
  const [stage, setStage] =
    useState<"email" | "code" | "done">("email");

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [delivery, setDelivery] = useState<"email" | "local" | null>(null);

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

      setDelivery(result.delivery || null);
      setNotice(result.message || "Jika email terdaftar, periksa Inbox atau Spam untuk kode pemulihan.");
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
      // A password reset revokes existing sessions, including the one used
      // to open the profile. Parent handles return to login immediately.
      if (onComplete) onComplete();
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
            ? "Masukkan kode 6 digit dari email akunmu, lalu buat password baru."
            : "Password baru sudah tersimpan."}
      </p>

      <p className="forgot-account-note">Kode ini mengatur ulang <strong>password LembaraSmart</strong>, bukan password Google. Bila akunmu dibuat menggunakan Google, verifikasi email OTP bisa digunakan untuk membuat password LembaraSmart terpisah.</p>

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

      {stage === "code" && delivery === "local" && (
        <p className="forgot-delivery-note" role="status">
          Mode pengujian lokal: kode OTP tidak dikirim ke inbox Gmail.
          Kode hanya ada pada terminal Worker sampai pengiriman email dikonfigurasi.
        </p>
      )}

      {stage === "code" && delivery === "email" && (
        <p className="forgot-delivery-note" role="status">
          Periksa Inbox atau Spam pada email yang tertera di bawah.
          Permintaan OTP diproses oleh sistem, tetapi belum menjamin email
          telah diterima oleh Gmail. Kode berlaku selama 5 menit.
        </p>
      )}

      {stage === "code" && (
        <div className="forgot-troubleshooting">
          <strong>Belum menerima kode OTP?</strong>
          <p>Tunggu setidaknya 60 detik, pastikan email akun benar, lalu
          periksa Spam dan kirim ulang. Kalau tetap belum masuk, hubungi
          pengelola LembaraSmart untuk memeriksa status pengiriman email.</p>
          <button type="button" className="forgot-secondary" onClick={() => {
            setError(""); setNotice(""); setCode(""); setStage("email");
          }} disabled={busy}>Periksa atau ubah email tujuan</button>
        </div>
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
