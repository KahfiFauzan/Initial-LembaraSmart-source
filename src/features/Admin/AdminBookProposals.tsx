import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import {api,jsonRequest} from "../../shared/api";
import type {Book,BookForm} from "../../shared/types";
import {CATEGORIES} from "../../shared/types";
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
    const onNewBook=()=>{setMode("add");setBookId(null);setForm(empty);setError("");setMessage("");};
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
      setMode("add");setBookId(null);setForm(empty);
      await load();
    }catch(reason){setError(reason instanceof Error?reason.message:"Gagal mengajukan buku.");}
    finally{setBusy(false);}
  }
  const open=requests.filter(request=>request.status==="pending");
  return <section className="admin-proposals" aria-labelledby="admin-proposals-heading">
    <header className="admin-proposals-heading">
      <div><span>PERMINTAAN PERUBAHAN</span><h2 id="admin-proposals-heading">Pengajuan data buku</h2>
        <p>Admin mengajukan judul atau perubahan buku di sini, bukan lewat Rak Fisik. Setelah Owner menyetujui, buku tampil di katalog. Lalu pilih lokasi setiap eksemplar di Rak Fisik. Laporan kerusakan diajukan lewat Sirkulasi.</p></div>
      <button type="button" onClick={()=>void load()} disabled={loading}>Perbarui</button>
    </header>
    {error&&<p role="alert" className="admin-proposals-error">{error}</p>}
    {message&&<p role="status" className="admin-proposals-success">{message}</p>}
    <div className="admin-proposals-columns">
      <div className="admin-proposals-card">
        <div className="admin-proposals-tabs" role="group" aria-label="Jenis pengajuan buku">
          <button type="button" aria-pressed={mode==="add"} onClick={()=>{setMode("add");setBookId(null);setForm(empty);}}>Buku baru</button>
          <button type="button" aria-pressed={mode==="edit"} onClick={()=>{setMode("edit");setBookId(null);setForm(empty);}}>Edit buku</button>
        </div>
        <form onSubmit={event=>void submit(event)} className="admin-proposals-form">
          {mode==="edit"&&<label className="admin-proposals-full">Pilih buku dari katalog
            <select required value={bookId??""} onChange={e=>chooseEdit(Number(e.target.value))}>
              <option value="">Pilih judul yang ingin diperbarui</option>
              {books.filter(book=>!book.archived_at).map(book=>
                <option value={book.id} key={book.id}>{book.title} — {book.isbn}</option>)}
            </select>
          </label>}
          <label>Judul<input required maxLength={200} value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))}/></label>
          <label>Penulis<input required maxLength={150} value={form.author} onChange={e=>setForm(v=>({...v,author:e.target.value}))}/></label>
          <label>ISBN-10 atau ISBN-13<input required value={form.isbn} onChange={e=>setForm(v=>({...v,isbn:e.target.value}))}/></label>
          <label>Kategori<select value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value}))}>
            {CATEGORIES.filter(x=>x!=="Semua").map(x=><option key={x} value={x}>{x}</option>)}
          </select></label>
          <label>Stok tersedia<input type="number" min={0} max={10000} step={1} required value={form.stock}
            onChange={e=>setForm(v=>({...v,stock:Number(e.target.value)}))}/></label>
          <label>Halaman (opsional)<input type="number" min={1} max={10000} step={1}
            value={form.page_count??""} onChange={e=>setForm(v=>({...v,page_count:e.target.value===""?null:Number(e.target.value)}))}/></label>
          <label className="admin-proposals-full">Harga penggantian buku (Rp, opsional)
            <input type="number" min={1000} max={100000000} step={1} value={form.replacement_price_idr??""}
              onChange={e=>setForm(v=>({...v,replacement_price_idr:e.target.value===""?null:Number(e.target.value)}))}/>
          </label>
          <label className="admin-proposals-full">Sinopsis (opsional)
            <textarea rows={3} maxLength={3000} value={form.synopsis}
              onChange={e=>setForm(v=>({...v,synopsis:e.target.value}))}/>
          </label>
          <div className="admin-proposals-full admin-proposals-footer">
            <small>Setelah diajukan, perubahan tidak langsung memengaruhi stok, judul, atau tagihan.
              Sampul foto tetap diunggah Owner setelah persetujuan.</small>
            <button type="submit" disabled={busy||loading||(mode==="edit"&&!bookId)}>
              {busy?"Mengirim...":mode==="add"?"Ajukan buku baru":"Ajukan perubahan"}
            </button>
          </div>
        </form>
      </div>
      <aside className="admin-proposals-card">
        <h3>Riwayat pengajuan</h3>
        <p className="admin-proposals-note">{open.length} pengajuan masih menunggu Owner</p>
        {loading?<p className="admin-proposals-note">Memuat...</p>:
        !requests.length?<p className="admin-proposals-note">Belum ada pengajuan.</p>:
          <div className="admin-proposals-list">
            {requests.slice(0,14).map(row=><div className="admin-proposals-item" key={row.id}>
              <div><strong>{row.kind==="damage"?"Laporan kerusakan":row.kind==="add"?"Buku baru":"Perubahan buku"}</strong>
                <span className={"admin-proposals-state "+row.status}>
                  {row.status==="pending"?"Menunggu":row.status==="approved"?"Disetujui":"Ditolak"}
                </span></div>
              <p>{row.kind==="damage"?(row.existing_title??"Pinjaman #"+row.loan_id):
                row.kind==="edit"?(row.existing_title??"Buku #"+row.book_id):
                (row.payload as BookForm).title}</p>
              <small>{stamp(row.created_at)}</small>
              {row.review_note&&<small>Catatan Owner: {row.review_note}</small>}
            </div>)}
          </div>}
      </aside>
    </div>
  </section>;
}
