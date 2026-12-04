import { useCallback, useEffect, useState } from "react";
import type { User } from "../../shared/types";
import { isStaff } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import type { FineSummary, Loan, PaymentClaim, QrisSettings } from "./memberTypes";
import { idr, localDate } from "./memberTypes";

type Props = {user:User;loans:Loan[]};

export default function LibraryFines({user,loans}:Props) {
  const staff=isStaff(user.role);
  const [qris,setQris]=useState<QrisSettings|null>(null);
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const [fine,setFine]=useState<FineSummary|null>(null);
  const [claims,setClaims]=useState<PaymentClaim[]>([]);
  const [reference,setReference]=useState("");
  const [reviewId,setReviewId]=useState<number|null>(null);
  const [reviewNote,setReviewNote]=useState("");
  const [settlementChecked,setSettlementChecked]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");

  const loadQris=useCallback(async()=>{
    const r=await api<QrisSettings>("/api/library-qris");
    setQris(r as unknown as QrisSettings);
  },[]);
  const loadClaims=useCallback(async()=>{
    if(!staff)return;
    const r=await api<PaymentClaim[]>("/api/fine-claims?scope=all");
    setClaims(r.data??[]);
  },[staff]);
  useEffect(()=>{
    void loadQris().catch(()=>setError("QRIS belum dapat dimuat."));
    if(staff)void loadClaims().catch(()=>setError("Laporan pembayaran belum dapat dimuat."));
  },[staff,loadQris,loadClaims]);
  useEffect(()=>{
    if(!selectedId)return;
    let active=true;
    void api<FineSummary>("/api/loans/"+selectedId+"/fine-summary")
      .then(r=>{if(active)setFine(r.data??null);})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:"Gagal memuat denda.");});
    return ()=>{active=false;};
  },[selectedId]);

  async function uploadQris(file:File) {
    setError("");setMessage("");
    if(!["image/png","image/jpeg","image/webp"].includes(file.type) ||file.size>350_000) {
      setError("Unggah gambar QRIS PNG/JPG/WebP dengan ukuran maksimum 350 KB.");return;
    }
    setBusy(true);
    try {
      const dataUrl=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error("Gagal membaca file QRIS."));
        reader.onload=()=>resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const r=await api("/api/library-qris",jsonRequest("PUT",{image_data_url:dataUrl}));
      setMessage(r.message??"Gambar QRIS berhasil disimpan.");
      await loadQris();
    } catch(e) {setError(e instanceof Error?e.message:"Gagal mengunggah QRIS.");}
    finally {setBusy(false);}
  }

  async function submitClaim() {
    if(!fine||!reference.trim()||fine.balance_idr<=0)return;
    setBusy(true);setError("");setMessage("");
    try {
      const r=await api("/api/loans/"+fine.loan_id+"/fine-claim",
        jsonRequest("POST",{amount_idr:fine.balance_idr,reference:reference.trim()}));
      setMessage(r.message??"Laporan pembayaran dikirim.");
      setReference("");
      const updated=await api<FineSummary>("/api/loans/"+fine.loan_id+"/fine-summary");
      setFine(updated.data??null);
    } catch(e) {setError(e instanceof Error?e.message:"Laporan pembayaran gagal.");}
    finally {setBusy(false);}
  }

  async function reviewClaim(id:number,decision:"verified"|"rejected") {
    setBusy(true);setError("");setMessage("");
    try {
      const r=await api("/api/fine-claims/"+id+"/review",
        jsonRequest("POST",{
          decision,note:reviewNote,merchant_settlement_checked:decision==="verified"&&settlementChecked,
        }));
      setMessage(r.message??"Verifikasi tercatat.");
      setReviewId(null);setReviewNote("");setSettlementChecked(false);
      await loadClaims();
    } catch(e) {setError(e instanceof Error?e.message:"Gagal menyimpan verifikasi.");}
    finally {setBusy(false);}
  }

  const selectable=loans.filter(loan=>
    loan.status==="active"||loan.status==="returned"
  );
  return <section className="ls-fines">
    <header className="ls-fines-head">
      <span>DENDA & PEMBAYARAN QRIS STATIS</span>
      <h3>{staff?"Pencatatan pembayaran":"Cek denda peminjaman"}</h3>
      <p>Pembayaran menggunakan QRIS statis milik perpustakaan. Anggota memasukkan nominal sendiri;
        status lunas hanya ditetapkan setelah petugas memeriksa transaksi masuk di akun merchant.</p>
    </header>
    {error && <p className="ls-flow-error" role="alert">{error}</p>}
    {message && <p className="ls-flow-success" role="status">{message}</p>}

    {user.role==="owner"&&<div className="ls-fines-owner-setting">
      <h4>QRIS statis perpustakaan</h4>
      <p>Unggah foto QRIS merchant milikmu di sini. Ini gambar asli, bukan QR yang dibuat aplikasi.
        Pastikan nama penerima pada QRIS sudah benar sebelum dipakai.</p>
      {qris?.configured&&qris.image_data_url&&<img src={qris.image_data_url}
        alt="QRIS statis perpustakaan saat ini" className="ls-fines-qris-preview"/>}
      <label>Upload QRIS asli (PNG/JPG/WebP, max 350 KB)
        <input type="file" accept="image/png,image/jpeg,image/webp"
          disabled={busy} onChange={event=>{
            const file=event.currentTarget.files?.[0];
            if(file)void uploadQris(file);
            event.currentTarget.value="";
          }}/>
      </label>
    </div>}

    {!staff&&<>
      {!selectable.length&&<p className="ls-flow-empty">Belum ada pinjaman aktif atau riwayat pengembalian yang dapat diperiksa.</p>}
      <div className="ls-fines-selection">
        {selectable.map(loan=><button type="button" key={loan.id}
          aria-pressed={selectedId===loan.id}
          onClick={()=>{setSelectedId(loan.id);setFine(null);}}>
          <strong>{loan.title}</strong>
          <small>#{loan.id} · {loan.copy_code??"Belum diserahkan"}</small>
        </button>)}
      </div>
      {fine&&<div className="ls-fines-bill">
        <div className="ls-fines-bill-header">
          <strong>{fine.book}</strong>
          <span>{fine.balance_idr===0?"Tidak ada denda tersisa":"Tagihan yang perlu diperiksa"}</span>
        </div>
        <div className="ls-fines-big">{idr(fine.balance_idr)}</div>
        {fine.balance_idr>0&&<button type="button" className="ls-flow-secondary"
          onClick={()=>void navigator.clipboard?.writeText(String(fine.balance_idr)).then(
            ()=>setMessage("Nominal "+idr(fine.balance_idr)+" berhasil disalin."),
            ()=>setError("Browser tidak mengizinkan salin otomatis; masukkan nominal yang terlihat di atas.")
          )}>Salin nominal tagihan</button>}
        <dl>
          <div><dt>Jatuh tempo</dt><dd>{localDate(fine.due_at)}</dd></div>
          <div><dt>Denda keterlambatan</dt><dd>{idr(fine.late_idr)}</dd></div>
          <div><dt>Biaya penggantian buku rusak</dt><dd>{idr(fine.damage_idr)}</dd></div>
          <div><dt>Total tagihan</dt><dd>{idr(fine.assessed_idr)}</dd></div>
          <div><dt>Pembayaran terverifikasi</dt><dd>{idr(fine.verified_idr)}</dd></div>
          <div><dt>Menunggu konfirmasi</dt><dd>{idr(fine.pending_idr)}</dd></div>
        </dl>
        <p>Tarif yang sedang digunakan: {idr(fine.every_two_days_idr)} setiap 2 hari keterlambatan,
          maksimal {idr(fine.max_idr)}. Untuk pinjaman aktif, jumlahnya dapat bertambah hingga batas tersebut.</p>
        {fine.balance_idr>0&&<>
          {qris?.configured&&qris.image_data_url?
            <div className="ls-fines-pay-image">
              <img src={qris.image_data_url} alt="QRIS statis perpustakaan untuk pembayaran denda"/>
              <p><strong>Masukkan nominal {idr(fine.balance_idr)} secara manual.</strong>
                Periksa nama merchant di aplikasi pembayaran sebelum membayar.</p>
            </div> :
            <p className="ls-flow-warning">Owner belum memasang gambar QRIS asli. Hubungi petugas untuk pembayaran.</p>}
          <label>Nomor referensi transaksi QRIS (setelah benar-benar membayar)
            <input value={reference} maxLength={120}
              placeholder="Referensi dari aplikasi pembayaran" onChange={e=>setReference(e.target.value)}/></label>
          <button type="button" className="ls-flow-primary" disabled={busy||reference.trim().length<4||
            fine.balance_idr<=fine.pending_idr}
            onClick={()=>void submitClaim()}>Saya sudah bayar — ajukan verifikasi</button>
          <small>Mengklik tombol ini tidak otomatis menyatakan lunas. Petugas memeriksa mutasi merchant dahulu.</small>
        </>}
        {fine.claims.length>0&&<div className="ls-fines-claims">
          <h4>Riwayat laporan pembayaran</h4>
          {fine.claims.map(item=><p key={item.id}>#{item.id} · {idr(item.claimed_idr)} · {item.status==="verified"?"Terverifikasi":
            item.status==="rejected"?"Ditolak":"Menunggu pemeriksaan"} · {item.reference}</p>)}
        </div>}
      </div>}
    </>}

    {staff&&<div className="ls-fines-owner-setting">
      <h4>Perlu QRIS bernominal tetap, misalnya Rp120.000?</h4>
      <p>QRIS di aplikasi ini saat ini <strong>statis</strong>, jadi pelanggan tetap harus mengisi nominal.
        Untuk QRIS dinamis resmi dari akun GoPay Merchant, buka <strong>Tagih via QRIS</strong>,
        masukkan nominal tagihan, kemudian <strong>Buat Tagihan QRIS</strong>.
        Jangan mengubah gambar QRIS statis menjadi QR pembayaran sembarangan.</p>
      <a href="https://gopay.co.id/bantuan-merchant/qris-merchant/cara-menampilkan-qris"
        target="_blank" rel="noopener noreferrer">Panduan resmi membuat tagihan QRIS bernominal</a>
      <p>Tagihan yang dibuat lewat aplikasi merchant tetap harus dicocokkan dengan mutasi dan
        nomor referensi sebelum petugas menandai pembayaran terverifikasi.</p>
    </div>}
    {staff&&<div className="ls-fines-review">
      <h4>Laporan pembayaran anggota</h4>
      {!claims.length?<p>Belum ada laporan pembayaran.</p>:
        claims.map(item=><article key={item.id}>
          <strong>{item.borrower} · {item.title}</strong>
          <p>Pinjaman #{item.loan_id} · Kode: {item.copy_code??"-"}</p>
          <p>Nominal dilaporkan: <b>{idr(item.claimed_idr)}</b> · Ref: <b>{item.reference}</b></p>
          <p>Status: {item.status==="verified"?"Terverifikasi":
            item.status==="rejected"?"Ditolak":"Menunggu verifikasi"}</p>
          {item.status==="submitted"&&<>
            <button type="button" className="ls-flow-secondary"
              onClick={()=>{setReviewId(item.id);setReviewNote("");setSettlementChecked(false);}}>
              Periksa laporan ini
            </button>
            {reviewId===item.id&&<div className="ls-fines-review-form">
              <label className="ls-flow-check"><input type="checkbox" checked={settlementChecked}
                onChange={e=>setSettlementChecked(e.target.checked)}/>
                Saya sudah mengecek mutasi QRIS pada aplikasi merchant dan dana benar masuk
              </label>
              <label>Catatan pengecekan/nomor referensi merchant
                <input value={reviewNote} maxLength={300} onChange={e=>setReviewNote(e.target.value)}
                  placeholder="Contoh: referensi settlement merchant..."/></label>
              <div className="ls-fines-review-actions">
                <button type="button" className="ls-flow-primary" disabled={busy||!settlementChecked||reviewNote.trim().length<4}
                  onClick={()=>void reviewClaim(item.id,"verified")}>Tandai pembayaran terverifikasi</button>
                <button type="button" className="ls-flow-secondary" disabled={busy}
                  onClick={()=>void reviewClaim(item.id,"rejected")}>Tolak laporan</button>
              </div>
            </div>}
          </>}
        </article>)}
    </div>}
    <p className="ls-fines-legal">Penggantian buku hilang dengan eksemplar asli dan biaya buku rusak adalah urusan berbeda dari denda keterlambatan.
      QRIS statis tidak memberikan status pembayaran otomatis melalui aplikasi ini.</p>
  </section>;
}
