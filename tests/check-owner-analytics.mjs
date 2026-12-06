/** Role-specific analytics checks; no production data or live D1 touched. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(file)=>readFileSync(file,"utf8");
const owner=read("src/features/Owner/OwnerDashboardPage.tsx");
const panel=read("src/features/Owner/OwnerAnalyticsPanel.tsx");
const admin=read("src/features/Admin/AdminDashboardPage.tsx");
const backend=read("worker/owner-analytics.ts");
const worker=read("worker/index.ts");
const header=read("src/components/layout/SiteHeader.tsx");

assert.match(owner, /import OwnerAnalyticsPanel from "\.\/OwnerAnalyticsPanel"/);
assert.match(owner, /<OwnerAnalyticsPanel compact onFullReport=/);
assert.match(panel, /\/api\/owner\/analytics/);
assert.match(panel, /"daily".*"weekly".*"monthly".*"yearly"/s);
assert.deepEqual([...panel.matchAll(/\{ key: "(daily|weekly|monthly|yearly)", label: /g)].map(x=>x[1]),
  ["daily","weekly","monthly","yearly"],"Owner charts must have exactly four simple modes");
assert.match(panel, /owner-analytics-table/, "a readable report table must accompany the graph");
assert.match(panel, /data\.trends\[period\]\.reduce/, "table should show actual totals");
assert.match(panel, /<th scope="col">Jumlah peminjaman<\/th>/);
assert.match(owner, /if\(section==="approvals"\)return <OwnerBookApprovals/,
  "Approval processing is a dedicated page, not a long dashboard section");
assert.match(panel, /"Asia\/Jakarta"/);
assert.match(panel, /avg_requested_days/);
assert.match(panel, /avg_actual_days/);
assert.match(panel, /Buku paling sering dipinjam/);
assert.match(panel, /Buku baru masuk/);
assert.doesNotMatch(admin, /\/api\/owner\/analytics|OwnerAnalyticsPanel|Tambah Owner/);
assert.doesNotMatch(admin, /onGo\("admin"\)/, "Admin dashboard must remain read-only for catalog");
assert.match(backend, /actor\.role !== "owner"/);
assert.match(backend, /issued_at IS NOT NULL/);
assert.match(backend, /Asia\/Jakarta/);
assert.match(backend, /top_books: topBooks\.results/);
assert.match(worker, /ownerAnalyticsRoute\(request, env, user\)/);
assert.match(worker, /bookWrite && user\.role !== "owner"/);
assert.match(header, /if \(role === "owner"\)[\s\S]*"Manajemen buku"[\s\S]*"admin"/);
assert.match(header, /"Laporan peminjaman"/);

console.log("PASS: analytics visible to Owner only, Admin operational, and book catalog mutations restricted by Worker.");
