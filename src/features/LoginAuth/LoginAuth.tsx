import {useState,type Dispatch,type SetStateAction,type FormEvent} from "react";
import {Eye,EyeOff} from "lucide-react";
import {Input} from "../../components/ui/input";
import {Button} from "../../components/ui/button";
import GoogleAuthButton from "./GoogleAuthButton";
import "./LoginAuth.css";
type Mode="login"|"register";
type AuthForm={display_name:string;email:string;password:string};
type Props={authMode:Mode;authForm:AuthForm;setAuthForm:Dispatch<SetStateAction<AuthForm>>;
 busy:boolean;handleAuth:(event:FormEvent<HTMLFormElement>)=>Promise<void>;
 setAuthMode:(mode:Mode|null)=>void;setForgotOpen:(value:boolean)=>void;resetMessages:()=>void;handleGoogle:()=>Promise<void>;};
export default function LoginAuth({authMode,authForm,setAuthForm,busy,handleAuth,setAuthMode,setForgotOpen,resetMessages,handleGoogle}:Props){
 const [showPassword,setShowPassword]=useState(false);
 const register=authMode==="register";
 return <section className="auth-panel ls-auth-v2" aria-labelledby="auth-heading">
  <header className="ls-auth-heading"><h1 id="auth-heading">{register?"Buat akun":"Masuk ke LembaraSmart"}</h1><p>{register?"Daftar dengan email. Kami akan mengirim kode verifikasi.":"Gunakan akun yang sudah terdaftar."}</p></header>
  <form className="auth-form" onSubmit={event=>void handleAuth(event)}>
   {register&&<label>Nama panggilan<Input required minLength={2} maxLength={50} autoComplete="nickname" value={authForm.display_name} onChange={event=>setAuthForm({...authForm,display_name:event.target.value})}/></label>}
   <label>Email<Input required type="email" autoComplete="email" value={authForm.email} onChange={event=>setAuthForm({...authForm,email:event.target.value})}/></label>
   <div className="ls-auth-password-field"><label htmlFor="ls-auth-password">Kata sandi</label><div className="ls-auth-password"><Input id="ls-auth-password" required type={showPassword?"text":"password"} minLength={register?10:1} autoComplete={register?"new-password":"current-password"} value={authForm.password} onChange={event=>setAuthForm({...authForm,password:event.target.value})}/><button type="button" aria-label={showPassword?"Sembunyikan kata sandi":"Tampilkan kata sandi"} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>{register?<small>Minimal 10 karakter.</small>:<button className="forgot-link" type="button" onClick={()=>{resetMessages();setAuthMode(null);setForgotOpen(true);}}>Lupa kata sandi?</button>}</div>
   <Button type="submit" disabled={busy}>{busy?"Memproses...":register?"Daftar dengan email & OTP":"Masuk"}</Button>
  </form>
  <div className="google-auth-separator" aria-hidden="true">atau</div>
  <GoogleAuthButton busy={busy} onClick={handleGoogle} label={register?"Daftar / masuk dengan Google":"Masuk dengan Google"}/>
  <p className="form-switch">{register?"Sudah punya akun?":"Belum punya akun?"} <button type="button" disabled={busy} onClick={()=>{resetMessages();setShowPassword(false);setAuthMode(register?"login":"register");}}>{register?"Masuk":"Daftar"}</button></p>
  <button className="ls-auth-back" type="button" disabled={busy} onClick={()=>{resetMessages();setAuthMode(null);}}>Kembali ke beranda</button>
 </section>;
}
