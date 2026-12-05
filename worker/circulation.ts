import { addNotification } from "./notifications";
import { queueLoanCheckoutEmail, sendPendingCheckoutEmails } from "./loan-email";
import { calculateFineForLoan } from "./library-payments";
import {annotateLocalBorrowMinutes,checkoutBorrowDuration,ensureLocalBorrowTable,
  isLocalBorrowTestRequest,prepareLocalBorrowMarker} from "./local-two-minute-borrow";
/** Library circulation for physical books, same Worker auth/roles as the main API. */
type Db=D1Database;
type Member={id:number;display_name:string;email:string;role:"user"|"admin"|"owner"};
const success=(data:unknown,status=200)=>Response.json({success:true,...(typeof data==="object"&&data?data:{})},{status,headers:{"Cache-Control":"no-store"}});
const fail=(message:string,status=400)=>Response.json({success:false,message},{status,headers:{"Cache-Control":"no-store"}});
const number=(x:string):number=>/^\d+$/.test(x)?Number(x):NaN;
const DAY=86_400_000;
const staff=(u:Member)=>u.role==="admin"||u.role==="owner";
async function notifyActiveStaff(db:Db, loanId:number, bookTitle:string, borrower:Member, duration:number,trial=false):Promise<void>{
  const targets=await db.prepare(`SELECT DISTINCT u.id FROM users u
    LEFT JOIN owner_accounts oa ON oa.user_id=u.id
    WHERE u.must_complete_setup=0 AND u.id<>?
      AND (oa.user_id IS NOT NULL OR u.role='admin')
      AND lower(u.email) NOT IN ('owner@example.com','admin@example.com','rexxazstore@example.com')`)
    .bind(borrower.id).all<{id:number}>();
  for(const target of targets.results){
    try{
      await addNotification(db,target.id,loanId,"staff-loan-request",
        "Pengajuan peminjaman baru",
        `${borrower.display_name} mengajukan "${bookTitle}" selama ${trial?"2 menit (UJI LOKAL)":duration+" hari"}. Periksa menu Sirkulasi.`);
    }catch{
      console.error("Gagal mencatat notifikasi pengajuan untuk petugas.");
    }
  }
}
const sqlList=`SELECT l.id,l.book_id,l.user_id,l.copy_id,l.status,l.duration_days,l.approved_at,l.approved_by,l.requested_at,l.issued_at,l.due_at,l.returned_at,l.fine_idr,
 b.title,b.author,b.isbn,b.cover_url,b.category,u.display_name AS borrower,u.email AS borrower_email,
 c.copy_code FROM loan_requests l JOIN books b ON b.id=l.book_id JOIN users u ON u.id=l.user_id
 LEFT JOIN book_copies c ON c.id=l.copy_id`;
export async function circulationRoute(req:Request,env:Env,user:Member,url:URL):Promise<Response|null>{
 const db:Db=env.DB;
 const path=url.pathname,method=req.method;
 if(!path.startsWith("/api/loans") && path!=="/api/book-copies")return null;
 const isStaff=staff(user);
 if(method==="GET" && path==="/api/loans"){
  const where=isStaff&&url.searchParams.get("scope")==="all"?"":"WHERE l.user_id=?";
  const prepared=db.prepare(`${sqlList} ${where} ORDER BY l.requested_at DESC LIMIT 150`);
  const result=await (where?prepared.bind(user.id):prepared).all<{id:number}>();
  const data=await annotateLocalBorrowMinutes(db,req,url,result.results);
  return success({data});
 }
 // A loan QR holds only an identifier, never a login token. Always require
 // authenticated staff access and verify borrower/title before taking action.
 const lookup=path.match(/^\/api\/loans\/(\d+)$/);
 if(method==="GET"&&lookup){
  if(!isStaff)return fail("Hanya Owner atau Admin dapat memindai QR pengajuan.",403);
  const id=number(lookup[1]);
  if(!Number.isSafeInteger(id)||id<1)return fail("ID pengajuan tidak valid.");
  const row=await db.prepare(`${sqlList} WHERE l.id=?`).bind(id).first<{id:number}>();
  if(!row)return fail("Pengajuan tidak ditemukan.",404);
  const [data]=await annotateLocalBorrowMinutes(db,req,url,[row]);
  return success({data});
 }
 if(method==="POST" && path==="/api/loans"){
  if(user.role!=="user")return fail("Pengajuan pinjaman hanya untuk Anggota. Owner dan Admin memproses transaksi anggota.",403);
  const data=await req.json().catch(()=>null) as {book_id?:unknown;duration_days?:unknown;test_duration_minutes?:unknown}|null;
  const bookId=Number(data?.book_id),duration=Number(data?.duration_days??2);
  if(!Number.isInteger(bookId)||bookId<1)return fail("Pilih buku yang benar.");
  if(!Number.isInteger(duration)||duration<1||duration>7)return fail("Durasi peminjaman harus 1 sampai 7 hari.");
  const trialRequested=data?.test_duration_minutes!==undefined;
  if(trialRequested&&(data?.test_duration_minutes!==2||duration!==1))
    return fail("Hanya satu durasi uji 2 menit yang tersedia; durasi normal tetap 1–7 hari.");
  if(trialRequested&&!isLocalBorrowTestRequest(req,url))
    return fail("Peminjaman 2 menit hanya boleh digunakan langsung dari localhost.",403);
  const book=await db.prepare("SELECT title,stock,archived_at FROM books WHERE id=?").bind(bookId).first<{title:string;stock:number;archived_at:string|null}>();
  if(!book||book.archived_at)return fail("Buku tidak tersedia.",404);
  if(book.stock<1)return fail("Stok buku sedang habis.",409);
  const active=await db.prepare("SELECT count(*) AS n FROM loan_requests WHERE user_id=? AND status IN ('pending','active')")
   .bind(user.id).first<{n:number}>();
  if((active?.n??0)>=3)return fail("Maksimal tiga pengajuan/pinjaman aktif per anggota.",409);
  try{
   const now=Date.now();
   const insert=db.prepare("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)")
     .bind(user.id,bookId,duration,now);
   // The local test marker is inserted transactionally with its pending loan.
   // Normal loans never create or query this local-only marker table.
   if(trialRequested)await ensureLocalBorrowTable(db);
   const created=trialRequested?
     (await db.batch([insert,prepareLocalBorrowMarker(db,user.id,bookId,now)])):
     [await insert.run()];
   if(trialRequested&&created[1]?.meta.changes!==1)
     throw new Error("Gagal menyimpan durasi lokal 2 menit.");
   const loanId=Number(created[0].meta.last_row_id);
   try {
     await addNotification(db,user.id,loanId,"loan-requested",
       "Pengajuan peminjaman diterima","Pengajuan buku sudah tercatat. Tunggu konfirmasi petugas.");
   }catch { console.error("Gagal mencatat notifikasi pengajuan peminjam."); }
   try {
     await notifyActiveStaff(db,loanId,book.title,user,duration,trialRequested);
   }catch { console.error("Gagal mencari petugas untuk notifikasi pengajuan."); }
   return success({message:trialRequested?
     "Pengajuan uji 2 menit tercatat di localhost. Durasi dimulai saat petugas menyerahkan buku.":
     "Pengajuan tercatat. Tunggu persetujuan dan pemindaian QR oleh petugas.",id:loanId},201);
  }catch(error){if(error instanceof Error&&/UNIQUE|constraint/i.test(error.message))return fail("Kamu sudah mengajukan atau meminjam judul buku ini.",409);throw error;}
 }
 // First step: explicit staff approval. This does not change physical stock;
 // the actual book copy and due date are set only during QR checkout.
 const approve=path.match(/^\/api\/loans\/(\d+)\/approve$/);
 if(method==="POST"&&approve){
  if(!isStaff)return fail("Hanya Owner atau Admin dapat menyetujui pengajuan.",403);
  const loanId=number(approve[1]);
  if(!Number.isSafeInteger(loanId)||loanId<1)return fail("ID pengajuan tidak valid.");
  const now=Date.now();
  const approved=await db.prepare(`UPDATE loan_requests
    SET approved_at=?,approved_by=?
    WHERE id=? AND status='pending' AND approved_at IS NULL
      AND EXISTS(
        SELECT 1 FROM books b
        WHERE b.id=loan_requests.book_id AND b.archived_at IS NULL
          AND b.stock > (
            SELECT COUNT(*) FROM loan_requests other
            WHERE other.book_id=loan_requests.book_id
              AND other.id<>loan_requests.id
              AND other.status='pending' AND other.approved_at IS NOT NULL
          )
      )`).bind(now,user.id,loanId).run();
  if(!approved.meta.changes)return fail("Pengajuan sudah diproses atau stok tidak cukup untuk disetujui.",409);
  const recipient=await db.prepare("SELECT user_id FROM loan_requests WHERE id=?")
    .bind(loanId).first<{user_id:number}>();
  if(recipient){
    try{await addNotification(db,recipient.user_id,loanId,"loan-approved",
      "Pengajuan buku disetujui",
      "Pengajuanmu sudah disetujui petugas. Ambil buku setelah petugas melakukan scan QR.");}
    catch{console.error("Gagal mencatat notifikasi ACC peminjaman.");}
  }
  return success({message:"Pengajuan disetujui. Lanjutkan scan label QR saat buku fisik diserahkan.",approved_at:now});
 }
 const cancel=path.match(/^\/api\/loans\/(\d+)\/(cancel|reject)$/);
 if(method==="POST"&&cancel){
  const id=number(cancel[1]),reject=cancel[2]==="reject";
  if(reject&&!isStaff)return fail("Hanya petugas dapat menolak pengajuan.",403);
  const updated=await db.prepare(`UPDATE loan_requests SET status=? WHERE id=? AND status='pending' ${reject?"":"AND user_id=?"}`)
   .bind(...(reject?["rejected",id]:["cancelled",id,user.id])).run();
  if(!updated.meta.changes)return fail("Pengajuan tidak ditemukan atau sudah diproses.",409);
  const recipient=await db.prepare("SELECT user_id FROM loan_requests WHERE id=?").bind(id).first<{user_id:number}>();
  if(recipient){try{await addNotification(db,recipient.user_id,id,reject?"loan-rejected":"loan-cancelled",
   reject?"Pengajuan peminjaman ditolak":"Pengajuan peminjaman dibatalkan",
   reject?"Petugas telah menolak pengajuan bukumu.":"Pengajuan buku dibatalkan.");}catch{console.error("Gagal mencatat notifikasi pembatalan.");}}
  return success({message:reject?"Pengajuan ditolak.":"Pengajuan dibatalkan."});
 }
 if(method==="GET"&&path==="/api/book-copies"){
  if(!isStaff)return fail("Hanya petugas dapat melihat label QR buku.",403);
  const all=url.searchParams.get("scope")==="all";
  const bookId=number(url.searchParams.get("book_id")||"");
  if(!all && (!Number.isSafeInteger(bookId)||bookId<1))return fail("ID buku tidak valid.");
  const query=db.prepare(`SELECT c.id,c.book_id,c.copy_code,c.copy_number,c.retired_at,
      b.title,b.author,b.isbn,
      r.code AS rack_code,r.name AS rack_name,r.room AS rack_room,
      CASE WHEN EXISTS(
        SELECT 1 FROM loan_requests l WHERE l.copy_id=c.id AND l.status='active'
      ) THEN 1 ELSE 0 END AS borrowed
    FROM book_copies c
    JOIN books b ON b.id=c.book_id
    LEFT JOIN library_racks r ON r.id=c.rack_id
    ${all ? "" : "WHERE c.book_id=?"}
    ORDER BY b.title COLLATE NOCASE,c.copy_number LIMIT 1000`);
  const rows=await (all?query:query.bind(bookId)).all();
  return success({data:rows.results,limit:1000});
 }
 const checkout=path.match(/^\/api\/loans\/(\d+)\/checkout$/);
 if(method==="POST"&&checkout){
  if(!isStaff)return fail("Hanya petugas dapat menyerahkan buku.",403);
  const loanId=number(checkout[1]);
  const raw=await req.json().catch(()=>null) as {copy_code?:unknown}|null;
  const code=typeof raw?.copy_code==="string"?raw.copy_code.trim().toUpperCase():"";
  if(!/^LSB-\d{6}-\d{4,5}$/.test(code))return fail("Kode eksemplar tidak valid.");
  const copy=await db.prepare("SELECT id,book_id FROM book_copies WHERE copy_code=? AND retired_at IS NULL").bind(code).first<{id:number;book_id:number}>();
  const loan=await db.prepare("SELECT id,book_id,duration_days,status,approved_at FROM loan_requests WHERE id=?").bind(loanId)
   .first<{id:number;book_id:number;duration_days:number;status:string;approved_at:number|null}>();
  if(!copy||!loan||copy.book_id!==loan.book_id||loan.status!=="pending")
    return fail("QR tidak sesuai buku atau pengajuan sudah diproses.",409);
  if(loan.approved_at===null)return fail("ACC pengajuan terlebih dahulu sebelum scan QR buku.",409);
  const now=Date.now();
  const timing=await checkoutBorrowDuration(db,req,url,loan.id,loan.duration_days,now);
  try{
   const updated=await db.prepare(`UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=? WHERE id=? AND status='pending'`)
     .bind(copy.id,now,timing.dueAt,loanId).run();
   if(!updated.meta.changes)return fail("Pengajuan sudah diproses.",409);
   const issued=await db.prepare("SELECT user_id FROM loan_requests WHERE id=?").bind(loanId).first<{user_id:number}>();
   if(issued){try{await addNotification(db,issued.user_id,loanId,"loan-active",
     "Peminjaman buku berhasil",`Buku telah diserahkan. Durasi pinjaman ${timing.display}.`);
   }catch{console.error("Gagal mencatat notifikasi peminjaman.");}}
   try {
     // Physical checkout is successful independently of the email provider.
     // Persist once; Cron retries the receipt if EmailJS is unavailable.
     await queueLoanCheckoutEmail(db,loanId,now);
     await sendPendingCheckoutEmails(env,Date.now(),loanId,url.origin);
   }catch{console.error("Gagal menyiapkan email bukti pinjam; periksa migrasi 0026.");}
   return success({message:timing.testTwoMinutes?
     "Buku uji diserahkan. Tenggat 2 menit dimulai sekarang (hanya localhost).":
     "Buku fisik telah diserahkan. Stok otomatis berkurang.",due_at:timing.dueAt});
  }catch(error){if(error instanceof Error&&/stock|copy|UNIQUE|constraint/i.test(error.message))return fail("Eksemplar sedang dipinjam atau stok tidak tersedia.",409);throw error;}
 }
 // Preview before confirmation: scanning a QR alone never returns a book.
 if(method==="GET"&&path==="/api/loans/return-preview"){
  if(!isStaff)return fail("Hanya Owner atau Admin dapat memeriksa pengembalian.",403);
  const code=(url.searchParams.get("copy_code")||"").trim().toUpperCase();
  if(!/^LSB-\d{6}-\d{4,5}$/.test(code))return fail("Kode QR tidak valid.");
  const row=await db.prepare(`SELECT l.id,l.book_id,l.user_id,l.due_at,
      b.title,u.display_name AS borrower,c.copy_code
    FROM loan_requests l
    JOIN book_copies c ON c.id=l.copy_id
    JOIN books b ON b.id=l.book_id
    JOIN users u ON u.id=l.user_id
    WHERE c.copy_code=? AND l.status='active'`).bind(code).first<{
      id:number;book_id:number;user_id:number;due_at:number;title:string;borrower:string;copy_code:string
    }>();
  if(!row)return fail("Tidak ada pinjaman aktif untuk label QR ini.",404);
  const lateDays=Math.max(0,Math.ceil((Date.now()-row.due_at)/DAY));
  return success({data:{...row,late_days:lateDays,fine_idr_estimate:await calculateFineForLoan(db,req,url,row.id,row.due_at)}});
 }
 if(method==="POST"&&path==="/api/loans/return"){
  if(!isStaff)return fail("Hanya petugas dapat mengonfirmasi pengembalian.",403);
  const raw=await req.json().catch(()=>null) as {copy_code?:unknown}|null;
  const code=typeof raw?.copy_code==="string"?raw.copy_code.trim().toUpperCase():"";
  if(!/^LSB-\d{6}-\d{4,5}$/.test(code))return fail("Kode QR buku tidak valid.");
  const active=await db.prepare(`SELECT l.id,l.due_at FROM loan_requests l JOIN book_copies c ON c.id=l.copy_id
   WHERE c.copy_code=? AND l.status='active'
    AND NOT EXISTS (SELECT 1 FROM book_change_requests proposal
      WHERE proposal.loan_id=l.id AND proposal.kind='damage' AND proposal.status='pending')`).bind(code).first<{id:number;due_at:number}>();
  if(!active)return fail("Tidak ada pinjaman aktif untuk eksemplar ini.",404);
  const now=Date.now();
  const lateDays=Math.max(0,Math.ceil((now-active.due_at)/DAY));
  const inspection=await db.prepare("SELECT MIN(created_at) AS received_at FROM book_change_requests "+
     "WHERE loan_id=? AND kind='damage'").bind(active.id).first<{received_at:number|null}>();
  const fine=await calculateFineForLoan(db,req,url,active.id,active.due_at,inspection?.received_at??now); // Stop at physical receipt, not Owner review
  const updated=await db.prepare("UPDATE loan_requests SET status='returned',returned_at=?,fine_idr=? "+
     "WHERE id=? AND status='active' AND NOT EXISTS "+
     "(SELECT 1 FROM book_change_requests proposal WHERE proposal.loan_id=loan_requests.id "+
     "AND proposal.kind='damage' AND proposal.status='pending')")
   .bind(now,fine,active.id).run();
  if(!updated.meta.changes)return fail("Buku sudah dikembalikan.",409);
  const returned=await db.prepare("SELECT user_id FROM loan_requests WHERE id=?").bind(active.id).first<{user_id:number}>();
  if(returned){try{await addNotification(db,returned.user_id,active.id,"loan-returned",
    "Buku berhasil dikembalikan", "Pengembalian sudah dikonfirmasi petugas. Terima kasih!");}
    catch{console.error("Gagal mencatat notifikasi pengembalian.");}}
  return success({message:"Pengembalian tercatat. Stok tersedia otomatis bertambah.",late_days:lateDays,fine_idr:fine});
 }
 return fail("Endpoint sirkulasi tidak ditemukan.",404);
}
