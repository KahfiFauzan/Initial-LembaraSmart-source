import { useState } from "react";
import { api, jsonRequest } from "../../shared/api";
import type { User } from "../../shared/types";
import "./OwnerInvitationAccept.css";

type Props = {
  token: string;
  user: User | null;
  onLogin: () => void;
  onRegister: () => void;
  onComplete: () => void;
};

export default function OwnerInvitationAccept({
  token, user, onLogin, onRegister, onComplete
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);

  async function accept() {
    if (!user || busy) return;
    setBusy(true);setError("");
    try {
      await api("/api/owner-invitations/accept", jsonRequest("POST", {token}));
      setAccepted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Undangan Owner gagal diterima.");
    } finally { setBusy(false); }
  }

  return <section className="ls-accept-owner" aria-labelledby="ls-accept-owner-title">
    <span className="owner-eyebrow">LEMBARASMART / UNDANGAN OWNER</span>
    <h2 id="ls-accept-owner-title">{accepted ? "Akses Owner telah diaktifkan." : "Undangan untuk menjadi Owner"}</h2>
    {accepted ? <>
      <p>Undangan telah diterima. Semua sesi lama akunmu dinonaktifkan demi keamanan.
        Silakan masuk kembali menggunakan akunmu sendiri untuk melihat Dashboard Owner.</p>
      <button className="button button-primary" type="button" onClick={onComplete}>Masuk kembali</button>
    </> : !user ? <>
      <p>Masuk menggunakan akun dengan alamat email yang menerima undangan ini.
        Kamu tidak perlu tahu password milik Owner pengundang. Jika belum punya akun,
        daftar dan verifikasi email terlebih dahulu.</p>
      <div className="ls-accept-owner-actions">
        <button type="button" className="button button-primary" onClick={onLogin}>Masuk</button>
        <button type="button" className="button button-ghost" onClick={onRegister}>Daftar akun</button>
      </div>
    </> : <>
      <p>Kamu sedang masuk sebagai <strong>{user.email}</strong>. Jika akun ini menerima
        undangan, kamu bisa menerima hak Owner. Hak ini mencakup akses seluruh
        anggota, pengelolaan Admin, dan persetujuan koleksi.</p>
      <button type="button" className="button button-primary" disabled={busy}
        onClick={() => void accept()}>{busy ? "Memverifikasi..." : "Terima undangan Owner"}</button>
      <p className="ls-accept-owner-note">Jika alamat email berbeda, keluar dari akun
        kemudian login menggunakan email tujuan undangan.</p>
    </>}
    {error && <p className="owner-alert owner-alert-error" role="alert">{error}</p>}
    <p className="ls-accept-owner-expiry">Tautan berlaku 24 jam sejak dikirim dan hanya bisa dipakai sekali.</p>
  </section>;
}
