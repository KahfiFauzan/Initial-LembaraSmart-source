import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import {ArrowUpRight,ChevronRight,Clock,BookOpen,Users,ClipboardCheck} from "lucide-react";
import { api } from "../../shared/api";
import type { User, View } from "../../shared/types";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import OwnerAnalyticsPanel from "./OwnerAnalyticsPanel";
import StaffIncidentDesk from "../Pembayaran/StaffIncidentDesk";
import LibraryWorkflowGuide from "../LibraryWorkflow/LibraryWorkflowGuide";
import OwnerBookApprovals from "./OwnerBookApprovals";
import "./OwnerDashboardPage.css";

/**
 * Owner landing page. Manages accounts and authorization oversight.
 * Only AppPages mounts this page for owner sessions; the Worker also checks
 * the server-side session role on every privileged API.
 */
type TeamMember = {
  id: number;
  display_name: string;
  email: string;
  role: "owner" | "admin" | "user";
};
type LoanBrief={id:number;title:string;borrower:string;status:string;due_at:number|null;
  balance_idr:number;copy_code:string|null;rack_code:string|null};
type Overview={total:number;pending:number;active:number;overdue:number};
type OwnerSnapshot={members:TeamMember[];loans:LoanBrief[];overview:Overview};

export default function OwnerDashboardPage({ onGo, onAddBook, user, section = "overview" }: { onGo: (view: View) => void; onAddBook: () => void; user: User; section?: "overview" | "approvals" | "incidents" }) {
  const [data, setData] = useState<OwnerSnapshot>({members:[],loans:[],overview:{total:0,pending:0,active:0,overdue:0}});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [members, loans] = await Promise.all([
        api<TeamMember[]>("/api/owner/users"),
        api<LoanBrief[]>("/api/owner/member-loans"),
      ]);
      const monitor=loans as typeof loans & {overview?:Overview};
      setData({members:members.data??[],loans:loans.data??[],
        overview:monitor.overview??{total:0,pending:0,active:0,overdue:0}});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Data Owner tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if(section === "overview") void refresh(); }, [refresh,section]);

  const owners = data.members.filter(member => member.role === "owner");
  const admins = data.members.filter(member => member.role === "admin");
  const members = data.members.filter(member => member.role === "user");

  if(section==="approvals")return <OwnerBookApprovals onApproved={()=>{void refresh();}} />;
  if(section==="incidents")return <StaffIncidentDesk user={user} onCirculation={()=>onGo("loans")} onOpenFines={()=>onGo("fines")}/>;
  return <section className="owner-dashboard ls-owner-home" aria-label="Dashboard Owner">
   <header className="ls-owner-home-heading"><div><h1>Ringkasan</h1><p>Operasional dan pengawasan perpustakaan</p></div><div><Button variant="outline" disabled={loading} onClick={()=>void refresh()}>{loading?"Memuat...":"Perbarui"}</Button><Button onClick={onAddBook}>Tambah buku</Button></div></header>
   {error&&<p role="alert" className="ls-ops-error">{error}</p>}
   <section className="ls-owner-overview" aria-label="Ringkasan operasional">{[{label:"Pengajuan menunggu",value:data.overview.pending,icon:ClipboardCheck,view:"loans"},{label:"Pinjaman aktif",value:data.overview.active,icon:BookOpen,view:"loans"},{label:"Terlambat",value:data.overview.overdue,icon:Clock,view:"incidents"},{label:"Anggota",value:members.length,icon:Users,view:"owner"}].map(item=><button type="button" key={item.label} onClick={()=>onGo(item.view as View)}><item.icon size={15}/><div><small>{item.label}</small><strong>{loading||error?"—":item.value}</strong></div><ChevronRight size={14}/></button>)}</section>
   <div className="ls-owner-home-grid"><section className="ls-owner-primary">
   <div className="ls-owner-section-head"><h2>Transaksi terbaru</h2><Button size="sm" variant="ghost" onClick={()=>onGo("loans")}>Seluruh transaksi<ArrowUpRight/></Button></div>
   <div className="ls-ops-surface ls-owner-transactions"><div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Transaksi / judul</th><th>Anggota</th><th>Jatuh tempo</th><th>Status</th><th>Sisa tagihan</th></tr></thead><tbody>{loading?<tr><td colSpan={5}>Memuat transaksi...</td></tr>:error?<tr><td colSpan={5}>Data belum tersedia.</td></tr>:!data.loans.length?<tr><td colSpan={5}>Belum ada transaksi.</td></tr>:data.loans.slice(0,8).map(loan=><tr key={loan.id}><td><strong>{loan.title}</strong><small>#{loan.id} · {loan.copy_code??"Belum diserahkan"}{loan.rack_code?" · "+loan.rack_code:""}</small></td><td>{loan.borrower}</td><td>{localDate(loan.due_at)}</td><td><span className="ls-owner-state" data-status={loan.status}><i aria-hidden="true"/>{loan.status==="pending"?"Menunggu":loan.status==="active"?"Dipinjam":loan.status==="returned"?"Dikembalikan":loan.status==="cancelled"?"Dibatalkan":loan.status}</span></td><td>{idr(loan.balance_idr)}</td></tr>)}</tbody></table></div></div>
   </section><aside className="ls-owner-secondary">
   <div className="ls-owner-section-head"><h2>Pengawasan</h2></div>
   <div className="ls-owner-links">{([["owner-approvals","Persetujuan buku","Tinjau perubahan koleksi dari Admin"],["owner-reports","Laporan peminjaman","Tren serah terima dan koleksi"],["incidents","Kasus buku","Kerusakan, kehilangan dan keterlambatan"],["qris-settings","QRIS merchant","Pengaturan pembayaran"]] as const).map(([view,label,desc])=><button key={view} onClick={()=>onGo(view)} type="button"><div><strong>{label}</strong><small>{desc}</small></div><ChevronRight size={15}/></button>)}</div>
   <div className="ls-owner-section-head"><h2>Tim & Akses</h2><Button variant="ghost" size="sm" onClick={()=>onGo("owner")}>Kelola tim & akses<ArrowUpRight/></Button></div>
   <div className="ls-owner-team-summary"><span>{loading||error?"—":owners.length} Owner</span><span>{loading||error?"—":admins.length} Admin</span><Button size="sm" variant="outline" onClick={()=>onGo("owner")}>Undang Owner atau Admin</Button></div>
   {!loading&&!error&&admins.length>0&&<div className="ls-owner-team">{admins.slice(0,4).map(person=><div key={person.id}><span className="ls-owner-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><div><strong>{person.display_name}</strong><small>{person.email}</small></div><span>Admin</span></div>)}</div>}
   </aside></div>
   <details className="ls-workflow-help"><summary>Ringkasan grafik peminjaman</summary><OwnerAnalyticsPanel/></details>
   <details className="ls-workflow-help"><summary>Panduan alur koleksi</summary><LibraryWorkflowGuide role="owner" onGo={onGo} onAddBook={onAddBook}/></details>
  </section>;
}
