import { addNotification, runDueReminders } from "./notifications";
import { calculateFineForLoan } from "./library-payments";
import {annotateLocalBorrowMinutes,checkoutBorrowDuration} from "./local-two-minute-borrow";

/** Staff-scanned member QR. Never trust a QR as authorization on its own. */
type Person = { id: number; display_name: string; email: string; role: "owner" | "admin" | "user" };
type Copy = { id: number; book_id: number; copy_code: string };
type Loan = {
  id: number; user_id: number; book_id: number; copy_id: number | null;
  status: string; duration_days: number; due_at: number | null; approved_at: number | null;
  title: string; isbn: string; copy_code: string | null;
};
const ok = (data: Record<string, unknown>, status = 200) =>
  Response.json({ success: true, ...data }, { status, headers: { "Cache-Control": "no-store" } });
const err = (message: string, status = 400) =>
  Response.json({ success: false, message }, { status, headers: { "Cache-Control": "no-store" } });
const isStaff = (user: Person) => user.role === "owner" || user.role === "admin";
const idFrom = (x: string) => /^\d+$/.test(x) ? Number(x) : NaN;
const goodId = (x: number) => Number.isSafeInteger(x) && x > 0;
/** New physical-damage reports use the fixed amount requested by Owner.
 * Historical damage cases retain their recorded amount. */
export const DAMAGED_BOOK_FLAT_IDR = 150_000;

export async function memberCirculationRoute(
  request: Request, env: Env, user: Person, url: URL, trustedDamageInspectionAt?: number
): Promise<Response | null> {
  const db = env.DB, path = url.pathname, method = request.method;

  const memberLookup = path.match(/^\/api\/members\/(\d+)\/circulation$/);
  if (method === "GET" && memberLookup) {
    if (!isStaff(user)) return err("Hanya petugas dapat membaca QR kartu anggota.", 403);
    const memberId = idFrom(memberLookup[1]);
    if (!goodId(memberId)) return err("Nomor anggota tidak valid.");
    const member = await db.prepare("SELECT id,display_name,email FROM users WHERE id=?")
      .bind(memberId).first<{ id: number; display_name: string; email: string }>();
    if (!member) return err("Kartu anggota tidak ditemukan.", 404);
    const loans = await db.prepare(
      "SELECT l.id,l.book_id,l.user_id,l.copy_id,l.status,l.duration_days,l.requested_at," +
      "l.approved_at,l.issued_at,l.due_at,l.fine_idr,b.title,b.author,b.isbn,"+
      "b.replacement_price_idr,c.copy_code," +
      "i.id AS loss_id,i.status AS loss_status,d.status AS damage_status FROM loan_requests l " +
      "JOIN books b ON b.id=l.book_id " +
      "LEFT JOIN book_copies c ON c.id=l.copy_id " +
      "LEFT JOIN book_loss_cases i ON i.loan_id=l.id " +
      "LEFT JOIN book_damage_cases d ON d.loan_id=l.id " +
      "WHERE l.user_id=? AND l.status IN ('pending','active') " +
      "ORDER BY l.requested_at DESC LIMIT 100"
    ).bind(memberId).all<Loan>();
    return ok({ member, data: await annotateLocalBorrowMinutes(db,request,url,loans.results) });
  }

  const copies = path.match(/^\/api\/loans\/(\d+)\/issue-copies$/);
  if (method === "GET" && copies) {
    if (!isStaff(user)) return err("Hanya petugas dapat memilih kode eksemplar.", 403);
    const loanId = idFrom(copies[1]);
    if (!goodId(loanId)) return err("Nomor pengajuan tidak valid.");
    const loan = await db.prepare("SELECT book_id,status FROM loan_requests WHERE id=?")
      .bind(loanId).first<{ book_id: number; status: string }>();
    if (!loan || loan.status !== "pending") return err("Pengajuan tidak lagi menunggu penyerahan.", 409);
    const rows = await db.prepare(
      "SELECT c.id,c.copy_code,c.copy_number,r.code AS rack_code FROM book_copies c " +
      "LEFT JOIN library_racks r ON r.id=c.rack_id " +
      "WHERE c.book_id=? AND c.retired_at IS NULL " +
      "AND NOT EXISTS(SELECT 1 FROM loan_requests l WHERE l.copy_id=c.id AND l.status='active') " +
      "ORDER BY c.copy_number LIMIT 300"
    ).bind(loan.book_id).all();
    return ok({ data: rows.results });
  }

  // A single authenticated staff confirmation accepts and issues the chosen
  // copy: NO second scan of a physical-book QR is needed.
  const issue = path.match(/^\/api\/loans\/(\d+)\/issue-by-member$/);
  if (method === "POST" && issue) {
    if (!isStaff(user)) return err("Hanya petugas dapat mengaktifkan peminjaman.", 403);
    const loanId = idFrom(issue[1]);
    const body = await request.json().catch(() => null) as { member_id?: unknown; copy_code?: unknown } | null;
    const memberId = Number(body?.member_id);
    const code = typeof body?.copy_code === "string" ? body.copy_code.trim().toUpperCase() : "";
    if (!goodId(loanId) || !goodId(memberId) || !/^LSB-\d{6}-\d{4,5}$/.test(code)) {
      return err("Pilih anggota dan kode eksemplar buku yang benar.");
    }
    const loan = await db.prepare(
      "SELECT l.id,l.user_id,l.book_id,l.duration_days,l.status,b.title " +
      "FROM loan_requests l JOIN books b ON b.id=l.book_id WHERE l.id=?"
    ).bind(loanId).first<{ id:number;user_id:number;book_id:number;duration_days:number;status:string;title:string }>();
    if (!loan || loan.user_id !== memberId || loan.status !== "pending")
      return err("Pengajuan tidak cocok dengan anggota atau sudah diproses.", 409);
    const copy = await db.prepare(
      "SELECT id,book_id FROM book_copies WHERE copy_code=? AND retired_at IS NULL"
    ).bind(code).first<Copy>();
    if (!copy || copy.book_id !== loan.book_id) return err("Kode buku tidak sesuai judul yang diajukan.", 409);
    const now = Date.now();
    const timing = await checkoutBorrowDuration(db,request,url,loan.id,loan.duration_days,now);
    try {
      const result = await db.prepare(
        "UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=?," +
        "approved_at=COALESCE(approved_at,?),approved_by=COALESCE(approved_by,?) " +
        "WHERE id=? AND user_id=? AND status='pending' " +
        "AND NOT EXISTS(SELECT 1 FROM book_loss_cases i WHERE i.loan_id=loan_requests.id)"
      ).bind(copy.id,now,timing.dueAt,now,user.id,loan.id,memberId).run();
      if (!result.meta.changes) return err("Peminjaman sudah diproses. Muat ulang data.", 409);
    } catch (cause) {
      if (cause instanceof Error && /stock|copy|constraint|UNIQUE|FOREIGN KEY/i.test(cause.message))
        return err("Eksemplar sudah dipinjam, tidak sesuai, atau stok habis.", 409);
      throw cause;
    }
    try {
      await addNotification(db, memberId, loan.id, "loan-active",
        "Buku berhasil dipinjam", 
        "Buku " + loan.title + " sudah dipinjam. Kode eksemplar: " + code +
        ". Batas pengembalian " + timing.display + " sejak penyerahan.");
      if (loan.duration_days === 1 && !timing.testTwoMinutes)
        await runDueReminders(env, now, loan.id, url.origin);
    } catch { console.error("Gagal mengirim notifikasi penyerahan."); }
    return ok({ message: "Peminjaman berhasil dicatat. Tidak perlu scan QR buku kedua.", id:loan.id,
      copy_code:code, issued_at:now, due_at:timing.dueAt,
      test_duration_minutes:timing.testTwoMinutes?2:null });
  }

  // Staff's read-only return estimate: no file upload, no transaction
  // and no client-provided amount may override the server-side D1 due date.
  const returnQuote=path.match(/^\/api\/loans\/(\d+)\/return-quote$/);
  if(method==="GET" && returnQuote){
    if(!isStaff(user))return err("Hanya petugas boleh memeriksa pilihan pengembalian.",403);
    const loanId=idFrom(returnQuote[1]);
    if(!goodId(loanId))return err("Nomor peminjaman tidak valid.");
    const row=await db.prepare(
      "SELECT l.id,l.user_id,l.status,l.due_at," +
      "(SELECT COUNT(*) FROM book_loss_cases WHERE loan_id=l.id) AS loss," +
      "(SELECT COUNT(*) FROM book_damage_cases WHERE loan_id=l.id) AS damage," +
      "(SELECT COUNT(*) FROM book_change_requests WHERE loan_id=l.id " +
      " AND kind='damage' AND status='pending') AS pending_damage " +
      "FROM loan_requests l WHERE l.id=?"
    ).bind(loanId).first<{id:number;user_id:number;status:string;due_at:number|null;
      loss:number;damage:number;pending_damage:number}>();
    if(!row||row.status!=="active")
      return err("Pinjaman tidak sedang aktif atau pengembalian sudah selesai.",409);
    const late=await calculateFineForLoan(db,request,url,loanId,row.due_at);
    return ok({data:{
      loan_id:row.id,late_idr:late,
      normal_total_idr:late,
      damage_flat_idr:DAMAGED_BOOK_FLAT_IDR,
      damage_total_idr:DAMAGED_BOOK_FLAT_IDR+late,
      loss_flat_idr:150000,loss_total_idr:150000,
      damage_approval_required:user.role==="admin",
      approval_pending:Boolean(row.pending_damage),
      incident_exists:Boolean(row.loss||row.damage||row.pending_damage)
    }});
  }

  const memberReturn = path.match(/^\/api\/loans\/(\d+)\/return-by-member$/);
  if (method === "POST" && memberReturn) {
    if (!isStaff(user)) return err("Hanya petugas dapat mengonfirmasi pengembalian.", 403);
    const loanId = idFrom(memberReturn[1]);
    const body = await request.json().catch(() => null) as { member_id?: unknown; physically_received?: unknown } | null;
    const memberId = Number(body?.member_id);
    if (!goodId(loanId) || !goodId(memberId) || body?.physically_received !== true)
      return err("Konfirmasi bahwa buku fisik benar-benar sudah diterima.");
    const loan = await db.prepare(
      "SELECT l.user_id,l.due_at,c.copy_code FROM loan_requests l " +
      "JOIN book_copies c ON c.id=l.copy_id " +
      "WHERE l.id=? AND l.status='active' " +
      "AND NOT EXISTS (SELECT 1 FROM book_loss_cases i WHERE i.loan_id=l.id AND i.status='reported') " +
      "AND NOT EXISTS (SELECT 1 FROM book_damage_cases d WHERE d.loan_id=l.id AND d.status='reported') " +
      "AND NOT EXISTS (SELECT 1 FROM book_change_requests proposal WHERE proposal.loan_id=l.id AND proposal.kind='damage' AND proposal.status='pending')"
    ).bind(loanId).first<{ user_id:number;due_at:number;copy_code:string }>();
    if (!loan || memberId !== loan.user_id) return err("Pinjaman tidak aktif atau masih tercatat hilang.", 409);
    const now = Date.now();
    const inspection = await db.prepare("SELECT MIN(created_at) AS received_at FROM book_change_requests "+
      "WHERE loan_id=? AND kind='damage'").bind(loanId).first<{received_at:number|null}>();
    const fine = await calculateFineForLoan(db,request,url,loanId,loan.due_at,inspection?.received_at ?? now);
    const update = await db.prepare(
      "UPDATE loan_requests SET status='returned',returned_at=?,fine_idr=? " +
      "WHERE id=? AND user_id=? AND status='active' " +
      "AND NOT EXISTS(SELECT 1 FROM book_loss_cases i WHERE i.loan_id=loan_requests.id AND i.status='reported') " +
      "AND NOT EXISTS(SELECT 1 FROM book_damage_cases d WHERE d.loan_id=loan_requests.id AND d.status='reported') " +
      "AND NOT EXISTS (SELECT 1 FROM book_change_requests proposal WHERE proposal.loan_id=loan_requests.id AND proposal.kind='damage' AND proposal.status='pending')"
    ).bind(now,fine,loanId,memberId).run();
    if (!update.meta.changes) return err("Pengembalian sudah diproses.", 409);
    try { await addNotification(db, memberId, loanId, "loan-returned",
      "Buku berhasil dikembalikan", "Eksemplar " + loan.copy_code + 
      " telah diterima petugas. Denda keterlambatan (jika ada) akan ditampilkan terpisah."); }
    catch { console.error("Gagal mengirim notifikasi pengembalian."); }
    return ok({message:"Pengembalian tercatat. Kode fisik " + loan.copy_code + " tetap tersimpan di riwayat.",
      copy_code:loan.copy_code, fine_idr:fine});
  }

  const loss = path.match(/^\/api\/loans\/(\d+)\/loss-report$/);
  if (method === "POST" && loss) {
    if (!isStaff(user)) return err("Hanya petugas dapat mencatat buku hilang.", 403);
    const loanId = idFrom(loss[1]);
    if (!goodId(loanId)) return err("Nomor pinjaman tidak valid.");
    const body = await request.json().catch(() => null) as { notes?: unknown } | null;
    const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
    if (notes.length > 500) return err("Catatan maksimal 500 karakter.");
    const loan = await db.prepare(
      "SELECT l.id,l.book_id,l.copy_id,l.user_id,l.status,c.copy_code,b.isbn,b.title " +
      "FROM loan_requests l JOIN book_copies c ON c.id=l.copy_id " +
      "JOIN books b ON b.id=l.book_id WHERE l.id=?"
    ).bind(loanId).first<{id:number;book_id:number;copy_id:number;user_id:number;status:string;
      copy_code:string;isbn:string;title:string}>();
    if (!loan || loan.status !== "active") return err("Hanya pinjaman aktif yang bisa dilaporkan hilang.",409);
    const damaged=await db.prepare("SELECT id FROM book_damage_cases WHERE loan_id=?").bind(loanId).first();
    if(damaged)return err("Buku sudah dilaporkan rusak dan tidak boleh dilaporkan hilang.",409);
    const reportedAt=Date.now();
    try {
      // Both records are created in one D1 transaction. No cash is charged
      // automatically; this is an outstanding bill until merchant verification.
      await db.batch([
        db.prepare(
          "INSERT INTO book_loss_cases(loan_id,book_id,old_copy_id,old_copy_code,old_isbn," +
          "reported_by,reported_at,condition_note) VALUES(?,?,?,?,?,?,?,?)"
        ).bind(loan.id,loan.book_id,loan.copy_id,loan.copy_code,loan.isbn,user.id,reportedAt,notes),
        db.prepare(
          "INSERT INTO book_loss_compensations(loan_id,amount_idr,status,created_at) " +
          "VALUES(?,150000,'open',?)"
        ).bind(loan.id,reportedAt)
      ]);
    } catch (cause) {
      if (cause instanceof Error && /UNIQUE|constraint/i.test(cause.message))
        return err("Laporan kehilangan sudah tercatat.",409);
      throw cause;
    }
    try { await addNotification(db,loan.user_id,loan.id,"book-lost",
      "Kehilangan buku tercatat","Buku " + loan.title + " (" + loan.copy_code +
      ") dilaporkan hilang. Pilih kompensasi tetap Rp150.000 melalui tagihan QRIS, " +
      "atau serahkan buku pengganti asli dengan ISBN yang sama dan bukti pembelian."); }
    catch { console.error("Gagal mencatat notifikasi buku hilang."); }
    return ok({message:"Buku hilang tercatat. Tagihan kompensasi Rp150.000 otomatis dibuat. " +
      "Pembayaran wajib diverifikasi atau diganti dengan buku asli sebelum kasus ditutup.",
      old_copy_code:loan.copy_code,required_isbn:loan.isbn,compensation_idr:150000},201);
  }

  // Staff can settle an unrecoverable physical loss with verified Rp150,000
  // cash compensation. The missing physical copy is retired permanently;
  // no extra stock is invented and no loan remains active.
  const settleLoss=path.match(/^\/api\/loans\/(\d+)\/loss-settle$/);
  if(method==="POST" && settleLoss){
    if(!isStaff(user))return err("Hanya Admin atau Owner boleh menyelesaikan buku hilang.",403);
    const loanId=idFrom(settleLoss[1]);
    const body=await request.json().catch(()=>null) as {confirmed?:unknown}|null;
    if(!goodId(loanId)||body?.confirmed!==true)
      return err("Petugas harus mengonfirmasi pembayaran setelah memeriksa mutasi merchant.");
    const row=await db.prepare(
      "SELECT i.id,i.old_copy_id,i.old_copy_code,i.status,l.user_id,l.status AS loan_status," +
      "lc.amount_idr,lc.status AS compensation_status " +
      "FROM book_loss_cases i JOIN loan_requests l ON l.id=i.loan_id " +
      "JOIN book_loss_compensations lc ON lc.loan_id=i.loan_id " +
      "WHERE i.loan_id=?"
    ).bind(loanId).first<{id:number;old_copy_id:number;old_copy_code:string;status:string;
      user_id:number;loan_status:string;amount_idr:number;compensation_status:string}>();
    if(!row || row.status!=="reported" || row.compensation_status!=="open" ||
       row.loan_status!=="active")return err("Kasus kehilangan tidak aktif atau sudah selesai.",409);
    const verified=await db.prepare(
      "SELECT COALESCE(SUM(claimed_idr),0) AS paid FROM fine_payment_claims " +
      "WHERE loan_id=? AND status='verified'"
    ).bind(loanId).first<{paid:number}>();
    if((verified?.paid??0)<row.amount_idr)
      return err("Kompensasi Rp150.000 belum diverifikasi dari mutasi QRIS merchant.",409);
    const now=Date.now();
    try{
      const result=await db.batch([
        db.prepare("UPDATE book_copies SET retired_at=? WHERE id=? AND retired_at IS NULL")
          .bind(now,row.old_copy_id),
        db.prepare("UPDATE book_loss_compensations SET status='paid',resolved_at=?,resolved_by=? " +
          "WHERE loan_id=? AND status='open'").bind(now,user.id,loanId),
        db.prepare("UPDATE book_loss_cases SET status='replaced',resolved_at=?,original_verified_by=NULL " +
          "WHERE id=? AND status='reported'").bind(now,row.id),
        db.prepare("UPDATE loan_requests SET status='returned',returned_at=?,fine_idr=0 " +
          "WHERE id=? AND status='active'").bind(now,loanId)
      ]);
      if(result.some(x=>x.meta.changes!==1))
        return err("Penyelesaian tidak konsisten. Periksa laporan sebelum mengulang.",409);
    }catch(cause){
      if(cause instanceof Error && /constraint|UNIQUE|cash|verified|loss/i.test(cause.message))
        return err("Kompensasi belum tervalidasi atau kasus sudah ditangani.",409);
      throw cause;
    }
    try{await addNotification(db,row.user_id,loanId,"book-lost-settled",
      "Kehilangan buku telah diselesaikan",
      "Pembayaran kompensasi Rp150.000 sudah diverifikasi petugas. " +
      "Buku hilang tidak lagi dihitung sebagai stok perpustakaan.");}
    catch{console.error("Gagal mencatat notifikasi penyelesaian kehilangan.");}
    return ok({message:"Kehilangan selesai. Pembayaran Rp150.000 diverifikasi, " +
      "eksemplar lama diarsipkan, stok tidak bertambah.",compensation_idr:row.amount_idr});
  }

  const replacement = path.match(/^\/api\/loans\/(\d+)\/accept-replacement$/);
  if (method === "POST" && replacement) {
    if (!isStaff(user)) return err("Hanya petugas dapat memverifikasi penggantian buku.",403);
    const loanId = idFrom(replacement[1]);
    const body = await request.json().catch(() => null) as {
      isbn?: unknown; store?: unknown; receipt_number?: unknown; checked_original?: unknown;
      notes?: unknown;
    } | null;
    const isbn = typeof body?.isbn === "string" ? body.isbn.replace(/[-\s]/g,"").toUpperCase() : "";
    const store = typeof body?.store === "string" ? body.store.trim() : "";
    const receipt = typeof body?.receipt_number === "string" ? body.receipt_number.trim() : "";
    const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
    if (!goodId(loanId) || body?.checked_original !== true ||
      !/^[0-9X]{10,13}$/.test(isbn) || store.length < 2 || store.length > 100 ||
      receipt.length < 4 || receipt.length > 120 || notes.length > 500) {
      return err("Petugas wajib memeriksa buku asli, ISBN, toko, dan nomor bukti pembelian.");
    }
    const row = await db.prepare(
      "SELECT i.id,i.status,i.old_copy_id,i.old_copy_code,i.old_isbn," +
      "l.user_id,l.book_id,l.status AS loan_status,l.due_at,b.title " +
      "FROM book_loss_cases i JOIN loan_requests l ON l.id=i.loan_id " +
      "JOIN books b ON b.id=l.book_id WHERE l.id=?"
    ).bind(loanId).first<{id:number;status:string;old_copy_id:number;old_copy_code:string;
      old_isbn:string;user_id:number;book_id:number;loan_status:string;due_at:number;title:string}>();
    if (!row || row.status !== "reported" || row.loan_status !== "active")
      return err("Tidak ditemukan laporan kehilangan aktif untuk diganti.",409);
    if (row.old_isbn.replace(/[-\s]/g,"").toUpperCase() !== isbn)
      return err("ISBN tidak sama dengan edisi buku yang hilang. Harus buku asli dan edisi yang sama.",409);
    const next = await db.prepare("SELECT COALESCE(MAX(copy_number),0)+1 AS next FROM book_copies WHERE book_id=?")
      .bind(row.book_id).first<{next:number}>();
    const copyNumber = next?.next ?? 1;
    if (!goodId(copyNumber) || copyNumber > 99999) return err("Batas penomoran eksemplar tercapai.",409);
    const newCode = "LSB-" + String(row.book_id).padStart(6,"0") + "-" + String(copyNumber).padStart(4,"0");
    const compensation=await db.prepare(
      "SELECT status FROM book_loss_compensations WHERE loan_id=?"
    ).bind(loanId).first<{status:string}>();
    if(compensation){
      const existingClaim=await db.prepare(
        "SELECT COUNT(*) AS count FROM fine_payment_claims WHERE loan_id=? " +
        "AND status IN ('submitted','verified')"
      ).bind(loanId).first<{count:number}>();
      if((existingClaim?.count??0)>0)
        return err("Ada laporan pembayaran QRIS. Selesaikan pemeriksaan atau pembatalan klaim " +
          "sebelum memilih penggantian buku asli.",409);
    }
    const now=Date.now(),fine=compensation?0:await calculateFineForLoan(db,request,url,loanId,row.due_at,now);
    try {
      // D1 batch is transactional: either replacement, retirement and loan
      // closure all succeed or all are rolled back.
      const results = await db.batch([
        db.prepare("INSERT INTO book_copies(book_id,copy_number,copy_code) VALUES(?,?,?)")
          .bind(row.book_id,copyNumber,newCode),
        db.prepare(
          "UPDATE book_copies SET retired_at=? WHERE id=? AND retired_at IS NULL"
        ).bind(now,row.old_copy_id),
        db.prepare(
          "UPDATE book_loss_cases SET status='replaced',replacement_copy_id=" +
          "(SELECT id FROM book_copies WHERE copy_code=?),replacement_copy_code=?," +
          "replacement_isbn=?,replacement_store=?,purchase_receipt_number=?," +
          "condition_note=?,original_verified_by=?,resolved_at=? " +
          "WHERE id=? AND status='reported'"
        ).bind(newCode,newCode,isbn,store,receipt,notes,user.id,now,row.id),
        db.prepare(
          "UPDATE loan_requests SET status='returned',returned_at=?,fine_idr=? " +
          "WHERE id=? AND status='active'"
        ).bind(now,fine,loanId),
        // Old copy was retired. New original book has been physically received,
        // so this explicitly restores available stock. Updated return trigger
        // intentionally skips retired copies to prevent phantom inventory.
        db.prepare("UPDATE books SET stock=stock+1,updated_at=CURRENT_TIMESTAMP WHERE id=?")
          .bind(row.book_id),
        // Existing pre-policy losses had no 150k charge and remain supported.
        db.prepare("UPDATE book_loss_compensations SET status='waived',resolved_at=?,resolved_by=? " +
          "WHERE loan_id=? AND status='open'").bind(now,user.id,loanId)
      ]);
      if (results.slice(0,5).some(x => x.meta.changes !== 1) ||
          (compensation && results[5]?.meta.changes !== 1)) {
        // Every branch is expected to mutate exactly one row. This should
        // never occur for a valid pending replacement; notify staff if it does.
        console.error("Unexpected replacement batch row-count mismatch.");
        return err("Pemeriksaan data penggantian belum konsisten. Periksa riwayat transaksi.",409);
      }
    } catch (cause) {
      if (cause instanceof Error && /constraint|UNIQUE|stock|copy/i.test(cause.message))
        return err("Buku sudah diganti atau nomor pengganti bentrok. Muat ulang.",409);
      throw cause;
    }
    try { await addNotification(db,row.user_id,loanId,"book-replaced",
      "Buku pengganti diterima","Buku " + row.title + " telah diganti. Kode lama: " +
      row.old_copy_code + "; kode pengganti baru: " + newCode +
      ". Periksa denda keterlambatan jika ada."); }
    catch { console.error("Gagal mengirim notifikasi buku pengganti."); }
    return ok({message:compensation
      ? "Penggantian buku asli berhasil dicatat. Tagihan kehilangan Rp150.000 dibatalkan."
      : "Penggantian buku asli berhasil dicatat.",
      old_copy_code:row.old_copy_code,new_copy_code:newCode,
      replacement_isbn:isbn,fine_idr:fine});
  }


  // Normal loans use Rp50,000 per two overdue days; local two-minute trials have a flat Rp20,000 late fee.
  // Newly inspected damaged books use a fixed Rp150,000 charge.
  const damaged = path.match(/^\/api\/loans\/(\d+)\/damage-report$/);
  if(method==="POST"&&damaged){
    if(!isStaff(user))return err("Hanya petugas dapat mencatat kerusakan.",403);
    const loanId=idFrom(damaged[1]);
    if(!goodId(loanId))return err("Nomor pinjaman tidak valid.");
    const body=await request.json().catch(()=>null) as {notes?:unknown;physically_received?:unknown}|null;
    const notes=typeof body?.notes==="string"?body.notes.trim():"";
    if(body?.physically_received!==true||notes.length<5||notes.length>500)
      return err("Petugas harus memeriksa buku fisik dan menulis kondisi kerusakan (5–500 karakter).");
    const row=await db.prepare(
      "SELECT l.id,l.user_id,l.book_id,l.copy_id,l.status,l.due_at,"+
      "c.copy_code,b.title "+
      "FROM loan_requests l JOIN books b ON b.id=l.book_id "+
      "JOIN book_copies c ON c.id=l.copy_id "+
      "WHERE l.id=? AND l.status='active'"
    ).bind(loanId).first<{id:number;user_id:number;book_id:number;copy_id:number;
      due_at:number;status:string;copy_code:string;title:string}>();
    if(!row)return err("Hanya buku yang sedang dipinjam dapat dilaporkan rusak.",409);
    const previous=await db.prepare(
      "SELECT (SELECT COUNT(*) FROM book_loss_cases WHERE loan_id=?) AS lost,"+
      "(SELECT COUNT(*) FROM book_damage_cases WHERE loan_id=?) AS damaged"
    ).bind(loanId,loanId).first<{lost:number;damaged:number}>();
    if((previous?.lost??0)>0||(previous?.damaged??0)>0)
      return err("Buku sudah mempunyai laporan kehilangan atau kerusakan.",409);
    const now=trustedDamageInspectionAt ?? Date.now(), lateFine=await calculateFineForLoan(db,request,url,loanId,row.due_at,now);
    try {
      await db.batch([
        db.prepare("INSERT INTO book_damage_cases("+
          "loan_id,book_id,old_copy_id,old_copy_code,amount_idr,notes,reported_at,reported_by) "+
          "VALUES(?,?,?,?,?,?,?,?)")
          .bind(row.id,row.book_id,row.copy_id,row.copy_code,DAMAGED_BOOK_FLAT_IDR,notes,now,user.id),
        db.prepare("UPDATE loan_requests SET fine_idr=? WHERE id=? AND status='active'")
          .bind(lateFine,row.id),
      ]);
    }catch(cause){
      if(cause instanceof Error&&/UNIQUE|constraint/i.test(cause.message))
        return err("Laporan kerusakan sudah ada.",409);
      throw cause;
    }
    try{await addNotification(db,row.user_id,loanId,"book-damaged",
      "Kerusakan buku tercatat",
      "Kode "+row.copy_code+". Biaya kerusakan tetap "+DAMAGED_BOOK_FLAT_IDR+
      " rupiah. Denda telat "+lateFine+" rupiah. Periksa tagihan QRIS.");}
    catch{console.error("Gagal mencatat notifikasi kerusakan.");}
    return ok({message:"Buku rusak tercatat. Denda telat dibekukan pada tanggal pemeriksaan. Menunggu pembayaran dan penyelesaian petugas.",
      copy_code:row.copy_code,damage_idr:DAMAGED_BOOK_FLAT_IDR,late_idr:lateFine},201);
  }

  const settleDamage=path.match(/^\/api\/loans\/(\d+)\/damage-settle$/);
  if(method==="POST"&&settleDamage){
    if(!isStaff(user))return err("Hanya petugas dapat menyelesaikan kasus kerusakan.",403);
    const loanId=idFrom(settleDamage[1]);
    const body=await request.json().catch(()=>null) as {confirmed?:unknown}|null;
    if(!goodId(loanId)||body?.confirmed!==true)return err("Konfirmasikan kerusakan dan kondisi eksemplar.");
    const row=await db.prepare(
      "SELECT d.id,d.amount_idr,d.old_copy_id,l.user_id,l.book_id,l.fine_idr,l.status AS loan_status "+
      "FROM book_damage_cases d JOIN loan_requests l ON l.id=d.loan_id "+
      "WHERE d.loan_id=? AND d.status='reported'"
    ).bind(loanId).first<{id:number;amount_idr:number;old_copy_id:number;
      user_id:number;book_id:number;fine_idr:number;loan_status:string}>();
    if(!row||row.loan_status!=="active")return err("Laporan kerusakan sudah selesai atau tidak ditemukan.",409);
    const totals=await db.prepare(
      "SELECT COALESCE(SUM(claimed_idr),0) AS paid FROM fine_payment_claims "+
      "WHERE loan_id=? AND status='verified'"
    ).bind(loanId).first<{paid:number}>();
    if((totals?.paid??0)<row.amount_idr+row.fine_idr)
      return err("Pembayaran harga penggantian dan denda telat belum terverifikasi seluruhnya.",409);
    const now=Date.now();
    // Physical copy is retired first; updated return trigger then leaves the
    // available stock unchanged. Replacement may be bought later as new stock.
    const results=await db.batch([
      db.prepare("UPDATE book_copies SET retired_at=? WHERE id=? AND retired_at IS NULL")
        .bind(now,row.old_copy_id),
      db.prepare("UPDATE book_damage_cases SET status='settled',settled_at=?,settled_by=? "+
        "WHERE id=? AND status='reported'").bind(now,user.id,row.id),
      db.prepare("UPDATE loan_requests SET status='returned',returned_at=? "+
        "WHERE id=? AND status='active'").bind(now,loanId),
    ]);
    if(results.some(result=>result.meta.changes!==1))
      return err("Catatan kerusakan tidak konsisten; jangan ulangi sebelum diperiksa.",409);
    try{await addNotification(db,row.user_id,loanId,"book-damage-settled",
      "Kerusakan buku selesai","Pembayaran diverifikasi; buku lama dikeluarkan dari inventaris peminjaman.");}
    catch{console.error("Gagal mencatat notifikasi penyelesaian kerusakan.");}
    return ok({message:"Kerusakan selesai. Kode eksemplar lama ditarik, stok tidak bertambah hingga buku pengganti dibeli."});
  }

  if(method==="GET"&&path==="/api/damage-cases"){
    const all=isStaff(user)&&url.searchParams.get("scope")==="all";
    const query=db.prepare(
      "SELECT d.id,d.loan_id,d.status,d.old_copy_code,d.amount_idr,d.notes,d.reported_at,"+
      "d.settled_at,d.settled_by,l.user_id,l.fine_idr AS late_idr,"+
      "b.title,u.display_name AS borrower FROM book_damage_cases d "+
      "JOIN loan_requests l ON l.id=d.loan_id "+
      "JOIN books b ON b.id=d.book_id JOIN users u ON u.id=l.user_id "+
      (all?"":"WHERE l.user_id=? ")+ "ORDER BY d.reported_at DESC LIMIT 150"
    );
    const rows=await(all?query:query.bind(user.id)).all();
    return ok({data:rows.results});
  }

  const listLoss = path === "/api/loss-cases";
  if (method === "GET" && listLoss) {
    const all = isStaff(user) && url.searchParams.get("scope") === "all";
    const list = db.prepare(
      "SELECT i.id,i.loan_id,i.status,i.old_copy_code,i.old_isbn,i.reported_at," +
      "i.replacement_copy_code,i.replacement_isbn,i.replacement_store," +
      "i.purchase_receipt_number,i.condition_note,i.resolved_at,i.original_verified_by," +
      "lc.amount_idr AS compensation_idr,lc.status AS compensation_status," +
      "b.title,l.user_id,u.display_name AS borrower " +
      "FROM book_loss_cases i JOIN loan_requests l ON l.id=i.loan_id " +
      "JOIN books b ON b.id=l.book_id JOIN users u ON u.id=l.user_id " +
      "LEFT JOIN book_loss_compensations lc ON lc.loan_id=i.loan_id " +
      (all ? "" : "WHERE l.user_id=? ") + "ORDER BY i.reported_at DESC LIMIT 100"
    );
    const rows = await (all ? list : list.bind(user.id)).all();
    return ok({data:rows.results});
  }
  return null;
}
