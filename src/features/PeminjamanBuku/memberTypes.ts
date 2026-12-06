export type Loan = {
 id:number;book_id:number;user_id:number;copy_id:number|null;status:string;
 duration_days:number;test_duration_minutes?:2|null;approved_at:number|null;requested_at:number;issued_at:number|null;
 due_at:number|null;returned_at:number|null;fine_idr:number;
 title:string;author:string;isbn:string;cover_url?:string|null;copy_code:string|null;replacement_price_idr?:number|null;
 borrower?:string;borrower_email?:string;
 loss_id?:number|null;loss_status?:string|null;damage_status?:string|null;
};
export type MemberLookup = {
 member:{id:number;display_name:string;email:string};
 loans:Loan[];
};
export type CopyOption = {id:number;copy_code:string;copy_number:number;rack_code:string|null};
export type LossCase = {
 id:number;loan_id:number;user_id:number;status:"reported"|"replaced";
 title:string;borrower:string;old_copy_code:string;old_isbn:string;reported_at:number;
 replacement_copy_code:string|null;replacement_isbn:string|null;replacement_store:string|null;
 purchase_receipt_number:string|null;condition_note:string;resolved_at:number|null;
 original_verified_by:number|null;compensation_idr:number|null;compensation_status:"open"|"paid"|"waived"|null;
};
export type DamageCase = {
 id:number;loan_id:number;user_id:number;status:"reported"|"settled";
 title:string;borrower:string;old_copy_code:string;amount_idr:number;
 notes:string;late_idr:number;reported_at:number;settled_at:number|null;
};
export type FineSummary = {
 loan_id:number;book:string;copy_code:string|null;status:string;due_at:number|null;
 assessed_idr:number;verified_idr:number;pending_idr:number;balance_idr:number;
 damage_review_pending?:boolean;
 every_two_days_idr:number;late_idr:number;damage_idr:number;loss_idr:number;max_idr:number;test_duration_minutes?:2|null;
 claims:{id:number;claimed_idr:number;reference:string;status:string;submitted_at:number;reviewed_at:number|null;review_note:string}[];
};
export type QrisSettings = {configured:boolean;using_default:boolean;experimental_amount_ready:boolean;
  merchant_name:string|null;image_data_url:string|null;updated_at:number|null};
export type QrisAmountPreview = {
  qris_payload:string;amount_idr:number;merchant_name:string;loan_id?:number;
  experimental:true;auto_settled:false;
};
export type PaymentClaim = {
 id:number;loan_id:number;user_id:number;claimed_idr:number;reference:string;status:string;
 submitted_at:number;reviewed_at:number|null;review_note:string;borrower:string;title:string;copy_code:string|null;
};
export const idr=(amount:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(amount);
export const localDate=(time:number|null)=> time===null?"Belum ditentukan":
  new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(time))+" WIB";
export function statusLabel(loan:Loan):string {
 if(loan.loss_status==="reported")return "Buku hilang – menunggu kompensasi atau pengganti asli";
 if(loan.damage_status==="reported")return "Buku rusak – tunggu pembayaran";
 if(loan.status==="pending")return loan.approved_at?"Disetujui; menunggu buku":"Menunggu petugas";
 if(loan.status==="active")return "Sedang dipinjam";
 if(loan.status==="returned")return "Selesai / dikembalikan";
 if(loan.status==="cancelled")return "Dibatalkan";
 if(loan.status==="rejected")return "Ditolak";
 return loan.status;
}
