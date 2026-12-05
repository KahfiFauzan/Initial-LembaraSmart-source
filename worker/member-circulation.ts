import { addNotification, runDueReminders } from "./notifications";
import { calculateLateFine } from "./library-payments";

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
const DAY = 86_400_000;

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
    ).bind(memberId).all();
    return ok({ member, data: loans.results });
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
    try {
      const result = await db.prepare(
        "UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=?," +
        "approved_at=COALESCE(approved_at,?),approved_by=COALESCE(approved_by,?) " +
        "WHERE id=? AND user_id=? AND status='pending' " +
        "AND NOT EXISTS(SELECT 1 FROM book_loss_cases i WHERE i.loan_id=loan_requests.id)"
      ).bind(copy.id,now,now+loan.duration_days*DAY,now,user.id,loan.id,memberId).run();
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
        ". Batas pengembalian " + loan.duration_days + " hari sejak penyerahan.");
      if (loan.duration_days === 1) await runDueReminders(env, now, loan.id, url.origin);
    } catch { console.error("Gagal mengirim notifikasi penyerahan."); }
    return ok({ message: "Peminjaman berhasil dicatat. Tidak perlu scan QR buku kedua.", id:loan.id,
      copy_code:code, issued_at:now, due_at:now+loan.duration_days*DAY });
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
    const fine = calculateLateFine(loan.due_at, inspection?.received_at ?? now);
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
    try {
      await db.prepare(
        "INSERT INTO book_loss_cases(loan_id,book_id,old_copy_id,old_copy_code,old_isbn," +
        "reported_by,reported_at,condition_note) VALUES(?,?,?,?,?,?,?,?)"
      ).bind(loan.id,loan.book_id,loan.copy_id,loan.copy_code,loan.isbn,user.id,Date.now(),notes).run();
    } catch (cause) {
      if (cause instanceof Error && /UNIQUE|constraint/i.test(cause.message))
        return err("Laporan kehilangan sudah tercatat.",409);
      throw cause;
    }
    try { await addNotification(db,loan.user_id,loan.id,"book-lost",
      "Kehilangan buku tercatat","Buku " + loan.title + " (" + loan.copy_code +
      ") dilaporkan hilang. Siapkan buku pengganti asli dengan ISBN yang sama, beserta bukti pembelian."); }
    catch { console.error("Gagal mencatat notifikasi buku hilang."); }
    return ok({ message:"Buku hilang tercatat. Stok tidak bertambah sampai penggantian asli diverifikasi.",
      old_copy_code:loan.copy_code, required_isbn:loan.isbn },201);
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
    const now=Date.now(), fine=calculateLateFine(row.due_at,now);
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
      ]);
      if (results.some(x => x.meta.changes !== 1)) {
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
    return ok({message:"Penggantian buku asli berhasil dicatat.",
      old_copy_code:row.old_copy_code,new_copy_code:newCode,
      replacement_isbn:isbn,fine_idr:fine});
  }


  // 50,000 IDR late fine (once per two days overdue) is assessed separately.
  // Staff physically inspects a damaged book and sets a real price in Kelola Buku.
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
      "c.copy_code,b.title,b.replacement_price_idr "+
      "FROM loan_requests l JOIN books b ON b.id=l.book_id "+
      "JOIN book_copies c ON c.id=l.copy_id "+
      "WHERE l.id=? AND l.status='active'"
    ).bind(loanId).first<{id:number;user_id:number;book_id:number;copy_id:number;
      due_at:number;status:string;copy_code:string;title:string;replacement_price_idr:number|null}>();
    if(!row)return err("Hanya buku yang sedang dipinjam dapat dilaporkan rusak.",409);
    if(!row.replacement_price_idr)return err("Atur harga penggantian buku di Kelola Buku dahulu.",409);
    const previous=await db.prepare(
      "SELECT (SELECT COUNT(*) FROM book_loss_cases WHERE loan_id=?) AS lost,"+
      "(SELECT COUNT(*) FROM book_damage_cases WHERE loan_id=?) AS damaged"
    ).bind(loanId,loanId).first<{lost:number;damaged:number}>();
    if((previous?.lost??0)>0||(previous?.damaged??0)>0)
      return err("Buku sudah mempunyai laporan kehilangan atau kerusakan.",409);
    const now=trustedDamageInspectionAt ?? Date.now(), lateFine=calculateLateFine(row.due_at,now);
    try {
      await db.batch([
        db.prepare("INSERT INTO book_damage_cases("+
          "loan_id,book_id,old_copy_id,old_copy_code,amount_idr,notes,reported_at,reported_by) "+
          "VALUES(?,?,?,?,?,?,?,?)")
          .bind(row.id,row.book_id,row.copy_id,row.copy_code,row.replacement_price_idr,notes,now,user.id),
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
      "Kode "+row.copy_code+". Biaya penggantian "+row.replacement_price_idr+
      " rupiah. Denda telat "+lateFine+" rupiah. Periksa tagihan QRIS.");}
    catch{console.error("Gagal mencatat notifikasi kerusakan.");}
    return ok({message:"Buku rusak tercatat. Denda telat dibekukan pada tanggal pemeriksaan. Menunggu pembayaran dan penyelesaian petugas.",
      copy_code:row.copy_code,damage_idr:row.replacement_price_idr,late_idr:lateFine},201);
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
      "b.title,l.user_id,u.display_name AS borrower " +
      "FROM book_loss_cases i JOIN loan_requests l ON l.id=i.loan_id " +
      "JOIN books b ON b.id=l.book_id JOIN users u ON u.id=l.user_id " +
      (all ? "" : "WHERE l.user_id=? ") + "ORDER BY i.reported_at DESC LIMIT 100"
    );
    const rows = await (all ? list : list.bind(user.id)).all();
    return ok({data:rows.results});
  }
  return null;
}
