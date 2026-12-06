/** Browser route and member billing navigation smoke test.
 * Pure navigation helpers run in Node; does not touch Cloudflare D1.
 */
import assert from "node:assert/strict";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
const read=p=>readFileSync(p,"utf8");
const outfile=join(process.cwd(),".page-route-smoke.mjs");
const state=read("src/app/useAppState.ts");
const app=read("src/app/AppPages.tsx");
const action=read("src/features/PeminjamanBuku/peminjamanBukuActions.ts");
const member=read("src/features/PeminjamanBuku/PeminjamanBukuPage.tsx");
const bill=read("src/features/Pembayaran/FinesPage.tsx");
const tabs=read("src/features/PeminjamanBuku/MemberLoanTabs.tsx");
const css=read("src/features/PeminjamanBuku/MemberLoanTabs.css");
assert.match(state,/history\.pushState/);
assert.match(state,/addEventListener\("popstate"/);
assert.match(state,/if\(loading\|\|user\|\|authMode/);
assert.match(state,/bookIdFromPath/);
assert.match(state,/isRoleAllowedOnView/);
assert.match(app,/<OwnerLoansPage/);
assert.match(app,/!authMode&&!forgotOpen&&!pendingLoginEmail&&!registerEmail/);
assert.match(action,/setView\("detail",undefined,book\.id\)/);
assert.match(member,/<MemberLoanTabs active="loans"/);
assert.match(bill,/<MemberLoanTabs active="fines"/);
assert.ok(member.indexOf('<MemberLoanTabs active="loans"') < member.indexOf('<MemberCard user={user}/>'),
  "Member billing buttons must be above the member card and loan history.");
assert.doesNotMatch(member,/Lihat Tagihan Saya/);
assert.match(tabs,/aria-current=\{active==="fines"\?"page":undefined\}/);
assert.match(tabs,/shouldCheckFines/);
assert.match(css,/\.ls-member-page-tab\.is-billing/);
assert.match(css,/\.ls-member-page-tab\.is-active/);
try{
  await build({entryPoints:["src/app/paymentRoutes.ts"],bundle:true,platform:"node",
    format:"esm",outfile,logLevel:"silent"});
  const routes=await import(pathToFileURL(outfile).href);
  const {appViewFromPath,browserPathForView,authModeFromPath,
    forgotPasswordFromPath,bookIdFromPath,isRoleAllowedOnView}=routes;
  const expected=[
    ["home",undefined,"/"],["catalog",undefined,"/buku"],
    ["favorites",undefined,"/rak-digital"],
    ["profile","user","/profil"],["loans","user","/pinjaman"],
    ["loans","admin","/admin/peminjaman"],["loans","owner","/owner/pinjaman"],
    ["owner-dashboard","owner","/owner/dashboard"],
    ["admin-dashboard","admin","/admin/dashboard"],
    ["owner-reports","owner","/owner/laporan"],
    ["admin","owner","/owner/kelola-buku"],
    ["owner","owner","/owner/tim"],["fines","user","/denda"],
    ["qris-settings","owner","/owner/qris-statis"],
    ["racks","admin","/rak-fisik"],["labels","admin","/label-buku"],
    ["admin-proposals","admin","/admin/pengajuan-buku"],["owner-approvals","owner","/owner/persetujuan-buku"],["incidents","owner","/kasus-buku"]
  ];
  for(const [view,role,path] of expected){
    assert.equal(browserPathForView(view,role),path);
    assert.equal(appViewFromPath(path),view);
    assert.equal(appViewFromPath(path==="/"?path:path+"/"),view);
  }
  assert.equal(browserPathForView("detail","user",55),"/buku/55");
  assert.equal(appViewFromPath("/buku/55"),"detail");
  assert.equal(bookIdFromPath("/buku/55"),55);
  assert.equal(bookIdFromPath("/buku/0"),null);
  assert.equal(appViewFromPath("/api/books"),null);
  assert.equal(authModeFromPath("/login"),"login");
  assert.equal(authModeFromPath("/daftar/"),"register");
  assert.equal(forgotPasswordFromPath("/lupa-password"),true);
  assert.equal(appViewFromPath("/login"),null);
  assert.equal(isRoleAllowedOnView("loans",undefined),false);
  assert.equal(isRoleAllowedOnView("loans","user"),true);
  assert.equal(isRoleAllowedOnView("owner-dashboard","user"),false);
  assert.equal(isRoleAllowedOnView("admin-dashboard","owner"),false);
  assert.equal(isRoleAllowedOnView("qris-settings","admin"),false);
  assert.equal(isRoleAllowedOnView("qris-settings","owner"),true);
  assert.equal(isRoleAllowedOnView("catalog",undefined),true);
  assert.equal(isRoleAllowedOnView("owner-approvals","admin"),false);
  assert.equal(isRoleAllowedOnView("owner-approvals","owner"),true);
  assert.equal(isRoleAllowedOnView("admin-proposals","owner"),false);
  assert.equal(isRoleAllowedOnView("admin-proposals","admin"),true);
  assert.equal(isRoleAllowedOnView("incidents","user"),false);
}finally{rmSync(outfile,{force:true});}
console.log("PASS: dedicated URLs, role guards, browser history and highlighted top loan/billing tabs.");
