/**
 * Validate the actual static merchant payload decoded from the user-supplied
 * QRIS poster, the readable public payment card, and automatic fallback logic.
 */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const directory=join(process.cwd(),".default-qris-test");
try{
  const builds=[
    ["src/shared/defaultMerchantQris.ts","defaultMerchantQris.mjs"],
    ["worker/qris-amount-preview.ts","qris-preview.mjs"],
    ["src/features/Pembayaran/DefaultMerchantQris.tsx","DefaultMerchantQris.mjs"]
  ];
  for(const [entry,out] of builds){
    await build({
      entryPoints:[entry],bundle:true,platform:"node",format:"esm",jsx:"automatic",
      outfile:join(directory,out),logLevel:"silent",loader:{".css":"empty"},
      external:["react","react/*","react-dom","react-dom/*","qrcode.react"]
    });
  }
  const {DEFAULT_MERCHANT_QRIS}=await import(pathToFileURL(join(directory,"defaultMerchantQris.mjs")).href);
  const {parseMerchantStaticQris,previewQrisWithAmount,crc16Qris}=await import(
    pathToFileURL(join(directory,"qris-preview.mjs")).href);
  const {default:DefaultMerchantQris}=await import(
    pathToFileURL(join(directory,"DefaultMerchantQris.mjs")).href);

  const actual=parseMerchantStaticQris(DEFAULT_MERCHANT_QRIS.payload);
  assert.equal(actual.merchantName,"Rexxaz Store");
  assert.equal(DEFAULT_MERCHANT_QRIS.nmid,"ID1026649997412");
  assert.match(DEFAULT_MERCHANT_QRIS.payload,/010211/);
  assert.match(DEFAULT_MERCHANT_QRIS.payload,/936009143441284672/);
  assert.ok(DEFAULT_MERCHANT_QRIS.payload.includes("ID1026649997412"));
  assert.ok(DEFAULT_MERCHANT_QRIS.payload.endsWith("79B0"));
  assert.equal(crc16Qris(DEFAULT_MERCHANT_QRIS.payload.slice(0,-4)),"79B0");

  const original=DEFAULT_MERCHANT_QRIS.payload;
  for(const amount of [50000,100000,120000,150000,200000,250000]){
    const preview=previewQrisWithAmount(original,amount);
    assert.equal(preview.merchantName,"Rexxaz Store");
    assert.equal(preview.amountIdr,amount);
    assert.ok(preview.payload.includes("54"+String(String(amount).length).padStart(2,"0")+amount));
    assert.ok(preview.payload.includes("ID1026649997412"));
    assert.ok(preview.payload.endsWith(crc16Qris(preview.payload.slice(0,-4))));
    assert.notEqual(preview.payload,original,"experimental preview is not the real static QR");
  }

  const output=renderToStaticMarkup(createElement(DefaultMerchantQris));
  assert.match(output,/REXXAZ STORE/);
  assert.match(output,/gopay.*merchant/is);
  assert.match(output,/NMID/);
  assert.match(output,/<svg/);
  assert.match(output,/<path/);
  assert.match(output,/GPN/);
  assert.match(output,/masukkan nominal/i);
  const backend=readFileSync("worker/library-payments.ts","utf8");
  assert.match(backend,/DEFAULT_MERCHANT_QRIS\.payload/);
  assert.match(backend,/using_default:merchant\.usingDefault/);
  assert.match(backend,/ownerUploaded=Boolean\(row\?\.qris_image_data_url\)/);
  assert.match(backend,/ownerUploaded \? \(row\?\.static_qris_payload\?\?null\) : DEFAULT_MERCHANT_QRIS\.payload/);
  const fine=readFileSync("src/features/PeminjamanBuku/LibraryFines.tsx","utf8");
  const settings=readFileSync("src/features/Pembayaran/QrisSettingsPage.tsx","utf8");
  assert.match(fine,/qris\.using_default\?<DefaultMerchantQris\/>/);
  assert.match(fine,/fine\.test_duration_minutes!==2&&qris\?\.configured/,"Real QR remains separate from a local trial");
  assert.match(settings,/settings\?\.using_default\?<DefaultMerchantQris\/>/);
  assert.match(settings,/Ganti QRIS default/);
  assert.match(settings,/previewAmount,setPreviewAmount/);
  assert.match(settings,/amount_idr=/);
  assert.match(settings,/Nominal uji harus Rp1.000/);
  assert.match(settings,/QRIS_FINE_GROUPS\.map/);
  assert.match(settings,/qrisFinePresetsFor\(previewCategory\)/);
  assert.match(settings,/preset\.title/);
  assert.match(settings,/preset\.amountIdr/);
  assert.match(settings,/Masukkan nominal sendiri/);
  assert.match(settings,/Kategori: \{selectedPreset\?\.title/);
  const paymentBackend=readFileSync("worker/library-payments.ts","utf8");
  assert.match(paymentBackend,/searchParams.getAll\("amount_idr"\)/);
  assert.match(paymentBackend,/amount<1000\|\|amount>100_000_000/);
  assert.match(paymentBackend,/previewQrisWithAmount\(merchant.payload,amount\)/);
  assert.doesNotMatch(paymentBackend,/previewQrisWithAmount\(merchant.payload,150000\)/);
  console.log("PASS: real Rexxaz Store QRIS, Owner preset/custom preview amounts, CRC and member bill isolation.");
}finally{
  rmSync(directory,{recursive:true,force:true});
}
