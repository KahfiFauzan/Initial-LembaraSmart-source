// Browser smoke test of the production client bundle, with isolated fixture responses.
// No access to live D1, no credentials, no real borrowing or payment.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir,stat} from "node:fs/promises";
import {resolve,extname,sep,join} from "node:path";
import {pathToFileURL} from "node:url";
const {chromium}=await import(pathToFileURL(join(process.env.LS_PLAYWRIGHT_ROOT,"node_modules/playwright/index.mjs")).href);
const root=resolve("dist/client"), output=resolve("artifacts/ui-preview");
await mkdir(output,{recursive:true});
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".woff2":"font/woff2",".ico":"image/x-icon",".json":"application/json"};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url??"/","http://localhost");
  let file=resolve(root,"."+decodeURIComponent(url.pathname));
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  if(url.pathname.startsWith("/api/")){res.writeHead(404).end();return;}
  if(!(await stat(file).catch(()=>null))?.isFile()){if(extname(url.pathname)){res.writeHead(404).end();return;}file=join(root,"index.html");}
  res.writeHead(200,{"Content-Type":mime[extname(file)]??"application/octet-stream"});res.end(await readFile(file));
 }catch{res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const now=Date.now(),day=86400000;
const accounts=[{id:1,display_name:"Nadia Pratama",email:"owner@example.test",role:"owner"},{id:2,display_name:"Raka Wibowo",email:"admin@example.test",role:"admin"},{id:3,display_name:"Alya Rahman",email:"member@example.test",role:"user"}];
const books=[["Pride and Prejudice","Jane Austen","9780141439518","Fiksi",1342],["Frankenstein","Mary Shelley","9780141439471","Fiksi",84],["Jane Eyre","Charlotte Brontë","9780141441146","Fiksi",1260],["The Great Gatsby","F. Scott Fitzgerald","9780743273565","Fiksi",64317],["Little Women","Louisa May Alcott","9780147514011","Fiksi",514],["The Adventures of Sherlock Holmes","Arthur Conan Doyle","9780140439072","Fiksi",1661]].map(([title,author,isbn,category,gutenberg],i)=>({id:i+1,title,author,isbn,category,stock:3+i%3,synopsis:"Koleksi contoh untuk pengujian browser.",page_count:250+i*32,replacement_price_idr:100000,cover_url:"/api/covers/qa-"+(i+1)+".jpg",archived_at:null,gutenberg}));
// Public-domain edition artwork is optional for screenshots. The upload image
// rendering regression uses a fixture photograph/asset; it is NOT a live book cover.
const coverImages=new Map();
await Promise.all(books.map(async book=>{try{const resp=await fetch("https://covers.openlibrary.org/b/isbn/"+book.isbn+"-M.jpg?default=false",{signal:AbortSignal.timeout(6500)});const type=resp.headers.get("content-type")??"";if(resp.ok&&type.startsWith("image/")){const bytes=Buffer.from(await resp.arrayBuffer());if(bytes.length>3000&&bytes.length<1000000)coverImages.set(book.id,{body:bytes,contentType:type});}}catch{}}));
const fixtureAsset=await readFile(join(root,"lembarasmart-app-icon.png"));
const makeLoan=(i,status,due)=>({id:100+i,book_id:books[i].id,user_id:3,copy_id:status==="pending"?null:i+1,status,duration_days:7,test_duration_minutes:null,approved_at:status==="pending"?null:now-day,requested_at:now-day,issued_at:status==="pending"?null:now-day,due_at:due,returned_at:null,fine_idr:due&&due<now?50000:0,title:books[i].title,author:books[i].author,isbn:books[i].isbn,cover_url:books[i].cover_url,copy_code:status==="pending"?null:"LSB-"+(i+1).toString().padStart(6,"0"),borrower:"Alya Rahman",borrower_email:"member@example.test",balance_idr:due&&due<now?50000:0,rack_code:"A-01"});
const loans=[makeLoan(0,"active",now+day*3),makeLoan(1,"pending",null),makeLoan(2,"active",now-day*2)];
const counts=[3,6,4,7,5,9,6];
const analytics={timezone:"Asia/Jakarta",overview:{issued_today:6,issued_yesterday:9,issued_week:40,issued_prev_week:31,issued_month:145,issued_prev_month:130,issued_year:950,issued_prev_year:820,issued_all_time:1770,active_loans:2,pending_loans:1,overdue_loans:1,avg_loan_days:6,avg_actual_days:5},trends:{daily:counts.map((count,i)=>({key:new Date(now-(6-i)*day).toISOString().slice(0,10),count})),weekly:[{key:"2026-11-30",count:40}],monthly:[{key:"2026-12",count:40}],yearly:[{key:"2026",count:950}]},top_books:[],latest_books:[]};
const copies=books.map(b=>({id:b.id,book_id:b.id,copy_number:1,copy_code:"LSB-"+String(b.id).padStart(6,"0"),title:b.title,author:b.author,isbn:b.isbn,rack_code:"A-01",rack_name:"Fiksi",rack_room:"Lantai 1",retired_at:null,borrowed:false}));
const specs=[["user","/","Beranda",".ls-reader-grid"],["admin","/admin/dashboard","Dashboard Admin",".ls-admin-queue-table tbody tr"],["owner","/owner/dashboard","Ringkasan",".owner-chart"],["owner","/owner/kelola-buku","Manajemen Buku",".ls-collection-shelf .ls-collection-book"],["owner","/profil","Pengaturan akun",".ls-settings-identity"],["owner","/owner/tim","Tim & Akses",".owner-table tbody tr"]];
const browser=await chromium.launch({headless:true});
let passed=0;
try{
 for(const [role,path,heading,selector] of specs){
  for(const width of [1440,1024,768,390]){
   for(const theme of ["light","dark"]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:960},deviceScaleFactor:1});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",err=>errors.push(err.message));
    await page.addInitScript(theme=>localStorage.setItem("lembarasmart-theme",theme),theme);
    await page.route("**/*",async route=>{
     const url=new URL(route.request().url());
     if(url.origin!==origin){await route.abort();return;}
     if(!url.pathname.startsWith("/api/")){await route.continue();return;}
     const p=url.pathname;
     if(p.startsWith("/api/covers/qa-")){
      const id=Number(p.match(/qa-(\d+)\.jpg/)?.[1]);
      const image=coverImages.get(id);
      // One explicit fixture image checks that stored upload URLs remain usable.
      if(image){await route.fulfill({status:200,...image});return;}
      if(id===1){await route.fulfill({status:200,contentType:"image/png",body:fixtureAsset});return;}
      await route.fulfill({status:404,body:"Not available in fixture"});return;
     }
     let payload={success:true,data:[]};
     if(p==="/api/auth/me")payload={success:true,user:accounts.find(a=>a.role===role),setup_required:false};
     else if(p==="/api/account/profile")payload={success:true,has_password:true,google_linked:true};
     else if(p==="/api/books"||p==="/api/admin/books")payload={success:true,data:books};
     else if(p==="/api/favorites")payload={success:true,data:books.slice(2,4)};
     else if(p==="/api/loans")payload={success:true,data:loans};
     else if(p==="/api/notifications")payload={success:true,data:[],unread:0};
     else if(p==="/api/owner/users")payload={success:true,data:accounts};
     else if(p==="/api/owner/member-loans")payload={success:true,data:loans,overview:{total:3,pending:1,active:2,overdue:1}};
     else if(p==="/api/owner/analytics")payload={success:true,data:analytics};
     else if(p==="/api/copies")payload={success:true,data:copies};
     await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(payload)});
    });
    const name=role+"-"+(path.includes("kelola-buku")?"inventory":path==="/profil"?"profile":path==="/owner/tim"?"team":"home")+"-"+width+"-"+theme;
    try{
     await page.goto(origin+path,{waitUntil:"domcontentloaded"});
     await page.waitForFunction(role=>document.documentElement.dataset.lsRole===role,role);
     await page.getByRole("heading",{name:heading,exact:true}).first().waitFor();
     await page.locator(selector).first().waitFor();
     if(role==="user"||path.includes("kelola-buku")){
      const img=page.locator('.book-cover img[src="/api/covers/qa-1.jpg"]').first();
      await img.scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>[...document.querySelectorAll('.book-cover img[src="/api/covers/qa-1.jpg"]')].some(img=>img.complete&&img.naturalWidth>1));
      assert.equal(await img.locator("..").getAttribute("data-cover-kind"),"uploaded");
     }
     if(role==="admin"){
      const search=page.getByRole("searchbox",{name:"Cari antrean"});
      await page.getByRole("button",{name:"Frankenstein",exact:true}).waitFor();
      await search.fill("Tidak ada judul ini");
      await page.getByText("Tidak ada transaksi sesuai filter.",{exact:true}).waitFor();
      await search.fill("");
      await page.getByRole("button",{name:"Frankenstein",exact:true}).waitFor();
     }
     if(role==="owner"&&path==="/owner/dashboard")await page.locator(".owner-chart-bar").first().waitFor();
     if(path==="/profil"){await page.getByRole("button",{name:"Keamanan",exact:true}).click();await page.getByRole("button",{name:"Ganti password",exact:true}).click();await page.getByLabel("Password LembaraSmart saat ini",{exact:true}).waitFor();await page.getByRole("button",{name:"Batal",exact:true}).click();}
     if(path.includes("kelola-buku")){await page.getByRole("button",{name:"Tampilan daftar"}).click();await page.locator(".ls-inventory-table tbody tr").first().waitFor();await page.getByRole("button",{name:"Tampilan rak"}).click();}
     await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
     await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
     const size=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
     assert.ok(size.scroll<=size.width+2,JSON.stringify(size));
     assert.deepEqual(errors,[]);
     await page.screenshot({path:join(output,name+".png"),fullPage:false,animations:"disabled"});
     console.log("PASS "+name);passed++;
    }catch(error){
     await page.screenshot({path:join(output,"FAILED-"+name+".png"),animations:"disabled"}).catch(()=>{});
     throw new Error(name+": "+String(error),{cause:error});
    }finally{await context.close();}
   }
  }
 }
 console.log("PASS "+passed+" responsive role/page/theme cases. Public ISBN covers retrieved: "+coverImages.size+"/"+books.length+". All API responses are fixtures.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
