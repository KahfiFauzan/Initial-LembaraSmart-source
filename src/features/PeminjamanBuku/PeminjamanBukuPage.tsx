import { useCallback, useEffect, useState } from "react";
import {Button} from "../../components/ui/button";
import {Input} from "../../components/ui/input";
import {Badge} from "../../components/ui/badge";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "../../components/ui/dialog";
import {BookOpen, QrCode, RefreshCw, Clock, ArrowUpRight} from "lucide-react";
import "./LoanWorkspace.css";
import type { User } from "../../shared/types";
import { isStaff } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import MemberCard from "./MemberCard";
import MemberLoanTabs from "./MemberLoanTabs";
import StaffMemberFlow from "./StaffMemberFlow";
import type { Loan, LossCase, DamageCase } from "./memberTypes";
import { idr, localDate, statusLabel } from "./memberTypes";
import "./PeminjamanBukuPage.css";

function remainClock(dueAt:number,now:number){
  const seconds=Math.max(0,Math.ceil((dueAt-now)/1000));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}

/** Reader loan history and staff circulation dashboard. */
type Props={user:User;focusLoanId?:number|null;refresh:()=>Promise<void>;onOpenFines:(loanId?:number)=>void;onBrowse:()=>void;onClearFocus?:()=>void};

export default function PeminjamanBukuPage({user,focusLoanId,refresh,onOpenFines,onBrowse,onClearFocus}:Props){
  const staff=isStaff(user.role);
  const [loans,setLoans]=useState<Loan[]>([]);
  const [cases,setCases]=useState<LossCase[]>([]);
  const [damages,setDamages]=useState<DamageCase[]>([]);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [clock,setClock]=useState(Date.now());
  const [filter,setFilter]=useState<"current"|"pending"|"active"|"history"|"all">("current");
  const [loading,setLoading]=useState(!staff);
  const [query,setQuery]=useState("");
  const [detailId,setDetailId]=useState<number|null>(null);
  const [cardOpen,setCardOpen]=useState(false);
  const [cancelOpen,setCancelOpen]=useState(false);
  const visibleLoans=loans.filter(loan=>filter==="all"||(filter==="current"?loan.status==="active"||loan.status==="pending":filter==="history"?loan.status!=="active"&&loan.status!=="pending":loan.status===filter)).filter(loan=>[loan.title,loan.author,loan.copy_code,loan.id].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const shouldCheckFines=loans.some(loan=>loan.status==="active"&&
    loan.due_at!==null&&loan.due_at<clock||
    loan.status==="returned"&&loan.fine_idr>0)||
    cases.some(item=>item.status==="reported")||
    damages.some(item=>item.status==="reported");
  const localShortTrialActive=loans.some(
    loan=>loan.status==="active"&&loan.test_duration_minutes===2);
  const load=useCallback(async()=>{
    if(staff)return;
    setLoading(true);setError("");
    try{const [all,losses,dmg]=await Promise.all([
      api<Loan[]>("/api/loans"),
      api<LossCase[]>("/api/loss-cases"),
      api<DamageCase[]>("/api/damage-cases")
    ]);
    setLoans(all.data??[]);
    setCases(losses.data??[]);
    setDamages(dmg.data??[]);
    }catch(cause){setError(cause instanceof Error?cause.message:"Data peminjaman gagal dimuat.");}finally{setLoading(false);}
  },[staff]);

  // The browser updates the estimate; the Worker is authoritative when a
  // book is actually returned or a QR payment is requested.
  useEffect(()=>{
    if(staff)return;
    const timer=window.setInterval(()=>setClock(Date.now()),localShortTrialActive?1_000:15_000);
    return ()=>window.clearInterval(timer);
  },[staff,localShortTrialActive]);

  useEffect(()=>{void load().catch(cause=>{
    setError(cause instanceof Error?cause.message:"Data peminjaman gagal dimuat.");
  });},[load]);

  useEffect(()=>{if(!staff&&focusLoanId&&loans.some(loan=>loan.id===focusLoanId)){setDetailId(focusLoanId);}},[staff,focusLoanId,loans.length]);

  async function cancel(id:number){
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await api("/api/loans/"+id+"/cancel",jsonRequest("POST",{}));
      setNotice(result.message??"Pengajuan dibatalkan.");setCancelOpen(false);setDetailId(null);onClearFocus?.();
      await load();
      await refresh();
      window.dispatchEvent(new Event("ls-notifications-updated"));
    }catch(cause){setError(cause instanceof Error?cause.message:"Gagal membatalkan pengajuan.");}
    finally{setBusy(false);}
  }

  const current=loans.filter(loan=>loan.status==="active"||loan.status==="pending");
  const pending=current.filter(loan=>loan.status==="pending");
  const active=current.filter(loan=>loan.status==="active");
  const detail=loans.find(loan=>loan.id===detailId);
  const getStatus=(loan:Loan)=>statusLabel({...loan,loss_status:cases.find(x=>x.loan_id===loan.id)?.status,damage_status:damages.find(x=>x.loan_id===loan.id)?.status});
  const hasCase=(loan:Loan)=>cases.some(item=>item.loan_id===loan.id&&item.status==="reported")||damages.some(item=>item.loan_id===loan.id&&item.status==="reported");
  const isLate=(loan:Loan)=>loan.status==="active"&&loan.due_at!==null&&loan.due_at<clock;
  const estimate=(loan:Loan)=>loan.status==="returned"?loan.fine_idr:loan.status==="active"&&loan.due_at!==null?
    loan.test_duration_minutes===2?(clock>loan.due_at?20_000:0):clock<=loan.due_at?0:Math.min(250000,Math.ceil((clock-loan.due_at)/(2*86400000))*50000):0;
  const loanDate=(loan:Loan)=>loan.status==="pending"?"Mulai setelah serah terima":loan.due_at===null?"Belum ditetapkan":localDate(loan.due_at);
  if(staff)return <section className="ls-loan-workspace"><StaffMemberFlow user={user} focusLoanId={focusLoanId} onRefresh={refresh} onOpenFines={onOpenFines}/></section>;
  return <section className="ls-loan-workspace">
    <header className="ls-loan-title"><div><h1>Pinjaman Saya</h1><p>Pantau buku yang sedang dipinjam dan pengajuan yang belum diambil.</p></div><div className="ls-loan-actions"><Button variant="outline" onClick={()=>void load()} disabled={loading} aria-label="Perbarui pinjaman"><RefreshCw/></Button><Button onClick={()=>setCardOpen(true)}><QrCode/>Kartu anggota</Button></div></header>
    <MemberLoanTabs active="loans" onLoans={()=>void load()} onFines={()=>onOpenFines()} shouldCheckFines={shouldCheckFines}/>
    <div className="ls-loan-overview">
      <div><span className="ls-loan-muted">Kapasitas peminjaman</span><strong>{loading?"—":current.length} <small>/ 3 buku</small></strong><div className="ls-loan-capacity" aria-label={current.length+" dari 3 buku"}>{[1,2,3].map(n=><span key={n} data-filled={current.length>=n}/>)}</div></div>
      <div className="ls-loan-overview-status"><span><b>{loading?"—":pending.length}</b> menunggu diambil</span><span><b>{loading?"—":active.length}</b> sedang dipinjam</span>{!loading&&active.some(isLate)&&<span className="ls-loan-danger"><b>{active.filter(isLate).length}</b> terlambat</span>}</div>
      <Button variant="outline" onClick={onBrowse}><BookOpen/>Cari buku</Button>
    </div>
    {error&&!detail&&<p role="alert" className="ls-ops-error">{error}</p>}{notice&&<p role="status" className="ls-ops-success">{notice}</p>}
    <div className="ls-loan-list-panel">
      <div className="ls-loan-list-toolbar"><nav aria-label="Status pinjaman" className="ls-loan-tabs">{(["current","pending","active","history","all"] as const).map(value=><Button key={value} variant="ghost" aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==="current"?"Berjalan":value==="pending"?"Menunggu":value==="active"?"Dipinjam":value==="history"?"Riwayat":"Semua"}</Button>)}</nav><Input type="search" aria-label="Cari pinjaman" placeholder="Cari judul atau kode" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      {loading?<p className="ls-loan-empty" role="status">Memuat pinjaman...</p>:visibleLoans.length===0?<div className="ls-loan-empty"><strong>{error?"Data belum dapat dimuat":query?"Tidak ada hasil":filter==="history"?"Belum ada riwayat":"Tidak ada pinjaman di bagian ini"}</strong><p>{error?"Coba perbarui data.":query?"Coba judul atau kode lain.":"Ajukan peminjaman dari katalog jika ingin membaca buku."}</p>{!error&&!query&&filter!=="history"&&<Button variant="outline" onClick={onBrowse}>Buka katalog</Button>}</div>:
      <div className="ls-loan-rows">{visibleLoans.map(loan=><article key={loan.id} className="ls-loan-row">
        <div className="ls-loan-row-book"><div className="ls-loan-cover">{loan.cover_url?<img src={loan.cover_url} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display="none";}}/>:<BookOpen size={20} aria-hidden="true"/>}</div><div><h3>{loan.title}</h3><p>{loan.author}</p><small>#{loan.id}{loan.copy_code?" · "+loan.copy_code:""}</small></div></div>
        <div className="ls-loan-row-date"><small>{loan.status==="pending"?"Durasi pengajuan":loan.status==="returned"?"Dikembalikan":"Jatuh tempo"}</small><strong>{loan.status==="pending"?(loan.test_duration_minutes===2?"2 menit (uji lokal)":loan.duration_days+" hari"):loan.status==="returned"?localDate(loan.returned_at):loanDate(loan)}</strong>{loan.status==="active"&&loan.due_at!==null&&loan.due_at>clock&&loan.due_at-clock<=3600000&&<small><Clock size={12}/> {loan.test_duration_minutes===2?remainClock(loan.due_at,clock):Math.ceil((loan.due_at-clock)/60000)+" menit lagi"}</small>}</div>
        <div className="ls-loan-row-status"><Badge variant={isLate(loan)||hasCase(loan)?"destructive":"outline"}>{hasCase(loan)?getStatus(loan):isLate(loan)?"Terlambat":getStatus(loan)}</Badge></div>
        <div className="ls-loan-row-action"><Button size="sm" variant="outline" onClick={()=>{setError("");setDetailId(loan.id);}}>Detail<ArrowUpRight/></Button></div>
      </article>)}</div>}
      <footer className="ls-loan-list-footer">{loading?"Memuat…":visibleLoans.length+" transaksi ditampilkan"}</footer>
    </div>
    <Dialog open={cardOpen} onOpenChange={setCardOpen}><DialogContent className="ls-ops-dialog ls-member-qr-dialog"><DialogTitle>Kartu anggota</DialogTitle><DialogDescription>Tunjukkan kode ini kepada petugas.</DialogDescription><MemberCard user={user}/></DialogContent></Dialog>
    <Dialog open={!!detail} onOpenChange={open=>{if(!busy&&!open){setDetailId(null);setCancelOpen(false);onClearFocus?.();}}}><DialogContent className="ls-ops-dialog ls-ops-wide-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogTitle>{detail?"Pinjaman #"+detail.id:"Detail pinjaman"}</DialogTitle><DialogDescription>{detail?getStatus(detail):"Rincian transaksi"}</DialogDescription>
      {detail&&<><div className="ls-loan-detail-book"><div className="ls-loan-cover">{detail.cover_url?<img src={detail.cover_url} alt=""/>:<BookOpen size={20}/>}</div><div><h3>{detail.title}</h3><p>{detail.author} · ISBN {detail.isbn}</p></div></div>
        <dl className="ls-ops-facts"><div><dt>Diajukan</dt><dd>{localDate(detail.requested_at)}</dd></div><div><dt>Eksemplar</dt><dd>{detail.copy_code??"Belum diberikan"}</dd></div><div><dt>Durasi</dt><dd>{detail.test_duration_minutes===2?"2 menit · UJI LOKAL":detail.duration_days+" hari"}</dd></div><div><dt>Mulai pinjam</dt><dd>{localDate(detail.issued_at)}</dd></div><div><dt>Batas pengembalian</dt><dd>{loanDate(detail)}</dd></div><div><dt>{detail.status==="returned"?"Denda tercatat":"Estimasi denda keterlambatan"}</dt><dd>{detail.status==="pending"?"—":idr(estimate(detail))}</dd></div></dl>
        {detail.status==="pending"&&<p className="ls-loan-note">Tunjukkan kartu anggota ketika mengambil buku. Durasi baru berjalan setelah petugas menyerahkan buku.</p>}
        {damages.filter(item=>item.loan_id===detail.id).map(item=><div className="ls-ops-detail-note" key={item.id}><strong>{item.status==="reported"?"Kerusakan belum selesai":"Kerusakan selesai"}</strong><p>{item.notes}</p><p>Biaya tercatat {idr(item.amount_idr)} · Telat {idr(item.late_idr)}</p></div>)}
        {cases.filter(item=>item.loan_id===detail.id).map(item=><div className="ls-ops-detail-note" key={item.id}><strong>{item.status==="reported"?"Kehilangan belum selesai":item.compensation_status==="paid"?"Kompensasi terverifikasi":"Buku pengganti diterima"}</strong><p>{item.old_copy_code} · ISBN {item.old_isbn}</p>{item.status==="reported"?<p>Ganti dengan buku asli ber-ISBN sama atau bayar kompensasi sesuai tagihan. Penggantian diperiksa petugas.</p>:<p>{item.replacement_copy_code??""} {item.purchase_receipt_number??""}</p>}</div>)}
        {error&&<p role="alert" className="ls-ops-error">{error}</p>}
        {cancelOpen&&detail.status==="pending"&&<div className="ls-ops-detail-note"><strong>Batalkan pengajuan ini?</strong><p>Pengajuan tidak akan dilanjutkan.</p><Button variant="destructive" disabled={busy} onClick={()=>void cancel(detail.id)}>{busy?"Memproses…":"Ya, batalkan"}</Button><Button variant="ghost" disabled={busy} onClick={()=>setCancelOpen(false)}>Kembali</Button></div>}
        <div className="ls-ops-dialog-actions">{detail.status==="pending"&&!cancelOpen&&<Button variant="ghost" disabled={busy} onClick={()=>setCancelOpen(true)}>Batalkan pengajuan</Button>}{detail.status==="pending"||detail.status==="active"?<Button variant="outline" onClick={()=>{setDetailId(null);onClearFocus?.();setCardOpen(true);}}><QrCode/>Kartu anggota</Button>:null}{detail.status==="active"||detail.status==="returned"?<Button onClick={()=>onOpenFines(detail.id)}>Lihat tagihan</Button>:<Button onClick={()=>{setDetailId(null);onClearFocus?.();}}>Tutup</Button>}</div>
      </>}
    </DialogContent></Dialog>
  </section>;
}
