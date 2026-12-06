import {useCallback,useEffect,useState} from "react";
import {api,jsonRequest} from "../../shared/api";
import type {User} from "../../shared/types";
import type {Loan,DamageCase,LossCase,PaymentClaim} from "../PeminjamanBuku/memberTypes";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import StaffPresetQris from "./StaffPresetQris";
import StaffCaseQris from "./StaffCaseQris";
import DevLoanTimePanel from "./DevLoanTimePanel";
import "../PeminjamanBuku/PeminjamanBukuPage.css";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import "./StaffIncidentDesk.css";

type DeskTab="denda"|"rusak"|"hilang";
type DeskData={
  loans:Loan[];damages:DamageCase[];losses:LossCase[];claims:PaymentClaim[];
};
const empty:DeskData={loans:[],damages:[],losses:[],claims:[]};

/**
 * Shared operational workdesk. Owner retains all staff permissions and can
 * work the desk just like Admin; Owner-only approvals remain elsewhere.
 */
export default function StaffIncidentDesk({user,onCirculation,onOpenFines}:{
  user:User;onCirculation:()=>void;onOpenFines:()=>void;
}) {
  const [data,setData]=useState<DeskData>(empty);
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const [toolsOpen,setToolsOpen]=useState(false);
  const [query,setQuery]=useState("");
  const [statusFilter,setStatusFilter]=useState<"open"|"closed"|"all">("open");
  const [tab,setTab]=useState<DeskTab>("denda");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const reload=useCallback(async()=>{
    setLoading(true);
    try{
      const [loans,damages,losses,claims]=await Promise.all([
        api<Loan[]>("/api/loans?scope=all"),
        api<DamageCase[]>("/api/damage-cases?scope=all"),
        api<LossCase[]>("/api/loss-cases?scope=all"),
        api<PaymentClaim[]>("/api/fine-claims?scope=all")
      ]);
      setData({loans:loans.data??[],damages:damages.data??[],
        losses:losses.data??[],claims:claims.data??[]});
      setError("");
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Meja operasional belum dapat dimuat.");
    }finally{setLoading(false);}
  },[]);

  useEffect(()=>{void reload();},[reload]);

  async function settle(loanId:number,kind:"rusak"|"hilang") {
    if(busy)return;
    const text=kind==="hilang"
      ? "Selesaikan kehilangan setelah pembayaran Rp150.000 benar-benar terverifikasi? Buku yang hilang akan diarsipkan tanpa menambah stok."
      : "Selesaikan kerusakan setelah pembayaran sesuai tagihan benar-benar terverifikasi? Eksemplar rusak akan dikeluarkan dari stok.";
    if(!window.confirm(text))return;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await api("/api/loans/"+loanId+
        (kind==="hilang"?"/loss-settle":"/damage-settle"),
        jsonRequest("POST",{confirmed:true}));
      setNotice(result.message??"Kasus sudah diselesaikan.");
      setSelectedId(null);
      await reload();
    }catch(cause){setError(cause instanceof Error?cause.message:"Kasus belum dapat diselesaikan.");}
    finally{setBusy(false);}
  }

  const pendingClaims=data.claims.filter(claim=>claim.status==="submitted");
  const openDamages=data.damages.filter(item=>item.status==="reported");
  const openLosses=data.losses.filter(item=>item.status==="reported");
  const overdue=data.loans.filter(item=>item.status==="active"&&item.due_at!==null&&item.due_at<Date.now());
  const tabs:{key:DeskTab;label:string;count:number}[]=[
    {key:"denda",label:"Terlambat",count:overdue.length},
    {key:"rusak",label:"Buku rusak",count:openDamages.length},
    {key:"hilang",label:"Buku hilang",count:openLosses.length}
  ];
  const matches=(...values:(string|number|null|undefined)[])=>values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const allowed=(closed:boolean)=>statusFilter==="all"||(statusFilter==="closed"?closed:!closed);
  const lateRows=overdue.filter(item=>matches(item.title,item.borrower,item.copy_code,item.id));
  const damageRows=data.damages.filter(item=>allowed(item.status!=="reported")&&matches(item.title,item.borrower,item.old_copy_code,item.loan_id));
  const lossRows=data.losses.filter(item=>allowed(item.status!=="reported")&&matches(item.title,item.borrower,item.old_copy_code,item.old_isbn,item.loan_id));
  const openDetail=(id:number)=>{setError("");setSelectedId(id);};
  const lateDetail=tab==="denda"?data.loans.find(item=>item.id===selectedId):undefined;
  const damageDetail=tab==="rusak"?data.damages.find(item=>item.id===selectedId):undefined;
  const lossDetail=tab==="hilang"?data.losses.find(item=>item.id===selectedId):undefined;
  const detail=lateDetail??damageDetail??lossDetail;
  return <section className="ls-ops ls-ops-incidents" aria-labelledby="ls-incidents-title">
    <header className="ls-ops-heading"><div><h1 id="ls-incidents-title">Kasus Buku</h1><p>Periksa keterlambatan, kerusakan dan kehilangan berdasarkan transaksi peminjaman.</p></div><Button variant="outline" disabled={loading||busy} onClick={()=>void reload()}>{loading?"Memuat...":"Perbarui"}</Button></header>
    {error&&!detail&&<p className="ls-ops-error" role="alert">{error}</p>}
    {notice&&<p className="ls-ops-success" role="status">{notice}</p>}
    <div className="ls-ops-summary"><span><b>{loading?"—":pendingClaims.length}</b> laporan pembayaran menunggu verifikasi</span><Button size="sm" variant="outline" onClick={onOpenFines}>Buka Denda & Pembayaran</Button></div>
    <nav className="ls-ops-tabs" aria-label="Jenis kasus">{tabs.map(item=><Button key={item.key} variant={tab===item.key?"secondary":"ghost"} aria-pressed={tab===item.key} onClick={()=>{setTab(item.key);setSelectedId(null);setQuery("");setStatusFilter("open");setError("");}}>{item.label} ({loading?"—":item.count})</Button>)}</nav>
    <div className="ls-ops-surface">
      <div className="ls-ops-toolbar"><Input type="search" aria-label="Cari kasus" placeholder="Cari buku, anggota, kode atau nomor pinjaman" value={query} onChange={event=>setQuery(event.target.value)}/>{tab!=="denda"&&<select aria-label="Status kasus" value={statusFilter} onChange={event=>setStatusFilter(event.target.value as typeof statusFilter)}><option value="open">Belum selesai</option><option value="closed">Selesai</option><option value="all">Semua status</option></select>}<Button variant="outline" onClick={onCirculation}>{user.role==="owner"?"Pantau pinjaman":"Buka layanan peminjaman"}</Button></div>
      <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Pinjaman</th><th>Buku / anggota</th><th>Kode fisik</th><th>{tab==="denda"?"Jatuh tempo":"Tanggal laporan"}</th><th>{tab==="denda"?"Status":tab==="rusak"?"Tagihan awal":"Kompensasi"}</th><th>Aksi</th></tr></thead><tbody>
       {loading?<tr><td colSpan={6}>Memuat kasus...</td></tr>:error&&!detail?<tr><td colSpan={6}>Data belum dapat dimuat.</td></tr>:tab==="denda"?lateRows.length===0?<tr><td colSpan={6}>Tidak ada pinjaman aktif yang terlambat sesuai pencarian.</td></tr>:lateRows.map(item=><tr key={item.id}><td><code>#{item.id}</code></td><td><strong>{item.title}</strong><small>{item.borrower}</small></td><td>{item.copy_code??"—"}</td><td>{localDate(item.due_at)}</td><td><Badge variant="destructive">Terlambat</Badge></td><td><Button size="sm" variant="outline" onClick={()=>openDetail(item.id)}>Detail</Button></td></tr>):
       tab==="rusak"?damageRows.length===0?<tr><td colSpan={6}>Tidak ada kasus kerusakan sesuai filter.</td></tr>:damageRows.map(item=><tr key={item.id}><td><code>#{item.loan_id}</code></td><td><strong>{item.title}</strong><small>{item.borrower}</small></td><td>{item.old_copy_code}</td><td>{localDate(item.reported_at)}</td><td><strong>{idr(item.amount_idr+item.late_idr)}</strong><small>{item.status==="reported"?"Belum selesai":"Selesai"}</small></td><td><Button size="sm" variant="outline" onClick={()=>openDetail(item.id)}>Detail</Button></td></tr>):
       lossRows.length===0?<tr><td colSpan={6}>Tidak ada kasus kehilangan sesuai filter.</td></tr>:lossRows.map(item=><tr key={item.id}><td><code>#{item.loan_id}</code></td><td><strong>{item.title}</strong><small>{item.borrower}</small></td><td>{item.old_copy_code}</td><td>{localDate(item.reported_at)}</td><td><strong>{item.compensation_idr===null?"Kasus lama":idr(item.compensation_idr)}</strong><small>{item.status==="reported"?"Belum selesai":item.compensation_status==="paid"?"Kompensasi dibayar":"Pengganti diterima"}</small></td><td><Button size="sm" variant="outline" onClick={()=>openDetail(item.id)}>Detail</Button></td></tr>)}
      </tbody></table></div>
    </div>
    <p className="ls-ops-hint">{tab==="denda"?"Saldo terkini diperiksa dari tagihan transaksi, bukan dari tarif contoh.":tab==="rusak"?"Admin melaporkan kondisi saat pengembalian. Owner menyetujui; pembayaran diperiksa sebelum penyelesaian.": "Kompensasi kasus baru Rp150.000 atau pengganti buku asli ber-ISBN sama. Penggantian fisik diproses melalui layanan peminjaman."}</p>
    <details className="ls-ops-help" onToggle={event=>setToolsOpen(event.currentTarget.open)}><summary>QRIS kategori dan pengujian lokal</summary>{toolsOpen&&<><DevLoanTimePanel onChanged={reload}/><StaffPresetQris tab={tab}/></>}</details>
    <Dialog open={!!detail} onOpenChange={value=>{if(!value&&!busy){setSelectedId(null);setError("");}}}>
      <DialogContent className="ls-ops-dialog ls-ops-wide-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
       <DialogTitle>{tab==="denda"?"Detail keterlambatan":tab==="rusak"?"Detail kerusakan":"Detail kehilangan"}</DialogTitle>
       <DialogDescription>{detail?.title??"Rincian kasus"} · {detail?.borrower??"Anggota"}</DialogDescription>
       {error&&<p className="ls-ops-error" role="alert">{error}</p>}
       {lateDetail&&[lateDetail].map(item=><div key={item.id}><dl className="ls-ops-facts"><div><dt>Pinjaman</dt><dd>#{item.id}</dd></div><div><dt>Kode buku</dt><dd>{item.copy_code??"—"}</dd></div><div><dt>Jatuh tempo</dt><dd>{localDate(item.due_at)}</dd></div></dl><StaffCaseQris loanId={item.id} category="denda"/><div className="ls-ops-dialog-actions"><Button onClick={onOpenFines}>Verifikasi pembayaran</Button></div></div>)}
       {damageDetail&&[damageDetail].map(item=><div key={item.id}><dl className="ls-ops-facts"><div><dt>Pinjaman / kode</dt><dd>#{item.loan_id} · {item.old_copy_code}</dd></div><div><dt>Biaya kerusakan</dt><dd>{idr(item.amount_idr)}</dd></div><div><dt>Denda terlambat</dt><dd>{idr(item.late_idr)}</dd></div><div><dt>Tagihan awal</dt><dd>{idr(item.amount_idr+item.late_idr)}</dd></div></dl><div className="ls-ops-detail-note"><strong>Catatan kondisi</strong><p>{item.notes||"Tidak ada catatan"}</p></div>
         {item.status==="reported"?<><StaffCaseQris loanId={item.loan_id} category="rusak"/><p className="ls-ops-hint">Pastikan pembayaran telah terverifikasi. Server akan memeriksa kelayakan penyelesaian sebelum eksemplar ditarik.</p><div className="ls-ops-dialog-actions"><Button variant="outline" onClick={onOpenFines}>Verifikasi pembayaran</Button><Button disabled={busy} onClick={()=>void settle(item.loan_id,"rusak")}>{busy?"Memproses...":"Selesaikan setelah terverifikasi"}</Button></div></>:<p className="ls-ops-hint">Kasus selesai · {localDate(item.settled_at)}</p>}
       </div>)}
       {lossDetail&&[lossDetail].map(item=><div key={item.id}><dl className="ls-ops-facts"><div><dt>Pinjaman / kode</dt><dd>#{item.loan_id} · {item.old_copy_code}</dd></div><div><dt>ISBN edisi</dt><dd>{item.old_isbn}</dd></div><div><dt>Kompensasi tercatat</dt><dd>{item.compensation_idr===null?"Kasus lama":idr(item.compensation_idr)}</dd></div><div><dt>Status</dt><dd>{item.status==="reported"?"Belum selesai":"Selesai"}</dd></div></dl>{item.status==="reported"?<>{item.compensation_status==="open"&&<><StaffCaseQris loanId={item.loan_id} category="hilang"/><div className="ls-ops-dialog-actions"><Button variant="outline" onClick={onOpenFines}>Verifikasi pembayaran</Button><Button disabled={busy} onClick={()=>void settle(item.loan_id,"hilang")}>{busy?"Memproses...":"Selesaikan kompensasi"}</Button></div></>}<p className="ls-ops-hint">Untuk pengganti asli, periksa ISBN dan bukti pembelian melalui layanan peminjaman.</p><Button variant="outline" onClick={onCirculation}>Buka layanan peminjaman</Button></>:<div className="ls-ops-detail-note"><strong>{item.compensation_status==="paid"?"Kompensasi dibayar":"Pengganti diterima"}</strong><p>{item.replacement_copy_code??""} {item.replacement_store??""} {item.purchase_receipt_number??""}</p></div>}</div>)}
      </DialogContent>
    </Dialog>
  </section>;
}
