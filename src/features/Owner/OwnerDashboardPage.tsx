import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { User, View } from "../../shared/types";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import OwnerAnalyticsPanel from "./OwnerAnalyticsPanel";
import StaffIncidentDesk from "../Pembayaran/StaffIncidentDesk";
import LibraryWorkflowGuide from "../LibraryWorkflow/LibraryWorkflowGuide";
import OwnerBookApprovals from "./OwnerBookApprovals";
import WorkspaceTabs from "../LibraryWorkflow/WorkspaceTabs";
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

export default function OwnerDashboardPage({ onGo, onAddBook, user }: { onGo: (view: View) => void; onAddBook: () => void; user: User }) {
  const [data, setData] = useState<OwnerSnapshot>({members:[],loans:[],overview:{total:0,pending:0,active:0,overdue:0}});
  const [tab,setTab]=useState("overview");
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

  useEffect(() => { void refresh(); }, [refresh]);

  const owners = data.members.filter(member => member.role === "owner");
  const admins = data.members.filter(member => member.role === "admin");
  const members = data.members.filter(member => member.role === "user");

  return (
    <section className="owner-dashboard" aria-label="Dashboard Owner">
      <header className="owner-dashboard-header">
        <div>
          <h1>Dashboard Owner</h1>
          <p>Pantau kegiatan perpustakaan, persetujuan dan pengelolaan akses.</p>
        </div>
        <div className="owner-dashboard-header-actions">
          <button type="button" className="owner-dashboard-reload" onClick={() => void refresh()} disabled={loading}>
            {loading ? "Memuat..." : "Perbarui"}
          </button>
          <button type="button" className="owner-dashboard-primary" onClick={() => onGo("owner")}>
            Kelola tim & akses
          </button>
        </div>
      </header>

      {error && <p className="owner-dashboard-error" role="alert">{error}</p>}

      <WorkspaceTabs tabs={[{id:"overview",label:"Ringkasan"},{id:"approvals",label:"Persetujuan"},{id:"incidents",label:"Denda & kasus"},{id:"team",label:"Tim"},{id:"guide",label:"Alur kerja"}]} current={tab} onChange={setTab}/>
      <div className="ls-workspace-panel" hidden={tab!=="overview"}>
        <div className="ls-owner-main-grid">
          <section className="ls-owner-analytics-preview">
            <OwnerAnalyticsPanel />
            <button className="ls-staff-text-action" type="button" onClick={()=>onGo("owner-reports")}>Lihat laporan lengkap <span aria-hidden="true">→</span></button>
          </section>
                <section className="owner-dashboard-operations" aria-labelledby="owner-dashboard-activity">
        <header>
          <div><span>AKTIVITAS</span><h2 id="owner-dashboard-activity">Status peminjaman saat ini</h2></div>
          <button type="button" onClick={() => onGo("loans")}>Pantau semua transaksi</button>
        </header>
        <div className="owner-dashboard-operational-numbers">
          <p><strong>{loading ? "—" : data.overview.pending}</strong><span>Pengajuan menunggu</span></p>
          <p><strong>{loading ? "—" : data.overview.active}</strong><span>Pinjaman berjalan</span></p>
          <p><strong>{loading ? "—" : data.overview.overdue}</strong><span>Lewat jatuh tempo</span></p>
        </div>
        <div className="owner-dashboard-loan-preview">
          <h3>Transaksi anggota terbaru</h3>
          {loading?<p className="owner-dashboard-empty">Memuat transaksi...</p>:
            data.loans.length===0?<p className="owner-dashboard-empty">Belum ada transaksi.</p>:
            data.loans.slice(0,5).map(loan=><div key={loan.id} className="owner-dashboard-loan-row">
              <div><strong>{loan.title}</strong>
                <small>{loan.borrower} · Transaksi #{loan.id} · {loan.copy_code??"Belum diserahkan"}</small>
                <small>Tenggat: {localDate(loan.due_at)}{loan.rack_code?" · Rak "+loan.rack_code:""}</small></div>
              <span>{loan.balance_idr>0?"Tagihan "+idr(loan.balance_idr):loan.status==="pending"?"Menunggu":loan.status==="active"?"Dipinjam":"Selesai"}</span>
            </div>)}
        </div>
      </section>

        </div>
      </div>
      <div className="ls-workspace-panel" hidden={tab!=="approvals"}><OwnerBookApprovals onApproved={() => void refresh()} /></div>
      <div className="ls-workspace-panel" hidden={tab!=="incidents"}><StaffIncidentDesk user={user} onCirculation={() => onGo("loans")} /></div>
      <div className="ls-workspace-panel" hidden={tab!=="team"}>
              <div className="owner-dashboard-stat-grid" aria-label="Ringkasan akses pengguna">
        <article><span>Total pengguna</span><strong>{loading ? "—" : data.members.length}</strong><small>Seluruh akun terdaftar</small></article>
        <article><span>Owner</span><strong>{loading ? "—" : owners.length}</strong><small>Pemilik dengan akses penuh</small></article>
        <article><span>Admin</span><strong>{loading ? "—" : admins.length}</strong><small>Petugas aktif</small></article>
        <article><span>Anggota</span><strong>{loading ? "—" : members.length}</strong><small>Akun peminjam</small></article>
      </div>


              <div className="owner-dashboard-columns">
        <section className="owner-dashboard-card" aria-labelledby="owner-dashboard-admins">
          <header className="owner-dashboard-card-head">
            <div><small>TIM PERPUSTAKAAN</small><h2 id="owner-dashboard-admins">Admin terdaftar</h2></div>
            <button type="button" onClick={() => onGo("owner")}>Atur akses</button>
          </header>
          {loading ? <p className="owner-dashboard-empty">Memuat daftar petugas...</p> :
            admins.length === 0 ? <p className="owner-dashboard-empty">Belum ada Admin. Undang petugas melalui Tim & Akses.</p> :
              <div className="owner-dashboard-team">
                {admins.slice(0, 6).map(admin => (
                  <div className="owner-dashboard-team-row" key={admin.id}>
                    <span className="owner-dashboard-avatar" aria-hidden="true">{admin.display_name.charAt(0).toUpperCase()}</span>
                    <div><strong>{admin.display_name}</strong><small>{admin.email}</small></div>
                    <span className="owner-dashboard-role">Admin</span>
                  </div>
                ))}
              </div>}
          {admins.length > 6 && <p className="owner-dashboard-note">Tampilkan seluruh Admin dari halaman Tim & Akses.</p>}
        </section>

        <aside className="owner-dashboard-card owner-dashboard-tools" aria-labelledby="owner-dashboard-tools">
          <header className="owner-dashboard-card-head">
            <div><small>HAK AKSES</small><h2 id="owner-dashboard-tools">Tindakan Owner</h2></div>
          </header>
          <button type="button" onClick={() => onGo("owner")}>
            <strong>Undang Owner</strong><small>Kirim link email dengan konfirmasi keamanan</small>
          </button>
          <button type="button" onClick={() => onGo("owner")}>
            <strong>Undang atau cabut Admin</strong><small>Kelola undangan dan izin petugas</small>
          </button>
          <button type="button" onClick={() => onGo("owner")}>
            <strong>Periksa semua anggota</strong><small>Daftar akun dan status peran</small>
          </button>
          <button type="button" onClick={() => onGo("fines")}>
            <strong>Denda & Pembayaran</strong><small>Tagihan, laporan pembayaran dan verifikasi mutasi</small>
          </button>
          <button type="button" onClick={() => onGo("qris-settings")}>
            <strong>Pengaturan QRIS Statis</strong><small>Unggah gambar QRIS Merchant dan lihat mode uji nominal</small>
          </button>
          <button type="button" onClick={() => onGo("racks")}>
            <strong>Rak fisik & eksemplar</strong><small>Lokasi dan ketersediaan buku di setiap rak</small>
          </button>
          <button type="button" onClick={() => onGo("favorites")}>
            <strong>Rak Digital Saya</strong><small>Daftar favorit milik akun Owner ini</small>
          </button>
        </aside>
      </div>


      </div>
      <div className="ls-workspace-panel" hidden={tab!=="guide"}><LibraryWorkflowGuide role="owner" onGo={onGo} onAddBook={onAddBook} /></div>
    </section>
  );
}
