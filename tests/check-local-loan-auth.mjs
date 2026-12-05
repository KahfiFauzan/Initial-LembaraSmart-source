import {strict as assert} from "node:assert";
import {build} from "esbuild";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const tmp=mkdtempSync(join(tmpdir(),"ls-test-account-"));
try{
  const out=join(tmp,"local-access.mjs");
  await build({entryPoints:["worker/local-access.ts"],bundle:true,platform:"node",
    format:"esm",outfile:out,logLevel:"silent"});
  const {isDemoEmail,isDirectLocalRequest}=await import(pathToFileURL(out).href);
  for(const email of ["owner@example.com","admin@example.com","rexxazstore@example.com",
    "ls-test-admin@demo.invalid",...["a","b","c","d","e","f"].map(v=>"ls-test-"+v+"@demo.invalid")]){
    assert.equal(isDemoEmail(email),true,email);
    assert.equal(isDemoEmail(email.toUpperCase()),true,"case-insensitive "+email);
  }
  for(const email of ["test-reader@example.invalid","otp-stage-security@example.invalid",
    "someone@demo.invalid","ls-test-z@demo.invalid","ls-test-test-admin@demo.invalid",
    "ls-test-a@another.invalid","ls-test-a@demo.invalid.attacker.com"]){
    assert.equal(isDemoEmail(email),false,email);
  }
  const url=new URL("http://localhost:5173/api/auth/login");
  assert.equal(isDirectLocalRequest(new Request(url),url),true);
  assert.equal(isDirectLocalRequest(new Request(url,{headers:{"X-Forwarded-For":"198.51.100.3"}}),url),false);
  assert.equal(isDirectLocalRequest(new Request(url,{headers:{"X-Forwarded-Host":"evil.example"}}),url),false);
  console.log("PASS: seven special testcase logins are local-only, while real emails still require OTP.");
}finally{rmSync(tmp,{recursive:true,force:true});}
