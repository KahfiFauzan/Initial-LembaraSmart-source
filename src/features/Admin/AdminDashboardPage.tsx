import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { localDate } from "../PeminjamanBuku/memberTypes";
import {ArrowRight,ScanLine,Search,ChevronRight,RefreshCw} from "lucide-react";
import PageHeader from "../../components/layout/PageHeader";
import BookCover from "../../components/books/BookCover";
import {Input} from "../../components/ui/input";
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
  const [query,setQuery]=useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [books, loans] = await Promise.all([
        api<Book[]>("/api/admin/books"),
        api<Loan[]>("/api/loans?scope=all"),
      ]);
      if(!Array.isArray(books.data)||!Array.isArray(loans.data))throw Error("Respons inventaris atau pinjaman tidak lengkap.");
      setData({ books: books.data, loans: loans.data });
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
  const matching = (queueTab==="pending"?pending:queueTab==="overdue"?overdue:active).filter(loan=>[loan.title,loan.borrower,loan.copy_code,loan.id].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const queue=matching.slice(0,10);

  const openBookRequest = () => {
    if(section !== "proposals") { onGo("admin-proposals"); return; }
    window.dispatchEvent(new Event("ls-admin-proposal-add"));
    document.getElementById("admin-proposals-heading")?.scrollIntoView({behavior:"smooth",block:"start"});
  };

  if(section === "proposals") return <AdminBookProposals />;
  if(section === "incidents") return <StaffIncidentDesk user={user} onCirculation={() => onGo("loans")} onOpenFines={()=>onGo("fines")}/>;

  return <section className="admin-dashboard ls-admin-home" aria-label="Dashboard Admin">
   <PageHeader title="Dashboard Admin" description="Antrean layanan perpustakaan" actions={<><Button variant="outline" disabled={loading} onClick={()=>void refresh()} aria-label="Perbarui dashboard"><RefreshCw/>{loading?"Memuat...":"Perbarui"}</Button><Button onClick={()=>onGo("loans")}><ScanLine/>Layanan peminjaman</Button></>}/>
   {error&&<p role="alert" className="ls-ops-error">{error}</p>}
   <div className="ls-admin-home-grid">
    <section className="ls-admin-queue-panel">
      <div className="ls-admin-section-head"><h2>Antrean peminjaman</h2><button type="button" className="ls-admin-text-action" onClick={()=>onGo("loans")}>Lihat semua <ChevronRight size={15}/></button></div>
      <div className="ls-ops-surface">
       <div className="ls-admin-queue-filters" aria-label="Filter antrean">{([["pending","Menunggu",pending.length],["overdue","Terlambat",overdue.length],["active","Dipinjam",active.length]] as const).map(([id,label,count])=><button type="button" key={id} aria-pressed={queueTab===id} onClick={()=>setQueueTab(id)}>{label}<span>{loading||error?"—":count}</span></button>)}</div>
       <div className="ls-admin-queue-search"><label><Search size={16} aria-hidden="true"/><Input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cari buku, anggota, atau kode" aria-label="Cari antrean"/></label>{query&&<Button size="sm" variant="ghost" onClick={()=>setQuery("")}>Reset</Button>}</div>
       <div className="ls-ops-scroll"><table className="ls-ops-table ls-admin-queue-table"><thead><tr><th scope="col">Buku / transaksi</th><th scope="col">Anggota</th><th scope="col">{queueTab==="pending"?"Durasi":"Jatuh tempo"}</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead><tbody>{loading?<tr><td colSpan={5}>Memuat antrean…</td></tr>:error?<tr><td colSpan={5}>Data belum tersedia.</td></tr>:queue.length===0?<tr><td colSpan={5} className="ls-admin-empty">Tidak ada transaksi sesuai filter.</td></tr>:queue.map(loan=><tr key={loan.id}>
        <td><div className="ls-admin-queue-book"><div className="ls-admin-queue-cover"><BookCover book={loan} compact/></div><div><button className="ls-table-title" type="button" onClick={()=>onOpenLoan?onOpenLoan(loan.id):onGo("loans")}>{loan.title}</button><small>#{loan.id}{loan.copy_code?" · "+loan.copy_code:""}</small><small className="ls-admin-queue-mobile">{loan.borrower??"Anggota"} · {loan.status==="pending"?loan.test_duration_minutes===2?"2 menit (uji lokal)":loan.duration_days+" hari":localDate(loan.due_at)}</small></div></div></td>
        <td>{loan.borrower??"Anggota"}</td><td>{loan.status==="pending"?(loan.test_duration_minutes===2?"2 menit (uji lokal)":loan.duration_days+" hari"):localDate(loan.due_at)}</td><td><span className="ls-admin-status" data-status={loan.status==="pending"?"pending":queueTab==="overdue"?"late":"active"}><i aria-hidden="true"/>{loan.status==="pending"?"Menunggu":queueTab==="overdue"?"Terlambat":"Dipinjam"}</span></td>
        <td><Button size="sm" variant="ghost" aria-label={"Buka transaksi "+loan.id} onClick={()=>onOpenLoan?onOpenLoan(loan.id):onGo("loans")}><ChevronRight/></Button></td>
       </tr>)}</tbody></table></div>
       <footer className="ls-admin-table-foot">{loading||error?"Antrean belum tersedia":queue.length+" dari "+matching.length+" transaksi pada daftar yang dimuat"}<button type="button" onClick={()=>onGo("loans")}>Buka layanan</button></footer>
      </div>
    </section>
    <aside className="ls-admin-inventory"><div className="ls-admin-section-head"><h2>Koleksi & inventaris</h2></div>
      <dl><div><dt>Judul aktif</dt><dd>{loading||error?"—":currentBooks.length}</dd></div><div><dt>Judul tersedia</dt><dd>{loading||error?"—":availableBooks.length}</dd></div><div><dt>Eksemplar tersedia</dt><dd>{loading||error?"—":currentBooks.reduce((sum,book)=>sum+book.stock,0)}</dd></div></dl>
      <div className="ls-admin-action-list">{([["catalog","Lihat koleksi"],["racks","Penempatan rak"],["labels","Cetak QR & label"],["fines","Verifikasi pembayaran"],["incidents","Kasus buku"]] as const).map(([target,label])=><button key={target} onClick={()=>onGo(target)} type="button">{label}<ArrowRight size={14}/></button>)}<button type="button" onClick={openBookRequest}>Ajukan buku baru<ArrowRight size={14}/></button></div>
    </aside>
   </div>
   <details className="ls-workflow-help"><summary>Panduan alur koleksi</summary><LibraryWorkflowGuide role="admin" onGo={onGo} onAddBook={openBookRequest}/></details>
  </section>;
}
