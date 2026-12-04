import {useState} from "react";
import type {FormEvent} from "react";
import type {User} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import "./VerifyRegistration.css";

type Props={email:string;onVerified:(user:User)=>Promise<void>;onBack:()=>void};
export default function VerifyRegistration({email,onVerified,onBack}:Props){
 const [code,setCode]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("Kode verifikasi berlaku selama 5 menit. Pada mode lokal, kode muncul di terminal npm run dev.");
 async function verify(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");
  try{
   const result=await api("/api/auth/verify-registration",jsonRequest("POST",{email,code}));
   if(!result.user)throw Error("Akun belum dikonfirmasi oleh server.");
   await onVerified(result.user);
  }catch(e){setError(e instanceof Error?e.message:"OTP tidak valid.");}finally{setBusy(false);}
 }
 async function resend(){
  setBusy(true);setError("");
  try{const result=await api("/api/auth/resend-registration",jsonRequest("POST",{email}));setMessage(result.message||"Kode baru sudah diminta.");setCode("");}
  catch(e){setError(e instanceof Error?e.message:"Gagal mengirim ulang.");}finally{setBusy(false);}
 }
 return <section className="verify-panel" aria-label="Verifikasi email">
   <span className="eyebrow light">SATU LANGKAH LAGI</span>
   <h2>Periksa emailmu.</h2>
   <p>Kami telah meminta kode OTP untuk <strong>{email}</strong>. Masukkan enam digit tersebut agar akunmu aktif.</p>
   <form onSubmit={e=>void verify(e)}>
    <label htmlFor="ls-otp">Kode verifikasi</label>
    <input id="ls-otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} required />
    <button disabled={busy || code.length!==6} className="button button-primary" type="submit">{busy?"Memeriksa...":"Verifikasi & Aktifkan Akun"}</button>
   </form>
   {message && <p className="verify-notice" role="status">{message}</p>}
   {error && <p className="verify-error" role="alert">{error}</p>}
   <div className="verify-actions"><button type="button" onClick={()=>void resend()} disabled={busy}>Kirim ulang kode</button><button type="button" onClick={onBack} disabled={busy}>Kembali ke login</button></div>
  </section>;
}
