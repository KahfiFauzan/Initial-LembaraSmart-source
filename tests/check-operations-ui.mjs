/** Static operational UI regression checks. No API calls or database changes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const qr=read("src/features/PeminjamanBuku/QrLabelsPage.tsx");
const css=read("src/features/PeminjamanBuku/QrLabelsPage.css");
const racks=read("src/features/RakBuku/RakBukuPage.tsx");
const approvals=read("src/features/Owner/OwnerBookApprovals.tsx");
const proposals=read("src/features/Admin/AdminBookProposals.tsx");
const incidents=read("src/features/Pembayaran/StaffIncidentDesk.tsx");
const fines=read("src/features/PeminjamanBuku/LibraryFines.tsx");
const ownerLoans=read("src/features/Owner/OwnerLoansPage.tsx");
for(const [name,source] of Object.entries({qr,racks,approvals,proposals,incidents,fines,ownerLoans})){
  assert.match(source, /<table className="ls-ops-table(?: [^"]*)?"/,name+" has a readable operational table");
  assert.match(source, /<DialogContent/,name+" has a detail or edit dialog");
}
assert.match(qr,/MAX_BATCH = 150/);
assert.match(qr,/startPrint\(selected\)/);
assert.match(qr,/filtered\.slice\(\(currentPage-1\)\*20,currentPage\*20\)/);
assert.match(qr,/flushSync\(\(\) => setPrinting\(items\)\)/);
assert.match(css,/body\.ls-qr-printing>#root\{display:none!important\}/);
assert.match(css,/62mm;height:46mm/);
assert.match(css,/92mm;height:64mm/);
assert.match(racks,/copyDrafts\[copy\.id\]/);
assert.match(racks,/locked=busy\|\|!!copy\.borrowed\|\|!!copy\.retired_at/);
assert.match(racks,/onClick=\{\(\)=>void assign\(copy\.id,value\)\}/);
assert.match(approvals,/selected\.snapshot/);
assert.match(approvals,/decision==="rejected"&&!note/);
assert.match(approvals,/\/api\/book-proposals\//);
assert.match(incidents,/\/loss-settle/);
assert.match(incidents,/\/damage-settle/);
assert.match(incidents,/toolsOpen&&/);
assert.match(incidents,/onOpenFines/);
assert.match(fines,/merchant_settlement_checked:decision==="verified"&&settlementChecked/);
assert.match(fines,/fine\.pending_idr===0/);
assert.match(fines,/fine\.damage_review_pending/);
assert.match(fines,/Pratinjau QRIS nominal \(mode uji, bukan pembayaran nyata\)/);
assert.match(ownerLoans,/\/api\/owner\/member-loans\?search=/);
console.log("PASS: operational page source, selected-label printing, explicit rack assignment, approval and payment guards.");
