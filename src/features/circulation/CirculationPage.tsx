import { useCallback, useEffect, useState } from "react";
import type { Book, User } from "../../shared/types";
import { isStaff } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import { QRCodeSVG } from "qrcode.react";
import LoanPass from "./LoanPass";
import { loanQrValue, parseLoanQr } from "./loanQr";
import QrCamera from "./QrCamera";
import ScannerInput from "./ScannerInput";
import "./CirculationPage.css";

type Loan = {
  id: number;
  book_id: number;
  user_id: number;
  status: string;
  duration_days: number;
  approved_at: number | null;
  approved_by: number | null;
  incident_closed_kind: "lost" | "damaged" | null;
  incident_closed_at: number | null;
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
  if (loan.incident_closed_kind) return loan.incident_closed_kind === "lost"
    ? "Ditutup: buku hilang" : "Ditutup: buku rusak";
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
  const [loanQrCode, setLoanQrCode] = useState("");
  const [scannedLoan, setScannedLoan] = useState<Loan | null>(null);
  const [passLoan, setPassLoan] = useState<Loan | null>(null);
  const [checkoutCode, setCheckoutCode] = useState("");
  const [returnCode, setReturnCode] = useState("");
  const [returnPreview, setReturnPreview] = useState<ReturnPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reportLoan, setReportLoan] = useState<Loan | null>(null);
  const [reportKind, setReportKind] = useState<"lost"|"damaged">("lost");
  const [reportNote, setReportNote] = useState("");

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
      if (url.endsWith("/approve") && scannedLoan) {
        setScannedLoan(null);
        setLoanQrCode("");
        setLoanId(String(scannedLoan.id));
      }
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

  async function submitIncident(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy||!reportLoan?.copy_code||reportNote.trim().length<8)return;
    setBusy(true);setError("");setMessage("");
    try{
      const result=await api("/api/inventory/incidents",jsonRequest("POST",{
        copy_code:reportLoan.copy_code,kind:reportKind,note:reportNote.trim(),
      }));
      setMessage(result.message||"Laporan kondisi buku berhasil dicatat.");
      setReportLoan(null);setReportNote("");
      await reload();
      window.dispatchEvent(new Event("ls-notifications-updated"));
    }catch(cause){setError(cause instanceof Error?cause.message:"Laporan kondisi buku gagal.");}
    finally{setBusy(false);}
  }

  async function inspectReturn(code = returnCode) {
    const parsedCode = code.trim().toUpperCase();
    if (!/^LSB-\d{6}-\d{4,5}$/.test(parsedCode) || busy) return;
    setBusy(true);
    setError("");
    setReturnPreview(null);
    try {
      const result = await api<ReturnPreview>("/api/loans/return-preview?copy_code=" + encodeURIComponent(parsedCode));
      setReturnPreview(result.data || null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kode tidak ditemukan.");
    } finally {
      setBusy(false);
    }
  }

  async function findLoanByQr(code: string) {
    const id = parseLoanQr(code);
    setScannedLoan(null);
    setLoanId("");
    if (id === null) {
      setError("Kode QR pengajuan tidak valid. Contoh: LSL-00000001.");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      // Fetch the specific loan using the authenticated staff session.
      // The QR is just a lookup reference; it does NOT authorize approval.
      const result = await api<Loan>("/api/loans/" + id);
      if (!result.data) throw new Error("Pengajuan tidak ditemukan.");
      setScannedLoan(result.data);
      if (result.data.status === "pending" && result.data.approved_at) {
        setLoanId(String(result.data.id));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memeriksa QR pengajuan.");
    } finally {
      setBusy(false);
    }
  }

  const awaitingApproval = loans.filter(loan => loan.status === "pending" && !loan.approved_at);
  const awaitingHandoff = loans.filter(loan => loan.status === "pending" && !!loan.approved_at);
  const selection = awaitingHandoff.find(loan => String(loan.id) === loanId);
  const noCopies = books.length === 0;
  const openCount = loans.filter(loan => loan.status === "pending" || loan.status === "active").length;
  const quotaRemaining = Math.max(0, 3 - openCount);

  return (
    <section className="circulation-section" aria-labelledby="ls-circulation-title">
      <header className="circulation-heading">
        <span className="eyebrow light">LEMBARASMART / ALUR PEMINJAMAN FISIK</span>
        <h2 id="ls-circulation-title">{staff ? "Sirkulasi perpustakaan" : "Pinjaman saya"}</h2>
        <p>{staff
          ? "ACC bisa melalui tombol atau scan QR pengajuan (LSL-...). Saat buku diserahkan dan dikembalikan, scan QR label buku fisik (LSB-...)."
          : "Pantau pengajuan dan tunjukkan QR pengajuan kepada petugas. Durasi pinjam dimulai setelah buku fisik diserahkan."}</p>
      </header>
      {message && <p className="circulation-notice" role="status">{message}</p>}
      {error && <p className="circulation-error" role="alert">{error}</p>}

      {!staff && (
        <div className="circulation-quota" role="status" aria-label="Batas pinjaman anggota">
          <div>
            <strong>Batas 3 buku sekaligus</strong>
            <p>Pengajuan menunggu ACC dan buku yang sedang dipinjam sama-sama dihitung. Setelah dikembalikan, dibatalkan, atau ditolak, slot kembali tersedia.</p>
          </div>
          <div className="circulation-quota-status">
            <span>{openCount} / 3</span>
            <small>{quotaRemaining===0?"Batas tercapai":quotaRemaining+" slot tersedia"}</small>
          </div>
        </div>
      )}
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
            <div className="circulation-loan-scan">
              <strong>QR pengajuan (LSL-...) — untuk ACC</strong>
              <p>Anggota memperlihatkan QR dari Pinjaman Saya. Scan hanya untuk mencari pengajuan sebelum petugas klik ACC.</p>
              <ScannerInput id="ls-member-loan-code" label="Nomor QR pengajuan"
                kind="loan" placeholder="LSL-00000001" value={loanQrCode}
                disabled={busy} onChange={setLoanQrCode}
                onEnter={code => void findLoanByQr(code)} />
              <button className="button button-ghost" type="button" disabled={busy || parseLoanQr(loanQrCode) === null}
                onClick={() => void findLoanByQr(loanQrCode)}>
                Cari pengajuan
              </button>
              <QrCamera kind="loan" onScan={code => { setLoanQrCode(code); void findLoanByQr(code); }} />
              {scannedLoan && <div className="circulation-scanned-loan" role="region" aria-label="Hasil scan QR pengajuan">
                <small>HASIL SCAN · #{scannedLoan.id}</small>
                <strong>{scannedLoan.title}</strong>
                <span>Anggota: {scannedLoan.borrower}</span>
                <span>Durasi: {scannedLoan.duration_days} hari</span>
                <span>Status: {loanStatus(scannedLoan)}</span>
                {scannedLoan.status === "pending" && !scannedLoan.approved_at &&
                  <button type="button" className="button button-primary" disabled={busy}
                    onClick={() => void action("/api/loans/" + scannedLoan.id + "/approve")}>ACC pengajuan ini</button>}
                {scannedLoan.status === "pending" && scannedLoan.approved_at &&
                  <span className="circulation-scan-hint">Pengajuan sudah ACC. Lanjut ke bagian Serahkan Buku dan scan QR fisiknya.</span>}
              </div>}
            </div>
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
              <div><h3>Serahkan buku fisik</h3><p>Pilih pengajuan yang sudah ACC, lalu scan QR BUKU (LSB-...) yang ada pada label buku fisik. Bukan QR pengajuan anggota.</p></div>
            </header>
            <label htmlFor="ls-approved-loan">Pengajuan sudah ACC</label>
            <select id="ls-approved-loan" value={loanId} onChange={event => { setLoanId(event.target.value); setCheckoutCode(""); }}>
              <option value="">Pilih pengajuan...</option>
              {awaitingHandoff.map(loan => <option key={loan.id} value={loan.id}>
                #{loan.id} — {loan.borrower} — {loan.title}
              </option>)}
            </select>
            {selection && <p className="circulation-context"><strong>{selection.title}</strong> untuk {selection.borrower} · {selection.duration_days} hari</p>}
            <ScannerInput id="ls-checkout-qr" label="Kode QR / barcode eksemplar"
              kind="copy" placeholder="LSB-000001-0001" value={checkoutCode}
              disabled={busy} onChange={setCheckoutCode}
              onEnter={code => {
                setCheckoutCode(code);
                setError("");
                setMessage("Kode buku terbaca. Cocokkan pengajuan, lalu klik Konfirmasi penyerahan.");
              }} />
            <QrCamera onScan={setCheckoutCode}/>
            <button type="button" className="button button-primary" disabled={busy || !selection || !/^LSB-\d{6}-\d{4,5}$/.test(checkoutCode)}
              onClick={() => void action("/api/loans/" + loanId + "/checkout", { copy_code: checkoutCode })}>
              Konfirmasi penyerahan
            </button>
            <p className="circulation-step-hint">Stok dan tanggal jatuh tempo berubah setelah penyerahan dikonfirmasi.</p>
            <button type="button" className="circulation-book-qr-link" onClick={onOpenLabels}>Lihat / cetak QR BUKU fisik (LSB-...) →</button>
          </section>

          <section className="circulation-box circulation-step">
            <header className="circulation-step-title">
              <span className="circulation-step-number">03</span>
              <div><h3>Pengembalian buku</h3><p>Scan QR pada buku fisik yang dikembalikan (LSB-...), lalu periksa transaksi sebelum konfirmasi.</p></div>
            </header>
            <ScannerInput id="ls-return-qr" label="Kode QR / barcode eksemplar"
              kind="copy" placeholder="LSB-000001-0001" value={returnCode}
              disabled={busy}
              onChange={code => { setReturnCode(code); setReturnPreview(null); }}
              onEnter={code => void inspectReturn(code)} />
            <QrCamera onScan={code => {
              setReturnCode(code);
              setReturnPreview(null);
              void inspectReturn(code);
            }} />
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

      {!staff && loans.some(loan => loan.status === "pending" || loan.status === "active") && (
        <section className="circulation-member-qr" aria-labelledby="ls-member-qr-title">
          <div className="circulation-member-qr-head">
            <div>
              <span className="eyebrow light">KARTU PENGAJUAN</span>
              <h3 id="ls-member-qr-title">QR Peminjaman Saya</h3>
              <p>QR ini untuk mencari dan menyetujui pengajuan. Saat buku diambil, petugas akan memindai QR berbeda yang ditempel pada buku fisik.</p>
            </div>
          </div>
          <div className="circulation-member-qr-grid">
            {loans.filter(loan => loan.status === "pending" || loan.status === "active").map(loan => (
              <article className="circulation-member-qr-card" key={loan.id}>
                <div className="circulation-member-qr-art" role="img"
                  aria-label={"Kode QR pengajuan " + loanQrValue(loan.id)}>
                  <QRCodeSVG value={loanQrValue(loan.id)} size={108} level="Q"
                    marginSize={2} fgColor="#112D46" bgColor="#FFFFFF" />
                </div>
                <div className="circulation-member-qr-info">
                  <small>#{loan.id} · {loanStatus(loan)}</small>
                  <strong>{loan.title}</strong>
                  <span>{loanQrValue(loan.id)}</span>
                  <button type="button" onClick={() => setPassLoan(loan)}>Perbesar & tampilkan QR</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {passLoan && <LoanPass loan={passLoan} onClose={() => setPassLoan(null)} />}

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
                    {!staff && <button type="button" className="action-link" onClick={() => setPassLoan(loan)}>Lihat QR</button>}
                    {!staff && loan.status==="active" && !!loan.copy_code &&
                      <button type="button" className="action-link" disabled={busy}
                        onClick={() => {setReportLoan(loan);setReportKind("lost");setReportNote("");}}>
                        Laporkan hilang / rusak
                      </button>}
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
      {!staff && reportLoan && <form className="circulation-member-incident" onSubmit={event=>void submitIncident(event)}>
        <div className="circulation-member-incident-heading">
          <h3>Laporkan buku hilang / rusak</h3>
          <button type="button" onClick={()=>setReportLoan(null)} disabled={busy}>Tutup</button>
        </div>
        <p><strong>{reportLoan.title}</strong> · Eksemplar {reportLoan.copy_code}. Laporan akan diperiksa Owner/Admin sebelum inventaris diubah.</p>
        <label htmlFor="ls-report-kind">Kondisi buku</label>
        <select id="ls-report-kind" value={reportKind}
          onChange={event=>setReportKind(event.target.value as "lost"|"damaged")}>
          <option value="lost">Hilang</option><option value="damaged">Rusak</option>
        </select>
        <label htmlFor="ls-report-details">Penjelasan kejadian</label>
        <textarea id="ls-report-details" rows={4} maxLength={1000} minLength={8}
          placeholder="Jelaskan kapan dan bagaimana buku hilang atau rusak..." required
          value={reportNote} onChange={event=>setReportNote(event.target.value)} />
        <button className="button button-primary" type="submit"
          disabled={busy||reportNote.trim().length<8}>Kirim laporan</button>
        <small>Ini bukan pembayaran denda. Petugas perlu memverifikasi laporan dan penggantian.</small>
      </form>}
    </section>
  );
}
