/** Read-only Owner monitoring, searchable across the entire loan history. */
import {fineBillForLoan} from "./library-payments";
import {annotateLocalBorrowMinutes} from "./local-two-minute-borrow";
type Actor={id:number;role:"user"|"admin"|"owner"};
type LoanRow={
  id:number;user_id:number;status:string;requested_at:number;approved_at:number|null;
  due_at:number|null;issued_at:number|null;returned_at:number|null;fine_idr:number;
  title:string;author:string;cover_url:string|null;borrower:string;borrower_email:string;
  copy_code:string|null;rack_code:string|null;rack_name:string|null;
  damage_amount_idr:number|null;damage_reported_at:number|null;
  pending_damage_at:number|null;lost_amount_idr:number|null;
  lost_status:"open"|"paid"|"waived"|null;verified_idr:number;pending_idr:number;
};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function ownerMemberLoansRoute(req:Request,env:Env,actor:Actor,url:URL):Promise<Response|null>{
  if(url.pathname!=="/api/owner/member-loans")return null;
  if(actor.role!=="owner")return json({success:false,message:"Hanya Owner boleh melihat seluruh pinjaman."},403);
  if(req.method!=="GET")return json({success:false,message:"Metode tidak didukung."},405);
  const search=(url.searchParams.get("search")??"").trim().toLowerCase();
  const offsetRaw=url.searchParams.get("offset")??"0";
  if(search.length>80||!/^(0|[1-9][0-9]{0,5})$/.test(offsetRaw))
    return json({success:false,message:"Parameter pencarian tidak valid."},400);
  const offset=Number(offsetRaw),now=Date.now();
  const from=" FROM loan_requests l JOIN users u ON u.id=l.user_id "+
    "JOIN books b ON b.id=l.book_id LEFT JOIN book_copies c ON c.id=l.copy_id "+
    "LEFT JOIN library_racks r ON r.id=c.rack_id ";
  const where=" WHERE (?='' OR instr(lower(u.display_name),?)>0 "+
    "OR instr(lower(u.email),?)>0 OR instr(lower(b.title),?)>0 "+
    "OR instr(lower(COALESCE(c.copy_code,'')),?)>0 OR instr(CAST(l.id AS TEXT),?)>0)";
  const args=[search,search,search,search,search,search];
  const [overview,count,found]=await Promise.all([
    env.DB.prepare("SELECT COUNT(*) total,"+
      "COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) pending,"+
      "COALESCE(SUM(CASE WHEN status='active' THEN 1 ELSE 0 END),0) active,"+
      "COALESCE(SUM(CASE WHEN status='active' AND due_at<? THEN 1 ELSE 0 END),0) overdue "+
      "FROM loan_requests").bind(now).first(),
    env.DB.prepare("SELECT COUNT(*) total"+from+where).bind(...args).first<{total:number}>(),
    env.DB.prepare("SELECT l.id,l.user_id,l.status,l.requested_at,l.approved_at,"+
      "l.due_at,l.issued_at,l.returned_at,l.fine_idr,b.title,b.author,b.cover_url,"+
      "u.display_name borrower,u.email borrower_email,c.copy_code,r.code rack_code,r.name rack_name,"+
      "d.amount_idr damage_amount_idr,d.reported_at damage_reported_at,"+
      "lc.amount_idr lost_amount_idr,lc.status lost_status,"+
      "(SELECT MIN(p.created_at) FROM book_change_requests p WHERE p.loan_id=l.id "+
      "AND p.kind='damage' AND p.status='pending') pending_damage_at,"+
      "COALESCE(pay.verified,0) verified_idr,COALESCE(pay.pending,0) pending_idr"+
      from+" LEFT JOIN book_damage_cases d ON d.loan_id=l.id "+
      "LEFT JOIN book_loss_compensations lc ON lc.loan_id=l.id "+
      "LEFT JOIN (SELECT loan_id,SUM(CASE WHEN status='verified' THEN claimed_idr ELSE 0 END) verified,"+
      "SUM(CASE WHEN status='submitted' THEN claimed_idr ELSE 0 END) pending "+
      "FROM fine_payment_claims GROUP BY loan_id) pay ON pay.loan_id=l.id "+
      where+" ORDER BY CASE l.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,"+
      "l.requested_at DESC,l.id DESC LIMIT 80 OFFSET ?").bind(...args,offset).all<LoanRow>()
  ]);
  const annotated=await annotateLocalBorrowMinutes(env.DB,req,url,found.results);
  const data=annotated.map(row=>{
    const bill=fineBillForLoan(row,now,row.test_duration_minutes===2);
    return {
      id:row.id,status:row.status,title:row.title,author:row.author,cover_url:row.cover_url,
      borrower:row.borrower,borrower_email:row.borrower_email,
      copy_code:row.copy_code,rack_code:row.rack_code,rack_name:row.rack_name,
      requested_at:row.requested_at,approved_at:row.approved_at,issued_at:row.issued_at,
      due_at:row.due_at,returned_at:row.returned_at,test_duration_minutes:row.test_duration_minutes??null,
      overdue:row.status==="active"&&row.due_at!==null&&row.due_at<now,
      late_idr:bill.late,damage_idr:bill.damage,loss_idr:bill.loss,
      verified_idr:row.verified_idr,pending_idr:row.pending_idr,
      total_idr:bill.total,balance_idr:Math.max(0,bill.total-row.verified_idr),
      damage_approval_pending:row.pending_damage_at!==null
    };
  });
  return json({success:true,data,total:count?.total??0,overview:overview??{},
    has_more:offset+data.length<(count?.total??0),calculated_at:now});
}
