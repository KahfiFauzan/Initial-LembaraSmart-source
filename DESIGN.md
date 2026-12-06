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
- Rack picker: compact search result rows, full selected-book details, uploaded cover_url preferred, with existing bundled illustration fallback. No guessed publisher images. Owner can upload a cover directly on the selected rack book. Add/edit book puts cover preview and upload first. Existing metadata can be retried after a failed upload without inserting a duplicate title.


## Shared LembaraSmart brand; role-specific layouts
- The actual brand remains blue (#112D46, #3B779A, #6CA9C2). Apple Books, Shopify and Linear are interaction and layout references only, not color or logo references.
- Shared light surfaces #F5F8FC / #FFFFFF / #EDF3F9; dark navy-slate #111B29 / #182535 / #142233. Primary actions #235E99 / #2864A8. Use muted blue-gray borders and high-contrast text. Do not introduce separate purple, orange, or green role identities; green is for semantic success only.
- One palette in tokens.css, including portal components. No role-specific color token overrides. Keep the role-specific information architecture: member shelves, admin queues, owner monitoring.
- Inventory management: actual table (title/author/thumbnail, ISBN, category, stock, recorded price, status, actions), status tabs, search, sort, compact rows; add/edit replaces the list with a focused editor. Upload and archive are secondary row actions; no guessed covers. The missing-cover filter is based on stored cover_url.
- Preserve existing API, book actions and routes; verify in actual browser before calling the redesign visually complete.

## Layout consolidation
- One CSS grid for authenticated shell: sidebar 240px (216px at smaller desktops), sticky 60px topbar, main and footer. No independent padding-left or width overrides by role; header/mobile navigation live in SiteHeader.css. Content gutters 20–34px; reader 24–40px. At <=960px the sidebar gives way to existing mobile navigation.
- Owner: recent transactions are primary, oversight and team links secondary; responsive columns based on content width. Admin: one queue with counted tabs, not duplicate KPIs and filters. Member: responsive cover shelves with 2–6 columns and unboxed current-loan rows.
- Book management: fixed table columns, explicit title/filter/search hierarchy, row actions and status. Add/edit is a full-page form with information/inventory fields and a separate cover panel, stacked on small screens. All data and form validations remain tied to existing handlers.
- Keep the shared blue palette from tokens.css; no new library or database change. Verify browser appearance and keyboard use before treating the redesign as final.


## Cover regression correction
- Preserve the original 12 catalog illustrations in public/book-covers. Uploaded images take priority; if absent or broken, show the corresponding existing illustration, otherwise a clearly marked title/author placeholder. Illustrations are not verified edition photos. Use the shared BookCover renderer in catalog, physical racks, inventory, editor, and member loans. The upload status filter still checks persisted cover_url. No database changes.


## Visual baseline: shared navy workspace
- Staff navigation is a branded navy surface; reader navigation uses neutral surfaces. Content stays quieter in both modes: #F5F7FA / #101923 canvas, #FFFFFF / #17222E surface. Keep brand assets, cover fallbacks, and one blue action palette.
- Inventory: responsive table with a fixed 12-row page, title opens edit, secondary actions in overflow menu. At content widths below 920px, ISBN moves into book metadata; below 690px, price stays accessible in edit; below 480px, category joins metadata. No page-wide horizontal scrolling. Preserve all existing book handlers.
- Browser layout preview was reviewed in isolation using illustrative data at 1440, 1024, 768 and 390px in light/dark. This is not a full application or database integration test.


## Real edition covers (correction)
- Display the stored uploaded image first. If absent or failed, look up a real cover by valid ISBN (Open Library Covers API, with default=false). Do not use the older generated /book-covers artwork or a title/author poster as a substitute. Existing assets and stored values remain intact. Fake seed ISBNs are excluded from lookup. Missing art shows a quiet neutral icon. An external catalog cover is a reference, not evidence of the exact physical copy; Owner may upload the verified edition.
- ISBN is passed to the common renderer on catalog, rack, loan, inventory and edit form. No database migration or external service credentials required. External image availability is not guaranteed. See https://openlibrary.org/dev/docs/api/covers for source and rate limits. Browser lazy loading limits requests to visible books.
