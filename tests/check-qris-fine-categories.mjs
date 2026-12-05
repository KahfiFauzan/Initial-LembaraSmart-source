/**
 * Verify Owner QRIS fee-category presets against actual circulation tariffs.
 * All generated QR examples are LOCAL fixtures; no QRIS payment is made.
 */
import assert from "node:assert/strict";
import {build} from "esbuild";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const dir=mkdtempSync(join(tmpdir(),"ls-qris-fee-groups-"));
try {
  const builds=[
    ["src/features/Pembayaran/qrisFineCategories.ts","groups.mjs"],
    ["worker/library-payments.ts","bill.mjs"],
    ["worker/member-circulation.ts","circulation.mjs"],
    ["worker/qris-amount-preview.ts","qris.mjs"],
    ["src/shared/defaultMerchantQris.ts","merchant.mjs"]
  ];
  for(const [entry,filename] of builds)
    await build({entryPoints:[entry],bundle:true,platform:"node",
      format:"esm",outfile:join(dir,filename),logLevel:"silent"});

  const {QRIS_FINE_GROUPS,QRIS_FINE_PRESETS,qrisFinePresetsFor}=await import(
    pathToFileURL(join(dir,"groups.mjs")).href);
  const {calculateLateFine}=await import(pathToFileURL(join(dir,"bill.mjs")).href);
  const {DAMAGED_BOOK_FLAT_IDR}=await import(pathToFileURL(join(dir,"circulation.mjs")).href);
  const {previewQrisWithAmount}=await import(pathToFileURL(join(dir,"qris.mjs")).href);
  const {DEFAULT_MERCHANT_QRIS}=await import(pathToFileURL(join(dir,"merchant.mjs")).href);

  assert.deepEqual(QRIS_FINE_GROUPS.map(group=>group.id),
    ["overdue","incident","damage-overdue","custom"]);
  assert.equal(new Set(QRIS_FINE_PRESETS.map(p=>p.id)).size,QRIS_FINE_PRESETS.length);
  assert.equal(QRIS_FINE_PRESETS.length,13);
  assert.equal(QRIS_FINE_PRESETS.find(p=>p.id==="local-2-minute")?.amountIdr,20_000);
  assert.equal(qrisFinePresetsFor("custom").length,0);
  assert.equal(DAMAGED_BOOK_FLAT_IDR,150000);

  const due=Date.UTC(2026,11,1,0,0,0);
  const tiers=[
    ["1-2",1,50000],["3-4",3,100000],["5-6",5,150000],
    ["7-8",7,200000],["9plus",9,250000]
  ];
  for(const [id,days,expected] of tiers){
    const late=calculateLateFine(due,due+days*86400000);
    assert.equal(late,expected,"late fine for "+days+" days");
    const preset=QRIS_FINE_PRESETS.find(option=>option.id==="late-"+id);
    const combined=QRIS_FINE_PRESETS.find(option=>option.id==="damage-late-"+id);
    assert.ok(preset&&combined,"both fee categories exist for "+id);
    assert.equal(preset.category,"overdue");
    assert.equal(preset.amountIdr,late);
    assert.equal(combined.category,"damage-overdue");
    assert.equal(combined.amountIdr,DAMAGED_BOOK_FLAT_IDR+late);
    // A preview encodes the tariff as an amount and keeps the merchant identity.
    for(const tariff of [preset,combined]){
      const generated=previewQrisWithAmount(DEFAULT_MERCHANT_QRIS.payload,tariff.amountIdr);
      assert.equal(generated.amountIdr,tariff.amountIdr);
      assert.equal(generated.merchantName,"Rexxaz Store");
      assert.ok(generated.payload.includes("54"+
        String(String(tariff.amountIdr).length).padStart(2,"0")+tariff.amountIdr));
    }
  }
  assert.equal(calculateLateFine(due,due+11*86400000),250000,
    "overdue fine cap must remain Rp250k after the ninth day");
  const damaged=QRIS_FINE_PRESETS.find(option=>option.id==="damaged");
  const lost=QRIS_FINE_PRESETS.find(option=>option.id==="lost");
  assert.equal(damaged.amountIdr,150000,"flat damaged case fee");
  assert.equal(lost.amountIdr,150000,"flat loss compensation, no overdue added");
  assert.notEqual(damaged.id,lost.id,"same nominal needs distinct fee categories");
  assert.deepEqual(qrisFinePresetsFor("incident").map(p=>p.id),["damaged","lost"]);
  for(const group of QRIS_FINE_GROUPS.filter(group=>group.id!=="custom"))
    assert.ok(qrisFinePresetsFor(group.id).length>=2,
      "category should offer multiple clearly labelled choices");

  console.log("PASS: normal QRIS fee categories plus one localhost Rp20k trial, flat damage/loss and merchant amounts.");
}finally{
  rmSync(dir,{recursive:true,force:true});
}
