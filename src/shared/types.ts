export type Role = "user" | "admin" | "owner";
export type User = { id: number; display_name: string; email: string; role: Role };
export type Book = { id:number;title:string;author:string;isbn:string;category:string;stock:number;synopsis:string;page_count:number|null;replacement_price_idr:number|null;cover_url:string|null;archived_at:string|null };
export type BookForm = Pick<Book,"title" | "author" | "isbn" | "category" | "stock" | "synopsis" | "page_count" | "replacement_price_idr">;
export type ApiResult<T=unknown> = {success:boolean;message?:string;data?:T;user?:User|null;id?:number;cover_url?:string;pending?:boolean;pending_otp?:boolean;email?:string;delivery?:"email"|"local";google_linked?:boolean;setup_required?:boolean;has_password?:boolean;new_account?:boolean};
export type View = "member-dashboard" | "admin-proposals" | "owner-approvals" | "incidents" | "owner-dashboard" | "owner-reports" | "fines" | "qris-settings" | "admin-dashboard" | "home" | "catalog" | "favorites" | "detail" | "admin" | "owner" | "loans" | "racks" | "labels" | "profile";
export const CATEGORIES = ["Semua", "Fiksi", "Pengembangan Diri", "Sejarah", "Teknologi", "Bisnis", "Pendidikan", "Lainnya"];
export const isStaff = (role:Role|undefined) => role==="admin" || role==="owner";
export const staffDashboardView = (role:Role):View => role==="owner" ? "owner-dashboard" : role==="admin" ? "admin-dashboard" : "member-dashboard";
