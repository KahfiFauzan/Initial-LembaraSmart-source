import {useEffect,useState} from "react";
import type {User} from "../../shared/types";
import {api,jsonRequest} from "../../shared/api";
import type {Loan} from "./memberTypes";
import {idr,localDate} from "./memberTypes";
import "./ReturnConditionDesk.css";

export type ReturnCondition="normal"|"damage"|"loss";
export type ReturnResult={
  loanId:number;title:string;condition:ReturnCondition;pendingOwner:boolean
};
type ReturnQuote={
 loan_id:number;late_idr:number;normal_total_idr:number;
 damage_flat_idr:number;damage_total_idr:number;loss_flat_idr:number;
 loss_total_idr:number;damage_approval_required:boolean;approval_pending:boolean;incident_exists:boolean;
};
type Props={
 loan:Loan;memberId:number;role:User["role"];busy:boolean;
 onCompleted:(receipt:ReturnResult)=>Promise<void>;
 onWorkingChange?:(value:boolean)=>void;
 onViewBill:(receipt:ReturnResult)=>void;
};

export default function ReturnConditionDesk({
  loan,memberId,role,busy,onCompleted,onViewBill,onWorkingChange
}:Props){
  const [condition,setCondition]=useState<ReturnCondition>("normal");
  const [notes,setNotes]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [quote,setQuote]=useState<ReturnQuote|null>(null);
  const [loading,setLoading]=useState(true);
  const [working,setWorking]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    let live=true;
    setLoading(true);setQuote(null);
    setError("");
    void api<ReturnQuote>("/api/loans/"+loan.id+"/return-quote")
      .then(result=>{if(live)setQuote(result.data??null);})
      .catch(cause=>{if(live)setError(cause instanceof Error?cause.message:"Rincian pengembalian tidak bisa dibaca.");})
      .finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[loan.id]);

  const incident=Boolean(quote?.incident_exists||
    loan.loss_status==="reported"||loan.damage_status==="reported");
  const amount=condition==="normal"?quote?.normal_total_idr:
    condition==="damage"?quote?.damage_total_idr:quote?.loss_total_idr;
  const receipt={loanId:loan.id,title:loan.title,condition,
    pendingOwner:condition==="damage"&&role==="admin"};
  const disabled=busy||working||loading||!quote||incident||!confirmed||
    (condition==="damage"&&notes.trim().length<5);
  async function submit(){
    if(disabled)return;
    const endpoint=condition==="normal"?"return-by-member":
      condition==="damage"?"damage-report":"loss-report";
    const data=condition==="normal"?
      {member_id:memberId,physically_received:true}:
      condition==="damage"?
        {physically_received:true,notes:notes.trim()}:{notes:notes.trim()};
    setWorking(true);onWorkingChange?.(true);setError("");
    try{
      await api("/api/loans/"+loan.id+"/"+endpoint,jsonRequest("POST",data));
      setConfirmed(false);setNotes("");
      await onCompleted(receipt);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Pengembalian belum dapat diproses.");
    }finally{setWorking(false);onWorkingChange?.(false);}
  }

  return <article className="ls-return-desk ls-return-compact">
    <div className="ls-return-desk-header">
      <div>
        <strong>{loan.title}</strong>
        <p>Kode eksemplar: <b>{loan.copy_code}</b></p>
        <small>Jatuh tempo: {localDate(loan.due_at)}</small>
      </div>
      {incident&&<button type="button" className="ls-flow-secondary"
        onClick={()=>onViewBill({
          loanId:loan.id,title:loan.title,
          condition:loan.loss_status==="reported"?"loss":"damage",
          pendingOwner:quote?.approval_pending??false
        })}>Lihat tagihan / QRIS</button>}
    </div>
    {error&&<p className="ls-flow-error" role="alert">{error}</p>}
    {loading?<p className="ls-flow-hint">Menghitung denda berdasarkan tanggal pengembalian...</p>:
      incident?<p className="ls-flow-warning">Kasus kehilangan/kerusakan atau persetujuan Owner
        sudah tercatat. Jangan buat pengembalian kedua: buka tagihan atau selesaikan kasus lama.</p>:
      quote&&<>
        <fieldset className="ls-return-choices" disabled={busy||working}>
          <legend>Pilih kondisi buku saat proses pengembalian</legend>
          {([
            ["normal","Normal","Buku kembali dalam keadaan baik"],
            ["damage","Rusak","Biaya Rp150.000 + denda keterlambatan"],
            ["loss","Hilang","Kompensasi Rp150.000 tetap, atau ganti buku asli"]
          ] as const).map(([value,label,hint])=><label key={value}
            className={"ls-return-choice "+(condition===value?"ls-return-choice-selected":"")}>
              <input type="radio" name={"ls-return-condition-"+loan.id} value={value}
                checked={condition===value}
                onChange={()=>{setCondition(value);setConfirmed(false);setError("");}}/>
              <span><strong>{label}</strong><small>{hint}</small></span>
            </label>)}
        </fieldset>
        <div className="ls-return-bill">
          <span>Rincian tagihan sebelum konfirmasi</span>
          <dl>
            <div><dt>Denda keterlambatan{condition==="loss"?" (tidak ditagihkan)":""}</dt><dd>{idr(condition==="loss"?0:quote.late_idr)}</dd></div>
            <div><dt>{condition==="damage"?"Biaya buku rusak":
              condition==="loss"?"Kompensasi buku hilang":"Kondisi normal"}</dt>
              <dd>{idr(condition==="damage"?quote.damage_flat_idr:
                condition==="loss"?quote.loss_flat_idr:0)}</dd></div>
            {condition==="loss"&&quote.late_idr>0&&
              <p>Denda terlambat tidak ditambahkan lagi pada kompensasi kehilangan.</p>}
          </dl>
          <div className="ls-return-total"><b>Estimasi tagihan</b><strong>{idr(amount??0)}</strong></div>
          {condition==="damage"&&role==="admin"&&<p className="ls-flow-warning">
            Laporan kerusakan diajukan ke Owner terlebih dahulu.
            QRIS untuk pembayaran baru tersedia setelah Owner menyetujui.</p>}
          {condition==="normal"&&amount===0&&<small>Tepat waktu dan tidak ada kerusakan:
            tidak ada QRIS yang perlu dibayar.</small>}
        </div>
        {condition!=="normal"&&<label className="ls-return-notes">
          Keterangan {condition==="damage"?"kerusakan":"kehilangan"}
          {condition==="damage"?" (minimal 5 karakter)":" (opsional)"}
          <textarea value={notes} onChange={e=>setNotes(e.target.value)}
            rows={2} maxLength={500}
            placeholder={condition==="damage"?"Contoh: halaman hilang dan sampul sobek":"Contoh: buku tertinggal saat perjalanan"}/>
        </label>}
        <label className="ls-flow-check ls-return-confirm">
          <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
          {condition==="normal"?"Saya telah menerima dan memeriksa buku fisik sesuai kode":
            condition==="damage"?"Saya sudah menerima dan memeriksa kondisi buku fisik":
              "Saya sudah memastikan buku tidak dikembalikan dan dilaporkan hilang"}
        </label>
        <button className="ls-flow-primary" type="button" disabled={disabled}
          onClick={()=>void submit()}>
          {working?"Mencatat...":condition==="normal"?"Konfirmasi pengembalian":
            condition==="damage"&&role==="admin"?"Kirim laporan rusak ke Owner":
              condition==="damage"?"Catat rusak dan buat tagihan":
                "Catat hilang dan buat tagihan"}
        </button>
      </>}
  </article>;
}
