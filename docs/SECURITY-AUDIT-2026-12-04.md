# LembaraSmart Security Audit — 2026-12-04

## Evidence and scope

Tests ran in GitHub Actions on an isolated Cloudflare Worker bound to a **local** D1 database (127.0.0.1:8787). No production API, D1 remote data, or real credentials were touched. The execution log is attached to the matching Actions runs.

- HTTP integration: `tests/security-api.mjs` — **16 test groups passed**
- React HTML escaping regression: `tests/xss-render.mjs` — **passed**
- Database migration, stock constraints and SQL binding checks: `tests/check_migrations.py` — **passed**
- TypeScript/Vite build — **passed**
- Lint — **no errors**, 16 existing warnings
- `npm audit --omit=dev --audit-level=high` — **0 reported vulnerabilities**
- `npm audit` (including dev packages) — **0 reported vulnerabilities** in the verified audit-branch lockfile

### Security controls exercised

| Control | Evidence |
| --- | --- |
| SQL injection input | Login and rack parameter-bound tests, malformed numeric IDs, book metadata stored as literal values; D1 tables still queryable |
| Role-based authorization | Unauthenticated, user, admin and owner access checks; user cannot read admin records or execute staff circulation routes |
| CSRF | Mismatched Origin and cross-site Fetch Metadata requests rejected |
| Session | HttpOnly, SameSite=Strict cookies; logout invalidates session |
| Brute-force | Incorrect-password attempts result in HTTP 429 |
| Password reset | Existing and unknown accounts produce generic response; incorrect OTP rejected |
| Notifications | Access scoped to the session user; another member cannot mark their notifications read |
| Upload | SVG and fake PNG rejected |
| Circulation | 7-day loan, duplicate checkout/return rejection, copy ownership and stock invariants |
| React XSS encoding | HTML-like payloads in book title/author/category render escaped in React server-rendered output |

### Dependency remediation

The prior Firebase umbrella package installed unused Firestore and @grpc/grpc-js packages with high-severity advisories. Source imports were restricted to `@firebase/app` and `@firebase/auth`, and the lockfile was regenerated. The development-only `ws` dependency was pinned to patched `8.23.0` using an npm override. Confirmed with a full `npm audit` report showing zero detected issues at audit time.

**Do not blindly run `npm audit fix --force`** because it can introduce incompatible dependency major changes.

### What is NOT proven / further testing required

1. No active OWASP ZAP/DAST scan of the deployed website has been completed.
2. No production Cloudflare TLS, HTTP security header, CSP, HSTS, or malware/blacklist scan was run.
3. No real Google popup authentication or signed Firebase token flow was tested; invalid/missing-config path was tested.
4. Real email provider delivery, verification of correct OTP, forgotten-password email delivery, and browser camera permissions need end-to-end QA.
5. Browser-executed XSS testing (DOM interaction across every screen) is still required; SSR escaping and API JSON safety do not establish this.
6. Load testing, race conditions under heavy concurrency, security of external infrastructure and independent penetration testing are out of scope.
7. CI warns about 16 existing lint issues; these are not automatically security vulnerabilities.

This report is a **regression-test record, not a guarantee of zero vulnerabilities**.

### Commands for CI or disposable local checkout

```bash
npm ci
npm run build
npm run lint
python3 tests/check_migrations.py
node tests/xss-render.mjs
node tests/security-api.mjs
npm audit --omit=dev --audit-level=high
npm audit
```

The API integration script requires an isolated checkout with no pre-existing `.dev.vars`; it refuses to overwrite existing local secrets. Use GitHub Actions to run it safely. Never point these tests to production credentials.

### Rollback

Review `docs/ROLLBACK.md`. Revert a specific code commit via `git revert <sha>`; database migrations and deployed secrets are separate from code rollback.
