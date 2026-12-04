import { addNotification } from "./notifications";
/** Registration by 6-digit email OTP, without changing pre-existing D1 accounts. */
type RegistrationEnv = Env & { PASSWORD_RESET_SECRET?: string; RESEND_API_KEY?: string; MAIL_FROM?: string };
const TTL = 5 * 60 * 1000;
const COOLDOWN = 60 * 1000;
const enc = new TextEncoder();
const json = (data:unknown,status=200,headers:HeadersInit={}):Response => Response.json(data,{status,headers:{"Cache-Control":"no-store",...headers}});
const fail = (message:string,status=400) => json({success:false,message},status);
const norm = (s:unknown) => typeof s==="string" ? s.trim().toLowerCase() : "";
function toHex(bytes:Uint8Array):string{return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");}
function salt():string {return toHex(crypto.getRandomValues(new Uint8Array(16)));}
async function pbkdf2(password:string, keySalt:string):Promise<string>{
  const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(keySalt),iterations:210000,hash:"SHA-256"},key,256);
  return toHex(new Uint8Array(bits));
}
async function hmac(env:RegistrationEnv,value:string):Promise<string>{
  if (!env.PASSWORD_RESET_SECRET || env.PASSWORD_RESET_SECRET.length<32) throw Error("PASSWORD_RESET_SECRET tidak tersedia");
  const key=await crypto.subtle.importKey("raw",enc.encode(env.PASSWORD_RESET_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return toHex(new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value))));
}
function otp():string{
 const buffer=new Uint32Array(1); const max=Math.floor(4294967296/1e6)*1e6;
 do{crypto.getRandomValues(buffer);}while(buffer[0]>=max);
 return String(buffer[0]%1e6).padStart(6,"0");
}
function safeEqual(a:string,b:string):boolean{
 if(a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
function escapeHtml(value:string):string{return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c));}
function brandedEmail(name:string,code:string,logoUrl:string):string{
 const display=escapeHtml(name),logo=escapeHtml(logoUrl);
 return `<!doctype html><html lang="id"><body style="margin:0;padding:30px 16px;background:#F6F3EB;font-family:Arial,sans-serif;color:#112D46">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:auto;background:white;border:1px solid #DFE5E6;border-radius:12px;overflow:hidden">
 <tr><td style="padding:24px 30px;border-bottom:1px solid #E7EAEB"><img src="${logo}" alt="LembaraSmart" width="210" style="display:block;width:210px;height:auto"></td></tr>
 <tr><td style="padding:28px 30px"><div style="font-size:11px;letter-spacing:2px;color:#3B779A;font-weight:bold">VERIFIKASI AKUN</div>
 <h1 style="font-family:Georgia,serif;font-size:30px;font-weight:normal;margin:12px 0 18px;color:#112D46">Selamat datang di LembaraSmart!</h1>
 <p style="font-size:14px;line-height:1.7">Halo <b>${display}</b>, terima kasih sudah mendaftar. Masukkan kode berikut untuk mengaktifkan akunmu:</p>
 <div style="background:#EFF4F6;border-radius:8px;text-align:center;padding:25px;margin:25px 0"><div style="font-size:12px;color:#577388">KODE VERIFIKASI</div>
 <div style="font-size:40px;letter-spacing:9px;font-weight:bold;color:#112D46;padding:9px 0">${code}</div><div style="font-size:12px;color:#607B8B">Berlaku selama 5 menit</div></div>
 <p style="font-size:13px;color:#657889;line-height:1.6">Jangan bagikan kode ini kepada siapa pun. Jika kamu tidak merasa mendaftar, abaikan email ini.</p>
 <div style="padding:21px;border-top:1px solid #E7EAEB;background:#F8FAFA;margin-top:28px"><h2 style="font-size:16px;margin:0 0 8px">Buku favoritmu menanti.</h2>
 <p style="font-size:13px;line-height:1.7;margin:0">Dengan LembaraSmart, meminjam buku fisik di perpustakaan jadi lebih mudah. Jelajahi koleksi, cek ketersediaan, dan ajukan peminjaman dengan praktis.</p></div></td></tr>
 <tr><td style="padding:18px 30px;background:#112D46;color:#E3EFF5;font-size:12px;text-align:center">LembaraSmart · Perpustakaan, lebih mudah dijangkau</td></tr>
 </table></body></html>`;
}
async function sendEmail(env:RegistrationEnv,url:URL,email:string,name:string,code:string):Promise<"local"|"email"|false>{
 if ((url.hostname==="localhost" || url.hostname==="127.0.0.1") && (!env.RESEND_API_KEY || !env.MAIL_FROM)) {
  console.log(`[LEMBARASMART LOCAL] OTP pendaftaran ${email}: ${code}`);return "local";
 }
 if(!env.RESEND_API_KEY || !env.MAIL_FROM)return false;
 try{
  const logo=`${url.origin}/lembarasmart-horizontal.png`;
  const result=await fetch("https://api.resend.com/emails",{
    method:"POST",headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,"Content-Type":"application/json"},
    body:JSON.stringify({from:env.MAIL_FROM,to:[email],subject:"Verifikasi akun LembaraSmart — kode 6 digit",html:brandedEmail(name,code,logo),text:`Halo ${name}, kode verifikasi LembaraSmart kamu: ${code}. Berlaku 5 menit. Jangan bagikan kepada siapa pun.`})
  });if(!result.ok)console.error("Resend registration",result.status);return result.ok ? "email" : false;
 }catch(err){console.error("Registration email failed",err);return false;}
}
async function limited(env:RegistrationEnv,request:Request,email:string):Promise<boolean>{
 const ip=request.headers.get("CF-Connecting-IP")||"local-test";
 const key=await hmac(env,`register-rate:${ip}:${email}`);
 const now=Date.now(),windowMs=15*60*1000;
 await env.DB.prepare(`INSERT INTO password_reset_limits(key_hash,window_started,counter) VALUES(?,?,1)
 ON CONFLICT(key_hash) DO UPDATE SET counter=CASE WHEN excluded.window_started-window_started>=? THEN 1 ELSE counter+1 END,
 window_started=CASE WHEN excluded.window_started-window_started>=? THEN excluded.window_started ELSE window_started END`)
 .bind(key,now,windowMs,windowMs).run();
 const row=await env.DB.prepare("SELECT counter FROM password_reset_limits WHERE key_hash=?").bind(key).first<{counter:number}>();
 return (row?.counter||0)<=8;
}
export async function registrationRoute(request:Request,envInput:Env,url:URL,createSession:(userId:number)=>Promise<string>):Promise<Response|null>{
 const env=envInput as RegistrationEnv;
 const path=url.pathname,method=request.method;
 if(method!=="POST" || !["/api/auth/register","/api/auth/verify-registration","/api/auth/resend-registration"].includes(path))return null;
 if(!env.PASSWORD_RESET_SECRET || env.PASSWORD_RESET_SECRET.length<32)return fail("Secret OTP belum dikonfigurasi.",503);
 const data=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!data || typeof data!=="object" || Array.isArray(data))return fail("Data pendaftaran tidak valid.");
 const email=norm(data.email);
 if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("Email tidak valid.");
 const now=Date.now();
 if(path==="/api/auth/verify-registration"){
  const code=typeof data.code==="string"?data.code.trim():"";
  if(!/^\d{6}$/.test(code))return fail("Kode OTP harus 6 digit.");
  const record=await env.DB.prepare("SELECT * FROM pending_registrations WHERE email=?").bind(email).first<{
   email:string;display_name:string;password_hash:string;password_salt:string;code_hash:string;expires_at:number;attempts:number
  }>();
  if(!record || record.expires_at<now || record.attempts>=5)return fail("Kode kedaluwarsa atau terlalu banyak percobaan. Silakan kirim ulang.",410);
  const candidate=await hmac(env,`register:${email}:${code}`);
  // Increment attempt before comparison, so repeated guessing is limited.
  await env.DB.prepare("UPDATE pending_registrations SET attempts=attempts+1 WHERE email=? AND attempts<5").bind(email).run();
  if(!safeEqual(record.code_hash,candidate))return fail("Kode OTP salah.");
  try{
   const inserted=await env.DB.prepare(`INSERT INTO users (display_name,email,password_hash,password_salt,role)
    SELECT display_name,email,password_hash,password_salt,'user' FROM pending_registrations
    WHERE email=? AND code_hash=? AND expires_at>=? AND attempts<=5`).bind(email,candidate,now).run();
   if(!inserted.meta.changes)return fail("Kode sudah tidak berlaku. Silakan daftar ulang.",410);
   await env.DB.prepare("DELETE FROM pending_registrations WHERE email=?").bind(email).run();
   const id=Number(inserted.meta.last_row_id);
   const sessionCookie=await createSession(id);
   try { await addNotification(env.DB,id,null,"welcome","Selamat datang di LembaraSmart",
      "Akunmu sudah aktif. Jelajahi katalog, simpan bacaan favorit, dan ajukan peminjaman hingga 7 hari."); }
   catch { console.error("Gagal mencatat notifikasi selamat datang."); }
   return json({success:true,message:"Akun LembaraSmart berhasil diverifikasi.",user:{id,display_name:record.display_name,email,role:"user"}},201,{"Set-Cookie":sessionCookie});
  }catch(error){if(error instanceof Error && error.message.includes("UNIQUE constraint"))return fail("Email ini sudah terdaftar.",409);throw error;}
 }
 if(!await limited(env,request,email))return fail("Terlalu banyak permintaan OTP. Coba lagi nanti.",429);
 const existing=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
 if(existing)return fail("Email sudah terdaftar. Silakan masuk.",409);
 const previous=await env.DB.prepare("SELECT last_sent_at FROM pending_registrations WHERE email=?").bind(email).first<{last_sent_at:number}>();
 if(previous && now-previous.last_sent_at<COOLDOWN)return fail("Tunggu 60 detik sebelum meminta kode lagi.",429);
 let name:string,hash:string,hashedSalt:string;
 if(path==="/api/auth/register"){
  name=typeof data.display_name==="string"?data.display_name.trim():"";
  const password=typeof data.password==="string"?data.password:"";
  if(name.length<2 || name.length>50)return fail("Nama harus 2–50 karakter.");
  if(password.length<10 || password.length>128)return fail("Password harus 10–128 karakter.");
  hashedSalt=salt();hash=await pbkdf2(password,hashedSalt);
 }else{
  const pending=await env.DB.prepare("SELECT display_name,password_hash,password_salt FROM pending_registrations WHERE email=?")
   .bind(email).first<{display_name:string;password_hash:string;password_salt:string}>();
  if(!pending)return fail("Pendaftaran belum ditemukan. Silakan daftar kembali.",404);
  name=pending.display_name;hash=pending.password_hash;hashedSalt=pending.password_salt;
 }
 const code=otp();const codeHash=await hmac(env,`register:${email}:${code}`);
 await env.DB.prepare(`INSERT INTO pending_registrations(email,display_name,password_hash,password_salt,code_hash,expires_at,last_sent_at,attempts,created_at)
 VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET display_name=excluded.display_name,password_hash=excluded.password_hash,
 password_salt=excluded.password_salt,code_hash=excluded.code_hash,expires_at=excluded.expires_at,last_sent_at=excluded.last_sent_at,attempts=0`)
  .bind(email,name,hash,hashedSalt,codeHash,now+TTL,now,0,now).run();
 const delivery = await sendEmail(env,url,email,name,code);
 if (!delivery) return fail("Email OTP gagal dikirim. Konfigurasi Resend belum tersedia atau pengiriman ditolak. Hubungi pengelola.",502);
 return json({
  success:true,pending:true,email,delivery,
  message:delivery==="local"
    ? "Mode pengembangan lokal: OTP hanya muncul di terminal Worker, bukan di Gmail."
    : "Kode OTP 6 digit telah dikirim ke email. Periksa Inbox atau Spam."
 });
}
