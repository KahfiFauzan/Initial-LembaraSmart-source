import {QRCodeSVG} from "qrcode.react";
import {DEFAULT_MERCHANT_QRIS} from "../../shared/defaultMerchantQris";
import "./DefaultMerchantQris.css";

/** Same merchant payment code as the owner's supplied GoPay QRIS poster.
 * Regenerated as sharp vector QR so it stays readable on phone and desktop.
 * It is a static code: the payer must enter the invoiced amount manually.
 */
export default function DefaultMerchantQris(){
  return <figure className="ls-default-merchant-qris" aria-label="QRIS statis asli Rexxaz Store">
    <div className="ls-default-merchant-head">gopay <span>merchant</span></div>
    <div className="ls-default-merchant-slip">
      <div className="ls-default-merchant-logos">
        <strong>QRIS</strong>
        <span>Standar Pembayaran Nasional</span>
        <b>GPN</b>
      </div>
      <div className="ls-default-merchant-info">
        <strong>{DEFAULT_MERCHANT_QRIS.name.toUpperCase()}</strong>
        <span>NMID: {DEFAULT_MERCHANT_QRIS.nmid}</span>
        <small>A01</small>
      </div>
      <div className="ls-default-merchant-code">
        <QRCodeSVG value={DEFAULT_MERCHANT_QRIS.payload} size={312} level="M"
          marginSize={4} fgColor="#050505" bgColor="#FFFFFF"
          title="QRIS statis asli REXXAZ STORE dari GoPay Merchant"/>
      </div>
      <small className="ls-default-merchant-issued">Dicetak oleh: 93600914</small>
    </div>
    <figcaption>QRIS asli GoPay Merchant · Rexxaz Store<br/>
      <span>Pembayar memasukkan nominal tagihan secara manual.</span></figcaption>
  </figure>;
}
