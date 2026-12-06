import assert from "node:assert/strict";
import {build} from "esbuild";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const temp=mkdtempSync(join(tmpdir(),"ls-return-condition-"));
try{
  const modules=[
    ["worker/member-circulation.ts","circulation.mjs"],
    ["worker/library-payments.ts","payments.mjs"],
    ["worker/qris-amount-preview.ts","qris.mjs"]
  ];
  for(const [entry,name] of modules){
    await build({entryPoints:[entry],bundle:true,platform:"node",
      format:"esm",outfile:join(temp,name),logLevel:"silent"});
  }
  const {DAMAGED_BOOK_FLAT_IDR}=await import(pathToFileURL(join(temp,"circulation.mjs")).href);
  const {calculateLateFine,fineBillForLoan}=await import(pathToFileURL(join(temp,"payments.mjs")).href);
  const {previewQrisWithAmount}=await import(pathToFileURL(join(temp,"qris.mjs")).href);
  const ownerQr=readFileSync("src/shared/defaultMerchantQris.ts","utf8");
  const match=ownerQr.match(/payload:\s*"(.*?)"/);
  assert.ok(match,"public QRIS default merchant must be configured");
  const qr=match[1];
  const due=Date.UTC(2026,11,5);
  assert.equal(DAMAGED_BOOK_FLAT_IDR,150000);
  for(const [days,late] of [[0,0],[1,50000],[3,100000],[5,150000],[7,200000],[11,250000]]){
    const at=due+(days===0?-1000:days*86400000);
    assert.equal(calculateLateFine(due,at),late,"late "+days+" days");
    const damaged={
      id:1,user_id:1,status:"active",due_at:due,returned_at:null,
      fine_idr:late,title:"Contoh Buku",copy_code:"LSB-000001-0001",
      damage_amount_idr:DAMAGED_BOOK_FLAT_IDR,
      damage_reported_at:at,pending_damage_at:null,
      lost_amount_idr:null,lost_status:null
    };
    const result=fineBillForLoan(damaged,at);
    assert.equal(result.damage,150000);
    assert.equal(result.late,late);
    assert.equal(result.total,150000+late);
    const sample=previewQrisWithAmount(qr,result.total);
    assert.equal(sample.amountIdr,result.total);
    assert.equal(sample.merchantName.toLowerCase(),"rexxaz store");
    assert.ok(sample.payload.includes("54"+String(String(result.total).length).padStart(2,"0")+result.total),
      "QR must encode fee from D1, not browser-provided amount");
  }
  const lost={
    id:2,user_id:1,status:"active",due_at:due,returned_at:null,
    fine_idr:0,title:"Buku Hilang",copy_code:"LSB-000001-0002",
    damage_amount_idr:null,damage_reported_at:null,pending_damage_at:null,
    lost_amount_idr:150000,lost_status:"open"
  };
  assert.deepEqual(fineBillForLoan(lost,due+3*86400000),
    {late:0,damage:0,loss:150000,total:150000},
    "lost flat 150k: no overdue added twice");

  const source=readFileSync("src/features/PeminjamanBuku/ReturnConditionDesk.tsx","utf8");
  const payment=readFileSync("src/features/PeminjamanBuku/ReturnPaymentPreview.tsx","utf8");
  const staff=readFileSync("src/features/PeminjamanBuku/StaffMemberFlow.tsx","utf8");
  const billUi=readFileSync("src/features/PeminjamanBuku/LibraryFines.tsx","utf8");
  const backend=readFileSync("worker/member-circulation.ts","utf8");
  const bills=readFileSync("worker/library-payments.ts","utf8");
  for(const label of ["Normal","Rusak","Hilang"])
    assert.match(source,new RegExp('"'+label+'"'));
  for(const endpoint of ["return-by-member","damage-report","loss-report","return-quote"])
    assert.ok(source.includes(endpoint)||backend.includes(endpoint),endpoint);
  assert.match(backend,/damage_flat_idr:DAMAGED_BOOK_FLAT_IDR/);
  assert.match(backend,/damage_total_idr:DAMAGED_BOOK_FLAT_IDR\+late/);
  assert.match(backend,/loss_total_idr:150000/);
  assert.match(staff,/<ReturnConditionDesk/);
  assert.match(staff,/<ReturnPaymentPreview/);
  assert.match(payment,/api\/loans\/.*qris-preview/);
  assert.match(payment,/experimental amount|pratinjau|MODE UJI/i);
  assert.match(payment,/<DefaultMerchantQris\/>/);
  assert.match(billUi,/autoQr\?<div className="ls-payment-test"/);
  assert.match(billUi,/localTrial\(\)&&qris\?\.experimental_amount_ready/);
  assert.match(bills,/damage_review_pending:loan.pending_damage_at!==null/);
  assert.match(bills,/loan.pending_damage_at!==null/);
  console.log("PASS: choose Normal/Rusak/Hilang, 1/3/5/7/11-day late fine, fixed 150k, 250k damaged overdue, amount QR previews and Owner approval hold.");
}finally{rmSync(temp,{recursive:true,force:true});}
