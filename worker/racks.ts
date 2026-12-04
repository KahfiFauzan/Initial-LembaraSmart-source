/** Staff-only physical shelf locations. All input values are parameterized. */
type RackMember = {id:number;role:"owner"|"admin"|"user"};
type RackEnv = Env & {DB:D1Database};
const ok=(data:Record<string,unknown>,status=200)=>Response.json({success:true,...data},{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const bad=(message:string,status=400)=>Response.json({success:false,message},{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const asId=(value:string|null)=>value&&/^[1-9]\d*$/.test(value)?Number(value):NaN;
const isStaff=(u:RackMember)=>u.role==="admin"||u.role==="owner";
function parseRack(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const d=raw as Record<string,unknown>;
 const code=typeof d.code==="string"?d.code.trim().toUpperCase():"";
 const name=typeof d.name==="string"?d.name.trim():"";
 const room=typeof d.room==="string"?d.room.trim():"";
 const notes=typeof d.notes==="string"?d.notes.trim():"";
 if(!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)||name.length<2||name.length>80||room.length>80||notes.length>300)return null;
 return {code,name,room,notes};
}
export async function rackRoute(request:Request,env:RackEnv,user:RackMember,url:URL):Promise<Response|null>{
 const path=url.pathname;
 if(path!=="/api/racks"&&!path.startsWith("/api/racks/"))return null;
 if(!isStaff(user))return bad("Hanya petugas yang dapat mengelola rak fisik.",403);
 const db=env.DB;
 const method=request.method;
 if(method==="GET"&&path==="/api/racks"){
  const rows=await db.prepare(`SELECT r.id,r.code,r.name,r.room,r.notes,r.created_at,r.archived_at,
   COUNT(c.id) AS total_copies,
   SUM(CASE WHEN c.id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM loan_requests l WHERE l.copy_id=c.id AND l.status='active'
   ) AND c.retired_at IS NULL AND c.condition_state='good'
     AND NOT EXISTS(SELECT 1 FROM copy_incidents i WHERE i.copy_id=c.id AND i.status IN ('pending','confirmed'))
     THEN 1 ELSE 0 END) AS available_copies
   FROM library_racks r LEFT JOIN book_copies c ON c.rack_id=r.id
   WHERE r.archived_at IS NULL GROUP BY r.id ORDER BY r.code`).all();
  return ok({data:rows.results});
 }
 if(method==="POST"&&path==="/api/racks"){
  const data=parseRack(await request.json().catch(()=>null));
  if(!data)return bad("Kode rak 2-20 huruf/angka/tanda hubung; nama 2-80 karakter.",400);
  try{
   const inserted=await db.prepare("INSERT INTO library_racks(code,name,room,notes,created_at) VALUES(?,?,?,?,?)")
    .bind(data.code,data.name,data.room,data.notes,Date.now()).run();
   return ok({message:"Rak berhasil ditambahkan.",id:inserted.meta.last_row_id},201);
  }catch(e){if(e instanceof Error&&/UNIQUE|constraint/i.test(e.message))return bad("Kode rak sudah dipakai.",409);throw e;}
 }
 const rackIdMatch=path.match(/^\/api\/racks\/([1-9]\d*)$/);
 if(method==="PATCH"&&rackIdMatch){
  const data=parseRack(await request.json().catch(()=>null));
  if(!data)return bad("Informasi rak tidak valid.",400);
  try{
   const result=await db.prepare("UPDATE library_racks SET code=?,name=?,room=?,notes=? WHERE id=? AND archived_at IS NULL")
    .bind(data.code,data.name,data.room,data.notes,Number(rackIdMatch[1])).run();
   if(!result.meta.changes)return bad("Rak tidak ditemukan.",404);
   return ok({message:"Rak diperbarui."});
  }catch(e){if(e instanceof Error&&/UNIQUE|constraint/i.test(e.message))return bad("Kode rak sudah dipakai.",409);throw e;}
 }
 if(method==="DELETE"&&rackIdMatch){
  const id=Number(rackIdMatch[1]);
  const inUse=await db.prepare("SELECT COUNT(*) AS n FROM book_copies WHERE rack_id=?").bind(id).first<{n:number}>();
  if((inUse?.n||0)>0)return bad("Pindahkan seluruh eksemplar dari rak sebelum mengarsipkan.",409);
  const result=await db.prepare("UPDATE library_racks SET archived_at=? WHERE id=? AND archived_at IS NULL").bind(Date.now(),id).run();
  if(!result.meta.changes)return bad("Rak tidak ditemukan.",404);
  return ok({message:"Rak diarsipkan."});
 }
 if(method==="GET"&&path==="/api/racks/copies"){
  const bookId=asId(url.searchParams.get("book_id"));
  if(!Number.isSafeInteger(bookId))return bad("Pilih judul buku terlebih dahulu.");
  const rows=await db.prepare(`SELECT c.id,c.book_id,c.copy_code,c.copy_number,c.rack_id,c.retired_at,c.condition_state,c.edition_isbn,
   r.code AS rack_code,r.name AS rack_name,
   CASE WHEN EXISTS(SELECT 1 FROM loan_requests l WHERE l.copy_id=c.id AND l.status='active') THEN 1 ELSE 0 END AS borrowed
   FROM book_copies c LEFT JOIN library_racks r ON r.id=c.rack_id
   WHERE c.book_id=? ORDER BY c.copy_number LIMIT 300`).bind(bookId).all();
  return ok({data:rows.results});
 }
 const copyMatch=path.match(/^\/api\/racks\/copies\/([1-9]\d*)$/);
 if(method==="PATCH"&&copyMatch){
  const data=await request.json().catch(()=>null) as {rack_id?:unknown}|null;
  const value=data?.rack_id;
  const rackId=value===null?null:(typeof value==="number"&&Number.isSafeInteger(value)&&value>0?value:NaN);
  if(Number.isNaN(rackId))return bad("Pilih lokasi rak yang benar.");
  if(rackId!==null){
   const found=await db.prepare("SELECT id FROM library_racks WHERE id=? AND archived_at IS NULL").bind(rackId).first();
   if(!found)return bad("Rak tidak tersedia.",404);
  }
  const changed=await db.prepare(`UPDATE book_copies SET rack_id=? WHERE id=? AND retired_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM loan_requests WHERE copy_id=book_copies.id AND status='active')`)
   .bind(rackId,Number(copyMatch[1])).run();
  if(!changed.meta.changes)return bad("Eksemplar tidak ditemukan atau sedang dipinjam.",409);
  return ok({message:"Lokasi eksemplar diperbarui."});
 }
 return bad("Endpoint rak tidak ditemukan.",404);
}
