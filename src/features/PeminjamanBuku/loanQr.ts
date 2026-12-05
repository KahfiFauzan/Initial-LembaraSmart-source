/**
 * Loan request QR is a public reference number only: NOT an authentication
 * credential, not a promise of approval, and never sufficient for checkout.
 */
export const loanQrValue = (id: number): string => {
  if (!Number.isSafeInteger(id) || id < 1 || id > 999_999_999_999) throw new Error("ID pengajuan tidak valid.");
  return "LSL-" + String(id).padStart(8, "0");
};

export const parseLoanQr = (code: string): number | null => {
  const match = /^LSL-(\d{1,12})$/i.exec(code.trim());
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
