import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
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

export default function AdminDashboardPage({ onGo, user, section = "overview" }: { onGo: (view: View) => void; user: User; section?: "overview" | "proposals" | "incidents" }) {
  const [data, setData] = useState<AdminSnapshot>({ books: [], loans: [] });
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

  useEffect(() => { if(section === "overview") void refresh(); }, [refresh, section]);

  const currentBooks = data.books.filter(book => book.archived_at === null);
  const availableBooks = currentBooks.filter(book => book.stock > 0);
  const pending = data.loans.filter(loan => loan.status === "pending");
  const active = data.loans.filter(loan => loan.status === "active");
  const overdue = active.filter(loan => loan.due_at !== null && loan.due_at < Date.now());
  const queue = [...pending, ...overdue.filter(loan => !pending.some(item => item.id === loan.id))].slice(0, 7);

  const openBookRequest = () => {
    if(section !== "proposals") { onGo("admin-proposals"); return; }
    window.dispatchEvent(new Event("ls-admin-proposal-add"));
    document.getElementById("admin-proposals-heading")?.scrollIntoView({behavior:"smooth",block:"start"});
  };

  if(section === "proposals") return <section className="ls-workspace-panel">
    <h1>Pengajuan buku</h1><p>Ajukan buku baru atau perubahan koleksi. Owner memeriksa sebelum data induk berubah.</p>
    <AdminBookProposals />
  </section>;
  if(section === "incidents") return <section className="ls-workspace-panel">
    <h1>Kasus buku</h1><p>Periksa keterlambatan, kerusakan, kehilangan dan penyelesaiannya.</p>
    <StaffIncidentDesk user={user} onCirculation={() => onGo("loans")} />
  </section>;

  return (
    <section className="admin-dashboard" aria-label="Dashboard Admin">
      <header className="admin-dashboard-header">
        <div><h1>Dashboard Admin</h1><p>Halo, {user.display_name}. Periksa pekerjaan perpustakaan hari ini.</p></div>
        <Button type="button" variant="outline" onClick={() => void refresh()} disabled={loading}>{loading ? "Memuat..." : "Perbarui data"}</Button>
      </header>
      {error && <p role="alert" className="admin-dashboard-error">{error}</p>}
      <Card className="ls-dashboard-summary" aria-label="Ringkasan peminjaman">
        {[
          ["Pengajuan menunggu",pending.length],["Pinjaman aktif",active.length],
          ["Terlambat",overdue.length],["Judul tersedia",availableBooks.length]
        ].map(([label,value])=><div key={label}><small>{label}</small><strong>{loading?"—":value}</strong></div>)}
      </Card>
      <div className="ls-dashboard-quick">
        <Button onClick={() => onGo("loans")}>Buka layanan peminjaman</Button>
        <Button variant="outline" onClick={openBookRequest}>Usulkan buku</Button>
        <Button variant="outline" onClick={() => onGo("fines")}>Verifikasi pembayaran</Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>Antrean layanan</CardTitle><p className="m-0 text-sm text-muted-foreground">Pengajuan dan pinjaman yang lewat jatuh tempo.</p></CardHeader>
          <CardContent>
            {loading ? <p className="text-sm text-muted-foreground">Memuat antrean...</p> : error ? <p className="text-sm">Data belum tersedia. Perbarui untuk mencoba lagi.</p> : queue.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada antrean yang perlu ditindaklanjuti.</p> : <div className="divide-y divide-border">
              {queue.map(loan => <div key={loan.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0"><strong className="block truncate text-sm">{loan.title}</strong><small className="text-muted-foreground">#{loan.id} · {loan.borrower ?? "Anggota"}</small></div>
                <Badge variant={loan.status === "pending" ? "secondary" : "destructive"}>{loan.status === "pending" ? "Menunggu" : "Terlambat"}</Badge>
              </div>)}
            </div>}
            <Button variant="outline" className="mt-4" onClick={() => onGo("loans")}>Lihat seluruh antrean</Button>
          </CardContent>
        </Card>
        <Card><CardHeader><CardTitle>Inventaris & kasus</CardTitle></CardHeader><CardContent className="grid gap-2">
          <p className="m-0 mb-2 text-sm text-muted-foreground">{loading?"—":currentBooks.length} judul aktif dalam katalog.</p>
          <Button variant="outline" className="justify-start" onClick={()=>onGo("catalog")}>Lihat koleksi</Button>
          <Button variant="outline" className="justify-start" onClick={()=>onGo("racks")}>Rak fisik & eksemplar</Button>
          <Button variant="outline" className="justify-start" onClick={()=>onGo("labels")}>Cetak QR & label</Button>
          <Button variant="outline" className="justify-start" onClick={()=>onGo("incidents")}>Kelola kasus buku</Button>
        </CardContent></Card>
      </div>
      <details className="ls-workflow-help"><summary>Panduan alur koleksi</summary><LibraryWorkflowGuide role="admin" onGo={onGo} onAddBook={openBookRequest} /></details>
    </section>
  );
}
