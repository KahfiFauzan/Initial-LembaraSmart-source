import {useCallback,useEffect,useState} from "react";
import {api,jsonRequest} from "../../shared/api";
import type {User} from "../../shared/types";
import type {Loan,DamageCase,LossCase,PaymentClaim} from "../PeminjamanBuku/memberTypes";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import LibraryFines from "../PeminjamanBuku/LibraryFines";
import StaffPresetQris from "./StaffPresetQris";
import StaffCaseQris from "./StaffCaseQris";
import DevLoanTimePanel from "./DevLoanTimePanel";
import "../PeminjamanBuku/PeminjamanBukuPage.css";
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
export default function StaffIncidentDesk({user,onCirculation}:{
  user:User;onCirculation:()=>void;
}) {
  const [data,setData]=useState<DeskData>(empty);
  const [open,setOpen]=useState(false);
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
      await reload();
    }catch(cause){setError(cause instanceof Error?cause.message:"Kasus belum dapat diselesaikan.");}
    finally{setBusy(false);}
  }

  const pendingClaims=data.claims.filter(claim=>claim.status==="submitted");
  const openDamages=data.damages.filter(item=>item.status==="reported");
  const openLosses=data.losses.filter(item=>item.status==="reported");
  const overdue=data.loans.filter(item=>item.status==="active"&&item.due_at!==null&&item.due_at<Date.now());
  const tabs:{key:DeskTab;label:string;count:number}[]=[
    {key:"denda",label:"Denda & QRIS",count:pendingClaims.length+overdue.length},
    {key:"rusak",label:"Buku Rusak",count:openDamages.length},
    {key:"hilang",label:"Buku Hilang",count:openLosses.length}
  ];

  const openDesk=(target:DeskTab)=>{
    setTab(target);setOpen(true);setError("");setNotice("");
  };

  return <section className="ls-incidents" aria-labelledby="ls-incidents-title">
    <div className="ls-incidents-heading">
      <div><span>OPERASIONAL PERPUSTAKAAN · ADMIN &amp; OWNER</span>
        <h2 id="ls-incidents-title">Denda, buku rusak, dan buku hilang</h2>
        <p>Admin dan Owner bisa memeriksa kasus, pembayaran, dan QRIS kategori
          yang sudah siap dipakai tanpa Generate berulang kali. Owner tetap
          memiliki hak menyetujui kerusakan dan memantau statistik.</p></div>
      <button type="button" className="ls-incidents-toggle" aria-expanded={open}
        onClick={()=>setOpen(!open)}>{open?"Tutup pekerjaan":"Buka meja kerja"}</button>
    </div>
    <div className="ls-incidents-stats">
      <button type="button" onClick={()=>openDesk("denda")}>
        <small>Tagihan perlu tindak lanjut</small>
        <strong>{loading?"—":pendingClaims.length+overdue.length}</strong><span>Laporan bayar &amp; terlambat</span>
      </button>
      <button type="button" onClick={()=>openDesk("rusak")}>
        <small>Buku rusak</small><strong>{loading?"—":openDamages.length}</strong>
        <span>Kasus belum selesai</span>
      </button>
      <button type="button" onClick={()=>openDesk("hilang")}>
        <small>Buku hilang</small><strong>{loading?"—":openLosses.length}</strong>
        <span>Kompensasi Rp150.000 / buku asli</span>
      </button>
    </div>
    {error&&<p className="ls-incidents-error" role="alert">{error}</p>}
    {notice&&<p className="ls-incidents-success" role="status">{notice}</p>}
    {open&&<div className="ls-incidents-workspace">
      <DevLoanTimePanel onChanged={reload}/>
      <nav className="ls-incidents-tabs" aria-label="Jenis pekerjaan">
        {tabs.map(item=><button type="button" key={item.key}
          className={tab===item.key?"is-active":""}
          aria-pressed={tab===item.key} onClick={()=>setTab(item.key)}>
          {item.label}<small>{loading?"…":item.count}</small>
        </button>)}
        <button type="button" className="ls-incidents-refresh" disabled={loading||busy}
          onClick={()=>void reload()}>{loading?"Memuat...":"Perbarui"}</button>
      </nav>

      <StaffPresetQris tab={tab}/>

      {tab==="denda"&&<section className="ls-incidents-section" aria-label="Verifikasi denda anggota">
        <div className="ls-incidents-intro">
          <strong>Pembayaran tidak lunas otomatis</strong>
          <p>Cocokkan bukti pembayaran dengan mutasi QRIS merchant sebelum menandai
            klaim terverifikasi. Kasus yang sudah dibayar dapat diselesaikan di tab Rusak/Hilang.</p>
        </div>
        {overdue.length>0&&<div className="ls-incidents-overdue">
          <strong>Pinjaman yang sedang terlambat ({overdue.length})</strong>
          <p>Nominal untuk setiap anggota mengikuti sisa denda terbaru di D1.
            Buka QRIS tagihan di bawah tanpa Generate manual.</p>
          <div className="ls-incidents-list">{overdue.map(item=>
            <article key={item.id}>
              <div className="ls-incidents-row-title">
                <strong>{item.title}</strong><small>#{item.id}</small>
              </div>
              <p>{item.borrower} · Kode {item.copy_code??"Belum ada kode"}
                · Tenggat: {localDate(item.due_at)}</p>
              <StaffCaseQris loanId={item.id} category="denda"/>
            </article>)}</div>
        </div>}
        <LibraryFines user={user} loans={data.loans}/>
      </section>}

      {tab==="rusak"&&<section className="ls-incidents-section" aria-label="Penanganan buku rusak">
        <div className="ls-incidents-intro">
          <strong>Rusak: catat kondisi → persetujuan Owner → bayar → selesai</strong>
          <p>Biaya untuk laporan kerusakan baru adalah Rp150.000 ditambah denda terlambat jika ada. Kasus lama tetap memakai nominal yang telah tercatat.
            Admin mengajukan, Owner menyetujui, dan keduanya boleh menyelesaikan
            setelah pembayaran terverifikasi.</p>
          <button type="button" onClick={onCirculation}>{user.role==="owner"?"Pantau pinjaman & kasus":"Scan kartu & catat kerusakan"}</button>
        </div>
        {!openDamages.length?<p className="ls-incidents-empty">Tidak ada kasus kerusakan yang menunggu penyelesaian.</p>:
        <div className="ls-incidents-list">{openDamages.map(item=><article key={item.id}>
          <div className="ls-incidents-row-title"><strong>{item.title}</strong><small>#{item.loan_id}</small></div>
          <p>{item.borrower} · Kode {item.old_copy_code}</p>
          <dl><div><dt>Kerusakan</dt><dd>{idr(item.amount_idr)}</dd></div>
            <div><dt>Telat</dt><dd>{idr(item.late_idr)}</dd></div>
            <div><dt>Tagihan</dt><dd>{idr(item.amount_idr+item.late_idr)}</dd></div></dl>
          <p>Catatan: {item.notes}</p>
          <StaffCaseQris loanId={item.loan_id} category="rusak"/>
          <button type="button" disabled={busy} onClick={()=>void settle(item.loan_id,"rusak")}>
            Selesaikan setelah pembayaran terverifikasi
          </button>
        </article>)}</div>}
      </section>}

      {tab==="hilang"&&<section className="ls-incidents-section" aria-label="Penanganan buku hilang">
        <div className="ls-incidents-intro">
          <strong>Hilang: kompensasi tetap {idr(150_000)} atau buku asli</strong>
          <p>Nominal otomatis muncul setelah laporan kehilangan dicatat. Anggota boleh
            mengganti dengan buku asli ber-ISBN sama atau membayar Rp150.000.
            Jika buku pengganti diterima, kompensasi uang dibatalkan.
            Pembayaran harus diverifikasi di tab Denda lebih dahulu.</p>
          <button type="button" onClick={onCirculation}>{user.role==="owner"?"Pantau pinjaman & kasus":"Scan kartu & laporkan buku hilang"}</button>
        </div>
        {!openLosses.length?<p className="ls-incidents-empty">Tidak ada kasus kehilangan yang menunggu penyelesaian.</p>:
        <div className="ls-incidents-list">{openLosses.map(item=><article key={item.id}>
          <div className="ls-incidents-row-title"><strong>{item.title}</strong><small>#{item.loan_id}</small></div>
          <p>{item.borrower} · Kode {item.old_copy_code} · ISBN {item.old_isbn}</p>
          <dl><div><dt>Kompensasi hilang</dt>
            <dd>{item.compensation_idr?idr(item.compensation_idr):"Kasus sebelum kebijakan Rp150.000"}</dd></div>
            <div><dt>Status</dt><dd>{item.compensation_status==="open"?"Belum selesai":"Penggantian asli"}</dd></div></dl>
          {item.compensation_status==="open"?<>
            <StaffCaseQris loanId={item.loan_id} category="hilang"/>
            <button type="button" disabled={busy} onClick={()=>void settle(item.loan_id,"hilang")}>
              Selesaikan kompensasi setelah bayar diverifikasi
            </button>
            <p className="ls-incidents-help">Alternatif: terima buku pengganti asli di Sirkulasi
              dengan memeriksa ISBN, kualitas cetak, dan nota pembelian.</p>
          </>:<p className="ls-incidents-help">Kasus lama: selesaikan penggantian buku asli melalui Sirkulasi.</p>}
        </article>)}</div>}
      </section>}
    </div>}
  </section>;
}
