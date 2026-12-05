// Verify the two QR namespaces cannot be confused by the scanner.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const outfile=join(process.cwd(),".loan-qr-check.mjs");
try {
  await build({
    entryPoints:["src/features/PeminjamanBuku/loanQr.ts"],
    bundle:true,platform:"node",format:"esm",outfile,logLevel:"silent"
  });
  const {loanQrValue,parseLoanQr}=await import(pathToFileURL(outfile).href);
  assert.equal(loanQrValue(1),"LSL-00000001");
  assert.equal(loanQrValue(12345),"LSL-00012345");
  assert.equal(parseLoanQr("LSL-00012345"),12345);
  assert.equal(parseLoanQr("lsl-12"),12);
  for (const input of [
    "LSB-000001-0001","LSL-0","LSL-00000000","LSL-1 OR 1=1",
    "LSL-1; DROP TABLE users","LSL-1234567890123","https://example.test/LSL-1",
    "LSL--1","LSL-12.5"
  ]) assert.equal(parseLoanQr(input),null,"Non-loan or invalid code rejected: "+input);
  for (const value of [0,-1,1.3,Number.MAX_SAFE_INTEGER])
    assert.throws(()=>loanQrValue(value),"Bad ID should never produce QR");
  console.log("PASS: loan ticket QR format, decoding, and namespace separation from physical book QR.");
} finally {
  rmSync(outfile,{force:true});
}
