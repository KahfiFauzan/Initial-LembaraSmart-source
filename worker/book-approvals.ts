import {parseBook, type BookInput} from "./book-validation";
import {memberCirculationRoute} from "./member-circulation";

type Actor={id:number;display_name:string;email:string;role:"owner"|"admin"|"user"};
type Proposal={
  id:number;kind:"add"|"edit"|"damage";book_id:number|null;loan_id:number|null;
  proposed_by:number;payload_json:string;snapshot_json:string|null;status:string;
  created_at:number;review_note:string;reviewed_by:number|null;reviewed_at:number|null;
};
type Snapshot = BookInput & { archived_at:string|null };
const ok=(data:Record<string,unknown>,status=200)=>Response.json({success:true,...data},{
  status,headers:{"Cache-Control":"private, no-store"}
});
const fail=(message:string,status=400)=>Response.json({success:false,message},{
  status,headers:{"Cache-Control":"no-store"}
});
const staff=(actor:Actor)=>actor.role==="owner"||actor.role==="admin";
const goodId=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0;
const positive=(n:string)=>/^[1-9]\d*$/.test(n)&&Number.isSafeInteger(Number(n));

function snapshot(book:Snapshot):Snapshot {
  return {
    title:book.title,author:book.author,isbn:book.isbn,category:book.category,
    stock:book.stock,synopsis:book.synopsis,page_count:book.page_count,
    replacement_price_idr:book.replacement_price_idr,archived_at:book.archived_at
  };
}
async function getBook(db:D1Database,id:number):Promise<Snapshot|null> {
  return db.prepare("SELECT title,author,isbn,category,stock,synopsis,page_count,"+
    "replacement_price_idr,archived_at FROM books WHERE id=?")
    .bind(id).first<Snapshot>();
}
const fields=(data:BookInput)=>[
  data.title,data.author,data.isbn,data.category,data.stock,data.synopsis,
  data.page_count,data.replacement_price_idr
];
const errorMessage=(cause:unknown)=>cause instanceof Error && /UNIQUE|constraint|FOREIGN KEY|stock/i.test(cause.message)
  ?"Data buku sudah berubah, ISBN sudah dipakai, atau stok tidak valid. Periksa data terbaru.":null;

async function stageDamage(request:Request,env:Env,user:Actor,loanId:number):Promise<Response> {
  const input=await request.json().catch(()=>null) as {notes?:unknown;physically_received?:unknown}|null;
  const notes=typeof input?.notes==="string"?input.notes.trim():"";
  if(input?.physically_received!==true||notes.length<5||notes.length>500)
    return fail("Petugas harus menerima buku fisik dan mencatat kerusakan (5–500 karakter).");
  const loan=await env.DB.prepare(
    "SELECT l.id,l.status,b.replacement_price_idr FROM loan_requests l "+
    "JOIN books b ON b.id=l.book_id WHERE l.id=?"
  ).bind(loanId).first<{status:string;replacement_price_idr:number|null}>();
  if(!loan||loan.status!=="active")return fail("Laporan kerusakan hanya untuk peminjaman aktif.",409);
  // Admin may report damage at inspection; fixed Rp150.000 billing begins only after Owner approves.
  const other=await env.DB.prepare("SELECT "+
    "(SELECT COUNT(*) FROM book_loss_cases WHERE loan_id=?) loss,"+
    "(SELECT COUNT(*) FROM book_damage_cases WHERE loan_id=?) damage")
    .bind(loanId,loanId).first<{loss:number;damage:number}>();
  if(other?.loss||other?.damage)return fail("Buku sudah memiliki laporan kerusakan/kehilangan.",409);
  try{
    const r=await env.DB.prepare("INSERT INTO book_change_requests "+
      "(kind,loan_id,proposed_by,payload_json,created_at) VALUES ('damage',?,?,?,?)")
      .bind(loanId,user.id,JSON.stringify({notes,physically_received:true}),Date.now()).run();
    return ok({id:r.meta.last_row_id,
      message:"Laporan buku rusak diajukan ke Owner. Tagihan belum dibuat sebelum persetujuan."},201);
  }catch(cause){
    if(errorMessage(cause))return fail("Laporan kerusakan ini sudah menunggu persetujuan Owner.",409);
    throw cause;
  }
}

export async function bookApprovalsRoute(
  request:Request,env:Env,user:Actor,url:URL
):Promise<Response|null> {
  const path=url.pathname,method=request.method,db=env.DB;
  const adminDamage=path.match(/^\/api\/loans\/([1-9]\d*)\/damage-report$/);
  // Intercept only Admin reporting. Owner's direct inspection path stays available.
  if(method==="POST"&&adminDamage&&user.role==="admin"){
    if(!positive(adminDamage[1]))return fail("Nomor peminjaman tidak valid.");
    return stageDamage(request,env,user,Number(adminDamage[1]));
  }
  if(!path.startsWith("/api/book-proposals"))return null;
  if(!staff(user))return fail("Hanya petugas yang dapat mengakses pengajuan.",403);

  if(method==="GET"&&path==="/api/book-proposals"){
    const base="SELECT p.id,p.kind,p.book_id,p.loan_id,p.proposed_by,p.payload_json,"+
      "p.snapshot_json,p.status,p.review_note,p.reviewed_by,p.reviewed_at,p.created_at,"+
      "u.display_name AS proposer_name,u.email AS proposer_email,"+
      "COALESCE(b.title,lb.title) AS existing_title FROM book_change_requests p "+
      "JOIN users u ON u.id=p.proposed_by "+
      "LEFT JOIN books b ON b.id=p.book_id "+
      "LEFT JOIN loan_requests l ON l.id=p.loan_id "+
      "LEFT JOIN books lb ON lb.id=l.book_id ";
    const own=user.role==="admin";
    const q=db.prepare(base+(own?"WHERE p.proposed_by=? ":"")+
      "ORDER BY CASE WHEN p.status='pending' THEN 0 ELSE 1 END, p.created_at DESC LIMIT 100");
    const rows=await(own?q.bind(user.id):q).all();
    return ok({data:rows.results.map((p)=> {
      const row=p as unknown as Proposal;
      return {...p,payload:JSON.parse(row.payload_json),snapshot:row.snapshot_json?JSON.parse(row.snapshot_json):null,
        payload_json:undefined,snapshot_json:undefined};
    })});
  }
  if(method==="POST"&&path==="/api/book-proposals"){
    if(user.role!=="admin")return fail("Owner mengelola buku langsung; pengajuan hanya dari Admin.",403);
    const input=await request.json().catch(()=>null) as {kind?:unknown;book_id?:unknown;book?:unknown}|null;
    const kind=input?.kind;
    if(kind!=="add"&&kind!=="edit")return fail("Jenis pengajuan harus add atau edit.");
    const parsed=parseBook(input?.book);
    if(!parsed.value)return fail(parsed.message||"Data buku tidak valid.");
    const book=parsed.value;
    let bookId:number|null=null;
    let old:string|null=null;
    if(kind==="edit"){
      bookId=input?.book_id as number;
      if(!goodId(bookId))return fail("Pilih buku yang akan diedit.");
      const current=await getBook(db,bookId);
      if(!current)return fail("Buku tidak ditemukan.",404);
      if(current.archived_at!==null)return fail("Tidak dapat mengedit buku yang diarsipkan.",409);
      old=JSON.stringify(snapshot(current));
      if(JSON.stringify({...book,archived_at:current.archived_at})===old)
        return fail("Tidak ada perubahan data untuk diajukan.",409);
    }
    try{
      const result=await db.prepare("INSERT INTO book_change_requests "+
        "(kind,book_id,proposed_by,payload_json,snapshot_json,created_at) VALUES(?,?,?,?,?,?)")
        .bind(kind,bookId,user.id,JSON.stringify(book),old,Date.now()).run();
      return ok({id:result.meta.last_row_id,
        message:"Pengajuan diterima dan menunggu persetujuan Owner. Data buku belum berubah."},201);
    }catch(cause){if(errorMessage(cause))return fail("Pengajuan gagal karena data tidak valid.",409);throw cause;}
  }

  const review=path.match(/^\/api\/book-proposals\/([1-9]\d*)\/review$/);
  if(method==="POST"&&review){
    if(user.role!=="owner")return fail("Hanya Owner yang boleh menyetujui pengajuan.",403);
    if(!positive(review[1]))return fail("ID pengajuan tidak valid.");
    const id=Number(review[1]);
    const body=await request.json().catch(()=>null) as {decision?:unknown;note?:unknown}|null;
    const decision=body?.decision;
    const note=typeof body?.note==="string"?body.note.trim():"";
    if(!["approved","rejected"].includes(String(decision))||note.length>400)
      return fail("Pilih setujui/tolak dan isi catatan maksimal 400 karakter.");
    if(decision==="rejected"&&!note)return fail("Tuliskan alasan penolakan pengajuan.");
    const change=await db.prepare("SELECT * FROM book_change_requests WHERE id=?")
      .bind(id).first<Proposal>();
    if(!change)return fail("Pengajuan tidak ditemukan.",404);
    if(change.status!=="pending")return fail("Pengajuan sudah ditinjau sebelumnya.",409);
    const reviewed=Date.now();
    if(decision==="rejected"){
      const rejected=await db.prepare("UPDATE book_change_requests "+
        "SET status='rejected',review_note=?,reviewed_by=?,reviewed_at=? "+
        "WHERE id=? AND status='pending'").bind(note,user.id,reviewed,id).run();
      if(!rejected.meta.changes)return fail("Pengajuan sudah diproses.",409);
      return ok({message:"Pengajuan ditolak. Data asli tidak diubah."});
    }
    if(change.kind==="damage"){
      const data=JSON.parse(change.payload_json) as {notes:string;physically_received:true};
      if(!change.loan_id)return fail("Pengajuan kerusakan tidak valid.",409);
      // Owner authorizes the EXISTING stock, physical damage and billing rules.
      // The created_at timestamp is trusted server-side inspection time.
      const internal=new Request(new URL("/api/loans/"+change.loan_id+"/damage-report",url),{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({notes:data.notes,physically_received:true})
      });
      const applied=await memberCirculationRoute(internal,env,user,new URL(internal.url),change.created_at);
      if(!applied||!applied.ok){
        const body=await applied?.json().catch(()=>null) as {message?:string}|null;
        return fail(body?.message||"Laporan tidak dapat disetujui; periksa status buku terbaru.",409);
      }
      await db.prepare("UPDATE book_change_requests SET status='approved',"+
        "review_note=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status='pending'")
        .bind(note,user.id,reviewed,id).run();
      return ok({message:"Kerusakan disetujui Owner. Tagihan penggantian sekarang tercatat."});
    }
    const parsed=parseBook(JSON.parse(change.payload_json));
    if(!parsed.value)return fail("Data pengajuan tidak valid. Tolak dan ajukan ulang.",409);
    const book=parsed.value;
    try{
      if(change.kind==="add"){
        // Transactional D1 batch: new book and review receipt commit together.
        const results=await db.batch([
          db.prepare("INSERT INTO books"+
            "(title,author,isbn,category,stock,synopsis,page_count,replacement_price_idr) "+
            "VALUES(?,?,?,?,?,?,?,?)").bind(...fields(book)),
          db.prepare("UPDATE book_change_requests "+
            "SET status='approved',review_note=?,reviewed_by=?,reviewed_at=? "+
            "WHERE id=? AND status='pending'").bind(note,user.id,reviewed,id),
        ]);
        if(!results[0].meta.changes||!results[1].meta.changes)
          return fail("Pengajuan sudah diproses atau stok/ISBN berubah.",409);
        return ok({message:"Owner menyetujui buku baru. Buku masuk ke katalog."});
      }
      if(change.kind==="edit"&&change.book_id&&change.snapshot_json){
        const original=JSON.parse(change.snapshot_json) as Snapshot;
        const current=await getBook(db,change.book_id);
        if(!current||JSON.stringify(snapshot(current))!==JSON.stringify(original)){
          return fail("Data buku berubah sejak diajukan. Admin harus membuat pengajuan baru.",409);
        }
        // Compare old fields in the UPDATE to prevent stale stock from winning
        // over a new checkout or book edit before review.
        const before=fields(original);
        const results=await db.batch([
          db.prepare("UPDATE books SET "+
            "title=?,author=?,isbn=?,category=?,stock=?,synopsis=?,page_count=?,"+
            "replacement_price_idr=?,updated_at=CURRENT_TIMESTAMP "+
            "WHERE id=? AND title=? AND author=? AND isbn=? AND category=? AND stock=? "+
            "AND synopsis=? AND page_count IS ? AND replacement_price_idr IS ? AND archived_at IS ?")
            .bind(...fields(book),change.book_id,...before,original.archived_at),
          db.prepare("UPDATE book_change_requests "+
            "SET status='approved',review_note=?,reviewed_by=?,reviewed_at=? "+
            "WHERE id=? AND status='pending'").bind(note,user.id,reviewed,id),
        ]);
        if(!results[0].meta.changes||!results[1].meta.changes)
          return fail("Data berubah saat disetujui. Periksa katalog sebelum melanjutkan.",409);
        return ok({message:"Owner menyetujui perubahan buku. Katalog telah diperbarui."});
      }
      return fail("Jenis pengajuan tidak dikenali.",409);
    }catch(cause){
      const msg=errorMessage(cause);
      if(msg)return fail(msg,409);
      throw cause;
    }
  }
  return fail("Endpoint pengajuan tidak tersedia.",404);
}
