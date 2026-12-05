/**
 * Isolated LOCAL-only integration test: email/password login requires
 * a one-time OTP before an HTTP-only cookie can be issued.
 * No provider, public address or production D1 is ever used.
 */
import assert from "node:assert/strict";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const host = "http://127.0.0.1:8788";
const email = "otp-stage-security@example.invalid";
const password = "LocalTestOtpPass2026";
const tempDir = mkdtempSync(join(tmpdir(), "lembarasmart-login-otp-"));
let server;
let logs = "";
let createdVars = false;
const sqlQuote = v => "'" + String(v).replaceAll("'", "''") + "'";
const wrangler = args => {
  const result = spawnSync("npx", ["--no-install","wrangler",...args], {encoding:"utf8",timeout:90000});
  if(result.status !== 0) throw Error("Wrangler failed: "+args.join(" ")+"\n"+result.stderr+"\n"+result.stdout);
};
const req = async (path, body, headers={}) => {
  const response=await fetch(host+path,{
    method:body === undefined ? "GET" : "POST",
    headers:{...headers,...(body===undefined?{}:{"Content-Type":"application/json","Origin":host})},
    body:body===undefined?undefined:JSON.stringify(body),
    signal:AbortSignal.timeout(15000)
  });
  return {status:response.status,headers:response.headers,body:await response.json()};
};
const ready = async () => {
  for(let i=0;i<90;i++){
    if(server.exitCode!==null)throw Error("Dev server died: "+logs.slice(-3500));
    try{const r=await req("/api/health");if(r.status===200)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  throw Error("Server not ready: "+logs.slice(-3500));
};
const getCode = async () => {
  for(let i=0;i<50;i++){
    const match=logs.match(/\[LEMBARASMART LOCAL\] OTP masuk untuk otp-stage-security@example\.invalid: (\d{6})/);
    if(match)return match[1];
    await new Promise(resolve=>setTimeout(resolve,180));
  }
  throw Error("Missing local-only OTP in Worker logs: "+logs.slice(-2500));
};
try {
  // Refuse to overwrite any human-owned secrets.
  writeFileSync(".dev.vars",
    "PASSWORD_RESET_SECRET="+randomBytes(40).toString("hex")+"\nLOGIN_EMAIL_OTP_ENABLED=true\n",
    {flag:"wx",mode:0o600});
  createdVars = true;
  wrangler(["d1","migrations","apply","lembarasmart-db","--local"]);
  const salt=randomBytes(16).toString("hex");
  const hash=pbkdf2Sync(password,salt,210000,32,"sha256").toString("hex");
  const sql="INSERT OR IGNORE INTO users(display_name,email,password_hash,password_salt,role) VALUES ("+
    [sqlQuote("OTP integration test"),sqlQuote(email),sqlQuote(hash),sqlQuote(salt),sqlQuote("user")].join(",")+");\n" +
    "INSERT OR IGNORE INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) VALUES ("+
    [sqlQuote("TEST / Anggota A"),sqlQuote("ls-test-a@demo.invalid"),sqlQuote(hash),sqlQuote(salt),sqlQuote("user"),"0"].join(",")+");";
  const seedFile=join(tempDir,"otp-user.sql");
  writeFileSync(seedFile,sql,{mode:0o600});
  wrangler(["d1","execute","lembarasmart-db","--local","--file",seedFile]);

  server=spawn("./node_modules/.bin/wrangler",
    ["dev","--local","--ip","127.0.0.1","--port","8788"],
    {stdio:["ignore","pipe","pipe"],detached:true,env:{...process.env,WRANGLER_SEND_METRICS:"false"}});
  server.stdout.on("data",c=>{logs=(logs+c.toString()).slice(-16000);});
  server.stderr.on("data",c=>{logs=(logs+c.toString()).slice(-16000);});
  await ready();

  // Purpose-built .invalid testcase users must be able to sign in on localhost
  // without an unreachable email OTP, but must be denied through public tunnels.
  const fixture=await req("/api/auth/login",{email:"ls-test-a@demo.invalid",password});
  assert.equal(fixture.status,200);
  assert.equal(fixture.body.pending_otp,undefined,"TEST fixtures skip unreachable OTP");
  assert.match(fixture.headers.get("set-cookie")||"",/HttpOnly/);
  const tunneled=await req("/api/auth/login",{
    email:"ls-test-a@demo.invalid",password
  },{"X-Forwarded-For":"198.51.100.19"});
  assert.equal(tunneled.status,403,"TEST fixtures are local-only even if proxy headers exist");
  const fixtureCookie=(fixture.headers.get("set-cookie")||"").split(";")[0];
  const masked=await req("/api/auth/me",undefined,{
    Cookie:fixtureCookie,"X-Forwarded-For":"198.51.100.19"
  });
  assert.equal(masked.body.user,null,"TEST cookies never authenticate through remote tunnel");

  const invalid=await req("/api/auth/login",{email,password:"invalid password"});
  assert.equal(invalid.status,401);
  assert.equal(invalid.headers.get("set-cookie"),null);

  const pending=await req("/api/auth/login",{email,password});
  assert.equal(pending.status,200);
  assert.equal(pending.body.pending_otp,true);
  assert.equal(pending.body.delivery,"local");
  assert.equal(pending.headers.get("set-cookie"),null,"Do not issue session at password-only stage");
  const anonymous=await req("/api/auth/me");
  assert.equal(anonymous.body.user,null,"Do not treat password-only stage as logged in");
  const code=await getCode();

  const bad=await req("/api/auth/login/verify-otp",{email,code:"999999"===code?"000000":"999999"});
  assert.equal(bad.status,400);
  assert.equal(bad.headers.get("set-cookie"),null);

  const good=await req("/api/auth/login/verify-otp",{email,code});
  assert.equal(good.status,200);
  assert.equal(good.body.user.email,email);
  assert.match(good.headers.get("set-cookie")||"",/HttpOnly/);
  assert.match(good.headers.get("set-cookie")||"",/SameSite=Strict/);

  const replay=await req("/api/auth/login/verify-otp",{email,code});
  assert.equal(replay.status,400,"OTP cannot be reused");

  const cookie=(good.headers.get("set-cookie")||"").split(";")[0];
  const authenticated=await req("/api/auth/me",undefined,{Cookie:cookie});
  assert.equal(authenticated.body.user.email,email);
  console.log("PASS: Optional email login OTP issued locally; password-only no cookie; bad code denied; valid code one-time; secure session.");
} finally {
  if(server?.pid){
    try{process.kill(-server.pid,"SIGTERM");}catch{try{server.kill("SIGTERM");}catch{}}
  }
  if(createdVars){try{unlinkSync(".dev.vars");}catch{}}
  rmSync(tempDir,{recursive:true,force:true});
}
