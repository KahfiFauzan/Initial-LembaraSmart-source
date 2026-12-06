# LembaraSmart — security review and staff workspace (2026-12-06)

## Scope and baseline
Reviewed main commit 95e5a20a9de271211f82483f08ba76b18e7a811f and successful CI run 47491861690. This is source review plus prior local regression evidence, not a production penetration test. No remote database, real email, account settings, or APK changed.

## Findings and changes
- API responses lacked a unified security-header policy. All Worker responses now receive nosniff, no-referrer, DENY framing and restrictive API CSP; JSON/errors are no-store, public cover bytes retain caching. HTTPS receives HSTS.
- Static assets have a separate Cloudflare _headers policy (frame-ancestors, nosniff, referrer, camera-only permissions and limited CSP). A strict script-src CSP is not yet imposed: Google Firebase popup/SDK and existing boot script require browser verification.
- BOOK_COVERS was remote during local development. Set remote=false to isolate local cover writes/deletes; old remote-only covers may be absent locally, not deleted. Production still uses the configured KV namespace on deployment.
- Login rejects overlong password/email before hashing. Existing PBKDF2-SHA256 210k and salt retained; any higher iteration count must be migrated with versioned password hashes, not silently changed.
- CI secret filename guard now includes private-key and service-account files in addition to env files. It does not scan all commit history or all source contents.
- OTP login is opt-in. Before public launch, verify LOGIN_EMAIL_OTP_ENABLED=true, strong PASSWORD_RESET_SECRET and functioning email provider. Consider mandatory staff MFA after real end-to-end validation; do not lock staff out without tested recovery.
- Verify Cloudflare WAF/rate-limit policy, production TLS, signed Google auth, email delivery, browser DOM XSS, concurrent writes and payment verification. QRIS is manual merchant reconciliation; no claim is proof of receipt.

## Staff UI
Role-specific left accordion, glass toolbar and sidebar, consolidated metrics, tabbed workspaces (not all modules stacked), actual Owner loan charts and interactive workflow diagrams. Member routes/role rules remain unchanged. Existing dashboard children retained in tabs; no new packages or schema. Full analytics table remains on Owner reports.
