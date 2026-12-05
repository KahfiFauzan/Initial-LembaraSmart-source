/**
 * Seed policy: local demo Owner/Admin/User must all be immediately usable.
 * Does not execute SQL or modify any database; production remains untouched.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const source = readFileSync("scripts/seed-local-accounts.cjs", "utf8");

for (const [email, role] of [
  ["owner@example.com", "user"],
  ["admin@example.com", "admin"],
  ["rexxazstore@example.com", "user"],
]) {
  const text = `email: '${email}', role: '${role}', first_login: 0`;
  assert.ok(source.includes(text), "Missing setup-free local demo account: " + email);
}
assert.match(source, /must_complete_setup=excluded\.must_complete_setup/);
assert.match(source, /WHERE email='owner@example\.com'/);
assert.match(source, /--local --file/);
assert.doesNotMatch(source, /npx wrangler d1 execute lembarasmart-db --remote/);
assert.match(source, /Password sementara untuk 3 akun/);
assert.doesNotMatch(source, /1234567890/); // Never hard-code shared passwords.
console.log("PASS: Owner, Admin, and User local demo accounts start active, with no hard-coded password.");
