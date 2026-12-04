import { addNotification } from "./notifications";

/** Append-only physical copy incident history. Old LSB IDs never get reused. */
type StaffMember = { id: number; role: "owner"|"admin"|"user"; display_name: string; email: string };
type IncidentRow = {
  id: number; copy_id: number; book_id: number; loan_id: number|null;
  kind: "lost"|"damaged"; status: "pending"|"confirmed"|"rejected"|"replaced";
  reported_by: number; report_note: string; reported_at: number;
  verified_by: number|null; verified_at: number|null; decision_note: string;
  replaced_at: number|null; replaced_by: number|null;
  replacement_copy_id: number|null; replacement_isbn: string|null;
  isbn_override_reason: string; copy_code: string; book_title: string;
  book_isbn: string; borrower: string|null; reporter: string;
  replacement_copy_code: string|null; copy_retired_at: number|null;
};
const reply=(data:Record<string,unknown>,status=200)=>Response.json(
  {success:true,...data},{status,headers:{"Cache-Control":"no-store"}}
);
const reject=(message:string,status=400)=>Response.json(
  {success:false,message},{status,headers:{"Cache-Control":"no-store"}}
);
const goodId=(value:string)=>/^[1-9]\d{0,12}$/.test(value)?Number(value):NaN;
const isStaff=(user:StaffMember)=>user.role==="owner"||user.role==="admin";
const isbnValue=(raw:unknown)=>typeof raw==="string"
  ? raw.trim().replace(/[\s-]/g,"") : "";
const safeText=(raw:unknown,min:number,max:number)=>{
  if(typeof raw!=="string")return null;
  const value=raw.trim();
  return value.length>=min&&value.length<=max?value:null;
};
const incidentList=`SELECT i.id,i.copy_id,c.book_id,i.loan_id,
 i.kind,i.status,i.report_note,i.reported_by,i.reported_at,i.verified_by,i.verified_at,
 i.decision_note,i.replaced_at,i.replaced_by,i.replacement_copy_id,i.replacement_isbn,
 i.isbn_override_reason,c.copy_code,c.retired_at AS copy_retired_at,
 b.title AS book_title,b.isbn AS book_isbn,
 u.display_name AS reporter, borrower.display_name AS borrower,
 replacement.copy_code AS replacement_copy_code
 FROM copy_incidents i
 JOIN book_copies c ON c.id=i.copy_id
 JOIN books b ON b.id=c.book_id
 JOIN users u ON u.id=i.reported_by
 LEFT JOIN loan_requests l ON l.id=i.loan_id
 LEFT JOIN users borrower ON borrower.id=l.user_id
 LEFT JOIN book_copies replacement ON replacement.id=i.replacement_copy_id`;

async function notifyStaff(db:D1Database, id:number, loanId:number|null, name:string, code:string, kind:string){
  const users=await db.prepare(`SELECT DISTINCT u.id FROM users u
    LEFT JOIN owner_accounts a ON a.user_id=u.id
    WHERE u.must_complete_setup=0
      AND (u.role='admin' OR a.user_id IS NOT NULL)
      AND lower(u.email) NOT IN
        ('owner@example.com','admin@example.com','rexxazstore@example.com')`)
    .all<{id:number}>();
  for(const target of users.results){
    try{await addNotification(db,target.id,loanId,"inventory-incident-"+id,
      "Laporan buku "+(kind==="lost"?"hilang":"rusak"),
      name+' melaporkan eksemplar '+code+'. Periksa menu Inventaris / Hilang-Rusak.');}
    catch{console.error("Notifikasi laporan inventaris tidak tersimpan.");}
  }
}

async function notifyBorrower(db:D1Database,loanId:number|null,kind:string,title:string,body:string){
  if(!loanId)return;
  try{
    const row=await db.prepare("SELECT user_id FROM loan_requests WHERE id=?")
      .bind(loanId).first<{user_id:number}>();
    if(row)await addNotification(db,row.user_id,loanId,kind,title,body);
  }catch{console.error("Notifikasi kondisi buku tidak tersimpan.");}
}

export async function inventoryIncidentRoute(
  request:Request,env:Env,user:StaffMember,url:URL
):Promise<Response|null>{
  const path=url.pathname;
  if(path!=="/api/inventory/incidents"&&!path.startsWith("/api/inventory/incidents/"))return null;
  const db=env.DB,method=request.method;
  const staff=isStaff(user);

  if(method==="GET"&&path==="/api/inventory/incidents"){
    const where=staff?"":"WHERE i.reported_by=? OR (l.user_id=? AND i.loan_id IS NOT NULL)";
    const q=db.prepare(`${incidentList} ${where} ORDER BY i.reported_at DESC,i.id DESC LIMIT 200`);
    const data=await (staff?q:q.bind(user.id,user.id)).all<IncidentRow>();
    return reply({data:data.results});
  }

  if(method==="POST"&&path==="/api/inventory/incidents"){
    const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
    const code=typeof body?.copy_code==="string"?body.copy_code.trim().toUpperCase():"";
    const kind=body?.kind;
    const reportNote=safeText(body?.note,8,1000);
    if(!/^LSB-\d{6}-\d{4,5}$/.test(code))return reject("Masukkan kode LSB buku fisik yang valid.");
    if(kind!=="lost"&&kind!=="damaged")return reject("Pilih kondisi: Hilang atau Rusak.");
    if(!reportNote)return reject("Jelaskan kejadian dalam 8–1000 karakter.");

    const copy=await db.prepare(`SELECT c.id,c.book_id,c.retired_at,c.condition_state,
      b.title,b.stock,
      l.id AS loan_id,l.user_id AS borrower_id
      FROM book_copies c JOIN books b ON b.id=c.book_id
      LEFT JOIN loan_requests l ON l.copy_id=c.id AND l.status='active'
      WHERE c.copy_code=?`).bind(code).first<{
        id:number;book_id:number;retired_at:number|null;condition_state:string;
        title:string;stock:number;loan_id:number|null;borrower_id:number|null
      }>();
    if(!copy)return reject("Kode eksemplar tidak ditemukan.",404);
    if(copy.retired_at!==null||copy.condition_state!=="good")
      return reject("Buku ini sudah ditarik/diproses. Lihat riwayat inventaris.",409);
    if(!staff && (copy.borrower_id!==user.id||copy.loan_id===null))
      return reject("Anggota hanya dapat melaporkan buku yang sedang dipinjamnya sendiri.",403);

    try{
      const inserted=await db.prepare(`INSERT INTO copy_incidents
        (copy_id,loan_id,kind,report_note,reported_by,reported_at)
        VALUES(?,?,?,?,?,?)`)
        .bind(copy.id,copy.loan_id,kind,reportNote,user.id,Date.now()).run();
      const id=Number(inserted.meta.last_row_id);
      if(!staff)await notifyStaff(db,id,copy.loan_id,user.display_name,code,kind);
      else if(copy.loan_id)await notifyBorrower(db,copy.loan_id,"inventory-report-"+id,
        "Laporan kondisi buku dicatat",
        "Petugas melaporkan buku "+copy.title+". Keputusan akan dicatat oleh Owner/Admin.");
      return reply({id,message:"Laporan dicatat. Eksemplar diblokir dari peminjaman baru hingga diverifikasi."},201);
    }catch(error){
      if(error instanceof Error&&/constraint|unique|incident|retired/i.test(error.message))
        return reject("Eksemplar sudah memiliki laporan terbuka atau tidak tersedia.",409);
      throw error;
    }
  }

  const action=path.match(/^\/api\/inventory\/incidents\/([1-9]\d{0,12})\/(confirm|reject|replace)$/);
  if(!action||method!=="POST")return reject("Endpoint inventaris tidak ditemukan.",404);
  if(!staff)return reject("Hanya Owner atau Admin boleh memproses laporan inventaris.",403);
  const id=goodId(action[1]);
  if(!Number.isSafeInteger(id))return reject("Nomor laporan tidak valid.");
  const op=action[2];
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
  if(!body)return reject("Isi permintaan tidak valid.");
  const incident=await db.prepare(`${incidentList} WHERE i.id=?`)
    .bind(id).first<IncidentRow>();
  if(!incident)return reject("Laporan inventaris tidak ditemukan.",404);

  if(op==="reject"||op==="confirm"){
    if(incident.status!=="pending")return reject("Laporan sudah diproses.",409);
    const note=safeText(body.note,op==="reject"?5:0,1000);
    if(note===null)return reject(op==="reject"
      ?"Alasan penolakan harus 5–1000 karakter."
      :"Catatan keputusan maksimal 1000 karakter.");
    try{
      const updated=await db.prepare(`UPDATE copy_incidents
        SET status=?,verified_by=?,verified_at=?,decision_note=?
        WHERE id=? AND status='pending'`)
        .bind(op==="confirm"?"confirmed":"rejected",user.id,Date.now(),note,id).run();
      if(!updated.meta.changes)return reject("Laporan sudah diproses.",409);
      await notifyBorrower(db,incident.loan_id,"inventory-decision-"+id,
        op==="confirm"?"Buku hilang/rusak terverifikasi":"Laporan kondisi buku ditolak",
        op==="confirm"
          ?"Eksemplar "+incident.copy_code+" ditarik dari inventaris. Riwayat pinjaman tetap disimpan."
          :"Petugas menolak laporan atas "+incident.copy_code+". Hubungi perpustakaan jika perlu.");
      return reply({message:op==="confirm"
        ?"Laporan dikonfirmasi. Buku lama ditarik dan stok disesuaikan tanpa menghapus riwayat."
        :"Laporan ditolak. Buku dapat diproses kembali sesuai status peminjaman."});
    }catch(error){
      if(error instanceof Error&&/constraint|mismatch|stock|retired|incident|loan/i.test(error.message))
        return reject("Kondisi eksemplar berubah. Periksa status pinjaman dan coba lagi.",409);
      throw error;
    }
  }

  // Replacement: ISBN must match the original edition by default. Owner only
  // can authorize a different edition, with a written reason kept in history.
  if(incident.status!=="confirmed")return reject("Konfirmasi hilang/rusak terlebih dahulu sebelum penggantian.",409);
  const isbn=isbnValue(body.isbn);
  if(!/^\d{10}$|^\d{13}$/.test(isbn))return reject("ISBN pengganti harus 10 atau 13 digit.");
  const canonical=isbnValue(incident.book_isbn);
  const different=isbn!==canonical;
  const reason=safeText(body.override_reason,12,1000);
  if(different&&user.role!=="owner")return reject("ISBN berbeda hanya boleh disetujui Owner.",403);
  if(different&&!reason)return reject("ISBN berbeda: Owner wajib mengisi alasan minimal 12 karakter.");
  const replacementNote=safeText(body.note,0,1000);
  if(replacementNote===null)return reject("Catatan penggantian maksimal 1000 karakter.");

  const previous=await db.prepare(`SELECT COALESCE(MAX(copy_number),0) AS max_number
    FROM book_copies WHERE book_id=?`).bind(incident.book_id)
    .first<{max_number:number}>();
  const maxNumber=previous?.max_number??0;
  const now=Date.now();
  try{
    const results=await db.batch([
      db.prepare(`UPDATE books SET stock=stock+1,updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND EXISTS(SELECT 1 FROM copy_incidents
          WHERE id=? AND status='confirmed' AND copy_id=?)`)
        .bind(incident.book_id,id,incident.copy_id),
      db.prepare(`UPDATE copy_incidents SET status='replaced',replaced_by=?,
        replaced_at=?,replacement_isbn=?,isbn_override_reason=?,
        decision_note=CASE WHEN ?='' THEN decision_note ELSE ? END,
        replacement_copy_id=(
          SELECT id FROM book_copies WHERE book_id=? AND copy_number>?
            AND retired_at IS NULL ORDER BY copy_number DESC LIMIT 1
        )
        WHERE id=? AND status='confirmed'`)
        .bind(user.id,now,isbn,different?reason:"",replacementNote,replacementNote,
          incident.book_id,maxNumber,id),
      db.prepare(`UPDATE book_copies SET edition_isbn=?
        WHERE id=(SELECT replacement_copy_id FROM copy_incidents
          WHERE id=? AND status='replaced')`)
        .bind(isbn,id),
    ]);
    if(results.some(r=>r.meta.changes!==1))
      return reject("Penggantian tidak selesai; cek status dan stok buku.",409);
  }catch(error){
    if(error instanceof Error&&/constraint|unique|stock|replacement/i.test(error.message))
      return reject("Penggantian sudah tercatat atau inventaris berubah. Muat ulang.",409);
    throw error;
  }

  const created=await db.prepare(`SELECT c.copy_code FROM copy_incidents i
    JOIN book_copies c ON c.id=i.replacement_copy_id WHERE i.id=?`)
    .bind(id).first<{copy_code:string}>();
  await notifyBorrower(db,incident.loan_id,"inventory-replaced-"+id,
    "Penggantian buku sudah dicatat",
    "Eksemplar pengganti telah diberi kode inventaris baru. Riwayat buku sebelumnya disimpan.");
  return reply({message:"Penggantian berhasil. Cetak label QR baru untuk "+(created?.copy_code||"eksemplar baru")+".",
    copy_code:created?.copy_code||null});
}
