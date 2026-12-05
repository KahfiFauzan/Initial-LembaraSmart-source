/** Checkout receipt and due reminder regression test. Does not send real email. */
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const read = path => readFileSync(path,"utf8");

const checkout = read("worker/circulation.ts");
const receipts = read("worker/loan-email.ts");
const reminders = read("worker/notifications.ts");
const worker = read("worker/index.ts");
const config = read("wrangler.jsonc");
const migration = read("migrations/0026_loan_checkout_emails.sql");
const stageMigration = read("migrations/0027_multi_stage_loan_reminders.sql");

assert.match(checkout,/await queueLoanCheckoutEmail\(db,loanId,now\)/);
assert.match(checkout,/await sendPendingCheckoutEmails\(env,Date\.now\(\),loanId,url\.origin\)/);
assert.match(checkout,/SET status='active',copy_id=/);
assert.match(receipts,/WHERE e\.email_sent_at IS NULL AND l\.status='active'/);
assert.match(receipts,/loan_checkout_emails SET email_sent_at=/);
assert.match(receipts,/email_attempted_at IS NULL OR email_attempted_at </);
for (const field of ["Bukti peminjaman buku","Nomor transaksi","Kode eksemplar","Batas pengembalian","Lama pinjam"]) {
  assert.ok(receipts.includes(field),"Missing email receipt field: "+field);
}
assert.match(receipts,/sendProviderEmail/);
assert.match(reminders,/sendProviderEmail/);
assert.match(worker,/sendPendingCheckoutEmails\(env\), runDueReminders\(env\)/);
assert.match(config,/"crons": \["0 \* \* \* \*"]/); // removed whitespace below if config compact
assert.match(migration,/loan_id INTEGER PRIMARY KEY/);
assert.doesNotMatch(migration,/\bDROP TABLE\b|\bDELETE FROM\b/);
assert.match(stageMigration,/PRIMARY KEY \(loan_id,stage\)/);
assert.match(stageMigration,/INSERT OR IGNORE INTO loan_reminder_steps/);
assert.match(stageMigration,/FROM loan_reminders r/);
assert.doesNotMatch(stageMigration,/\bDROP TABLE\b|\bDELETE FROM\b/);
assert.match(reminders,/INSERT OR IGNORE INTO loan_reminder_steps/);
assert.match(reminders,/email_sent_at IS NULL/);
assert.match(reminders,/loan-reminder-" \+ stage.toLowerCase\(\)/);

const outfile = join(process.cwd(),".loan-reminders-smoke.mjs");
try {
  await build({ entryPoints:["worker/notifications.ts"],bundle:true,platform:"node",
    format:"esm",outfile,logLevel:"silent" });
  const {reminderLeadDays,shouldRemind,reminderStage} =
    await import(pathToFileURL(outfile).href);
  const DAY=86400000, HOUR=3600000,now=Date.UTC(2026,11,5,2);
  assert.equal(reminderLeadDays(1),1);
  assert.equal(reminderLeadDays(2),1);
  assert.equal(reminderLeadDays(4),1);
  assert.equal(reminderLeadDays(5),3);
  assert.equal(reminderLeadDays(6),3);
  assert.equal(reminderLeadDays(7),3);
  for(const duration of [5,6,7]){
    assert.equal(reminderStage(now,now+3*DAY+1,duration),null,"long loan too early");
    assert.equal(reminderStage(now,now+3*DAY,duration),"H3","long loan first alert");
    assert.equal(reminderStage(now,now+2*DAY,duration),"H3","long loan H-3 window");
    assert.equal(reminderStage(now,now+DAY+1,duration),"H3","H-3 ends just before H-1");
    assert.equal(reminderStage(now,now+DAY,duration),"H1","long loan second alert at H-1");
    assert.equal(reminderStage(now,now+HOUR,duration),"H1","no delayed H-3 during H-1");
  }
  for(const duration of [2,3,4]){
    assert.equal(reminderStage(now,now+3*DAY,duration),null,"shorter loans never H-3");
    assert.equal(reminderStage(now,now+DAY+1,duration),null,"no early H-1");
    assert.equal(reminderStage(now,now+DAY,duration),"H1","shorter loans H-1");
  }
  assert.equal(reminderStage(now,now+DAY,1),null,"1-day should not notify at checkout");
  assert.equal(reminderStage(now,now+6*HOUR+1,1),null);
  assert.equal(reminderStage(now,now+6*HOUR,1),"H6");
  assert.equal(reminderStage(now,now+3*HOUR,1),"H6");
  assert.equal(reminderStage(now,now-1,7),null,"no alert past deadline");
  assert.equal(shouldRemind(now,now+2*DAY,5),true);
  assert.equal(shouldRemind(now,now+4*DAY,5),false);
  assert.equal(shouldRemind(now,now+DAY,2),true);
} finally {
  rmSync(outfile,{force:true});
}
console.log("PASS: checkout receipt, two distinct H-3/H-1 reminders for 5-7 days, H-1 for 2-4 days, six-hour reminder for 1-day loans.");
