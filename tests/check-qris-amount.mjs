import assert from "node:assert/strict";
import {build} from "esbuild";
import {rmSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {join} from "node:path";

const outfile=join(process.cwd(),".qris-preview-test.mjs");
const tlv=(tag,value)=>tag+String(value.length).padStart(2,"0")+value;
try{
  await build({entryPoints:["worker/qris-amount-preview.ts"],bundle:true,
    platform:"node",format:"esm",outfile,logLevel:"silent"});
  const {crc16Qris,parseMerchantStaticQris,previewQrisWithAmount}=
    await import(pathToFileURL(outfile).href);
  const merchant=tlv("26",tlv("00","ID.CO.TEST"));
  const prefix=[tlv("00","01"),tlv("01","11"),merchant,
    tlv("52","5812"),tlv("53","360"),tlv("58","ID"),
    tlv("59","TEST MERCHANT"),tlv("60","JAKARTA"),"6304"].join("");
  const valid=prefix+crc16Qris(prefix);
  assert.equal(parseMerchantStaticQris(valid).merchantName,"TEST MERCHANT");
  const result=previewQrisWithAmount(valid,150000);
  assert.equal(result.amountIdr,150000);
  assert.equal(result.merchantName,"TEST MERCHANT");
  assert.ok(result.payload.includes(tlv("54","150000")));
  assert.ok(result.payload.includes(tlv("01","12")));
  assert.ok(result.payload.includes(merchant),"Merchant account information must remain unchanged");
  assert.ok(result.payload.endsWith(crc16Qris(result.payload.slice(0,-4))),
    "CRC16 checksum must be valid");
  assert.equal(result.payload.slice(-8,-4),"6304");
  assert.ok(!result.payload.includes(tlv("54","150")),"Must not generate Rp150 by mistake");
  for(const amount of [0,-1,150.25,Number.NaN,100000001])
    assert.throws(()=>previewQrisWithAmount(valid,amount));
  assert.throws(()=>parseMerchantStaticQris(valid.slice(0,-4)+"0000"),/Checksum/);
  assert.throws(()=>parseMerchantStaticQris(valid.replace(tlv("01","11"),tlv("01","12"))));
  assert.throws(()=>parseMerchantStaticQris(valid.replace(tlv("53","360"),tlv("53","840"))));
  assert.throws(()=>parseMerchantStaticQris(valid+"X"));
  assert.throws(()=>parseMerchantStaticQris("000201010211"));
  console.log("PASS: Rp150,000 amount in EMV tag 54, merchant unchanged, checksum valid, invalid QR rejected.");
}finally{rmSync(outfile,{force:true});}
