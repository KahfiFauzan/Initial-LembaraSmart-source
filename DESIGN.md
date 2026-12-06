# LembaraSmart UI & workflow

## Visual system
Use shadcn/ui-style source components in src/components/ui, Tailwind CSS v4, Radix for accessible dialogs and menus, Lucide icons. Preserve real book covers and the LembaraSmart logo. Navy/white/slate in light mode and navy in dark mode. Avoid oversized marketing copy, decorative gradients, repeated headings and redundant KPI cards. Keep compact table/list views, readable status labels, and visible focus states. Existing feature styles are retained during migration rather than globally reset.

## Navigation and roles
- Owner: dashboard, reporting, catalog management, approval queue, physical racks and labels, read-only loan monitoring, billing, incidents, team and QRIS configuration.
- Admin: operational dashboard, member QR service, billing verification, incidents, book proposals, catalog, physical racks and labels. No direct owner-level catalog writes or team privileges.
- Member: browse catalog, request loans, saved books, member QR, loan history, separate fines and profile.
- Maintain canonical URLs and browser history. New routes: /admin/pengajuan-buku, /owner/persetujuan-buku, /kasus-buku.

## Workflows
1. Member requests a book and duration (1–7 days; local test remains 2 minutes). Maximum three active/pending loans.
2. Admin identifies member from LSU QR; selects matching pending loan and available LSB copy, then confirms physical handoff. Due date starts at handoff.
3. Return: choose normal/damaged/lost condition. Owner approval remains required where existing backend policy applies.
4. Payments: show QRIS from existing merchant configuration, accept reported reference, verify against actual merchant settlement. No automatic settlement inferred from a scan.
5. Catalog: Admin submits proposed additions/edits; Owner reviews; assign physical copies to racks. Keep stock and copy codes consistent.

## Test checklist
Run npm install to regenerate the lockfile for the new UI dependencies, then npm run build, npm run lint, and existing tests. Verify at desktop and mobile widths; verify role URLs, browser back/forward, keyboard focus, dark theme, authentication/OTP, real QR camera, USB scanner, stock updates, incidents and manual settlement. Use local fixtures, never reset production D1. Do not merge without a successful build and reviewed lockfile.
