import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { localDate } from "../PeminjamanBuku/memberTypes";
import {ArrowRight,ScanLine} from "lucide-react";
import { api } from "../../shared/api";
import type { Book, User, View } from "../../shared/types";
import type { Loan } from "../PeminjamanBuku/memberTypes";
import AdminBookProposals from "./AdminBookProposals";
import StaffIncidentDesk from "../Pembayaran/StaffIncidentDesk";
import LibraryWorkflowGuide from "../LibraryWorkflow/LibraryWorkflowGuide";
import "./AdminDashboardPage.css";

/**
 * Admin landing page. Operational inventory and circulation work only.
 * Does not fetch Owner-only user lists or render role-management actions.
 */
type AdminSnapshot = { books: Book[]; loans: Loan[] };

export default function AdminDashboardPage({ onGo, user, onOpenLoan, section = "overview" }: { onGo: (view: View) => void; user: User; onOpenLoan?:(id:number)=>void; section?: "overview" | "proposals" | "incidents" }) {
  const [data, setData] = useState<AdminSnapshot>({ books: [], loans: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [queueTab,setQueueTab]=useState<"pending"|"overdue"|"active">("pending");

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

  useEffect(() => { if(section === "overview") void refresh(); }, [refresh, section]);

  const currentBooks = data.books.filter(book => book.archived_at === null);
  const availableBooks = currentBooks.filter(book => book.stock > 0);
  const pending = data.loans.filter(loan => loan.status === "pending");
  const active = data.loans.filter(loan => loan.status === "active");
  const overdue = active.filter(loan => loan.due_at !== null && loan.due_at < Date.now());
  const queue = (queueTab==="pending"?pending:queueTab==="overdue"?overdue:active).slice(0,10);

  const openBookRequest = () => {
    if(section !== "proposals") { onGo("admin-proposals"); return; }
    window.dispatchEvent(new Event("ls-admin-proposal-add"));
    document.getElementById("admin-proposals-heading")?.scrollIntoView({behavior:"smooth",block:"start"});
  };

  if(section === "proposals") return <AdminBookProposals />;
  if(section === "incidents") return <StaffIncidentDesk user={user} onCirculation={() => onGo("loans")} onOpenFines={()=>onGo("fines")}/>;

  return <section className="admin-dashboard ls-admin-home" aria-label="Dashboard Admin">
    <header className="ls-admin-home-heading"><div><h1>Beranda Admin</h1><p>{user.display_name} · Operasional perpustakaan</p></div><div><Button variant="outline" disabled={loading} onClick={()=>void refresh()}>{loading?"Memuat...":"Perbarui"}</Button><Button onClick={()=>onGo("loans")}><ScanLine/>Layanan peminjaman</Button></div></header>
    {error&&<p role="alert" className="ls-ops-error">{error}</p>}
    <section className="ls-admin-attention" aria-label="Pekerjaan yang perlu ditangani">
      <h2>Perlu ditangani</h2>
      <div>{[{title:"Pengajuan menunggu",value:pending.length,target:"pending"},{title:"Pengembalian terlambat",value:overdue.length,target:"overdue"},{title:"Pinjaman berjalan",value:active.length,target:"active"}].map(item=><button type="button" key={item.target} onClick={()=>setQueueTab(item.target as typeof queueTab)} aria-pressed={queueTab===item.target}><span>{item.title}</span><strong>{loading||error?"—":item.value}</strong><ArrowRight size={15}/></button>)}</div>
    </section>
    <div className="ls-admin-home-grid">
      <section className="ls-ops-surface">
        <header className="ls-admin-section-head"><h2>Antrean peminjaman</h2><Button size="sm" variant="ghost" onClick={()=>onGo("loans")}>Lihat semua</Button></header>
        <div className="ls-admin-filter-tabs" aria-label="Filter antrean">{([["pending","Menunggu"],["overdue","Terlambat"],["active","Dipinjam"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={queueTab===id} onClick={()=>setQueueTab(id)}>{label}</button>)}</div>
        <div className="ls-ops-scroll"><table className="ls-ops-table ls-admin-queue-table"><thead><tr><th>Transaksi / buku</th><th>Anggota</th><th>{queueTab==="pending"?"Durasi":"Jatuh tempo"}</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{loading?<tr><td colSpan={5}>Memuat antrean…</td></tr>:error?<tr><td colSpan={5}>Data belum tersedia.</td></tr>:queue.length===0?<tr><td colSpan={5}>Tidak ada transaksi untuk status ini.</td></tr>:queue.map(loan=><tr key={loan.id}><td><button className="ls-table-title" type="button" onClick={()=>onOpenLoan?onOpenLoan(loan.id):onGo("loans")}>{loan.title}</button><small>#{loan.id}{loan.copy_code?" · "+loan.copy_code:""}</small></td><td>{loan.borrower??"Anggota"}</td><td>{loan.status==="pending"?(loan.test_duration_minutes===2?"2 menit (uji lokal)":loan.duration_days+" hari"):localDate(loan.due_at)}</td><td><span className="ls-admin-status" data-status={loan.status==="pending"?"pending":queueTab==="overdue"?"late":"active"}>{loan.status==="pending"?"Menunggu":queueTab==="overdue"?"Terlambat":"Dipinjam"}</span></td><td><Button size="sm" variant="outline" onClick={()=>onOpenLoan?onOpenLoan(loan.id):onGo("loans")}>Buka</Button></td></tr>)}</tbody></table></div>
        <p className="ls-admin-table-foot">Hingga 10 transaksi dari daftar terbaru yang dimuat.</p>
      </section>
      <aside className="ls-ops-surface ls-admin-inventory"><header className="ls-admin-section-head"><h2>Koleksi & inventaris</h2></header><dl><div><dt>Judul aktif</dt><dd>{loading||error?"—":currentBooks.length}</dd></div><div><dt>Judul tersedia</dt><dd>{loading||error?"—":availableBooks.length}</dd></div><div><dt>Eksemplar tersedia</dt><dd>{loading||error?"—":currentBooks.reduce((sum,book)=>sum+book.stock,0)}</dd></div></dl>
        <div className="ls-admin-action-list">{([["catalog","Lihat koleksi"],["racks","Penempatan rak"],["labels","Cetak QR & label"],["fines","Verifikasi pembayaran"],["incidents","Kasus buku"]] as const).map(([target,label])=><button key={target} onClick={()=>onGo(target)} type="button">{label}<ArrowRight size={14}/></button>)}<button type="button" onClick={openBookRequest}>Ajukan buku baru<ArrowRight size={14}/></button></div>
      </aside>
    </div>
    <details className="ls-workflow-help"><summary>Panduan alur koleksi</summary><LibraryWorkflowGuide role="admin" onGo={onGo} onAddBook={openBookRequest}/></details>
  </section>;
}
