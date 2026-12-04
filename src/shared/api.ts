import type { ApiResult } from "./types";
export async function api<T=unknown>(url:string,init?:RequestInit):Promise<ApiResult<T>> {
 const response = await fetch(url,{credentials:"same-origin",cache:"no-store",...init});
 const body = await response.json().catch(()=>null) as ApiResult<T>|null;
 if (!response.ok || !body?.success) throw new Error(body?.message || `HTTP ${response.status}`);
 return body;
}
export function jsonRequest(method:string,value:unknown):RequestInit {
 return {method,headers:{"Content-Type":"application/json"},body:JSON.stringify(value)};
}
