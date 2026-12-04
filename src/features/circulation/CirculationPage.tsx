import { useCallback, useEffect, useState } from "react";
import type { Book, User } from "../../shared/types";
import { isStaff } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import QrCamera from "./QrCamera";
import "./CirculationPage.css";

type Loan = {
  id: number;
  book_id: number;
  user_id: number;
  status: string;
  duration_days: number;
  approved_at: number | null;
  approved_by: number | null;
  title: string;
  author: string;
  borrower: string;
  borrower_email: string;
  copy_code: string | null;
  requested_at: number;
  issued_at: number | null;
  due_at: number | null;
  returned_at: number | null;
  fine_idr: number;
};

type ReturnPreview = {
  id: number;
  title: string;
  borrower: string;
  copy_code: string;
  due_at: number;
  late_days: number;
  fine_idr_estimate: number;
};

type Props = {
  user: User;
  books: Book[];
  focusLoanId?: number | null;
  refresh: () => Promise<void>;
  onOpenLabels: () => void;
};

const rupiah = (n: number) => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0,
}).format(n);

const date = (ms: number | null) => ms
  ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(ms) + " WIB"
  : "—";

function loanStatus(loan: Loan) {
  if (loan.status === "pending") return loan.approved_at ? "Disetujui, tunggu QR" : "Menunggu ACC";
  const status: Record<string, string> = {
    active: "Sedang dipinjam", returned: "Sudah dikembalikan",
    cancelled: "Dibatalkan", rejected: "Ditolak",
  };
  return status[loan.status] || loan.status;
}

export default function CirculationPage({ user, books, focusLoanId, refresh, onOpenLabels }: Props) {
  const staff = isStaff(user.role);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loanId, setLoanId] = useState("");
  const [checkoutCode, setCheckoutCode] = useState("");
  const [returnCode, setReturnCode] = useState("");
  const [returnPreview, setReturnPreview] = useState<ReturnPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const result = await api<Loan[]>(staff ? "/api/loans?scope=all" : "/api/loans");
    setLoans(result.data || []);
  }, [staff]);

  useEffect(() => {
    void load().catch(cause => setError(cause instanceof Error ? cause.message : "Gagal memuat pinjaman."));
  }, [load]);

  useEffect(() => {
    if (!focusLoanId || !loans.some(loan => loan.id === focusLoanId)) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("ls-loan-" + focusLoanId)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusLoanId, loans]);

  useEffect(() => {
    if (staff && focusLoanId && loans.some(loan => loan.id === focusLoanId && loan.status === "pending" && loan.approved_at)) {
      setLoanId(String(focusLoanId));
    }
  }, [staff, focusLoanId, loans]);

  const reload = async () => { await load(); await refresh(); };

  async function action(url: string, payload: object = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await api(url, jsonRequest("POST", payload));
      setMessage(result.message || "Berhasil diproses.");
      if (url.endsWith("/checkout")) { setLoanId(""); setCheckoutCode(""); }
      if (url.endsWith("/return")) { setReturnCode(""); setReturnPreview(null); }
      await reload();
      window.dispatchEvent(new Event("ls-notifications-updated"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Proses tidak berhasil.");
    } finally {
      setBusy(false);
    }
  }

  async function inspectReturn() {
    if (!returnCode || busy) return;
    setBusy(true);
    setError("");
    setReturnPreview(null);
    try {
      const result = await api<ReturnPreview>("/api/loans/return-preview?copy_code=" + encodeURIComponent(returnCode));
      setReturnPreview(result.data || null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kode tidak ditemukan.");
    } finally {
      setBusy(false);
    }
  }

  const awaitingApproval = loans.filter(loan => loan.status === "pending" && !loan.approved_at);
  const awaitingHandoff = loans.filter(loan => loan.status === "pending" && !!loan.approved_at);
  const selection = awaitingHandoff.find(loan => String(loan.id) === loanId);
  const noCopies = books.length === 0;

  return (
    <section className="circulation-section" aria-labelledby="ls-circulation-title">
      <header className="circulation-heading">
        <span className="eyebrow light">LEMBARASMART / ALUR PEMINJAMAN FISIK</span>
        <h2 id="ls-circulation-title">{staff ? "Sirkulasi perpustakaan" : "Pinjaman saya"}</h2>
        <p>{staff
          ? "Persetujuan dilakukan oleh petugas. Scan QR hanya saat penyerahan dan pengembalian buku fisik."
          : "Pantau status pengajuanmu. Durasi pinjaman mulai dihitung setelah buku diserahkan petugas."}</p>
      </header>
      {message && <p className="circulation-notice" role="status">{message}</p>}
      {error && <p className="circulation-error" role="alert">{error}</p>}

      {staff && <>
        <div className="circulation-workflow">
          <span><strong>01</strong> ACC pengajuan</span>
          <span><strong>02</strong> Scan QR & serahkan</span>
          <span><strong>03</strong> Scan QR & kembalikan</span>
        </div>

        <div className="circulation-work-grid">
          <section className="circulation-box circulation-step">
            <header className="circulation-step-title">
              <span className="circulation-step-number">01</span>
              <div><h3>Persetujuan pengajuan</h3><p>Periksa peminjam dan buku, lalu pilih ACC atau Tolak. Belum perlu scan QR.</p></div>
            </header>
            {awaitingApproval.length === 0
              ? <p className="circulation-empty">Tidak ada pengajuan yang menunggu ACC.</p>
              : <div className="circulation-approval-list">
                {awaitingApproval.map(loan => (
                  <article key={loan.id} className="circulation-approval-card">
                    <small>Pengajuan #{loan.id} · {date(loan.requested_at)}</small>
                    <strong>{loan.title}</strong>
                    <span>{loan.borrower} · {loan.duration_days} hari</span>
                    <div className="circulation-approval-actions">
                      <button type="button" className="button button-primary" disabled={busy}
                        onClick={() => void action("/api/loans/" + loan.id + "/approve")}>ACC pengajuan</button>
                      <button type="button" className="button button-ghost" disabled={busy}
                        onClick={() => void action("/api/loans/" + loan.id + "/reject")}>Tolak</button>
                    </div>
                  </article>
                ))}
              </div>}
          </section>

          <section className="circulation-box circulation-step">
            <header className="circulation-step-title">
              <span className="circulation-step-number">02</span>
              <div><h3>Serahkan buku fisik</h3><p>Pilih pengajuan yang disetujui, lalu scan QR pada eksemplar yang benar-benar diserahkan.</p></div>
            </header>
            <label htmlFor="ls-approved-loan">Pengajuan sudah ACC</label>
            <select id="ls-approved-loan" value={loanId} onChange={event => { setLoanId(event.target.value); setCheckoutCode(""); }}>
              <option value="">Pilih pengajuan...</option>
              {awaitingHandoff.map(loan => <option key={loan.id} value={loan.id}>
                #{loan.id} — {loan.borrower} — {loan.title}
              </option>)}
            </select>
            {selection && <p className="circulation-context"><strong>{selection.title}</strong> untuk {selection.borrower} · {selection.duration_days} hari</p>}
            <label htmlFor="ls-checkout-qr">Kode QR eksemplar</label>
            <input id="ls-checkout-qr" value={checkoutCode} placeholder="LSB-000001-0001"
              onChange={event => setCheckoutCode(event.target.value.trim().toUpperCase())} />
            <QrCamera onScan={setCheckoutCode}/>
            <button type="button" className="button button-primary" disabled={busy || !selection || !/^LSB-\d{6}-\d{4,5}$/.test(checkoutCode)}
              onClick={() => void action("/api/loans/" + loanId + "/checkout", { copy_code: checkoutCode })}>
              Konfirmasi penyerahan
            </button>
            <p className="circulation-step-hint">Stok dan tanggal jatuh tempo diperbarui saat buku diserahkan, bukan saat ACC.</p>
          </section>

          <section className="circulation-box circulation-step">
            <header className="circulation-step-title">
              <span className="circulation-step-number">03</span>
              <div><h3>Pengembalian buku</h3><p>Scan label untuk melihat transaksi, lalu konfirmasi pengembalian secara terpisah.</p></div>
            </header>
            <label htmlFor="ls-return-qr">Kode QR eksemplar</label>
            <input id="ls-return-qr" value={returnCode} placeholder="LSB-000001-0001"
              onChange={event => { setReturnCode(event.target.value.trim().toUpperCase()); setReturnPreview(null); }} />
            <QrCamera onScan={code => { setReturnCode(code); setReturnPreview(null); }} />
            <button className="button button-ghost" type="button"
              disabled={busy || !/^LSB-\d{6}-\d{4,5}$/.test(returnCode)} onClick={() => void inspectReturn()}>
              Periksa transaksi
            </button>
            {returnPreview && <div className="circulation-return-preview" role="region" aria-label="Konfirmasi pengembalian">
              <small>TRANSAKSI DITEMUKAN · #{returnPreview.id}</small>
              <strong>{returnPreview.title}</strong>
              <span>Peminjam: {returnPreview.borrower}</span>
              <span>Jatuh tempo: {date(returnPreview.due_at)}</span>
              <span>Perkiraan denda: {rupiah(returnPreview.fine_idr_estimate)}</span>
              <button className="button button-primary" type="button" disabled={busy}
                onClick={() => void action("/api/loans/return", { copy_code: returnPreview.copy_code })}>
                Selesaikan pengembalian
              </button>
            </div>}
            <p className="circulation-step-hint">Scan QR saja tidak otomatis menyelesaikan pengembalian. Denda hanya dicatat sebagai simulasi.</p>
          </section>
        </div>

        <div className="circulation-label-shortcut">
          <div><strong>QR & Label Buku</strong><p>{noCopies ? "Belum ada judul buku." : "Lihat kode setiap eksemplar, lokasi rak, pratinjau QR besar, dan cetak label A4."}</p></div>
          <button type="button" className="button button-ghost" onClick={onOpenLabels}>Buka QR & Label →</button>
        </div>
      </>}

      <section className="circulation-box circulation-transactions">
        <div className="circulation-table-heading">
          <h3>{staff ? "Daftar pengajuan & riwayat" : "Riwayat peminjaman"}</h3>
          <button className="button button-ghost" disabled={busy} type="button"
            onClick={() => void load().catch(cause => setError(cause instanceof Error ? cause.message : "Tidak dapat memuat ulang."))}>Muat ulang</button>
        </div>
        {!loans.length ? <p>Belum ada pengajuan buku.</p> :
          <div className="circulation-table-wrap">
            <table className="circulation-table">
              <thead><tr><th>Pinjaman</th>{staff && <th>Anggota</th>}<th>Status</th><th>Tanggal</th><th>Eksemplar / Denda</th><th>Aksi</th></tr></thead>
              <tbody>{loans.map(loan => (
                <tr key={loan.id} id={"ls-loan-" + loan.id} className={focusLoanId === loan.id ? "circulation-target" : undefined}>
                  <td><strong>{loan.title}</strong><small>#{loan.id} · {loan.duration_days} hari</small></td>
                  {staff && <td>{loan.borrower}</td>}
                  <td><span className={"loan-pill " + (loan.status === "pending" && loan.approved_at ? "approved" : loan.status)}>{loanStatus(loan)}</span></td>
                  <td><small>Diajukan: {date(loan.requested_at)}</small><small>Disetujui: {date(loan.approved_at)}</small><small>Jatuh tempo: {date(loan.due_at)}</small></td>
                  <td><small>{loan.copy_code || "Belum dipilih"}</small>{loan.fine_idr > 0 && <small>Denda: {rupiah(loan.fine_idr)}</small>}</td>
                  <td>
                    {loan.status === "pending" && (!staff || loan.user_id === user.id) &&
                      <button type="button" className="action-link" disabled={busy} onClick={() => void action("/api/loans/" + loan.id + "/cancel")}>Batalkan</button>}
                    {staff && loan.status === "pending" && loan.approved_at === null &&
                      <button type="button" className="action-link" disabled={busy} onClick={() => void action("/api/loans/" + loan.id + "/approve")}>ACC</button>}
                    {staff && loan.status === "pending" &&
                      <button type="button" className="action-link" disabled={busy} onClick={() => void action("/api/loans/" + loan.id + "/reject")}>Tolak</button>}
                    {staff && loan.status === "pending" && loan.approved_at !== null &&
                      <button type="button" className="action-link" disabled={busy} onClick={() => { setLoanId(String(loan.id)); window.scrollTo({top:0,behavior:"smooth"}); }}>Scan QR</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
      </section>
    </section>
  );
}
