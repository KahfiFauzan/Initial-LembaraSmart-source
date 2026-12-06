import "./MemberLoanTabs.css";
import {Button} from "../../components/ui/button";
type Props={active:"loans"|"fines";onLoans:()=>void;onFines:()=>void;shouldCheckFines?:boolean};
export default function MemberLoanTabs({active,onLoans,onFines,shouldCheckFines=false}:Props){
 return <nav className="ls-member-page-nav" aria-label="Pinjaman dan tagihan anggota">
   <Button variant="ghost" type="button" onClick={onLoans} aria-current={active==="loans"?"page":undefined} className={"ls-member-page-tab"+(active==="loans"?" is-active":"")}>Pinjaman</Button>
   <Button variant="ghost" type="button" onClick={onFines} aria-current={active==="fines"?"page":undefined} className={"ls-member-page-tab is-billing"+(active==="fines"?" is-active":"")+(shouldCheckFines?" has-potential-fine":"")}>Tagihan &amp; Denda{shouldCheckFines&&<span className="ls-member-page-tab-attention">Periksa</span>}</Button>
 </nav>;
}
