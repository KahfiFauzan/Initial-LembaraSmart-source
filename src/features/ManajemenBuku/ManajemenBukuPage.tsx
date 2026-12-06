import {useEffect,useId,useRef,useState} from "react";
import type {ChangeEvent,Dispatch,FormEvent,SetStateAction} from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import BookCover from "../../components/books/BookCover";
import {ArrowLeft,MoreHorizontal,Plus,Search,Archive,ImagePlus,Pencil} from "lucide-react";
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger,DropdownMenuSeparator} from "../../components/ui/dropdown-menu";
import type {Book,BookForm} from "../../shared/types";
import {CATEGORIES} from "../../shared/types";
import {validateFile} from "../../shared/file";
import "./ManajemenBukuPage.css";

type Props={adminBooks:Book[];busy:boolean;uploadingId:number|null;
 formOpen:boolean;setFormOpen:Dispatch<SetStateAction<boolean>>; editId:number|null;
 bookForm:BookForm;setBookForm:Dispatch<SetStateAction<BookForm>>;
 newCover:File|null;setNewCover:Dispatch<SetStateAction<File|null>>;
 preview:string;setError:(value:string)=>void;
 startAdd:()=>void; startEdit:(book:Book)=>void;
 saveBook:(event:FormEvent<HTMLFormElement>)=>Promise<void>;
 changeArchive:(book:Book)=>Promise<void>;
 changeExistingCover:(id:number,event:ChangeEvent<HTMLInputElement>)=>Promise<void>;
 onOpenRacks:()=>void;
};
export default function ManajemenBukuPage({adminBooks,busy,uploadingId,formOpen,setFormOpen,editId,bookForm,setBookForm,newCover,setNewCover,preview,setError,startAdd,startEdit,saveBook,changeArchive,changeExistingCover,onOpenRacks}:Props){
 const coverInputId=useId();
 const editingBook=adminBooks.find(book=>book.id===editId);
 const coverSrc=preview||editingBook?.cover_url||"";
 const [query,setQuery]=useState("");
 const [statusFilter,setStatusFilter]=useState<"all"|"active"|"archived"|"missing">("all");
 const uploadInputs=useRef(new Map<number,HTMLInputElement>());
 const [order,setOrder]=useState<"newest"|"title"|"stock">("newest");
 const [page,setPage]=useState(1);
 const pageSize=12;
 const missingCover=(book:Book)=>!book.cover_url?.trim();
 const counts={all:adminBooks.length,active:adminBooks.filter(book=>!book.archived_at).length,archived:adminBooks.filter(book=>!!book.archived_at).length,missing:adminBooks.filter(missingCover).length};
 const visibleBooks=adminBooks.filter(book=>(statusFilter==="all"||(statusFilter==="active"?!book.archived_at:statusFilter==="archived"?!!book.archived_at:missingCover(book)))&&[book.title,book.author,book.isbn,book.category].join(" ").toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>order==="title"?a.title.localeCompare(b.title,"id-ID"):order==="stock"?b.stock-a.stock:b.id-a.id);
 const pageCount=Math.max(1,Math.ceil(visibleBooks.length/pageSize));
 const currentPage=Math.min(page,pageCount);
 const pageRows=visibleBooks.slice((currentPage-1)*pageSize,currentPage*pageSize);
 const closeForm=()=>{if(!busy){setFormOpen(false);setNewCover(null);}};
 useEffect(()=>{if(formOpen)window.scrollTo({top:0,behavior:"auto"});},[formOpen]);
 return <section className="ls-book-management ls-inventory" aria-labelledby="ls-inventory-title">
   <header className="ls-inventory-heading">
    <div>{formOpen&&<button type="button" className="ls-inventory-back" onClick={closeForm} disabled={busy}><ArrowLeft size={15}/>Daftar buku</button>}<h1 id="ls-inventory-title">{formOpen?(editId!==null?"Edit buku":"Tambah buku"):"Manajemen Buku"}</h1>{!formOpen&&<p>{counts.active} judul aktif · {adminBooks.filter(book=>!book.archived_at).reduce((sum,book)=>sum+book.stock,0).toLocaleString("id-ID")} eksemplar tersedia</p>}</div>
    {!formOpen&&<div className="ls-book-management-actions"><Button variant="outline" type="button" onClick={onOpenRacks}>Rak fisik</Button><Button type="button" onClick={startAdd} disabled={busy||uploadingId!==null}><Plus size={16}/>Tambah buku</Button></div>}
   </header>
   {formOpen&&<form className="ls-inventory-editor" aria-busy={busy} onSubmit={event=>void saveBook(event)}>
     <div className="ls-inventory-fields">
       <section className="ls-inventory-field-section"><h2>Informasi buku</h2>
        <div className="ls-inventory-field-grid">
         <label className="ls-inventory-full">Judul buku<Input required maxLength={200} value={bookForm.title} onChange={event=>setBookForm({...bookForm,title:event.target.value})}/></label>
         <label className="ls-inventory-full">Penulis<Input required maxLength={150} value={bookForm.author} onChange={event=>setBookForm({...bookForm,author:event.target.value})}/></label>
         <label>ISBN<Input required placeholder="ISBN-10 atau ISBN-13" value={bookForm.isbn} onChange={event=>setBookForm({...bookForm,isbn:event.target.value})}/></label>
         <label>Kategori<select value={bookForm.category} onChange={event=>setBookForm({...bookForm,category:event.target.value})}>{CATEGORIES.filter(category=>category!=="Semua").map(category=><option key={category}>{category}</option>)}</select></label>
         <label className="ls-inventory-full">Sinopsis <small>(opsional)</small><textarea rows={4} maxLength={3000} value={bookForm.synopsis} onChange={event=>setBookForm({...bookForm,synopsis:event.target.value})}/><small className="ls-inventory-field-count">{bookForm.synopsis.length}/3000</small></label>
        </div>
       </section>
       <section className="ls-inventory-field-section"><h2>Inventaris fisik</h2><div className="ls-inventory-field-grid">
         <label>Jumlah eksemplar fisik (stok tersedia)<Input required type="number" min={0} max={10000} step={1} value={bookForm.stock} onChange={event=>setBookForm({...bookForm,stock:Number(event.target.value)})}/></label>
         <label>Jumlah halaman <small>(opsional)</small><Input type="number" min={1} max={10000} step={1} value={bookForm.page_count??""} onChange={event=>setBookForm({...bookForm,page_count:event.target.value===""?null:Number(event.target.value)})}/></label>
         <label className="ls-inventory-full">Harga buku tercatat (Rp) <small>(opsional)</small><Input type="number" min={1000} max={100000000} step={1} placeholder="120000" value={bookForm.replacement_price_idr??""} onChange={event=>setBookForm({...bookForm,replacement_price_idr:event.target.value===""?null:Number(event.target.value)})}/><small>Harga pembelian asli; bukan nominal kompensasi otomatis.</small></label>
       </div></section>
     </div>
     <aside className="ls-inventory-cover-panel" aria-label="Sampul buku"><h2>Sampul buku</h2>
       <div className="ls-inventory-cover-preview" aria-label="Pratinjau sampul buku"><BookCover book={{title:bookForm.title,author:bookForm.author,isbn:bookForm.isbn,cover_url:coverSrc}}/></div>
       <label htmlFor={coverInputId} className="button button-ghost file-action ls-inventory-cover-upload"><ImagePlus size={16}/>{newCover?"Ganti foto":editingBook?.cover_url?"Ganti sampul":"Pilih foto sampul"}<input id={coverInputId} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;const issue=validateFile(file);if(issue){setError(issue);return;}setError("");setNewCover(file);}}/></label>
       <p>JPG, PNG atau WebP, maksimal 2 MB. Gunakan sampul edisi yang sesuai dengan ISBN.</p>
       {newCover&&<div className="ls-inventory-cover-file"><small>{newCover.name}</small><Button size="sm" variant="ghost" type="button" disabled={busy} onClick={()=>{setNewCover(null);}}>Batalkan pilihan</Button></div>}
       {!newCover&&editingBook?.cover_url&&<p>Foto yang tersimpan tetap digunakan.</p>}
       {!newCover&&!editingBook?.cover_url&&<p>Jika tersedia, sampul ditampilkan berdasarkan ISBN melalui Open Library. Unggah foto edisi fisik untuk menggantinya.</p>}
     </aside>
     <footer className="form-actions ls-inventory-editor-actions"><span>Periksa informasi sebelum menyimpan.</span><Button type="button" variant="outline" disabled={busy} onClick={closeForm}>Batal</Button><Button type="submit" disabled={busy}>{busy?"Menyimpan…":"Simpan buku"}</Button></footer>
   </form>}
   {!formOpen&&<div className="ls-inventory-surface">
    <nav className="ls-inventory-tabs" aria-label="Filter koleksi">{([["all","Semua"],["active","Aktif"],["archived","Arsip"],["missing","Belum unggah sampul"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={statusFilter===key} onClick={()=>{setStatusFilter(key);setPage(1);}}>{label}<span>{counts[key]}</span></button>)}</nav>
    <div className="ls-inventory-toolbar"><label className="ls-inventory-search"><Search size={17} aria-hidden="true"/><Input type="search" value={query} onChange={event=>{setQuery(event.target.value);setPage(1);}} placeholder="Cari judul, penulis, ISBN..." aria-label="Cari buku"/></label><label className="ls-inventory-sort"><span>Urutkan</span><select aria-label="Urutkan buku" value={order} onChange={event=>{setOrder(event.target.value as typeof order);setPage(1);}}><option value="newest">Terbaru</option><option value="title">Judul A–Z</option><option value="stock">Stok terbanyak</option></select></label></div>
    <div className="ls-inventory-scroll"><table className="ls-inventory-table"><colgroup><col className="ls-inventory-col-book"/><col className="ls-inventory-col-isbn"/><col className="ls-inventory-col-category"/><col className="ls-inventory-col-stock"/><col className="ls-inventory-col-price"/><col className="ls-inventory-col-status"/><col className="ls-inventory-col-actions"/></colgroup><thead><tr><th scope="col">Buku</th><th scope="col">ISBN</th><th scope="col">Kategori</th><th scope="col" className="ls-inventory-num">Stok</th><th scope="col" className="ls-inventory-num">Harga tercatat</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead><tbody>
     {visibleBooks.length===0?<tr><td colSpan={7} className="ls-inventory-empty">Tidak ada buku sesuai filter.</td></tr>:pageRows.map(book=><tr key={book.id}>
       <td><div className="ls-inventory-book"><div className="ls-inventory-thumb"><BookCover book={book} compact/></div><div className="ls-inventory-book-text"><button type="button" className="ls-inventory-title-link" aria-label={"Edit "+book.title} disabled={busy||uploadingId!==null} onClick={()=>startEdit(book)}>{book.title}</button><small>{book.author}</small><small className="ls-inventory-meta-compact">{book.isbn} · {book.category}</small></div></div></td>
       <td><span className="ls-inventory-isbn">{book.isbn}</span></td><td>{book.category}</td><td className="ls-inventory-num">{book.stock.toLocaleString("id-ID")}</td><td className="ls-inventory-num">{book.replacement_price_idr==null?"—":"Rp"+book.replacement_price_idr.toLocaleString("id-ID")}</td>
       <td><span className="ls-inventory-status" data-archived={!!book.archived_at}><i aria-hidden="true"/>{book.archived_at?"Arsip":"Aktif"}</span></td>
       <td><div className="ls-inventory-actions">
        <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" disabled={busy||uploadingId!==null} aria-label={"Aksi "+book.title}><MoreHorizontal size={18}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={()=>startEdit(book)}><Pencil size={15}/>Edit buku</DropdownMenuItem><DropdownMenuItem onSelect={()=>uploadInputs.current.get(book.id)?.click()}><ImagePlus size={15}/>{missingCover(book)?"Unggah sampul":"Ganti sampul"}</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>void changeArchive(book)}><Archive size={15}/>{book.archived_at?"Pulihkan buku":"Arsipkan buku"}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        <input ref={node=>{if(node)uploadInputs.current.set(book.id,node);else uploadInputs.current.delete(book.id);}} className="sr-only" tabIndex={-1} aria-label={"Unggah sampul "+book.title} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||uploadingId!==null} onChange={event=>void changeExistingCover(book.id,event)}/>
        {uploadingId===book.id&&<span className="ls-inventory-uploading" role="status">Mengunggah…</span>}
       </div></td>
     </tr>)}
    </tbody></table></div>
    <footer className="ls-inventory-footer"><span>{visibleBooks.length?((currentPage-1)*pageSize+1)+"–"+Math.min(currentPage*pageSize,visibleBooks.length):"0"} dari {visibleBooks.length.toLocaleString("id-ID")} judul</span><div className="ls-inventory-paging"><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Sebelumnya</button><span>{currentPage} / {pageCount}</span><button type="button" disabled={currentPage>=pageCount} onClick={()=>setPage(currentPage+1)}>Berikutnya</button></div></footer>
   </div>}
 </section>;
}
