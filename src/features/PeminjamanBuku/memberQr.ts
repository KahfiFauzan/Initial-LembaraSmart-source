/** Public membership reference, not a secret or proof of identity. */
export function memberQrValue(id: number): string {
  if (!Number.isSafeInteger(id) || id < 1 || id > 999999999999) throw new Error("ID anggota tidak valid.");
  return "LSU-" + String(id).padStart(8, "0");
}
export function parseMemberQr(value: string): number | null {
  const match = /^LSU-(\d{1,12})$/i.exec(value.trim());
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
