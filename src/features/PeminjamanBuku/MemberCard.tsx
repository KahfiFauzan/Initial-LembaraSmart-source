import {useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import type {User} from "../../shared/types";
import {Button} from "../../components/ui/button";
import Code128Barcode from "./Code128Barcode";
import {memberQrValue} from "./memberQr";

/** The QR identifies a member, never authenticates a login or authorizes a loan. */
export default function MemberCard({user}:{user:User}){
 const code=memberQrValue(user.id);
 const [laser,setLaser]=useState(false);
 return <section className="ls-member-pass" aria-label="Kartu anggota LembaraSmart">
   <div className="ls-member-pass-name"><strong>{user.display_name}</strong><small>{user.email}</small></div>
   <div className="ls-member-pass-qr" role="img" aria-label={"QR kartu anggota "+code}><QRCodeSVG value={code} size={220} level="Q" marginSize={3} fgColor="#112D46" bgColor="#FFFFFF"/></div>
   <code>{code}</code>
   <Button variant="outline" size="sm" aria-expanded={laser} onClick={()=>setLaser(value=>!value)}>{laser?"Sembunyikan barcode":"Tampilkan barcode scanner 1D"}</Button>
   {laser&&<div className="ls-member-pass-barcode"><Code128Barcode value={code}/></div>}
   <p>QR ini dapat dipakai untuk semua peminjaman dan pengembalian. Petugas tetap harus mengonfirmasi transaksi.</p>
 </section>;
}
