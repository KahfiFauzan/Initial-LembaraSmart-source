import {useCallback,useEffect,useState} from "react";
import {api} from "../../shared/api";
import type {User,View} from "../../shared/types";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import OwnerAnalyticsPanel from "./OwnerAnalyticsPanel";
import LibraryWorkflowGuide from "../LibraryWorkflow/LibraryWorkflowGuide";
import "./OwnerDashboardPage.css";

type TeamMember={id:number;display_name:string;email:string;role:"owner"|"admin"|"user"};
type LoanBrief={id:number;title:string;borrower:string;status:string;due_at:number|null;balance_idr:number;copy_code:string|null;rack_code:string|null};
type Overview={total:number;pending:number;active:number;overdue:number};
type Proposal={id:number;kind:"add"|"edit"|"damage";status:"pending"|"approved"|"rejected";proposer_name:string;existing_title:string|null;payload:{title?:string;notes?:string}};
type Snapshot={members:TeamMember[];loans:LoanBrief[];overview:Overview;pending:Proposal[]};
const proposalLabel=(kind:Proposal["kind"])=>kind==="add"?"Buku baru":kind==="edit"?"Perubahan buku":"Kerusakan buku";

/** Management overview, not a staff checkout workstation. */
export default function OwnerDashboardPage({onGo,onAddBook,user}:{onGo:(view:View)=>void;onAddBook:()=>void;user:User}){
 const [data,setData]=useState<Snapshot|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const refresh=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const [members,loans,proposals]=await Promise.all([api<TeamMember[]>("/api/owner/users"),api<LoanBrief[]>("/api/owner/member-loans"),api<Proposal[]>("/api/book-proposals")]);
   const monitor=loans as typeof loans&{overview?:Overview};
   if(!Array.isArray(members.data)||!Array.isArray(loans.data)||!Array.isArray(proposals.data)||!monitor.overview)throw Error("Data pengawasan belum lengkap.");
   setData({members:members.data,loans:loans.data,overview:monitor.overview,pending:proposals.data.filter(row=>row.status==="pending")});
  }catch(cause){setError(cause instanceof Error?cause.message:"Data Owner tidak dapat dimuat.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 const ready=data&&!loading&&!error?data:null;
 const admins=data?.members.filter(member=>member.role==="admin")??[];
 const members=data?.members.filter(member=>member.role==="user")??[];
 return <section className="owner-dashboard" aria-label="Dashboard Owner">
  <header className="owner-dashboard-header"><div><h1>Dashboard Owner</h1><p>Pengawasan perpustakaan · {user.display_name}</p></div><div className="owner-dashboard-header-actions"><button type="button" className="owner-dashboard-reload" disabled={loading} onClick={()=>void refresh()}>{loading?"Memuat…":"Perbarui"}</button><button type="button" className="button button-primary" onClick={onAddBook}>Tambah buku</button></div></header>
  {error&&<p className="owner-dashboard-error" role="alert">{error}</p>}
  <section className="ls-owner-overview" aria-label="Ringkasan pengawasan">
    <button type="button" onClick={()=>onGo("owner-approvals")}><span>Persetujuan tertunda</span><strong>{ready?ready.pending.length:"—"}</strong><small>Tinjau pengajuan →</small></button>
    <button type="button" onClick={()=>onGo("loans")}><span>Pinjaman aktif</span><strong>{ready?ready.overview.active:"—"}</strong><small>Pantau pinjaman →</small></button>
    <button type="button" onClick={()=>onGo("loans")}><span>Lewat jatuh tempo</span><strong className={ready&&ready.overview.overdue?"is-late":""}>{ready?ready.overview.overdue:"—"}</strong><small>Lihat transaksi →</small></button>
    <button type="button" onClick={()=>onGo("owner")}><span>Anggota terdaftar</span><strong>{ready?members.length:"—"}</strong><small>Tim & Akses →</small></button>
  </section>
  <div className="ls-owner-overview-grid">
   <div className="ls-owner-chart-region"><OwnerAnalyticsPanel compact/><button type="button" className="ls-owner-link" onClick={()=>onGo("owner-reports")}>Buka laporan lengkap →</button></div>
   <aside className="ls-owner-review" aria-labelledby="owner-review-title">
    <header><h2 id="owner-review-title">Menunggu keputusan</h2><button type="button" onClick={()=>onGo("owner-approvals")}>Lihat semua</button></header>
    {loading?<p role="status">Memuat pengajuan…</p>:error?<p>Data pengajuan belum tersedia.</p>:data?.pending.length?data.pending.slice(0,4).map(row=><button className="ls-owner-review-row" type="button" key={row.id} onClick={()=>onGo("owner-approvals")}><span><strong>{row.payload?.title||row.existing_title||proposalLabel(row.kind)}</strong><small>{proposalLabel(row.kind)} · {row.proposer_name}</small></span><span aria-hidden="true">→</span></button>):<p>Tidak ada pengajuan yang menunggu persetujuan.</p>}
    <div className="ls-owner-review-links"><h3>Pengaturan perpustakaan</h3><button type="button" onClick={()=>onGo("fines")}>Denda & Pembayaran <span>→</span></button><button type="button" onClick={()=>onGo("qris-settings")}>Pengaturan QRIS Statis <span>→</span></button><button type="button" onClick={() => onGo("incidents")}>Kasus buku <span>→</span></button><button type="button" onClick={()=>onGo("racks")}>Rak fisik & eksemplar <span>→</span></button></div>
   </aside>
  </div>
  <div className="ls-owner-bottom">
    <section className="ls-owner-ledger" aria-labelledby="ls-owner-recent"><header><h2 id="ls-owner-recent">Transaksi anggota terbaru</h2><button type="button" onClick={()=>onGo("loans")}>Pantau semua</button></header>
      {loading?<p role="status">Memuat transaksi…</p>:error?<p>Data transaksi belum tersedia.</p>:!data?.loans.length?<p>Belum ada transaksi.</p>:data.loans.slice(0,5).map(loan=><div className="owner-dashboard-loan-row" key={loan.id}><div><strong>{loan.title}</strong><small>{loan.borrower} · #{loan.id}{loan.copy_code?" · "+loan.copy_code:""}</small><small>{loan.due_at!==null?"Tenggat "+localDate(loan.due_at):"Belum diserahkan"}</small></div><span>{loan.balance_idr>0?"Tagihan "+idr(loan.balance_idr):loan.status==="pending"?"Menunggu":loan.status==="active"?"Dipinjam":loan.status==="returned"?"Dikembalikan":loan.status==="cancelled"?"Dibatalkan":loan.status==="rejected"?"Ditolak":loan.status}</span></div>)}
    </section>
    <section className="ls-owner-team" aria-labelledby="ls-owner-team-title"><header><h2 id="ls-owner-team-title">Tim perpustakaan</h2><button type="button" onClick={()=>onGo("owner")}>Atur akses</button></header>
     <p>{ready?admins.length:"—"} Admin · {ready?ready.members.filter(member=>member.role==="owner").length:"—"} Owner</p>
     {ready&&admins.slice(0,4).map(admin=><div className="owner-dashboard-team-row" key={admin.id}><span className="owner-dashboard-avatar" aria-hidden="true">{admin.display_name.charAt(0).toUpperCase()}</span><div><strong>{admin.display_name}</strong><small>{admin.email}</small></div></div>)}
     <button type="button" className="ls-owner-link" onClick={()=>onGo("owner")}>Undang Owner atau Admin →</button>
    </section>
  </div>
  <details className="ls-dashboard-guide"><summary>Panduan pengelolaan koleksi</summary><LibraryWorkflowGuide role="owner" onGo={onGo} onAddBook={onAddBook}/></details>
 </section>;
}
