import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Book, User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import "./InventoryIncidentsPage.css";

type Copy = {
  id:number;book_id:number;copy_code:string;copy_number:number;
  retired_at:number|null;condition_state:"good"|"lost"|"damaged";
  borrowed:number;title:string;author:string;isbn:string;
  rack_code:string|null;edition_isbn:string|null;
};
type Incident = {
  id:number;copy_id:number;book_id:number;loan_id:number|null;
  kind:"lost"|"damaged";status:"pending"|"confirmed"|"rejected"|"replaced";
  report_note:string;reported_by:number;reported_at:number;
  verified_by:number|null;verified_at:number|null;decision_note:string;
  replaced_at:number|null;replacement_copy_id:number|null;replacement_isbn:string|null;
  isbn_override_reason:string;copy_code:string;book_title:string;
  book_isbn:string;reporter:string;borrower:string|null;
  replacement_copy_code:string|null;
};
type Props = { user: User; books: Book[]; onChanged: () => Promise<void>; onOpenLabels: () => void };
type Filter = "open"|"all"|"done";
const date=(ms:number|null)=>ms
  ? new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(ms)+" WIB"
  : "—";
const kindName=(kind:string)=>kind==="lost"?"Hilang":"Rusak";
const statusName:Record<Incident["status"],string>={
  pending:"Menunggu verifikasi",
  confirmed:"Dikonfirmasi — menunggu pengganti",
  rejected:"Ditolak",
  replaced:"Diganti",
};
const cleanIsbn=(input:string)=>input.replace(/[\s-]/g,"");

export default function InventoryIncidentsPage({user,books,onChanged,onOpenLabels}:Props){
  const [copies,setCopies]=useState<Copy[]>([]);
  const [incidents,setIncidents]=useState<Incident[]>([]);
  const [copyCode,setCopyCode]=useState("");
  const [kind,setKind]=useState<"lost"|"damaged">("lost");
  const [reportNote,setReportNote]=useState("");
  const [filter,setFilter]=useState<Filter>("open");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [processingId,setProcessingId]=useState<number|null>(null);
  const [processingAction,setProcessingAction]=useState<"confirm"|"reject"|"replace"|null>(null);
  const [decisionNote,setDecisionNote]=useState("");
  const [replacementIsbn,setReplacementIsbn]=useState("");
  const [overrideReason,setOverrideReason]=useState("");

  const load=useCallback(async()=>{
    const [copyResponse,incidentResponse]=await Promise.all([
      api<Copy[]>("/api/book-copies?scope=all"),
      api<Incident[]>("/api/inventory/incidents"),
    ]);
    setCopies(copyResponse.data||[]);
    setIncidents(incidentResponse.data||[]);
  },[]);
  useEffect(()=>{
    let alive=true;
    void load().catch(cause=>{
      if(alive)setError(cause instanceof Error?cause.message:"Gagal memuat inventaris.");
    }).finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[load]);

  const bookOptions=useMemo(()=>new Map(books.map(book=>[book.id,book])),[books]);
  const selectedCopy=copies.find(copy=>copy.copy_code===copyCode);
  const available=copies.filter(copy=>!copy.retired_at&&copy.condition_state==="good");
  const shown=incidents.filter(incident=>filter==="all"
    || (filter==="open"&&["pending","confirmed"].includes(incident.status))
    || (filter==="done"&&["replaced","rejected"].includes(incident.status)));
  const selected=incidents.find(incident=>incident.id===processingId);
  const canonical=selected?.book_isbn||"";
  const replacementDifferent=cleanIsbn(replacementIsbn)!==cleanIsbn(canonical);

  async function refresh(){
    await Promise.all([load(),onChanged()]);
    window.dispatchEvent(new Event("ls-notifications-updated"));
  }

  async function sendReport(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    setBusy(true);setError("");setSuccess("");
    try{
      const result=await api("/api/inventory/incidents",jsonRequest("POST",{
        copy_code:copyCode,kind,note:reportNote.trim(),
      }));
      setSuccess(result.message||"Laporan berhasil dibuat.");
      setReportNote("");setCopyCode("");
      await refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"Laporan gagal dibuat.");}
    finally{setBusy(false);}
  }

  function startAction(incident:Incident,action:"confirm"|"reject"|"replace"){
    setProcessingId(incident.id);setProcessingAction(action);
    setDecisionNote("");setError("");setSuccess("");
    setReplacementIsbn(incident.book_isbn);setOverrideReason("");
  }
  async function submitAction(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy||!selected||!processingAction)return;
    setBusy(true);setError("");setSuccess("");
    const action=processingAction;
    try{
      const payload=action==="replace"?{
        isbn:cleanIsbn(replacementIsbn),
        override_reason:overrideReason.trim(),
        note:decisionNote.trim(),
      }:{note:decisionNote.trim()};
      const response=await api("/api/inventory/incidents/"+selected.id+"/"+action,
        jsonRequest("POST",payload));
      setSuccess(response.message||"Perubahan tersimpan.");
      setProcessingId(null);setProcessingAction(null);
      await refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"Tindakan gagal.");}
    finally{setBusy(false);}
  }

  return <section className="ls-incident-page" aria-labelledby="ls-incident-title">
    <header className="ls-incident-intro">
      <div>
        <span className="ls-incident-eyebrow">INVENTARIS / KONDISI FISIK</span>
        <h1 id="ls-incident-title">Buku hilang & rusak</h1>
        <p>Kelola kejadian berdasarkan eksemplar. Nomor ISBN menunjukkan edisi, sedangkan kode LSB melekat pada satu buku fisik dan tidak akan digunakan ulang.</p>
      </div>
      <button type="button" className="ls-incident-qr-link" onClick={onOpenLabels}>Lihat QR & Label Buku →</button>
    </header>
    <div className="ls-incident-steps">
      <span><b>01</b> Laporkan kondisi</span>
      <span><b>02</b> Verifikasi & tarik eksemplar</span>
      <span><b>03</b> Cek ISBN & terbitkan LSB baru</span>
    </div>
    {error&&<p className="ls-incident-error" role="alert">{error}</p>}
    {success&&<p className="ls-incident-success" role="status">{success}</p>}

    <div className="ls-incident-layout">
      <form className="ls-incident-panel ls-incident-new" onSubmit={event=>void sendReport(event)}>
        <span className="ls-incident-kicker">LAPORAN BARU</span>
        <h2>Catat buku bermasalah</h2>
        <p>Laporkan fisik buku yang hilang atau rusak. Saat masih menunggu verifikasi, eksemplar tidak bisa dipinjamkan kembali.</p>
        <label htmlFor="ls-incident-copy">Kode LSB eksemplar</label>
        <select id="ls-incident-copy" value={copyCode} required disabled={loading||busy}
          onChange={event=>setCopyCode(event.target.value)}>
          <option value="">Pilih eksemplar...</option>
          {available.map(copy=><option key={copy.id} value={copy.copy_code}>
            {copy.copy_code} · {copy.title}{copy.borrowed?" (sedang dipinjam)":""}
          </option>)}
        </select>
        {selectedCopy&&<div className="ls-incident-selected">
          <strong>{selectedCopy.title}</strong>
          <small>ISBN: {selectedCopy.edition_isbn||selectedCopy.isbn}</small>
          <small>{selectedCopy.rack_code?"Rak "+selectedCopy.rack_code:"Rak belum ditentukan"}</small>
          {selectedCopy.borrowed>0&&<small className="ls-incident-warning">Sedang dipinjam. Konfirmasi hilang/rusak akan menutup transaksi dengan catatan khusus.</small>}
        </div>}
        <label htmlFor="ls-incident-kind">Kondisi yang dilaporkan</label>
        <select id="ls-incident-kind" value={kind} disabled={busy}
          onChange={event=>setKind(event.target.value as "lost"|"damaged")}>
          <option value="lost">Buku hilang</option><option value="damaged">Buku rusak</option>
        </select>
        <label htmlFor="ls-incident-note">Kronologi kejadian</label>
        <textarea id="ls-incident-note" rows={5} required minLength={8} maxLength={1000}
          placeholder="Contoh: buku dikembalikan dengan bagian sampul dan halaman rusak..."
          value={reportNote} disabled={busy} onChange={event=>setReportNote(event.target.value)}/>
        <button className="ls-incident-primary" type="submit"
          disabled={busy||loading||!copyCode||reportNote.trim().length<8}>Catat laporan</button>
      </form>
      <div className="ls-incident-panel ls-incident-history">
        <div className="ls-incident-list-head">
          <div><span className="ls-incident-kicker">JEJAK INVENTARIS</span><h2>Riwayat penanganan</h2></div>
          <select aria-label="Filter laporan" value={filter} onChange={event=>setFilter(event.target.value as Filter)}>
            <option value="open">Perlu ditangani</option>
            <option value="all">Semua laporan</option>
            <option value="done">Sudah selesai</option>
          </select>
        </div>
        {loading?<p className="ls-incident-empty">Memuat laporan...</p>
        :shown.length===0?<p className="ls-incident-empty">Belum ada laporan pada kategori ini.</p>
        :<div className="ls-incident-list">{shown.map(incident=><article className="ls-incident-item" key={incident.id}>
          <div className="ls-incident-item-head">
            <span className="ls-incident-kind">{kindName(incident.kind)} · #{incident.id}</span>
            <span className={"ls-incident-state "+incident.status}>{statusName[incident.status]}</span>
          </div>
          <h3>{incident.book_title}</h3>
          <p className="ls-incident-code">{incident.copy_code} <small>· ISBN {incident.book_isbn}</small></p>
          <p className="ls-incident-report">{incident.report_note}</p>
          <dl className="ls-incident-meta">
            <div><dt>Dilaporkan</dt><dd>{incident.reporter} · {date(incident.reported_at)}</dd></div>
            {incident.borrower&&<div><dt>Peminjam</dt><dd>{incident.borrower} {incident.loan_id?"· Pinjaman #"+incident.loan_id:""}</dd></div>}
            {incident.verified_at&&<div><dt>Diverifikasi</dt><dd>{date(incident.verified_at)}</dd></div>}
            {incident.decision_note&&<div><dt>Catatan keputusan</dt><dd>{incident.decision_note}</dd></div>}
            {incident.replacement_copy_code&&<div><dt>Pengganti</dt><dd><strong>{incident.replacement_copy_code}</strong> · ISBN {incident.replacement_isbn}</dd></div>}
            {incident.isbn_override_reason&&<div><dt>Persetujuan beda ISBN</dt><dd>{incident.isbn_override_reason}</dd></div>}
          </dl>
          {incident.status==="pending"&&<div className="ls-incident-action-row">
            <button type="button" disabled={busy} onClick={()=>startAction(incident,"confirm")}>Verifikasi hilang/rusak</button>
            <button type="button" disabled={busy} className="ls-incident-secondary" onClick={()=>startAction(incident,"reject")}>Tolak laporan</button>
          </div>}
          {incident.status==="confirmed"&&<div className="ls-incident-action-row">
            <button type="button" disabled={busy} onClick={()=>startAction(incident,"replace")}>Catat buku pengganti</button>
            <small>Buku lama tetap tercatat dan tidak dapat dipinjam.</small>
          </div>}
          {processingId===incident.id&&processingAction&&
            <form className="ls-incident-decision" onSubmit={event=>void submitAction(event)}>
              <h4>{processingAction==="replace"?"Verifikasi ISBN pengganti":
                processingAction==="confirm"?"Konfirmasi buku ditarik":"Tolak laporan"}</h4>
              {processingAction==="replace"&&<>
                <p>ISBN asli: <strong>{canonical}</strong></p>
                <label htmlFor="ls-inc-repl-isbn">ISBN buku pengganti</label>
                <input id="ls-inc-repl-isbn" inputMode="numeric" required
                  value={replacementIsbn} maxLength={20} disabled={busy}
                  onChange={event=>setReplacementIsbn(event.target.value)}
                  placeholder="10 atau 13 angka"/>
                {replacementDifferent&&<div className="ls-incident-isbn-warning">
                  <strong>ISBN berbeda dengan edisi asli.</strong>
                  {user.role!=="owner"?
                    <p>Hanya Owner yang dapat mengizinkan edisi pengganti dengan ISBN berbeda.</p>:
                    <>
                      <p>Owner wajib mencatat alasan persetujuan. ISBN aktual pengganti disimpan pada eksemplar baru.</p>
                      <label htmlFor="ls-inc-override">Alasan persetujuan ISBN berbeda</label>
                      <textarea id="ls-inc-override" required minLength={12} maxLength={1000}
                        value={overrideReason} onChange={event=>setOverrideReason(event.target.value)} rows={3}/>
                    </>
                  }
                </div>}
              </>}
              <label htmlFor="ls-inc-decision-note">{processingAction==="reject"?"Alasan penolakan (wajib)":"Catatan keputusan (opsional)"}</label>
              <textarea id="ls-inc-decision-note" rows={3} maxLength={1000}
                required={processingAction==="reject"} minLength={processingAction==="reject"?5:0}
                disabled={busy} value={decisionNote}
                onChange={event=>setDecisionNote(event.target.value)}/>
              {processingAction==="confirm"&&<p className="ls-incident-caution">
                Buku asli akan ditarik. Jika sedang dipinjam, transaksi ditutup sebagai kehilangan/kerusakan. Stok disesuaikan tanpa menghapus riwayat.
              </p>}
              {processingAction==="replace"&&<p className="ls-incident-caution">
                Sistem akan membuat LSB baru, menambah satu stok pengganti, dan menjaga kode lama tetap tidak aktif.
              </p>}
              <div className="ls-incident-decision-actions">
                <button type="submit" disabled={busy||(processingAction==="replace"&&replacementDifferent&&(user.role!=="owner"||overrideReason.trim().length<12))}>
                  {busy?"Memproses...":processingAction==="confirm"?"Konfirmasi kondisi":processingAction==="reject"?"Tolak laporan":"Sahkan pengganti"}
                </button>
                <button type="button" className="ls-incident-secondary" disabled={busy}
                  onClick={()=>{setProcessingId(null);setProcessingAction(null);}}>Batal</button>
              </div>
            </form>}
        </article>)}</div>}
      </div>
    </div>
    <p className="ls-incident-footer">
      ISBN mengacu pada edisi buku; kode LSB adalah identitas fisik yang tidak didaur ulang.
      Penggantian dan denda bersifat pencatatan inventaris, bukan pemrosesan pembayaran.
      Setelah pengganti diterima, buka <button type="button" onClick={onOpenLabels}>QR & Label Buku</button> untuk mencetak label baru.
      {bookOptions.size===0?"":""}
    </p>
  </section>;
}
