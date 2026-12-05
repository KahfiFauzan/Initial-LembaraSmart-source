/** Pure camera error / scanner format checks; no camera or real browser needed. */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { rmSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const outfile = join(process.cwd(), ".scanner-component-check.mjs");
try {
  await build({
    entryPoints: ["src/features/PeminjamanBuku/QrCamera.tsx", "src/features/PeminjamanBuku/ScannerInput.tsx", "src/features/PeminjamanBuku/imageCodeReader.ts"],
    bundle: true, platform: "node", format: "esm", jsx: "automatic", outdir: join(process.cwd(), ".scanner-smoke"),
    external: ["react", "react/*", "react-dom", "react-dom/*", "html5-qrcode"],
    loader: {".css": "empty"}, logLevel: "silent"
  });
  const cameraPath = join(process.cwd(), ".scanner-smoke", "QrCamera.js");
  const inputPath = join(process.cwd(), ".scanner-smoke", "ScannerInput.js");
  const decoderPath = join(process.cwd(), ".scanner-smoke", "imageCodeReader.js");
  const { validScanCode, cameraErrorMessage, wrongScanCodeMessage } = await import(pathToFileURL(cameraPath).href);
  const { default: ScannerInput } = await import(pathToFileURL(inputPath).href);
  const { readImageCode, planImageCrops, imageScanErrorMessage } = await import(pathToFileURL(decoderPath).href);

  assert.equal(validScanCode("LSL-00000001", "loan"), true);
  assert.equal(validScanCode("LSB-000001-0001", "copy"), true);
  assert.equal(validScanCode("LSB-000001-0001", "loan"), false);
  assert.equal(validScanCode("LSL-00000001", "copy"), false);
  assert.equal(validScanCode("LSL-1 OR 1=1", "loan"), false);
  assert.match(wrongScanCodeMessage("LSL-00000001","copy"),/QR PENGAJUAN.*bukan QR BUKU/);
  assert.match(wrongScanCodeMessage("LSB-000001-0001","loan"),/QR BUKU.*bukan QR PENGAJUAN/);

  const namedError = name => Object.assign(new Error("Camera error"), {name});
  assert.match(cameraErrorMessage(namedError("NotAllowedError")), /ditolak|Izinkan/);
  assert.match(cameraErrorMessage(namedError("NotFoundError")), /tidak ditemukan/);
  assert.match(cameraErrorMessage(namedError("NotReadableError")), /digunakan|gagal dibuka/);
  assert.match(cameraErrorMessage(namedError("OverconstrainedError")), /Pilih kamera/);
  assert.match(cameraErrorMessage(namedError("SecurityError")), /ditolak|Izinkan/);

  const html = renderToStaticMarkup(createElement(ScannerInput, {
    id: "test-scanner", label: "QR pengajuan", placeholder: "LSL-00000001",
    value: "", kind: "loan", onChange: () => {}, onEnter: () => {}
  }));
  assert.ok(html.includes('id="test-scanner"'), "input exists for keyboard scanners");
  assert.doesNotMatch(html, /Aktifkan input scanner USB \/ Bluetooth/i, "unwanted scanner focus action is hidden");
  assert.doesNotMatch(html, /Hubungkan scanner seperti keyboard/i, "verbose scanner tip is removed");
  assert.match(readFileSync("src/features/PeminjamanBuku/ScannerInput.tsx","utf8"), /event.key !== "Enter"/,
    "USB/Bluetooth keyboard scanners still submit on Enter");
  // Photo decoding is guarded and retries only bounded, overlapping regions.
  for (const [w,h] of [[800,800],[1080,1920],[1920,1080],[401,301]]) {
    const regions=planImageCrops(w,h);
    assert.equal(regions.length,6);
    assert.ok(regions.some(part=>part.name==="high-contrast"));
    for(const region of regions) {
      assert.ok(region.x>=0 && region.y>=0 && region.width>0 && region.height>0);
      assert.ok(region.x+region.width<=w+1 && region.y+region.height<=h+1);
    }
  }
  assert.deepEqual(planImageCrops(0,500),[]);
  assert.match(imageScanErrorMessage(), /foto|screenshot/i);
  assert.doesNotMatch(imageScanErrorMessage(), /MultiFormat|ZXing/);
  const file=new File([new Uint8Array([1])],"scan.png",{type:"image/png"});
  const originalWindow=globalThis.window;
  try{
    globalThis.window=undefined;
    const normal=await readImageCode(file,{scanFile:async()=> "LSU-00000001"});
    assert.equal(normal,"LSU-00000001","ZXing original image is still supported");
    await assert.rejects(()=>readImageCode(
      new File([new Uint8Array([1])],"scan.heic",{type:"image/heic"}),
      {scanFile:async()=> "x"}), /PNG.*JPG.*WEBP/);
    // Browser-native decoder should work without invoking the ZXing fallback.
    globalThis.window={
      BarcodeDetector:class {
        static async getSupportedFormats(){return ["qr_code","code_128"];}
        async detect(){return [{rawValue:"LSB-000012-0001"}];}
      }
    };
    const native=await readImageCode(file,{
      scanFile:async()=>{throw Error("Native decoder should be used first");}
    });
    assert.equal(native,"LSB-000012-0001");
  }finally{
    if(originalWindow===undefined)delete globalThis.window;
    else globalThis.window=originalWindow;
  }
  const scanSource=readFileSync("src/features/PeminjamanBuku/QrCamera.tsx","utf8");
  assert.match(scanSource,/await readImageCode\(file, scanner\)/);
  assert.match(scanSource,/scan dari foto \/ screenshot/i);
  assert.doesNotMatch(scanSource,/No MultiFormat Readers were able to detect the code/);
  console.log("PASS: Photo QR retries, native and ZXing decoding, camera errors and USB scanner input.");
} finally {
  rmSync(join(process.cwd(), ".scanner-smoke"), {recursive: true, force: true});
  rmSync(outfile, {force: true});
}
