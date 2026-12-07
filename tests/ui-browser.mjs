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
const books=[["Atomic Habits","James Clear","9780735211292","Pengembangan Diri"],["The Psychology of Money","Morgan Housel","9780857197689","Bisnis"],["Laut Bercerita","Leila S. Chudori","9786024246945","Fiksi"],["Clean Code","Robert C. Martin","9780132350884","Teknologi"],["Laskar Pelangi","Andrea Hirata","9789793062792","Fiksi"],["The Midnight Library","Matt Haig","9780525559474","Fiksi"]].map(([title,author,isbn,category],i)=>({id:i+1,title,author,isbn,category,stock:3+i%3,synopsis:"Contoh data untuk pemeriksaan tampilan.",page_count:250+i*32,replacement_price_idr:100000,cover_url:null,archived_at:null}));
const makeLoan=(i,status,due)=>({id:100+i,book_id:books[i].id,user_id:3,copy_id:status==="pending"?null:i+1,status,duration_days:7,test_duration_minutes:null,approved_at:status==="pending"?null:now-day,requested_at:now-day,issued_at:status==="pending"?null:now-day,due_at:due,returned_at:null,fine_idr:due&&due<now?50000:0,title:books[i].title,author:books[i].author,isbn:books[i].isbn,cover_url:books[i].cover_url,copy_code:status==="pending"?null:"LSB-"+(i+1).toString().padStart(6,"0"),borrower:"Alya Rahman",borrower_email:"member@example.test",balance_idr:due&&due<now?50000:0,rack_code:"A-01"});
const loans=[makeLoan(0,"active",now+day*3),makeLoan(1,"pending",null),makeLoan(2,"active",now-day*2)];
const counts=[3,6,4,7,5,9,6];
const analytics={timezone:"Asia/Jakarta",overview:{issued_today:6,issued_yesterday:9,issued_week:40,issued_prev_week:31,issued_month:145,issued_prev_month:130,issued_year:950,issued_prev_year:820,issued_all_time:1770,active_loans:2,pending_loans:1,overdue_loans:1,avg_loan_days:6,avg_actual_days:5},trends:{daily:counts.map((count,i)=>({key:new Date(now-(6-i)*day).toISOString().slice(0,10),count})),weekly:[{key:"2026-11-30",count:40}],monthly:[{key:"2026-12",count:40}],yearly:[{key:"2026",count:950}]},top_books:[],latest_books:[]};
const copies=books.map(b=>({id:b.id,book_id:b.id,copy_number:1,copy_code:"LSB-"+String(b.id).padStart(6,"0"),title:b.title,author:b.author,isbn:b.isbn,rack_code:"A-01",rack_name:"Fiksi",rack_room:"Lantai 1",retired_at:null,borrowed:false}));
const specs=[["user","/anggota/dashboard","Halo, Alya.",".ls-home-feature-grid .ls-book-card"],["user","/buku","Jelajahi koleksi",".catalog-grid .ls-book-card"],["admin","/admin/dashboard","Dashboard Admin",".admin-dashboard-queue-item"],["owner","/owner/dashboard","Dashboard Owner",".owner-analytics-plot svg"],["owner","/owner/kelola-buku","Manajemen Buku",".admin-row"],["owner","/profil","Profil & keamanan",".ls-profile-card"]];
const browser=await chromium.launch({headless:true});
let passed=0;
try{
 for(const [role,path,heading,selector] of specs){
  for(const width of [1440,1101,768,390]){
   for(const theme of ["light","dark"]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:1});
    const page=await context.newPage(),errors=[];page.setDefaultTimeout(12000);
    const favoriteIds=new Set([3,4]);
    page.on("pageerror",err=>errors.push(err.message));
    await page.addInitScript(theme=>localStorage.setItem("lembarasmart-theme",theme),theme);
    await page.route("**/*",async route=>{
     const url=new URL(route.request().url());
     if(url.origin!==origin){if(["fonts.googleapis.com","fonts.gstatic.com"].includes(url.hostname))await route.continue();else await route.abort();return;}
     if(!url.pathname.startsWith("/api/")){await route.continue();return;}
     const p=url.pathname;
     let payload={success:true,data:[]};
     if(p==="/api/auth/me")payload={success:true,user:accounts.find(a=>a.role===role),setup_required:false};
     else if(p==="/api/account/profile")payload={success:true,has_password:true,google_linked:true};
     else if(p==="/api/books"||p==="/api/admin/books")payload={success:true,data:books};
     else if(p==="/api/favorites")payload={success:true,data:books.filter(book=>favoriteIds.has(book.id))};
     else if(/^\/api\/favorites\/\d+$/.test(p)){const id=Number(p.split("/").at(-1));if(route.request().method()==="POST")favoriteIds.add(id);if(route.request().method()==="DELETE")favoriteIds.delete(id);payload={success:true};}
     else if(/^\/api\/loans\/\d+$/.test(p))payload={success:true,data:loans.find(loan=>loan.id===Number(p.split("/").at(-1)))};
     else if(/^\/api\/members\/\d+\/circulation$/.test(p))payload={success:true,member:accounts[2],data:loans};
     else if(p==="/api/loans")payload={success:true,data:loans};
     else if(p==="/api/notifications")payload={success:true,data:[],unread:0};
     else if(p==="/api/owner/users")payload={success:true,data:accounts};
     else if(p==="/api/owner/member-loans")payload={success:true,data:loans,overview:{total:3,pending:1,active:2,overdue:1}};
     else if(p==="/api/book-proposals")payload={success:true,data:[{id:7,kind:"add",status:"pending",proposer_name:"Raka Wibowo",existing_title:null,payload:{title:"Buku baru untuk ditinjau"}}]};
     else if(p==="/api/owner/analytics")payload={success:true,data:analytics};
     else if(p==="/api/copies")payload={success:true,data:copies};
     await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(payload)});
    });
    const name=role+"-"+(path==="/"?"home":path.split("/").pop())+"-"+width+"-"+theme;
    try{
     await page.goto(origin+path,{waitUntil:"domcontentloaded"});
     await page.getByRole("heading",{name:heading,exact:true}).first().waitFor();
     await page.locator(selector).first().waitFor();
     const toggle=page.locator(".ls-theme-toggle");
     await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
     await toggle.click();await page.waitForFunction(theme=>document.documentElement.dataset.theme===(theme==="dark"?"light":"dark"),theme);
     await toggle.click();await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
     await page.emulateMedia({colorScheme:theme});await page.getByRole("button",{name:"Ikuti tema sistem",exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.themeChoice==="system");
     await page.emulateMedia({colorScheme:theme==="dark"?"light":"dark"});await page.waitForFunction(theme=>document.documentElement.dataset.theme===(theme==="dark"?"light":"dark"),theme);
     await page.emulateMedia({colorScheme:theme});await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
     await toggle.click();await page.waitForFunction(theme=>document.documentElement.dataset.theme===(theme==="dark"?"light":"dark"),theme);await toggle.click();await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
     if(width>1100){await page.locator(".ls-sidebar").waitFor();await page.getByRole("button",{name:"Ciutkan sidebar",exact:true}).click();assert.equal(await page.locator(".ls-sidebar").getAttribute("data-collapsed"),"true");await page.getByRole("button",{name:"Perluas sidebar",exact:true}).click();assert.equal(await page.locator(".ls-sidebar").getAttribute("data-collapsed"),"false");}
     else{assert.equal(await page.locator(".ls-sidebar").isVisible(),false);await page.getByRole("button",{name:"Buka navigasi",exact:true}).click();const drawer=page.getByRole("dialog",{name:/Navigasi /});await drawer.waitFor();assert.ok(await drawer.getByRole("navigation",{name:"Navigasi utama"}).isVisible());await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});}
     if(path.endsWith("/dashboard")){
       await page.waitForURL(origin+path);assert.equal(await page.getByText("Jelajahi kategori",{exact:true}).count(),0);
       const selectors={user:".ls-member-dashboard",admin:".admin-dashboard",owner:".owner-dashboard"};
       assert.equal(await page.locator(selectors[role]).count(),1);
       for(const [other,selector] of Object.entries(selectors))if(other!==role)assert.equal(await page.locator(selector).count(),0);
       await page.goto(origin+"/");await page.waitForURL(origin+path);await page.getByRole("heading",{name:heading,exact:true}).first().waitFor();await page.locator(selector).first().waitFor();
     }
     if(role==="user"||path.includes("kelola-buku")){
      const img=page.locator('.book-cover img[src="/edition-covers/9780735211292.jpg"]').first();
      await img.scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>[...document.querySelectorAll('.book-cover img[src="/edition-covers/9780735211292.jpg"]')].some(img=>img.complete&&img.naturalWidth>1));
      if(path==="/anggota/dashboard"){const geometry=await page.locator(".ls-home-feature-grid .book-cover img").first().evaluate(img=>{const i=img.getBoundingClientRect(),b=img.parentElement.getBoundingClientRect();return {imageBottom:i.bottom,frameBottom:b.bottom,imageTop:i.top,frameTop:b.top,fit:getComputedStyle(img).objectFit};});assert.equal(geometry.fit,"contain");assert.ok(geometry.imageBottom<=geometry.frameBottom+1&&geometry.imageTop>=geometry.frameTop-1,JSON.stringify(geometry));}
      if(path==="/buku"){for(const b of books){const art=page.locator('.book-cover img[src="/edition-covers/'+b.isbn+'.jpg"]').first();await art.scrollIntoViewIfNeeded();await art.evaluate(img=>img.decode());assert.ok(await art.evaluate(img=>img.naturalWidth>1));}}
     }
     if(role==="user"&&path==="/anggota/dashboard"){
       await page.locator(".ls-member-priority").getByText("Lewat jatuh tempo",{exact:true}).waitFor();
       const shelf=page.getByRole("region",{name:"Rak buku yang dapat digeser"});
       assert.equal(await shelf.locator(".ls-book-card").count(),books.length);
       await page.getByRole("button",{name:"Geser rak ke kanan",exact:true}).click();await page.waitForFunction(()=>document.querySelector(".ls-member-book-shelf").scrollLeft>5);
       await page.getByRole("button",{name:"Geser rak ke kiri",exact:true}).click();await page.waitForFunction(()=>document.querySelector(".ls-member-book-shelf").scrollLeft<3);
       await page.getByRole("button",{name:/Rak digitalku/}).click();await page.locator(".ls-home-feature-grid .ls-book-card").nth(1).waitFor();assert.equal(await page.locator(".ls-home-feature-grid .ls-book-card").count(),2);await page.getByRole("button",{name:/Tersedia untuk dipinjam/}).click();
       await page.getByRole("searchbox",{name:"Cari buku di perpustakaan"}).fill("Clean Code");
       await page.getByRole("button",{name:"Cari buku",exact:true}).click();
       await page.waitForURL(origin+"/buku");
       await page.locator(".catalog-grid .ls-book-card").filter({hasText:"Clean Code"}).waitFor();
       assert.equal(await page.locator(".catalog-grid .ls-book-card").count(),1);
       await page.goto(origin+path);
       await page.locator(".ls-home-feature-grid").waitFor();
     }
     if(role==="user"&&path==="/buku"){
       const preview=page.getByRole("button",{name:"Pratinjau Atomic Habits",exact:true});
       await preview.click();const dialog=page.getByRole("dialog",{name:"Atomic Habits",exact:true});
       await dialog.waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('dialog[open] img[src="/edition-covers/9780735211292.jpg"]')].some(img=>img.complete&&img.naturalWidth>1));await dialog.locator('img[src="/edition-covers/9780735211292.jpg"]').evaluate(img=>img.decode());
       await dialog.getByRole("button",{name:"Simpan ke rak",exact:true}).click();
       await dialog.getByRole("button",{name:"Hapus dari rak",exact:true}).waitFor();
       await page.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
       await page.getByRole("status").filter({hasText:"Ditambahkan ke favorit."}).waitFor();
       await page.getByRole("button",{name:"Hapus Atomic Habits dari Rak Digital",exact:true}).waitFor();
       await preview.click();await page.getByRole("dialog",{name:"Atomic Habits",exact:true}).waitFor();
       await page.getByRole("dialog",{name:"Atomic Habits",exact:true}).getByRole("button",{name:"Pinjam buku",exact:true}).click();
       await page.getByRole("dialog",{name:"Ajukan peminjaman",exact:true}).waitFor();
       await page.getByRole("button",{name:"Batal",exact:true}).click();
       await page.keyboard.press("Control+k");const cmd=page.getByRole("combobox",{name:"Cari halaman atau buku"});
       await cmd.waitFor();assert.ok(await cmd.evaluate(el=>document.activeElement===el));
       await cmd.fill("Pengaturan QRIS Statis");await page.getByText("Tidak ada hasil. Coba kata kunci lainnya.",{exact:true}).waitFor();
       await cmd.fill("Clean Code");await cmd.press("Enter");await page.waitForURL(origin+"/buku/4");
       await page.getByRole("heading",{name:"Clean Code",exact:true}).waitFor();
       await page.goto(origin+path);await page.locator(".catalog-grid").waitFor();
     }
     if(role==="admin"){
       await page.getByRole("searchbox",{name:"Cari antrean"}).fill("Tidak ada judul");
       await page.getByText("Tidak ada transaksi sesuai filter.",{exact:true}).waitFor();
       await page.getByRole("searchbox",{name:"Cari antrean"}).fill("");
       await page.getByRole("button",{name:/^Terlambat\s*1$/}).click();
       await page.getByRole("button",{name:"Buka transaksi 102 Laut Bercerita",exact:true}).click();
       await page.waitForURL(origin+"/admin/peminjaman");
       await page.getByRole("heading",{name:"Alya Rahman",exact:true}).waitFor();
       await page.getByRole("button",{name:"Terima pengembalian",exact:true}).waitFor();
       await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Terima pengembalian"&&b.getAttribute("aria-pressed")==="true"));
       await page.goto(origin+path);await page.locator(".admin-dashboard-queue-item").first().waitFor();
     }
     if(path==="/owner/dashboard"){
       await page.getByText("Buku baru untuk ditinjau",{exact:true}).waitFor();
       await page.waitForFunction(()=>{const plot=document.querySelector(".owner-analytics-plot");const svg=plot?.querySelector("svg");return svg&&Math.abs(svg.viewBox.baseVal.width-plot.clientWidth)<2;});
       assert.equal(await page.locator(".admin-dashboard-queue").count(),0);
       await page.getByRole("button",{name:"Mingguan",exact:true}).click();
       await page.locator(".ls-chart-inspector").getByText("40",{exact:false}).waitFor();
       await page.getByRole("button",{name:"Harian",exact:true}).click();
       const bar=page.locator(".ls-chart-point").nth(1);await bar.focus();await bar.press("Enter");
       assert.equal(await bar.getAttribute("aria-pressed"),"true");
     }
     if(path.includes("kelola-buku")){
       const search=page.getByRole("searchbox",{name:"Cari buku"});
       await search.fill("Clean Code");await page.locator(".admin-row").filter({hasText:"Clean Code"}).waitFor();
       assert.equal(await page.locator(".admin-row").count(),1);
       await search.fill("");await page.locator(".admin-row").first().waitFor();
       await page.getByRole("button",{name:"Atomic Habits",exact:true}).click();await page.locator(".ls-management-cover-preview img").waitFor();
       await page.getByRole("button",{name:"Tutup",exact:true}).click();
       await page.getByRole("button",{name:"Tindakan lainnya Atomic Habits",exact:true}).click();
       await page.getByRole("button",{name:"Arsipkan buku",exact:true}).waitFor();
       await page.keyboard.press("Escape");await page.getByRole("button",{name:"Arsipkan buku",exact:true}).waitFor({state:"detached"});
     }
     await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
     await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
     const size=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
     assert.ok(size.scroll<=size.width+2,JSON.stringify(size));assert.deepEqual(errors,[]);
     await page.screenshot({path:join(output,name+".png"),fullPage:false,animations:"disabled"});
     if(width===1440){
       const screenshot=await page.screenshot({type:"jpeg",quality:65,animations:"disabled"});
       const encoded=screenshot.toString("base64");
       for(let i=0;i<encoded.length;i+=4000)console.log("PREVIEW "+name+" "+String(i).padStart(8,"0")+" "+encoded.slice(i,i+4000));
     }
     console.log("PASS "+name);passed++;
    }catch(error){await page.screenshot({path:join(output,"FAILED-"+name+".png"),animations:"disabled"}).catch(()=>{});throw new Error(name+": "+String(error),{cause:error});}
    finally{await context.close();}
   }
  }
 }
 console.log("PASS "+passed+" actual client page/theme/viewport cases using local cover files. API responses are isolated fixtures.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
