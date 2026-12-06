import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import type { User } from "../../shared/types";
import { isStaff } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import MemberCard from "./MemberCard";
import MemberLoanTabs from "./MemberLoanTabs";
import StaffMemberFlow from "./StaffMemberFlow";
import type { Loan, LossCase, DamageCase } from "./memberTypes";
import { idr, localDate, statusLabel } from "./memberTypes";
import "./PeminjamanBukuPage.css";

function remainClock(dueAt:number,now:number){
  const seconds=Math.max(0,Math.ceil((dueAt-now)/1000));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}

/** Reader loan history and staff circulation dashboard. */
type Props={user:User;focusLoanId?:number|null;refresh:()=>Promise<void>;onOpenFines:()=>void};

export default function PeminjamanBukuPage({user,focusLoanId,refresh,onOpenFines}:Props){
  const staff=isStaff(user.role);
  const [loans,setLoans]=useState<Loan[]>([]);
  const [cases,setCases]=useState<LossCase[]>([]);
  const [damages,setDamages]=useState<DamageCase[]>([]);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [clock,setClock]=useState(Date.now());
  const [filter,setFilter]=useState<"all"|"pending"|"active"|"history">("all");
  const visibleLoans=loans.filter(loan=>filter==="all"||(filter==="history"?loan.status!=="active"&&loan.status!=="pending":loan.status===filter));
  const shouldCheckFines=loans.some(loan=>loan.status==="active"&&
    loan.due_at!==null&&loan.due_at<clock||
    loan.status==="returned"&&loan.fine_idr>0)||
    cases.some(item=>item.status==="reported")||
    damages.some(item=>item.status==="reported");
  const localShortTrialActive=loans.some(
    loan=>loan.status==="active"&&loan.test_duration_minutes===2);
  const load=useCallback(async()=>{
    if(staff)return;
    const [all,losses,dmg]=await Promise.all([
      api<Loan[]>("/api/loans"),
      api<LossCase[]>("/api/loss-cases"),
      api<DamageCase[]>("/api/damage-cases")
    ]);
    setLoans(all.data??[]);
    setCases(losses.data??[]);
    setDamages(dmg.data??[]);
  },[staff]);

  // The browser updates the estimate; the Worker is authoritative when a
  // book is actually returned or a QR payment is requested.
  useEffect(()=>{
    if(staff)return;
    const timer=window.setInterval(()=>setClock(Date.now()),localShortTrialActive?1_000:15_000);
    return ()=>window.clearInterval(timer);
  },[staff,localShortTrialActive]);

  useEffect(()=>{void load().catch(cause=>{
    setError(cause instanceof Error?cause.message:"Data peminjaman gagal dimuat.");
  });},[load]);

  async function cancel(id:number){
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await api("/api/loans/"+id+"/cancel",jsonRequest("POST",{}));
      setNotice(result.message??"Pengajuan dibatalkan.");
      await load();
      await refresh();
      window.dispatchEvent(new Event("ls-notifications-updated"));
    }catch(cause){setError(cause instanceof Error?cause.message:"Gagal membatalkan pengajuan.");}
    finally{setBusy(false);}
  }

  return <section className="ls-circulation-v2">
    {staff?<><div className="ls-cv-payment-link">
      <div><strong>Penagihan &amp; pembayaran ada di halaman terpisah</strong>
        <p>Buka Denda &amp; Pembayaran untuk memeriksa laporan pembayaran dan mutasi QRIS.
          Layanan Peminjaman ini khusus untuk scan kartu, serah-terima, dan pengembalian buku.</p></div>
      <button type="button" onClick={onOpenFines}>Buka Denda &amp; Pembayaran</button>
    </div>
      <StaffMemberFlow user={user} focusLoanId={focusLoanId} onRefresh={refresh} onOpenFines={onOpenFines}/>
    </>:<>
      <MemberLoanTabs active="loans" onLoans={()=>void load().catch(cause=>setError(cause instanceof Error?cause.message:"Gagal memuat pinjaman."))} onFines={onOpenFines}
        shouldCheckFines={shouldCheckFines}/>
      <header className="ls-cv-header">
        <span>PERPUSTAKAAN / ANGGOTA</span>
        <h2>Pinjaman Saya</h2>
        <p>Tunjukkan QR akun kepada petugas untuk mengambil atau mengembalikan buku. Maksimal 3 pengajuan atau pinjaman aktif.</p>
      </header>
      <MemberCard user={user}/>
      {error&&<p role="alert" className="ls-flow-error">{error}</p>}
      {notice&&<p role="status" className="ls-flow-success">{notice}</p>}

      <section className="ls-cv-history" aria-labelledby="ls-cv-history-title">
        <div className="ls-cv-history-heading">
          <h3 id="ls-cv-history-title">Catatan buku saya</h3>
          <button type="button" disabled={busy} onClick={()=>void load()}>Muat ulang</button>
        </div>
        <div className="ls-loan-filter" role="group" aria-label="Filter status pinjaman">
          {(["all","pending","active","history"] as const).map(value=><Button key={value} size="sm" variant={filter===value?"default":"outline"} aria-pressed={filter===value} onClick={()=>setFilter(value)}>
            {value==="all"?"Semua":value==="pending"?"Menunggu":value==="active"?"Dipinjam":"Riwayat"}
          </Button>)}
        </div>
        {!visibleLoans.length?<p className="ls-flow-empty">{loans.length?"Tidak ada transaksi dengan status ini.":"Belum ada pengajuan buku. Kamu bisa mengajukan lewat Jelajahi Buku."}</p>:
          <div className="ls-cv-history-list">
            {visibleLoans.map(loan=><article key={loan.id}>
              <div className="ls-cv-history-top">
                <div><strong>{loan.title}</strong><small>{loan.author}</small></div>
                <span>{statusLabel({...loan,loss_status:cases.find(x=>x.loan_id===loan.id)?.status,damage_status:damages.find(x=>x.loan_id===loan.id)?.status})}</span>
              </div>
              <div className="ls-cv-history-facts">
                <p><span>Nomor transaksi</span><b>#{loan.id}</b></p>
                <p><span>Kode eksemplar</span><b>{loan.copy_code??"Belum diberikan"}</b></p>
                <p><span>Mulai pinjam</span><b>{localDate(loan.issued_at)}</b></p>
                {loan.test_duration_minutes===2&&<p>
                  <span>Durasi peminjaman</span>
                  <b>2 menit · UJI LOKAL</b>
                </p>}
                <p><span>Batas pengembalian</span><b>{localDate(loan.due_at)}</b></p>
                <p><span>{loan.status==="returned"?"Denda tercatat":"Estimasi denda keterlambatan"}</span>
                  <b>{loan.status==="returned"?idr(loan.fine_idr):
                    loan.status==="active"&&loan.due_at!==null?
                      idr(loan.test_duration_minutes===2
                        ? (clock>loan.due_at?20_000:0)
                        : clock<=loan.due_at?0:Math.min(250000,
                          Math.ceil((clock-loan.due_at)/(2*86400000))*50000)):
                      "Belum ditentukan"}</b></p>
                {loan.status==="active"&&loan.due_at!==null&&loan.due_at>clock&&
                  loan.due_at-clock<=3600000&&<p>
                    <span>Waktu menuju jatuh tempo</span>
                    <b>{loan.test_duration_minutes===2?
                      remainClock(loan.due_at,clock):
                      Math.ceil((loan.due_at-clock)/60000)+" menit lagi"}</b>
                  </p>}
              </div>
              {damages.filter(item=>item.loan_id===loan.id).map(item=><div className="ls-cv-replacement" key={item.id}>
                <strong>{item.status==="reported"?"Buku rusak — menunggu pembayaran":"Kasus kerusakan selesai"}</strong>
                <p>Kode fisik: <b>{item.old_copy_code}</b></p>
                <p>Biaya penggantian: <b>{idr(item.amount_idr)}</b></p>
                <p>Denda keterlambatan: <b>{idr(item.late_idr)}</b></p>
                <p>Catatan: {item.notes}</p>
              </div>)}
              {loan.status==="pending"&&<button className="ls-cv-cancel" type="button" disabled={busy}
                onClick={()=>void cancel(loan.id)}>Batalkan pengajuan</button>}
              {cases.filter(item=>item.loan_id===loan.id).map(item=><div className="ls-cv-replacement" key={item.id}>
                <strong>{item.status==="reported"?"Buku hilang — menunggu penggantian asli":"Buku pengganti sudah diterima"}</strong>
                <p>Kode lama: <b>{item.old_copy_code}</b></p>
                <p>ISBN edisi buku: <b>{item.old_isbn}</b></p>
                {item.replacement_copy_code&&<p>Kode buku baru: <b>{item.replacement_copy_code}</b></p>}
                {item.purchase_receipt_number&&<p>Bukti pembelian: <b>{item.purchase_receipt_number}</b></p>}
                {item.status==="reported"&&<p>Pengganti harus asli, ISBN sama, dan diperiksa petugas beserta bukti pembelian.</p>}
              </div>)}
            </article>)}
          </div>}
      </section>
    </>}
  </section>;
}
