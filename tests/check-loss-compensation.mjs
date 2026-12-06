import assert from "node:assert/strict";
import {build} from "esbuild";
import {readFileSync,rmSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {join} from "node:path";
const read=path=>readFileSync(path,"utf8");

const checkout=read("worker/member-circulation.ts");
const payments=read("worker/library-payments.ts");
const migration=read("migrations/0028_flat_loss_compensation.sql");
const staffPanel=read("src/features/Pembayaran/StaffIncidentDesk.tsx");
const admin=read("src/features/Admin/AdminDashboardPage.tsx");
const owner=read("src/features/Owner/OwnerDashboardPage.tsx");
const app=read("src/app/AppPages.tsx");
const loanUI=read("src/features/PeminjamanBuku/StaffMemberFlow.tsx");
const billUI=read("src/features/PeminjamanBuku/LibraryFines.tsx");

assert.match(migration,/amount_idr INTEGER NOT NULL DEFAULT 150000/);
assert.match(migration,/PRIMARY KEY REFERENCES loan_requests/);
assert.match(migration,/TRIGGER IF NOT EXISTS trg_loss_compensation_verified/);
assert.match(migration,/status='verified'/);
assert.doesNotMatch(migration,/\bDROP TABLE\b|\bDELETE FROM\b/);
assert.match(checkout,/INSERT INTO book_loss_compensations/);
assert.match(checkout,/loss-settle/);
assert.match(checkout,/WHERE loan_id=\? AND status='open'/);
assert.match(checkout,/UPDATE book_copies SET retired_at=/);
assert.match(checkout,/UPDATE loan_requests SET status='returned',returned_at=\?,fine_idr=0/);
assert.match(checkout,/SELECT COUNT\(\*\) AS count FROM fine_payment_claims/);
assert.match(checkout,/status='waived'/);
assert.match(checkout,/compensation_status/);
assert.match(payments,/LEFT JOIN book_loss_compensations/);
assert.match(payments,/loss_idr:bill.loss/);
assert.match(billUI,/Kompensasi hilang/);
assert.match(loanUI,/chosenReplacement\.compensation_idr/,"Use the recorded case amount");
assert.match(loanUI,/\/accept-replacement/,"Keep the physical replacement workflow");
assert.match(admin,/<StaffIncidentDesk user=\{user\}/);
assert.match(owner,/<StaffIncidentDesk user=\{user\}/);
assert.match(app,/<AdminDashboardPage user=\{user\}/);
assert.match(app,/<OwnerDashboardPage user=\{user\}/);
assert.match(staffPanel,/api\/loss-cases\?scope=all/);
assert.match(staffPanel,/api\/damage-cases\?scope=all/);
assert.match(staffPanel,/api\/fine-claims\?scope=all/);
assert.match(staffPanel,/loss-settle/);
assert.match(staffPanel,/damage-settle/);
const path=join(process.cwd(),".loss-fee-smoke.mjs");
try{
  await build({entryPoints:["worker/library-payments.ts"],bundle:true,platform:"node",
    format:"esm",outfile:path,logLevel:"silent"});
  const {fineBillForLoan,LOST_BOOK_FLAT_IDR,calculateLateFine}=await import(pathToFileURL(path).href);
  assert.equal(LOST_BOOK_FLAT_IDR,150000);
  const due=Date.UTC(2026,11,5);
  const base={id:1,user_id:1,status:"active",due_at:due,returned_at:null,fine_idr:0,
    title:"Testing",copy_code:"LSB-000001-0001",damage_amount_idr:null,
    damage_reported_at:null,pending_damage_at:null,lost_amount_idr:null,lost_status:null};
  assert.equal(fineBillForLoan(base,due+3*86400000).late,100000,
    "pre-existing overdue rules must remain intact");
  const missing={...base,lost_amount_idr:150000,lost_status:"open"};
  assert.deepEqual(fineBillForLoan(missing,due+20*86400000),
    {late:0,damage:0,loss:150000,total:150000},
    "loss is a fixed alternative, not an increasing overdue fee");
  assert.equal(fineBillForLoan({...missing,lost_status:"paid"}).total,150000,
    "paid amount stays in bill history, balanced by verified claim");
  assert.equal(fineBillForLoan({...missing,lost_status:"waived"}).total,0,
    "original replacement waives the monetary charge");
  assert.equal(calculateLateFine(due,due+86400000),50000,
    "late fine rules are unchanged for other loans");
}finally{rmSync(path,{force:true});}
console.log("PASS: Owner/Admin staff desk, fixed Rp150k loss fee, original replacement waiver and safe stock rules.");
