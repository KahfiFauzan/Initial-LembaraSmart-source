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

## Operational page redesign
- QR & Label: searchable table, filter by title and status, select specific copies or the current page, 20 rows per page, explicit batch limit, print preview dialog. Existing printable label dimensions and barcode compatibility are retained.
- Physical racks: separate rack list and placement tabs; add/edit in a dialog, choose a book with existing cover picker, save location explicitly per copy. Borrowed/retired copies remain locked. Fixture seed is localhost-only.
- Owner approvals: status and type filters, review dialog with human-readable before/after data and mandatory rejection notes. No bulk approval.
- Admin proposals: history-first list, separate add/edit dialog and detail view.
- Book incidents: late/damaged/lost views, filter open/closed incidents, details and actual per-loan QRIS. The dedicated payment page remains the verification authority; test QRIS is clearly separated.
- Book management: preserve the metadata editor; add search and status filtering and compact rows.
- Owner loan monitoring and payment claims now use filterable tables and transaction details. Merchant settlement confirmation remains mandatory. Pending payment claims suppress new payment actions until reviewed.

## Borrowing and billing workspace
- References: https://tailgrids.com/blog/shadcn-alternatives and https://mantine.dev/core/app-shell/ . Use concise operational patterns, not another UI dependency. Use native controls and existing shadcn/Radix wrappers.
- Members: book-cover list, capacity indicator based on active and pending records, compact top tabs, separate QR membership dialog, detailed loan dialog with explicit cancellation, and direct links to the selected bill.
- Staff: single-member lookup, separate scan dialog (camera/image/USB), service queue, one selected loan, explicit matching of physical copy before issue; normal/damaged/lost returns share a single inspection form. Cash compensation settlement is handled by Cases; physical replacement remains in circulation.
- Billing: server-calculated balances, clear status filters, no invented totals while data is missing, staff payment claim queue and on-demand loan lookup. Bill detail precedes payment; verified merchant settlement remains mandatory. Local preview is not a real payment method. Hide real QR for 2-minute dummy transactions in the new borrower and return screens.
- Existing D1 data, routes, loan limits, fee rules and payment endpoints are unchanged. No new package added in this revision. Test keyboard navigation, camera permission, image/USB scan, phone widths, expired 2-minute trial, approval-pending state, rejected and verified claims, original-book replacement, and network failures.

## Dark mode and reporting correction
- Dark slate base #10141C, panels #181E28, borders #303846, text #E6EAF0, muted #A5AEBC. Blue is an action/data accent, not a surface color. Avoid decorative overlines, serif display headings, inflated charts, thick shadows and repeated cards.
- Owner reports: compact count chart with integer ticks and minimum scale four; no-data state, exact numbers in expandable table, separate summary list and two data tables. Backend, timezone and counts unchanged.
- Rack picker: compact search result rows, full selected-book details, genuine cover_url only. No guessed publisher images. Owner can upload a cover directly on the selected rack book. Add/edit book puts cover preview and upload first. Existing metadata can be retried after a failed upload without inserting a duplicate title.

## Role-specific product experience (Apple Books / Shopify / Linear references)
- Anggota: warm paper #FBFAF8 and graphite #171717, amber action #A64B06. Personal library, real cover-first shelves, actual active/pending loans, saved books, simple borrow actions, mobile 5-tab navigation. No simulated reading progress, no generated publisher art.
- Admin: neutral #F1F1F1 and charcoal #191A1B, dark utility bar and emerald semantic accent. Operational queue first, filtered lists, compact inventory table and direct transaction actions. Search in shell finds permitted pages only; transaction search remains in feature views.
- Owner: calm near-neutral #F9F9FB / #141517 and violet #5753B5. Compact sidebar and content, inline numbers, issue-like transaction table, restrained chart, monitoring and approval links. No repeated decorative cards.
- Root role tokens apply to all dialogs and dropdown portals. All six palette combinations must be reviewed at 1440, 1024, 768 and 390px; keep actual role guards and API logic. No Apple, Shopify or Linear brand assets or copied logos.
- Official references: https://support.apple.com/guide/books/welcome/mac ; https://help.shopify.com/en/manual/shopify-admin/productivity-tools/searching-filtering-views ; https://linear.app/changelog/2026-03-12-ui-refresh . These are design inspirations, not a claim of pixel-perfect replicas.
