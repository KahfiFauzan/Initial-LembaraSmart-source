import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { User } from "../../shared/types";
import Code128Barcode from "./Code128Barcode";
import { memberQrValue } from "./memberQr";

/** The same member QR stays valid across multiple loans. It is NOT a login key. */
export default function MemberCard({user}:{user:User}) {
  const code=memberQrValue(user.id);
  const [laser,setLaser]=useState(false);
  return <section className="ls-mc-card" aria-labelledby="ls-mc-title">
    <div className="ls-mc-copy">
      <span className="ls-mc-eyebrow">LEMBARASMART / KARTU ANGGOTA</span>
      <h3 id="ls-mc-title">Satu QR untuk semua peminjaman.</h3>
      <p>Ketika meminjam buku, cukup tunjukkan QR akun ini kepada petugas.
        Petugas akan melihat daftar pengajuanmu dan mencatat kode buku yang diserahkan.</p>
      <dl>
        <div><dt>Nama</dt><dd>{user.display_name}</dd></div>
        <div><dt>Kode anggota</dt><dd>{code}</dd></div>
      </dl>
      <small>QR hanya berisi nomor anggota, bukan password. Persetujuan pinjaman tetap dilakukan petugas.</small>
    </div>
    <div className="ls-mc-qr-wrap">
      <div className="ls-mc-qr" role="img" aria-label={`QR kartu anggota ${code}`}>
        <QRCodeSVG value={code} size={184} level="Q" marginSize={3}
          fgColor="#112D46" bgColor="#FFFFFF" />
      </div>
      <strong>{code}</strong>
      <button className="ls-mc-laser-link" type="button" aria-expanded={laser}
        onClick={()=>setLaser(v=>!v)}>
        {laser?"Sembunyikan barcode garis":"Pakai scanner laser 1D? Tampilkan barcode"}
      </button>
      {laser && <div className="ls-mc-laser"><Code128Barcode value={code}/>
        <small>Barcode alternatif untuk alat scanner 1D saja.</small></div>}
    </div>
  </section>;
}
