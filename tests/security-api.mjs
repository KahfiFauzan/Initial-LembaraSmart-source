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
  console.log("Seeding test-only accounts...");
  seed();
  console.log("Launching local Worker server...");
  server=spawn("./node_modules/.bin/wrangler",["dev","--local","--ip","127.0.0.1","--port","8787"],{stdio:["ignore","pipe","pipe"],detached:true,env:{...process.env,WRANGLER_SEND_METRICS:"false"}});
  server.stdout.on("data",c=>{logs+=c.toString();logs=logs.slice(-16000);});
  server.stderr.on("data",c=>{logs+=c.toString();logs=logs.slice(-16000);});
  await waitReady();
  console.log("Local Worker ready. Running HTTP probes...");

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
  mustStatus(await reqAs(admin,"/api/owner/users","GET"),403,"admin forbidden owner route");
  mustStatus(await reqAs(owner,"/api/owner/users","GET"),200,"owner users");
  mustStatus(await reqAs(admin,"/api/racks","GET"),200,"staff racks");
  report("Role-based access controls: ordinary user, admin, owner");

  const editedSummary="An original <script>alert(1)</script> synopsis, treated as text";
  const metadata={...originalBook,synopsis:editedSummary,page_count:321};
  mustStatus(await reqAs(admin,"/api/books/1","PATCH",metadata),200,"admin updates book detail metadata");
  const details=mustStatus(await request("/api/books"),200,"catalog book details").json.data.find(b=>b.id===1);
  assert.equal(details.synopsis,editedSummary);
  assert.equal(details.page_count,321);
  mustStatus(await reqAs(admin,"/api/books/1","PATCH",{...metadata,page_count:0}),400,"invalid zero page count");
  mustStatus(await reqAs(admin,"/api/books/1","PATCH",{...metadata,synopsis:"x".repeat(3001)}),400,"overlong synopsis");
  report("Book details metadata: admin PATCH, catalog GET, and validation");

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

  // Full inventory incident lifecycle: a physical LSB is never recycled.
  const b2=mustStatus(await request("/api/books"),200,"catalog before inventory report")
    .json.data.find(b=>b.id===2);
  const c2=mustStatus(await reqAs(owner,"/api/book-copies?book_id=2","GET"),200,
    "select incident test copy").json.data.find(c=>!c.retired_at&&!c.borrowed);
  assert.ok(c2?.copy_code,"Expected free book2 copy");
  const b2Stock=b2.stock;
  mustStatus(await reqAs(reader,"/api/inventory/incidents","POST",{
    copy_code:c2.copy_code,kind:"lost",note:"User tries reporting another physical copy"
  }),403,"reader cannot report a different member's copy");
  r=mustStatus(await reqAs(owner,"/api/inventory/incidents","POST",{
    copy_code:c2.copy_code,kind:"lost",note:"Copy missing from shelf during end-of-day inventory count"
  }),201,"staff report lost physical copy");
  const incidentId=r.json.id;
  assert.ok(Number.isInteger(incidentId));
  mustStatus(await reqAs(admin,"/api/inventory/incidents","POST",{
    copy_code:c2.copy_code,kind:"damaged",note:"Attempting duplicate open incident"
  }),409,"one open incident per physical copy");
  mustStatus(await reqAs(reader,"/api/inventory/incidents","GET"),200,
    "member can inspect own incident history").json.data.every(i=>i.id!==incidentId)
    || assert.fail("Other inventory reports must not leak to members");
  mustStatus(await reqAs(reader,"/api/inventory/incidents/"+incidentId+"/confirm","POST",{note:"bad"}),403,
    "member cannot approve inventory loss");
  mustStatus(await reqAs(admin,"/api/inventory/incidents/"+incidentId+"/confirm","POST",{
    note:"Inventory count confirmed loss; old copy label revoked"
  }),200,"admin verifies lost book");
  assert.equal(mustStatus(await request("/api/books"),200,"stock after lost book")
    .json.data.find(b=>b.id===2).stock,b2Stock-1);
  const oldAfterLoss=mustStatus(await reqAs(owner,"/api/book-copies?book_id=2","GET"),200,
    "retired original code persists").json.data.find(c=>c.id===c2.id);
  assert.equal(oldAfterLoss.condition_state,"lost");
  assert.ok(oldAfterLoss.retired_at>0);
  mustStatus(await reqAs(admin,"/api/inventory/incidents/"+incidentId+"/replace","POST",{
    isbn:"9780000000001",note:"Try to replace using the wrong ISBN"
  }),403,"Admin cannot override ISBN edition");
  mustStatus(await reqAs(owner,"/api/inventory/incidents/"+incidentId+"/replace","POST",{
    isbn:"9780000000001",override_reason:"short"
  }),400,"Owner needs documented alternative edition justification");
  r=mustStatus(await reqAs(owner,"/api/inventory/incidents/"+incidentId+"/replace","POST",{
    isbn:b2.isbn,note:"Brand-new matching edition was physically received"
  }),200,"staff records new physical copy with correct ISBN");
  const newLsb=r.json.copy_code;
  assert.match(newLsb,/^LSB-\d{6}-\d{4,5}$/);
  assert.notEqual(newLsb,c2.copy_code,"Replacement must have NEW LSB");
  const allBook2=mustStatus(await reqAs(admin,"/api/book-copies?book_id=2","GET"),200,
    "verify old/new labels").json.data;
  assert.ok(allBook2.find(c=>c.copy_code===newLsb&&!c.retired_at),"new active code");
  assert.ok(allBook2.find(c=>c.copy_code===c2.copy_code&&c.retired_at),"old code retained but revoked");
  assert.equal(mustStatus(await request("/api/books"),200,"stock restored on replacement")
    .json.data.find(b=>b.id===2).stock,b2Stock);
  const audit=mustStatus(await reqAs(owner,"/api/inventory/incidents","GET"),200,
    "incident audit history").json.data.find(i=>i.id===incidentId);
  assert.equal(audit.status,"replaced");
  assert.equal(audit.replacement_copy_code,newLsb);
  report("Staff loss reports, limited visibility, ISBN checks, new LSB, history & restored stock");

  // Borrower-owned lost/damaged reporting must close a real active loan while
  // retaining its history, never crediting back an absent physical book.
  const c3=mustStatus(await reqAs(owner,"/api/book-copies?book_id=3","GET"),200,
    "book copy for borrower incident").json.data.find(c=>!c.retired_at&&!c.borrowed);
  assert.ok(c3?.copy_code,"Expected book3 active label");
  const b3Stock=mustStatus(await request("/api/books"),200,"stock before damaged loan")
    .json.data.find(b=>b.id===3).stock;
  const otherLoan=mustStatus(await reqAs(other,"/api/loans","POST",{
    book_id:3,duration_days:4
  }),201,"other borrower requests sample book").json.id;
  mustStatus(await reqAs(owner,"/api/loans/"+otherLoan+"/approve","POST",{}),200,"staff ACC test loan");
  mustStatus(await reqAs(owner,"/api/loans/"+otherLoan+"/checkout","POST",{
    copy_code:c3.copy_code
  }),200,"hand out physical sample copy");
  assert.equal(mustStatus(await request("/api/books"),200,"stock after handoff")
    .json.data.find(b=>b.id===3).stock,b3Stock-1);
  mustStatus(await reqAs(reader,"/api/inventory/incidents","POST",{
    copy_code:c3.copy_code,kind:"damaged",note:"Different borrower attempts report"
  }),403,"other member cannot report damaged active loan");
  const otherIncident=mustStatus(await reqAs(other,"/api/inventory/incidents","POST",{
    copy_code:c3.copy_code,kind:"damaged",note:"Book was damaged when dropped into water"
  }),201,"borrower reports own damaged book").json.id;
  const visible=mustStatus(await reqAs(other,"/api/inventory/incidents","GET"),200,
    "member can see own damage report").json.data.find(i=>i.id===otherIncident);
  assert.equal(visible.status,"pending");
  mustStatus(await reqAs(owner,"/api/inventory/incidents/"+otherIncident+"/confirm","POST",{
    note:"Checked book; binding and pages cannot be repaired"
  }),200,"staff closes actively loaned damaged copy");
  const closed=mustStatus(await reqAs(other,"/api/loans","GET"),200,
    "borrower sees incident closure").json.data.find(l=>l.id===otherLoan);
  assert.equal(closed.status,"returned");
  assert.equal(closed.incident_closed_kind,"damaged");
  assert.equal(mustStatus(await request("/api/books"),200,"stock not inflated by lost/damaged loan")
    .json.data.find(b=>b.id===3).stock,b3Stock-1);
  report("Borrower own damage report, staff confirmation, historical loan closure without phantom stock");

  r=mustStatus(await reqAs(owner,"/api/auth/logout","POST",{}),200,"owner logout");
  r=mustStatus(await reqAs(owner,"/api/auth/me","GET"),200,"session after logout");
  assert.equal(r.json?.user,null);
  report("Logout revokes session");


  // Anonymous password-reset responses must not identify which email exists.
  const resetKnown=mustStatus(await request("/api/auth/forgot-password",{method:"POST",body:{email:"test-reader@example.invalid"}}),200,"forgot known");
  const resetUnknown=mustStatus(await request("/api/auth/forgot-password",{method:"POST",body:{email:"notregistered@example.invalid"}}),200,"forgot unknown");
  assert.equal(resetKnown.json.message,resetUnknown.json.message);
  mustStatus(await request("/api/auth/reset-password",{method:"POST",body:{email:"test-reader@example.invalid",code:"000000",password:"NewPwdChange123"}}),400,"invalid reset code");
  report("Forgot-password enumeration mitigation and invalid OTP rejection");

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
  mustStatus(await reqAs(admin,"/api/books/1/cover","POST",svg),400,"SVG upload disallowed");
  const badPng=new FormData();
  badPng.append("cover",new Blob(["<script>alert(1)</script>"],{type:"image/png"}),"bad.png");
  mustStatus(await reqAs(admin,"/api/books/1/cover","POST",badPng),400,"fake PNG disallowed");
  report("Rejected SVG/script uploads and fake PNG content");

  // Invalid Google identity must not be trusted without configured Firebase verification.
  mustStatus(await request("/api/auth/firebase/google",{method:"POST",body:{idToken:"not-a-real-google-token-with-role-owner"}}),503,"unconfigured Google login");
  report("Google token path fails closed without configured project ID");

  // Database payloads in title and author are data, not executable SQL.
  const hostileTitle="<img src=x onerror=alert(1)>";
  const hostileAuthor="Author'); DROP TABLE users; --";
  const newBook=mustStatus(await reqAs(admin,"/api/books","POST",{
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
