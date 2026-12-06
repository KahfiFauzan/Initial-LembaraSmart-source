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

  const openBookRequest = () => onGo("admin-proposals");

  return (
    <section className="admin-dashboard" aria-label="Dashboard Admin">
      <header className="admin-dashboard-header">
        <div>
          <h1>Dashboard Admin</h1>
          <p>Meja layanan · {user.display_name}</p>
        </div>
        <div className="ls-admin-header-actions"><button type="button" className="admin-dashboard-reload" onClick={() => void refresh()} disabled={loading}>
          {loading ? "Memuat..." : "Perbarui data"}
        </button><button className="button button-primary" type="button" onClick={()=>onGo("loans")}>Scan kartu anggota</button></div>
      </header>

      {error && <p role="alert" className="admin-dashboard-error">{error}</p>}


      <div className="admin-dashboard-layout">
        <section className="admin-dashboard-panel" aria-labelledby="admin-dashboard-queue">
          <header className="admin-dashboard-panel-header">
            <div><h2 id="admin-dashboard-queue">Antrean transaksi</h2><p>Pilih transaksi untuk melanjutkan layanan.</p></div>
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

        <aside className="ls-admin-desk-tools" aria-labelledby="admin-dashboard-actions">
          <h2 id="admin-dashboard-actions">Pekerjaan Admin</h2>
          <div className="ls-admin-task-group"><h3>Koleksi & rak</h3>
            <button type="button" onClick={openBookRequest}>Pengajuan buku <span>→</span></button>
            <button type="button" onClick={()=>onGo("racks")}>Rak & eksemplar <span>→</span></button>
            <button type="button" onClick={()=>onGo("labels")}>QR & label <span>→</span></button>
            <button type="button" onClick={()=>onGo("catalog")}>Lihat koleksi <span>→</span></button>
          </div>
          <div className="ls-admin-task-group"><h3>Penanganan transaksi</h3>
            <button type="button" onClick={() => onGo("incidents")}>Kasus buku <span>→</span></button>
            <button type="button" onClick={()=>onGo("fines")}>Verifikasi pembayaran <span>→</span></button>
          </div>
          <div className="ls-admin-collection-count"><span>Ketersediaan koleksi</span><strong>{loading||error?"—":availableBooks.length}<small> / {loading||error?"—":currentBooks.length} judul aktif</small></strong><button type="button" onClick={()=>onGo("catalog")}>Buka katalog →</button></div>
        </aside>
      </div>



      <details className="ls-dashboard-guide"><summary>Panduan pengelolaan koleksi</summary><LibraryWorkflowGuide role="admin" onGo={onGo} onAddBook={openBookRequest}/></details>
    </section>
  );
}
