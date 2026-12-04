// Prevent Vite optimizeDeps from breaking on stale inline HTML imports.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const path of ["index.html", "src/firebase-test.html"]) {
  const html = readFileSync(path, "utf8");
  const matches = [...html.matchAll(/\bfrom\s*["']([^"']+)["']/g)];
  for (const match of matches) {
    const specifier = match[1];
    if (/^(\.|\/|https?:)/.test(specifier)) continue;
    assert.doesNotMatch(specifier, /^firebase\//, "Stale Firebase umbrella import in " + path + ": " + specifier);
    assert.ok(import.meta.resolve(specifier), "Package import not resolved: " + specifier + " in " + path);
  }
  console.log("PASS: " + path + " inline module imports resolve (" + matches.length + " import declarations)");
}
