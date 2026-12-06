import "./MemberLoanTabs.css";
import { Button } from "../../components/ui/button";

type Props={
  active:"loans"|"fines";
  onLoans:()=>void;
  onFines:()=>void;
  shouldCheckFines?:boolean;
};
/** Navigation between two separate member pages, never an in-page payment form. */
export default function MemberLoanTabs({active,onLoans,onFines,shouldCheckFines=false}:Props){
  return <nav className="ls-member-page-nav" aria-label="Pinjaman dan tagihan anggota">
    <Button variant={active==="loans"?"default":"outline"} type="button" onClick={onLoans} aria-current={active==="loans"?"page":undefined}
      className={"ls-member-page-tab"+(active==="loans"?" is-active":"")}>
      <span className="ls-member-page-tab-index" aria-hidden="true">01</span>
      <span className="ls-member-page-tab-copy">
        <strong>Pinjaman Saya</strong>
        <small>Pengajuan dan riwayat buku</small>
      </span>
    </Button>
    <Button variant={active==="fines"?"default":"outline"} type="button" onClick={onFines} aria-current={active==="fines"?"page":undefined}
      className={"ls-member-page-tab is-billing"+(active==="fines"?" is-active":"")+
        (shouldCheckFines?" has-potential-fine":"")}>
      <span className="ls-member-page-tab-index" aria-hidden="true">02</span>
      <span className="ls-member-page-tab-copy">
        <strong>Tagihan &amp; Denda</strong>
        <small>QRIS dan status verifikasi</small>
      </span>
      {shouldCheckFines&&<span className="ls-member-page-tab-attention">Periksa</span>}
    </Button>
  </nav>;
}
