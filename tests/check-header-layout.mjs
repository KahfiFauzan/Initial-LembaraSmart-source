/** Verify role menus against the real route guards, rather than old CSS selectors. */
import assert from "node:assert/strict";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
const read=p=>readFileSync(p,"utf8");
const header=read("src/components/layout/SiteHeader.tsx");
const css=read("src/components/layout/SiteHeader.css");
const output=join(process.cwd(),".workspace-header-smoke.mjs");
assert.match(header,/DialogTrigger asChild/);
assert.match(header,/DropdownMenuTrigger asChild/);
assert.match(header,/aria-current=/);
assert.match(css,/max-width:960px/);
assert.match(css,/\.ls-shell-sidebar\{display:none\}/);
try{
  await build({stdin:{contents:'export {navigationFor} from "./src/components/layout/SiteHeader"; export {isRoleAllowedOnView} from "./src/app/paymentRoutes";',resolveDir:process.cwd(),loader:"ts"},bundle:true,platform:"node",format:"esm",outfile:output,packages:"external",loader:{".css":"empty"},logLevel:"silent"});
  const {navigationFor,isRoleAllowedOnView}=await import(pathToFileURL(output).href);
  for(const role of ["owner","admin","user"]){
    const views=navigationFor(role).flatMap(group=>group.items.map(item=>item.view));
    assert.equal(views.length,new Set(views).size);
    assert.ok(views.every(view=>isRoleAllowedOnView(view,role)));
    assert.ok(views.includes("loans")&&views.includes("fines"));
    assert.equal(views.includes("owner-approvals"),role==="owner");
    assert.equal(views.includes("admin-proposals"),role==="admin");
    assert.equal(views.includes("incidents"),role!=="user");
    assert.equal(views.includes("qris-settings"),role==="owner");
    assert.equal(views.includes("favorites"),role==="user");
  }
}finally{rmSync(output,{force:true});}
console.log("PASS: unique role-scoped navigation, mobile dialog and account dropdown.");
