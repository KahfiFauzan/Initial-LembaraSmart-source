import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, jsonRequest } from "../../shared/api";
import "./OwnerInvites.css";

type Candidate = { id: number; display_name: string; email: string; role: "owner" | "admin" | "user" };
type Invitation = {
  id: number;
  invited_email: string;
  status: "pending" | "accepted" | "revoked";
  expires_at: number;
};

export default function OwnerInvites({
  currentOwnerEmail, candidates
}: {currentOwnerEmail: string; candidates: Candidate[]}) {
  const [candidateEmail, setCandidateEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [cancelId, setCancelId] = useState<number|null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api<Invitation[]>("/api/owner/owner-invitations");
      setInvitations(response.data ?? []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void reload().catch(cause => setError(
      cause instanceof Error ? cause.message : "Gagal mengambil daftar undangan Owner."
    ));
  }, [reload]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const target = candidates.find(item => item.email === candidateEmail);
    if (!target) {
      setError("Pilih akun anggota/Admin aktif yang terdaftar.");
      return;
    }
    if (!window.confirm("Kirim undangan Owner ke " + target.email +
      "? Hak Owner akan diberikan setelah penerima membuka tautan, login, dan menyetujui.")) return;
    setSending(true); setError(""); setNotice("");
    try {
      const result = await api("/api/owner/owner-invitations",
        jsonRequest("POST", {email: target.email, password}));
      setCandidateEmail(""); setPassword("");
      setNotice(result.message ?? "Undangan Owner berhasil diproses.");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Undangan Owner gagal dikirim.");
    } finally {
      setPassword("");
      setSending(false);
    }
  }

  async function revoke(invitation: Invitation) {
    if (cancelId !== null) return;
    if (!window.confirm("Batalkan undangan Owner untuk " + invitation.invited_email + "?")) return;
    setCancelId(invitation.id); setError(""); setNotice("");
    try {
      const result = await api("/api/owner/owner-invitations/" + invitation.id, {method:"DELETE"});
      setNotice(result.message ?? "Undangan Owner dibatalkan.");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal membatalkan undangan.");
    } finally { setCancelId(null); }
  }

  const pending = invitations.filter(item => item.status === "pending" && item.expires_at > Date.now());
  return <section className="ls-owner-invites" id="owner-add" aria-labelledby="ls-owner-invite-title">
    <header className="ls-owner-invites-heading">
      <div>
        <span className="owner-eyebrow">HAK AKSES TERTINGGI</span>
        <h3 id="ls-owner-invite-title">Undang Owner lewat email</h3>
        <p>Calon Owner harus memiliki akun anggota atau Admin yang sudah aktif. Penerima memperoleh
          akses hanya setelah membuka link email, login dengan akun sendiri, dan menerima undangan.</p>
      </div>
      <span className="ls-owner-invites-count">{pending.length} undangan aktif</span>
    </header>
    <div className="ls-owner-invites-current">Owner yang sedang login: <strong>{currentOwnerEmail}</strong></div>
    <form className="ls-owner-invites-form" onSubmit={event => void invite(event)}>
      <label htmlFor="ls-owner-invite-candidate">Akun yang akan diundang</label>
      <select id="ls-owner-invite-candidate" value={candidateEmail}
        onChange={event => setCandidateEmail(event.target.value)} required disabled={sending}>
        <option value="">Pilih anggota atau Admin yang sudah terdaftar</option>
        {candidates.map(candidate => <option key={candidate.id} value={candidate.email}>
          {candidate.display_name} — {candidate.email} ({candidate.role === "admin" ? "Admin" : "Anggota"})
        </option>)}
      </select>
      <label htmlFor="ls-owner-invite-password">Konfirmasi password akun Owner yang sedang login</label>
      <input id="ls-owner-invite-password" type="password" value={password}
        onChange={event => setPassword(event.target.value)} required minLength={10} maxLength={128}
        autoComplete="current-password" placeholder="Password LembaraSmart Owner saat ini" disabled={sending}/>
      <p className="ls-owner-invites-explain"><strong>Bukan password calon Owner.</strong> Jangan masukkan
        password saat kamu mendaftarkan akun anggota. Gunakan password LembaraSmart milik
        akun Owner yang tertera di atas.</p>
      <div className="ls-owner-invites-actions">
        <button className="button button-primary" disabled={sending || !candidateEmail || password.length < 10}
          type="submit">{sending ? "Mengirim..." : "Kirim link undangan Owner"}</button>
        <span>Berlaku 24 jam • satu kali pakai</span>
      </div>
    </form>
    {!candidates.length && <p className="ls-owner-invites-note">
      Belum ada calon Owner. Daftarkan akun anggota dengan email asli, selesaikan aktivasi, lalu perbarui halaman.
    </p>}
    <p className="ls-owner-invites-help">Jika masuk menggunakan Google atau lupa password
      LembaraSmart, buka menu akun → <strong>Edit profil &amp; keamanan</strong> untuk membuat atau
      mereset password melalui OTP email. Setelah itu login kembali sebagai Owner.</p>
    {error && <p className="owner-alert owner-alert-error" role="alert">{error}</p>}
    {notice && <p className="owner-alert owner-alert-success" role="status">{notice}</p>}
    <div className="ls-owner-invites-list">
      <div className="ls-owner-invites-list-title">
        <strong>Undangan menunggu penerimaan</strong>
        <button type="button" disabled={loading} onClick={() => void reload().catch(
          cause => setError(cause instanceof Error ? cause.message : "Gagal memperbarui daftar.")
        )}>Perbarui</button>
      </div>
      {loading && <p className="ls-owner-invites-note">Memuat undangan...</p>}
      {!loading && !pending.length && <p className="ls-owner-invites-note">Belum ada undangan Owner aktif.</p>}
      {!loading && pending.map(item => <div className="ls-owner-invites-row" key={item.id}>
        <div><strong>{item.invited_email}</strong>
          <small>Menunggu penerima · Kedaluwarsa {new Date(item.expires_at).toLocaleString("id-ID")}</small>
        </div>
        <button className="button button-ghost" type="button" disabled={cancelId !== null}
          onClick={() => void revoke(item)}>{cancelId === item.id ? "Membatalkan..." : "Batalkan"}</button>
      </div>)}
    </div>
  </section>;
}
