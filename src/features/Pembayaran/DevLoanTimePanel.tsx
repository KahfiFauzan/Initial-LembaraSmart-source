import {useCallback,useEffect,useState} from "react";
import {api,jsonRequest} from "../../shared/api";
import {idr,localDate} from "../PeminjamanBuku/memberTypes";
import "./DevLoanTimePanel.css";

type TestLoan={
  id:number;title:string;borrower:string;due_at:number|null;
  original_due_at:number|null;simulated:boolean;editable:boolean;
  current_late_idr:number;issued_at:number|null;
};
type TestMode="due_in_5_minutes"|"overdue_5_minutes"|"day-0"|"day-1"|"day-3"|"day-5"|"day-7"|"day-11";
const modes:{value:TestMode;label:string}[]=[
  {value:"due_in_5_minutes",label:"Jatuh tempo 5 menit lagi (denda Rp50.000 setelah lewat)"},
  {value:"overdue_5_minutes",label:"Sudah telat 5 menit (langsung denda Rp50.000)"},
  {value:"day-0",label:"Tepat waktu (tidak ada denda)"},
  {value:"day-1",label:"Sudah telat 1 hari (Rp50.000)"},
  {value:"day-3",label:"Sudah telat 3 hari (Rp100.000)"},
  {value:"day-5",label:"Sudah telat 5 hari (Rp150.000)"},
  {value:"day-7",label:"Sudah telat 7 hari (Rp200.000)"},
  {value:"day-11",label:"Sudah telat 11 hari (Rp250.000 maksimum)"}
];
const DAY=86_400_000;
const isLocal=()=>{
  if(typeof window==="undefined")return false;
  return ["localhost","127.0.0.1","[::1]"].includes(window.location.hostname.toLowerCase());
};
function estimate(due:number|null,now:number){
  if(!due||now<=due)return 0;
  return Math.min(250_000,Math.ceil((now-due)/(2*DAY))*50_000);
}
function countdown(due:number,now:number){
  const left=Math.max(0,Math.ceil((due-now)/1000));
  const minutes=Math.floor(left/60);
  const seconds=String(left%60).padStart(2,"0");
  return minutes+":"+seconds;
}

export default function DevLoanTimePanel({onChanged}:{onChanged:()=>Promise<void>}){
  const [loans,setLoans]=useState<TestLoan[]>([]);
  const [loanId,setLoanId]=useState("");
  const [mode,setMode]=useState<TestMode>("due_in_5_minutes");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [now,setNow]=useState(Date.now());
  const local=isLocal();

  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const response=await api<TestLoan[]>("/api/dev/loan-time");
      const rows=response.data??[];
      setLoans(rows);
      setLoanId(previous=>rows.some(item=>String(item.id)===previous)?
        previous:String(rows[0]?.id??""));
      setError("");
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Tidak dapat memuat pinjaman lokal.");
    }finally{setLoading(false);}
  },[]);
  useEffect(()=>{
    if(!local)return;
    void load();
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[local,load]);

  if(!local)return null;
  const selected=loans.find(loan=>String(loan.id)===loanId)??null;
  const balance=selected?estimate(selected.due_at,now):0;
  const remaining=selected?.due_at&&selected.due_at>now?
    countdown(selected.due_at,now):null;

  async function post(action:"simulate"|"restore"){
    if(!selected||busy)return;
    if(!selected.editable){
      setError("Transaksi memiliki pembayaran atau kasus; simulasi dilarang.");
      return;
    }
    const verb=action==="restore"?"pulihkan tanggal asli":
      "ubah tenggat untuk simulasi "+modes.find(item=>item.value===mode)?.label;
    if(!window.confirm("Khusus database lokal: "+verb+
      " pada #"+selected.id+" — "+selected.title+"? "+
      "Jangan lakukan pengembalian sebelum kamu yakin dengan kondisi tes."))return;
    setBusy(true);setError("");setNotice("");
    try{
      const parameters=mode==="due_in_5_minutes"||mode==="overdue_5_minutes"?
        {five_minutes_mode:mode}:
        {days_late:Number(mode.slice(4))};
      const result=await api("/api/dev/loan-time",jsonRequest("POST",{
        loan_id:selected.id,action,...(action==="simulate"?parameters:{})
      }));
      setNotice(result.message??"Tanggal jatuh tempo lokal diperbarui.");
      await load();
      await onChanged();
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Simulasi tidak berhasil.");
    }finally{setBusy(false);}
  }

  return <details className="ls-dev-time-panel">
    <summary>Mode Uji Lokal · Percepat waktu peminjaman (5 menit / denda)</summary>
    <div className="ls-dev-time-inner">
      <p><strong>Hanya localhost.</strong> Gunakan akun Owner/Admin untuk
        mencoba keterlambatan tanpa mengubah tanggal Windows atau D1 online.
        Tanggal asli disimpan saat pertama kali disimulasikan.</p>
      {error&&<p className="ls-incidents-error" role="alert">{error}</p>}
      {notice&&<p className="ls-incidents-success" role="status">{notice}</p>}
      {loading?<p>Memuat pinjaman aktif...</p>:
      !loans.length?<p>Belum ada buku berstatus sedang dipinjam. Serahkan
        buku terlebih dahulu melalui Sirkulasi untuk mengujinya.</p>:
      <div className="ls-dev-time-form">
        <label htmlFor="ls-dev-time-loan">Transaksi yang akan diuji</label>
        <select id="ls-dev-time-loan" value={loanId}
          disabled={busy} onChange={e=>{setLoanId(e.target.value);setNotice("");}}>
          {loans.map(loan=><option key={loan.id} value={String(loan.id)}>
            #{loan.id} — {loan.title} · {loan.borrower}{loan.simulated?" (SIMULASI)":""}
          </option>)}
        </select>
        {selected&&<div className="ls-dev-time-current">
          <div><span>Batas pengembalian saat ini</span>
            <strong>{localDate(selected.due_at)}</strong></div>
          <div><span>Batas sebelum diuji</span>
            <strong>{localDate(selected.original_due_at)}</strong></div>
          <div><span>Denda dihitung sekarang</span>
            <strong>{idr(balance)}</strong></div>
          {selected.simulated&&<div className="ls-dev-time-indicator">
            <strong>SIMULASI AKTIF</strong>
            <span>{remaining?"Waktu menuju denda pertama: "+remaining:
              "Sudah lewat jatuh tempo. Uji denda melalui /denda atau pengembalian."}</span>
          </div>}
        </div>}
        <label htmlFor="ls-dev-time-choice">Percepat untuk pengujian</label>
        <select id="ls-dev-time-choice" value={mode} disabled={busy}
          onChange={e=>setMode(e.target.value as TestMode)}>
          {modes.map(item=><option key={item.value} value={item.value}>
            {item.label}</option>)}
        </select>
        <div className="ls-dev-time-buttons">
          <button type="button" disabled={busy||!selected?.editable}
            onClick={()=>void post("simulate")}>
            {busy?"Memproses...":"Terapkan simulasi"}
          </button>
          <button className="ls-dev-time-restore" type="button"
            disabled={busy||!selected?.editable||!selected?.simulated}
            onClick={()=>void post("restore")}>Pulihkan tanggal asli</button>
          <button type="button" className="ls-dev-time-refresh"
            disabled={busy||loading} onClick={()=>void load()}>Perbarui</button>
        </div>
        <p className="ls-dev-time-warning"><strong>Penting:</strong>
          jika kamu memilih 5 menit lagi, denda menjadi Rp50.000 setelah
          tenggat benar-benar terlewati. Saat buku sudah dikembalikan,
          nominal denda disimpan sebagai transaksi dan tidak bisa dibatalkan
          hanya dengan memulihkan tanggal. Pulihkan sebelum pengembalian jika
          kamu ingin membatalkan uji.</p>
      </div>}
    </div>
  </details>;
}
