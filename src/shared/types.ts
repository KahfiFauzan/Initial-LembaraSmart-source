export type Role = "user" | "admin" | "owner";
export type User = { id: number; display_name: string; email: string; role: Role };
export type Book = { id:number;title:string;author:string;isbn:string;category:string;stock:number;synopsis:string;page_count:number|null;cover_url:string|null;archived_at:string|null };
export type BookForm = Pick<Book,"title" | "author" | "isbn" | "category" | "stock" | "synopsis" | "page_count">;
export type ApiResult<T=unknown> = {success:boolean;message?:string;data?:T;user?:User|null;id?:number;cover_url?:string;pending?:boolean;email?:string;google_linked?:boolean;setup_required?:boolean};
export type View = "home" | "catalog" | "favorites" | "detail" | "admin" | "owner" | "loans" | "racks" | "labels" | "incidents";
export const CATEGORIES = ["Semua", "Fiksi", "Pengembangan Diri", "Sejarah", "Teknologi", "Bisnis", "Pendidikan", "Lainnya"];
export const isStaff = (role:Role|undefined) => role==="admin" || role==="owner";
