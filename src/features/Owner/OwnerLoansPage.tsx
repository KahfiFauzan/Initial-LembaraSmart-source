import {useCallback,useEffect,useState} from "react";
import {api} from "../../shared/api";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import "./OwnerLoansPage.css";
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
  return <section className="owner-loans-page">
    <header className="owner-loans-head">
      <div><span>KHUSUS OWNER / MONITORING</span><h2>Pantau Peminjaman</h2>
        <p>Lihat siapa meminjam buku, lokasinya, tenggat dan denda.
          Owner tidak mengajukan pinjaman; penyerahan dan pengembalian dikerjakan Admin.</p></div>
      <div className="owner-loans-actions">
        <button type="button" onClick={onBack}>Dashboard Owner</button>
        <button type="button" onClick={onOpenFines}>Denda &amp; Verifikasi</button>
        <button type="button" disabled={loading} onClick={()=>void load(search)}>Perbarui</button>
      </div>
    </header>
    <div className="owner-loans-stats">
      <article><small>Seluruh transaksi</small><strong>{summary?.total??"—"}</strong></article>
      <article><small>Menunggu</small><strong>{summary?.pending??"—"}</strong></article>
      <article><small>Dipinjam</small><strong>{summary?.active??"—"}</strong></article>
      <article><small>Terlambat</small><strong>{summary?.overdue??"—"}</strong></article>
    </div>
    <form className="owner-loans-search" onSubmit={event=>{
      event.preventDefault();setFilter("all");
      if(search===query.trim())void load(search);else setSearch(query.trim());
    }}>
      <label htmlFor="owner-loans-search-input">Cari nama anggota, email, judul, kode buku atau nomor transaksi</label>
      <div><input id="owner-loans-search-input" type="search" maxLength={80}
        value={query} onChange={event=>setQuery(event.target.value)}
        placeholder="Contoh: REXXAZSTORE"/>
        <button type="submit">Cari</button></div>
    </form>
    <div className="owner-loans-tabs">
      {([
        ["all","Semua"],["pending","Menunggu"],["active","Dipinjam"],
        ["overdue","Terlambat"],["billed","Ada tagihan"],
        ["review","Perlu diperiksa"],["returned","Dikembalikan"]
      ] as const).map(([id,label])=><button type="button" key={id}
        aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}
    </div>
    <p className="owner-loans-note">{shown.length} dari {total} transaksi ditemukan.
      Filter berlaku pada transaksi yang sudah dimuat; gunakan pencarian untuk riwayat lama.</p>
    {error&&<p role="alert" className="owner-loans-error">{error}</p>}
    {!shown.length?<p className="owner-loans-empty">{loading?"Memuat transaksi...":
      "Belum ada transaksi yang cocok. Periksa nama anggota atau database lokal/remote."}</p>:
      <div className="owner-loans-list">{shown.map(row=><article key={row.id} className="owner-loans-item">
        <div className="owner-loans-title">
          <div><strong>{row.title}</strong><small>{row.author} · Transaksi #{row.id}</small>
            <p>Anggota: <b>{row.borrower}</b> · {row.borrower_email}</p></div>
          <span>{status(row)}</span>
        </div>
        <dl>
          <div><dt>Kode LSB</dt><dd>{row.copy_code??"Belum diserahkan"}</dd></div>
          <div><dt>Rak asal</dt><dd>{row.rack_code?(row.rack_code+" · "+(row.rack_name??"")):"Belum ditempatkan"}</dd></div>
          <div><dt>Jatuh tempo</dt><dd>{localDate(row.due_at)}</dd></div>
          <div><dt>Status pembayaran</dt><dd>{payment(row)}</dd></div>
          <div><dt>Denda telat</dt><dd>{idr(row.late_idr)}</dd></div>
          <div><dt>Sisa tagihan</dt><dd>{idr(row.balance_idr)}</dd></div>
          {row.pending_idr>0&&<div><dt>Menunggu verifikasi</dt><dd>{idr(row.pending_idr)}</dd></div>}
        </dl>
        {row.test_duration_minutes===2&&<p className="owner-loans-trial">Pinjaman uji 2 menit, denda dummy tetap Rp20.000 setelah tenggat.</p>}
      </article>)}</div>}
    {rows.length<total&&<button type="button" className="owner-loans-more" disabled={loading}
      onClick={()=>void load(search,rows.length)}>Muat 80 transaksi berikutnya</button>}
  </section>;
}
