import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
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

  return (
    <section className="owner-dashboard" aria-label="Dashboard Owner">
      {section === "overview" && <>
        <header className="owner-dashboard-header">
          <div><h1>Dashboard Owner</h1><p>Pantau koleksi, peminjaman, tim dan keputusan yang memerlukan persetujuan.</p></div>
          <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void refresh()} disabled={loading}>{loading?"Memuat...":"Perbarui"}</Button><Button onClick={onAddBook}>Tambah buku</Button></div>
        </header>
        {error && <p className="owner-dashboard-error" role="alert">{error}</p>}
        <Card className="ls-dashboard-summary" aria-label="Ringkasan operasional">
          {[
            ["Anggota",members.length],["Pengajuan menunggu",data.overview.pending],
            ["Pinjaman aktif",data.overview.active],["Terlambat",data.overview.overdue]
          ].map(([label,value])=><div key={label}><small>{label}</small><strong>{loading?"—":value}</strong></div>)}
        </Card>
        <div className="ls-dashboard-quick">
          <Button onClick={()=>onGo("owner-approvals")}>Tinjau persetujuan</Button>
          <Button variant="outline" onClick={()=>onGo("owner-reports")}>Grafik Peminjaman</Button>
          <Button variant="outline" onClick={()=>onGo("loans")}>Pantau Pinjaman</Button>
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card><CardHeader><CardTitle>Transaksi anggota terbaru</CardTitle></CardHeader><CardContent>
            {loading?<p className="text-sm text-muted-foreground">Memuat transaksi...</p>:error?<p className="text-sm">Data belum tersedia.</p>:data.loans.length===0?<p className="text-sm text-muted-foreground">Belum ada transaksi.</p>:
              <div className="divide-y divide-border">{data.loans.slice(0,5).map(loan=><div key={loan.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0"><strong className="block text-sm">{loan.title}</strong><small className="block text-muted-foreground">{loan.borrower} · #{loan.id} · {loan.copy_code??"Belum diserahkan"}</small><small className="text-muted-foreground">Tenggat: {localDate(loan.due_at)}{loan.rack_code?" · Rak "+loan.rack_code:""}</small></div>
                <Badge variant={loan.balance_idr>0?"destructive":"secondary"}>{loan.balance_idr>0?"Tagihan "+idr(loan.balance_idr):loan.status==="pending"?"Menunggu":loan.status==="active"?"Dipinjam":loan.status==="returned"?"Dikembalikan":loan.status}</Badge>
              </div>)}</div>}
            <Button variant="outline" className="mt-3" onClick={()=>onGo("loans")}>Seluruh transaksi</Button>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Tim & Akses</CardTitle><p className="m-0 text-sm text-muted-foreground">{loading?"—":owners.length} Owner · {loading?"—":admins.length} Admin</p></CardHeader><CardContent>
            {loading?<p className="text-sm text-muted-foreground">Memuat tim...</p>:admins.length===0?<p className="text-sm text-muted-foreground">Belum ada Admin.</p>:<div className="divide-y divide-border">{admins.slice(0,4).map(admin=><div key={admin.id} className="py-2"><strong className="block text-sm">{admin.display_name}</strong><small className="break-all text-muted-foreground">{admin.email}</small></div>)}</div>}
            <div className="grid gap-2 mt-3"><Button variant="outline" onClick={()=>onGo("owner")}>Kelola tim & akses</Button><Button variant="outline" onClick={()=>onGo("owner")}>Undang Owner atau Admin</Button><Button variant="outline" onClick={()=>onGo("incidents")}>Kasus buku</Button><Button variant="outline" onClick={()=>onGo("qris-settings")}>Pengaturan QRIS Statis</Button></div>
          </CardContent></Card>
        </div>
        <details className="ls-workflow-help"><summary>Ringkasan grafik peminjaman</summary><OwnerAnalyticsPanel /></details>
        <details className="ls-workflow-help"><summary>Panduan alur koleksi</summary><LibraryWorkflowGuide role="owner" onGo={onGo} onAddBook={onAddBook} /></details>
      </>}
      {section==="approvals" && <div className="ls-workspace-panel"><h1>Persetujuan buku</h1><p>Periksa pengajuan judul, perubahan data atau laporan kerusakan dari Admin.</p><OwnerBookApprovals onApproved={()=>{void refresh();}} /></div>}
      {section==="incidents" && <div className="ls-workspace-panel"><h1>Kasus buku</h1><p>Pantau denda, kerusakan, kehilangan dan penyelesaian transaksi.</p><StaffIncidentDesk user={user} onCirculation={()=>onGo("loans")}/></div>}
    </section>
  );
}
