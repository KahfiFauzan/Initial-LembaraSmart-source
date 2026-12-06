/**
 * Black-box API security regression against a local Cloudflare Worker + D1.
 * NEVER target production: this script starts its own 127.0.0.1 server.
 * No real credentials, no external scanner, and no production data are used.
 */
import assert from "node:assert/strict";
import {randomBytes, pbkdf2Sync} from "node:crypto";
import {spawn, spawnSync} from "node:child_process";
import {writeFileSync, mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const host = "http://127.0.0.1:8787";
const secret = randomBytes(40).toString("hex");
const pwd = "LocalTestPwd2026";
const tempDir = mkdtempSync(join(tmpdir(), "lembarasmart-security-"));
let server;
let createdLocalSecret = false;
let logs = "";
let passed = 0;
const cases = [];
const report = (name, detail) => { passed++; cases.push(name); console.log("PASS: " + name + (detail ? " - " + detail : "")); };
const sqlQuote = value => "'" + String(value).replaceAll("'", "''") + "'";
const qrisTlv=(tag,value)=>tag+String(value.length).padStart(2,"0")+value;
const qrisCrc=(source)=>{
  let crc=0xFFFF;
  for(const c of source){
    crc^=c.charCodeAt(0)<<8;
    for(let k=0;k<8;k++)crc=((crc&0x8000)?(crc<<1)^0x1021:crc<<1)&0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4,"0");
};
const mockStaticQris=(()=>{
  const pre=[
    qrisTlv("00","01"),qrisTlv("01","11"),
    qrisTlv("26",qrisTlv("00","ID.CO.TEST")),
    qrisTlv("52","5812"),qrisTlv("53","360"),qrisTlv("58","ID"),
    qrisTlv("59","TEST MERCHANT"),qrisTlv("60","JAKARTA"),"6304"
  ].join("");
  return pre+qrisCrc(pre);
})();
const tinyPng="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAJ+X6RoAAAAASUVORK5CYII=";
const wrangler = (args) => {
  const result = spawnSync("npx", ["--no-install", "wrangler", ...args], {encoding:"utf8", timeout:90000});
  if(result.status !== 0) throw new Error("Wrangler command failed: " + args.join(" ") + "\n" + result.stdout + "\n" + result.stderr);
  return result.stdout;
};
const request = async (path, options={}) => {
  const headers = {...options.headers};
  if(options.body !== undefined && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  if(options.method && options.method !== "GET" && !headers.Origin) headers.Origin = host;
  const res = await fetch(host + path, {
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : options.body instanceof FormData ? options.body : JSON.stringify(options.body),
    redirect:"manual",
    signal:AbortSignal.timeout(12000)
  });
  const raw = await res.text();
  let json;
  try {json=JSON.parse(raw);}catch{json=null;}
  return {status:res.status, headers:res.headers, json, raw};
};
const mustStatus = (r, status, what) => {
  assert.equal(r.status, status, what + ": expected " + status + ", got " + r.status + ": " + r.raw.slice(0,350));
  return r;
};
const cookie = r => {
  const s = r.headers.get("set-cookie") || "";
  assert.match(s, /ls_session=[a-f0-9]{64}/, "Expected session cookie");
  assert.match(s, /HttpOnly/i, "Cookie should be HttpOnly");
  assert.match(s, /SameSite=Strict/i, "Cookie should be SameSite Strict");
  return s.split(";")[0];
};
const reqAs = (session, path, method, body, extraHeaders={}) => request(path,{method,body,headers:{Cookie:session,...extraHeaders}});
const seed = () => {
  const users = [
    ["test-reader@example.invalid","user"],
    ["test-other@example.invalid","user"],
    ["test-admin@example.invalid","admin"],
    ["test-owner@example.invalid","user"]
  ];
  const values=users.map(([email, role])=>{
    const salt=randomBytes(16).toString("hex");
    const hash=pbkdf2Sync(pwd,salt,210000,32,"sha256").toString("hex");
    return "(" + [sqlQuote("Audit " + role),sqlQuote(email),sqlQuote(hash),sqlQuote(salt),sqlQuote(role)].join(",") + ")";
  }).join(",\n");
  const sql="INSERT INTO users(display_name,email,password_hash,password_salt,role) VALUES\n" + values + ";\n"
    +"INSERT INTO owner_accounts(slot,user_id) SELECT 1,id FROM users WHERE email='test-owner@example.invalid';\n";
  const tmp=join(tempDir,"users.sql");
  writeFileSync(tmp,sql,{mode:0o600});
  wrangler(["d1","execute","lembarasmart-db","--local","--file",tmp]);
};
const waitReady=async()=>{
  for(let n=0;n<100;n++){
    if(server.exitCode !== null) throw Error("Wrangler server exited. Logs: " + logs.slice(-2000));
    try{
      const r=await request("/api/health");
      if(r.status===200 && r.json?.success)return;
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  throw Error("Local Worker did not become ready. Logs: " + logs.slice(-4000));
};
async function main(){
  writeFileSync(".dev.vars","PASSWORD_RESET_SECRET="+secret+"\n",{mode:0o600,flag:"wx"});
  createdLocalSecret = true;
  console.log("Security test target: " + host + " only; no public URLs.");
  console.log("Applying isolated D1 migrations...");
  wrangler(["d1","migrations","apply","lembarasmart-db","--local"]);
  // The initial migration is schema-only; populate disposable test fixtures
  // explicitly inside this isolated Worker+D1 test environment.
  console.log("Seeding three test-only catalog books...");
  wrangler(["d1","execute","lembarasmart-db","--local","--file",join("tests","fixtures","initial-books.sql")]);
  console.log("Seeding test-only accounts...");
  seed();
  console.log("Launching local Worker server...");
  server=spawn("./node_modules/.bin/wrangler",["dev","--local","--ip","127.0.0.1","--port","8787"],{stdio:["ignore","pipe","pipe"],detached:true,env:{...process.env,WRANGLER_SEND_METRICS:"false"}});
  server.stdout.on("data",c=>{logs+=c.toString();logs=logs.slice(-16000);});
  server.stderr.on("data",c=>{logs+=c.toString();logs=logs.slice(-16000);});
  await waitReady();
  console.log("Local Worker ready. Running HTTP probes...");

  const healthHeaders=mustStatus(await request("/api/health"),200,"health security headers").headers;
  assert.equal(healthHeaders.get("x-content-type-options"),"nosniff");
  assert.equal(healthHeaders.get("x-frame-options"),"DENY");
  assert.equal(healthHeaders.get("referrer-policy"),"no-referrer");
  assert.equal(healthHeaders.get("cache-control"),"no-store");
  assert.match(healthHeaders.get("content-security-policy")||"",/default-src 'none'/);
  const deniedHeaders=mustStatus(await request("/api/owner/users"),401,"private API headers").headers;
  assert.equal(deniedHeaders.get("cache-control"),"no-store");
  assert.equal(deniedHeaders.get("x-content-type-options"),"nosniff");
  mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"test-owner@example.invalid",password:"x".repeat(129)}}),400,"reject oversized password before hashing");
  report("API defense-in-depth headers and bounded password length");
  let r=mustStatus(await request("/api/books"),200,"public catalog");
  assert.ok(Array.isArray(r.json?.data)&&r.json.data.length>=3);
  const originalBook = r.json.data.find(book=>book.id===1);
  assert.ok(originalBook && typeof originalBook.synopsis==="string");
  assert.equal(originalBook.page_count,null,"Never invent an edition's pages");
  report("Public book catalog; valid JSON, synopsis and optional page count");

  r=mustStatus(await request("/api/auth/me"),200,"anonymous me");
  assert.equal(r.json?.user,null);
  for (const path of ["/api/owner/users","/api/racks","/api/loans","/api/book-copies?book_id=1"]) {
    mustStatus(await request(path),401,"anonymous protected GET " + path);
  }
  mustStatus(await request("/api/books",{method:"POST",body:{title:"Should not create"}}),401,"anonymous book mutation");
  report("Unauthorized requests denied (401) for staff and member API");

  r=mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"' OR 1=1 --",password:pwd}}),401,"SQLi-like login email");
  report("Login SQL injection payload rejected; no auth bypass");

  for(let i=0;i<8;i++){
    mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"guess@example.invalid",password:"invalid" }}),401,"wrong password attempt " + i);
  }
  mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"guess@example.invalid",password:"invalid"}}),429,"rate-limited login");
  report("Repeated failed logins blocked with HTTP 429");

  const reader=cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"test-reader@example.invalid",password:pwd}}),200,"reader login"));
  const other=cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"test-other@example.invalid",password:pwd}}),200,"other login"));
  const admin=cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"test-admin@example.invalid",password:pwd}}),200,"admin login"));
  const owner=cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"test-owner@example.invalid",password:pwd}}),200,"owner login"));
  assert.match(mustStatus(await reqAs(owner,"/api/auth/me","GET"),200,"owner session").json.user.role,/owner/);
  mustStatus(await reqAs(owner,"/api/loans","POST",{book_id:1,duration_days:7}),403,
    "Owner cannot submit member borrowing requests");
  mustStatus(await reqAs(admin,"/api/loans","POST",{book_id:1,duration_days:7}),403,
    "Admin cannot submit member borrowing requests");
  report("User/admin/owner session login and cookie flags");

  for(const [url,method,body] of [
    ["/api/racks","GET",undefined],["/api/racks","POST",{code:"X-1",name:"X"}],
    ["/api/admin/books","GET",undefined],["/api/owner/users","GET",undefined],
    ["/api/owner/users/1/role","PATCH",{role:"admin"}],
    ["/api/book-copies?book_id=1","GET",undefined],
    ["/api/books","POST",{title:"Unauthorized"}]
  ]) {
    mustStatus(await reqAs(reader,url,method,body),403,"reader forbidden " + url);
  }
  // Admin handles circulation but cannot modify the master catalog.
  mustStatus(await reqAs(admin,"/api/books","POST",{title:"Forbidden"}),403,
    "Admin cannot create catalog entries");
  mustStatus(await reqAs(admin,"/api/books/1","PATCH",{title:"Forbidden"}),403,
    "Admin cannot edit master book metadata");
  mustStatus(await reqAs(admin,"/api/books/1/archive","PATCH",{}),403,
    "Admin cannot archive titles");
  mustStatus(await reqAs(admin,"/api/books/1/cover","POST",{}),403,
    "Admin cannot upload book covers");
  mustStatus(await reqAs(admin,"/api/owner/users","GET"),403,"admin forbidden owner route");
  mustStatus(await reqAs(owner,"/api/owner/users","GET"),200,"owner users");
  mustStatus(await reqAs(admin,"/api/racks","GET"),200,"staff racks");
  // Only an authenticated Owner on a direct localhost request can seed shelves.
  // This operation must be repeatable and must not touch existing book stock.
  mustStatus(await request("/api/racks/demo-seed",{method:"POST",body:{}}),401,
    "anonymous cannot create demo shelves");
  mustStatus(await reqAs(reader,"/api/racks/demo-seed","POST",{}),403,
    "ordinary member cannot create demo shelves");
  mustStatus(await reqAs(admin,"/api/racks/demo-seed","POST",{}),403,
    "Admin cannot create local sample shelves");
  const stockBeforeDemo = mustStatus(await request("/api/books"),200,
    "stock before sample rack setup").json.data.map(book => ({id:book.id,stock:book.stock}));
  const demoRacks=mustStatus(await reqAs(owner,"/api/racks/demo-seed","POST",{}),200,
    "Owner creates six local sample shelves").json;
  assert.equal(demoRacks.created,6);
  const demoList=mustStatus(await reqAs(owner,"/api/racks","GET"),200,
    "Owner reads sample shelves").json.data;
  assert.equal(demoList.length,6);
  assert.deepEqual(demoList.map(r=>r.code),["A-01","A-02","B-01","B-02","C-01","C-02"]);
  assert.equal(mustStatus(await reqAs(owner,"/api/racks/demo-seed","POST",{}),200,
    "repeat local shelf setup").json.created,0);
  assert.deepEqual(mustStatus(await request("/api/books"),200,
    "stock after sample rack setup").json.data.map(book=>({id:book.id,stock:book.stock})),
    stockBeforeDemo,"demo shelf setup must not alter available book counts");
  report("Owner-only localhost rack setup is idempotent and preserves catalog stock");
  // Analytics is private to Owner; unauthenticated and Admin requests never read it.
  mustStatus(await request("/api/owner/analytics"),401,"anonymous cannot open Owner analytics");
  mustStatus(await reqAs(reader,"/api/owner/analytics","GET"),403,"member cannot view Owner analytics");
  mustStatus(await reqAs(admin,"/api/owner/analytics","GET"),403,"Admin cannot view Owner analytics");
  const emptyAnalytics = mustStatus(await reqAs(owner,"/api/owner/analytics","GET"),200,
    "Owner can view borrowing reports before any loans").json.data;
  assert.equal(emptyAnalytics.timezone,"Asia/Jakarta");
  assert.equal(emptyAnalytics.overview.issued_all_time,0);
  assert.equal(emptyAnalytics.top_books.length,0);
  for(const [period,count] of [["daily",7],["weekly",8],["monthly",12],["yearly",5]]){
    assert.equal(emptyAnalytics.trends[period].length,count,"Missing zero-filled "+period+" buckets");
    assert.ok(emptyAnalytics.trends[period].every(point=>point.count===0));
  }
  assert.ok(emptyAnalytics.latest_books.length>=3);
  report("Owner-only reporting: private API, correct empty state and all calendar periods");

  // Admin may propose new books and metadata edits, but no catalog mutation
  // occurs before Owner reviews. The API prevents self-approval by Admin.
  const proposedBook = {
    title:"Judul Persetujuan Uji",author:"Penulis Uji",
    isbn:"9780140328721",category:"Pendidikan",stock:2,
    synopsis:"Buku untuk menguji proses usulan Admin.",
    page_count:200,replacement_price_idr:60000
  };
  mustStatus(await reqAs(reader,"/api/book-proposals","POST",{kind:"add",book:proposedBook}),403,
    "member cannot propose master catalog edits");
  const addRequest=mustStatus(await reqAs(admin,"/api/book-proposals","POST",
    {kind:"add",book:proposedBook}),201,"Admin stages a new book").json.id;
  assert.ok(Number.isInteger(addRequest));
  assert.equal(mustStatus(await request("/api/books"),200,
    "staged title must remain invisible").json.data.some(x=>x.isbn===proposedBook.isbn),false);
  const queue=mustStatus(await reqAs(owner,"/api/book-proposals","GET"),200,
    "Owner reads Admin review queue").json.data;
  assert.equal(queue.find(x=>x.id===addRequest)?.status,"pending");
  mustStatus(await reqAs(admin,"/api/book-proposals/"+addRequest+"/review","POST",
    {decision:"approved"}),403,"Admin cannot approve own book request");
  mustStatus(await reqAs(owner,"/api/book-proposals/"+addRequest+"/review","POST",
    {decision:"approved",note:"Judul dan ISBN sudah diperiksa"}),200,
    "Owner approves a new book");
  const createdBook=mustStatus(await request("/api/books"),200,"book published after approval")
    .json.data.find(x=>x.isbn===proposedBook.isbn);
  assert.ok(createdBook&&createdBook.stock===2);
  const editedBook={...proposedBook,title:"Judul Persetujuan Terbit",stock:2};
  const editRequest=mustStatus(await reqAs(admin,"/api/book-proposals","POST",
    {kind:"edit",book_id:createdBook.id,book:editedBook}),201,"Admin proposes a book edit").json.id;
  assert.equal(mustStatus(await request("/api/books"),200,
    "unapproved edited book remains unchanged").json.data
    .find(x=>x.id===createdBook.id)?.title,proposedBook.title);
  mustStatus(await reqAs(owner,"/api/book-proposals/"+editRequest+"/review","POST",
    {decision:"approved"}),200,"Owner approves book edit");
  assert.equal(mustStatus(await request("/api/books"),200,"approved metadata visible")
    .json.data.find(x=>x.id===createdBook.id)?.title,editedBook.title);
  const staleEdit=mustStatus(await reqAs(admin,"/api/book-proposals","POST",
    {kind:"edit",book_id:createdBook.id,book:{...editedBook,title:"Stale Change"}}),201,
    "Admin proposes another edit").json.id;
  mustStatus(await reqAs(owner,"/api/books/"+createdBook.id,"PATCH",
    {...editedBook,synopsis:"Changed by Owner before approval."}),200,
    "Owner updates master record before pending edit");
  mustStatus(await reqAs(owner,"/api/book-proposals/"+staleEdit+"/review","POST",
    {decision:"approved"}),409,"stale edit cannot overwrite recent master data");
  mustStatus(await reqAs(owner,"/api/book-proposals/"+staleEdit+"/review","POST",
    {decision:"rejected",note:"Source data changed, please resubmit"}),200,
    "Owner rejects stale edit");
  assert.equal(mustStatus(await request("/api/books"),200,"Owner's change preserved")
    .json.data.find(x=>x.id===createdBook.id)?.title,editedBook.title);
  report("Admin book additions and edits are staged; Owner approval applies changes and stale edits are rejected");

  report("Role-based access controls: ordinary user, admin, owner");

  const editedSummary="An original <script>alert(1)</script> synopsis, treated as text";
  const metadata={...originalBook,synopsis:editedSummary,page_count:321};
  mustStatus(await reqAs(owner,"/api/books/1","PATCH",metadata),200,"Owner updates book detail metadata");
  const details=mustStatus(await request("/api/books"),200,"catalog book details").json.data.find(b=>b.id===1);
  assert.equal(details.synopsis,editedSummary);
  assert.equal(details.page_count,321);
  mustStatus(await reqAs(owner,"/api/books/1","PATCH",{...metadata,page_count:0}),400,"invalid zero page count");
  mustStatus(await reqAs(owner,"/api/books/1","PATCH",{...metadata,synopsis:"x".repeat(3001)}),400,"overlong synopsis");
  report("Owner-managed book details metadata, catalog GET and validation");

  mustStatus(await reqAs(owner,"/api/racks","POST",{code:"E-01",name:"Valid rack"},{Origin:"https://attacker.invalid"}),403,"CSRF wrong Origin");
  mustStatus(await reqAs(owner,"/api/racks","POST",{code:"E-01",name:"Valid rack"},{"Sec-Fetch-Site":"cross-site"}),403,"CSRF fetch metadata");
  report("CSRF cross-origin and cross-site mutation rejection");

  mustStatus(await reqAs(owner,"/api/racks/copies?book_id=1%20OR%201%3D1","GET"),400,"SQLi numeric ID");
  mustStatus(await reqAs(owner,"/api/racks","POST",{code:"');DROP TABLE users;--",name:"Injected"}),400,"invalid SQL injection rack code");
  const xss="<img src=x onerror=alert(1)>";
  const sqli="Shelf'); DROP TABLE users; --";
  r=mustStatus(await reqAs(admin,"/api/racks","POST",{code:"E-01",name:xss,room:"Auditorium",notes:sqli}),201,"create rack with hostile content");
  const rackId=r.json.id;
  assert.ok(Number.isInteger(rackId));
  r=mustStatus(await reqAs(owner,"/api/racks","GET"),200,"read rack content");
  const stored=r.json.data.find(x=>x.id===rackId);
  assert.equal(stored.name,xss);
  assert.equal(stored.notes,sqli);
  assert.match(r.headers.get("content-type")||"",/application\/json/);
  mustStatus(await reqAs(owner,"/api/owner/users","GET"),200,"users table persists");
  mustStatus(await reqAs(admin,"/api/racks","POST",{code:"e-01",name:"Duplicate code"}),409,"duplicate racks");
  report("SQL binding/constraints and stored hostile markup returned as JSON (not browser XSS test)");

  r=mustStatus(await reqAs(owner,"/api/racks/copies?book_id=1","GET"),200,"list book copies");
  const copy=r.json.data.find(c=>!c.borrowed&&!c.retired_at);
  assert.ok(copy?.id,"Expected sample copy");
  mustStatus(await reqAs(admin,"/api/racks/copies/"+copy.id,"PATCH",{rack_id:rackId}),200,"assign physical rack");
  r=mustStatus(await reqAs(owner,"/api/racks/copies?book_id=1","GET"),200,"read assigned location");
  assert.equal(r.json.data.find(c=>c.id===copy.id).rack_id,rackId);
  mustStatus(await reqAs(owner,"/api/racks/"+rackId,"DELETE"),409,"cannot archive occupied rack");
  const inventory=mustStatus(await reqAs(admin,"/api/book-copies?scope=all","GET"),200,"staff QR label inventory").json.data;
  const inventoryCopy=inventory.find(c=>c.id===copy.id);
  assert.ok(inventoryCopy && inventoryCopy.title && inventoryCopy.copy_code===copy.copy_code);
  assert.equal(inventoryCopy.rack_code,"E-01");
  assert.equal(inventoryCopy.borrowed,0);
  mustStatus(await reqAs(reader,"/api/book-copies?scope=all","GET"),403,"members cannot list inventory");
  report("Physical rack and staff-only QR labels, with copy/rack metadata");

  const before=mustStatus(await request("/api/books"),200,"pre-loan catalog").json.data.find(x=>x.id===1).stock;
  r=mustStatus(await reqAs(reader,"/api/loans","POST",{book_id:1,duration_days:7}),201,"request seven-day loan");
  const loanId=r.json.id;
  assert.ok(Number.isInteger(loanId));
  mustStatus(await request("/api/loans/"+loanId),401,"anonymous cannot lookup member QR");
  mustStatus(await reqAs(reader,"/api/loans/"+loanId,"GET"),403,"member QR does not grant staff lookup");
  mustStatus(await reqAs(other,"/api/loans/"+loanId,"GET"),403,"other account QR cannot lookup loan");
  const foundQrLoan=mustStatus(await reqAs(owner,"/api/loans/"+loanId,"GET"),200,"staff look up scanned loan QR").json.data;
  mustStatus(await reqAs(reader,"/api/owner/member-loans","GET"),403,
    "members cannot inspect all Owner monitored transactions");
  mustStatus(await reqAs(admin,"/api/owner/member-loans","GET"),403,
    "Admins cannot inspect the Owner-only report");
  const monitored=mustStatus(await reqAs(owner,
    "/api/owner/member-loans?search=test-reader%40example.invalid","GET"),200,
    "Owner searches borrowing requests by account email").json;
  assert.ok(monitored.data.some(item=>item.id===loanId),"Owner must see the member's request");
  assert.ok(monitored.overview.pending>=1,"Owner summary includes pending requests");
  assert.equal(foundQrLoan.id,loanId);
  assert.equal(foundQrLoan.book_id,1);
  assert.equal(foundQrLoan.status,"pending");
  assert.equal(foundQrLoan.borrower,"Audit user");
  mustStatus(await reqAs(admin,"/api/loans/999999","GET"),404,"invalid unknown loan QR");
  mustStatus(await reqAs(owner,"/api/loans/1%20OR%201%3D1","GET"),404,"loan QR SQLi-shape cannot query raw SQL");
  report("Member QR lookup requires staff authentication; verified loan details and ID safety");
  const ownerNotices=mustStatus(await reqAs(owner,"/api/notifications","GET"),200,"owner loan alerts").json.data;
  const adminNotices=mustStatus(await reqAs(admin,"/api/notifications","GET"),200,"admin loan alerts").json.data;
  const ownerAlert=ownerNotices.find(n=>n.kind==="staff-loan-request"&&n.loan_id===loanId);
  const adminAlert=adminNotices.find(n=>n.kind==="staff-loan-request"&&n.loan_id===loanId);
  assert.ok(ownerAlert,"Owner must get a loan request notification");
  assert.ok(adminAlert,"Admin must get a separate loan request notification");
  assert.equal(ownerAlert.read_at,null);
  assert.equal(adminAlert.read_at,null);
  assert.match(ownerAlert.body,/test-reader|Audit user/);
  mustStatus(await reqAs(owner,"/api/notifications/"+ownerAlert.id+"/read","PATCH",{}),200,"Owner reads own loan alert");
  const stillUnread=mustStatus(await reqAs(admin,"/api/notifications","GET"),200,"Admin alert remains unread").json.data
    .find(n=>n.id===adminAlert.id);
  assert.equal(stillUnread.read_at,null);
  const readerAlerts=mustStatus(await reqAs(reader,"/api/notifications","GET"),200,"borrower notifications").json.data;
  assert.ok(readerAlerts.some(n=>n.kind==="loan-requested"&&n.loan_id===loanId));
  assert.ok(readerAlerts.every(n=>n.kind!=="staff-loan-request"));
  report("Owner and Admin each notified of new loan; borrower isolation and per-recipient read");
  mustStatus(await reqAs(other,"/api/loans/"+loanId+"/cancel","POST",{}),409,"cannot cancel another member loan");
  mustStatus(await reqAs(reader,"/api/loans/"+loanId+"/reject","POST",{}),403,"reader cannot reject");
  mustStatus(await reqAs(reader,"/api/loans/"+loanId+"/checkout","POST",{copy_code:copy.copy_code}),403,"reader cannot check out");
  mustStatus(await reqAs(reader,"/api/loans/"+loanId+"/approve","POST",{}),403,"members cannot approve");
  mustStatus(await reqAs(owner,"/api/loans/"+loanId+"/checkout","POST",{copy_code:copy.copy_code}),409,"checkout cannot bypass ACC");
  const pendingBeforeApproval=mustStatus(await reqAs(owner,"/api/loans?scope=all","GET"),200,"pending approval list").json.data.find(l=>l.id===loanId);
  assert.equal(pendingBeforeApproval.approved_at,null);
  mustStatus(await reqAs(admin,"/api/loans/"+loanId+"/approve","POST",{}),200,"Admin ACC");
  const approvedLoan=mustStatus(await reqAs(owner,"/api/loans?scope=all","GET"),200,"approved loan").json.data.find(l=>l.id===loanId);
  assert.ok(approvedLoan.approved_at>0 && approvedLoan.approved_by>0);
  assert.equal(approvedLoan.status,"pending","approval is not physical checkout");
  assert.equal(mustStatus(await request("/api/books"),200,"stock after ACC").json.data.find(x=>x.id===1).stock,before,
    "ACC should not decrement stock");
  mustStatus(await reqAs(owner,"/api/loans/"+loanId+"/approve","POST",{}),409,"duplicate ACC forbidden");
  const approvedAlert=mustStatus(await reqAs(reader,"/api/notifications","GET"),200,"borrower ACC alert").json.data
    .find(n=>n.loan_id===loanId && n.kind==="loan-approved");
  assert.ok(approvedAlert,"borrower must be notified after ACC");
  report("ACC authorized, idempotent, member notified; QR checkout blocked until approved");
  mustStatus(await reqAs(owner,"/api/loans/"+loanId+"/checkout","POST",{copy_code:copy.copy_code}),200,"staff checkout");
  const during=mustStatus(await request("/api/books"),200,"during loan catalog").json.data.find(x=>x.id===1).stock;
  assert.equal(during,before-1);
  mustStatus(await reqAs(owner,"/api/loans/"+loanId+"/checkout","POST",{copy_code:copy.copy_code}),409,"cannot checkout twice");
  mustStatus(await reqAs(reader,"/api/loans/return-preview?copy_code="+copy.copy_code,"GET"),403,"member cannot inspect return");
  mustStatus(await reqAs(owner,"/api/loans/return-preview?copy_code=LSB-999999-9999","GET"),404,
    "unknown QR has no active return");
  const returnPreview=mustStatus(await reqAs(owner,"/api/loans/return-preview?copy_code="+copy.copy_code,"GET"),200,
    "staff inspect code before return").json.data;
  assert.equal(returnPreview.id,loanId);
  assert.equal(returnPreview.copy_code,copy.copy_code);
  assert.equal(returnPreview.fine_idr_estimate,0);
  mustStatus(await reqAs(owner,"/api/loans/return","POST",{copy_code:copy.copy_code}),200,"staff return");
  mustStatus(await reqAs(owner,"/api/loans/return-preview?copy_code="+copy.copy_code,"GET"),404,"returned loan no longer active");
  report("Return scan preview is staff-only; QR alone never triggers a return");
  const after=mustStatus(await request("/api/books"),200,"post-return catalog").json.data.find(x=>x.id===1).stock;
  assert.equal(after,before);
  mustStatus(await reqAs(owner,"/api/loans/return","POST",{copy_code:copy.copy_code}),404,"cannot return twice");
  assert.equal(mustStatus(await reqAs(other,"/api/loans?scope=all","GET"),200,"member loan isolation").json.data.length,0);
  report("Seven-day loan / ACC / QR checkout / return; stock atomicity; member isolation");
  const ownerAnalytics=mustStatus(await reqAs(owner,"/api/owner/analytics","GET"),200,
    "Owner report reflects completed book handoff").json.data;
  assert.ok(ownerAnalytics.overview.issued_all_time>=1);
  const topEntry=ownerAnalytics.top_books.find(book=>book.id===1);
  assert.ok(topEntry && topEntry.borrow_count>=1,"Issued books must be counted in popularity");
  assert.equal(topEntry.avg_requested_days,7,"Average requested duration uses actual loan rows");
  assert.ok(ownerAnalytics.trends.daily.reduce((sum,x)=>sum+x.count,0)>=1,
    "Daily chart should include recently issued book");
  assert.ok(ownerAnalytics.trends.weekly.reduce((sum,x)=>sum+x.count,0)>=1,
    "Weekly chart should include recently issued book");
  assert.ok(ownerAnalytics.trends.monthly.reduce((sum,x)=>sum+x.count,0)>=1,
    "Monthly chart should include recently issued book");
  assert.ok(ownerAnalytics.trends.yearly.reduce((sum,x)=>sum+x.count,0)>=1,
    "Yearly chart should include recently issued book");
  assert.ok(ownerAnalytics.latest_books.some(book=>book.title==="Atomic Habits"));
  report("Owner report derives handoffs, 4 timelines, top books and latest catalog from D1");

  // Exactly one special local-only test duration appears in the borrower form.
  // No DB CHECK migration: duration_days stays in 1..7 while the dev marker
  // stores two minutes and both staff checkout paths honor it.
  mustStatus(await reqAs(reader,"/api/loans","POST",{
    book_id:createdBook.id,duration_days:1,test_duration_minutes:2
  },{"X-Forwarded-For":"198.51.100.9"}),403,
    "public tunnel cannot request local 2-minute duration");
  mustStatus(await reqAs(reader,"/api/loans","POST",{
    book_id:createdBook.id,duration_days:2,test_duration_minutes:2
  }),400,"2-minute trial must not override a normal 2-day loan");
  mustStatus(await reqAs(reader,"/api/loans","POST",{
    book_id:createdBook.id,duration_days:1,test_duration_minutes:3
  }),400,"reject any extra nonapproved minute options");
  const shortLoan=mustStatus(await reqAs(reader,"/api/loans","POST",{
    book_id:createdBook.id,duration_days:1,test_duration_minutes:2
  }),201,"member submits one local-only 2-minute loan").json.id;
  assert.ok(Number.isInteger(shortLoan));
  const shortListed=mustStatus(await reqAs(reader,"/api/loans","GET"),200,
    "member sees local 2-minute marker on pending loan").json.data
    .find(item=>item.id===shortLoan);
  assert.equal(shortListed.duration_days,1,
    "database's public CHECK(1..7) duration remains unchanged");
  assert.equal(shortListed.test_duration_minutes,2);
  const shortReaderId=mustStatus(await reqAs(reader,"/api/auth/me","GET"),200,
    "test reader identity").json.user.id;
  const scannedShort=mustStatus(await reqAs(admin,
    "/api/members/"+shortReaderId+"/circulation","GET"),200,
    "staff scans local 2-minute request").json.data.find(item=>item.id===shortLoan);
  assert.equal(scannedShort.test_duration_minutes,2);
  const availableShort=mustStatus(await reqAs(admin,
    "/api/loans/"+shortLoan+"/issue-copies","GET"),200,
    "staff sees available copies for short loan").json.data;
  assert.ok(availableShort.length>0);
  const shortIssued=mustStatus(await reqAs(admin,
    "/api/loans/"+shortLoan+"/issue-by-member","POST",{
      member_id:shortReaderId,copy_code:availableShort[0].copy_code
    }),200,"staff actually hands the book to start 2-minute deadline").json;
  assert.equal(shortIssued.due_at-shortIssued.issued_at,2*60_000,
    "two-minute timer starts only at physical handoff, not member request");
  assert.equal(shortIssued.test_duration_minutes,2);
  const stillShort=mustStatus(await reqAs(reader,"/api/loans","GET"),200,
    "borrower's active loan keeps correct test label").json.data.find(item=>item.id===shortLoan);
  assert.equal(stillShort.test_duration_minutes,2);
  assert.equal(stillShort.due_at,shortIssued.due_at);
  assert.equal(mustStatus(await reqAs(reader,
    "/api/loans/"+shortLoan+"/fine-summary","GET"),200,
    "borrower has no fine before the 2-minute deadline").json.data.balance_idr,0);
  const afterTwoMinuteOverdue=mustStatus(await reqAs(admin,
    "/api/dev/loan-time","POST",{
      action:"simulate",loan_id:shortLoan,five_minutes_mode:"overdue_5_minutes"
    }),200,"fast-forward short-loan overdue in isolated Worker+D1").json;
  assert.equal(afterTwoMinuteOverdue.fine_idr,20_000);
  const shortFine=mustStatus(await reqAs(reader,
    "/api/loans/"+shortLoan+"/fine-summary","GET"),200,
    "trial overdue fee is Rp20k").json.data;
  assert.equal(shortFine.late_idr,20_000);
  assert.equal(shortFine.balance_idr,20_000);
  const shortQr=mustStatus(await reqAs(reader,
    "/api/loans/"+shortLoan+"/qris-preview","GET"),200,
    "20k QRIS experimental preview follows actual D1 test due date").json.data;
  assert.equal(shortQr.amount_idr,20_000);
  assert.ok(shortQr.qris_payload.includes("540520000"));
  assert.equal(shortQr.auto_settled,false);
  const shortReturned=mustStatus(await reqAs(admin,
    "/api/loans/"+shortLoan+"/return-by-member","POST",{
      member_id:shortReaderId,physically_received:true
    }),200,"real return flow freezes flat Rp20k local test fine").json;
  assert.equal(shortReturned.fine_idr,20_000);
  const finalShortBill=mustStatus(await reqAs(reader,
    "/api/loans/"+shortLoan+"/fine-summary","GET"),200,
    "returned test book still has 20k unpaid bill").json.data;
  assert.equal(finalShortBill.balance_idr,20_000);
  assert.equal(finalShortBill.status,"returned");
  report("Local 2-minute borrow -> staff handoff -> Rp20k D1 fine -> QRIS -> physical return");



  // One QR is permanently attached to the member account, not to a specific loan.
  const readerId=mustStatus(await reqAs(reader,"/api/auth/me","GET"),200,"reader profile").json.user.id;
  mustStatus(await reqAs(reader,"/api/members/"+readerId+"/circulation","GET"),403,
    "member QR cannot expose private circulation lookup to members");
  const memberLook=mustStatus(await reqAs(admin,"/api/members/"+readerId+"/circulation","GET"),200,
    "staff scans same member QR").json;
  assert.equal(memberLook.member.id,readerId);
  assert.equal(memberLook.member.email,"test-reader@example.invalid");
  mustStatus(await reqAs(owner,"/api/members/999999/circulation","GET"),404,"unknown member QR");
  report("One static member QR requires authenticated staff lookup, is not a login token");

  // Default is the real, user-supplied REXXAZ STORE GoPay QRIS from the
  // merchant's original screenshot, even on a freshly migrated local D1.
  const defaultSettings=mustStatus(await reqAs(reader,"/api/library-qris","GET"),200,
    "member sees a merchant QRIS before owner uploads anything").json;
  assert.equal(defaultSettings.configured,true);
  assert.equal(defaultSettings.using_default,true);
  assert.equal(defaultSettings.merchant_name,"Rexxaz Store");
  assert.equal(defaultSettings.experimental_amount_ready,true);
  assert.equal(defaultSettings.image_data_url,null,
    "default is generated from original QRIS payload as a crisp vector");
  assert.ok(!("static_qris_payload" in defaultSettings),
    "do not return merchant EMV data in API settings");
  const defaultPreview=mustStatus(await reqAs(owner,
    "/api/library-qris/experimental-preview","GET"),200,
    "Owner can preview 150k from default without an upload").json.data;
  assert.equal(defaultPreview.merchant_name,"Rexxaz Store");
  assert.equal(defaultPreview.amount_idr,150000);
  assert.ok(defaultPreview.qris_payload.includes("5406150000"));
  assert.equal(defaultPreview.auto_settled,false);
  // Owner merchant sandbox can test many amounts without changing real D1 bills.
  for (const amount of [50000,100000,120000,150000,200000,250000,300000]){
    const response=mustStatus(await reqAs(owner,
      "/api/library-qris/experimental-preview?amount_idr="+amount,"GET"),200,
      "Owner tests selectable QRIS amount "+amount).json.data;
    assert.equal(response.amount_idr,amount);
    assert.equal(response.merchant_name,"Rexxaz Store");
    assert.equal(response.auto_settled,false);
    const tag="54"+String(String(amount).length).padStart(2,"0")+amount;
    assert.ok(response.qris_payload.includes(tag),
      "generated QR must encode owner-selected sandbox amount "+amount);
    assert.ok(response.qris_payload.endsWith(qrisCrc(response.qris_payload.slice(0,-4))));
  }
  for(const bad of ["0","999","-1000","1.5","1e5","100000001","abc","050000",""]){
    mustStatus(await reqAs(owner,
      "/api/library-qris/experimental-preview?amount_idr="+encodeURIComponent(bad),"GET"),400,
      "reject invalid Owner sandbox amount "+bad);
  }
  mustStatus(await reqAs(owner,
    "/api/library-qris/experimental-preview?amount_idr=50000&amount_idr=250000","GET"),400,
    "reject conflicting Owner sandbox amounts");
  mustStatus(await reqAs(reader,
    "/api/library-qris/experimental-preview?amount_idr=50000","GET"),403,
    "non-Owner cannot generate arbitrary merchant QR previews");
  report("Owner can test 50k-300k or custom merchant QRIS amount without changing member bills");

  // All fixed QRIS category previews are available immediately to Admin and
  // Owner, including without clicking Generate in Owner settings.
  mustStatus(await reqAs(reader,"/api/library-qris/staff-presets","GET"),403,
    "regular members cannot fetch staff-wide QRIS tariff catalog");
  const readyOwner=mustStatus(await reqAs(owner,
    "/api/library-qris/staff-presets","GET"),200,
    "Owner accesses prefilled QRIS presets from real merchant").json;
  const readyAdmin=mustStatus(await reqAs(admin,
    "/api/library-qris/staff-presets","GET"),200,
    "Admin has same ready-to-display QRIS catalog as Owner").json;
  assert.equal(readyOwner.data.length,13);
  assert.deepEqual(readyAdmin.data,readyOwner.data);
  for(const [id,amount,kind] of [
    ["late-1-2",50000,"overdue"],["late-3-4",100000,"overdue"],
    ["late-5-6",150000,"overdue"],["late-7-8",200000,"overdue"],
    ["late-9plus",250000,"overdue"],
    ["damaged",150000,"incident"],["lost",150000,"incident"],
    ["damage-late-3-4",250000,"damage-overdue"],
    ["damage-late-9plus",400000,"damage-overdue"]
  ]){
    const item=readyAdmin.data.find(p=>p.id===id);
    assert.ok(item,"preset should exist "+id);
    assert.equal(item.category,kind);
    assert.equal(item.amount_idr,amount);
    assert.equal(item.merchant_name,"Rexxaz Store");
    assert.equal(item.experimental,true);
    assert.equal(item.auto_settled,false);
    assert.ok(item.qris_payload.includes("54"+
      String(String(amount).length).padStart(2,"0")+amount));
    assert.ok(item.qris_payload.endsWith(qrisCrc(item.qris_payload.slice(0,-4))));
  }
  assert.ok(!("loan_id" in readyAdmin.data[0]),
    "preset is not an invoice or specific user's payment order");
  report("Admin and Owner both have ready QRIS code options by overdue, damaged and lost category");

  report("Original owner QRIS available by default without seeding; Owner can replace it");

  // Experimental amount from the merchant's original QRIS is Owner-only setup
  // and can never be supplied as an arbitrary charge from the member's browser.
  mustStatus(await reqAs(reader,"/api/library-qris/experimental-preview","GET"),403,
    "member cannot access merchant Rp150,000 preview");
  mustStatus(await reqAs(reader,"/api/library-qris","PUT",{
    image_data_url:tinyPng,static_qris_payload:mockStaticQris
  }),403,"member cannot change merchant QRIS");
  mustStatus(await reqAs(owner,"/api/library-qris","PUT",{
    image_data_url:tinyPng,static_qris_payload:mockStaticQris.slice(0,-4)+"0000"
  }),400,"owner cannot import modified checksum QRIS");
  mustStatus(await reqAs(owner,"/api/library-qris","PUT",{
    image_data_url:tinyPng,static_qris_payload:mockStaticQris
  }),200,"owner installs validated static QRIS");
  const publicSettings=mustStatus(await reqAs(reader,"/api/library-qris","GET"),200,
    "member can see trusted merchant settings").json;
  assert.equal(publicSettings.experimental_amount_ready,true);
  assert.equal(publicSettings.merchant_name,"TEST MERCHANT");
  const replacedCatalog=mustStatus(await reqAs(admin,
    "/api/library-qris/staff-presets","GET"),200,
    "staff QRIS catalog must use newly uploaded Owner merchant").json;
  assert.equal(replacedCatalog.data.length,13);
  assert.ok(replacedCatalog.data.every(entry=>entry.merchant_name==="TEST MERCHANT"),
    "staff catalog must not keep codes of old merchant after an Owner replacement");
  assert.notEqual(replacedCatalog.data[0].qris_payload,readyAdmin.data[0].qris_payload,
    "replaced merchant changes QR payload of every preset");

  assert.equal(publicSettings.using_default,false,
    "Owner-uploaded merchant must override builtin REXXAZ STORE, including future QR previews");
  assert.ok(!("static_qris_payload" in publicSettings),
    "raw original QRIS payload should not be sent to frontend settings");
  const example=mustStatus(await reqAs(owner,"/api/library-qris/experimental-preview","GET"),200,
    "Owner views offline experimental Rp150,000 QRIS").json.data;
  assert.equal(example.amount_idr,150000);
  assert.equal(example.merchant_name,"TEST MERCHANT");
  const customized=mustStatus(await reqAs(owner,
    "/api/library-qris/experimental-preview?amount_idr=75000","GET"),200,
    "custom Owner QRIS remains source for customizable merchant preview").json.data;
  assert.equal(customized.amount_idr,75000);
  assert.equal(customized.merchant_name,"TEST MERCHANT");
  assert.ok(customized.qris_payload.includes("540575000"));
  assert.equal(example.experimental,true);
  assert.equal(example.auto_settled,false);
  assert.ok(example.qris_payload.includes("5406150000"));
  assert.ok(example.qris_payload.endsWith(qrisCrc(example.qris_payload.slice(0,-4))));
  report("QRIS source validates original checksum; Rp150,000 trial amount, preserved merchant and no auto settlement");

  // Staff defines exact original replacement price (no invented prices).
  mustStatus(await reqAs(owner,"/api/books/1","PATCH",{...metadata,replacement_price_idr:120000}),
    200,"set replacement price Rp120,000");
  const priced=mustStatus(await request("/api/books"),200,"book price in catalog").json.data.find(b=>b.id===1);
  assert.equal(priced.replacement_price_idr,120000);
  const cardLoan=mustStatus(await reqAs(reader,"/api/loans","POST",
    {book_id:1,duration_days:7}),201,"request loan with member QR").json.id;
  const available=mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/issue-copies","GET"),200,
    "staff gets actual physical copies").json.data;
  assert.ok(available.some(c=>c.copy_code===copy.copy_code));
  mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/issue-by-member","POST",
    {member_id:readerId,copy_code:copy.copy_code}),403,"ordinary member cannot issue a book");
  mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/issue-by-member","POST",
    {member_id:readerId+1,copy_code:copy.copy_code}),409,"cannot use another member card to issue");
  const issued=mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/issue-by-member","POST",
    {member_id:readerId,copy_code:copy.copy_code}),200,"one QR + selected copy issues book");
  assert.equal(issued.json.copy_code,copy.copy_code);
  assert.equal(mustStatus(await reqAs(reader,"/api/loans","GET"),200,
    "member history after handoff").json.data.find(l=>l.id===cardLoan).status,"active");
  report("Staff confirms one member QR then records real copy code without second book QR scan");

  // Owner/Admin can safely test 5 minutes without touching the PC clock.
  // The original D1 due date must be restored before the damage scenario.
  mustStatus(await request("/api/dev/loan-time"),401,
    "anonymous cannot use local time tester");
  mustStatus(await reqAs(reader,"/api/dev/loan-time","GET"),403,
    "readers cannot view staff time simulations");
  mustStatus(await reqAs(admin,"/api/dev/loan-time","GET",undefined,
    {"X-Forwarded-For":"203.0.113.45"}),403,
    "remote forwarded clients cannot access localhost-only simulator");
  const eligible=mustStatus(await reqAs(admin,"/api/dev/loan-time","GET"),200,
    "staff can view active loans for local testing").json;
  assert.equal(eligible.local_only,true);
  const loanBefore=eligible.data.find(row=>row.id===cardLoan);
  assert.ok(loanBefore&&loanBefore.editable);
  assert.equal(loanBefore.simulated,false);
  const originalDue=loanBefore.due_at;

  const fiveMinutes=mustStatus(await reqAs(admin,"/api/dev/loan-time","POST",{
    action:"simulate",loan_id:cardLoan,five_minutes_mode:"due_in_5_minutes"
  }),200,"local five-minute countdown is set by staff").json;
  assert.equal(fiveMinutes.simulated,true);
  assert.equal(fiveMinutes.fine_idr,0);
  assert.ok(fiveMinutes.due_at-Date.now()>295_000&&
    fiveMinutes.due_at-Date.now()<=300_000,
    "loan really expires about five minutes from now without changing wall clock");
  assert.equal(mustStatus(await reqAs(reader,
    "/api/loans/"+cardLoan+"/fine-summary","GET"),200,
    "member bill before 5-minute deadline").json.data.late_idr,0);

  const immediatelyLate=mustStatus(await reqAs(owner,"/api/dev/loan-time","POST",{
    action:"simulate",loan_id:cardLoan,five_minutes_mode:"overdue_5_minutes"
  }),200,"staff can make a loan 5 minutes overdue immediately").json;
  assert.equal(immediatelyLate.fine_idr,50_000);
  const quoteAfterFive=mustStatus(await reqAs(admin,
    "/api/loans/"+cardLoan+"/return-quote","GET"),200,
    "return uses real late fee calculation after five minutes").json.data;
  assert.equal(quoteAfterFive.normal_total_idr,50_000);
  assert.equal(quoteAfterFive.damage_total_idr,200_000);
  const memberFiveFine=mustStatus(await reqAs(reader,
    "/api/loans/"+cardLoan+"/fine-summary","GET"),200,
    "member sees live 50k late fee before return").json.data;
  assert.equal(memberFiveFine.balance_idr,50_000);
  const testFineQr=mustStatus(await reqAs(reader,
    "/api/loans/"+cardLoan+"/qris-preview","GET"),200,
    "user can view 50k QRIS amount derived from local overdue loan").json.data;
  assert.equal(testFineQr.amount_idr,50_000);
  assert.equal(testFineQr.auto_settled,false);

  for(const invalid of [
    {action:"simulate",loan_id:cardLoan,five_minutes_mode:"overwrite_production"},
    {action:"simulate",loan_id:cardLoan,days_late:-1},
    {action:"simulate",loan_id:cardLoan,days_late:0.5},
    {action:"simulate",loan_id:0,days_late:1}
  ]){
    mustStatus(await reqAs(admin,"/api/dev/loan-time","POST",invalid),400,
      "reject invalid or dangerous local time request");
  }
  mustStatus(await reqAs(admin,"/api/dev/loan-time","POST",{
    action:"restore",loan_id:cardLoan
  },{"X-Forwarded-For":"203.0.113.45"}),403,
  "remote caller cannot restore or mutate local time snapshots");
  const restored=mustStatus(await reqAs(admin,"/api/dev/loan-time","POST",{
    action:"restore",loan_id:cardLoan
  }),200,"return to original deadline before physical return").json;
  assert.equal(restored.due_at,originalDue);
  assert.equal(restored.simulated,false);
  assert.equal(restored.fine_idr,0);
  mustStatus(await reqAs(admin,"/api/dev/loan-time","POST",{
    action:"restore",loan_id:cardLoan
  }),409,"cannot restore same snapshot twice");
  assert.equal(mustStatus(await reqAs(reader,
    "/api/loans/"+cardLoan+"/fine-summary","GET"),200,
    "restored member bill").json.data.balance_idr,0);
  report("Local-only 5-minute deadline tester gives Rp50k fine/QRIS, staff-only, restorable before return");

  mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/return-quote","GET"),403,
    "members cannot access staff return condition quote");
  const quote=mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/return-quote","GET"),200,
    "staff receives all 3 return conditions from server").json.data;
  assert.equal(quote.normal_total_idr,0);
  assert.equal(quote.late_idr,0);
  assert.equal(quote.damage_flat_idr,150000);
  assert.equal(quote.damage_total_idr,150000);
  assert.equal(quote.loss_total_idr,150000);
  assert.equal(quote.damage_approval_required,true);
  assert.equal(quote.incident_exists,false);
  const ownerQuote=mustStatus(await reqAs(owner,"/api/loans/"+cardLoan+"/return-quote","GET"),200,
    "Owner can work as staff without damage approval delay").json.data;
  assert.equal(ownerQuote.damage_approval_required,false);
  report("Normal/Rusak/Hilang return choice quotes D1 amounts and preserves staff/Owner permissions");

  mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/damage-report","POST",
    {notes:"Buku sampul sobek berat",physically_received:true}),403,
    "member cannot self-assess damage");
  const damageRequest=mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/damage-report","POST",
    {notes:"Sampul sobek berat pada pemeriksaan fisik",physically_received:true}),201,
    "Admin submits physical damage report for Owner review").json;
  assert.ok(Number.isInteger(damageRequest.id));
  mustStatus(await reqAs(admin,"/api/dev/loan-time","POST",{
    action:"simulate",loan_id:cardLoan,five_minutes_mode:"overdue_5_minutes"
  }),409,"cannot change dates on an active loan with a pending damage incident");
  const pendingQuote=mustStatus(await reqAs(admin,
    "/api/loans/"+cardLoan+"/return-quote","GET"),200,
    "pending Owner review prevents a second return submission").json.data;
  assert.equal(pendingQuote.incident_exists,true);
  assert.equal(pendingQuote.approval_pending,true);
  mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/return-by-member","POST",
    {member_id:readerId,physically_received:true}),409,
    "damaged book pending Owner review cannot be returned normally");
  mustStatus(await reqAs(admin,"/api/loans/return","POST",{copy_code:copy.copy_code}),404,
    "QR return cannot bypass pending damage approval");
  assert.equal(mustStatus(await reqAs(reader,"/api/loans","GET"),200,
    "loan held during damage review").json.data.find(x=>x.id===cardLoan).status,"active");

  const beforeDamageBill=mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/fine-summary","GET"),200,
    "no damage charge before Owner approval").json.data;
  assert.equal(beforeDamageBill.damage_idr,0);
  mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/damage-report","POST",
    {notes:"Attempt to duplicate report",physically_received:true}),409,
    "one pending damage request per loan");
  mustStatus(await reqAs(admin,"/api/book-proposals/"+damageRequest.id+"/review","POST",
    {decision:"approved"}),403,"Admin cannot authorize their own damage charge");
  const damageApproved=mustStatus(await reqAs(owner,"/api/book-proposals/"+damageRequest.id+"/review","POST",
    {decision:"approved",note:"Kondisi fisik diperiksa"}),200,
    "Owner approval creates actual book damage charge").json;
  assert.match(damageApproved.message,/Kerusakan disetujui/);
  const damage=mustStatus(await reqAs(owner,"/api/damage-cases?scope=all","GET"),200,
    "damage ledger created only after Owner approval").json.data.find(x=>x.loan_id===cardLoan);
  assert.equal(damage.old_copy_code,copy.copy_code);
  assert.equal(damage.amount_idr,150000,"new damage fee is flat even when book replacement price differs");
  const bill=mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/fine-summary","GET"),200,
    "member damage fine breakdown").json.data;
  assert.equal(bill.damage_idr,150000);
  assert.equal(bill.late_idr,0);
  assert.equal(bill.balance_idr,150000);
  const autoQr=mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/qris-preview?amount=1","GET"),200,
    "member reads QRIS amount directly from 150k damaged-book bill").json.data;
  assert.equal(autoQr.amount_idr,150000,"QRIS amount is computed from fixed damage fee, not client input");
  assert.ok(autoQr.qris_payload.includes("5406150000"));
  mustStatus(await reqAs(other,"/api/loans/"+cardLoan+"/qris-preview","GET"),403,
    "another member cannot read borrower QRIS bill");
  report("QRIS amount preview ignores client input, derives exact existing book damage charge from D1");
  mustStatus(await reqAs(other,"/api/loans/"+cardLoan+"/fine-summary","GET"),403,
    "other member cannot read damage fine");
  mustStatus(await reqAs(owner,"/api/loans/"+cardLoan+"/damage-settle","POST",
    {confirmed:true}),409,"damage cannot settle before merchant payment is verified");
  report("Damage charges real stored price, separate from overdue fee, and cannot settle unpaid");

  const payment=mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/fine-claim","POST",
    {amount_idr:150000,reference:"TEST-QRIS-REF-150K"}),201,
    "member claims fixed 150k QRIS amount awaiting merchant check");
  assert.equal(payment.json.success,true);
  mustStatus(await reqAs(reader,"/api/loans/"+cardLoan+"/qris-preview","GET"),409,
    "do not create a second payment QR while claim awaits verification");
  const fineClaims=mustStatus(await reqAs(owner,"/api/fine-claims?scope=all","GET"),200,
    "staff payment reconciliation list").json.data;
  const claim=fineClaims.find(x=>x.loan_id===cardLoan);
  assert.ok(claim&&claim.claimed_idr===150000&&claim.status==="submitted");
  mustStatus(await reqAs(owner,"/api/fine-claims/"+claim.id+"/review","POST",
    {decision:"verified",note:"Test receipt ref matching",merchant_settlement_checked:false}),
    400,"claims cannot become paid without merchant check");
  mustStatus(await reqAs(owner,"/api/fine-claims/"+claim.id+"/review","POST",
    {decision:"verified",note:"Sandbox merchant settlement checked",merchant_settlement_checked:true}),
    200,"owner verifies simulated sandbox settlement");
  mustStatus(await reqAs(admin,"/api/loans/"+cardLoan+"/damage-settle","POST",
    {confirmed:true}),200,"staff retires damaged physical copy after verified payment");
  const caseRow=mustStatus(await reqAs(owner,"/api/damage-cases?scope=all","GET"),200,
    "physical damage case ledger").json.data.find(x=>x.loan_id===cardLoan);
  assert.equal(caseRow.status,"settled");
  const retired=mustStatus(await reqAs(owner,"/api/book-copies?scope=all","GET"),200,
    "retired original copy after damage").json.data.find(x=>x.copy_code===copy.copy_code);
  assert.ok(retired.retired_at>0);
  report("QRIS static payment claim needs manual verification; retired damaged copy stays out of stock");

  // Cash loss compensation: a reported lost copy creates a fixed 150k bill
  // that requires merchant verification. Neither role can invent available stock.
  const staffBook = createdBook.id;
  const stockAtLossStart = mustStatus(await request("/api/books"),200,
    "physical stock before lost-book incident").json.data.find(x=>x.id===staffBook).stock;
  const lossLoan = mustStatus(await reqAs(reader,"/api/loans","POST",
    {book_id:staffBook,duration_days:2}),201,"member borrows for cash loss test").json.id;
  const copiesForLoss = mustStatus(await reqAs(admin,
    "/api/loans/"+lossLoan+"/issue-copies","GET"),200,
    "find concrete copy to report lost").json.data;
  assert.ok(copiesForLoss.length>=2);
  const firstMissingCode = copiesForLoss[0].copy_code;
  mustStatus(await reqAs(owner,"/api/loans/"+lossLoan+"/issue-by-member","POST",
    {member_id:readerId,copy_code:firstMissingCode}),200,"Owner can handle physical loan like Admin");
  mustStatus(await reqAs(reader,"/api/loans/"+lossLoan+"/loss-report","POST",{}),403,
    "member cannot invent a lost-book charge");
  const beforeMissing = mustStatus(await reqAs(reader,
    "/api/loans/"+lossLoan+"/fine-summary","GET"),200,
    "bill before loss report").json.data;
  assert.equal(beforeMissing.loss_idr,0);
  const lossReport=mustStatus(await reqAs(admin,"/api/loans/"+lossLoan+"/loss-report",
    "POST",{notes:"Eksemplar dilaporkan hilang saat peminjaman"}),201,
    "Admin reports lost book and automatically generates charge").json;
  assert.equal(lossReport.compensation_idr,150000);
  mustStatus(await reqAs(admin,"/api/loans/"+lossLoan+"/loss-report","POST",{}),409,
    "lost charge is one-time only");
  const billLost=mustStatus(await reqAs(reader,
    "/api/loans/"+lossLoan+"/fine-summary","GET"),200,
    "member sees fixed 150k loss bill").json.data;
  assert.equal(billLost.loss_idr,150000);
  assert.equal(billLost.late_idr,0);
  assert.equal(billLost.balance_idr,150000);
  mustStatus(await reqAs(other,"/api/loans/"+lossLoan+"/fine-summary","GET"),403,
    "other members cannot read lost book charge");
  mustStatus(await reqAs(reader,"/api/loans/"+lossLoan+"/loss-settle","POST",
    {confirmed:true}),403,"members cannot settle lost books");
  mustStatus(await reqAs(owner,"/api/loans/"+lossLoan+"/loss-settle","POST",
    {confirmed:true}),409,"Owner cannot settle without verified merchant receipt");
  mustStatus(await reqAs(reader,"/api/loans/"+lossLoan+"/fine-claim","POST",
    {amount_idr:150000,reference:"TEST-LOSS-MERCHANT-150K"}),201,
    "borrower submits actual compensation claim");
  const cashClaim=mustStatus(await reqAs(admin,"/api/fine-claims?scope=all","GET"),
    200,"Admin can audit member payment claims").json.data.find(x=>x.loan_id===lossLoan);
  assert.equal(cashClaim.status,"submitted");
  mustStatus(await reqAs(admin,"/api/fine-claims/"+cashClaim.id+"/review","POST",
    {decision:"verified",note:"Tidak mengecek mutasi",merchant_settlement_checked:false}),400,
    "Admin cannot claim settlement without merchant evidence");
  mustStatus(await reqAs(admin,"/api/fine-claims/"+cashClaim.id+"/review","POST",
    {decision:"verified",note:"QRIS test settlement verified",merchant_settlement_checked:true}),200,
    "Admin verifies merchant reference");
  mustStatus(await reqAs(admin,"/api/loans/"+lossLoan+"/loss-settle","POST",
    {confirmed:true}),200,"Admin settles verified cash compensation");
  const afterPaid=mustStatus(await reqAs(owner,"/api/loss-cases?scope=all","GET"),
    200,"Owner monitors completed lost-book cash cases").json.data.find(x=>x.loan_id===lossLoan);
  assert.equal(afterPaid.compensation_idr,150000);
  assert.equal(afterPaid.compensation_status,"paid");
  assert.equal(afterPaid.replacement_copy_code,null,
    "compensation must never create an imaginary original book");
  const fineAfterPaid=mustStatus(await reqAs(reader,
    "/api/loans/"+lossLoan+"/fine-summary","GET"),200,
    "paid loss retains auditable 150k bill").json.data;
  assert.equal(fineAfterPaid.balance_idr,0);
  const stockAfterCash=mustStatus(await request("/api/books"),200,
    "no stock invented by compensation payment").json.data.find(x=>x.id===staffBook).stock;
  assert.equal(stockAfterCash,stockAtLossStart-1);
  mustStatus(await reqAs(owner,"/api/loans/"+lossLoan+"/loss-settle","POST",
    {confirmed:true}),409,"cannot settle cash loss twice");
  report("Owner/Admin can investigate loss; fixed 150k requires verified merchant claim and never restores missing stock");

  // Alternative loss resolution: original ISBN replacement waives the 150k fee
  // and adds a genuinely received new copy, never charges both.
  const originalLoan=mustStatus(await reqAs(reader,"/api/loans","POST",
    {book_id:staffBook,duration_days:3}),201,
    "member borrows another copy for replacement test").json.id;
  const replacementOptions=mustStatus(await reqAs(admin,
    "/api/loans/"+originalLoan+"/issue-copies","GET"),200,
    "physical book still exists after an earlier cash loss").json.data;
  const secondMissingCode=replacementOptions.find(c=>c.copy_code!==firstMissingCode).copy_code;
  mustStatus(await reqAs(admin,"/api/loans/"+originalLoan+"/issue-by-member","POST",
    {member_id:readerId,copy_code:secondMissingCode}),200,
    "Admin issues second physical copy");
  mustStatus(await reqAs(owner,"/api/loans/"+originalLoan+"/loss-report","POST",
    {notes:"Buku diganti dengan eksemplar asli dari toko tepercaya"}),201,
    "Owner can report another book lost");
  assert.equal(mustStatus(await reqAs(reader,"/api/loans/"+originalLoan+"/fine-summary",
    "GET"),200,"original replacement option starts with cash quote").json.data.loss_idr,150000);
  const newOriginal=mustStatus(await reqAs(owner,"/api/loans/"+originalLoan+
    "/accept-replacement","POST",{isbn:createdBook.isbn,store:"Gramedia",
    receipt_number:"OFFICIAL-ORIGINAL-0001",checked_original:true}),200,
    "Owner checks authentic original ISBN replacement").json;
  assert.ok(newOriginal.new_copy_code && newOriginal.new_copy_code!==secondMissingCode);
  const originalCase=mustStatus(await reqAs(admin,"/api/loss-cases?scope=all","GET"),
    200,"Admin monitors original replacement").json.data.find(x=>x.loan_id===originalLoan);
  assert.equal(originalCase.compensation_status,"waived");
  assert.equal(originalCase.replacement_copy_code,newOriginal.new_copy_code);
  const originalFine=mustStatus(await reqAs(reader,"/api/loans/"+originalLoan+"/fine-summary",
    "GET"),200,"original replacement waives cash bill").json.data;
  assert.equal(originalFine.loss_idr,0);
  assert.equal(originalFine.balance_idr,0);
  const stockAfterOriginal=mustStatus(await request("/api/books"),200,
    "inventory after actual original replacement").json.data.find(x=>x.id===staffBook).stock;
  assert.equal(stockAfterOriginal,stockAfterCash,
    "new original restores one copy relative to physical checkout, without restoring cash-lost copy");
  report("Owner and Admin share incident permissions: genuine original ISBN replacement waives flat compensation");

  r=mustStatus(await reqAs(owner,"/api/auth/logout","POST",{}),200,"owner logout");
  r=mustStatus(await reqAs(owner,"/api/auth/me","GET"),200,"session after logout");
  assert.equal(r.json?.user,null);
  report("Logout revokes session");


  // Anonymous password-reset responses must not identify which email exists.
  const resetKnown=mustStatus(await request("/api/auth/forgot-password",{method:"POST",body:{email:"test-reader@example.invalid"}}),200,"forgot known");
  const resetUnknown=mustStatus(await request("/api/auth/forgot-password",{method:"POST",body:{email:"notregistered@example.invalid"}}),200,"forgot unknown");
  assert.equal(resetKnown.json.message,resetUnknown.json.message);
  mustStatus(await request("/api/auth/reset-password",{method:"POST",body:{email:"test-reader@example.invalid",code:"000000",password:"NewPwdChange123"}}),400,"invalid reset code");
  // Account owners may see truthful rate/cooldown status for their own email.
  // Even logged-in users must not learn whether ANOTHER person's email exists.
  const selfReset=mustStatus(await reqAs(other,"/api/auth/forgot-password","POST",
    {email:"test-other@example.invalid"}),200,"authenticated self password recovery");
  assert.equal(selfReset.json.delivery,"local");
  const selfCooldown=mustStatus(await reqAs(other,"/api/auth/forgot-password","POST",
    {email:"test-other@example.invalid"}),200,"self recovery cooldown");
  assert.match(selfCooldown.json.message,/Tunggu 60 detik/i);
  const crossAccount=mustStatus(await reqAs(other,"/api/auth/forgot-password","POST",
    {email:"test-reader@example.invalid"}),200,"member cannot inspect another account's OTP delivery");
  assert.equal(crossAccount.json.message,resetKnown.json.message);
  report("Forgot-password enumeration mitigation, authenticated self recovery status, and invalid OTP rejection");

  // Cross-account notification access: only a member's own messages are returned.
  const readerNotices=mustStatus(await reqAs(reader,"/api/notifications","GET"),200,"reader notifications");
  const otherNotices=mustStatus(await reqAs(other,"/api/notifications","GET"),200,"other notifications");
  assert.ok(readerNotices.json.data.some(n=>n.loan_id===loanId));
  assert.ok(otherNotices.json.data.every(n=>n.loan_id!==loanId));
  const readerNotice=readerNotices.json.data.find(n=>n.loan_id===loanId);
  if(readerNotice){
    mustStatus(await reqAs(other,"/api/notifications/"+readerNotice.id+"/read","PATCH",{}),200,"other account notification attempted read");
    const unchanged=mustStatus(await reqAs(reader,"/api/notifications","GET"),200,"reader notification state");
    assert.equal(unchanged.json.data.find(n=>n.id===readerNotice.id).read_at,readerNotice.read_at);
  }
  report("Notifications filtered by session user; cross-account mark-read cannot affect other accounts");

  // Block untrusted executable image formats and disguised files.
  const svg=new FormData();
  svg.append("cover",new Blob(["<svg onload=alert(1)>"],{type:"image/svg+xml"}),"evil.svg");
  // Previous Owner cookie was revoked by the logout test. Reauthenticate first.
  const ownerAgain=cookie(mustStatus(await request("/api/auth/login",{
    method:"POST",body:{email:"test-owner@example.invalid",password:pwd}
  }),200,"Owner reauthentication for catalog security probes"));
  mustStatus(await reqAs(ownerAgain,"/api/books/1/cover","POST",svg),400,"SVG upload disallowed");
  const badPng=new FormData();
  badPng.append("cover",new Blob(["<script>alert(1)</script>"],{type:"image/png"}),"bad.png");
  mustStatus(await reqAs(ownerAgain,"/api/books/1/cover","POST",badPng),400,"fake PNG disallowed");
  report("Rejected SVG/script uploads and fake PNG content");

  // Invalid Google identity must not be trusted without configured Firebase verification.
  mustStatus(await request("/api/auth/firebase/google",{method:"POST",body:{idToken:"not-a-real-google-token-with-role-owner"}}),503,"unconfigured Google login");
  report("Google token path fails closed without configured project ID");

  // Database payloads in title and author are data, not executable SQL.
  const hostileTitle="<img src=x onerror=alert(1)>";
  const hostileAuthor="Author'); DROP TABLE users; --";
  const newBook=mustStatus(await reqAs(ownerAgain,"/api/books","POST",{
    title:hostileTitle,author:hostileAuthor,isbn:"9780306406157",category:"Fiksi",stock:1
  }),201,"book with SQLi/XSS-looking fields");
  const hostileCatalog=mustStatus(await request("/api/books"),200,"catalog after hostile book").json.data;
  assert.equal(hostileCatalog.find(b=>b.id===newBook.json.id)?.title,hostileTitle);
  assert.equal(hostileCatalog.find(b=>b.id===newBook.json.id)?.author,hostileAuthor);
  mustStatus(await reqAs(admin,"/api/owner/users","GET"),403,"owner table retained and admin restricted");
  report("Book create + public catalog preserve attacker-like input as data");

  // Seed local demo accounts only after earlier API tests: keep the existing test
  // fixtures untouched until all regular RBAC/security assertions have passed.
  const demoRows = [
    ["owner@example.com","user",1],
    ["admin@example.com","admin",1],
    ["rexxazstore@example.com","user",0],
  ];
  const demoValues = demoRows.map(([email,role,setup]) => {
    const salt = randomBytes(16).toString("hex");
    const hash = pbkdf2Sync(pwd,salt,210000,32,"sha256").toString("hex");
    return "(" + [sqlQuote(email.split("@")[0]),sqlQuote(email),sqlQuote(hash),sqlQuote(salt),sqlQuote(role),setup].join(",") + ")";
  }).join(",\n");
  const demoSql = "INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) VALUES\n"
    + demoValues + ";\n"
    + "UPDATE owner_accounts SET user_id=(SELECT id FROM users WHERE email='owner@example.com') WHERE slot=1;\n";
  const demoFile = join(tempDir,"demo-owners.sql");
  writeFileSync(demoFile,demoSql,{mode:0o600});
  wrangler(["d1","execute","lembarasmart-db","--local","--file",demoFile]);
  const demoOwner = cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"owner@example.com",password:pwd}}),200,"local seeded Owner login"));
  assert.equal(mustStatus(await reqAs(demoOwner,"/api/auth/me","GET"),200,"demo Owner me").json.setup_required,true);

  // A real localhost request through Vite/Cloudflare can carry loopback
  // forwarding headers. Their presence alone must not block the dummy login.
  const localProxyHeaders = {
    "X-Forwarded-For": "127.0.0.1",
    "X-Forwarded-Host": "127.0.0.1:8787",
    "X-Forwarded-Proto": "http",
  };
  const proxiedOwner = cookie(mustStatus(await request("/api/auth/login",{
    method:"POST",body:{email:"owner@example.com",password:pwd},
    headers:localProxyHeaders
  }),200,"local Vite proxy forwarded headers allow demo login"));
  assert.equal(mustStatus(await reqAs(proxiedOwner,"/api/auth/me","GET",undefined,localProxyHeaders),200,
    "local proxy session").json.user.role,"owner");
  for(const headers of [
    {"X-Forwarded-For":"127.0.0.1, 203.0.113.18"},
    {"X-Forwarded-Host":"public-test.ngrok-free.dev"},
    {"X-Original-Host":"public-test.ngrok-free.dev"},
    {"CF-Connecting-IP":"203.0.113.18"},
    {"Forwarded":"for=203.0.113.18;host=localhost:8787;proto=http"},
    {"X-Forwarded-Proto":"https"}
  ]){
    mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"owner@example.com",password:pwd},headers}),
      403,"external proxy metadata cannot log in with demo Owner");
    assert.equal(mustStatus(await reqAs(demoOwner,"/api/auth/me","GET",undefined,headers),200,
      "external proxy metadata hides demo session").json.user,null);
  }
  report("Local Vite forwarding allowed, external forwarding denied for dummy sign-in and sessions");

  mustStatus(await reqAs(demoOwner,"/api/owner/users","GET"),403,"demo Owner blocked before private account creation");
  mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"owner@example.com",password:pwd},headers:{"X-Forwarded-For":"203.0.113.1"}}),403,"deny demo login through forwarded tunnel");
  mustStatus(await reqAs(demoOwner,"/api/auth/me","GET",undefined,{"X-Forwarded-For":"203.0.113.1"}),200,"forwarded cookie masked").json.user === null || assert.fail("Forwarded demo session must be hidden");
  mustStatus(await reqAs(reader,"/api/account/setup/request","POST",{email:"personal-owner@example.invalid"}),409,"member cannot register Owner");
  const demoAdmin = cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"admin@example.com",password:pwd}}),200,"local demo Admin login"));
  assert.equal(mustStatus(await reqAs(demoAdmin,"/api/auth/me","GET"),200,"demo Admin must activate").json.setup_required,true);
  mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"rexxazstore@example.com",password:pwd},headers:{"X-Forwarded-For":"203.0.113.1"}}),403,"public tunnel cannot access demo User");
  report("Demo Owner/Admin/User local-only, Owner privileged actions disabled before enrollment");

  const pendingPreOwner=mustStatus(await reqAs(reader,"/api/loans","POST",{book_id:2,duration_days:3}),201,"pending before owner activation").json.id;
  const personalEmail = "personal-owner@example.invalid";
  mustStatus(await reqAs(demoOwner,"/api/account/setup/request","POST",{email:personalEmail},localProxyHeaders),200,"request new personal Owner OTP through Vite forwarded headers");
  let otpMatch;
  for(let n=0;n<30;n++){
    otpMatch=logs.match(/\[LEMBARASMART LOCAL\] OTP verifikasi email baru personal-owner@example\.invalid: ([0-9]{6})/);
    if(otpMatch)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(otpMatch,"Expected development-only OTP in local Worker logs");
  const activationPayload = {email:personalEmail,display_name:"My Private Owner",code:otpMatch[1],new_password:"MyPrivateOwner12345"};
  mustStatus(await reqAs(demoOwner,"/api/account/setup/confirm","POST",{...activationPayload,code:"999999"===otpMatch[1]?"000000":"999999"}),400,"invalid Owner OTP");
  mustStatus(await reqAs(demoOwner,"/api/account/setup/confirm","POST",activationPayload),200,"create separate private Owner");
  const personal = cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:personalEmail,password:activationPayload.new_password}}),200,"personal Owner login"));
  assert.equal(mustStatus(await reqAs(personal,"/api/auth/me","GET"),200,"private Owner role").json.user.role,"owner");
  mustStatus(await reqAs(personal,"/api/owner/users","GET"),200,"new Owner can manage users");
  const previousNotice=mustStatus(await reqAs(personal,"/api/notifications","GET"),200,"past pending request delivered").json.data.find(n=>n.loan_id===pendingPreOwner && n.kind==="staff-loan-request");
  assert.ok(previousNotice,"Previously pending request must reach the new Owner");
  report("Newly activated Owner receives outstanding pending requests");
  const ownerList = mustStatus(await reqAs(personal,"/api/owner/users","GET"),200,"both Owner accounts persist").json.data;
  assert.equal(ownerList.find(u=>u.email==="owner@example.com")?.role,"owner");
  assert.equal(ownerList.find(u=>u.email===personalEmail)?.role,"owner");
  assert.equal(ownerList.find(u=>u.email==="admin@example.com")?.role,"admin");
  assert.equal(ownerList.find(u=>u.email==="rexxazstore@example.com")?.role,"user");
  assert.equal(mustStatus(await reqAs(demoOwner,"/api/auth/me","GET"),200,"old demo session invalidated").json.user,null);
  const localDemoAgain = cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{email:"owner@example.com",password:pwd}}),200,"demo login still available locally"));
  mustStatus(await reqAs(localDemoAgain,"/api/account/setup/request","POST",{email:"another-owner@example.invalid"}),409,"prevent second private Owner");
  report("Logged-in local demo Owner creates a distinct Owner via OTP; demo accounts persist and second Owner is rejected");

  // Member profile self-service is session-scoped, role-safe and CSRF protected.
  mustStatus(await request("/api/account/profile"),401,"anonymous profile cannot be read");
  mustStatus(await request("/api/account/profile",{method:"PATCH",body:{display_name:"intruder"}}),401,"anonymous profile cannot be edited");
  r=mustStatus(await reqAs(other,"/api/account/profile","GET"),200,"reader profile API");
  assert.equal(r.json.user.email,"test-other@example.invalid");
  assert.equal(r.json.has_password,true);
  assert.equal(r.json.google_linked,false);
  mustStatus(await reqAs(other,"/api/account/profile","PATCH",{display_name:"x"}),400,"reject 1-char name");
  mustStatus(await reqAs(other,"/api/account/profile","PATCH",{display_name:"Edited Test Reader",role:"owner",email:"fake@example.invalid"}),200,"update own name only");
  r=mustStatus(await reqAs(other,"/api/auth/me","GET"),200,"name shows after profile update");
  assert.equal(r.json.user.display_name,"Edited Test Reader");
  assert.equal(r.json.user.role,"user","Member cannot promote own role");
  assert.equal(r.json.user.email,"test-other@example.invalid","Member cannot change own email");
  report("Profile name edit is authenticated, validated, self-only, and cannot change role or email");

  const newPassword="NewTestPwdForReader2026";
  mustStatus(await reqAs(other,"/api/account/password","POST",{
    current_password:"incorrect",new_password:newPassword
  }),401,"wrong current password blocked");
  mustStatus(await reqAs(other,"/api/account/password","POST",{
    current_password:pwd,new_password:pwd
  }),400,"same password blocked");
  r=mustStatus(await reqAs(other,"/api/account/password","POST",{
    current_password:pwd,new_password:newPassword
  }),200,"current password authorizes change");
  assert.equal(r.headers.get("set-cookie")?.includes("Max-Age=0"),true);
  assert.equal(mustStatus(await reqAs(other,"/api/auth/me","GET"),200,"old session revoked").json.user,null);
  mustStatus(await request("/api/auth/login",{method:"POST",body:{
    email:"test-other@example.invalid",password:pwd
  }}),401,"old password no longer valid");
  const updatedSession=cookie(mustStatus(await request("/api/auth/login",{method:"POST",body:{
    email:"test-other@example.invalid",password:newPassword
  }}),200,"new password works"));
  assert.equal(mustStatus(await reqAs(updatedSession,"/api/auth/me","GET"),200,"updated user session").json.user.display_name,"Edited Test Reader");
  report("Password change verifies old password and revokes prior session; new password works");

  // Owner promotion is a privileged server operation, never a client-side role switch.
  const newOwnerId=ownerList.find(u=>u.email==="test-reader@example.invalid")?.id;
  assert.ok(newOwnerId,"Expected a registered member for Owner promotion");
  const ownerGrantPath="/api/owner/users/"+newOwnerId+"/promote-owner";
  mustStatus(await request(ownerGrantPath,{method:"POST",body:{password:activationPayload.new_password}}),
    401,"anonymous cannot grant Owner");
  mustStatus(await reqAs(admin,ownerGrantPath,"POST",{password:pwd}),403,
    "Admin cannot grant Owner");
  mustStatus(await reqAs(personal,ownerGrantPath,"POST",{password:"NotTheOwnerPassword123"}),403,
    "Owner cannot grant with wrong confirmation password");
  mustStatus(await reqAs(personal,ownerGrantPath,"POST",{password:activationPayload.new_password},
    {"Origin":"https://attacker.example"}),403,"cross-origin Owner grant denied");
  mustStatus(await reqAs(personal,ownerGrantPath,"POST",{password:activationPayload.new_password}),200,
    "verified Owner grants existing member Owner privileges");
  assert.equal(mustStatus(await reqAs(reader,"/api/auth/me","GET"),200,
    "elevated member previous cookie invalidated").json.user,null);
  const promotedOwner=cookie(mustStatus(await request("/api/auth/login",{
    method:"POST",body:{email:"test-reader@example.invalid",password:pwd}
  }),200,"promoted member reauthenticates"));
  assert.equal(mustStatus(await reqAs(promotedOwner,"/api/auth/me","GET"),200,
    "new Owner has server-derived Owner role").json.user.role,"owner");
  mustStatus(await reqAs(personal,ownerGrantPath,"POST",{password:activationPayload.new_password}),409,
    "duplicate Owner grants are rejected");
  report("Owner promotion: password re-check, CSRF/RBAC protection, D1 role change and revoked sessions");

  console.log("\nSUCCESS: " + passed + " security/API test groups passed.");
}
try {await main();}
catch(err){console.error("\nSECURITY API TEST FAILED: " + (err?.stack || err));console.error("\nWorker logs (tail):\n" + logs.slice(-5000));process.exitCode=1;}
finally {
 if(server){
  try {if(server.pid && process.platform!=="win32")process.kill(-server.pid,"SIGTERM");else server.kill("SIGTERM");} catch {}
  server.stdout?.destroy();server.stderr?.destroy();
  await new Promise(resolve=>{if(server.exitCode!==null)return resolve();server.once("exit",resolve);setTimeout(resolve,1200);});
 }
 if(createdLocalSecret)rmSync(".dev.vars",{force:true});
 rmSync(tempDir,{recursive:true,force:true});
}
