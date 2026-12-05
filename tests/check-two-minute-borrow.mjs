/**
 * Duration-smoke: one local-only 2-minute choice, genuine 1–7 day choices,
 * and a fixed 20k trial overdue fine (normal 50k / 2-day policy unchanged).
 * No real DB/clock/email/merchant is used by this smoke check.
 */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const dir=join(process.cwd(),".two-minute-borrow-smoke");
const originalWindow=globalThis.window;
try {
  await build({
    entryPoints:["src/features/PeminjamanBuku/BorrowDialog.tsx"],
    bundle:true,format:"esm",platform:"node",jsx:"automatic",
    outfile:join(dir,"BorrowDialog.mjs"),logLevel:"silent",
    loader:{".css":"empty"},external:["react","react/*"]
  });
  await build({
    entryPoints:["worker/local-two-minute-borrow.ts","worker/library-payments.ts"],
    bundle:true,format:"esm",platform:"node",
    outdir:join(dir,"utils"),logLevel:"silent"
  });
  const {default:BorrowDialog}=await import(pathToFileURL(join(dir,"BorrowDialog.mjs")).href);
  const {LOCAL_BORROW_TEST_MS,isLocalBorrowTestRequest,LOCAL_TEST_LATE_FINE_IDR,
    calculateLocalTestLateFine}=await import(
    pathToFileURL(join(dir,"utils","local-two-minute-borrow.js")).href);
  const {calculateLateFine}=await import(pathToFileURL(join(dir,"utils","library-payments.js")).href);

  const props={book:{id:1,title:"Laut Bercerita",author:"Leila S. Chudori"},
    busy:false,onClose:()=>{},onConfirm:async()=>{}};
  delete globalThis.window;
  const publicHtml=renderToStaticMarkup(createElement(BorrowDialog,props));
  assert.doesNotMatch(publicHtml,/2 menit \(uji lokal/);
  assert.match(publicHtml,/1 hari/);
  assert.match(publicHtml,/7 hari/);
  const publicOpts=(publicHtml.match(/<option /g)||[]).length;
  assert.equal(publicOpts,7);

  globalThis.window={location:{hostname:"localhost"}};
  const localHtml=renderToStaticMarkup(createElement(BorrowDialog,props));
  const localOpts=(localHtml.match(/<option /g)||[]).length;
  assert.equal(localOpts,8,"7 normal options + exactly ONE 2-minute local trial");
  assert.match(localHtml,/value="0">2 menit \(uji lokal/);
  assert.match(localHtml,/denda Rp20.000 setelah lewat/);
  assert.equal(LOCAL_BORROW_TEST_MS,120000);
  const url=new URL("http://localhost:5173/api/loans");
  assert.equal(isLocalBorrowTestRequest(new Request(url),url),true);
  assert.equal(isLocalBorrowTestRequest(new Request(url,{
    headers:{"X-Forwarded-For":"203.0.113.15"}
  }),url),false,"public tunnel cannot use two-minute loans");

  // Due at T+2min (not at submission time), fine is 0 until overdue.
  const start=1_798_000_000_000;
  const due=start+LOCAL_BORROW_TEST_MS;
  assert.equal(calculateLateFine(due,due),0);
  assert.equal(calculateLateFine(due,due-1),0);
  assert.equal(LOCAL_TEST_LATE_FINE_IDR,20000);
  assert.equal(calculateLocalTestLateFine(due,due),0);
  assert.equal(calculateLocalTestLateFine(due,due+1),20000);
  assert.equal(calculateLocalTestLateFine(due,due+5*60_000),20000);
  assert.equal(calculateLocalTestLateFine(due,due+10*86400000),20000,
    "trial fine must remain flat even after 10 overdue days");
  assert.equal(calculateLateFine(due,due+1),50000);
  assert.equal(calculateLateFine(due,due+5*60_000),50000);
  assert.equal(calculateLateFine(due,due+2*86_400_000),50000,
    "do NOT increase another 50k after two minutes");
  assert.equal(calculateLateFine(due,due+2*86_400_000+1),100000,
    "next tier is after two overdue days, not after two minutes");
  assert.equal(calculateLateFine(due,due+4*86_400_000+1),150000);
  assert.equal(calculateLateFine(due,due+10*86_400_000+1),250000);

  const requestSource=readFileSync(
    "src/features/PeminjamanBuku/peminjamanBukuActions.ts","utf8");
  const circulation=readFileSync("worker/circulation.ts","utf8");
  const member=readFileSync("worker/member-circulation.ts","utf8");
  const emails=readFileSync("worker/loan-email.ts","utf8");
  const reminders=readFileSync("worker/notifications.ts","utf8");
  const card=readFileSync("src/features/PeminjamanBuku/PeminjamanBukuPage.tsx","utf8");
  assert.match(requestSource,/test_duration_minutes:2/);
  assert.match(requestSource,/duration_days: trial \? 1 : durationDays/);
  assert.match(circulation,/ensureLocalBorrowTable/);
  assert.match(circulation,/prepareLocalBorrowMarker/);
  assert.match(circulation,/checkoutBorrowDuration/);
  assert.match(member,/checkoutBorrowDuration/);
  assert.match(member,/!timing.testTwoMinutes/);
  assert.match(reminders,/LOCAL_BORROW_TEST_MS/);
  assert.match(emails,/LOCAL_BORROW_TEST_MS/);
  assert.match(card,/remainClock\(loan.due_at,clock\)/);
  assert.match(card,/2 menit · UJI LOKAL/);
  const helper=readFileSync("worker/local-two-minute-borrow.ts","utf8");
  assert.match(helper,/ON DELETE CASCADE/);
  assert.match(helper,/CREATE TABLE IF NOT EXISTS/);
  assert.match(helper,/isDirectLocalRequest/);
  console.log("PASS: localhost two-minute trial uses flat Rp20k; normal 1-7 days retain Rp50k/two-day tiers.");
}finally{
  if(originalWindow===undefined)delete globalThis.window;
  else globalThis.window=originalWindow;
  rmSync(dir,{recursive:true,force:true});
}
