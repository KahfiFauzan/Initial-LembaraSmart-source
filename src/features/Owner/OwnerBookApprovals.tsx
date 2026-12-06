import {useCallback,useEffect,useState} from "react";
import {api,jsonRequest} from "../../shared/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";


type BookData={
 title:string;author:string;isbn:string;category:string;stock:number;
 synopsis:string;page_count:number|null;replacement_price_idr:number|null;
};
type RequestRow={
 id:number;kind:"add"|"edit"|"damage";book_id:number|null;loan_id:number|null;
 status:"pending"|"approved"|"rejected";created_at:number;
 reviewed_at:number|null;review_note:string;proposer_name:string;proposer_email:string;
 existing_title:string|null;payload:BookData|{notes:string};
 snapshot:BookData|null;
};
const label=(kind:RequestRow["kind"])=>kind==="add"?"Buku baru":kind==="edit"?"Perubahan buku":"Kerusakan buku";
const date=(time:number)=>new Intl.DateTimeFormat("id-ID",{
 timeZone:"Asia/Jakarta",dateStyle:"medium",timeStyle:"short"
}).format(new Date(time));

export default function OwnerBookApprovals({onApproved}:{onApproved:()=>void}) {
 const [rows,setRows]=useState<RequestRow[]>([]);
 const [statusFilter,setStatusFilter]=useState<"pending"|"approved"|"rejected"|"all">("pending");
 const [kindFilter,setKindFilter]=useState<"all"|RequestRow["kind"]>("all");
 const [query,setQuery]=useState("");
 const [selectedId,setSelectedId]=useState<number|null>(null);
 const [notes,setNotes]=useState<Record<number,string>>({});
 const [busyId,setBusyId]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const load=useCallback(async()=>{
   setLoading(true);setError("");
   try{
     const result=await api<RequestRow[]>("/api/book-proposals");
     setRows(result.data??[]);
   }catch(cause){setError(cause instanceof Error?cause.message:"Permintaan perubahan gagal dimuat.");}
   finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 async function review(item:RequestRow,decision:"approved"|"rejected") {
   if(busyId!==null)return;
   const note=(notes[item.id]??"").trim();
   if(decision==="rejected"&&!note){setError("Isi alasan penolakan pengajuan terlebih dahulu.");return;}
   const operation=decision==="approved"?"setujui":"tolak";
   if(!window.confirm("Yakin ingin "+operation+" pengajuan "+label(item.kind).toLowerCase()+" oleh "+item.proposer_name+"?"))return;
   setBusyId(item.id);setMessage("");setError("");
   try{
     const result=await api("/api/book-proposals/"+item.id+"/review",jsonRequest("POST",{
       decision,note
     }));
     setMessage(result.message??"Pengajuan berhasil ditinjau.");
     setNotes(previous=>({...previous,[item.id]:""}));
     setSelectedId(null);
     await load();
     if(decision==="approved"){
       onApproved();
       window.dispatchEvent(new Event("ls-book-approval-updated"));
     }
   }catch(cause){setError(cause instanceof Error?cause.message:"Gagal meninjau pengajuan.");}
   finally{setBusyId(null);}
 }
 const pending=rows.filter(row=>row.status==="pending");
 const titleOf=(row:RequestRow)=>row.kind==="damage"?(row.existing_title??"Pinjaman #"+row.loan_id):row.kind==="edit"?(row.existing_title??(row.payload as BookData).title):(row.payload as BookData).title;
 const statusOf=(status:RequestRow["status"])=>status==="pending"?"Menunggu":status==="approved"?"Disetujui":"Ditolak";
 const filtered=rows.filter(row=>(statusFilter==="all"||row.status===statusFilter)&&(kindFilter==="all"||row.kind===kindFilter)&&[titleOf(row),row.proposer_name,row.proposer_email,String(row.id)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 const selected=rows.find(row=>row.id===selectedId);
 const fields: {key:keyof BookData;label:string}[]=[
  {key:"title",label:"Judul"},{key:"author",label:"Penulis"},{key:"isbn",label:"ISBN"},{key:"category",label:"Kategori"},{key:"stock",label:"Stok tersedia"},{key:"page_count",label:"Jumlah halaman"},{key:"replacement_price_idr",label:"Harga penggantian tercatat"},{key:"synopsis",label:"Sinopsis"}
 ];
 const format=(key:keyof BookData,value:BookData[keyof BookData]|undefined)=>value===null||value===undefined||value===""?"—":key==="replacement_price_idr"&&typeof value==="number"?"Rp "+value.toLocaleString("id-ID"):String(value);
 return <section className="ls-ops" aria-labelledby="owner-book-approvals-title">
   <header className="ls-ops-heading"><div><h1 id="owner-book-approvals-title">Persetujuan Buku</h1><p>Tinjau pengajuan Admin sebelum perubahan koleksi atau laporan kerusakan berlaku.</p></div><Button variant="outline" disabled={loading||busyId!==null} onClick={()=>void load()}>{loading?"Memuat...":"Perbarui"}</Button></header>
   {error&&!selected&&<p className="ls-ops-error" role="alert">{error}</p>}
   {message&&<p className="ls-ops-success" role="status">{message}</p>}
   <nav className="ls-ops-tabs" aria-label="Status pengajuan">{(["pending","approved","rejected","all"] as const).map(value=><Button key={value} variant={statusFilter===value?"secondary":"ghost"} aria-pressed={statusFilter===value} onClick={()=>setStatusFilter(value)}>{value==="pending"?"Menunggu ("+(loading?"—":pending.length)+")":value==="approved"?"Disetujui":value==="rejected"?"Ditolak":"Semua"}</Button>)}</nav>
   <div className="ls-ops-surface">
    <div className="ls-ops-toolbar"><Input type="search" placeholder="Cari judul, pengaju atau nomor pengajuan" aria-label="Cari pengajuan" value={query} onChange={event=>setQuery(event.target.value)}/><select aria-label="Jenis pengajuan" value={kindFilter} onChange={event=>setKindFilter(event.target.value as typeof kindFilter)}><option value="all">Semua jenis</option><option value="add">Buku baru</option><option value="edit">Perubahan buku</option><option value="damage">Kerusakan buku</option></select></div>
    <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th scope="col">Pengajuan</th><th scope="col">Judul / jenis</th><th scope="col">Diajukan oleh</th><th scope="col">Tanggal</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead><tbody>
    {loading?<tr><td colSpan={6}>Memuat pengajuan...</td></tr>:filtered.length===0?<tr><td colSpan={6}>{error?"Data belum dapat dimuat.":"Tidak ada pengajuan sesuai filter."}</td></tr>:filtered.map(item=><tr key={item.id}><td><code>#{item.id}</code></td><td><strong>{titleOf(item)}</strong><small>{label(item.kind)}</small></td><td><strong>{item.proposer_name}</strong><small>{item.proposer_email}</small></td><td>{date(item.created_at)}</td><td><Badge variant={item.status==="rejected"?"destructive":"outline"}>{statusOf(item.status)}</Badge></td><td><Button size="sm" variant="outline" disabled={busyId!==null} onClick={()=>{setError("");setSelectedId(item.id);}}>{item.status==="pending"?"Tinjau":"Detail"}</Button></td></tr>)}
    </tbody></table></div>
    <div className="ls-ops-pagination"><span>{filtered.length} dari {rows.length} pengajuan</span></div>
   </div>
   <Dialog open={!!selected} onOpenChange={value=>{if(!value&&busyId===null){setSelectedId(null);setError("");}}}>
    <DialogContent className="ls-ops-dialog ls-ops-wide-dialog" onEscapeKeyDown={event=>{if(busyId!==null)event.preventDefault();}} onInteractOutside={event=>{if(busyId!==null)event.preventDefault();}}>
     <DialogTitle>{selected?"Pengajuan #"+selected.id:"Detail pengajuan"}</DialogTitle>
     <DialogDescription>{selected?label(selected.kind)+" · "+statusOf(selected.status):"Rincian pengajuan"}</DialogDescription>
     {selected&&<>
      <h3 className="ls-ops-detail-title">{titleOf(selected)}</h3><p className="ls-ops-hint">{selected.proposer_name} · {selected.proposer_email} · {date(selected.created_at)}</p>
      {selected.kind==="damage"?<div className="ls-ops-detail-note"><strong>Pinjaman #{selected.loan_id}</strong><p>{(selected.payload as {notes:string}).notes}</p><small>Untuk laporan baru, persetujuan Owner memicu penanganan kerusakan sesuai aturan backend. Tagihan belum berlaku selama pengajuan menunggu.</small></div>:
       <div className="ls-ops-scroll"><table className="ls-ops-table ls-ops-review-table"><thead><tr><th>Data</th>{selected.kind==="edit"&&selected.snapshot&&<th>Sebelumnya</th>}<th>{selected.kind==="edit"?"Diajukan":"Data buku baru"}</th></tr></thead><tbody>
       {fields.map(field=>{const next=(selected.payload as BookData)[field.key];const previous=selected.snapshot?.[field.key];const changed=selected.kind==="edit"&&!!selected.snapshot&&JSON.stringify(previous)!==JSON.stringify(next);return <tr key={field.key} data-selected={changed||undefined}><th scope="row">{field.label}</th>{selected.kind==="edit"&&selected.snapshot&&<td>{format(field.key,previous)}</td>}<td>{format(field.key,next)}{changed&&<small>Diubah</small>}</td></tr>;})}
       </tbody></table></div>}
      {selected.status==="pending"?<>
       {error&&<p className="ls-ops-error" role="alert">{error}</p>}
       <div className="ls-ops-form"><label>Catatan peninjauan (wajib jika ditolak)<textarea rows={3} maxLength={400} value={notes[selected.id]??""} disabled={busyId!==null} onChange={event=>setNotes(previous=>({...previous,[selected.id]:event.target.value}))} placeholder="Alasan keputusan"/></label></div>
       <div className="ls-ops-dialog-actions"><Button variant="outline" disabled={busyId!==null} onClick={()=>setSelectedId(null)}>Batal</Button><Button variant="destructive" disabled={busyId!==null||!(notes[selected.id]??"").trim()} onClick={()=>void review(selected,"rejected")}>Tolak</Button><Button disabled={busyId!==null} onClick={()=>void review(selected,"approved")}>{busyId===selected.id?"Memproses...":"Setujui pengajuan"}</Button></div>
      </>:<><div className="ls-ops-detail-note"><strong>Keputusan: {statusOf(selected.status)}</strong><p>{selected.reviewed_at?date(selected.reviewed_at):"Waktu keputusan belum tercatat"}</p><p>{selected.review_note||"Tidak ada catatan."}</p></div><div className="ls-ops-dialog-actions"><Button variant="outline" onClick={()=>setSelectedId(null)}>Tutup</Button></div></>}
     </>}
    </DialogContent>
   </Dialog>
 </section>;
}
