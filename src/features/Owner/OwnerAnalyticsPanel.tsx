import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../shared/api";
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

function BorrowingChart({ series, period }: { series: Bucket[]; period: Period }) {
  const [selected,setSelected]=useState<string|null>(null);
  const figure=useRef<HTMLElement>(null);
  const [canvasWidth,setCanvasWidth]=useState(900);
  useEffect(()=>{const element=figure.current;if(!element)return;const resize=()=>{const width=Math.max(260,Math.floor(element.clientWidth));setCanvasWidth(previous=>previous===width?previous:width);};const observer=new ResizeObserver(resize);observer.observe(element);resize();return()=>observer.disconnect();},[]);
  const active=series.find(point=>point.key===selected)??series.at(-1);
  const peak = Math.max(0, ...series.map(item => item.count));
  const step = Math.max(1, Math.ceil(peak/4));
  const max = step*4;
  const plotX = 40, plotY = 25, plotH = 140, width = canvasWidth-50;
  const each = width / Math.max(series.length,1);
  const barW = Math.min(48,each * 0.62);
  const labelEvery=Math.max(1,Math.ceil(48/each));
  return <figure ref={figure} className="owner-analytics-plot">
    <div className="ls-chart-inspector" aria-live="polite"><span>{active?dateLabel(active.key,period):"Tidak ada data"}</span><strong>{active?qty(active.count):"—"} <small>buku diserahkan</small></strong></div>
    <svg viewBox={`0 0 ${canvasWidth} 210`} role="group"
      aria-label={`Grafik jumlah buku yang diserahkan dalam ${MODES.find(mode => mode.key === period)?.description}. ${series.map(x => dateLabel(x.key,period) + ": " + x.count).join(", ")}`}>
      {[0,.25,.5,.75,1].map(tick => {
        const y = plotY + plotH - tick * plotH;
        return <g key={tick}>
          <line x1={plotX} y1={y} x2={canvasWidth-10} y2={y} stroke="var(--ls-border)" strokeWidth="1" />
          <text x={plotX - 9} y={y + 4} fill="var(--ls-muted)" fontSize="11" textAnchor="end">{Math.round(max * tick)}</text>
        </g>;
      })}
      {series.map((point,index) => {
        const barHeight = point.count / max * plotH;
        const x = plotX + index * each + (each - barW) / 2;
        const y = plotY + plotH - barHeight;
        return <g key={point.key} className={"ls-chart-point"+(active?.key===point.key?" is-active":"")} role="button" tabIndex={0} aria-label={dateLabel(point.key,period)+": "+point.count+" buku"} aria-pressed={active?.key===point.key} onMouseEnter={()=>setSelected(point.key)} onFocus={()=>setSelected(point.key)} onClick={()=>setSelected(point.key)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelected(point.key);}}}>
          <rect className="ls-chart-hit" x={plotX+index*each} y={plotY} width={each} height={plotH+35} rx="3" fill="transparent"/>
          <title>{dateLabel(point.key,period)}: {point.count} buku dipinjam</title>
          {point.count > 0 && <rect x={x} y={y} width={barW} height={Math.max(2,barHeight)}
            rx="2" fill="var(--ls-blue)" className="ls-chart-bar" />}
          <text x={x + barW / 2} y={Math.max(16,y - 7)} fontSize="11"
            textAnchor="middle" fill="var(--ls-navy)" fontWeight="700">{point.count || ""}</text>
          {(index%labelEvery===0)&&<text x={x + barW / 2} y={192} fill="var(--ls-muted)" fontSize="11" textAnchor="middle">{dateLabel(point.key,period)}</text>}
        </g>;
      })}
    </svg>
    <figcaption>Jumlah buku yang benar-benar diserahkan petugas, bukan jumlah permintaan. Waktu berdasarkan WIB.</figcaption>
    {series.every(item => item.count === 0) && <p className="owner-analytics-empty">Belum ada peminjaman yang diserahkan pada periode ini.</p>}
  </figure>;
}

export default function OwnerAnalyticsPanel({compact=false}:{compact?:boolean}={}) {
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
  const pairs: { label: string; current: number; previous: number; note: string }[] = values ? [
    {label: "Hari ini",current:values.issued_today,previous:values.issued_yesterday,note:"Dibandingkan kemarin"},
    {label: "Minggu ini",current:values.issued_week,previous:values.issued_prev_week,note:"Dibandingkan minggu lalu"},
    {label: "Bulan ini",current:values.issued_month,previous:values.issued_prev_month,note:"Dibandingkan bulan lalu"},
    {label: "Tahun ini",current:values.issued_year,previous:values.issued_prev_year,note:"Dibandingkan tahun lalu"},
  ] : [];
  const popular = data?.top_books ?? [];
  const peak = Math.max(1,...popular.map(item => item.borrow_count));
  return <section className={"owner-analytics"+(compact?" ls-owner-analytics-compact":"")} id="owner-statistik" aria-labelledby="owner-analytics-heading">
    <header className="owner-analytics-heading">
      <div>
        
        <h2 id="owner-analytics-heading">Statistik peminjaman</h2>
        <p>{compact?"Buku yang diserahkan kepada anggota.":"Lihat tren, judul terpopuler, durasi peminjaman, dan buku yang baru masuk."}</p>
      </div>
      <button type="button" className="owner-analytics-refresh" onClick={() => void load()} disabled={loading}>
        {loading ? "Memuat..." : "Perbarui laporan"}
      </button>
    </header>
    {error && <p className="owner-analytics-alert" role="alert">{error}</p>}
    {data && !error && <>
      {!compact&&<div className="owner-analytics-cards">
        {pairs.map(item => <article key={item.label}>
          <small>{item.label}</small>
          <strong>{qty(item.current)}</strong>
          <span>{compare(item.current,item.previous)}</span>
          
        </article>)}
      </div>}
      <div className="owner-analytics-card">
        <header className="owner-analytics-section-head">
          <div><h3>Grafik peminjaman</h3></div>
          <div className="owner-analytics-switch" role="group" aria-label="Pilih periode grafik">
            {MODES.map(mode => <button type="button" key={mode.key}
              aria-pressed={period===mode.key} onClick={() => setPeriod(mode.key)}>
              {mode.label}
            </button>)}
          </div>
        </header>
        <p className="owner-analytics-period">{MODES.find(mode => mode.key === period)?.description}</p>
        <BorrowingChart key={period} series={data.trends[period]} period={period} />
        {!compact&&<div className="owner-analytics-table-wrap">
          <div className="owner-analytics-table-head">
            <strong>Rincian peminjaman · {MODES.find(mode => mode.key === period)?.label}</strong>
            <span>Total <b>{qty(data.trends[period].reduce((total, item) => total + item.count, 0))}</b> buku</span>
          </div>
          <div className="owner-analytics-table-scroll">
            <table className="owner-analytics-table">
              <caption>Rekap buku yang benar-benar diserahkan kepada anggota berdasarkan periode yang dipilih</caption>
              <thead>
                <tr><th scope="col">Periode</th><th scope="col">Jumlah peminjaman</th></tr>
              </thead>
              <tbody>
                {[...data.trends[period]].reverse().map(item => <tr key={item.key}>
                  <th scope="row">{period === "weekly" ? "Pekan " : ""}{dateLabel(item.key,period)}</th>
                  <td>{qty(item.count)} buku</td>
                </tr>)}
              </tbody>
              <tfoot>
                <tr><th scope="row">Total periode ini</th><td>{qty(data.trends[period].reduce((total, item) => total + item.count, 0))} buku</td></tr>
              </tfoot>
            </table>
          </div>
        </div>}
        <div className="owner-analytics-footnotes">
          <span><b>{qty(values?.issued_all_time ?? 0)}</b> total buku diserahkan</span>
          <span><b>{qty(values?.avg_loan_days ?? null)} hari</b> rata-rata durasi dipilih</span>
          <span><b>{qty(values?.avg_actual_days ?? null)} hari</b> rata-rata peminjaman selesai</span>
        </div>
      </div>
      {!compact&&<div className="owner-analytics-columns">
        <section className="owner-analytics-card" aria-labelledby="owner-popular-books">
          <header className="owner-analytics-section-head">
            <div><span>KEBUTUHAN KOLEKSI</span><h3 id="owner-popular-books">Buku paling sering dipinjam</h3></div>
          </header>
          {!popular.length ? <p className="owner-analytics-empty">Belum ada buku yang dipinjam. Statistik muncul setelah buku diserahkan.</p> :
          <div className="owner-analytics-popular">
            {popular.map((book,index) => <div className="owner-analytics-book-row" key={book.id}>
              <span className="owner-analytics-rank">{String(index+1).padStart(2,"0")}</span>
              <div className="owner-analytics-book-main">
                <strong>{book.title}</strong><small>{book.author}</small>
                <div className="owner-analytics-bar" aria-hidden="true"><span style={{width:(book.borrow_count / peak * 100)+"%"}} /></div>
                <small>Rata-rata dipilih {qty(book.avg_requested_days)} hari · aktual {qty(book.avg_actual_days)} hari</small>
              </div>
              <div className="owner-analytics-count"><strong>{book.borrow_count}</strong><small>kali</small></div>
            </div>)}
          </div>}
          <p className="owner-analytics-note">Jumlah dihitung dari transaksi buku yang telah diserahkan. Durasi aktual hanya dari pengembalian yang selesai.</p>
        </section>
        <section className="owner-analytics-card" aria-labelledby="owner-latest-books">
          <header className="owner-analytics-section-head">
            <div><span>DATA KOLEKSI</span><h3 id="owner-latest-books">Buku baru masuk</h3></div>
          </header>
          {!data.latest_books.length ? <p className="owner-analytics-empty">Belum ada buku tercatat.</p> :
            <div className="owner-analytics-added">{data.latest_books.map(book =>
              <div className="owner-analytics-added-row" key={book.id}>
                <div><strong>{book.title}</strong><small>{book.author} · {book.category}</small>
                  <small>Masuk {localTimestamp(book.created_at)}</small></div>
                <span>{book.stock} tersedia</span>
              </div>)}</div>}
          <p className="owner-analytics-note">Daftar berdasarkan tanggal pembuatan judul buku, bukan penambahan eksemplar ke judul lama.</p>
        </section>
      </div>}
    </>}
    {!data && loading && <p className="owner-analytics-empty">Menyiapkan laporan peminjaman...</p>}
  </section>;
}
