import {isDirectLocalRequest} from "./local-access";

/**
 * Exactly ONE development-only loan duration: 2 minutes.
 *
 * Public database schema remains CHECK(duration_days BETWEEN 1 AND 7).
 * We store duration_days=1 for valid schema compatibility and keep a separate
 * local-only FK-linked marker so checkout uses 2 minutes, not 1 day.
 * The table is created ONLY by a direct localhost loan request, not migration.
 */
export const LOCAL_BORROW_TEST_MINUTES=2;
export const LOCAL_BORROW_TEST_MS=LOCAL_BORROW_TEST_MINUTES*60_000;
const TABLE="local_only_two_minute_borrows";

export function isLocalBorrowTestRequest(req:Request,url:URL):boolean{
  return isDirectLocalRequest(req,url);
}

async function exists(db:D1Database):Promise<boolean>{
  const row=await db.prepare("SELECT 1 AS present FROM sqlite_master "+
    "WHERE type='table' AND name=?").bind(TABLE).first<{present:number}>();
  return Boolean(row?.present);
}

export async function ensureLocalBorrowTable(db:D1Database):Promise<void>{
  await db.prepare("CREATE TABLE IF NOT EXISTS "+TABLE+" ("+
    "loan_id INTEGER PRIMARY KEY REFERENCES loan_requests(id) ON DELETE CASCADE,"+
    "duration_minutes INTEGER NOT NULL CHECK(duration_minutes=2),"+
    "created_at INTEGER NOT NULL)").run();
}

/**
 * Called from the same D1 batch that INSERTs the pending loan.
 * The first INSERT must succeed. The local marker INSERT uses the just-created
 * pending user's book, so it cannot attach to another member's loan.
 */
export function prepareLocalBorrowMarker(
  db:D1Database,userId:number,bookId:number,now:number
):D1PreparedStatement{
  return db.prepare("INSERT INTO "+TABLE+
    "(loan_id,duration_minutes,created_at) "+
    "SELECT id,2,? FROM loan_requests "+
    "WHERE user_id=? AND book_id=? AND status='pending' "+
    "ORDER BY id DESC LIMIT 1").bind(now,userId,bookId);
}

/** Fixed fine for a direct-localhost two-minute loan, never for normal 1-7 day loans. */
export const LOCAL_TEST_LATE_FINE_IDR=20_000;
export function calculateLocalTestLateFine(dueAt:number|null,at=Date.now()):number{
  return dueAt!==null && at>dueAt?LOCAL_TEST_LATE_FINE_IDR:0;
}
/** A loan is a trial ONLY when the server finds its marker in local D1. */
export async function isLocalTwoMinuteLoan(
  db:D1Database,request:Request,url:URL,loanId:number
):Promise<boolean>{
  if(!isLocalBorrowTestRequest(request,url)||!await exists(db))return false;
  const row=await db.prepare("SELECT 1 AS trial FROM "+TABLE+
    " WHERE loan_id=? AND duration_minutes=2").bind(loanId).first<{trial:number}>();
  return row?.trial===1;
}
export type BorrowDuration={dueAt:number;display:string;testTwoMinutes:boolean};
export async function checkoutBorrowDuration(
  db:D1Database,request:Request,url:URL,
  loanId:number,durationDays:number,now:number
):Promise<BorrowDuration>{
  const normal={dueAt:now+durationDays*86_400_000,
    display:durationDays+" hari",testTwoMinutes:false};
  if(!isLocalBorrowTestRequest(request,url)||!await exists(db))return normal;
  const item=await db.prepare("SELECT duration_minutes FROM "+TABLE+
    " WHERE loan_id=?").bind(loanId).first<{duration_minutes:number}>();
  if(item?.duration_minutes!==2)return normal;
  return {dueAt:now+LOCAL_BORROW_TEST_MS,
    display:"2 menit (UJI LOKAL)",testTwoMinutes:true};
}

/** Display marker for local-only loan list and staff member lookup. */
export async function annotateLocalBorrowMinutes<T extends {id:number}>(
  db:D1Database,request:Request,url:URL,rows:T[]
):Promise<(T&{test_duration_minutes?:2})[]>{
  if(rows.length===0||!isLocalBorrowTestRequest(request,url)||!await exists(db))
    return rows;
  const ids=rows.map(item=>item.id).filter(id=>Number.isSafeInteger(id)&&id>0);
  if(!ids.length)return rows;
  const query="SELECT loan_id FROM "+TABLE+" WHERE loan_id IN ("+
    ids.map(()=>"?").join(",")+")";
  const marked=await db.prepare(query).bind(...ids).all<{loan_id:number}>();
  const twoMinuteIds=new Set((marked.results??[]).map(item=>item.loan_id));
  return rows.map(row=>twoMinuteIds.has(row.id)?
    {...row,test_duration_minutes:2 as const}:row);
}
