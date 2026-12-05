import { useState } from "react";
import { api, jsonRequest } from "../../shared/api";
import type { User } from "../../shared/types";
import "./AdminInvitationAccept.css";

type Props = {
  token: string;
  user: User | null;
  onLogin: () => void;
  onRegister: () => void;
  onComplete: () => void;
};

export default function AdminInvitationAccept({ token, user, onLogin, onRegister, onComplete }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function accept() {
    if (!user || busy) return;
    setBusy(true); setError("");
    try {
      await api("/api/admin-invitations/accept", jsonRequest("POST", { token }));
      onComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal menerima undangan.");
    } finally { setBusy(false); }
  }
  return (
    <section className="ls-accept-invite" aria-labelledby="invite-title">
      <p className="owner-eyebrow">LEMBARASMART · UNDANGAN ADMIN</p>
      <h2 id="invite-title">Undangan untuk menjadi Admin</h2>
      {!user ? (
        <>
          <p>Untuk menerima undangan, masuk atau daftar menggunakan email yang menerima undangan ini. Jika mendaftar, verifikasi email dulu.</p>
          <div className="ls-accept-invite-actions">
            <button className="button button-primary" type="button" onClick={onLogin}>Masuk</button>
            <button className="button button-ghost" type="button" onClick={onRegister}>Daftar akun</button>
          </div>
        </>
      ) : (
        <>
          <p>Kamu sedang masuk sebagai <strong>{user.email}</strong>. Jika email ini menerima undangan, lanjutkan untuk mengaktifkan akses Admin.</p>
          <button className="button button-primary" type="button" disabled={busy} onClick={() => void accept()}>
            {busy ? "Memeriksa..." : "Terima undangan Admin"}
          </button>
          {error && <p className="owner-alert owner-alert-error" role="alert">{error}</p>}
          <p className="ls-accept-note">Jika email berbeda, keluar lalu login menggunakan email undangan.</p>
        </>
      )}
    </section>
  );
}
