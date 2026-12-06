import {useCallback,useEffect,useState} from "react";
import {api} from "../../shared/api";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";

type Row={
  id:number;status:string;title:string;author:string;cover_url:string|null;
  borrower:string;borrower_email:string;copy_code:string|null;rack_code:string|null;
  rack_name:string|null;approved_at:number|null;due_at:number|null;returned_at:number|null;
  overdue:boolean;late_idr:number;damage_idr:number;loss_idr:number;total_idr:number;
  verified_idr:number;pending_idr:number;balance_idr:number;damage_approval_pending:boolean;
  test_duration_minutes:2|null;
};
type Overview={total:number;pending:number;active:number;overdue:number};
type ResponseInfo={total?:number;overview?:Overview;calculated_at?:number};
const status=(row:Row)=>row.damage_approval_pending?"Kerusakan menunggu Owner":
  row.status==="pending"?(row.approved_at?"Menunggu penyerahan":"Menunggu ACC"):
  row.status==="active"?(row.overdue?"Terlambat":"Sedang dipinjam"):
  row.status==="returned"?"Dikembalikan":row.status==="cancelled"?"Dibatalkan":"Ditolak";
const payment=(row:Row)=>row.damage_approval_pending?"Menunggu persetujuan":
  row.pending_idr>0?"Pembayaran perlu diverifikasi":
  row.balance_idr>0?"Belum lunas":row.total_idr>0?"Lunas":
  row.status==="active"?"Belum kena denda":"Tidak ada tagihan";
export default function OwnerLoansPage({
  onBack,onOpenFines
}:{onBack:()=>void;onOpenFines:()=>void}){
  const [query,setQuery]=useState("");
  const [search,setSearch]=useState("");
  const [rows,setRows]=useState<Row[]>([]);
  const [summary,setSummary]=useState<Overview|null>(null);
  const [total,setTotal]=useState(0);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [filter,setFilter]=useState("all");
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const load=useCallback(async (term:string,offset=0)=>{
    setLoading(true);setError("");
    try{
      const result=await api<Row[]>("/api/owner/member-loans?search="+
        encodeURIComponent(term)+"&offset="+offset) as Awaited<ReturnType<typeof api<Row[]>>>&ResponseInfo;
      setRows(old=>offset>0?[...old,...(result.data??[])]:result.data??[]);
      setSummary(result.overview??null);setTotal(result.total??0);
    }catch(cause){setError(cause instanceof Error?cause.message:"Monitoring peminjaman gagal dimuat.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load(search);},[search,load]);
  const shown=rows.filter(row=>filter==="all"||
    filter==="pending"&&row.status==="pending"||
    filter==="active"&&row.status==="active"||
    filter==="overdue"&&row.overdue||
    filter==="billed"&&row.balance_idr>0||
    filter==="review"&&(row.pending_idr>0||row.damage_approval_pending)||
    filter==="returned"&&row.status==="returned");
  const selected=rows.find(row=>row.id===selectedId);
  return <section className="ls-ops" aria-labelledby="owner-loans-title">
    <header className="ls-ops-heading"><div><h1 id="owner-loans-title">Pantau Peminjaman</h1><p>Lihat transaksi anggota, lokasi buku, tenggat dan status pembayaran.</p></div><div className="ls-ops-actions"><Button variant="outline" onClick={onBack}>Dashboard</Button><Button variant="outline" onClick={onOpenFines}>Denda & Pembayaran</Button></div></header>
    <div className="ls-ops-summary"><span><b>{summary?.total??"—"}</b> transaksi</span><span><b>{summary?.pending??"—"}</b> menunggu</span><span><b>{summary?.active??"—"}</b> dipinjam</span><span><b>{summary?.overdue??"—"}</b> terlambat</span></div>
    {error&&<p role="alert" className="ls-ops-error">{error}</p>}
    <nav className="ls-ops-tabs" aria-label="Status pinjaman">{([["all","Semua"],["pending","Menunggu"],["active","Dipinjam"],["overdue","Terlambat"],["billed","Ada tagihan"],["review","Perlu diperiksa"],["returned","Dikembalikan"]] as const).map(([id,label])=><Button key={id} variant={filter===id?"secondary":"ghost"} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</Button>)}</nav>
    <div className="ls-ops-surface">
     <form className="ls-ops-toolbar" onSubmit={event=>{event.preventDefault();setFilter("all");if(search===query.trim())void load(search);else setSearch(query.trim());}}>
      <Input type="search" maxLength={80} aria-label="Cari anggota, judul, kode atau nomor transaksi" placeholder="Cari anggota, judul, kode atau nomor (mis. REXXAZSTORE)" value={query} onChange={event=>setQuery(event.target.value)}/><Button type="submit" disabled={loading}>Cari</Button><Button type="button" variant="outline" disabled={loading} onClick={()=>void load(search)}>Perbarui</Button>
     </form>
     <div className="ls-ops-scroll"><table className="ls-ops-table"><thead><tr><th>Transaksi</th><th>Buku / anggota</th><th>Eksemplar / rak</th><th>Jatuh tempo</th><th>Status</th><th>Sisa tagihan</th><th>Aksi</th></tr></thead><tbody>
      {loading&&rows.length===0?<tr><td colSpan={7}>Memuat transaksi...</td></tr>:shown.length===0?<tr><td colSpan={7}>{error?"Data gagal dimuat.":"Tidak ada transaksi sesuai filter."}</td></tr>:shown.map(row=><tr key={row.id}><td><code>#{row.id}</code></td><td><strong>{row.title}</strong><small>{row.borrower}</small></td><td><code>{row.copy_code??"—"}</code><small>{row.rack_code??"Belum ditempatkan"}</small></td><td>{localDate(row.due_at)}</td><td><Badge variant={row.overdue?"destructive":"outline"}>{status(row)}</Badge>{row.test_duration_minutes===2&&<small>Uji lokal</small>}</td><td><strong>{idr(row.balance_idr)}</strong><small>{payment(row)}</small></td><td><Button size="sm" variant="outline" onClick={()=>setSelectedId(row.id)}>Detail</Button></td></tr>)}
     </tbody></table></div>
     <div className="ls-ops-pagination"><span>{shown.length} ditampilkan · {rows.length} dari {total} dimuat</span>{rows.length<total&&<Button variant="outline" size="sm" disabled={loading} onClick={()=>void load(search,rows.length)}>{loading?"Memuat...":"Muat transaksi berikutnya"}</Button>}</div>
    </div>
    <p className="ls-ops-hint">Filter berlaku pada transaksi yang sudah dimuat. Gunakan pencarian untuk riwayat lama.</p>
    <Dialog open={!!selected} onOpenChange={open=>{if(!open)setSelectedId(null);}}><DialogContent className="ls-ops-dialog ls-ops-wide-dialog"><DialogTitle>{selected?"Pinjaman #"+selected.id:"Detail pinjaman"}</DialogTitle><DialogDescription>{selected?status(selected):"Detail transaksi anggota"}</DialogDescription>
     {selected&&<><h3 className="ls-ops-detail-title">{selected.title}</h3><p className="ls-ops-hint">{selected.author} · {selected.borrower} · {selected.borrower_email}</p><dl className="ls-ops-facts">
     {Object.entries({"Kode LSB":selected.copy_code??"Belum diserahkan","Rak":selected.rack_code?selected.rack_code+" · "+(selected.rack_name??""):"Belum ditempatkan","Jatuh tempo":localDate(selected.due_at),"Dikembalikan":localDate(selected.returned_at),"Pembayaran":payment(selected),"Denda telat":idr(selected.late_idr),"Biaya rusak":idr(selected.damage_idr),"Kompensasi hilang":idr(selected.loss_idr),"Total tagihan":idr(selected.total_idr),"Terverifikasi":idr(selected.verified_idr),"Menunggu verifikasi":idr(selected.pending_idr),"Sisa tagihan":idr(selected.balance_idr)}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>{selected.test_duration_minutes===2&&<p className="ls-ops-hint">Pinjaman uji 2 menit; denda dummy tetap Rp20.000 setelah tenggat.</p>}</>}
     <div className="ls-ops-dialog-actions"><Button variant="outline" onClick={()=>setSelectedId(null)}>Tutup</Button><Button onClick={onOpenFines}>Denda & Pembayaran</Button></div>
    </DialogContent></Dialog>
  </section>;
}
