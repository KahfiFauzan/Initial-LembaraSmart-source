import { useEffect, useMemo, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import Code128Barcode from "./Code128Barcode";
import { api } from "../../shared/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { Printer, Search, Eye, ChevronLeft, ChevronRight } from "lucide-react";
import "./QrLabelsPage.css";

type CopyLabel = {
  id: number;
  book_id: number;
  copy_number: number;
  copy_code: string;
  title: string;
  author: string;
  isbn: string;
  rack_code: string | null;
  rack_name: string | null;
  rack_room: string | null;
  retired_at: number | null;
  borrowed: number;
};
type Format = "compact" | "medium";
const MAX_BATCH = 150;

function status(copy: CopyLabel) {
  return copy.retired_at ? "Ditarik dari koleksi" : copy.borrowed ? "Sedang dipinjam" : "Siap dipinjam";
}

export function PrintedLabel({ copy, includeLaserBarcode = false }: { copy: CopyLabel; includeLaserBarcode?: boolean }) {
  return (
    <div className={`ls-label-print-card${includeLaserBarcode ? " with-barcode" : ""}`}>
      <div className="ls-label-print-head">
        <span className="ls-label-brand">LEMBARA<strong>SMART</strong></span>
        <span>INVENTARIS BUKU</span>
      </div>
      <div className="ls-label-print-main">
        <QRCodeSVG value={copy.copy_code} level="M" marginSize={2} size={150} fgColor="#112D46" bgColor="#FFFFFF" />
        <div className="ls-label-print-info">
          <strong>{copy.title}</strong>
          <span>{copy.author}</span>
          <small>Eksemplar {String(copy.copy_number).padStart(2, "0")}</small>
          <small>Rak: {copy.rack_code || "Belum ditetapkan"}</small>
        </div>
      </div>
      {includeLaserBarcode && <div className="ls-label-print-barcode"><Code128Barcode value={copy.copy_code} /></div>}
      <div className="ls-label-print-code">{copy.copy_code}</div>
    </div>
  );
}

export default function QrLabelsPage() {
  const [copies, setCopies] = useState<CopyLabel[]>([]);
  const [bookId, setBookId] = useState("all");
  const [availability, setAvailability] = useState("active");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [checked,setChecked]=useState<number[]>([]);
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(1);
  const [previewOpen,setPreviewOpen]=useState(false);
  const [layout, setLayout] = useState<Format>("compact");
  const [includeLaserBarcode, setIncludeLaserBarcode] = useState(false);
  const [printing, setPrinting] = useState<CopyLabel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [printRoot] = useState(() => {
    const el = document.createElement("div");
    el.id = "ls-qr-print-root";
    return el;
  });

  useEffect(() => {
    document.body.appendChild(printRoot);
    return () => {
      document.body.classList.remove("ls-qr-printing");
      printRoot.remove();
    };
  }, [printRoot]);

  useEffect(() => {
    const done = () => {
      document.body.classList.remove("ls-qr-printing");
      setPrinting([]);
    };
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const result = await api<CopyLabel[]>("/api/book-copies?scope=all");
        if (!mounted) return;
        setCopies(result.data || []);
        setSelectedId((result.data || [])[0]?.id ?? null);
        setError("");
      } catch (cause) {
        if (mounted) setError(cause instanceof Error ? cause.message : "Tidak dapat memuat label QR.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const books = useMemo(() => {
    const entries = new Map<number, string>();
    for (const copy of copies) entries.set(copy.book_id, copy.title);
    return [...entries].sort((a, b) => a[1].localeCompare(b[1], "id-ID"));
  }, [copies]);

  const filtered = useMemo(() => copies.filter(copy =>
    (bookId === "all" || String(copy.book_id) === bookId) &&
    [copy.title,copy.author,copy.isbn,copy.copy_code,copy.rack_code??""].join(" ").toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID")) &&
    (availability === "all" ||
      (availability === "active" && !copy.retired_at) ||
      (availability === "ready" && !copy.retired_at && !copy.borrowed) ||
      (availability === "borrowed" && !copy.retired_at && !!copy.borrowed) ||
      (availability === "retired" && !!copy.retired_at))
  ), [copies, bookId, availability, query]);
  const active = filtered.find(copy => copy.id === selectedId) ?? null;
  const selected=filtered.filter(copy=>checked.includes(copy.id));
  const pageCount=Math.max(1,Math.ceil(filtered.length/20));
  const currentPage=Math.min(page,pageCount);
  const visible=filtered.slice((currentPage-1)*20,currentPage*20);
  const allPageChecked=visible.length>0&&visible.every(copy=>checked.includes(copy.id));
  function resetSelection(){setPage(1);setChecked([]);setSelectedId(null);}
  function toggle(id:number){setChecked(previous=>previous.includes(id)?previous.filter(x=>x!==id):previous.length<MAX_BATCH?[...previous,id]:previous);}
  function togglePage(){setChecked(previous=>allPageChecked?previous.filter(id=>!visible.some(copy=>copy.id===id)):[...new Set([...previous,...visible.map(copy=>copy.id)])].slice(0,MAX_BATCH));}
  function showPreview(id:number){setSelectedId(id);setPreviewOpen(true);}

  function startPrint(items: CopyLabel[]) {
    if (!items.length || items.length > MAX_BATCH) return;
    // Render the print-only labels synchronously BEFORE the print dialog opens.
    // This avoids blank print previews caused by asynchronous state updates.
    flushSync(() => setPrinting(items));
    document.body.classList.add("ls-qr-printing");
    window.print();
  }

  const ready = copies.filter(copy => !copy.retired_at && !copy.borrowed).length;
  const borrowed = copies.filter(copy => !copy.retired_at && !!copy.borrowed).length;

  return <section className="ls-ops" aria-labelledby="ls-qr-title">
    <header className="ls-ops-heading"><div><h1 id="ls-qr-title">QR & Label Buku</h1><p>Cari eksemplar, pilih label, lalu cetak untuk ditempel pada buku fisik.</p></div><Button disabled={!selected.length||loading} onClick={()=>startPrint(selected)}><Printer/>Cetak terpilih ({selected.length})</Button></header>
    <div className="ls-ops-summary"><span><b>{loading?"—":copies.length}</b> eksemplar</span><span><b>{loading?"—":ready}</b> tersedia</span><span><b>{loading?"—":borrowed}</b> dipinjam</span></div>
    {error&&<p role="alert" className="ls-ops-error">{error}</p>}
    <div className="ls-print-workspace"><div className="ls-ops-surface">
      <div className="ls-ops-toolbar">
        <label className="ls-ops-search"><span className="sr-only">Cari eksemplar</span><Search size={16}/><Input type="search" placeholder="Cari judul, ISBN, kode LSB atau rak" value={query} onChange={event=>{setQuery(event.target.value);resetSelection();}}/></label>
        <label><span className="sr-only">Judul buku</span><select value={bookId} onChange={event=>{setBookId(event.target.value);resetSelection();}}><option value="all">Semua judul</option>{books.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>
        <label><span className="sr-only">Status eksemplar</span><select value={availability} onChange={event=>{setAvailability(event.target.value);resetSelection();}}><option value="active">Aktif</option><option value="ready">Tersedia</option><option value="borrowed">Dipinjam</option><option value="retired">Ditarik</option><option value="all">Semua status</option></select></label>
      </div>
      <div className="ls-ops-scroll">
        <table className="ls-ops-table"><thead><tr><th scope="col"><input type="checkbox" aria-label="Pilih semua eksemplar di halaman ini" checked={allPageChecked} disabled={!visible.length} onChange={togglePage}/></th><th scope="col">Judul / penulis</th><th scope="col">Kode eksemplar</th><th scope="col">Rak</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
        <tbody>{loading?<tr><td colSpan={6}>Memuat eksemplar...</td></tr>:!visible.length?<tr><td colSpan={6}>{error?"Data gagal dimuat. Muat ulang halaman untuk mencoba lagi.":"Tidak ada eksemplar sesuai filter."}</td></tr>:visible.map(copy=><tr key={copy.id} data-selected={checked.includes(copy.id)||undefined}>
          <td><input type="checkbox" aria-label={"Pilih "+copy.copy_code} checked={checked.includes(copy.id)} disabled={!checked.includes(copy.id)&&checked.length>=MAX_BATCH} onChange={()=>toggle(copy.id)}/></td>
          <td><strong>{copy.title}</strong><small>{copy.author}</small></td><td><code>{copy.copy_code}</code></td><td>{copy.rack_code??"Belum diatur"}</td>
          <td><Badge variant={copy.retired_at?"destructive":"outline"}>{status(copy)}</Badge></td><td><Button size="sm" variant="outline" onClick={()=>showPreview(copy.id)}><Eye/>Pratinjau</Button></td>
        </tr>)}</tbody></table>
      </div>
      <div className="ls-ops-pagination"><span>{filtered.length} hasil · {selected.length}/{MAX_BATCH} dipilih</span><div><Button size="icon" variant="outline" aria-label="Halaman sebelumnya" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}><ChevronLeft/></Button><span>{currentPage} / {pageCount}</span><Button size="icon" variant="outline" aria-label="Halaman berikutnya" disabled={currentPage>=pageCount} onClick={()=>setPage(currentPage+1)}><ChevronRight/></Button></div></div>
    </div>
    <aside className="ls-ops-surface ls-print-settings"><div className="ls-ops-inner-heading"><h2>Pengaturan cetak</h2><p>Atur format label sebelum mencetak.</p></div>      <div className="ls-ops-options">
        <label>Ukuran label <select value={layout} onChange={event=>setLayout(event.target.value as Format)}><option value="compact">62 × 46 mm</option><option value="medium">92 × 64 mm</option></select></label>
        <label className="ls-ops-check"><input type="checkbox" checked={includeLaserBarcode} onChange={event=>setIncludeLaserBarcode(event.target.checked)}/>Sertakan barcode garis (scanner 1D)</label>
        <Button size="sm" variant="ghost" disabled={!selected.length} onClick={()=>setChecked([])}>Kosongkan pilihan</Button>
      </div>
<div className="ls-print-selected"><span>Label terpilih</span><strong>{selected.length}</strong><Button disabled={!selected.length||loading} onClick={()=>startPrint(selected)}><Printer/>Cetak label</Button></div></aside></div>
    <p className="ls-ops-hint">Maksimal 150 label per cetak, dari 1.000 eksemplar yang dimuat. Kode LSB adalah identitas buku fisik; peminjaman diproses menggunakan QR akun anggota.</p>
    <Dialog open={previewOpen&&!!active} onOpenChange={setPreviewOpen}><DialogContent className="ls-ops-dialog">
      <DialogTitle>Pratinjau label</DialogTitle><DialogDescription>{active?.copy_code} · {layout==="compact"?"62 × 46 mm":"92 × 64 mm"}</DialogDescription>
      {active&&<div className={"ls-ops-label-preview "+(layout==="medium"?"is-medium":"")}><PrintedLabel copy={active} includeLaserBarcode={includeLaserBarcode}/></div>}
      <div className="ls-ops-dialog-actions"><Button variant="outline" onClick={()=>setPreviewOpen(false)}>Tutup</Button><Button disabled={!active} onClick={()=>{if(active)startPrint([active]);}}><Printer/>Cetak label ini</Button></div>
    </DialogContent></Dialog>
    {createPortal(
        <div className={"ls-label-print-grid format-" + layout} aria-hidden="true">
          {printing.map(copy => <PrintedLabel key={copy.id} copy={copy} includeLaserBarcode={includeLaserBarcode}/>)}
        </div>, printRoot)}
  </section>;
}
