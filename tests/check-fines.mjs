import assert from "node:assert/strict";
import {build} from "esbuild";
import {rmSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {join} from "node:path";

const outfile=join(process.cwd(),".fine-policy-smoke.mjs");
try {
  await build({entryPoints:["worker/library-payments.ts"],bundle:true,platform:"node",
    format:"esm",outfile,logLevel:"silent"});
  const {calculateLateFine,LATE_FINE_CAP,LATE_FINE_PER_2_DAYS}=await import(pathToFileURL(outfile).href);
  const due=Date.UTC(2026,11,10);
  const DAY=86400000;
  assert.equal(LATE_FINE_PER_2_DAYS,50000);
  assert.equal(LATE_FINE_CAP,250000);
  for(const [lateDays,expected] of [
    [-1,0],[0,0],[1,50000],[2,50000],
    [3,100000],[4,100000],[5,150000],[6,150000],
    [7,200000],[8,200000],[9,250000],[99,250000]
  ]) {
    assert.equal(calculateLateFine(due,due+lateDays*DAY),expected,
      "Late days "+lateDays);
  }
  assert.equal(calculateLateFine(due,due+1),50000,"first overdue block");
  assert.equal(calculateLateFine(due,due+2*DAY+1),100000,"new block begins after 48 h");
  assert.equal(calculateLateFine(null,due+100*DAY),0,"no due date");
  console.log("PASS: overdue Rp50,000 per two-day block, cap Rp250,000, not per day");
} finally {rmSync(outfile,{force:true});}
