/** Verify Owner and Admin use distinct files, UI and privileged API scopes.
 * Static check only; no production requests or data modifications.
 */
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const app = read("src/app/AppPages.tsx");
const ownerPath = "src/features/Owner/OwnerDashboardPage.tsx";
const adminPath = "src/features/Admin/AdminDashboardPage.tsx";
const owner = read(ownerPath);
const admin = read(adminPath);
const header = read("src/components/layout/SiteHeader.tsx");

assert.match(app,/import MemberDashboardPage from "\.\.\/features\/Anggota\/MemberDashboardPage"/);
assert.match(app,/view === "member-dashboard" && user\?\.role === "user"/);
assert.match(owner,/\/api\/book-proposals/);
assert.doesNotMatch(admin,/\/api\/owner\//);
assert.match(app, /import OwnerDashboardPage from "\.\.\/features\/Owner\/OwnerDashboardPage"/);
assert.match(app, /import AdminDashboardPage from "\.\.\/features\/Admin\/AdminDashboardPage"/);
assert.match(app, /view === "owner-dashboard" && user\?\.role === "owner"/);
assert.match(app, /view === "admin-dashboard" && user\?\.role === "admin"/);
assert.doesNotMatch(app, /StaffDashboardPage/);
assert.ok(!existsSync("src/features/Dashboard/StaffDashboardPage.tsx"), "Old combined dashboard must be removed");
assert.ok(!existsSync("src/features/Dashboard/StaffDashboardPage.css"), "Old combined stylesheet must be removed");
assert.match(owner, /\/api\/owner\/users/);
assert.match(owner, /Tim & Akses|Kelola tim & akses/);
assert.match(owner, /Tambah Owner|Undang Owner/);
assert.doesNotMatch(admin, /\/api\/owner\/users/);
assert.doesNotMatch(admin, /Tambah Owner|Undang Owner|Kelola tim & akses|Undang atau cabut Admin/);
assert.match(admin, /\/api\/admin\/books/);
assert.match(admin, /\/api\/loans\?scope=all/);
assert.match(header, /Dashboard Owner/);
assert.match(header, /Dashboard Admin/);
assert.match(owner, /\.\/OwnerDashboardPage\.css/);
assert.match(admin, /\.\/AdminDashboardPage\.css/);

console.log("PASS: Owner and Admin have separate page components, styles, navigation and role-guarded rendering.");
