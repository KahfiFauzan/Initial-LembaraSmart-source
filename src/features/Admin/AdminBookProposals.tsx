import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import {api,jsonRequest} from "../../shared/api";
import type {Book,BookForm} from "../../shared/types";
import {CATEGORIES} from "../../shared/types";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import "./AdminBookProposals.css";

type RequestRow={
  id:number;kind:"add"|"edit"|"damage";book_id:number|null;loan_id:number|null;
  status:"pending"|"approved"|"rejected";created_at:number;review_note:string;
  payload:BookForm|{notes:string};existing_title:string|null;
};
const empty:BookForm={
  title:"",author:"",isbn:"",category:"Teknologi",stock:1,
  synopsis:"",page_count:null,replacement_price_idr:null
};
const stamp=(ms:number)=>new Intl.DateTimeFormat("id-ID",{
  timeZone:"Asia/Jakarta",dateStyle:"medium",timeStyle:"short"
}).format(new Date(ms));

export default function AdminBookProposals() {
  const [books,setBooks]=useState<Book[]>([]);
  const [formOpen,setFormOpen]=useState(false);
  const [statusFilter,setStatusFilter]=useState<"all"|RequestRow["status"]>("all");
  const [query,setQuery]=useState("");
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const [requests,setRequests]=useState<RequestRow[]>([]);
  const [mode,setMode]=useState<"add"|"edit">("add");
  const [bookId,setBookId]=useState<number|null>(null);
  const [form,setForm]=useState<BookForm>(empty);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const [catalog,proposals]=await Promise.all([
        api<Book[]>("/api/admin/books"),
        api<RequestRow[]>("/api/book-proposals")
      ]);
      setBooks(catalog.data??[]);
      setRequests(proposals.data??[]);
    }catch(reason){setError(reason instanceof Error?reason.message:"Pengajuan buku tidak dapat dimuat.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  // Dashboard quick action always opens the correct new-book form, not edit.
  useEffect(()=>{
    const onNewBook=()=>{setMode("add");setBookId(null);setForm(empty);setError("");setMessage("");setFormOpen(true);};
    window.addEventListener("ls-admin-proposal-add",onNewBook);
    return ()=>window.removeEventListener("ls-admin-proposal-add",onNewBook);
  },[]);

  function chooseEdit(id:number) {
    const book=books.find(item=>item.id===id);
    if(!book)return;
    setBookId(id);setMode("edit");setForm({
      title:book.title,author:book.author,isbn:book.isbn,category:book.category,
      stock:book.stock,synopsis:book.synopsis,page_count:book.page_count,
      replacement_price_idr:book.replacement_price_idr
    });
    setMessage("");setError("");
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    if(mode==="edit"&&!bookId){setError("Pilih buku yang ingin diubah.");return;}
    setBusy(true);setError("");setMessage("");
    try{
      const result=await api("/api/book-proposals",jsonRequest("POST",{
        kind:mode,book_id:mode==="edit"?bookId:undefined,book:form
      }));
      setMessage(result.message??"Pengajuan sudah masuk dan menunggu Owner.");
      setMode("add");setBookId(null);setForm(empty);setFormOpen(false);
      await load();
    }catch(reason){setError(reason instanceof Error?reason.message:"Gagal mengajukan buku.");}
    finally{setBusy(false);}
  }
  const open=requests.filter(request=>request.status==="pending");
  const titleOf=(row:RequestRow)=>row.kind==="damage"?(row.existing_title??"Pinjaman #"+row.loan_id):row.kind==="edit"?(row.existing_title??(row.payload as BookForm).title):(row.payload as BookForm).title;
  const typeOf=(row:RequestRow)=>row.kind==="damage"?"Laporan kerusakan":row.kind==="add"?"Buku baru":"Perubahan buku";
  const statusOf=(row:RequestRow)=>row.status==="pending"?"Menunggu":row.status==="approved"?"Disetujui":"Ditolak";
  const filtered=requests.filter(row=>(statusFilter==="all"||row.status===statusFilter)&&[titleOf(row),typeOf(row),String(row.id)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const selected=requests.find(row=>row.id===selectedId);
  function start(kind:"add"|"edit"){setMode(kind);setBookId(null);setForm(empty);setError("");setMessage("");setFormOpen(true);}
  return <section className="ls-ops" aria-labelledby="admin-proposals-heading">
    <header className="ls-ops-heading"><div><h1 id="admin-proposals-heading">Pengajuan Buku</h1><p>Usulkan judul baru atau perubahan koleksi kepada Owner.</p></div><div className="ls-ops-actions"><Button variant="outline" disabled={busy} onClick={()=>start("edit")}>Ajukan perubahan</Button><Button disabled={busy} onClick={()=>start("add")}>+ Ajukan buku baru</Button></div></header>
    {error&&!formOpen&&<p role="alert" className="ls-ops-error">{error}</p>}{message&&<p role="status" className="ls-ops-success">{message}</p>}
    <nav className="ls-ops-tabs" aria-label="Status pengajuan">{(["all","pending","approved","rejected"] as const).map(value=><Button key={value} variant={statusFilter===value?"secondary":"ghost"} aria-pressed={statusFilter===value} onClick={()=>setStatusFilter(value)}>{value==="all"?"Semua":value==="pending"?"Menunggu ("+(loading?"—":open.length)+")":value==="approved"?"Disetujui":"Ditolak"}</Button>)}</nav>
    <div className="ls-ops-surface"><div className="ls-ops-toolbar"><Input type="search" placeholder="Cari judul atau nomor pengajuan" aria-label="Cari pengajuan" value={query} onChange={e=>setQuery(e.target.value)}/><Button variant="outline" disabled={loading||busy} onClick={()=>void load()}>{loading?"Memuat...":"Perbarui"}</Button></div>
     <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Nomor</th><th>Judul / jenis</th><th>Tanggal</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
     {loading?<tr><td colSpan={5}>Memuat pengajuan...</td></tr>:filtered.length===0?<tr><td colSpan={5}>{error?"Data belum dapat dimuat.":"Belum ada pengajuan sesuai filter."}</td></tr>:filtered.map(row=><tr key={row.id}><td><code>#{row.id}</code></td><td><strong>{titleOf(row)}</strong><small>{typeOf(row)}</small></td><td>{stamp(row.created_at)}</td><td><Badge variant={row.status==="rejected"?"destructive":"outline"}>{statusOf(row)}</Badge></td><td><Button size="sm" variant="outline" onClick={()=>setSelectedId(row.id)}>Detail</Button></td></tr>)}
     </tbody></table></div><div className="ls-ops-pagination"><span>{filtered.length} dari {requests.length} pengajuan</span></div></div>
    <p className="ls-ops-hint">Pengajuan kerusakan dibuat melalui Layanan Peminjaman. Setelah judul disetujui, tempatkan eksemplar melalui Rak Fisik.</p>
    <Dialog open={formOpen} onOpenChange={value=>{if(!busy&&!value)setFormOpen(false);}}><DialogContent className="ls-ops-dialog ls-ops-wide-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogTitle>{mode==="add"?"Ajukan buku baru":"Ajukan perubahan buku"}</DialogTitle><DialogDescription>Owner akan meninjau informasi sebelum menyetujui.</DialogDescription>
      {error&&<p className="ls-ops-error" role="alert">{error}</p>}
        <form onSubmit={event=>void submit(event)} className="admin-proposals-form">
          {mode==="edit"&&<label className="admin-proposals-full">Pilih buku dari katalog
            <select required value={bookId??""} onChange={e=>chooseEdit(Number(e.target.value))}>
              <option value="">Pilih judul yang ingin diperbarui</option>
              {books.filter(book=>!book.archived_at).map(book=>
                <option value={book.id} key={book.id}>{book.title} — {book.isbn}</option>)}
            </select>
          </label>}
          <label>Judul<Input required maxLength={200} value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))}/></label>
          <label>Penulis<Input required maxLength={150} value={form.author} onChange={e=>setForm(v=>({...v,author:e.target.value}))}/></label>
          <label>ISBN-10 atau ISBN-13<Input required value={form.isbn} onChange={e=>setForm(v=>({...v,isbn:e.target.value}))}/></label>
          <label>Kategori<select value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value}))}>
            {CATEGORIES.filter(x=>x!=="Semua").map(x=><option key={x} value={x}>{x}</option>)}
          </select></label>
          <label>Jumlah eksemplar (stok tersedia)<Input type="number" min={0} max={10000} step={1} required value={form.stock}
            onChange={e=>setForm(v=>({...v,stock:Number(e.target.value)}))}/></label>
          <label>Halaman (opsional)<Input type="number" min={1} max={10000} step={1}
            value={form.page_count??""} onChange={e=>setForm(v=>({...v,page_count:e.target.value===""?null:Number(e.target.value)}))}/></label>
          <label className="admin-proposals-full">Harga penggantian buku (Rp, opsional)
            <Input type="number" min={1000} max={100000000} step={1} value={form.replacement_price_idr??""}
              onChange={e=>setForm(v=>({...v,replacement_price_idr:e.target.value===""?null:Number(e.target.value)}))}/>
          </label>
          <label className="admin-proposals-full">Sinopsis (opsional)
            <textarea rows={3} maxLength={3000} value={form.synopsis}
              onChange={e=>setForm(v=>({...v,synopsis:e.target.value}))}/>
          </label>
          <div className="admin-proposals-full admin-proposals-footer">
            <small>Perubahan berlaku setelah Owner menyetujui. Foto sampul diunggah oleh Owner.</small><Button type="button" variant="outline" disabled={busy} onClick={()=>setFormOpen(false)}>Batal</Button>
            <Button type="submit" disabled={busy||loading||(mode==="edit"&&!bookId)}>
              {busy?"Mengirim...":mode==="add"?"Ajukan buku baru":"Ajukan perubahan"}
            </Button>
          </div>
        </form>
    </DialogContent></Dialog>
    <Dialog open={!!selected} onOpenChange={value=>{if(!value)setSelectedId(null);}}><DialogContent className="ls-ops-dialog">
     <DialogTitle>{selected?"Pengajuan #"+selected.id:"Detail pengajuan"}</DialogTitle><DialogDescription>{selected?typeOf(selected)+" · "+statusOf(selected):"Rincian"}</DialogDescription>
     {selected&&<><h3 className="ls-ops-detail-title">{titleOf(selected)}</h3><p className="ls-ops-hint">{stamp(selected.created_at)}</p>{selected.kind==="damage"?<div className="ls-ops-detail-note"><strong>Pinjaman #{selected.loan_id}</strong><p>{(selected.payload as {notes:string}).notes}</p></div>:<dl className="ls-ops-facts">{Object.entries({Judul:(selected.payload as BookForm).title,Penulis:(selected.payload as BookForm).author,ISBN:(selected.payload as BookForm).isbn,Kategori:(selected.payload as BookForm).category,Stok:(selected.payload as BookForm).stock,Halaman:(selected.payload as BookForm).page_count,"Harga penggantian":(selected.payload as BookForm).replacement_price_idr===null?"—":"Rp "+(selected.payload as BookForm).replacement_price_idr?.toLocaleString("id-ID"),Sinopsis:(selected.payload as BookForm).synopsis}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value??"—"}</dd></div>)}</dl>}
     <div className="ls-ops-detail-note"><strong>Catatan Owner</strong><p>{selected.review_note||"Belum ada catatan."}</p></div></>}
     <div className="ls-ops-dialog-actions"><Button variant="outline" onClick={()=>setSelectedId(null)}>Tutup</Button></div>
    </DialogContent></Dialog>
  </section>;
}
