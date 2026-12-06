/** QRIS ready library UI regression; never sends payment or changes D1. */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const read=path=>readFileSync(path,"utf8");
const dir=join(process.cwd(),".staff-qris-smoke");
try{
  await build({
    entryPoints:[
      "src/features/Pembayaran/StaffPresetQris.tsx",
      "src/features/Pembayaran/StaffCaseQris.tsx"
    ],
    bundle:true,platform:"node",format:"esm",jsx:"automatic",
    outdir:dir,logLevel:"silent",loader:{".css":"empty"},
    external:["react","react/*","react-dom","react-dom/*","qrcode.react"]
  });
  const {default:StaffPresetQris}=await import(pathToFileURL(join(dir,"StaffPresetQris.js")).href);
  const {default:StaffCaseQris}=await import(pathToFileURL(join(dir,"StaffCaseQris.js")).href);
  for(const [tab,label] of [
    ["denda","Denda telat"],["rusak","Buku rusak"],["hilang","Buku hilang"]
  ]){
    const html=renderToStaticMarkup(createElement(StaffPresetQris,{tab}));
    assert.match(html,/QRIS siap pakai/);
    assert.ok(html.includes(label),"proper QR category is selected");
    assert.match(html,/MODE UJI/);
    assert.match(html,/bukan invoice anggota/);
    assert.match(html,/tanpa Generate berulang kali|Generate berulang kali/i);
  }
  const caseHtml=renderToStaticMarkup(createElement(StaffCaseQris,{
    loanId:17,category:"hilang"
  }));
  assert.match(caseHtml,/Lihat QRIS tagihan anggota/);
  assert.match(caseHtml,/aria-expanded="false"/);
  const panel=read("src/features/Pembayaran/StaffIncidentDesk.tsx");
  const preset=read("src/features/Pembayaran/StaffPresetQris.tsx");
  const loan=read("src/features/Pembayaran/StaffCaseQris.tsx");
  const payments=read("worker/library-payments.ts");
  const admin=read("src/features/Admin/AdminDashboardPage.tsx");
  const owner=read("src/features/Owner/OwnerDashboardPage.tsx");
  const pages=read("src/app/AppPages.tsx");
  assert.match(admin,/onGo\("incidents"\)/);
  assert.match(owner,/onGo\("incidents"\)/);
  assert.match(pages,/view === "incidents" && user && isStaff\(user.role\)[^\n]+<StaffIncidentDesk user=\{user\}/);
  assert.match(panel,/<StaffPresetQris tab=\{tab\}\/>/);
  assert.match(panel,/<StaffCaseQris loanId=\{item\.id\} category="denda"\/>/);
  assert.match(panel,/<StaffCaseQris loanId=\{item\.loan_id\} category="rusak"\/>/);
  assert.match(panel,/<StaffCaseQris loanId=\{item\.loan_id\} category="hilang"\/>/);
  assert.match(preset,/api\/library-qris\/staff-presets/);
  assert.match(preset,/useEffect\(\(\)=>\{void load\(\);\},\[load\]\)/,
    "fetch the presets once on mount, not each tab switch");
  assert.match(preset,/selectedId\?\?null|selectedId/);
  assert.match(loan,/api\/loans\/.*fine-summary/);
  assert.match(loan,/api\/loans\/.*qris-preview/);
  assert.match(loan,/summary\.balance_idr<=0\|\|summary\.pending_idr>0/);
  assert.match(loan,/summary\.damage_review_pending/);
  assert.match(loan,/<DefaultMerchantQris\/>/);
  assert.match(payments,/path==="\/api\/library-qris\/staff-presets"/);
  assert.match(payments,/if\(!staff\(user\)\)return fail/);
  assert.match(payments,/QRIS_FINE_PRESETS\.map/);
  assert.doesNotMatch(payments,/INSERT INTO ready_qris|UPDATE ready_qris/,
    "preset catalog is deterministic; no database seeding");
  console.log("PASS: ready QRIS presets auto-load for Owner/Admin tabs, and real loan QR derives from server with safeguards.");
}finally{
  rmSync(dir,{recursive:true,force:true});
}
