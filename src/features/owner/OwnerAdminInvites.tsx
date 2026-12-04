import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, jsonRequest } from "../../shared/api";
import "./OwnerAdminInvites.css";

type Invitation = {
  id: number;
  invited_email: string;
  status: "pending" | "accepted" | "revoked";
  expires_at: number;
  created_at: string;
};

export default function OwnerAdminInvites() {
  const [email, setEmail] = useState("");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<Invitation[]>("/api/owner/admin-invitations");
      setInvitations(result.data ?? []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load().catch((cause: unknown) =>
      setError(cause instanceof Error ? cause.message : "Gagal mengambil undangan."));
  }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setNotice(""); setError("");
    try {
      const result = await api("/api/owner/admin-invitations", jsonRequest("POST", { email }));
      setEmail("");
      setNotice(result.message ?? "Undangan dikirim.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mengirim undangan.");
    } finally { setSending(false); }
  }

  async function cancel(invitation: Invitation) {
    if (cancelId !== null) return;
    if (!window.confirm(`Batalkan undangan Admin untuk ${invitation.invited_email}?`)) return;
    setCancelId(invitation.id);
    setNotice(""); setError("");
    try {
      const result = await api(`/api/owner/admin-invitations/${invitation.id}`, { method: "DELETE" });
      setNotice(result.message ?? "Undangan dibatalkan.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal membatalkan undangan.");
    } finally { setCancelId(null); }
  }

  const pending = invitations.filter(i => i.status === "pending" && i.expires_at > Date.now());
  return (
    <section className="ls-admin-invites" aria-label="Undangan Admin">
      <div className="ls-admin-invite-heading">
        <div>
          <span className="owner-eyebrow">UNDANG ADMIN</span>
          <h3>Tambah Admin lewat email</h3>
          <p>Masukkan Gmail calon Admin. Undangan berlaku 48 jam. Penerima harus login atau mendaftar dengan email yang sama sebelum akses diberikan.</p>
        </div>
        <span className="ls-admin-invite-count">{pending.length} undangan aktif</span>
      </div>
      <form className="ls-admin-invite-form" onSubmit={invite}>
        <label htmlFor="ls-invite-email">Email calon Admin</label>
        <div className="ls-admin-invite-form-row">
          <input type="email" id="ls-invite-email" name="email" placeholder="nama@gmail.com" required
            maxLength={254} autoComplete="off" value={email}
            onChange={event => setEmail(event.target.value)} />
          <button className="button button-primary" type="submit" disabled={sending || !email.trim()}>
            {sending ? "Mengirim..." : "Kirim Undangan"}
          </button>
        </div>
      </form>
      {error && <p className="owner-alert owner-alert-error" role="alert">{error}</p>}
      {notice && <p className="owner-alert owner-alert-success" role="status">{notice}</p>}
      <div className="ls-admin-invite-list">
        {loading && <p>Memuat undangan...</p>}
        {!loading && pending.length === 0 && <p>Belum ada undangan Admin yang aktif.</p>}
        {!loading && pending.map(item => (
          <div className="ls-admin-invite-row" key={item.id}>
            <div>
              <strong>{item.invited_email}</strong>
              <small>Menunggu penerimaan · Berakhir {new Date(item.expires_at).toLocaleString("id-ID")}</small>
            </div>
            <button className="button button-ghost" type="button" disabled={cancelId !== null}
              onClick={() => void cancel(item)}>{cancelId === item.id ? "Membatalkan..." : "Batalkan"}</button>
          </div>
        ))}
      </div>
    </section>
  );
}
