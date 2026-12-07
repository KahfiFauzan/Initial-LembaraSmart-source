# LembaraSmart — visual standards

The original pre-shadcn editorial identity (95e5a20) is the baseline. Keep the horizontal navigation, original logo, DM Sans for operational information and Instrument Serif for book-facing editorial titles. Warm paper background and a restrained slate-navy dark theme. Real local or uploaded cover photos are the focus; do not reintroduce fabricated cover illustrations or depend on external image URLs. Avoid decorative overlines, duplicate hero banners, card grids for single numbers, artificial gradients, duplicate actions and promotional copy inside operational views. Use a flat metric strip, compact rows, one clear primary action, actual server data, and accessible navigation. No new UI dependencies or database changes. Preserve separate role-specific routes and backend permission enforcement.


## Interactive refinement
- Authenticated members see real loan activity and search, not a repeated marketing hero; guest home retains the original editorial identity.
- Book covers open a native accessible preview, and titles open the full detail page. Real local images and existing server-validated borrowing remain intact.
- Ctrl/Cmd+K searches the actual role-specific pages and catalog; arrow keys, Enter, Escape work in the native modal. Favorite feedback is a dismissible toast; important errors remain inline. Loading shelves use static skeletons.
- Admin queue tabs, live search and selected transaction navigation use the existing API and staff loan-detail flow. Owner chart bars provide keyboard/touch/hover readout of actual values; reporting table and four periods remain.
- Short 140–180ms transitions support interaction, respect reduced motion, and avoid ornamental effects. No new libraries or data migration.

- Inventory rows display stock in a separate numeric column. Edit is direct; archive and cover upload are contextual actions. Browser QA checks opening and dismissing the row actions without mutating real inventory.


## Role-specific dashboards
Remove redundant home category shortcuts; category filters remain in the catalog. Guest landing stays at /. Signed-in root requests resolve to /anggota/dashboard, /admin/dashboard or /owner/dashboard. Member dashboard is a dedicated personal library with active loans and saved/available shelves. Admin starts at a working queue with scan and contextual tasks. Owner starts at management indicators, a compact interactive chart, pending approvals, recent loan ledger and team oversight; detailed reporting stays on its own page. The logo returns to the appropriate dashboard. Existing server API authorization and database unchanged.


## Workspace navigation and theme (updated)
Authenticated users now use a collapsible left sidebar, with a role-specific menu and quick search. The top bar contains the current page, theme toggle, notifications and account. On screens up to 1100px, the rail becomes an accessible modal drawer so the feature page receives the full width. Public/activation screens keep a compact header. The sun/moon button immediately toggles the effective theme; the adjacent monitor button restores automatic system matching. Theme and desktop sidebar preference are stored locally. Keep existing blue/cream and slate-navy tokens, real covers, page-specific controls and existing server authorization. No new UI dependency or database migration.


## Awwwards reference refinement (additional, not a rebrand)
- [Codapress Publishing](https://www.awwwards.com/sites/codapress-publishing), nominee July 24, 2026: its listing highlights a snapping book carousel and transitions. Adapt only the interaction to a finite native scroll-snap shelf with accessible arrows, touch scrolling and keyboard navigation. Up to twelve real catalog items, no autoplay, no cloning, no fake cover art.
- [Vertical Menu](https://www.awwwards.com/websites/menu-vertical/) and [Typography](https://www.awwwards.com/websites/typography/): use as category-level inspiration for clear vertical navigation and an editorial reading hierarchy. Preserve the existing role-specific sidebar, theme toggle and brand colors.
- [Data Visualization](https://www.awwwards.com/websites/data-visualization/): use as category-level inspiration for data-first presentation; measure chart width inside the workspace so labels do not shrink with the viewport. Keep exact values and existing filters. Admin continues to prioritize work queues over decorative graphics.
- [Designing Installed Experiences](https://pwa-book.awwwards.com/chapter-5): retain responsive navigation and accessible actions across screen sizes. Do not copy marketing spectacle, WebGL, infinite loops or branded assets. No new dependencies, API changes or database migrations.
