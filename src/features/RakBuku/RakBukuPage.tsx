import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import type {Book} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import RackGuide from "./RackGuide";
import "./RackGuide.css";
import "./RakBukuPage.css";

type Rack={id:number;code:string;name:string;room:string;notes:string;total_copies:number;available_copies:number};
type Copy={id:number;book_id:number;copy_code:string;copy_number:number;rack_id:number|null;rack_code:string|null;rack_name:string|null;borrowed:number;retired_at:number|null};
type RackForm={code:string;name:string;room:string;notes:string};
const empty:RackForm={code:"",name:"",room:"",notes:""};
export default function RakBukuPage({books,onOpenCatalog,onOpenDigital}:{books:Book[];onOpenCatalog:()=>void;onOpenDigital:()=>void}){
 const [racks,setRacks]=useState<Rack[]>([]);
 const [copies,setCopies]=useState<Copy[]>([]);
 const [bookId,setBookId]=useState("");
 const [rackQuery,setRackQuery]=useState("");
 const [formOpen,setFormOpen]=useState(false);
 const [editing,setEditing]=useState<number|null>(null);
 const [form,setForm]=useState<RackForm>(empty);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{const data=await api<Rack[]>("/api/racks");setRacks(data.data||[]);},[]);
 const loadCopies=useCallback(async(id:string)=>{if(!id){setCopies([]);return;}const data=await api<Copy[]>("/api/racks/copies?book_id="+encodeURIComponent(id));setCopies(data.data||[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Gagal memuat rak."));},[load]);
 useEffect(()=>{void loadCopies(bookId).catch(e=>setError(e instanceof Error?e.message:"Gagal memuat eksemplar."));},[loadCopies,bookId]);
 function edit(r:Rack){setEditing(r.id);setForm({code:r.code,name:r.name,room:r.room,notes:r.notes});setError("");setFormOpen(true);}
 function reset(){setEditing(null);setForm(empty);setFormOpen(false);}
 function startAdd(){setEditing(null);setForm(empty);setError("");setFormOpen(true);}
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const result=await api(editing?"/api/racks/"+editing:"/api/racks",jsonRequest(editing?"PATCH":"POST",form));
   setNotice(result.message||"Rak berhasil disimpan.");reset();await load();
  }catch(e){setError(e instanceof Error?e.message:"Gagal menyimpan rak.");}
  finally{setBusy(false);}
 }
 async function assign(copyId:number,rackValue:string){
  setBusy(true);setError("");setNotice("");
  try{
   const value=rackValue?Number(rackValue):null;
   const result=await api("/api/racks/copies/"+copyId,jsonRequest("PATCH",{rack_id:value}));
   setNotice(result.message||"Lokasi buku diperbarui.");await Promise.all([load(),loadCopies(bookId)]);
  }catch(e){setError(e instanceof Error?e.message:"Tidak dapat memindahkan eksemplar.");}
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
 return <section className="rack-page" aria-labelledby="rack-title">
  <div className="rack-intro"><span className="eyebrow light">INVENTARIS / LOKASI FISIK</span><h2 id="rack-title">Rak dan lokasi buku</h2><p>Atur ruang penyimpanan dan tempat setiap eksemplar. Rak Digital (favorit anggota) dikelola secara terpisah.</p></div>
  <RackGuide onCatalog={onOpenCatalog} onDigital={onOpenDigital} />
  {error&&<p role="alert" className="rack-alert">{error}</p>}
  {notice&&<p role="status" className="rack-success">{notice}</p>}
  <div className="rack-overview" aria-label="Ringkasan lokasi buku">
    <article><small>Rak aktif</small><strong>{racks.length}</strong><span>Lokasi penyimpanan</span></article>
    <article><small>Eksemplar ditempatkan</small><strong>{totalCopies}</strong><span>Total buku pada rak</span></article>
    <article><small>Tersedia di rak</small><strong>{availableCopies}</strong><span>Siap diambil petugas</span></article>
  </div>
  <div className={`rack-layout${formOpen?" has-form":""}`}>
   <div className="rack-panel">
    <div className="rack-list-heading">
      <h3>Daftar rak <span className="rack-count">{racks.length}</span></h3>
      <button className="button button-primary" type="button" disabled={busy} onClick={startAdd}>+ Tambah rak</button>
    </div>
    {racks.length>3&&<label className="rack-search">Cari lokasi atau nama rak
      <input type="search" placeholder="Contoh: A-02 atau Teknologi" value={rackQuery} onChange={event=>setRackQuery(event.target.value)} />
    </label>}
    {racks.length===0?<div className="rack-empty">
       <p>Belum ada rak fisik. Tambah rak secara manual atau gunakan enam rak contoh khusus untuk tester lokal.</p>
       <code>.&#92;scripts&#92;seed-local-demo-racks.ps1 -ConfirmSeed</code>
       <small>Jalankan perintah di PowerShell dari folder proyek, setelah migrasi D1 lokal. Jangan gunakan database remote.</small>
     </div>:filteredRacks.length===0?<p className="rack-muted">Tidak ada rak yang cocok. Coba kata kunci lain.</p>:<div className="rack-card-list">{filteredRacks.map(r=><article className="rack-card" key={r.id}>
     <div><strong>{r.code} — {r.name}</strong><small>{r.room||"Lokasi belum ditentukan"}</small><span>{r.available_copies} tersedia dari {r.total_copies} eksemplar</span>{r.notes&&<small>{r.notes}</small>}</div>
     <div className="rack-card-actions"><button type="button" disabled={busy} onClick={()=>edit(r)}>Edit</button><button type="button" disabled={busy||r.total_copies>0} title={r.total_copies>0?"Pindahkan semua buku terlebih dahulu":"Arsipkan rak"} onClick={()=>void archive(r)}>Arsipkan</button></div>
    </article>)}</div>}
   </div>
   {formOpen&&<form className="rack-panel rack-form" onSubmit={e=>void save(e)}>
    <div className="rack-list-heading"><h3>{editing?"Ubah informasi rak":"Tambah rak baru"}</h3>
      <button className="rack-close-form" type="button" disabled={busy} onClick={reset} aria-label="Tutup formulir rak">Tutup</button></div>
    <label>Kode rak<input required maxLength={20} placeholder="A-01" value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})}/></label>
    <label>Nama rak<input required maxLength={80} placeholder="Literatur & Fiksi" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
    <label>Ruang / lantai<input maxLength={80} placeholder="Lantai 1" value={form.room} onChange={e=>setForm({...form,room:e.target.value})}/></label>
    <label>Catatan<textarea rows={3} maxLength={300} placeholder="Informasi lokasi (opsional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
    <div className="rack-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy?"Memproses...":editing?"Simpan perubahan":"Tambah rak"}</button><button className="button button-ghost" type="button" disabled={busy} onClick={reset}>Batal</button></div>
   </form>}
  </div>
  <section className="rack-panel rack-assign">
   <h3>Penempatan eksemplar buku</h3>
   <p className="rack-muted">Pilih judul, lalu tentukan lokasi setiap salinan fisik. Eksemplar yang sedang dipinjam tidak dapat dipindahkan sampai dikembalikan.</p>
   <label htmlFor="rack-book">Judul buku</label><select id="rack-book" value={bookId} onChange={e=>setBookId(e.target.value)}><option value="">Pilih judul buku...</option>{books.map(b=><option value={b.id} key={b.id}>{b.title}</option>)}</select>
   {bookId&&<div className="rack-copy-list">{copies.length===0?<p>Belum ada eksemplar yang dapat ditampilkan.</p>:copies.map(c=><div className="rack-copy" key={c.id}><div><strong>{c.copy_code}</strong><small>{c.borrowed?"Sedang dipinjam":"Tersedia"}{c.retired_at?" • Ditarik dari koleksi":""}</small></div><label>Lokasi<select disabled={busy||!!c.borrowed||!!c.retired_at} value={c.rack_id??""} onChange={e=>void assign(c.id,e.target.value)}><option value="">Belum ditempatkan</option>{racks.map(r=><option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}</select></label></div>)}</div>}
  </section>
 </section>;
}
