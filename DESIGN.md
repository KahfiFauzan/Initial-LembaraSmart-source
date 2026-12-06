# LembaraSmart — visual standards

The original pre-shadcn editorial identity (95e5a20) is the baseline. Keep the horizontal navigation, original logo, DM Sans for operational information and Instrument Serif for book-facing editorial titles. Warm paper background and a restrained slate-navy dark theme. Real local or uploaded cover photos are the focus; do not reintroduce fabricated cover illustrations or depend on external image URLs. Avoid decorative overlines, duplicate hero banners, card grids for single numbers, artificial gradients, duplicate actions and promotional copy inside operational views. Use a flat metric strip, compact rows, one clear primary action, actual server data, and accessible navigation. No new UI dependencies or database changes. Preserve separate role-specific routes and backend permission enforcement.


## Interactive refinement
- Authenticated members see real loan activity and search, not a repeated marketing hero; guest home retains the original editorial identity.
- Book covers open a native accessible preview, and titles open the full detail page. Real local images and existing server-validated borrowing remain intact.
- Ctrl/Cmd+K searches the actual role-specific pages and catalog; arrow keys, Enter, Escape work in the native modal. Favorite feedback is a dismissible toast; important errors remain inline. Loading shelves use static skeletons.
- Admin queue tabs, live search and selected transaction navigation use the existing API and staff loan-detail flow. Owner chart bars provide keyboard/touch/hover readout of actual values; reporting table and four periods remain.
- Short 140–180ms transitions support interaction, respect reduced motion, and avoid ornamental effects. No new libraries or data migration.

- Inventory rows display stock in a separate numeric column. Edit is direct; archive and cover upload are contextual actions. Browser QA checks opening and dismissing the row actions without mutating real inventory.
