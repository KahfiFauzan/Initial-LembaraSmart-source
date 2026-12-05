import {isDirectLocalRequest} from "./local-access";
import {calculateFineForLoan} from "./library-payments";
import {isLocalTwoMinuteLoan} from "./local-two-minute-borrow";

/**
 * LOCAL DEV-ONLY: move one active loan's due date to test overdue fines.
 * Real wall-clock time, production D1, staff permissions and payment records
 * are never changed. An original due_at snapshot is saved on first change.
 *
 * The test loan must be ACTIVE and have no incidents, proposals or payments.
 * After an actual return/claim, restoring it is deliberately forbidden:
 * a previous D1 local export should be used to restore the whole test.
 */
type User={id:number;role:"owner"|"admin"|"user"};
type LoanRow={
  id:number;title:string;borrower:string;status:string;issued_at:number|null;
  due_at:number|null;claim_count:number;loss_count:number;damage_count:number;
  proposal_count:number;fine_idr:number;
};
type Snapshot={loan_id:number;original_due_at:number;created_at:number};
const DAY=86_400_000;
const FIVE_MINUTES=5*60_000;
const DAYS=[0,1,3,5,7,11] as const;
const table="local_only_loan_time_snapshots";
const ok=(data:Record<string,unknown>,status=200)=>
  Response.json({success:true,...data},{status,headers:{"Cache-Control":"no-store"}});
const fail=(message:string,status=400)=>
  Response.json({success:false,message},{status,headers:{"Cache-Control":"no-store"}});
const clean=(loan:LoanRow)=>loan.status==="active"&&loan.due_at!==null&&
  loan.claim_count===0&&loan.loss_count===0&&loan.damage_count===0&&
  loan.proposal_count===0&&loan.fine_idr===0;
async function hasTable(db:D1Database){
  const row=await db.prepare(
    "SELECT 1 AS found FROM sqlite_master WHERE type='table' AND name=?"
  ).bind(table).first<{found:number}>();
  return Boolean(row?.found);
}
async function snapshotOf(db:D1Database,id:number):Promise<Snapshot|null>{
  if(!await hasTable(db))return null;
  return db.prepare("SELECT loan_id,original_due_at,created_at FROM "+table+
    " WHERE loan_id=?").bind(id).first<Snapshot>();
}
const readLoan="SELECT l.id,l.status,l.issued_at,l.due_at,l.fine_idr,b.title,"+
  "u.display_name AS borrower,"+
  "(SELECT COUNT(*) FROM fine_payment_claims p WHERE p.loan_id=l.id) AS claim_count,"+
  "(SELECT COUNT(*) FROM book_loss_cases c WHERE c.loan_id=l.id) AS loss_count,"+
  "(SELECT COUNT(*) FROM book_damage_cases c WHERE c.loan_id=l.id) AS damage_count,"+
  "(SELECT COUNT(*) FROM book_change_requests r WHERE r.loan_id=l.id AND "+
  "r.kind='damage' AND r.status='pending') AS proposal_count "+
  "FROM loan_requests l JOIN books b ON b.id=l.book_id "+
  "JOIN users u ON u.id=l.user_id";
export async function devLoanTimeRoute(
  request:Request,env:Env,user:User,url:URL
):Promise<Response|null>{
  if(url.pathname!=="/api/dev/loan-time")return null;
  // Do not even allow reads on a public deployment, LAN host or tunnel.
  if(!isDirectLocalRequest(request,url))
    return fail("Simulasi waktu hanya boleh diakses langsung melalui localhost.",403);
  if(user.role!=="owner"&&user.role!=="admin")
    return fail("Simulasi keterlambatan hanya untuk Owner/Admin lokal.",403);
  const db=env.DB,method=request.method;
  if(method==="GET"){
    const active=await db.prepare(readLoan+" WHERE l.status='active' "+
      "ORDER BY l.id DESC LIMIT 100").all<LoanRow>();
    const saved=(await hasTable(db))?
      await db.prepare("SELECT loan_id,original_due_at,created_at FROM "+table).all<Snapshot>():
      {results:[] as Snapshot[]};
    const snapshots=new Map((saved.results??[]).map(item=>[item.loan_id,item]));
    return ok({data:await Promise.all((active.results??[]).map(async loan=>{
      const snapshot=snapshots.get(loan.id);
      return {
        id:loan.id,title:loan.title,borrower:loan.borrower,
        due_at:loan.due_at,original_due_at:snapshot?.original_due_at??loan.due_at,
        simulated:Boolean(snapshot),editable:clean(loan),
        current_late_idr:await calculateFineForLoan(db,request,url,loan.id,loan.due_at),
        issued_at:loan.issued_at
      };
    })),allowed_late_days:[...DAYS],five_minutes_modes:["due_in_5_minutes","overdue_5_minutes"],local_only:true});
  }
  if(method!=="POST")return fail("Metode simulasi tidak didukung.",405);
  const body=await request.json().catch(()=>null) as {
    loan_id?:unknown;action?:unknown;days_late?:unknown;five_minutes_mode?:unknown
  }|null;
  const loanId=body?.loan_id,action=body?.action;
  if(!Number.isSafeInteger(loanId)||Number(loanId)<=0)
    return fail("Nomor transaksi pinjaman tidak valid.");
  if(action!=="simulate"&&action!=="restore")
    return fail("Pilih tindakan simulate atau restore.");
  const row=await db.prepare(readLoan+" WHERE l.id=?").bind(loanId).first<LoanRow>();
  if(!row)return fail("Pinjaman tidak ditemukan di database lokal.",404);
  if(!clean(row))return fail(
    "Hanya pinjaman aktif tanpa transaksi pembayaran, kerusakan, kehilangan, "+
    "atau persetujuan tertunda yang boleh disimulasikan/dipulihkan.",409);
  const saved=await snapshotOf(db,row.id);
  if(action==="restore"){
    if(!saved)return fail("Tidak ada tanggal asli yang perlu dipulihkan.",409);
    await db.batch([
      db.prepare("UPDATE loan_requests SET due_at=? WHERE id=? AND status='active'").
        bind(saved.original_due_at,row.id),
      db.prepare("DELETE FROM "+table+" WHERE loan_id=?").bind(row.id)
    ]);
    return ok({message:"Tanggal jatuh tempo asli berhasil dipulihkan.",
      loan_id:row.id,due_at:saved.original_due_at,simulated:false,
      fine_idr:await calculateFineForLoan(db,request,url,row.id,saved.original_due_at)});
  }
  const mode=body?.five_minutes_mode;
  const days=body?.days_late;
  const fiveMinutes=mode==="due_in_5_minutes"||mode==="overdue_5_minutes";
  if(!fiveMinutes&&
    (typeof days!=="number"||!DAYS.some(value=>value===days)))
    return fail("Pilih jatuh tempo 5 menit lagi, sudah telat 5 menit, atau telat 1/3/5/7/11 hari.");
  if(mode!==undefined&&!fiveMinutes)
    return fail("Mode simulasi 5 menit tidak valid.");
  // Real loans still use Rp50k/two days; two-minute trials incur flat Rp20k.
  // No system clock override; D1 still keeps all real event timestamps.
  const now=Date.now();
  const dueAt=mode==="due_in_5_minutes"?now+FIVE_MINUTES:
    mode==="overdue_5_minutes"?now-FIVE_MINUTES:
      days===0?now+DAY:now-Number(days)*DAY;
  // A table is created ONLY after direct local request + authenticated staff
  // mutation. No production migration, no write to actual cloud D1.
  if(!await hasTable(db)){
    await db.prepare("CREATE TABLE IF NOT EXISTS "+table+" ("+
      "loan_id INTEGER PRIMARY KEY REFERENCES loan_requests(id) ON DELETE CASCADE,"+
      "original_due_at INTEGER NOT NULL,"+
      "created_at INTEGER NOT NULL)").run();
  }
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO "+table+
      "(loan_id,original_due_at,created_at) VALUES (?,?,?)").
      bind(row.id,row.due_at,now),
    db.prepare("UPDATE loan_requests SET due_at=? WHERE id=? AND status='active'").
      bind(dueAt,row.id)
  ]);
  const trial=await isLocalTwoMinuteLoan(db,request,url,row.id);
  const firstFine=trial?"Rp20.000":"Rp50.000";
  const message=mode==="due_in_5_minutes"?
    "Jatuh tempo dalam 5 menit. Sesudah lewat, denda mulai "+firstFine+".":
    mode==="overdue_5_minutes"?
      "Buku sudah terlambat 5 menit. Estimasi denda "+firstFine+".":
      days===0?"Mode tepat waktu diaktifkan.":
        "Simulasi telat "+days+" hari diaktifkan (LOCAL ONLY).";
  return ok({message,loan_id:row.id,
    original_due_at:saved?.original_due_at??row.due_at,
    due_at:dueAt,days_late:fiveMinutes?null:days,
    five_minutes_mode:fiveMinutes?mode:null,
    fine_idr:await calculateFineForLoan(db,request,url,row.id,dueAt,now),simulated:true});
}
