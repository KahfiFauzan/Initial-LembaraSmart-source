import {parseMerchantStaticQris,previewQrisWithAmount,QrisPayloadError} from "./qris-amount-preview";
import {DEFAULT_MERCHANT_QRIS} from "../src/shared/defaultMerchantQris";
import {QRIS_FINE_PRESETS} from "../src/features/Pembayaran/qrisFineCategories";
import {calculateLocalTestLateFine,isLocalTwoMinuteLoan,isLocalBorrowTestRequest,LOCAL_TEST_LATE_FINE_IDR}
  from "./local-two-minute-borrow";
/** Late fines are examples of library policy, not automatic merchant charges. */
const DAY = 86_400_000;
export const LATE_FINE_PER_2_DAYS = 50_000;
export const LATE_FINE_CAP = 250_000;
export function calculateLateFine(dueAt: number | null, at = Date.now()): number {
  if (!dueAt || at <= dueAt) return 0;
  const blocks = Math.max(0, Math.ceil((at - dueAt) / (2 * DAY)));
  return Math.min(blocks * LATE_FINE_PER_2_DAYS, LATE_FINE_CAP);
}
/** One authoritative calculator for both circulation and payment APIs. */
export async function calculateFineForLoan(
  db:D1Database,request:Request,url:URL,loanId:number,
  dueAt:number|null,at=Date.now()
):Promise<number>{
  return await isLocalTwoMinuteLoan(db,request,url,loanId)
    ? calculateLocalTestLateFine(dueAt,at)
    : calculateLateFine(dueAt,at);
}

type User = { id:number; role:"user"|"admin"|"owner" };
type LoanForFine = {
  id:number;user_id:number;status:string;due_at:number|null;returned_at:number|null;
  fine_idr:number;title:string;copy_code:string|null;
  damage_amount_idr:number|null;damage_reported_at:number|null; pending_damage_at:number|null;
  lost_amount_idr:number|null;lost_status:"open"|"paid"|"waived"|null;
};
type Claim = {
  id:number;loan_id:number;user_id:number;claimed_idr:number;reference:string;status:string;
  submitted_at:number;
};
const ok = (data:Record<string,unknown>,status=200) =>
  Response.json({success:true,...data},{status,headers:{"Cache-Control":"no-store"}});
const fail=(message:string,status=400)=>
  Response.json({success:false,message},{status,headers:{"Cache-Control":"no-store"}});
const staff = (user:User)=>user.role==="owner"||user.role==="admin";
const safeId=(text:string)=>{
  if (!/^\d+$/.test(text)) return null;
  const id=Number(text);
  return Number.isSafeInteger(id)&&id>0?id:null;
};
type MerchantSettingsRow={
  qris_image_data_url:string|null;
  static_qris_payload:string|null;
  updated_at:number|null;
};

async function effectiveMerchantQris(db:D1Database){
  const row=await db.prepare(
    "SELECT qris_image_data_url,static_qris_payload,updated_at " +
    "FROM library_payment_settings WHERE slot=1"
  ).first<MerchantSettingsRow>();
  // The merchant QR becomes available even on a freshly migrated D1 database.
  // An Owner-uploaded QRIS ALWAYS wins; never silently mix its image with
  // the default merchant payload, including when a custom scan has failed.
  const ownerUploaded=Boolean(row?.qris_image_data_url);
  return {
    usingDefault:!ownerUploaded,
    imageDataUrl:ownerUploaded ? row!.qris_image_data_url : null,
    payload:ownerUploaded ? (row?.static_qris_payload??null) : DEFAULT_MERCHANT_QRIS.payload,
    updatedAt:ownerUploaded ? (row?.updated_at??null) : null
  };
}

async function getLoan(db:D1Database, id:number):Promise<LoanForFine|null>{
  return db.prepare(
    "SELECT l.id,l.user_id,l.status,l.due_at,l.returned_at,l.fine_idr,b.title,c.copy_code," +
    "d.amount_idr AS damage_amount_idr,d.reported_at AS damage_reported_at," +
    "lc.amount_idr AS lost_amount_idr,lc.status AS lost_status, " +
    "(SELECT MIN(p.created_at) FROM book_change_requests p "+
    "WHERE p.loan_id=l.id AND p.kind='damage' AND p.status='pending') AS pending_damage_at " +
    "FROM loan_requests l JOIN books b ON b.id=l.book_id " +
    "LEFT JOIN book_copies c ON c.id=l.copy_id " +
    "LEFT JOIN book_damage_cases d ON d.loan_id=l.id " +
    "LEFT JOIN book_loss_compensations lc ON lc.loan_id=l.id WHERE l.id=?"
  ).bind(id).first<LoanForFine>();
}
export const LOST_BOOK_FLAT_IDR = 150_000;
export function fineBillForLoan(loan:LoanForFine,at=Date.now(),localTest=false){
  // For newly reported lost books, the fixed compensation is an alternative
  // to an original physical replacement, never an additional overdue charge.
  // The original replacement waives it. Old loss history remains unbilled.
  if (loan.lost_amount_idr !== null && loan.lost_amount_idr !== undefined) {
    const loss = loan.lost_status==="waived" ? 0 : loan.lost_amount_idr;
    return {late:0,damage:0,loss,total:loss};
  }
  const effectiveAt=Math.min(at,loan.pending_damage_at??at);
  const late = loan.status==="active"
    ? (loan.damage_reported_at!==null ? loan.fine_idr :
      localTest ? calculateLocalTestLateFine(loan.due_at,effectiveAt)
        : calculateLateFine(loan.due_at,effectiveAt))
    : loan.fine_idr;
  const damage = loan.damage_amount_idr??0;
  return {late,damage,loss:0,total:late+damage};
}
async function sums(db:D1Database, loanId:number){
  const totals=await db.prepare(
    "SELECT COALESCE(SUM(CASE WHEN status='verified' THEN claimed_idr END),0) AS verified," +
    "COALESCE(SUM(CASE WHEN status='submitted' THEN claimed_idr END),0) AS pending " +
    "FROM fine_payment_claims WHERE loan_id=?"
  ).bind(loanId).first<{verified:number;pending:number}>();
  return {verified:totals?.verified??0,pending:totals?.pending??0};
}
export async function libraryPaymentsRoute(request:Request,env:Env,user:User,url:URL):Promise<Response|null>{
  const db=env.DB,path=url.pathname,method=request.method;
  // Fixed QRIS preview templates are deterministic: staff can select
  // categories already available on both operational dashboards without
  // repeatedly generating values in Owner settings or persisting QR images.
  // These are NOT invoices; an actual member's fee must come from D1.
  if(method==="GET"&&path==="/api/library-qris/staff-presets"){
    if(!staff(user))return fail("Hanya Admin dan Owner boleh membuka katalog QRIS uji.",403);
    const merchant=await effectiveMerchantQris(db);
    const staticPayload=merchant.payload;
    if(!staticPayload)
      return fail("QRIS pilihan Owner belum dapat dibaca. Minta Owner memperbarui QRIS statis.",409);
    try{
      const data=QRIS_FINE_PRESETS.map(preset=>{
        if(preset.id==="local-2-minute"&&!isLocalBorrowTestRequest(request,url))return null;
        const generated=previewQrisWithAmount(staticPayload,preset.amountIdr);
        return {
          id:preset.id,category:preset.category,title:preset.title,
          description:preset.description,amount_idr:generated.amountIdr,
          qris_payload:generated.payload,merchant_name:generated.merchantName,
          experimental:true,auto_settled:false
        };
      }).filter(item=>item!==null);
      return ok({data,using_default:merchant.usingDefault,
        warning:"Katalog ini hanya uji pemindaian, bukan tagihan anggota atau QRIS dinamis resmi."});
    }catch(cause){if(cause instanceof QrisPayloadError)return fail(cause.message,409);throw cause;}
  }

  // Owner-only merchant compatibility sandbox. An optional amount_idr allows
  // testing arbitrary amounts without changing an actual loan or payment claim.
  // No query parameter on /api/loans/:id/qris-preview may override its D1 bill.
  // The result is NOT an issuer-approved dynamic QRIS or proof of settlement.
  if(method==="GET"&&path==="/api/library-qris/experimental-preview"){
    if(user.role!=="owner")return fail("Hanya Owner dapat menguji QRIS merchant.",403);
    const inputs=url.searchParams.getAll("amount_idr");
    const raw=inputs.length?inputs[0]:null;
    const amount=raw===null?150000:
      (/^[1-9]\d{0,8}$/.test(raw)?Number(raw):NaN);
    if(inputs.length>1||!Number.isSafeInteger(amount)||amount<1000||amount>100_000_000)
      return fail("Nominal uji harus bilangan bulat Rp1.000 sampai Rp100.000.000.",400);
    const merchant=await effectiveMerchantQris(db);
    if(!merchant.payload)
      return fail("QRIS pilihan Owner belum memiliki data merchant yang bisa diuji. Unggah ulang gambar QRIS asli.",409);
    try{
      const sample=previewQrisWithAmount(merchant.payload,amount);
      return ok({data:{qris_payload:sample.payload,amount_idr:sample.amountIdr,
        merchant_name:sample.merchantName,experimental:true,auto_settled:false}});
    }catch(cause){if(cause instanceof QrisPayloadError)return fail(cause.message,409);throw cause;}
  }
  if(path==="/api/library-qris"){
    if(method==="GET"){
      const merchant=await effectiveMerchantQris(db);
      let merchantName:string|null=null;
      if(merchant.payload){
        try{merchantName=parseMerchantStaticQris(merchant.payload).merchantName;}
        catch{ /* Legacy Owner-uploaded pictures may have no decodable payload. */ }
      }
      return ok({
        configured:Boolean(merchant.usingDefault || merchant.imageDataUrl),
        using_default:merchant.usingDefault,
        experimental_amount_ready:Boolean(merchantName),
        merchant_name:merchantName,
        // QRIS default is drawn locally from the owner's original static
        // code, without pretending that a replacement image was uploaded.
        image_data_url:merchant.imageDataUrl,
        updated_at:merchant.updatedAt
      });
    }
    if(method==="PUT"){
      if(user.role!=="owner")return fail("Hanya Owner dapat mengatur QRIS perpustakaan.",403);
      const body=await request.json().catch(()=>null) as {
        image_data_url?:unknown;static_qris_payload?:unknown
      }|null;
      const raw=typeof body?.image_data_url==="string"?body.image_data_url:"";
      const text=typeof body?.static_qris_payload==="string"?body.static_qris_payload.trim():"";
      let merchantName:string|null=null;
      if(text){
        try{merchantName=parseMerchantStaticQris(text).merchantName;}
        catch(cause){if(cause instanceof QrisPayloadError)return fail(cause.message);throw cause;}
      }
      const found=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(raw);
      if(!found||raw.length>490_000||found[2].length%4!==0)
        return fail("Upload QRIS harus gambar PNG/JPG/WebP berukuran maksimal sekitar 350 KB.");
      const prefix=found[2].slice(0,15);
      if(!(found[1]==="png"&&prefix.startsWith("iVBOR")||
        found[1]==="jpeg"&&prefix.startsWith("/9j/")||
        found[1]==="webp"&&prefix.startsWith("UklGR")))
        return fail("Isi gambar QRIS tidak cocok dengan format file.",400);
      await db.prepare(
        "UPDATE library_payment_settings SET qris_image_data_url=?,static_qris_payload=?,uploaded_by=?,updated_at=? WHERE slot=1"
      ).bind(raw,text||null,user.id,Date.now()).run();
      return ok({message:merchantName
        ? "QRIS statis "+merchantName+" tersimpan. Pratinjau nominal otomatis tersedia dalam mode uji, belum terverifikasi oleh GoPay."
        : "Gambar QRIS statis tersimpan, tetapi belum ada payload yang dibaca. Unggah ulang untuk mengaktifkan uji nominal otomatis.",
        experimental_amount_ready:Boolean(merchantName)});
    }
    return fail("Metode QRIS tidak didukung.",405);
  }

  const loanFine=path.match(/^\/api\/loans\/(\d+)\/fine-summary$/);
  if(method==="GET"&&loanFine){
    const loanId=safeId(loanFine[1]);
    if(!loanId)return fail("Nomor pinjaman tidak valid.");
    const loan=await getLoan(db,loanId);
    if(!loan)return fail("Pinjaman tidak ditemukan.",404);
    if(!staff(user)&&loan.user_id!==user.id)return fail("Bukan tagihan milik akun ini.",403);
    const localTest=await isLocalTwoMinuteLoan(db,request,url,loanId);
    const bill=fineBillForLoan(loan,Date.now(),localTest);
    const amount=bill.total;
    const totals=await sums(db,loanId);
    const claims=await db.prepare(
      "SELECT id,claimed_idr,reference,status,submitted_at,reviewed_at,review_note " +
      "FROM fine_payment_claims WHERE loan_id=? ORDER BY submitted_at DESC LIMIT 20"
    ).bind(loanId).all();
    return ok({data:{loan_id:loan.id,book:loan.title,copy_code:loan.copy_code,
      status:loan.status,due_at:loan.due_at,assessed_idr:amount,
      late_idr:bill.late,damage_idr:bill.damage,loss_idr:bill.loss,
      verified_idr:totals.verified,
      pending_idr:totals.pending,balance_idr:Math.max(0,amount-totals.verified),
      damage_review_pending:loan.pending_damage_at!==null,
      every_two_days_idr:localTest?0:LATE_FINE_PER_2_DAYS,
      max_idr:localTest?LOCAL_TEST_LATE_FINE_IDR:LATE_FINE_CAP,
      test_duration_minutes:localTest?2:null,claims:claims.results}});
  }

  // Amount is ALWAYS derived from server-side D1, not from client parameters.
  const qrisPreview=path.match(/^\/api\/loans\/(\d+)\/qris-preview$/);
  if(method==="GET"&&qrisPreview){
    const id=safeId(qrisPreview[1]);
    if(!id)return fail("Nomor pinjaman tidak valid.");
    const loan=await getLoan(db,id);
    if(!loan)return fail("Pinjaman tidak ditemukan.",404);
    if(!staff(user)&&loan.user_id!==user.id)return fail("Bukan tagihan milik akun ini.",403);
    const totals=await sums(db,id);
    const localTest=await isLocalTwoMinuteLoan(db,request,url,id);
    const amount=fineBillForLoan(loan,Date.now(),localTest).total-totals.verified-totals.pending;
    if(loan.pending_damage_at!==null)
      return fail("Laporan buku rusak menunggu persetujuan Owner; QR nominal baru tersedia setelah disetujui.",409);
    if(totals.pending>0)return fail("Masih ada pembayaran menunggu verifikasi. Periksa dahulu agar tidak dibayar dua kali.",409);
    if(amount<=0)return fail("Tidak ada tagihan yang perlu dibayar.",409);
    const merchant=await effectiveMerchantQris(db);
    if(!merchant.payload)
      return fail("QRIS pilihan Owner belum memiliki data untuk pratinjau nominal. Gunakan QRIS statis.",409);
    try{
      const preview=previewQrisWithAmount(merchant.payload,amount);
      return ok({data:{qris_payload:preview.payload,amount_idr:preview.amountIdr,
        merchant_name:preview.merchantName,loan_id:id,
        experimental:true,auto_settled:false}});
    }catch(cause){if(cause instanceof QrisPayloadError)return fail(cause.message,409);throw cause;}
  }

  const payClaim=path.match(/^\/api\/loans\/(\d+)\/fine-claim$/);
  if(method==="POST"&&payClaim){
    const loanId=safeId(payClaim[1]);
    if(!loanId)return fail("Nomor pinjaman tidak valid.");
    const loan=await getLoan(db,loanId);
    if(!loan)return fail("Pinjaman tidak ditemukan.",404);
    if(!staff(user)&&loan.user_id!==user.id)return fail("Hanya pemilik pinjaman dapat melaporkan pembayaran.",403);
    const body=await request.json().catch(()=>null) as {amount_idr?:unknown;reference?:unknown}|null;
    const amount=Number(body?.amount_idr),reference=typeof body?.reference==="string"?body.reference.trim():"";
    if(!Number.isSafeInteger(amount)||amount<=0||amount>100_000_000||
      reference.length<4||reference.length>120)return fail("Isi nominal dan referensi transaksi QRIS yang valid.");
    if(loan.pending_damage_at!==null)
      return fail("Tunggu persetujuan Owner atas kondisi buku rusak sebelum melaporkan pembayaran.",409);
    const localTest=await isLocalTwoMinuteLoan(db,request,url,loanId);
    const due=fineBillForLoan(loan,Date.now(),localTest).total;
    const totals=await sums(db,loanId);
    const outstanding=due-totals.verified-totals.pending;
    if(amount>outstanding||outstanding<=0)return fail("Nominal melebihi sisa denda atau sudah ada pembayaran yang menunggu verifikasi.",409);
    await db.prepare(
      "INSERT INTO fine_payment_claims(loan_id,user_id,claimed_idr,reference,submitted_at) " +
      "VALUES(?,?,?,?,?)"
    ).bind(loan.id,loan.user_id,amount,reference,Date.now()).run();
    return ok({message:"Laporan pembayaran tercatat dan MENUNGGU pengecekan mutasi QRIS oleh Owner/Admin. Belum lunas otomatis."},201);
  }

  if(method==="GET"&&path==="/api/fine-claims"){
    const all=staff(user)&&url.searchParams.get("scope")==="all";
    const prepared=db.prepare(
      "SELECT p.id,p.loan_id,p.user_id,p.claimed_idr,p.reference,p.status,p.submitted_at," +
      "p.reviewed_at,p.review_note,u.display_name AS borrower,b.title,c.copy_code " +
      "FROM fine_payment_claims p JOIN users u ON u.id=p.user_id " +
      "JOIN loan_requests l ON l.id=p.loan_id JOIN books b ON b.id=l.book_id " +
      "LEFT JOIN book_copies c ON c.id=l.copy_id " +
      (all?"":"WHERE p.user_id=? ") + "ORDER BY p.submitted_at DESC LIMIT 150"
    );
    const result=await (all?prepared:prepared.bind(user.id)).all();
    return ok({data:result.results});
  }

  const review=path.match(/^\/api\/fine-claims\/(\d+)\/review$/);
  if(method==="POST"&&review){
    if(!staff(user))return fail("Hanya petugas dapat memverifikasi setoran QRIS.",403);
    const claimId=safeId(review[1]);
    if(!claimId)return fail("ID laporan pembayaran tidak valid.");
    const body=await request.json().catch(()=>null) as {
      decision?:unknown;note?:unknown;merchant_settlement_checked?:unknown;
    }|null;
    const decision=body?.decision;
    const note=typeof body?.note==="string"?body.note.trim():"";
    if(!["verified","rejected"].includes(String(decision))||note.length>300||
      (decision==="verified"&&(body?.merchant_settlement_checked!==true||note.length<4)))
      return fail("Sebelum tandai lunas, periksa transaksi masuk merchant QRIS dan isi referensi pemeriksaan.");
    const claim=await db.prepare(
      "SELECT id,loan_id,claimed_idr,status FROM fine_payment_claims WHERE id=?"
    ).bind(claimId).first<Claim>();
    if(!claim||claim.status!=="submitted")return fail("Laporan pembayaran sudah ditangani.",409);
    const loan=await getLoan(db,claim.loan_id);
    if(!loan)return fail("Pinjaman tidak ditemukan.",404);
    const localTest=await isLocalTwoMinuteLoan(db,request,url,claim.loan_id);
    const due=fineBillForLoan(loan,Date.now(),localTest).total;
    const totals=await sums(db,claim.loan_id);
    if(decision==="verified"&&claim.claimed_idr>due-totals.verified)
      return fail("Nominal lebih besar daripada denda yang belum dibayar. Jangan verifikasi ganda.",409);
    const updated=await db.prepare(
      "UPDATE fine_payment_claims SET status=?,reviewed_by=?,reviewed_at=?,review_note=? " +
      "WHERE id=? AND status='submitted'"
    ).bind(decision,user.id,Date.now(),note,claim.id).run();
    if(!updated.meta.changes)return fail("Laporan sudah diproses.",409);
    return ok({message:decision==="verified"?
      "Pembayaran diverifikasi setelah pemeriksaan mutasi merchant QRIS.":
      "Laporan pembayaran ditolak. Anggota dapat mengirim referensi baru."});
  }

  return null;
}
