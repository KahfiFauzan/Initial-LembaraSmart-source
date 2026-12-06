import {useCallback,useEffect,useMemo,useState} from "react";
import type {FormEvent,ChangeEvent} from "react";
import type {Book} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import RackBookPicker from "./RackBookPicker";
import {realBooksForRacks} from "./rackBookOptions";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import "./RakBukuPage.css";

type Rack={id:number;code:string;name:string;room:string;notes:string;total_copies:number;available_copies:number};
type Copy={id:number;book_id:number;copy_code:string;copy_number:number;rack_id:number|null;rack_code:string|null;rack_name:string|null;borrowed:number;retired_at:number|null};
type RackForm={code:string;name:string;room:string;notes:string};
const empty:RackForm={code:"",name:"",room:"",notes:""};
const DEMO_RACKS=[
 {code:"A-01",name:"Fiksi dan Novel",room:"Ruang Baca 1"},
 {code:"A-02",name:"Pengembangan Diri",room:"Ruang Baca 1"},
 {code:"B-01",name:"Sejarah dan Referensi",room:"Ruang Referensi"},
 {code:"B-02",name:"Teknologi",room:"Ruang Referensi"},
 {code:"C-01",name:"Bisnis dan Keuangan",room:"Ruang Baca 2"},
 {code:"C-02",name:"Pendidikan",room:"Ruang Baca 2"}
] as const;
export default function RakBukuPage({books,onOpenCatalog,onAddBook,canSeedDemo,onUploadCover,uploadingId}:{
 books:Book[];onOpenCatalog:()=>void;onOpenDigital:()=>void;onAddBook:()=>void;canSeedDemo:boolean;onUploadCover?:(id:number,event:ChangeEvent<HTMLInputElement>)=>Promise<void>;uploadingId?:number|null
}){
 const [racks,setRacks]=useState<Rack[]>([]);
 const [copies,setCopies]=useState<Copy[]>([]);
 const [bookId,setBookId]=useState("");
 const [rackQuery,setRackQuery]=useState("");
 const [tab,setTab]=useState<"racks"|"copies">("racks");
 const [loading,setLoading]=useState(true);
 const [copiesLoading,setCopiesLoading]=useState(false);
 const [copyDrafts,setCopyDrafts]=useState<Record<number,string>>({});
 const [formOpen,setFormOpen]=useState(false);
 const [editing,setEditing]=useState<number|null>(null);
 const [form,setForm]=useState<RackForm>(empty);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const rackBooks=useMemo(()=>realBooksForRacks(books),[books]);
 const chosenBook=rackBooks.find(book=>String(book.id)===bookId);
 const load=useCallback(async()=>{setLoading(true);try{const data=await api<Rack[]>("/api/racks");setRacks(data.data||[]);}finally{setLoading(false);}},[]);
 const loadCopies=useCallback(async(id:string)=>{if(!id){setCopies([]);return;}const data=await api<Copy[]>("/api/racks/copies?book_id="+encodeURIComponent(id));setCopies(data.data||[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Gagal memuat rak."));},[load]);
 useEffect(()=>{
   // Never keep a removed/hidden fixture book selected for a physical rack.
   if(bookId&&!rackBooks.some(book=>String(book.id)===bookId))setBookId("");
 },[bookId,rackBooks]);
 useEffect(()=>{let current=true;setCopies([]);setCopyDrafts({});setCopiesLoading(!!bookId);if(bookId)void api<Copy[]>("/api/racks/copies?book_id="+encodeURIComponent(bookId)).then(data=>{if(current)setCopies(data.data||[]);}).catch(e=>{if(current)setError(e instanceof Error?e.message:"Gagal memuat eksemplar.");}).finally(()=>{if(current)setCopiesLoading(false);});return()=>{current=false;};},[bookId]);
 function edit(r:Rack){setEditing(r.id);setForm({code:r.code,name:r.name,room:r.room,notes:r.notes});setError("");setFormOpen(true);}
 function reset(){setEditing(null);setForm(empty);setFormOpen(false);}
 function startAdd(){setEditing(null);setForm(empty);setError("");setFormOpen(true);}
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;setBusy(true);setError("");setNotice("");
  try{
   const result=await api(editing?"/api/racks/"+editing:"/api/racks",jsonRequest(editing?"PATCH":"POST",form));
   setNotice(result.message||"Rak berhasil disimpan.");reset();await load();
  }catch(e){setError(e instanceof Error?e.message:"Gagal menyimpan rak.");}
  finally{setBusy(false);}
 }
 async function assign(copyId:number,rackValue:string){
  if(busy)return;setBusy(true);setError("");setNotice("");
  try{
   const value=rackValue?Number(rackValue):null;
   const result=await api("/api/racks/copies/"+copyId,jsonRequest("PATCH",{rack_id:value}));
   setNotice(result.message||"Lokasi buku diperbarui.");setCopyDrafts(previous=>{const next={...previous};delete next[copyId];return next;});await Promise.all([load(),loadCopies(bookId)]);
  }catch(e){setError(e instanceof Error?e.message:"Tidak dapat memindahkan eksemplar.");}
  finally{setBusy(false);}
 }
 async function seedDemo(){
  if(!canSeedDemo || !["localhost","127.0.0.1"].includes(window.location.hostname))return;
  if(!window.confirm("Buat enam rak contoh di D1 LOKAL? Buku yang sedang dipinjam dan lokasi yang sudah diisi tidak akan diubah."))return;
  setBusy(true);setError("");setNotice("");
  try{
   const result=await api("/api/racks/demo-seed",jsonRequest("POST",{}));
   setNotice(result.message||"Enam rak contoh berhasil disiapkan.");
   await load();
   if(bookId)await loadCopies(bookId);
  }catch(e){setError(e instanceof Error?e.message:"Gagal menambah rak contoh lokal.");}
  finally{setBusy(false);}
 }
 async function archive(r:Rack){
  if(!window.confirm("Arsipkan rak "+r.code+"? Rak yang masih berisi buku tidak dapat diarsipkan."))return;
  setBusy(true);setError("");setNotice("");
  try{const result=await api("/api/racks/"+r.id,{method:"DELETE"});setNotice(result.message||"Rak diarsipkan.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Gagal mengarsipkan rak.");}
  finally{setBusy(false);}
 }
 const totalCopies=racks.reduce((total,rack)=>total+rack.total_copies,0);
 const availableCopies=racks.reduce((total,rack)=>total+rack.available_copies,0);
 const filteredRacks=racks.filter(rack=>`${rack.code} ${rack.name} ${rack.room}`.toLowerCase().includes(rackQuery.trim().toLowerCase())).sort((a,b)=>a.code.localeCompare(b.code,"id"));
 return <section className="ls-ops" aria-labelledby="rack-title">
   <header className="ls-ops-heading"><div><h1 id="rack-title">Rak Fisik</h1><p>Rak adalah alamat penyimpanan buku asli. Kelola lokasi dan penempatan eksemplar.</p></div><Button type="button" disabled={busy} onClick={startAdd}>+ Tambah rak</Button></header>
   <div className="ls-ops-summary"><span><b>{loading?"—":racks.length}</b> rak aktif</span><span><b>{loading?"—":totalCopies}</b> eksemplar ditempatkan</span><span><b>{loading?"—":availableCopies}</b> tersedia di rak</span></div>
   {error&&<p role="alert" className="ls-ops-error">{error}</p>}{notice&&<p role="status" className="ls-ops-success">{notice}</p>}
   <nav className="ls-ops-tabs" aria-label="Pengelolaan rak">{(["racks","copies"] as const).map(value=><Button key={value} variant={tab===value?"secondary":"ghost"} aria-pressed={tab===value} onClick={()=>setTab(value)}>{value==="racks"?"Daftar rak":"Penempatan buku"}</Button>)}</nav>
   {tab==="racks"&&<div className="ls-ops-surface">
     <div className="ls-ops-toolbar"><Input type="search" placeholder="Cari kode, nama rak atau ruangan" aria-label="Cari rak" value={rackQuery} onChange={event=>setRackQuery(event.target.value)}/><Button variant="outline" disabled={busy||loading} onClick={()=>void load().catch(e=>setError(e.message))}>Perbarui</Button></div>
     <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Kode</th><th>Nama rak</th><th>Ruangan / lantai</th><th>Eksemplar</th><th>Tersedia</th><th>Aksi</th></tr></thead><tbody>
      {loading?<tr><td colSpan={6}>Memuat rak...</td></tr>:filteredRacks.length===0?<tr><td colSpan={6}>{racks.length?"Tidak ada rak sesuai pencarian.":error?"Data rak gagal dimuat.":"Belum ada rak. Gunakan Tambah rak."}</td></tr>:filteredRacks.map(item=><tr key={item.id}><td><code>{item.code}</code></td><td><strong>{item.name}</strong>{item.notes&&<small>{item.notes}</small>}</td><td>{item.room||"—"}</td><td>{item.total_copies}</td><td>{item.available_copies}</td><td><div className="ls-ops-actions"><Button size="sm" variant="outline" disabled={busy} onClick={()=>edit(item)}>Edit</Button><Button size="sm" variant="ghost" disabled={busy||item.total_copies>0} title={item.total_copies>0?"Pindahkan buku dahulu":"Arsipkan rak"} onClick={()=>void archive(item)}>Arsipkan</Button></div></td></tr>)}
     </tbody></table></div>
   </div>}
   {tab==="racks"&&!loading&&racks.length===0&&canSeedDemo&&["localhost","127.0.0.1"].includes(window.location.hostname)&&<details className="ls-ops-help"><summary>Data contoh (khusus localhost)</summary><p>Enam rak contoh; belum masuk database.</p><div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Kode</th><th>Nama</th><th>Ruangan</th></tr></thead><tbody>{DEMO_RACKS.map(item=><tr key={item.code}><td>{item.code}</td><td>{item.name}</td><td>{item.room}</td></tr>)}</tbody></table></div><Button variant="outline" disabled={busy} onClick={()=>void seedDemo()}>Isi enam rak contoh lokal</Button></details>}
   {tab==="copies"&&<div className="ls-rack-assignment-grid" id="rack-assignment">
      <aside className="ls-ops-surface ls-ops-placement"><div className="ls-ops-inner-heading"><h2>Pilih judul buku</h2><p>Pilih buku, lalu tentukan lokasi eksemplar.</p></div>
      <div className="ls-ops-placement-picker"><RackBookPicker books={rackBooks} value={bookId} disabled={busy||uploadingId!=null} onChange={value=>{if(!busy){setBookId(value);setCopies([]);setCopyDrafts({});}}}/></div>
      {chosenBook&&<div className="ls-rack-cover-actions"><span>{chosenBook.cover_url?"Sampul katalog tersimpan":"Belum ada foto unggahan; sampul ISBN ditampilkan jika tersedia"}</span>{canSeedDemo&&onUploadCover?<label className="button button-ghost file-action">{uploadingId===chosenBook.id?"Mengunggah...":chosenBook.cover_url?"Ganti sampul":"Unggah sampul"}<input aria-label={"Unggah sampul "+chosenBook.title} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||uploadingId!=null} onChange={event=>void onUploadCover(chosenBook.id,event)}/></label>:!chosenBook.cover_url?<span>Owner dapat mengunggah foto edisi fisik.</span>:null}</div>}
      {!racks.length&&<p className="ls-ops-hint">Buat rak sebelum menempatkan buku.</p>}
      {!rackBooks.length&&<div className="ls-ops-actions"><p>Belum ada buku asli dalam katalog.</p><Button variant="outline" onClick={onAddBook}>{canSeedDemo?"Tambah buku":"Ajukan buku"}</Button></div>}
      {books.length>rackBooks.length&&<p className="ls-ops-hint">{books.length-rackBooks.length} judul simulasi atau nonaktif tidak ditampilkan.</p>}
      </aside><section className="ls-ops-surface ls-rack-copies"><div className="ls-ops-inner-heading"><h2>Eksemplar & lokasi</h2><p>{chosenBook?chosenBook.title:"Pilih satu judul untuk melihat eksemplar fisik."}</p></div>{!bookId&&<p className="ls-ops-hint ls-rack-empty">Belum ada buku yang dipilih.</p>}{bookId&&<div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Kode fisik</th><th>Status</th><th>Lokasi sekarang</th><th>Lokasi baru</th><th>Aksi</th></tr></thead><tbody>
       {copiesLoading?<tr><td colSpan={5}>Memuat eksemplar...</td></tr>:copies.length===0?<tr><td colSpan={5}>Tidak ada eksemplar yang ditampilkan untuk judul ini.</td></tr>:copies.map(copy=>{const value=copyDrafts[copy.id]??String(copy.rack_id??"");const locked=busy||!!copy.borrowed||!!copy.retired_at;return <tr key={copy.id}><td><code>{copy.copy_code}</code></td><td><Badge variant={copy.retired_at?"destructive":"outline"}>{copy.retired_at?"Ditarik":copy.borrowed?"Dipinjam":"Tersedia"}</Badge></td><td>{copy.rack_code?copy.rack_code+" · "+(copy.rack_name??""):"Belum ditempatkan"}</td><td><select aria-label={"Lokasi baru "+copy.copy_code} disabled={locked} value={value} onChange={event=>setCopyDrafts(previous=>({...previous,[copy.id]:event.target.value}))}><option value="">Belum ditempatkan</option>{racks.map(item=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></td><td><Button size="sm" disabled={locked||value===String(copy.rack_id??"")} onClick={()=>void assign(copy.id,value)}>Simpan</Button></td></tr>;})}
      </tbody></table></div>}</section>
   </div>}
   <details className="ls-ops-help"><summary>Alur penempatan buku</summary><p>Tambah judul → buat rak → pilih judul dan eksemplar → simpan lokasi. Buku dipinjam atau ditarik tidak dapat dipindahkan.</p><Button variant="outline" size="sm" onClick={onOpenCatalog}>Lihat katalog</Button></details>
   <Dialog open={formOpen} onOpenChange={value=>{if(!busy&&!value)reset();}}><DialogContent className="ls-ops-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogTitle>{editing?"Edit rak":"Tambah rak"}</DialogTitle><DialogDescription>Isi alamat penyimpanan fisik, bukan data judul buku.</DialogDescription>
      {error&&<p role="alert" className="ls-ops-error">{error}</p>}
      <form className="ls-ops-form" onSubmit={event=>void save(event)}>
        <label>Kode rak<Input required maxLength={20} placeholder="A-01" value={form.code} onChange={event=>setForm({...form,code:event.target.value.toUpperCase()})}/></label>
        <label>Nama rak<Input required maxLength={80} placeholder="Literatur & Fiksi" value={form.name} onChange={event=>setForm({...form,name:event.target.value})}/></label>
        <label>Ruang / lantai<Input maxLength={80} placeholder="Lantai 1" value={form.room} onChange={event=>setForm({...form,room:event.target.value})}/></label>
        <label>Catatan<textarea rows={3} maxLength={300} value={form.notes} onChange={event=>setForm({...form,notes:event.target.value})}/></label>
        <div className="ls-ops-dialog-actions"><Button type="button" variant="outline" disabled={busy} onClick={reset}>Batal</Button><Button type="submit" disabled={busy}>{busy?"Menyimpan...":editing?"Simpan perubahan":"Tambah rak"}</Button></div>
      </form>
   </DialogContent></Dialog>
 </section>;
}
