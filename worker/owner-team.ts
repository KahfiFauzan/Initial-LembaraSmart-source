import { isDemoEmail } from "./local-access";

/** Owner-only privilege grant. A QR, UI state or client-provided role is never authorization. */
type Person = {id:number;email:string;role:"owner"|"admin"|"user"};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const fail=(message:string,status=400)=>json({success:false,message},status);
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");

export async function verifyPassword(password:string,salt:string,hash:string):Promise<boolean> {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({
    name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:210_000,hash:"SHA-256"
  },key,256);
  const candidate=hex(new Uint8Array(bits));
  if(candidate.length!==hash.length)return false;
  let diff=0;
  for(let i=0;i<hash.length;i++)diff|=candidate.charCodeAt(i)^hash.charCodeAt(i);
  return diff===0;
}
export async function rateLimit(db:D1Database,actorId:number,failed=false):Promise<boolean> {
  const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("owner-grant:"+actorId));
  const key=hex(new Uint8Array(data)),now=Date.now(),windowMs=15*60_000;
  if(failed){
    await db.prepare(`INSERT INTO password_reset_limits(key_hash,window_started,counter) VALUES(?,?,1)
      ON CONFLICT(key_hash) DO UPDATE SET
        counter=CASE WHEN excluded.window_started-window_started>=? THEN 1 ELSE counter+1 END,
        window_started=CASE WHEN excluded.window_started-window_started>=? THEN excluded.window_started ELSE window_started END`)
      .bind(key,now,windowMs,windowMs).run();
  }
  const record=await db.prepare("SELECT window_started,counter FROM password_reset_limits WHERE key_hash=?")
    .bind(key).first<{window_started:number;counter:number}>();
  return !record || now-record.window_started>=windowMs || record.counter<6;
}

export async function ownerTeamRoute(request:Request,env:Env,user:Person,url:URL):Promise<Response|null> {
  const path=url.pathname,method=request.method;
  const promotion=path.match(/^\/api\/owner\/users\/([1-9]\d*)\/promote-owner$/);
  if(!promotion || method!=="POST")return null;
  if(user.role!=="owner")return fail("Hanya Owner yang boleh menambahkan Owner.",403);
  // Main Worker already rejects public/tunneled requests from seeded demo identities.
  if(isDemoEmail(user.email) && !["localhost","127.0.0.1"].includes(url.hostname)){
    return fail("Akun dummy hanya tersedia pada localhost.",403);
  }
  const targetId=Number(promotion[1]);
  if(!Number.isSafeInteger(targetId)||targetId===user.id)return fail("Akun tujuan tidak valid.",400);
  const payload=await request.json().catch(()=>null) as {password?:unknown}|null;
  const password=typeof payload?.password==="string"?payload.password:"";
  if(password.length<10||password.length>128)return fail("Masukkan password Owner untuk konfirmasi.",400);
  if(!await rateLimit(env.DB,user.id))return fail("Terlalu banyak percobaan. Coba lagi dalam 15 menit.",429);
  const actor=await env.DB.prepare("SELECT password_hash,password_salt FROM users WHERE id=?")
    .bind(user.id).first<{password_hash:string;password_salt:string}>();
  if(!actor)return fail("Akun Owner tidak ditemukan.",404);
  if(!/^[a-f0-9]{64}$/i.test(actor.password_hash)){
    return fail("Akun Owner ini belum memiliki password LembaraSmart. Atur melalui verifikasi email sebelum menambah Owner.",409);
  }
  if(!await verifyPassword(password,actor.password_salt,actor.password_hash)){
    await rateLimit(env.DB,user.id,true);
    return fail("Password akun Owner yang sedang login tidak cocok. Gunakan password LembaraSmart akun ini, bukan akun calon Owner.",403);
  }
  const target=await env.DB.prepare(`SELECT u.email,u.must_complete_setup,
      CASE WHEN oa.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS role
      FROM users u LEFT JOIN owner_accounts oa ON oa.user_id=u.id WHERE u.id=?`)
    .bind(targetId).first<{email:string;must_complete_setup:number;role:string}>();
  if(!target)return fail("Akun tujuan tidak ditemukan.",404);
  if(target.role==="owner")return fail("Akun tersebut sudah menjadi Owner.",409);
  if(isDemoEmail(target.email)||target.email.endsWith("@example.com")||target.must_complete_setup!==0){
    return fail("Gunakan akun terdaftar yang sudah aktif, bukan akun dummy.",403);
  }
  try{
    // Batch is transactional; grant, audit and forced re-login commit together.
    // Slot 2 stays reserved for separate private Owner activation (if needed).
    const result=await env.DB.batch([
      env.DB.prepare(`INSERT INTO owner_accounts(slot,user_id)
        SELECT MAX(3,(SELECT COALESCE(MAX(slot),2)+1 FROM owner_accounts)), ?
        WHERE (SELECT COALESCE(MAX(slot),0) FROM owner_accounts)<10
          AND NOT EXISTS(SELECT 1 FROM owner_accounts WHERE user_id=?)
          AND EXISTS(SELECT 1 FROM users WHERE id=? AND must_complete_setup=0)`)
        .bind(targetId,targetId,targetId),
      env.DB.prepare("INSERT INTO owner_role_audit(actor_id,target_id,action,created_at) VALUES(?,?,'promote',?)")
        .bind(user.id,targetId,Date.now()),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(targetId),
    ]);
    if(!result[0]?.meta.changes)return fail("Penambahan Owner gagal. Periksa batas Owner atau status akun.",409);
  }catch{
    return fail("Penambahan Owner gagal. Jalankan migrasi database terbaru atau periksa batas akses.",409);
  }
  return json({success:true,message:"Owner baru berhasil ditambahkan. Akun tersebut harus login kembali."});
}
