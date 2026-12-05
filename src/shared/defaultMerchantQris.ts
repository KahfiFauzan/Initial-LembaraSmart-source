/**
 * Default PUBLIC merchant QRIS, decoded from the GoPay Merchant poster that
 * the LembaraSmart owner explicitly supplied and chose as the application's
 * default. This is an MPM static payment address, NOT an API key, credential,
 * dynamic QRIS invoice, payment confirmation or merchant settlement secret.
 *
 * Repository is public: the payment address is intentionally scannable by
 * members. Only Owner may replace it in D1; custom settings take priority.
 */
export const DEFAULT_MERCHANT_QRIS = Object.freeze({
  payload: "00020101021126610014COM.GO-JEK.WWW01189360091434412846720210G4412846720303UMI51440014ID.CO.QRIS.WWW0215ID10266499974120303UMI5204581653033605802ID5912Rexxaz Store6009TANGERANG61051556062070703A01630479B0",
  name: "Rexxaz Store",
  nmid: "ID1026649997412",
  provider: "GoPay Merchant"
});
