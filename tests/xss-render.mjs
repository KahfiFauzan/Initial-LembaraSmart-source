/** Server-rendered React XSS regression, using the actual book card component. */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {pathToFileURL} from "node:url";
import {join} from "node:path";
import {rmSync, readFileSync} from "node:fs";

const outfile=join(process.cwd(),".security-bookcard-ssr.mjs");
const detailOutfile=join(process.cwd(),".security-bookdetail-ssr.mjs");
const labelOutfile=join(process.cwd(),".security-qrlabel-ssr.mjs");
const passOutfile=join(process.cwd(),".security-loan-pass-ssr.mjs");
try {
  await build({
    entryPoints:["src/components/books/BookCard.tsx"],
    bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",outfile,
    external:["react","react/*","react-dom","react-dom/*","lucide-react","@radix-ui/react-slot"],
    loader:{".css":"empty"},
    logLevel:"silent"
  });
  const {default:BookCard}=await import(pathToFileURL(outfile).href);
  const attack='<img src=x onerror="globalThis.__xss=true">';
  const data={
    id:10001,title:attack,author:'"><script>alert("xss")</script>',
    isbn:"9780306406157",category:'<svg onload="alert(1)">',
    stock:1,cover_url:null,archived_at:null
  };
  const html=renderToStaticMarkup(createElement(BookCard,{book:data,saved:false,busy:false,onSave:async()=>{}}));
  assert.ok(html.includes("&lt;img"),"title must be escaped");
  assert.ok(html.includes("&lt;script"),"author must be escaped");
  assert.ok(html.includes("&lt;svg"),"category must be escaped");
  assert.ok(!html.includes('<img src=x onerror='),"no injected tag should be constructed");
  assert.ok(!html.includes("<script>"),"no injected script element");
  assert.ok(!html.includes("<svg onload="),"no injected SVG element");
  console.log("PASS: React BookCard escapes HTML in title, author and category (SSR).");
  await build({
    entryPoints:["src/features/KatalogBuku/DetailBuku.tsx"],
    bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",outfile:detailOutfile,
    external:["react","react/*","react-dom","react-dom/*","lucide-react","@radix-ui/react-slot"],
    loader:{".css":"empty"},
    logLevel:"silent"
  });
  const {default:DetailBuku}=await import(pathToFileURL(detailOutfile).href);
  const bookWithSummary={...data,synopsis:attack+" <script>alert(2)</script>",page_count:321};
  const detailHtml=renderToStaticMarkup(createElement(DetailBuku,{
    book:bookWithSummary,saved:false,busy:false,loggedIn:true,
    onBack:()=>{},onBorrow:()=>{},onSave:async()=>{}
  }));
  assert.ok(detailHtml.includes("&lt;img"),"detail title/synopsis must encode malicious tags");
  assert.ok(detailHtml.includes("&lt;script"),"detail synopsis must encode script tags");
  assert.ok(!detailHtml.includes("<script>"),"detail markup must not inject executable scripts");
  console.log("PASS: React DetailBuku encodes synopsis, title and author as text (SSR).");

  await build({
    entryPoints:["src/features/PeminjamanBuku/QrLabelsPage.tsx"],
    bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",outfile:labelOutfile,
    external:["react","react/*","react-dom","react-dom/*","qrcode.react","lucide-react","@radix-ui/react-slot"],
    loader:{".css":"empty"},
    logLevel:"silent"
  });
  const {PrintedLabel}=await import(pathToFileURL(labelOutfile).href);
  const qrHtml=renderToStaticMarkup(createElement(PrintedLabel,{
    copy:{
      id:6,book_id:1,copy_number:1,copy_code:"LSB-000001-0001",
      title:'<svg onload="alert(1)">',author:'<script>alert(1)</script>',isbn:"9780306406157",
      rack_code:"A-01",rack_name:"Shelf",rack_room:"Room",retired_at:null,borrowed:0
    }
  }));
  assert.ok(qrHtml.includes("<svg"),"QR SVG must be present in the printed label");
  assert.ok(qrHtml.includes("LSB-000001-0001"),"printed label displays the copy code");
  assert.ok(!qrHtml.includes("Barcode Code 128"),"physical label must show only QR by default");
  const laserLabelHtml = renderToStaticMarkup(createElement(PrintedLabel,{
    copy:{
      id:6,book_id:1,copy_number:1,copy_code:"LSB-000001-0001",
      title:"Sapiens",author:"Yuval Noah Harari",isbn:"9780306406157",
      rack_code:"A-01",rack_name:"Shelf",rack_room:"Room",retired_at:null,borrowed:0
    },
    includeLaserBarcode:true
  }));
  assert.ok(laserLabelHtml.includes("Barcode Code 128 LSB-000001-0001"),
    "optional printed Code128 remains supported for 1D laser scanners");
  assert.ok(qrHtml.includes("&lt;svg"),"hostile book title must be HTML-escaped");
  assert.ok(qrHtml.includes("&lt;script"),"hostile author must be escaped");
  assert.ok(!qrHtml.includes("<script>"),"no attacker-provided script tag in print template");
  const printCss=readFileSync("src/features/PeminjamanBuku/QrLabelsPage.css","utf8");
  assert.match(printCss, /body\.ls-qr-printing>#root\{display:none!important\}/);
  assert.match(printCss, /#ls-qr-print-root/);
  assert.match(printCss, /@media print/);
  assert.match(printCss, /ls-label-print-barcode/);
  console.log("PASS: Print-only label renders scannable QR SVG, copy code, encoded book metadata, and isolated print CSS.");
  await build({
    entryPoints:["src/features/PeminjamanBuku/LoanPass.tsx"],
    bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",outfile:passOutfile,
    external:["react","react/*","react-dom","react-dom/*","qrcode.react","lucide-react","@radix-ui/react-slot"],
    loader:{".css":"empty"},logLevel:"silent"
  });
  const {default:LoanPass}=await import(pathToFileURL(passOutfile).href);
  const loanPassHtml=renderToStaticMarkup(createElement(LoanPass,{
    loan:{
      id:6,title:'<script>alert("oops")</script>',author:"Audit",
      borrower:'<img src=x onerror=alert(1)>',status:"pending",
      duration_days:4,approved_at:null
    },
    onClose:()=>{}
  }));
  assert.ok(loanPassHtml.includes("LSL-00000006"),"member loan QR ID must appear in the pass");
  assert.ok(!loanPassHtml.includes("Barcode Code 128 LSL-00000006"),
    "member ticket must show only one QR by default");
  assert.ok(loanPassHtml.includes("Punya scanner laser 1D? Tampilkan barcode garis"),
    "member can optionally request a linear barcode");
  assert.match(loanPassHtml,/aria-label="QR pengajuan LSL-00000006"/);
  assert.ok(loanPassHtml.includes("<svg"),"LoanPass must actually render a QR SVG");
  assert.ok(loanPassHtml.includes("&lt;script"),"malicious title escaped");
  assert.ok(loanPassHtml.includes("&lt;img"),"malicious borrower escaped");
  assert.ok(!loanPassHtml.includes("<script>"),"no hostile raw script in loan pass");
  console.log("PASS: QR-only member pass, optional physical-label Code128, and safe escaped metadata.");

  console.log("NOTE: A real browser print dialog remains a manual E2E check.");
  console.log("NOTE: Browser DOM execution and CSP remain separate tests.");
} finally {
  rmSync(outfile,{force:true});
  rmSync(detailOutfile,{force:true});
  rmSync(labelOutfile,{force:true});
  rmSync(passOutfile,{force:true});
}
