import assert from "node:assert/strict";
import {readFileSync,rmSync} from "node:fs";
import {build} from "esbuild";
import {pathToFileURL} from "node:url";
import {join} from "node:path";
const out=join(process.cwd(),".real-cover-smoke.mjs");
try{
 await build({entryPoints:["src/components/books/coverSources.ts"],bundle:true,platform:"node",format:"esm",outfile:out,logLevel:"silent"});
 const {coverIsbn,coverSources}=await import(pathToFileURL(out).href);
 const book={title:"Atomic Habits",author:"James Clear",isbn:"9780735211292",cover_url:null};
 assert.equal(coverIsbn(book.isbn),book.isbn);
 assert.equal(coverIsbn("978-0-7352-1129-2"),book.isbn);
 assert.equal(coverIsbn("0132350882"),"0132350882");
 assert.equal(coverIsbn("9780735211293"),null);
 assert.equal(coverIsbn("9780000001337"),null);
 assert.equal(coverIsbn("9780000030001"),null);
 assert.equal(coverIsbn(""),null);
 const expected="https://covers.openlibrary.org/b/isbn/9780735211292-M.jpg?default=false";
 assert.deepEqual(coverSources(book),[{src:expected,kind:"isbn"}]);
 assert.deepEqual(coverSources({...book,cover_url:"/api/covers/photo.png"}),[{src:"/api/covers/photo.png",kind:"uploaded"},{src:expected,kind:"isbn"}]);
 assert.deepEqual(coverSources({...book,cover_url:"/book-covers/atomic.png"}),[{src:expected,kind:"isbn"}]);
 assert.deepEqual(coverSources({...book,isbn:"9780000001337"}),[]);
 assert.deepEqual(coverSources({...book,isbn:"",cover_url:"blob:example"}),[{src:"blob:example",kind:"uploaded"}]);
 assert.match(readFileSync("src/components/books/BookCover.tsx","utf8"),/naturalWidth<=1/);
 assert.doesNotMatch(readFileSync("src/components/books/BookCover.tsx","utf8"),/cover-fallback--editorial/);
 console.log("PASS: stored cover priority, ISBN normalization, demo exclusion and no fabricated title covers.");
}finally{rmSync(out,{force:true});}
