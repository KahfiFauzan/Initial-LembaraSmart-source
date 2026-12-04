/** Server-rendered React XSS regression, using the actual book card component. */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {pathToFileURL} from "node:url";
import {join} from "node:path";
import {rmSync} from "node:fs";

const outfile=join(process.cwd(),".security-bookcard-ssr.mjs");
const detailOutfile=join(process.cwd(),".security-bookdetail-ssr.mjs");
try {
  await build({
    entryPoints:["src/components/books/BookCard.tsx"],
    bundle:true,platform:"node",format:"esm",jsx:"automatic",outfile,
    external:["react","react/*","react-dom","react-dom/*"],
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
    entryPoints:["src/features/catalog/BookDetail.tsx"],
    bundle:true,platform:"node",format:"esm",jsx:"automatic",outfile:detailOutfile,
    external:["react","react/*","react-dom","react-dom/*"],
    loader:{".css":"empty"},
    logLevel:"silent"
  });
  const {default:BookDetail}=await import(pathToFileURL(detailOutfile).href);
  const bookWithSummary={...data,synopsis:attack+" <script>alert(2)</script>",page_count:321};
  const detailHtml=renderToStaticMarkup(createElement(BookDetail,{
    book:bookWithSummary,saved:false,busy:false,loggedIn:true,
    onBack:()=>{},onBorrow:()=>{},onSave:async()=>{}
  }));
  assert.ok(detailHtml.includes("&lt;img"),"detail title/synopsis must encode malicious tags");
  assert.ok(detailHtml.includes("&lt;script"),"detail synopsis must encode script tags");
  assert.ok(!detailHtml.includes("<script>"),"detail markup must not inject executable scripts");
  console.log("PASS: React BookDetail encodes synopsis, title and author as text (SSR).");
  console.log("NOTE: Browser DOM execution and CSP remain separate tests.");
} finally {
  rmSync(outfile,{force:true});
  rmSync(detailOutfile,{force:true});
}
