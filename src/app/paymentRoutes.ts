import type {Role,View} from "../shared/types";

/** Each feature screen has a canonical browser URL, even in the React SPA. */
export const FINE_PATH="/denda";
export const QRIS_SETTINGS_PATH="/owner/qris-statis";
export const LOGIN_PATH="/login";
export const REGISTER_PATH="/daftar";
export const FORGOT_PASSWORD_PATH="/lupa-password";
const fixed:Record<Exclude<View,"loans"|"detail">,string>={
  "home":"/","member-dashboard":"/anggota/dashboard","catalog":"/buku","favorites":"/rak-digital","profile":"/profil",
  "owner-dashboard":"/owner/dashboard","owner-reports":"/owner/laporan",
  "admin-dashboard":"/admin/dashboard","fines":FINE_PATH,
  "qris-settings":QRIS_SETTINGS_PATH,"racks":"/rak-fisik","labels":"/label-buku",
  "admin":"/owner/kelola-buku","owner":"/owner/tim",
  "admin-proposals":"/admin/pengajuan-buku","owner-approvals":"/owner/persetujuan-buku","incidents":"/kasus-buku"
};
const norm=(path:string)=>path.length>1?path.replace(/\/+$/,""):path;
export function appViewFromPath(pathname:string):View|null{
  const path=norm(pathname);
  if(["/pinjaman","/admin/peminjaman","/owner/pinjaman"].includes(path))return "loans";
  if(/^\/buku\/[1-9][0-9]*$/.test(path))return "detail";
  if(path==="/dashboard")return "home";
  for(const [view,route] of Object.entries(fixed))if(path===route)return view as View;
  return null;
}
export function bookIdFromPath(pathname:string):number|null{
  const match=norm(pathname).match(/^\/buku\/([1-9][0-9]*)$/);
  if(!match)return null;
  const id=Number(match[1]);return Number.isSafeInteger(id)?id:null;
}
export function browserPathForView(view:View,role?:Role,bookId?:number):string{
  if(view==="loans")return role==="owner"?"/owner/pinjaman":
    role==="admin"?"/admin/peminjaman":"/pinjaman";
  if(view==="detail")return bookId&&Number.isSafeInteger(bookId)&&bookId>0?
    "/buku/"+bookId:"/buku";
  return fixed[view];
}
export function authModeFromPath(pathname:string):"login"|"register"|null{
  const path=norm(pathname);
  return path===LOGIN_PATH?"login":path===REGISTER_PATH?"register":null;
}
export const forgotPasswordFromPath=(pathname:string)=>norm(pathname)===FORGOT_PASSWORD_PATH;
export function isRoleAllowedOnView(view:View,role:Role|undefined):boolean{
  switch(view){
    case "member-dashboard":return role==="user";
    case "owner-dashboard":case "owner-reports":case "owner":
    case "admin":case "qris-settings":case "owner-approvals":return role==="owner";
    case "admin-dashboard":case "admin-proposals":return role==="admin";
    case "racks":case "labels":case "incidents":return role==="owner"||role==="admin";
    case "loans":case "profile":case "favorites":return role!==undefined;
    default:return true;
  }
}
/** Retain billing-specific helpers for backwards compatibility. */
export function paymentViewFromPath(pathname:string):View|null{
  const path=norm(pathname);
  return path===FINE_PATH?"fines":path===QRIS_SETTINGS_PATH?"qris-settings":null;
}
export function canOpenPaymentView(view:View,role:Role|undefined):boolean{
  return view==="fines"?Boolean(role):view==="qris-settings"?role==="owner":true;
}
