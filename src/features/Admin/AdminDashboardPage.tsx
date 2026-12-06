import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { Book, User, View } from "../../shared/types";
import type { Loan } from "../PeminjamanBuku/memberTypes";
import AdminBookProposals from "./AdminBookProposals";
import StaffIncidentDesk from "../Pembayaran/StaffIncidentDesk";
import LibraryWorkflowGuide from "../LibraryWorkflow/LibraryWorkflowGuide";
import WorkspaceTabs from "../LibraryWorkflow/WorkspaceTabs";
import "./AdminDashboardPage.css";

/**
 * Admin landing page. Operational inventory and circulation work only.
 * Does not fetch Owner-only user lists or render role-management actions.
 */
type AdminSnapshot = { books: Book[]; loans: Loan[] };

export default function AdminDashboardPage({ onGo, user }: { onGo: (view: View) => void; user: User }) {
  const [data, setData] = useState<AdminSnapshot>({ books: [], loans: [] });
  const [tab,setTab]=useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [books, loans] = await Promise.all([
        api<Book[]>("/api/admin/books"),
        api<Loan[]>("/api/loans?scope=all"),
      ]);
      setData({ books: books.data ?? [], loans: loans.data ?? [] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Data Admin tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const currentBooks = data.books.filter(book => book.archived_at === null);
  const availableBooks = currentBooks.filter(book => book.stock > 0);
  const pending = data.loans.filter(loan => loan.status === "pending");
  const active = data.loans.filter(loan => loan.status === "active");
  const overdue = active.filter(loan => loan.due_at !== null && loan.due_at < Date.now());
  const queue = [...pending, ...overdue.filter(loan => !pending.some(item => item.id === loan.id))].slice(0, 7);

  const openBookRequest = () => {
    setTab("proposals");
    window.dispatchEvent(new Event("ls-admin-proposal-add"));
    requestAnimationFrame(()=>document.getElementById("admin-proposals-heading")?.scrollIntoView({behavior:"smooth",block:"start"}));
  };

  return (
    <section className="admin-dashboard" aria-label="Dashboard Admin">
      <header className="admin-dashboard-header">
        <div>
          <h1>Dashboard Admin</h1>
          <p>Proses layanan anggota dan tindak lanjuti pekerjaan hari ini.</p>
        </div>
        <button type="button" className="admin-dashboard-reload" onClick={() => void refresh()} disabled={loading}>
          {loading ? "Memuat..." : "Perbarui data"}
        </button>
      </header>

      {error && <p role="alert" className="admin-dashboard-error">{error}</p>}

      <WorkspaceTabs tabs={[{id:"overview",label:"Ringkasan"},{id:"proposals",label:"Pengajuan buku"},{id:"incidents",label:"Denda & kasus"},{id:"guide",label:"Alur kerja"}]} current={tab} onChange={setTab}/>
      <div className="ls-workspace-panel" hidden={tab!=="overview"}>

      <div className="admin-dashboard-metrics" aria-label="Ringkasan peminjaman">
        <article className="admin-dashboard-highlight">
          <small>Menunggu petugas</small><strong>{loading ? "—" : pending.length}</strong><span>Pengajuan belum diproses</span>
        </article>
        <article><small>Dipinjam</small><strong>{loading ? "—" : active.length}</strong><span>Pinjaman aktif</span></article>
        <article><small>Terlambat</small><strong>{loading ? "—" : overdue.length}</strong><span>Perlu tindak lanjut</span></article>
        <article><small>Judul tersedia</small><strong>{loading ? "—" : availableBooks.length}</strong><span>Siap dipinjam anggota</span></article>
      </div>


      <div className="admin-dashboard-layout">
        <section className="admin-dashboard-panel" aria-labelledby="admin-dashboard-queue">
          <header className="admin-dashboard-panel-header">
            <div><span>ANTREAN PETUGAS</span><h2 id="admin-dashboard-queue">Perlu ditindaklanjuti</h2></div>
            <button type="button" onClick={() => onGo("loans")}>Buka layanan</button>
          </header>
          {loading ? <p className="admin-dashboard-empty">Memuat antrean...</p> :
            queue.length === 0 ? <p className="admin-dashboard-empty">Tidak ada pengajuan menunggu atau pinjaman terlambat.</p> :
              <div className="admin-dashboard-queue">
                {queue.map(loan => (
                  <div className="admin-dashboard-queue-item" key={loan.id}>
                    <span className="admin-dashboard-number">#{loan.id}</span>
                    <div>
                      <strong>{loan.title}</strong>
                      <small>{loan.borrower ?? "Anggota perpustakaan"}</small>
                    </div>
                    <span className={loan.status === "pending" ? "admin-dashboard-pill is-pending" : "admin-dashboard-pill is-late"}>
                      {loan.status === "pending" ? "Menunggu" : "Terlambat"}
                    </span>
                  </div>
                ))}
              </div>}
        </section>

        <aside className="admin-dashboard-panel admin-dashboard-actions" aria-labelledby="admin-dashboard-actions">
          <header className="admin-dashboard-panel-header">
            <div><span>MENU PETUGAS</span><h2 id="admin-dashboard-actions">Pekerjaan Admin</h2></div>
          </header>
          <button type="button" onClick={openBookRequest}><strong>Ajukan buku baru</strong><small>Kirim pengajuan kepada Owner</small></button>
          <button type="button" onClick={() => onGo("loans")}><strong>Layanan Peminjaman</strong><small>Proses pengajuan anggota, serah-terima, dan pengembalian</small></button>
          <button type="button" onClick={() => onGo("catalog")}><strong>Lihat koleksi</strong><small>Periksa judul dan ketersediaan tanpa mengubah data induk</small></button>
          <button type="button" onClick={() => onGo("fines")}><strong>Denda & Pembayaran</strong><small>Periksa laporan pembayaran dan cocokkan dengan mutasi merchant</small></button>
          <button type="button" onClick={() => onGo("racks")}><strong>Rak & eksemplar</strong><small>Lokasi penyimpanan fisik</small></button>
          <button type="button" onClick={() => onGo("labels")}><strong>QR & label</strong><small>Label buku dan kode pemindaian</small></button>
        </aside>
      </div>


      <section className="admin-dashboard-inventory" aria-labelledby="admin-dashboard-books">
        <div><span>INVENTARIS</span><h2 id="admin-dashboard-books">Ketersediaan koleksi</h2></div>
        <p><strong>{loading ? "—" : currentBooks.length}</strong> judul aktif <span>·</span>
          <strong>{loading ? "—" : availableBooks.length}</strong> judul tersedia</p>
        <button type="button" onClick={() => onGo("catalog")}>Buka katalog</button>
      </section>
      </div>
      <div className="ls-workspace-panel" hidden={tab!=="proposals"}><AdminBookProposals /></div>
      <div className="ls-workspace-panel" hidden={tab!=="incidents"}><StaffIncidentDesk user={user} onCirculation={() => onGo("loans")} /></div>
      <div className="ls-workspace-panel" hidden={tab!=="guide"}><LibraryWorkflowGuide role="admin" onGo={onGo} onAddBook={openBookRequest} /></div>
    </section>
  );
}
