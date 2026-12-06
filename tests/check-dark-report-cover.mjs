import assert from "node:assert/strict";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
const read=p=>readFileSync(p,"utf8");
const tokens=read("src/styles/tokens.css");
const chart=read("src/features/Owner/OwnerAnalyticsPanel.tsx");
const picker=read("src/features/RakBuku/RackBookPicker.tsx");
const racks=read("src/features/RakBuku/RakBukuPage.tsx");
const manager=read("src/features/ManajemenBuku/ManajemenBukuPage.tsx");
const actions=read("src/features/ManajemenBuku/manajemenBukuActions.ts");
const app=read("src/app/AppPages.tsx");
assert.match(tokens,/--ls-cream: #111B29/);
assert.match(tokens,/--ls-paper: #182535/);
assert.match(tokens,/--ls-chart-bar: #75B3F0/);
assert.match(chart,/borrowingScale\(series\)/);
assert.match(chart,/if\(!total\)return/);
assert.match(chart,/<details className="owner-analytics-table-wrap"/);
assert.doesNotMatch(chart,/PERKEMBANGAN|LAPORAN KHUSUS OWNER/);
assert.match(picker,/<BookCover book=\{book\} compact=\{compact\}/);
const cover=read("src/components/books/BookCover.tsx");
assert.match(cover,/Sampul buku/);
assert.match(cover,/Tanpa sampul asli/);
assert.match(cover,/!failed.includes\(item.src\)/);
assert.match(racks,/onUploadCover\(chosenBook.id,event\)/);
assert.match(app,/onUploadCover=\{user\?\.role==="owner"\?changeExistingCover:undefined\}/);
assert.match(manager,/Pratinjau sampul buku/);
assert.match(manager,/validateFile\(file\)/);
assert.match(manager,/preview\|\|editingBook\?\.cover_url/);
assert.match(actions,/setEditId\(savedId\)/);
const out=join(process.cwd(),".chart-scale-smoke.mjs");
try{
 await build({entryPoints:["src/features/Owner/borrowingScale.ts"],bundle:true,platform:"node",format:"esm",outfile:out,logLevel:"silent"});
 const {borrowingScale}=await import(pathToFileURL(out).href);
 for(const counts of [[],[0,0],[0,1,0],[0,2,0],[1,4],[8,12],[100,500]]){
  const {ceiling,ticks}=borrowingScale(counts.map(count=>({count})));
  assert.ok(ceiling>=Math.max(4,...counts));
  assert.equal(ticks.length,5);
  assert.equal(new Set(ticks).size,5);
  assert.ok(ticks.every(Number.isInteger));
  assert.equal(ticks[4],0);
 }
}finally{rmSync(out,{force:true});}
console.log("PASS: dark palette, compact reports, integer ticks, genuine cover preview and owner upload path.");
