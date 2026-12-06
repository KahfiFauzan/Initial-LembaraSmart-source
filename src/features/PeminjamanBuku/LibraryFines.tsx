import {useCallback,useEffect,useState} from "react";
import {Button} from "../../components/ui/button";
import BookCover from "../../components/books/BookCover";
import {Input} from "../../components/ui/input";
import {Badge} from "../../components/ui/badge";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "../../components/ui/dialog";
import {Copy, CreditCard, RefreshCw} from "lucide-react";
import {QRCodeSVG} from "qrcode.react";
import DefaultMerchantQris from "../Pembayaran/DefaultMerchantQris";
import type {User} from "../../shared/types";
import {isStaff} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import type {FineSummary,Loan,PaymentClaim,QrisSettings,QrisAmountPreview} from "./memberTypes";
import {idr,localDate} from "./memberTypes";
import "./LoanWorkspace.css";

type Props={user:User;loans:Loan[];focusLoanId?:number|null};
type BillFilter="open"|"pending"|"paid"|"all";
const localTrial=()=>typeof window!=="undefined"&&["localhost","127.0.0.1","[::1]"].includes(window.location.hostname.toLowerCase());
const isPending=(bill:FineSummary)=>!!bill.damage_review_pending||bill.pending_idr>0;
const payable=(bill:FineSummary)=>bill.balance_idr>0&&!isPending(bill);
function billStatus(bill:FineSummary){
 if(bill.damage_review_pending)return "Menunggu persetujuan";
 if(bill.pending_idr>0)return "Menunggu verifikasi";
 if(bill.balance_idr>0)return "Belum dibayar";
 return bill.assessed_idr>0?"Lunas":"Tidak ada denda";
}
const claimStatus=(status:string)=>status==="verified"?"Terverifikasi":status==="rejected"?"Ditolak":"Menunggu verifikasi";
const billMatches=(bill:FineSummary|undefined,filter:BillFilter)=>filter==="all"||!!bill&&(filter==="open"?payable(bill)||isPending(bill):filter==="pending"?isPending(bill):bill.assessed_idr>0&&bill.balance_idr===0&&!isPending(bill));

export default function LibraryFines({user,loans,focusLoanId}:Props){
 const staff=isStaff(user.role);
 const [section,setSection]=useState<"claims"|"bills">(staff&&focusLoanId?"bills":"claims");
 const [qris,setQris]=useState<QrisSettings|null>(null);
 const [autoQr,setAutoQr]=useState<QrisAmountPreview|null>(null);
 const [qrisMessage,setQrisMessage]=useState("");
 const [testOpen,setTestOpen]=useState(false);
 const [selectedId,setSelectedId]=useState<number|null>(null);
 const [fine,setFine]=useState<FineSummary|null>(null);
 const [billLoading,setBillLoading]=useState(false);
 const [payOpen,setPayOpen]=useState(false);
 const [summaries,setSummaries]=useState<Record<number,FineSummary>>({});
 const [summaryLoading,setSummaryLoading]=useState(!staff);
 const [summaryFailed,setSummaryFailed]=useState<number[]>([]);
 const [reloadKey,setReloadKey]=useState(0);
 const [billFilter,setBillFilter]=useState<BillFilter>("open");
 const [claims,setClaims]=useState<PaymentClaim[]>([]);
 const [claimLoading,setClaimLoading]=useState(staff);
 const [claimFailed,setClaimFailed]=useState(false);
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
 const eligible=loans.filter(loan=>loan.status==="active"||loan.status==="returned");
 const eligibleKey=eligible.map(loan=>loan.id).join(",");
 const loadQris=useCallback(async()=>{const r=await api<QrisSettings>("/api/library-qris");setQris(r as unknown as QrisSettings);},[]);
 const loadClaims=useCallback(async()=>{
  if(!staff)return;
  setClaimLoading(true);setClaimFailed(false);
  try{const r=await api<PaymentClaim[]>("/api/fine-claims?scope=all");if(!Array.isArray(r.data))throw new Error("Daftar pembayaran tidak valid.");setClaims(r.data);}
  catch(cause){setClaimFailed(true);throw cause;}
  finally{setClaimLoading(false);}
 },[staff]);
 useEffect(()=>{
  void loadQris().catch(()=>setQrisMessage("QRIS merchant belum dapat dimuat."));
  if(staff)void loadClaims().catch(()=>setError("Laporan pembayaran belum dapat dimuat."));
 },[staff,loadQris,loadClaims]);
 // Member balances come from the authoritative API, including verified and pending claims.
 // Limit concurrency for long histories. Staff loads a selected loan on demand.
 useEffect(()=>{
  if(staff)return;
  let live=true;
  setSummaries({});setSummaryFailed([]);setSummaryLoading(true);
  const ids=eligibleKey.split(",").filter(Boolean).map(Number);
  void (async()=>{
   const complete:Record<number,FineSummary>={};const failed:number[]=[];
   for(let start=0;start<ids.length;start+=6){
    if(!live)return;
    await Promise.all(ids.slice(start,start+6).map(async id=>{
     try{const r=await api<FineSummary>("/api/loans/"+id+"/fine-summary");if(r.data)complete[id]=r.data;else failed.push(id);}
     catch{failed.push(id);}
    }));
   }
   if(live){setSummaries(previous=>({...complete,...Object.fromEntries(failed.filter(id=>previous[id]).map(id=>[id,previous[id]]))}));setSummaryFailed(failed);setSummaryLoading(false);}
  })();
  return()=>{live=false;};
 },[staff,eligibleKey,reloadKey]);
 useEffect(()=>{
  if(focusLoanId&&eligibleKey.split(",").includes(String(focusLoanId))){if(staff)setSection("bills");setBillLoading(true);setSelectedId(focusLoanId);}
 },[staff,focusLoanId,eligibleKey]);
 useEffect(()=>{
  if(selectedId===null)return;
  let live=true;setBillLoading(true);setFine(null);setAutoQr(null);setQrisMessage("");
  void api<FineSummary>("/api/loans/"+selectedId+"/fine-summary")
   .then(r=>{if(live){if(!r.data)throw new Error("Rincian tagihan tidak tersedia.");setFine(r.data);setSummaries(previous=>({...previous,[r.data!.loan_id]:r.data!}));}})
   .catch(cause=>{if(live)setError(cause instanceof Error?cause.message:"Tagihan belum dapat dimuat.");})
   .finally(()=>{if(live)setBillLoading(false);});
  return()=>{live=false;};
 },[selectedId,reloadKey]);
 useEffect(()=>{
  setAutoQr(null);setQrisMessage("");
  if(!testOpen||!localTrial()||!fine||!payable(fine)||!qris?.experimental_amount_ready)return;
  let live=true;
  void api<QrisAmountPreview>("/api/loans/"+fine.loan_id+"/qris-preview").then(r=>{if(live)setAutoQr(r.data??null);}).catch(cause=>{if(live)setQrisMessage(cause instanceof Error?cause.message:"Pratinjau belum tersedia.");});
  return()=>{live=false;};
 },[testOpen,fine?.loan_id,fine?.balance_idr,fine?.pending_idr,fine?.damage_review_pending,qris?.experimental_amount_ready]);
 function openBill(id:number){setFine(null);setBillLoading(true);setSelectedId(id);setPayOpen(false);setTestOpen(false);setReference("");setError("");setMessage("");}
 function closeBill(){if(busy)return;setSelectedId(null);setPayOpen(false);setTestOpen(false);setFine(null);setReference("");setError("");}
 async function submitClaim(){
  if(staff||busy||!fine||reference.trim().length<4||fine.balance_idr<=0||fine.damage_review_pending||fine.pending_idr>0)return;
  setBusy(true);setError("");setMessage("");
  try{
   const r=await api("/api/loans/"+fine.loan_id+"/fine-claim",jsonRequest("POST",{amount_idr:fine.balance_idr,reference:reference.trim()}));
   setMessage(r.message??"Laporan pembayaran dikirim.");
   setReference("");setPayOpen(false);setTestOpen(false);
   setFine(null);setBillLoading(true);setReloadKey(value=>value+1);
   window.dispatchEvent(new Event("ls-notifications-updated"));
  }catch(cause){setError(cause instanceof Error?cause.message:"Laporan gagal dikirim.");}
  finally{setBusy(false);}
 }
 async function reviewClaim(id:number,decision:"verified"|"rejected"){
  if(!staff||busy||!claims.some(item=>item.id===id&&item.status==="submitted")||reviewNote.trim().length<4||(decision==="verified"&&!settlementChecked))return;
  setBusy(true);setError("");setMessage("");
  try{
   const r=await api("/api/fine-claims/"+id+"/review",jsonRequest("POST",{decision,note:reviewNote.trim(),merchant_settlement_checked:decision==="verified"&&settlementChecked}));
   setMessage(r.message??"Keputusan tercatat.");
   setReviewId(null);setReviewNote("");setSettlementChecked(false);await loadClaims();
  }catch(cause){setError(cause instanceof Error?cause.message:"Verifikasi gagal disimpan.");}
  finally{setBusy(false);}
 }
 async function copyAmount(amount:number){
  try{await navigator.clipboard.writeText(String(amount));setMessage("Nominal berhasil disalin.");}
  catch{setError("Salin otomatis tidak tersedia. Masukkan nominal secara manual.");}
 }
 const loaded=Object.values(summaries);
 const amountDue=loaded.filter(payable).reduce((sum,bill)=>sum+bill.balance_idr,0);
 const amountPending=loaded.reduce((sum,bill)=>sum+bill.pending_idr,0);
 const pendingCount=loaded.filter(isPending).length;
 const incomplete=summaryLoading||summaryFailed.length>0;
 const matching=eligible.filter(loan=>[loan.title,loan.borrower,loan.borrower_email,loan.copy_code,loan.id].join(" ").toLowerCase().includes(loanQuery.trim().toLowerCase()));
 const visibleBills=staff?matching:matching.filter(loan=>billMatches(summaries[loan.id],billFilter));
 const pendingClaims=claims.filter(item=>item.status==="submitted");
 const visibleClaims=claims.filter(item=>(claimFilter==="all"||item.status===claimFilter)&&[item.borrower,item.title,item.reference,item.copy_code,item.loan_id,item.id].join(" ").toLowerCase().includes(claimQuery.trim().toLowerCase()));
 const reviewItem=claims.find(item=>item.id===reviewId);
 const reviewIsLocalTrial=!!reviewItem&&localTrial()&&eligible.some(loan=>loan.id===reviewItem.loan_id&&loan.test_duration_minutes===2);
 const selectedLoan=eligible.find(loan=>loan.id===selectedId);
 return <section className="ls-billing-workspace">
  {error&&selectedId===null&&!reviewItem&&<p className="ls-ops-error" role="alert">{error}</p>}
  {message&&<p className="ls-ops-success" role="status">{message}</p>}
  {!staff?<div className="ls-bill-summary">
    <div><span>Perlu dibayar</span><strong>{incomplete?"—":idr(amountDue)}</strong><small>{summaryLoading?"Mengambil saldo dari server…":summaryFailed.length?"Ada saldo yang belum dapat dimuat.":loaded.filter(payable).length+" tagihan belum dibayar"}</small></div>
    <div><span>Dalam pemeriksaan</span><strong>{incomplete?"—":idr(amountPending)}</strong><small>{incomplete?"Saldo belum lengkap":pendingCount+" transaksi menunggu persetujuan atau verifikasi"}</small></div>
    {summaryFailed.length>0&&<Button variant="outline" onClick={()=>setReloadKey(value=>value+1)}><RefreshCw/>Coba lagi ({summaryFailed.length})</Button>}
   </div>:<><div className="ls-bill-summary ls-bill-staff-summary"><div><span>Laporan menunggu verifikasi</span><strong>{claimLoading||claimFailed?"—":pendingClaims.length}</strong><small>Periksa mutasi merchant sebelum menyetujui.</small></div><div><span>Nominal yang dilaporkan</span><strong>{claimLoading||claimFailed?"—":idr(pendingClaims.reduce((sum,item)=>sum+item.claimed_idr,0))}</strong><small>Bukan jumlah penerimaan terverifikasi.</small></div></div>
   <nav className="ls-member-page-nav" aria-label="Halaman pembayaran"><Button variant="ghost" className={"ls-member-page-tab"+(section==="claims"?" is-active":"")} aria-pressed={section==="claims"} onClick={()=>setSection("claims")}>Verifikasi pembayaran</Button><Button variant="ghost" className={"ls-member-page-tab"+(section==="bills"?" is-active":"")} aria-pressed={section==="bills"} onClick={()=>setSection("bills")}>Tagihan anggota</Button></nav></>}
  {(!staff||section==="bills")&&<div className="ls-loan-list-panel">
   <div className="ls-loan-list-toolbar">{!staff&&<nav className="ls-loan-tabs" aria-label="Filter tagihan">{(["open","pending","paid","all"] as const).map(value=><Button variant="ghost" key={value} aria-pressed={billFilter===value} onClick={()=>setBillFilter(value)}>{value==="open"?"Perlu tindakan":value==="pending"?"Menunggu":value==="paid"?"Lunas":"Semua"}</Button>)}</nav>}<Input type="search" aria-label="Cari tagihan" placeholder={staff?"Cari anggota, judul atau kode":"Cari judul atau kode"} value={loanQuery} onChange={event=>setLoanQuery(event.target.value)}/></div>
   {!staff&&summaryLoading?<p className="ls-loan-empty" role="status">Memuat saldo pinjaman…</p>:visibleBills.length===0?<div className="ls-loan-empty"><strong>{!staff&&summaryFailed.length?"Saldo belum lengkap":loanQuery?"Tidak ada hasil":staff?"Belum ada transaksi":"Tidak ada tagihan di bagian ini"}</strong><p>{!staff&&summaryFailed.length?"Perbarui untuk mengambil saldo yang belum tersedia.":"Gunakan filter Semua untuk melihat pinjaman lainnya."}</p></div>:<div className="ls-ops-scroll"><table className="ls-ops-table ls-billing-table"><thead><tr><th>Pinjaman / buku</th>{staff&&<th>Anggota</th>}<th>Jatuh tempo</th>{!staff&&<><th>Sisa tagihan</th><th>Status</th></>}<th>Aksi</th></tr></thead><tbody>{visibleBills.map(loan=>{const bill=summaries[loan.id];return <tr key={loan.id}><td><div className="ls-desk-book"><div className="ls-desk-cover"><BookCover book={loan} compact/></div><div><strong>{loan.title}</strong><small>#{loan.id} {loan.copy_code?" · "+loan.copy_code:""}</small></div></div></td>{staff&&<td>{loan.borrower}</td>}<td>{localDate(loan.due_at)}</td>{!staff&&<><td className="ls-bill-number">{bill?idr(bill.balance_idr):"—"}</td><td><Badge variant={bill&&payable(bill)?"destructive":"outline"}>{bill?billStatus(bill):"Belum dimuat"}</Badge></td></>}<td><Button size="sm" variant={!staff&&bill&&payable(bill)?"default":"outline"} onClick={()=>openBill(loan.id)}>{staff?"Cek tagihan":bill&&payable(bill)?"Lihat tagihan":"Detail"}</Button></td></tr>;})}</tbody></table></div>}
   <footer className="ls-loan-list-footer">{visibleBills.length} transaksi · maksimal 150 riwayat terbaru</footer>
  </div>}
  {staff&&section==="claims"&&<div className="ls-loan-list-panel">
   <div className="ls-loan-list-toolbar"><nav className="ls-loan-tabs" aria-label="Status laporan">{(["submitted","verified","rejected","all"] as const).map(value=><Button variant="ghost" key={value} aria-pressed={claimFilter===value} onClick={()=>setClaimFilter(value)}>{value==="submitted"?"Menunggu ("+(claimLoading||claimFailed?"—":pendingClaims.length)+")":value==="verified"?"Terverifikasi":value==="rejected"?"Ditolak":"Semua"}</Button>)}</nav><Input type="search" aria-label="Cari laporan" placeholder="Cari anggota, buku atau referensi" value={claimQuery} onChange={e=>setClaimQuery(e.target.value)}/></div>
   <div className="ls-ops-scroll"><table className="ls-ops-table ls-billing-table"><thead><tr><th>Laporan / tanggal</th><th>Anggota / buku</th><th>Nominal</th><th>Referensi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{claimLoading?<tr><td colSpan={6}>Memuat laporan…</td></tr>:claimFailed?<tr><td colSpan={6}>Laporan belum dapat dimuat. <Button variant="outline" size="sm" onClick={()=>void loadClaims().catch(()=>setError("Laporan pembayaran belum dapat dimuat."))}>Coba lagi</Button></td></tr>:visibleClaims.length===0?<tr><td colSpan={6}>Tidak ada laporan sesuai filter.</td></tr>:visibleClaims.map(item=><tr key={item.id}><td><code>#{item.id}</code><small>{localDate(item.submitted_at)}</small></td><td><strong>{item.borrower}</strong><small>{item.title} · #{item.loan_id}</small></td><td className="ls-bill-number">{idr(item.claimed_idr)}</td><td>{item.reference}</td><td><Badge variant={item.status==="rejected"?"destructive":"outline"}>{claimStatus(item.status)}</Badge></td><td><Button size="sm" variant={item.status==="submitted"?"default":"outline"} onClick={()=>{setReviewId(item.id);setReviewNote("");setSettlementChecked(false);setError("");}}>{item.status==="submitted"?"Periksa":"Detail"}</Button></td></tr>)}</tbody></table></div>
   <footer className="ls-loan-list-footer">{visibleClaims.length} dari {claims.length} laporan yang dimuat</footer>
  </div>}
  <details className="ls-ops-help"><summary>Aturan denda & pembayaran</summary><p>Denda keterlambatan Rp50.000 per 2 hari, maksimal Rp250.000. Kerusakan baru Rp150.000 ditambah keterlambatan jika ada. Kehilangan Rp150.000 atau pengganti buku asli. Kasus lama mengikuti nilai tercatat. QRIS statis memerlukan nominal manual dan verifikasi mutasi.</p></details>
  <Dialog open={selectedId!==null} onOpenChange={open=>{if(!open)closeBill();}}><DialogContent className="ls-ops-dialog ls-ops-wide-dialog ls-bill-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
   <DialogTitle>{payOpen?"Pembayaran QRIS":"Tagihan pinjaman #"+selectedId}</DialogTitle><DialogDescription>{fine?.book??selectedLoan?.title??"Rincian saldo transaksi"}</DialogDescription>
   {error&&<p className="ls-ops-error" role="alert">{error}</p>}{message&&<p className="ls-ops-success" role="status">{message}</p>}
   {billLoading?<p className="ls-loan-empty">Mengambil saldo terbaru…</p>:!fine?<div className="ls-loan-empty"><p>Rincian belum tersedia.</p><Button variant="outline" onClick={()=>setReloadKey(value=>value+1)}>Coba lagi</Button></div>:<>
    <div className="ls-bill-amount"><div><small>Sisa tagihan</small><strong>{idr(fine.balance_idr)}</strong></div><Badge variant={payable(fine)?"destructive":"outline"}>{billStatus(fine)}</Badge></div>
    {fine.test_duration_minutes===2&&<p className="ls-loan-note">Uji lokal 2 menit: denda Rp20.000 sekali setelah tenggat. Jangan lakukan pembayaran nyata.</p>}
    {!payOpen?<><dl className="ls-bill-lines"><div><dt>Denda keterlambatan</dt><dd>{idr(fine.late_idr)}</dd></div><div><dt>Biaya kerusakan</dt><dd>{idr(fine.damage_idr)}</dd></div><div><dt>Kompensasi hilang</dt><dd>{idr(fine.loss_idr??0)}</dd></div><div className="ls-bill-line-total"><dt>Total tagihan</dt><dd>{idr(fine.assessed_idr)}</dd></div><div><dt>Sudah terverifikasi</dt><dd>{idr(fine.verified_idr)}</dd></div><div><dt>Menunggu verifikasi</dt><dd>{idr(fine.pending_idr)}</dd></div></dl>
      {fine.damage_review_pending&&<p className="ls-loan-note">Laporan kerusakan belum disetujui Owner. Pembayaran belum tersedia.</p>}
      {fine.pending_idr>0&&<p className="ls-loan-note">Pembayaran sudah dilaporkan. Jangan membayar ulang sebelum petugas memeriksa.</p>}
      {fine.claims.length>0&&<div className="ls-bill-history"><h3>Riwayat pembayaran</h3>{fine.claims.map(item=><div key={item.id}><div><strong>{idr(item.claimed_idr)}</strong><small>{localDate(item.submitted_at)} · {item.reference}</small>{item.review_note&&<small>{item.review_note}</small>}</div><Badge variant="outline">{claimStatus(item.status)}</Badge></div>)}</div>}
      <div className="ls-ops-dialog-actions"><Button variant="outline" onClick={closeBill}>Tutup</Button>{fine.balance_idr>0&&!fine.damage_review_pending&&fine.pending_idr===0&&<Button onClick={()=>{setPayOpen(true);setTestOpen(fine.test_duration_minutes===2&&localTrial());}}><CreditCard/>{fine.test_duration_minutes===2?"Simulasi pembayaran":staff?"Tampilkan QRIS":"Bayar / laporkan"}</Button>}</div>
    </>:<><div className="ls-payment-steps"><span><b>1</b> {fine.test_duration_minutes===2?"Uji nominal":"Pindai QRIS asli"}</span><span><b>2</b> {staff?"Periksa mutasi":"Laporkan pembayaran"}</span></div>
      {fine.test_duration_minutes!==2&&qris?.configured&&<div className="ls-payment-layout"><div className="ls-payment-qr">{qris.using_default?<DefaultMerchantQris/>:qris.image_data_url?<img src={qris.image_data_url} alt="QRIS statis merchant"/>:<p>Gambar QRIS tidak tersedia.</p>}</div><div><h3>Nominal pembayaran</h3><strong className="ls-payment-total">{idr(fine.balance_idr)}</strong><Button size="sm" variant="outline" onClick={()=>void copyAmount(fine.balance_idr)}><Copy/>Salin nominal</Button><p>Masukkan nominal di aplikasi pembayaran. Pastikan merchant sesuai dengan {qris.merchant_name??"QRIS perpustakaan"}.</p></div></div>}
      {fine.test_duration_minutes!==2&&!qris?.configured&&<p className="ls-loan-note">QRIS belum tersedia. Hubungi petugas sebelum membayar.</p>}
      {localTrial()&&qris?.experimental_amount_ready&&<details className="ls-ops-help" open={testOpen} onToggle={event=>setTestOpen(event.currentTarget.open)}><summary>Pratinjau QRIS nominal (mode uji, bukan pembayaran nyata)</summary>{autoQr?<div className="ls-payment-test"><strong>{idr(autoQr.amount_idr)}</strong><QRCodeSVG value={autoQr.qris_payload} size={220} level="M" marginSize={4} fgColor="#111111" bgColor="#FFFFFF"/><small>{autoQr.merchant_name} · bukan QRIS dinamis resmi</small></div>:<p>{qrisMessage||"Memuat pratinjau…"}</p>}</details>}
      {!staff&&<form className="ls-ops-form" onSubmit={event=>{event.preventDefault();void submitClaim();}}><label>{fine.test_duration_minutes===2?"Referensi simulasi":"Nomor referensi pembayaran QRIS"}<Input value={reference} maxLength={120} required minLength={4} disabled={busy} placeholder={fine.test_duration_minutes===2?"Contoh: UJI-001":"Referensi dari aplikasi pembayaran"} onChange={event=>setReference(event.target.value)}/></label><p className="ls-loan-muted">{fine.test_duration_minutes===2?"Gunakan referensi dummy, jangan kirim dana.":"Laporkan hanya setelah transaksi sungguh-sungguh dilakukan. Petugas memeriksa mutasi sebelum menetapkan lunas."}</p><div className="ls-ops-dialog-actions"><Button type="button" variant="outline" disabled={busy} onClick={()=>{setPayOpen(false);setTestOpen(false);}}>Kembali</Button><Button type="submit" disabled={busy||reference.trim().length<4||!payable(fine)}>{busy?"Mengirim…":fine.test_duration_minutes===2?"Kirim laporan uji":"Saya sudah bayar — kirim laporan"}</Button></div></form>}
      {staff&&<div className="ls-ops-dialog-actions"><Button variant="outline" onClick={()=>{setPayOpen(false);setTestOpen(false);}}>Kembali</Button><Button onClick={()=>{closeBill();setSection("claims");}}>Buka verifikasi</Button></div>}
    </>}
   </>}
  </DialogContent></Dialog>
  <Dialog open={!!reviewItem} onOpenChange={value=>{if(!busy&&!value){setReviewId(null);setError("");}}}><DialogContent className="ls-ops-dialog ls-bill-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
   <DialogTitle>{reviewItem?"Laporan #"+reviewItem.id:"Detail pembayaran"}</DialogTitle><DialogDescription>{reviewItem?claimStatus(reviewItem.status):"Rincian laporan"}{reviewIsLocalTrial?" · Uji lokal":""}</DialogDescription>
   {reviewItem&&<><div className="ls-bill-amount"><div><small>Nominal dilaporkan</small><strong>{idr(reviewItem.claimed_idr)}</strong></div><Badge variant="outline">{claimStatus(reviewItem.status)}</Badge></div><dl className="ls-bill-lines">{Object.entries({Anggota:reviewItem.borrower,Buku:reviewItem.title,Pinjaman:"#"+reviewItem.loan_id,Kode:reviewItem.copy_code??"—",Referensi:reviewItem.reference,Dilaporkan:localDate(reviewItem.submitted_at)}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
   {error&&<p className="ls-ops-error" role="alert">{error}</p>}
   {reviewItem.status==="submitted"?<><div className="ls-ops-form"><label className="ls-ops-check-label"><input type="checkbox" checked={settlementChecked} disabled={busy} onChange={e=>setSettlementChecked(e.target.checked)}/>{reviewIsLocalTrial?"Simulasi pemeriksaan pembayaran lokal (tidak ada dana nyata yang diterima).":"Saya sudah memeriksa mutasi merchant dan memastikan dana masuk."}</label><label>Catatan keputusan (minimal 4 karakter)<Input maxLength={300} value={reviewNote} disabled={busy} onChange={e=>setReviewNote(e.target.value)}/></label></div><div className="ls-ops-dialog-actions"><Button variant="destructive" disabled={busy||reviewNote.trim().length<4} onClick={()=>void reviewClaim(reviewItem.id,"rejected")}>Tolak</Button><Button disabled={busy||!settlementChecked||reviewNote.trim().length<4} onClick={()=>void reviewClaim(reviewItem.id,"verified")}>{busy?"Memproses…":"Verifikasi pembayaran"}</Button></div></>:<div className="ls-ops-detail-note"><strong>Catatan keputusan</strong><p>{reviewItem.review_note||"Tidak ada catatan"}</p><p>{localDate(reviewItem.reviewed_at)}</p></div>}</>}
  </DialogContent></Dialog>
 </section>;
}
