import {useCallback,useEffect,useMemo,useState} from "react";
import type {FormEvent} from "react";
import type {Book} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import RackGuide from "./RackGuide";
import RackBookPicker from "./RackBookPicker";
import {realBooksForRacks} from "./rackBookOptions";
import "./RackGuide.css";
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
export default function RakBukuPage({books,onOpenCatalog,onOpenDigital,onAddBook,canSeedDemo}:{
 books:Book[];onOpenCatalog:()=>void;onOpenDigital:()=>void;onAddBook:()=>void;canSeedDemo:boolean
}){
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
 const rackBooks=useMemo(()=>realBooksForRacks(books),[books]);
 const load=useCallback(async()=>{const data=await api<Rack[]>("/api/racks");setRacks(data.data||[]);},[]);
 const loadCopies=useCallback(async(id:string)=>{if(!id){setCopies([]);return;}const data=await api<Copy[]>("/api/racks/copies?book_id="+encodeURIComponent(id));setCopies(data.data||[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Gagal memuat rak."));},[load]);
 useEffect(()=>{
   // Never keep a removed/hidden fixture book selected for a physical rack.
   if(bookId&&!rackBooks.some(book=>String(book.id)===bookId))setBookId("");
 },[bookId,rackBooks]);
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
 return <section className="rack-page" aria-labelledby="rack-title">
  <div className="rack-intro"><span className="eyebrow light">INVENTARIS / LOKASI FISIK</span>
    <h2 id="rack-title">Rak dan lokasi buku</h2>
    <p>Rak adalah alamat penyimpanan buku asli, <strong>bukan katalog judul</strong>. 
       Owner dan Admin menggunakan daftar rak yang sama. Tambahkan judul buku terlebih dahulu,
       buat rak, kemudian tempatkan setiap kode eksemplar fisiknya.</p>
  </div>
  <div className="rack-get-started">
    <div><strong>Mulai dari mana?</strong>
      <p>1. Tambah buku → 2. Buat rak → 3. Pilih judul dan tempatkan eksemplar → 4. Cetak QR dan proses pinjaman.</p>
    </div>
    <div className="rack-get-started-actions">
      <button type="button" onClick={onAddBook}>{canSeedDemo?"Tambah Buku":"Ajukan Buku"}</button>
      <button type="button" onClick={startAdd}>Buat Rak</button>
      <button type="button" onClick={()=>document.getElementById("rack-assignment")?.scrollIntoView({behavior:"smooth",block:"start"})}>Tempatkan Buku</button>
    </div>
  </div>
  <RackGuide onCatalog={onOpenCatalog} onDigital={onOpenDigital} onAddBook={onAddBook} isOwner={canSeedDemo} />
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
      <h3>Rak fisik tersimpan <span className="rack-count">{racks.length}</span></h3>
      <button className="button button-primary" type="button" disabled={busy} onClick={startAdd}>+ Tambah rak</button>
    </div>
    {racks.length>3&&<label className="rack-search">Cari lokasi atau nama rak
      <input type="search" placeholder="Contoh: A-02 atau Teknologi" value={rackQuery} onChange={event=>setRackQuery(event.target.value)} />
    </label>}
    {racks.length===0?<div className="rack-empty">
       <div className="rack-empty-head"><strong>Belum ada rak fisik tersimpan</strong>
        <p>Berikut enam contoh penataan ruang perpustakaan. Data di bawah hanya pratinjau,
        belum masuk database. Kamu bisa menambahkan rak sendiri atau mengisi contoh
        khusus di localhost.</p>
       </div>
       <div className="rack-demo-grid" aria-label="Pratinjau enam contoh rak">
        {DEMO_RACKS.map(example=><div className="rack-demo-card" key={example.code}>
         <b>{example.code}</b><strong>{example.name}</strong><small>{example.room}</small>
        </div>)}
       </div>
       <div className="rack-demo-actions">
        {canSeedDemo&&["localhost","127.0.0.1"].includes(window.location.hostname)?
          <button className="button button-primary" type="button" disabled={busy} onClick={()=>void seedDemo()}>
            {busy?"Mengisi rak contoh...":"Isi 6 rak contoh di database lokal"}
          </button>:
          <p>Untuk mengisi database lokal melalui tombol, login sebagai Owner di localhost.
          Pada website online, buat lokasi menggunakan tombol <strong>Tambah rak</strong>.</p>}
       </div>
       <small>Pratinjau tidak dihitung sebagai stok atau lokasi asli. Pembuatan rak contoh
       lewat tombol hanya tersedia di localhost dan tidak mereset data peminjaman.</small>
     </div>:filteredRacks.length===0?<p className="rack-muted">Tidak ada rak yang cocok. Coba kata kunci lain.</p>:<div className="rack-card-list">{filteredRacks.map(r=><article className="rack-card" key={r.id}>
     <div><strong>{r.code} — {r.name}</strong><small>{r.room||"Lokasi belum ditentukan"}</small><span>{r.available_copies} tersedia dari {r.total_copies} eksemplar</span>{r.notes&&<small>{r.notes}</small>}</div>
     <div className="rack-card-actions"><button type="button" disabled={busy} onClick={()=>edit(r)}>Edit</button><button type="button" disabled={busy||r.total_copies>0} title={r.total_copies>0?"Pindahkan semua buku terlebih dahulu":"Arsipkan rak"} onClick={()=>void archive(r)}>Arsipkan</button></div>
    </article>)}</div>}
   </div>
   {formOpen&&<form className="rack-panel rack-form" onSubmit={e=>void save(e)}>
    <div className="rack-list-heading"><h3>{editing?"Ubah informasi rak":"Tambah rak baru"}</h3>
      <button className="rack-close-form" type="button" disabled={busy} onClick={reset} aria-label="Tutup formulir rak">Tutup</button></div>
    <label>Kode lokasi rak (bukan kode ISBN)<input required maxLength={20} placeholder="A-01" value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})}/></label>
    <label>Nama rak<input required maxLength={80} placeholder="Literatur & Fiksi" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
    <label>Ruang / lantai<input maxLength={80} placeholder="Lantai 1" value={form.room} onChange={e=>setForm({...form,room:e.target.value})}/></label>
    <label>Catatan<textarea rows={3} maxLength={300} placeholder="Informasi lokasi (opsional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
    <div className="rack-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy?"Memproses...":editing?"Simpan perubahan":"Tambah rak"}</button><button className="button button-ghost" type="button" disabled={busy} onClick={reset}>Batal</button></div>
   </form>}
  </div>
  <section className="rack-panel rack-assign" id="rack-assignment">
   <h3>Penempatan eksemplar buku ke rak</h3>
   <p className="rack-muted">Langkah terakhir: pilih <strong>judul buku yang sudah ada di katalog</strong>,
     lalu pilih rak untuk setiap kode salinan fisik (LSB-...). Satu judul dapat memiliki beberapa
     eksemplar dengan lokasi yang berbeda. Eksemplar yang sedang dipinjam tidak dapat dipindahkan.</p>
   {!racks.length&&<p className="rack-assign-hint">Belum ada lokasi fisik. Gunakan tombol
     <strong> Buat Rak</strong> di atas, atau isi rak contoh bila sedang menguji di localhost.</p>}
   {!rackBooks.length&&<p className="rack-assign-hint">Belum ada buku asli yang dapat ditempatkan di rak.
     <button type="button" onClick={onAddBook}>{canSeedDemo?"Tambah Buku di Kelola Koleksi":"Ajukan Buku ke Owner"}</button> terlebih dahulu.</p>}
   {books.length>rackBooks.length&&<p className="rack-assign-hint">
     {books.length-rackBooks.length} buku simulasi [TEST] tidak ditampilkan di penempatan rak fisik.
     Buku asli dan data peminjaman tetap aman.
   </p>}
   <label htmlFor="rack-book">Judul buku</label>
   <RackBookPicker books={rackBooks} value={bookId} onChange={setBookId}/>
   {bookId&&<div className="rack-copy-list">{copies.length===0?<p>Judul ini belum mempunyai eksemplar fisik yang dapat ditempatkan. Periksa jumlah stok dan kode eksemplar pada pengelolaan buku / QR &amp; Label.</p>:copies.map(c=><div className="rack-copy" key={c.id}><div><strong>{c.copy_code}</strong><small>{c.borrowed?"Sedang dipinjam":"Tersedia"}{c.retired_at?" • Ditarik dari koleksi":""}</small></div><label>Lokasi<select disabled={busy||!!c.borrowed||!!c.retired_at} value={c.rack_id??""} onChange={e=>void assign(c.id,e.target.value)}><option value="">Belum ditempatkan</option>{racks.map(r=><option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}</select></label></div>)}</div>}
  </section>
 </section>;
}
