/** Verify wide Owner navigation does not compete with fixed account actions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const header=read("src/components/layout/SiteHeader.tsx");
const css=read("src/components/layout/SiteHeader.css");

assert.match(header, /"Dashboard Owner"/);
assert.match(header, /"Dashboard Admin"/);
assert.match(header, /label: "Beranda"/);
assert.match(header, /label: "Buku"/);
assert.match(header, /"Rak Tersimpan"/);
assert.match(header, /"Rak Fisik"/);
assert.match(header, /"QR & Label"/);
assert.match(header, /"Kelola Koleksi"/);
assert.match(header, /"Tim & Akses"/);
assert.match(header, /className="nav-more-panel"/);
assert.match(header, /closeOnOutside/);
assert.match(header, /event\.key === "Escape"/);
assert.match(css, /max-width:1220px/);
assert.match(css, /max-width:700px/);
assert.match(css, /max-width:480px/);
assert.match(css, /\.header \.nav>button\.nav-staff-home\{display:none\}/);
assert.match(css, /\.header \.nav-more-mobile-home\{display:block!important\}/);
assert.match(css, /\.header \.account\{grid-column:3;grid-row:1/);
assert.match(css, /\.header \.nav-more-panel\{position:absolute/);
assert.doesNotMatch(header, /Rak Tersimpan".*Rak Fisik".*QR & Label".*Kelola Koleksi".*Tim & Akses".*<\/nav>/s,
  "Avoid rendering all tools as a permanently visible nav row");
console.log("PASS: Owner/Admin nav keeps primary links compact and moves staff tools to accessible responsive dropdown.");
