import {useCallback,useEffect,useState} from "react";
import {api,jsonRequest} from "../../shared/api";
import "./OwnerBookApprovals.css";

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
     await load();
     if(decision==="approved"){
       onApproved();
       window.dispatchEvent(new Event("ls-book-approval-updated"));
     }
   }catch(cause){setError(cause instanceof Error?cause.message:"Gagal meninjau pengajuan.");}
   finally{setBusyId(null);}
 }
 const pending=rows.filter(row=>row.status==="pending");
 const reviewed=rows.filter(row=>row.status!=="pending");
 return <section className="owner-book-approvals" aria-labelledby="owner-book-approvals-title">
   <header className="owner-book-approvals-heading">
     <div><span>PERSETUJUAN KHUSUS OWNER</span>
       <h2 id="owner-book-approvals-title">Pengajuan dari Admin</h2>
       <p>Periksa buku baru, perubahan koleksi, dan laporan kerusakan sebelum data atau tagihan berlaku.</p></div>
     <button type="button" onClick={()=>void load()} disabled={loading||busyId!==null}>
       {loading?"Memuat...":"Perbarui pengajuan"}
     </button>
   </header>
   {error&&<p className="owner-book-approvals-error" role="alert">{error}</p>}
   {message&&<p className="owner-book-approvals-success" role="status">{message}</p>}
   <div className="owner-book-approvals-summary">
     <strong>{loading?"—":pending.length}</strong>
     <span>pengajuan menunggu keputusan Owner</span>
   </div>
   {loading?<p className="owner-book-approvals-empty">Memuat pengajuan...</p>:
     pending.length===0?<p className="owner-book-approvals-empty">Tidak ada pengajuan baru untuk disetujui.</p>:
     <div className="owner-book-approvals-list">
       {pending.map(item=>{
         const book=item.kind==="damage"?null:item.payload as BookData;
         const damage=item.kind==="damage"?item.payload as {notes:string}:null;
         return <article className="owner-book-approvals-item" key={item.id}>
           <div className="owner-book-approvals-meta">
             <span className="owner-book-approvals-type">{label(item.kind)}</span>
             <span>#{item.id} · {date(item.created_at)}</span>
           </div>
           <h3>{item.kind==="add"?book?.title:(item.existing_title||"Buku #"+item.book_id)}</h3>
           <p className="owner-book-approvals-proposer">
             Pengaju: <strong>{item.proposer_name}</strong> · {item.proposer_email}
           </p>
           {book&&<div className="owner-book-approvals-details">
             <p><span>Penulis</span><strong>{book.author}</strong></p>
             <p><span>ISBN</span><strong>{book.isbn}</strong></p>
             <p><span>Kategori</span><strong>{book.category}</strong></p>
             <p><span>Stok tersedia</span><strong>{book.stock}</strong></p>
             <p><span>Halaman</span><strong>{book.page_count??"Belum dicatat"}</strong></p>
             <p><span>Harga penggantian</span><strong>{book.replacement_price_idr!==null?
               "Rp"+book.replacement_price_idr.toLocaleString("id-ID"):"Belum dicatat"}</strong></p>
             {book.synopsis&&<p className="owner-book-approvals-long">
               <span>Sinopsis</span><strong>{book.synopsis}</strong>
             </p>}
             {item.kind==="edit"&&item.snapshot&&
               <div className="owner-book-approvals-diff">
                 <b>Perubahan yang diajukan:</b>
                 {Object.entries(book).filter(([key,value])=>
                   item.snapshot && JSON.stringify(value)!==JSON.stringify(
                     item.snapshot[key as keyof BookData]
                   )).map(([key,value])=><p key={key}>
                     <span>{key.replaceAll("_"," ")}</span>
                     <small>{String(item.snapshot?.[key as keyof BookData]??"—")}</small>
                     <strong>{String(value??"—")}</strong>
                   </p>)}
               </div>}
           </div>}
           {damage&&<div className="owner-book-approvals-damage">
             <strong>Pinjaman #{item.loan_id}</strong>
             <p>{damage.notes}</p>
             <small>Kerusakan dilaporkan setelah buku diterima Admin. Tagihan belum dibuat.
               Jika disetujui, biaya dihitung menggunakan harga penggantian yang tersimpan di database.</small>
           </div>}
           <label className="owner-book-approvals-note">
             Catatan peninjauan (wajib jika ditolak)
             <textarea rows={2} maxLength={400} value={notes[item.id]??""}
               onChange={event=>setNotes(previous=>({...previous,[item.id]:event.target.value}))}
               placeholder="Misalnya: ISBN sudah benar; stok sesuai pemeriksaan fisik" />
           </label>
           <div className="owner-book-approvals-buttons">
             <button type="button" className="owner-book-approvals-approve"
               disabled={busyId!==null} onClick={()=>void review(item,"approved")}>
               {busyId===item.id?"Memproses...":"Setujui pengajuan"}
             </button>
             <button type="button" className="owner-book-approvals-reject"
               disabled={busyId!==null||!(notes[item.id]??"").trim()}
               onClick={()=>void review(item,"rejected")}>Tolak</button>
           </div>
         </article>;
       })}
     </div>}
   {reviewed.length>0&&<details className="owner-book-approvals-history">
     <summary>Riwayat keputusan ({reviewed.length})</summary>
     <div>{reviewed.slice(0,15).map(item=><div key={item.id}>
       <strong>{label(item.kind)} — {item.existing_title??(item.kind==="damage"?"Pinjaman #"+item.loan_id:(item.payload as BookData).title)}</strong>
       <span>{item.status==="approved"?"Disetujui":"Ditolak"} · {item.reviewed_at?date(item.reviewed_at):""}</span>
       {item.review_note&&<small>{item.review_note}</small>}
     </div>)}</div>
   </details>}
 </section>;
}
