/**
 * Safe local-only D1 loan reset for LembaraSmart test runs.
 * This tool deliberately has NO remote mode. Never call from production.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const wrangler=join(root,"node_modules","wrangler","bin","wrangler.js");
const db="lembarasmart-db";
const args=process.argv.slice(2);
const confirm=args.length===1 && args[0]==="--confirm";
if(args.length>0&&!confirm){
  console.error("Hanya --confirm yang didukung. Tidak ada opsi --remote.");
  process.exit(2);
}
if(!existsSync(wrangler)){
  console.error("Wrangler belum terpasang. Jalankan npm install di project ini.");
  process.exit(1);
}

function runWrangler(values, maxBuffer=8*1024*1024){
  const result=spawnSync(process.execPath,[wrangler,"d1",...values],{
    cwd:root,encoding:"utf8",maxBuffer,
    env:{...process.env,WRANGLER_SEND_METRICS:"false"},
  });
  if(result.error)throw result.error;
  if(result.status!==0)throw new Error(
    "Wrangler gagal (status "+result.status+").\n"+
    (result.stderr||result.stdout||"Tidak ada output").slice(-2800)
  );
  return (result.stdout||"").trim();
}

function readStats(){
  // JSON mode avoids scraping human-formatted tables. Refuse any ambiguity.
  const sql="SELECT (SELECT COUNT(*) FROM loan_requests) AS loans,"+
    "(SELECT COUNT(*) FROM loan_requests WHERE status IN ('pending','active')) AS open_loans,"+
    "(SELECT COUNT(*) FROM user_notifications WHERE loan_id IS NOT NULL) AS notices,"+
    "(SELECT COUNT(*) FROM loan_reminders) AS reminders,"+
    "(SELECT COUNT(*) FROM copy_incidents WHERE loan_id IS NOT NULL) AS linked_incidents";
  const output=runWrangler(["execute",db,"--local","--command",sql,"--json"]);
  let data;
  try{data=JSON.parse(output);}catch{
    throw new Error("Output --json D1 tidak dapat dipahami. Reset DIBATALKAN, data tidak diubah.");
  }
  const entries=Array.isArray(data)?data:[data];
  const row=entries.flatMap(entry=>entry?.results||[])[0];
  const keys=["loans","open_loans","notices","reminders","linked_incidents"];
  if(!row||keys.some(key=>!Number.isSafeInteger(Number(row[key])))){
    throw new Error("Struktur database / migrasi 0018 belum siap. Reset DIBATALKAN.");
  }
  return Object.fromEntries(keys.map(key=>[key,Number(row[key])]));
}

try{
  console.log("LembaraSmart: RESET PINJAMAN D1 LOKAL (tidak ada akses --remote).");
  console.log("Hanya pinjaman, notifikasi terkait dan reminder yang akan dikosongkan.");
  console.log("Akun, buku, QR/LSB, rak, dan laporan inventaris tetap ada.");
  console.log("Hentikan npm run dev sebelum mengonfirmasi reset.\n");
  const before=readStats();
  console.log("Sebelum reset:",before);
  if(before.linked_incidents>0){
    throw new Error("Ada "+before.linked_incidents+" laporan hilang/rusak yang tertaut ke pinjaman. "+
      "Reset diblokir agar riwayat inventaris tidak rusak. Jangan hapus laporan secara manual.");
  }
  if(!confirm){
    console.log("\nMode pratinjau saja; belum ada data yang dihapus.");
    console.log("Untuk backup lalu reset, jalankan: npm run reset:loans:local -- --confirm");
    process.exit(0);
  }
  const backupFolder=join(root,".wrangler","loan-reset-backups");
  mkdirSync(backupFolder,{recursive:true});
  const label=new Date().toISOString().replace(/[:.]/g,"-");
  const backup=join(backupFolder,"lembarasmart-before-loan-reset-"+label+".sql");
  console.log("\nMembuat backup seluruh D1 LOKAL...");
  runWrangler(["export",db,"--local","--skip-confirmation","--output",backup],64*1024*1024);
  if(!existsSync(backup))throw new Error("File backup tidak dibuat. Reset dibatalkan.");
  console.log("Backup tersimpan:",backup);
  console.log("Mengosongkan transaksi peminjaman lokal...");
  runWrangler(["execute",db,"--local","--file",join(root,"scripts","reset-local-loans.sql"),"--yes"],64*1024*1024);
  const after=readStats();
  if(after.loans||after.open_loans||after.reminders||after.notices){
    throw new Error("Reset belum lengkap. Backup tersedia di "+backup);
  }
  console.log("BERHASIL: pinjaman kosong, slot setiap anggota kembali 0/3.");
  console.log("Akun, katalog, label LSB, dan rak fisik tetap ada.");
}catch(error){
  console.error("RESET DIBATALKAN / GAGAL:",error instanceof Error?error.message:String(error));
  process.exitCode=1;
}
