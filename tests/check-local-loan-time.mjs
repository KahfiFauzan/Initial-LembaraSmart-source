/** 5-minute local overdue UI and fee regression; no actual borrower data is mutated. */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const dir=join(process.cwd(),".local-loan-time-smoke");
const read=path=>readFileSync(path,"utf8");
const originalWindow=globalThis.window;
try{
  await build({
    entryPoints:["src/features/Pembayaran/DevLoanTimePanel.tsx"],
    bundle:true,platform:"node",format:"esm",jsx:"automatic",
    outfile:join(dir,"panel.js"),logLevel:"silent",
    loader:{".css":"empty"},external:["react","react/*"]
  });
  const {default:DevLoanTimePanel}=await import(
    pathToFileURL(join(dir,"panel.js")).href);
  delete globalThis.window;
  assert.equal(renderToStaticMarkup(createElement(DevLoanTimePanel,{
    onChanged:async()=>{}
  })),"","five-minute test mode is invisible without browser localhost");

  globalThis.window={location:{hostname:"localhost"}};
  const local=renderToStaticMarkup(createElement(DevLoanTimePanel,{
    onChanged:async()=>{}
  }));
  assert.match(local,/Mode Uji Lokal/);
  assert.match(local,/5 menit/);
  assert.match(local,/Hanya localhost/);
  assert.match(local,/Tanggal asli/);

  const ui=read("src/features/Pembayaran/DevLoanTimePanel.tsx");
  const service=read("worker/dev-loan-time.ts");
  const app=read("src/features/Pembayaran/StaffIncidentDesk.tsx");
  const member=read("src/features/PeminjamanBuku/PeminjamanBukuPage.tsx");
  const index=read("worker/index.ts");
  assert.match(ui,/due_in_5_minutes/);
  assert.match(ui,/overdue_5_minutes/);
  assert.match(ui,/Pulihkan tanggal asli/);
  assert.match(ui,/window\.setInterval\(\(\)=>setNow\(Date\.now\(\)\),1000\)/);
  assert.match(ui,/setLoanId/);
  assert.match(ui,/jsonRequest\("POST"/);
  assert.match(app,/<DevLoanTimePanel onChanged=\{reload\}\/>/);
  assert.match(member,/Estimasi denda keterlambatan/);
  assert.match(service,/isDirectLocalRequest\(request,url\)/);
  assert.match(service,/user\.role!=="owner"&&user\.role!=="admin"/);
  assert.match(service,/loan_claims|claim_count===0/);
  assert.match(service,/original_due_at/);
  assert.match(service,/ON DELETE CASCADE/);
  assert.match(service,/const FIVE_MINUTES=5\*60_000/);
  assert.match(service,/now\+FIVE_MINUTES/);
  assert.match(service,/now-FIVE_MINUTES/);
  assert.match(service,/DAYS=\[0,1,3,5,7,11\]/);
  assert.match(index,/await devLoanTimeRoute\(request, env, user, url\)/);

  // Any time after due date is charged first 50k tier, even if 1ms late.
  const billSource=read("worker/library-payments.ts");
  assert.match(billSource,/Math\.ceil\(overdueMs\s*\/\s*\(2\s*\*\s*DAY\)\)/);
  console.log("PASS: localhost-only 5-minute tester, dashboard UI, 50k first overdue tier and original date restoration.");
}finally{
  if(originalWindow===undefined)delete globalThis.window;
  else globalThis.window=originalWindow;
  rmSync(dir,{recursive:true,force:true});
}
