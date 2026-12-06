/**
 * LembaraSmart secret-tracking regression guard.
 * This CI test prevents merging commits that track real environment files.
 * It never prints any secret values.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0").filter(Boolean);

const isPrivateConfig = name => {
  const file = basename(name);
  if (file === ".env.example" || file === ".dev.vars.example") return false;
  return file === ".env" || file.startsWith(".env.") ||
    file === ".dev.vars" || file.startsWith(".dev.vars.");
};
const forbidden = tracked.filter(name => isPrivateConfig(name) ||
  /\.(pem|key|p12)$/i.test(name) ||
  /(?:firebase-adminsdk|service-account).*\.json$/i.test(name) ||
  /(?:^|\/)serviceAccountKey\.json$/i.test(name));
assert.deepEqual(forbidden, [], "Real environment files must not be tracked by Git.");

for (const template of [".env.example", ".dev.vars.example"]) {
  assert.ok(tracked.includes(template), "Expected dummy template: " + template);
}

for (const privateFile of [".env", ".env.local", ".env.production", ".dev.vars", ".dev.vars.local"]) {
  const result = spawnSync("git", ["check-ignore", "--no-index", "-q", privateFile]);
  assert.equal(result.status, 0, "Git must ignore " + privateFile);
}
for (const template of [".env.example", ".dev.vars.example"]) {
  const result = spawnSync("git", ["check-ignore", "--no-index", "-q", template]);
  assert.notEqual(result.status, 0, "Git must allow dummy template " + template);
}

const firebaseDummy = readFileSync(".env.example", "utf8");
const workerDummy = readFileSync(".dev.vars.example", "utf8");
assert.ok(firebaseDummy.includes("replace-with-your-firebase-web-api-key"));
assert.ok(workerDummy.includes("REPLACE_WITH_A_NEW_RANDOM_SECRET"));
assert.ok(!/AIza[0-9A-Za-z_-]{30,}/.test(firebaseDummy), "Real Firebase key in example");
assert.ok(!/^RESEND_API_KEY\s*=\s*["']?re_[0-9A-Za-z]{20,}/m.test(workerDummy),
  "Real Resend key in example");

console.log("PASS: Environment secrets ignored, only dummy .example files tracked.");
