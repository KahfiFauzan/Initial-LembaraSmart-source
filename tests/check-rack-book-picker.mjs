/** Browser-free regression: rack selects REAL inventory books with covers/ISBN. */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {rmSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const temp=join(process.cwd(),".rack-picker-smoke");
const books=[
 {id:1,title:"Atomic Habits",author:"James Clear",isbn:"9780735211292",category:"Pengembangan Diri",
  stock:3,cover_url:"https://example.com/atomic-habits.jpg"},
 {id:2,title:"Clean Code",author:"Robert C. Martin",isbn:"9780132350884",category:"Teknologi",
  stock:2,cover_url:null},
 {id:3,title:"Clean Code",author:"Another Author",isbn:"9786024246945",category:"Teknologi",
  stock:1,cover_url:"https://example.com/another.jpg"},
 {id:4,title:"[TEST] Buku rusak, tagihan Rp150.000",author:"LembaraSmart • DATA UJI",isbn:"9780000030001",
  category:"Lainnya",stock:2,cover_url:"https://example.com/fixture.jpg"},
 {id:5,title:"[TEST] Testing Your Code",author:"Real Publisher",isbn:"9780000000101",
  category:"Pendidikan",stock:1,cover_url:null}
];
try{
  await build({entryPoints:["src/features/RakBuku/rackBookOptions.ts"],bundle:true,
    platform:"node",format:"esm",outfile:join(temp,"options.mjs"),logLevel:"silent"});
  await build({entryPoints:["src/features/RakBuku/RackBookPicker.tsx"],bundle:true,
    platform:"node",format:"esm",jsx:"automatic",outfile:join(temp,"picker.mjs"),
    logLevel:"silent",loader:{".css":"empty"},external:["react","react/*"]});
  const {isLocalLoanTestBook,realBooksForRacks,searchRackBooks}=await import(
    pathToFileURL(join(temp,"options.mjs")).href);
  const {default:RackBookPicker}=await import(pathToFileURL(join(temp,"picker.mjs")).href);

  assert.equal(isLocalLoanTestBook(books[3]),true,"seed fixture identified by title AND author");
  assert.equal(isLocalLoanTestBook(books[4]),false,"real publisher is never hidden on title prefix alone");
  const real=realBooksForRacks(books);
  assert.deepEqual(real.map(book=>book.id),[5,1,3,2],
    "sort genuine titles and keep same-title distinct ISBN books");
  assert.deepEqual(searchRackBooks(real,"9786024246945").map(book=>book.id),[3],
    "ISBN search precisely selects correct book with duplicate title");
  assert.deepEqual(searchRackBooks(real,"  clean   ").map(book=>book.id),[3,2],
    "search trims whitespace and still shows same-title books with distinct ISBNs");
  assert.deepEqual(searchRackBooks(real,"james clear").map(book=>book.id),[1]);
  assert.deepEqual(searchRackBooks(real,"pengembangan").map(book=>book.id),[1]);
  assert.deepEqual(realBooksForRacks([books[0],books[1]]).map(book=>book.id),[1,2],
    "a normal library WITHOUT any seed works identically");

  const selected=renderToStaticMarkup(createElement(RackBookPicker,{
    books:real,value:"1",onChange:()=>{}
  }));
  assert.match(selected,/Sampul buku Atomic Habits/);
  assert.match(selected,/atomic-habits\.jpg/);
  assert.match(selected,/James Clear/);
  assert.match(selected,/9780735211292/);
  assert.match(selected,/Judul terpilih/);
  assert.doesNotMatch(selected,/Buku rusak, tagihan/);

  const missingCover=renderToStaticMarkup(createElement(RackBookPicker,{
    books:real,value:"2",onChange:()=>{}
  }));
  assert.match(missingCover,/covers\.openlibrary\.org\/b\/isbn\/9780132350884-M\.jpg/);
  assert.match(missingCover,/Robert C\. Martin/);
  assert.match(missingCover,/9780132350884/);
  const restored=renderToStaticMarkup(createElement(RackBookPicker,{books:[{...books[0],cover_url:null}],value:"1",onChange:()=>{}}));
  assert.match(restored,/covers\.openlibrary\.org\/b\/isbn\/9780735211292-M\.jpg/,"Use a real edition cover by ISBN if no upload");
  assert.doesNotMatch(restored,/\/book-covers\//,"Never present mock art as publisher cover");
  assert.doesNotMatch(selected,/covers\.openlibrary\.org/,"Uploaded cover takes priority");
  const fictional=renderToStaticMarkup(createElement(RackBookPicker,{books:[books[4]],value:"5",onChange:()=>{}}));
  assert.match(fictional,/Tanpa sampul asli/);
  assert.doesNotMatch(fictional,/covers\.openlibrary\.org/);
  const empty=renderToStaticMarkup(createElement(RackBookPicker,{
    books:[],value:"",onChange:()=>{}
  }));
  assert.match(empty,/Pilih buku berdasarkan sampul atau judul/);

  const page=readFileSync("src/features/RakBuku/RakBukuPage.tsx","utf8");
  const ui=readFileSync("src/features/RakBuku/RackBookPicker.tsx","utf8");
  assert.match(page,/realBooksForRacks\(books\)/);
  assert.match(page,/<RackBookPicker books=\{rackBooks\}/);
  assert.match(page,/setBookId\(""\)/,"clear a selected book if removed from real shelf catalog");
  assert.doesNotMatch(page,/<select id="rack-book"/);
  assert.match(ui,/RackCover book=\{book\}/,"every search result has a cover thumbnail");
  assert.match(ui,/book\.isbn/);
  assert.match(ui,/book\.author/);
  assert.match(ui,/aria-expanded/);
  assert.match(ui,/event\.key==="Escape"/);
  assert.match(ui,/maxLength|onChange|search/);
  assert.ok(!page.includes("DELETE FROM books"),
    "only hide fixture books: never delete D1 from rack selector");
  console.log("PASS: cover/title/author/ISBN picker, collision-safe ISBN search, keyboard controls, missing-cover fallback and [TEST] isolation.");
}finally{
  rmSync(temp,{recursive:true,force:true});
}
