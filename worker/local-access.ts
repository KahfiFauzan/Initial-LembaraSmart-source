/**
 * Local-only authorization for seeded demo accounts.
 *
 * Vite/Cloudflare may add normal proxy headers even for direct localhost
 * requests. Inspect their values, not merely their presence. Public/tunneled
 * requests must never authorize demo logins or bootstrap.
 *
 * This is a defense for development, not a substitute for keeping the
 * development server private. Never seed demo accounts in production.
 */
export function isDemoEmail(email: string): boolean {
  const value=email.trim().toLowerCase();
  if (["owner@example.com","admin@example.com","rexxazstore@example.com"].includes(value))
    return true;
  // Explicit fixture names only: test users must never email OTP to .invalid
  // and must never be permitted via public tunnels or deployed hosts.
  // Do not skip OTP for unrelated @demo.invalid accounts.
  return /^ls-test-(?:admin|[a-f])@demo\.invalid$/.test(value);
}

function loopbackAddress(raw: string): boolean {
  const value = raw.trim().replace(/^"|"$/g, "").toLowerCase();
  return /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(value)
    || /^\[(?:::1|::ffff:127\.0\.0\.1)\](?::\d{1,5})?$/.test(value)
    || ["::1", "::ffff:127.0.0.1", "0:0:0:0:0:0:0:1"].includes(value);
}

function forwardedHeaderSafe(raw: string, protocol: string): boolean {
  let sawAddress = false;
  for (const entry of raw.split(",")) {
    for (const part of entry.split(";")) {
      const equal = part.indexOf("=");
      if (equal < 1) return false;
      const key = part.slice(0, equal).trim().toLowerCase();
      const value = part.slice(equal + 1).trim().replace(/^"|"$/g, "");
      if (key === "for" || key === "host") {
        sawAddress = true;
        if (!loopbackAddress(value)) return false;
      } else if (key === "proto" && value.toLowerCase() !== protocol) {
        return false;
      }
    }
  }
  return sawAddress;
}

export function isDirectLocalRequest(request: Request, url: URL): boolean {
  if (!loopbackAddress(url.hostname)) return false;

  // A browser on localhost can still pass through Vite's internal proxy.
  // All forwarded hops must be loopback; a public ngrok client fails closed.
  for (const name of [
    "x-forwarded-for", "x-forwarded-host", "x-original-host",
    "x-real-ip", "cf-connecting-ip"
  ]) {
    const raw = request.headers.get(name);
    if (raw !== null && !raw.split(",").every(loopbackAddress)) return false;
  }

  const forwarded = request.headers.get("forwarded");
  if (forwarded !== null && !forwardedHeaderSafe(forwarded, url.protocol.slice(0, -1))) {
    return false;
  }
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto !== null &&
      !forwardedProto.split(",").every(value => value.trim().toLowerCase() === url.protocol.slice(0, -1))) {
    return false;
  }

  return true;
}
