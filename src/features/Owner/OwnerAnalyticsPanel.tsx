import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import {Button} from "../../components/ui/button";
import {borrowingScale} from "./borrowingScale";
import "./OwnerAnalyticsPanel.css";

type Bucket = { key: string; count: number };
type Period = "daily" | "weekly" | "monthly" | "yearly";
type Overview = {
  issued_today: number; issued_yesterday: number;
  issued_week: number; issued_prev_week: number;
  issued_month: number; issued_prev_month: number;
  issued_year: number; issued_prev_year: number;
  issued_all_time: number; active_loans: number;
  pending_loans: number; overdue_loans: number;
  avg_loan_days: number | null; avg_actual_days: number | null;
};
type TopBook = {
  id: number; title: string; author: string;
  borrow_count: number; avg_requested_days: number | null; avg_actual_days: number | null;
};
type AddedBook = {
  id: number; title: string; author: string; isbn: string;
  category: string; stock: number; created_at: string;
};
type Analytics = {
  timezone: string;
  overview: Overview;
  trends: Record<Period, Bucket[]>;
  top_books: TopBook[];
  latest_books: AddedBook[];
};
const MODES: { key: Period; label: string; description: string }[] = [
  { key: "daily", label: "Harian", description: "7 hari terakhir" },
  { key: "weekly", label: "Mingguan", description: "8 minggu terakhir" },
  { key: "monthly", label: "Bulanan", description: "12 bulan terakhir" },
  { key: "yearly", label: "Tahunan", description: "5 tahun terakhir" },
];
const decimal = (value: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value);
const qty = (value: number | null) => value === null ? "—" : decimal(value);
const compare = (current: number, previous: number) => {
  const difference = current - previous;
  if (difference === 0) return "Sama dengan periode sebelumnya";
  return `${difference > 0 ? "+" : ""}${decimal(difference)} dari periode sebelumnya`;
};
const dateLabel = (key: string, period: Period) => {
  if (period === "yearly") return key;
  const date = new Date((period === "monthly" ? key + "-01" : key) + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return key;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: period === "monthly" ? undefined : "numeric",
    month: "short",
    year: period === "monthly" && key.endsWith("-01") ? "2-digit" : undefined,
  }).format(date);
};
const localTimestamp = (value: string) => {
  const date = new Date(value.replace(" ", "T") + (value.endsWith("Z") ? "" : "Z"));
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric",
  }).format(date);
};

function BorrowingChart({series,period}:{series:Bucket[];period:Period}){
 const {ceiling,ticks}=borrowingScale(series);
 const total=series.reduce((sum,item)=>sum+item.count,0);
 if(!total)return <div className="owner-chart-empty" role="status"><strong>Belum ada peminjaman</strong><p>Tidak ada buku yang diserahkan pada periode ini.</p></div>;
 return <figure className="owner-analytics-plot">
  <div className="owner-chart-scroll">
   <div className="owner-chart" style={{minWidth:Math.max(280,series.length*48+35)}} role="img" aria-label={"Jumlah buku diserahkan: "+series.map(item=>dateLabel(item.key,period)+": "+item.count).join(", ")}>
    <div className="owner-chart-axis" aria-hidden="true">{ticks.map(tick=><span key={tick}>{qty(tick)}</span>)}</div>
    <div className="owner-chart-plot" style={{gridTemplateColumns:"repeat("+series.length+", minmax(0,1fr))"}}>
     <div className="owner-chart-grid" aria-hidden="true">{ticks.map(tick=><span key={tick}/>)}</div>
     {series.map(item=><div className="owner-chart-point" key={item.key} title={dateLabel(item.key,period)+" · "+item.count+" buku"}>
      <div className="owner-chart-bar-track"><div className="owner-chart-bar" style={{height:(item.count/ceiling*100)+"%"}} data-zero={item.count===0}><span>{qty(item.count)}</span></div></div>
      <div className="owner-chart-label">{dateLabel(item.key,period)}</div>
     </div>)}
    </div>
   </div>
  </div>
  <figcaption>Buku yang diserahkan kepada anggota · WIB</figcaption>
 </figure>;
}

export default function OwnerAnalyticsPanel({compact=false,onFullReport}:{compact?:boolean;onFullReport?:()=>void}={}) {
  const [data,setData] = useState<Analytics | null>(null);
  const [period,setPeriod] = useState<Period>("daily");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);setError("");
    try {
      const result = await api<Analytics>("/api/owner/analytics");
      if (!result.data) throw Error("Respons analitik tidak lengkap.");
      setData(result.data);
    } catch(cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mengambil laporan.");
    } finally {setLoading(false);}
  },[]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const onApproved = () => { void load(); };
    window.addEventListener("ls-book-approval-updated", onApproved);
    return () => window.removeEventListener("ls-book-approval-updated", onApproved);
  }, [load]);

  const values = data?.overview;
  const popular=data?.top_books??[];
  const activeMode=MODES.find(mode=>mode.key===period);
  const total=data?data.trends[period].reduce((sum,item)=>sum+item.count,0):0;
  return <section className={"owner-analytics"+(compact?" owner-analytics-compact":"")} id="owner-statistik" aria-labelledby="owner-analytics-heading">
   <header className="owner-analytics-heading"><div><h2 id="owner-analytics-heading">{compact?"Aktivitas peminjaman":"Laporan Peminjaman"}</h2><p>Rekap serah terima buku, berdasarkan waktu WIB.</p></div>{compact&&onFullReport?<Button variant="ghost" size="sm" onClick={onFullReport}>Laporan lengkap</Button>:<Button variant="outline" type="button" disabled={loading} onClick={()=>void load()}>{loading?"Memuat...":"Perbarui"}</Button>}</header>
   {error&&<p className="owner-analytics-alert" role="alert">{error}</p>}
   {data&&values&&!error&&<>
    <div className="owner-report-layout">
     <section className="owner-analytics-card">
      <header className="owner-analytics-section-head"><div><h3>Tren peminjaman</h3><p>{activeMode?.description}</p></div><div className="owner-analytics-switch" role="group" aria-label="Pilih periode grafik">{MODES.map(mode=><button key={mode.key} type="button" aria-pressed={period===mode.key} onClick={()=>setPeriod(mode.key)}>{mode.label}</button>)}</div></header>
      <div className="owner-chart-total"><strong>{qty(total)}</strong><span>buku diserahkan</span></div>
      <BorrowingChart series={data.trends[period]} period={period}/>
      <details className="owner-analytics-table-wrap">
       <summary>Rincian per periode</summary>
       <div className="owner-analytics-table-scroll"><table className="owner-analytics-table"><caption>Rekap serah terima</caption><thead><tr><th scope="col">Periode</th><th scope="col">Jumlah peminjaman</th></tr></thead><tbody>{[...data.trends[period]].reverse().map(item=><tr key={item.key}><th scope="row">{period==="weekly"?"Pekan ":""}{dateLabel(item.key,period)}</th><td>{qty(item.count)}</td></tr>)}</tbody><tfoot><tr><th scope="row">Total</th><td>{qty(total)}</td></tr></tfoot></table></div>
      </details>
     </section>
     {!compact&&<aside className="owner-analytics-card owner-report-metrics"><h3>Ringkasan transaksi</h3>
      <dl>{[["Hari ini",values.issued_today,values.issued_yesterday],["Minggu ini",values.issued_week,values.issued_prev_week],["Bulan ini",values.issued_month,values.issued_prev_month],["Tahun ini",values.issued_year,values.issued_prev_year]].map(([label,current,previous])=><div key={label}><dt>{label}<small>{compare(Number(current),Number(previous))}</small></dt><dd>{qty(Number(current))}</dd></div>)}</dl>
      <dl className="owner-report-duration"><div><dt>Total sejak awal</dt><dd>{qty(values.issued_all_time)}</dd></div><div><dt>Durasi pilihan rata-rata</dt><dd>{values.avg_loan_days===null?"—":qty(values.avg_loan_days)+" hari"}</dd></div><div><dt>Durasi aktual rata-rata</dt><dd>{values.avg_actual_days===null?"—":qty(values.avg_actual_days)+" hari"}</dd></div></dl>
     </aside>}
    </div>
    {!compact&&<><section className="owner-report-data"><h3>Buku paling sering dipinjam</h3>
     <div className="owner-analytics-table-scroll"><table className="owner-analytics-table"><thead><tr><th>Judul / penulis</th><th>Jumlah pinjam</th><th>Durasi dipilih</th><th>Durasi aktual</th></tr></thead><tbody>{popular.length?popular.map(book=><tr key={book.id}><th scope="row">{book.title}<small>{book.author}</small></th><td>{qty(book.borrow_count)}</td><td>{book.avg_requested_days===null?"—":qty(book.avg_requested_days)+" hari"}</td><td>{book.avg_actual_days===null?"—":qty(book.avg_actual_days)+" hari"}</td></tr>):<tr><td colSpan={4}>Belum ada buku yang dipinjam.</td></tr>}</tbody></table></div>
    </section>
    <section className="owner-report-data"><h3>Buku baru masuk</h3>
     <div className="owner-analytics-table-scroll"><table className="owner-analytics-table"><thead><tr><th>Judul / penulis</th><th>Kategori</th><th>Masuk</th><th>Stok tersedia</th></tr></thead><tbody>{data.latest_books.length?data.latest_books.map(book=><tr key={book.id}><th scope="row">{book.title}<small>{book.author}</small></th><td>{book.category}</td><td>{localTimestamp(book.created_at)}</td><td>{qty(book.stock)}</td></tr>):<tr><td colSpan={4}>Belum ada buku tercatat.</td></tr>}</tbody></table></div>
    </section></>}
   </>}
   {!data&&loading&&<p className="owner-analytics-empty" role="status">Memuat laporan...</p>}
  </section>;
}
