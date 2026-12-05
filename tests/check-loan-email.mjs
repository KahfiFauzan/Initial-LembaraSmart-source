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

const outfile = join(process.cwd(),".loan-reminders-smoke.mjs");
try {
  await build({ entryPoints:["worker/notifications.ts"],bundle:true,platform:"node",
    format:"esm",outfile,logLevel:"silent" });
  const {reminderLeadDays,shouldRemind} = await import(pathToFileURL(outfile).href);
  const DAY=86400000,now=Date.UTC(2026,11,5,2);
  assert.equal(reminderLeadDays(1),1);
  assert.equal(reminderLeadDays(3),1);
  assert.equal(reminderLeadDays(4),1);
  assert.equal(reminderLeadDays(7),1);
  assert.equal(shouldRemind(now,now+DAY*7,7),false);
  assert.equal(shouldRemind(now,now+DAY*2,7),false);
  assert.equal(shouldRemind(now,now+DAY*2+1,7),false);
  assert.equal(shouldRemind(now,now+DAY,7),true,"seven-day loan sends at H-1");
  assert.equal(shouldRemind(now,now+DAY,4),true,"four-day loan sends at H-1");
  assert.equal(shouldRemind(now,now+DAY,2),true,"two-day loan sends the following day");
  assert.equal(shouldRemind(now,now+DAY+1,4),false,"do not send early");
  assert.equal(shouldRemind(now,now+1,4),true,"eligible within the final day");
  assert.equal(shouldRemind(now,now+DAY*1,3),true);
  assert.equal(shouldRemind(now,now+DAY*1+1,3),false);
  assert.equal(shouldRemind(now,now+DAY,1),false,"one-day reminder must not send on checkout");
  assert.equal(shouldRemind(now,now+6*3600000,1),true);
  assert.equal(shouldRemind(now,now-1,1),false,"never remind after due date");
} finally {
  rmSync(outfile,{force:true});
}
console.log("PASS: checkout receipt, one H-1 reminder for 2-7 days, six-hour reminder for one day.");
