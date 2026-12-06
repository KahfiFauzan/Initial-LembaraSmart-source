import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { Book, User, View } from "../../shared/types";
import type { Loan } from "../PeminjamanBuku/memberTypes";
import LibraryWorkflowGuide from "../LibraryWorkflow/LibraryWorkflowGuide";
import "./AdminDashboardPage.css";

/**
 * Admin landing page. Operational inventory and circulation work only.
 * Does not fetch Owner-only user lists or render role-management actions.
 */
type AdminSnapshot = { books: Book[]; loans: Loan[] };

export default function AdminDashboardPage({ onGo, user,onOpenLoan }: { onGo: (view: View) => void; user: User;onOpenLoan:(id:number)=>void }) {
  const [data, setData] = useState<AdminSnapshot>({ books: [], loans: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter,setFilter]=useState<"pending"|"late"|"active">("pending");
  const [query,setQuery]=useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [books, loans] = await Promise.all([
        api<Book[]>("/api/admin/books"),
        api<Loan[]>("/api/loans?scope=all"),
      ]);
      if(!Array.isArray(books.data)||!Array.isArray(loans.data))throw Error("Data antrean belum lengkap.");
      setData({ books: books.data, loans: loans.data });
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
  const visible=(filter==="pending"?pending:filter==="late"?overdue:active).filter(loan=>[loan.title,loan.author,loan.borrower,loan.copy_code,loan.id].join(" ").toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID")));
  const queue=visible.slice(0,10);

  const openBookRequest = () => {
    onGo("admin-proposals");
  };

  return (
    <section className="admin-dashboard" aria-label="Dashboard Admin">
      <header className="admin-dashboard-header">
        <div>
          <h1>Dashboard Admin</h1>
          <p>Antrean layanan, pengembalian, dan inventaris.</p>
        </div>
        <div className="ls-admin-header-actions"><button type="button" className="admin-dashboard-reload" onClick={() => void refresh()} disabled={loading}>
          {loading ? "Memuat..." : "Perbarui data"}
        </button><button className="button button-primary" type="button" onClick={()=>onGo("loans")}>Buka layanan</button></div>
      </header>

      {error && <p role="alert" className="admin-dashboard-error">{error}</p>}


      <div className="admin-dashboard-metrics" aria-label="Ringkasan peminjaman">
        <article className="admin-dashboard-highlight">
          <small>Menunggu petugas</small><strong>{loading || error ? "—" : pending.length}</strong><span>Pengajuan belum diproses</span>
        </article>
        <article><small>Dipinjam</small><strong>{loading || error ? "—" : active.length}</strong><span>Pinjaman aktif</span></article>
        <article><small>Terlambat</small><strong>{loading || error ? "—" : overdue.length}</strong><span>Perlu tindak lanjut</span></article>
        <article><small>Judul tersedia</small><strong>{loading || error ? "—" : availableBooks.length}</strong><span>Siap dipinjam anggota</span></article>
      </div>



      <div className="admin-dashboard-layout">
        <section className="admin-dashboard-panel" aria-labelledby="admin-dashboard-queue">
          <header className="admin-dashboard-panel-header">
            <div><h2 id="admin-dashboard-queue">Perlu ditindaklanjuti</h2></div>
            <button type="button" onClick={() => onGo("loans")}>Buka layanan</button>
          </header>
          <div className="ls-admin-filters" role="group" aria-label="Filter antrean">{([["pending","Menunggu",pending.length],["late","Terlambat",overdue.length],["active","Dipinjam",active.length]] as const).map(([id,label,count])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label} <span>{loading||error?"—":count}</span></button>)}</div>
          <label className="ls-admin-search"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" value={query} onChange={event=>setQuery(event.target.value)} aria-label="Cari antrean" placeholder="Cari buku, anggota, atau kode"/></label>
          {loading ? <p className="admin-dashboard-empty" role="status">Memuat antrean...</p> :error?<p className="admin-dashboard-empty">Antrean belum dapat dimuat.</p>:
            queue.length === 0 ? <p className="admin-dashboard-empty">Tidak ada transaksi sesuai filter.</p> :
              <div className="admin-dashboard-queue">
                {queue.map(loan => (
                  <button type="button" className="admin-dashboard-queue-item" key={loan.id} aria-label={"Buka transaksi "+loan.id+" "+loan.title} onClick={()=>onOpenLoan(loan.id)}>
                    <span className="admin-dashboard-number">#{loan.id}</span>
                    <div>
                      <strong>{loan.title}</strong>
                      <small>{loan.borrower ?? "Anggota perpustakaan"}</small>
                    </div>
                    <span className={loan.status === "pending" ? "admin-dashboard-pill is-pending" : loan.due_at!==null&&loan.due_at<Date.now()?"admin-dashboard-pill is-late":"admin-dashboard-pill"}>
                      {loan.status === "pending" ? "Menunggu" : loan.due_at!==null&&loan.due_at<Date.now()?"Terlambat":"Dipinjam"}
                    </span><span className="ls-admin-row-arrow" aria-hidden="true">→</span>
                  </button>
                ))}
              </div>}
          {!loading&&!error&&visible.length>0&&<p className="ls-admin-result-count" role="status">{queue.length} dari {visible.length} transaksi</p>}
        </section>

        <aside className="admin-dashboard-panel admin-dashboard-actions" aria-labelledby="admin-dashboard-actions">
          <header className="admin-dashboard-panel-header">
            <div><h2 id="admin-dashboard-actions">Pekerjaan Admin</h2></div>
          </header>
          <button type="button" onClick={() => onGo("loans")}><strong>Layanan Peminjaman</strong><small>Proses pengajuan anggota, serah-terima, dan pengembalian</small></button>
          <button type="button" onClick={() => onGo("catalog")}><strong>Lihat koleksi</strong><small>Periksa judul dan ketersediaan tanpa mengubah data induk</small></button>
          <button type="button" onClick={openBookRequest}><strong>Pengajuan buku</strong><small>Ajukan penambahan atau perubahan kepada Owner</small></button>
          <button type="button" onClick={() => onGo("incidents")}><strong>Kasus buku</strong><small>Kerusakan, kehilangan dan keterlambatan</small></button>
          <button type="button" onClick={() => onGo("fines")}><strong>Denda & Pembayaran</strong><small>Periksa laporan pembayaran dan cocokkan dengan mutasi merchant</small></button>
          <button type="button" onClick={() => onGo("racks")}><strong>Rak & eksemplar</strong><small>Lokasi penyimpanan fisik</small></button>
          <button type="button" onClick={() => onGo("labels")}><strong>QR & label</strong><small>Label buku dan kode pemindaian</small></button>
        </aside>
      </div>



      <section className="admin-dashboard-inventory" aria-labelledby="admin-dashboard-books">
        <div><h2 id="admin-dashboard-books">Ketersediaan koleksi</h2></div>
        <p><strong>{loading || error ? "—" : currentBooks.length}</strong> judul aktif <span>·</span>
          <strong>{loading || error ? "—" : availableBooks.length}</strong> judul tersedia</p>
        <button type="button" onClick={() => onGo("catalog")}>Buka katalog</button>
      </section>
      <details className="ls-dashboard-guide"><summary>Panduan alur koleksi</summary>
      <LibraryWorkflowGuide role="admin" onGo={onGo} onAddBook={openBookRequest} />
      </details>
    </section>
  );
}
