import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";

import { QRCodeSVG } from "qrcode.react";
import DefaultMerchantQris from "../Pembayaran/DefaultMerchantQris";
import type { User } from "../../shared/types";
import { isStaff } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import type { FineSummary, Loan, PaymentClaim, QrisSettings, QrisAmountPreview } from "./memberTypes";
import { idr, localDate } from "./memberTypes";

type Props = {user:User;loans:Loan[]};

export default function LibraryFines({user,loans}:Props) {
  const staff=isStaff(user.role);
  const [qris,setQris]=useState<QrisSettings|null>(null);
  const [autoQr,setAutoQr]=useState<QrisAmountPreview|null>(null);
  const [qrisMessage,setQrisMessage]=useState("");
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const [fine,setFine]=useState<FineSummary|null>(null);
  const [claims,setClaims]=useState<PaymentClaim[]>([]);
  const [claimLoading,setClaimLoading]=useState(staff);
  const [claimFilter,setClaimFilter]=useState<"submitted"|"verified"|"rejected"|"all">("submitted");
  const [claimQuery,setClaimQuery]=useState("");
  const [loanQuery,setLoanQuery]=useState("");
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
    setClaimLoading(true);
    try{const r=await api<PaymentClaim[]>("/api/fine-claims?scope=all");setClaims(r.data??[]);}finally{setClaimLoading(false);}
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

  useEffect(()=>{
    if(!fine || fine.balance_idr<=0 || fine.damage_review_pending || !qris?.experimental_amount_ready){
      setAutoQr(null);setQrisMessage("");return;
    }
    let alive=true;
    void api<QrisAmountPreview>("/api/loans/"+fine.loan_id+"/qris-preview")
      .then(result=>{if(alive){setAutoQr(result.data??null);setQrisMessage("");}})
      .catch(cause=>{if(alive){setAutoQr(null);setQrisMessage(cause instanceof Error?cause.message:"Pratinjau QRIS tidak dapat dibuat.");}});
    return ()=>{alive=false;};
  },[fine?.loan_id,fine?.balance_idr,fine?.pending_idr,qris?.experimental_amount_ready,fine?.damage_review_pending]);

  async function submitClaim() {
    if(busy||!fine||reference.trim().length<4||fine.balance_idr<=0||fine.damage_review_pending||fine.pending_idr>0)return;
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
    if(busy||!claims.some(item=>item.id===id&&item.status==="submitted")||(decision==="verified"&&(!settlementChecked||reviewNote.trim().length<4)))return;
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

  const selectable=loans.filter(loan=>loan.status==="active"||loan.status==="returned").filter(loan=>[loan.title,loan.copy_code,loan.id].join(" ").toLowerCase().includes(loanQuery.trim().toLowerCase()));
  const visibleClaims=claims.filter(item=>(claimFilter==="all"||item.status===claimFilter)&&[item.borrower,item.title,item.reference,item.copy_code,item.loan_id,item.id].join(" ").toLowerCase().includes(claimQuery.trim().toLowerCase()));
  const reviewItem=claims.find(item=>item.id===reviewId);
  const claimStatus=(status:string)=>status==="verified"?"Terverifikasi":status==="rejected"?"Ditolak":"Menunggu verifikasi";
  return <section className="ls-fines ls-ops-fines">
    {error&&!reviewItem && <p className="ls-ops-error" role="alert">{error}</p>}
    {message && <p className="ls-ops-success" role="status">{message}</p>}

    {!staff&&<>
      <div className="ls-ops-surface"><div className="ls-ops-toolbar"><Input type="search" aria-label="Cari pinjaman" placeholder="Cari judul atau kode buku" value={loanQuery} onChange={event=>setLoanQuery(event.target.value)}/></div><div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Pinjaman</th><th>Buku</th><th>Kode</th><th>Jatuh tempo</th><th>Aksi</th></tr></thead><tbody>
        {!selectable.length?<tr><td colSpan={5}>Belum ada pinjaman yang sesuai.</td></tr>:selectable.map(loan=><tr key={loan.id} data-selected={loan.id===selectedId||undefined}><td>#{loan.id}</td><td><strong>{loan.title}</strong></td><td>{loan.copy_code??"—"}</td><td>{localDate(loan.due_at)}</td><td><Button variant="outline" size="sm" disabled={busy} onClick={()=>{if(selectedId!==loan.id){setSelectedId(loan.id);setFine(null);setAutoQr(null);setQrisMessage("");setReference("");setError("");setMessage("");}}}>Cek tagihan</Button></td></tr>)}
      </tbody></table></div></div>
      {selectedId!==null&&!fine&&!error&&<p className="ls-ops-hint">Memuat rincian tagihan...</p>}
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
          <div><dt>Kompensasi buku hilang (flat)</dt><dd>{idr(fine.loss_idr??0)}</dd></div>
          <div><dt>Total tagihan</dt><dd>{idr(fine.assessed_idr)}</dd></div>
          <div><dt>Pembayaran terverifikasi</dt><dd>{idr(fine.verified_idr)}</dd></div>
          <div><dt>Menunggu konfirmasi</dt><dd>{idr(fine.pending_idr)}</dd></div>
        </dl>
        <p>{fine.test_duration_minutes===2
          ? "MODE UJI LOKAL: denda tetap Rp20.000 sekali setelah batas 2 menit, tidak bertambah tiap menit atau hari. Jangan melakukan pembayaran nyata untuk simulasi."
          : <>Tarif yang sedang digunakan: {idr(fine.every_two_days_idr)} setiap 2 hari keterlambatan,
            maksimal {idr(fine.max_idr)}. Untuk pinjaman aktif, jumlahnya dapat bertambah hingga batas tersebut.</>}</p>
        {fine.damage_review_pending&&<p className="ls-flow-warning">
          Laporan buku rusak masih menunggu persetujuan Owner. QRIS dan laporan pembayaran
          untuk kasus ini belum dapat digunakan sampai Owner menyetujuinya.
        </p>}
        {fine.pending_idr>0&&<p className="ls-flow-warning">Pembayaran menunggu verifikasi sebesar {idr(fine.pending_idr)}. Jangan membayar ulang sebelum petugas memeriksa.</p>}
        {fine.balance_idr>0&&!fine.damage_review_pending&&fine.pending_idr===0&&<>
          {qris?.configured?
            <div className="ls-fines-pay-image">
              {autoQr&&<details className="ls-ops-help"><summary>Pratinjau QRIS nominal (mode uji, bukan pembayaran nyata)</summary><div className="ls-qris-test-preview">
                <span>QRIS NOMINAL OTOMATIS · MODE UJI</span>
                <strong>{idr(autoQr.amount_idr)}</strong>
                <QRCodeSVG value={autoQr.qris_payload} size={242} level="M" marginSize={4}
                  fgColor="#111111" bgColor="#FFFFFF"/>
                <p>Merchant: <b>{autoQr.merchant_name}</b>. Nominal dari tagihan
                  database, bukan diisi pengguna.</p>
                <p><strong>Pratinjau saja, bukan QRIS dinamis resmi GoPay.</strong>
                  Jangan lakukan transfer sungguhan lewat QR mode uji;
                  penerimaan transaksi tidak dijamin.</p>
              </div></details>}
              <details className="ls-qris-experiment" open>
                <summary>QRIS statis asli merchant aktif / pilihan Owner
                  (nominal diisi manual)</summary>
                <strong>QRIS pembayaran: {qris.merchant_name}</strong>
                {qris.using_default?<DefaultMerchantQris/>:
                  qris.image_data_url?<img src={qris.image_data_url} alt="QRIS statis pilihan Owner"/>:
                  <p>Gambar QRIS belum tersedia.</p>}
                <p>Jika hendak membayar sungguhan, gunakan QRIS statis asli.
                  Masukkan nominal <b>{idr(fine.balance_idr)}</b> secara manual
                  di aplikasi pembayaran dan periksa nama merchant.</p>
              </details>
              {qrisMessage&&<small>{qrisMessage}</small>}
            </div>:
            <p className="ls-flow-warning">QRIS merchant belum tersedia. Hubungi Owner.</p>}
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

    {staff&&<>
      <nav className="ls-ops-tabs" aria-label="Status laporan pembayaran">{(["submitted","verified","rejected","all"] as const).map(value=><Button key={value} variant={claimFilter===value?"secondary":"ghost"} aria-pressed={claimFilter===value} onClick={()=>setClaimFilter(value)}>{value==="submitted"?"Menunggu ("+(claimLoading?"—":claims.filter(item=>item.status==="submitted").length)+")":value==="verified"?"Terverifikasi":value==="rejected"?"Ditolak":"Semua"}</Button>)}</nav>
      <div className="ls-ops-surface"><div className="ls-ops-toolbar"><Input type="search" aria-label="Cari laporan pembayaran" placeholder="Cari anggota, buku, transaksi atau referensi" value={claimQuery} onChange={event=>setClaimQuery(event.target.value)}/><Button variant="outline" disabled={claimLoading||busy} onClick={()=>void loadClaims().catch(e=>setError(e.message))}>Perbarui laporan</Button></div>
      <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Laporan</th><th>Anggota / buku</th><th>Nominal</th><th>Referensi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
      {claimLoading?<tr><td colSpan={6}>Memuat laporan...</td></tr>:!visibleClaims.length?<tr><td colSpan={6}>{error?"Laporan belum dapat dimuat.":"Tidak ada laporan sesuai filter."}</td></tr>:visibleClaims.map(item=><tr key={item.id}><td><code>#{item.id}</code><small>Pinjaman #{item.loan_id}</small></td><td><strong>{item.borrower}</strong><small>{item.title}</small></td><td>{idr(item.claimed_idr)}</td><td>{item.reference}</td><td><Badge variant={item.status==="rejected"?"destructive":"outline"}>{claimStatus(item.status)}</Badge></td><td><Button size="sm" variant="outline" onClick={()=>{setReviewId(item.id);setReviewNote("");setSettlementChecked(false);setError("");}}>{item.status==="submitted"?"Periksa":"Detail"}</Button></td></tr>)}
      </tbody></table></div><div className="ls-ops-pagination"><span>{visibleClaims.length} dari {claims.length} laporan</span></div></div>
      <details className="ls-ops-help"><summary>Aturan pembayaran QRIS</summary><p>QRIS statis asli dapat digunakan dengan memasukkan nominal tagihan secara manual. QRIS pratinjau bukan QRIS dinamis resmi. Pembayaran hanya terverifikasi setelah mutasi merchant diperiksa.</p><a href="https://gopay.co.id/bantuan-merchant/qris-merchant/cara-menampilkan-qris" target="_blank" rel="noopener noreferrer">Panduan resmi GoPay Merchant</a></details>
      <Dialog open={!!reviewItem} onOpenChange={value=>{if(!busy&&!value){setReviewId(null);setError("");}}}><DialogContent className="ls-ops-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
        <DialogTitle>{reviewItem?"Laporan #"+reviewItem.id:"Detail pembayaran"}</DialogTitle><DialogDescription>{reviewItem?claimStatus(reviewItem.status):"Rincian laporan"}</DialogDescription>
        {reviewItem&&<><dl className="ls-ops-facts">{Object.entries({Anggota:reviewItem.borrower,Buku:reviewItem.title,Pinjaman:"#"+reviewItem.loan_id,Kode:reviewItem.copy_code??"—",Nominal:idr(reviewItem.claimed_idr),Referensi:reviewItem.reference,Dilaporkan:localDate(reviewItem.submitted_at)}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        {error&&<p role="alert" className="ls-ops-error">{error}</p>}
        {reviewItem.status==="submitted"?<><div className="ls-ops-form"><label className="ls-ops-check-label"><input type="checkbox" checked={settlementChecked} disabled={busy} onChange={event=>setSettlementChecked(event.target.checked)}/> Saya sudah memeriksa mutasi QRIS merchant dan memastikan dana benar-benar masuk.</label><label>Catatan pengecekan / referensi merchant<Input value={reviewNote} maxLength={300} disabled={busy} onChange={event=>setReviewNote(event.target.value)} placeholder="Catatan verifikasi"/></label></div><div className="ls-ops-dialog-actions"><Button variant="destructive" disabled={busy} onClick={()=>void reviewClaim(reviewItem.id,"rejected")}>Tolak laporan</Button><Button disabled={busy||!settlementChecked||reviewNote.trim().length<4} onClick={()=>void reviewClaim(reviewItem.id,"verified")}>{busy?"Memproses...":"Verifikasi pembayaran"}</Button></div></>:<div className="ls-ops-detail-note"><strong>Catatan keputusan</strong><p>{reviewItem.review_note||"Tidak ada catatan"}</p><p>{localDate(reviewItem.reviewed_at)}</p></div>}</>}
      </DialogContent></Dialog>
    </>}
    <p className="ls-fines-legal">Kehilangan buku dapat diselesaikan dengan kompensasi Rp150.000 atau buku pengganti asli, bukan keduanya. Biaya kerusakan baru mengikuti tarif tetap Rp150.000 ditambah keterlambatan jika ada; kasus lama mengikuti nominal tercatat.
      QRIS hasil pratinjau tidak menjamin penerimaan dana. Sistem tidak menandai lunas otomatis: petugas wajib memeriksa transaksi merchant.</p>
  </section>;
}
