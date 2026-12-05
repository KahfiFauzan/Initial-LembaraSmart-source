import assert from "node:assert/strict";
import {readFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";

const read=(path)=>readFileSync(path,"utf8");
const app=read("src/app/AppPages.tsx");
const state=read("src/app/useAppState.ts");
const header=read("src/components/layout/SiteHeader.tsx");
const loanPage=read("src/features/PeminjamanBuku/PeminjamanBukuPage.tsx");
const finePage=read("src/features/Pembayaran/FinesPage.tsx");
const qrisPage=read("src/features/Pembayaran/QrisSettingsPage.tsx");
const fines=read("src/features/PeminjamanBuku/LibraryFines.tsx");
const worker=read("worker/library-payments.ts");
const wrangler=read("wrangler.jsonc");
const login=read("src/features/LoginAuth/loginAuthActions.ts");
const outfile=join(process.cwd(),".payment-feature-routes-smoke.mjs");

assert.match(app,/view === "fines" && user && !setupRequired/);
assert.match(app,/view === "qris-settings" && user\?\.role === "owner" && !setupRequired/);
assert.match(app,/<FinesPage user=\{user\}/);
assert.match(app,/<QrisSettingsPage/);
assert.match(state,/history\.pushState/);
assert.match(state,/addEventListener\("popstate"/);
assert.match(login,/isRoleAllowedOnView/);
assert.match(header,/Denda & Pembayaran/);
assert.match(header,/Pengaturan QRIS Statis/);
assert.match(loanPage,/onOpenFines/);
assert.doesNotMatch(loanPage, /LibraryFines|StaffTab|Denda & QRIS/);
assert.match(finePage,/LibraryFines/);
assert.match(qrisPage,/api\/library-qris/);
assert.match(qrisPage,/Upload|Gambar QRIS|Gambar/);
assert.doesNotMatch(fines,/uploadQris|showSample|photoReaderId/);
assert.match(worker,/user\.role!=="owner"/);
assert.match(worker,/merchant_settlement_checked/);
assert.match(worker,/auto_settled:false/);
assert.match(wrangler,/"not_found_handling": "single-page-application"/);

try{
  await build({entryPoints:["src/app/paymentRoutes.ts"],bundle:true,platform:"node",
    format:"esm",outfile,logLevel:"silent"});
  const {paymentViewFromPath,browserPathForView,canOpenPaymentView} =
    await import(pathToFileURL(outfile).href);
  assert.equal(paymentViewFromPath("/denda"),"fines");
  assert.equal(paymentViewFromPath("/denda/"),"fines");
  assert.equal(paymentViewFromPath("/owner/qris-statis"),"qris-settings");
  assert.equal(paymentViewFromPath("/owner/qris-statis/"),"qris-settings");
  assert.equal(paymentViewFromPath("/"),null);
  assert.equal(paymentViewFromPath("/api/fine-claims"),null);
  assert.equal(browserPathForView("fines"),"/denda");
  assert.equal(browserPathForView("qris-settings"),"/owner/qris-statis");
  assert.equal(browserPathForView("loans"),"/pinjaman");
  assert.equal(canOpenPaymentView("fines","user"),true);
  assert.equal(canOpenPaymentView("fines","admin"),true);
  assert.equal(canOpenPaymentView("fines","owner"),true);
  assert.equal(canOpenPaymentView("fines",undefined),false);
  assert.equal(canOpenPaymentView("qris-settings","owner"),true);
  assert.equal(canOpenPaymentView("qris-settings","admin"),false);
  assert.equal(canOpenPaymentView("qris-settings","user"),false);
  assert.equal(canOpenPaymentView("qris-settings",undefined),false);
}finally{rmSync(outfile,{force:true});}
console.log("PASS: standalone fines and Owner QRIS browser URLs, role guards and no circulation/payment tab mixing.");
