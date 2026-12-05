import type { Role, View } from "../shared/types";

/** Separate, refresh-safe browser URLs for money features. */
export const FINE_PATH = "/denda";
export const QRIS_SETTINGS_PATH = "/owner/qris-statis";

export function paymentViewFromPath(pathname: string): View | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === FINE_PATH) return "fines";
  if (path === QRIS_SETTINGS_PATH) return "qris-settings";
  return null;
}

export function browserPathForView(view: View): string {
  if (view === "fines") return FINE_PATH;
  if (view === "qris-settings") return QRIS_SETTINGS_PATH;
  return "/";
}

export function canOpenPaymentView(view: View, role: Role | undefined): boolean {
  return view === "fines" ? Boolean(role)
    : view === "qris-settings" ? role === "owner" : true;
}
