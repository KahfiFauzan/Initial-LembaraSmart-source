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
    entryPoints: ["src/features/PeminjamanBuku/QrCamera.tsx", "src/features/PeminjamanBuku/ScannerInput.tsx"],
    bundle: true, platform: "node", format: "esm", jsx: "automatic", outdir: join(process.cwd(), ".scanner-smoke"),
    external: ["react", "react/*", "react-dom", "react-dom/*", "html5-qrcode"],
    loader: {".css": "empty"}, logLevel: "silent"
  });
  const cameraPath = join(process.cwd(), ".scanner-smoke", "QrCamera.js");
  const inputPath = join(process.cwd(), ".scanner-smoke", "ScannerInput.js");
  const { validScanCode, cameraErrorMessage, wrongScanCodeMessage } = await import(pathToFileURL(cameraPath).href);
  const { default: ScannerInput } = await import(pathToFileURL(inputPath).href);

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
  console.log("PASS: Webcam failure guidance, QR vs Code128 formats, and USB keyboard scanner input.");
} finally {
  rmSync(join(process.cwd(), ".scanner-smoke"), {recursive: true, force: true});
  rmSync(outfile, {force: true});
}
