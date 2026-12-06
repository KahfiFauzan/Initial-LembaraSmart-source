import {useCallback, useEffect, useState} from "react";
import { Button } from "../../components/ui/button";
import type {User} from "../../shared/types";
import {isStaff} from "../../shared/types";
import {api} from "../../shared/api";
import type {Loan} from "../PeminjamanBuku/memberTypes";
import LibraryFines from "../PeminjamanBuku/LibraryFines";
import MemberLoanTabs from "../PeminjamanBuku/MemberLoanTabs";
import "../PeminjamanBuku/PeminjamanBukuPage.css";
import "./FinesPage.css";

/** Dedicated /denda feature, separate from borrowing and QR label scans. */
export default function FinesPage({user,onCirculation,onQrisSettings}:{
  user:User;onCirculation:()=>void;onQrisSettings:()=>void;
}) {
  const staff=isStaff(user.role);
  const [loans,setLoans]=useState<Loan[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const data=await api<Loan[]>("/api/loans"+(staff?"?scope=all":""));
      setLoans(data.data??[]);
    }catch(cause){setError(cause instanceof Error?cause.message:"Daftar pinjaman gagal dimuat.");}
    finally{setLoading(false);}
  },[staff]);

  useEffect(()=>{void load();},[load]);
  const active=loans.filter(loan=>loan.status==="active");
  const returned=loans.filter(loan=>loan.status==="returned");
  const overdue=active.filter(loan=>loan.due_at!==null && loan.due_at<Date.now());
  return <section className="ls-fines-page ls-circulation-v2" aria-labelledby="ls-fines-page-title">
    {!staff&&<MemberLoanTabs active="fines" onLoans={onCirculation} onFines={()=>void load()}/>}
    <header className="ls-fines-page-head">
      <div><span>LEMBARASMART / PEMBAYARAN</span>
        <h1 id="ls-fines-page-title">{staff?"Denda & Verifikasi Pembayaran":"Tagihan & Denda Saya"}</h1>
        <p>{staff
          ? "Periksa laporan pembayaran QRIS yang disampaikan anggota. Verifikasi hanya setelah mutasi merchant benar-benar menunjukkan dana masuk."
          : "Lihat rincian denda keterlambatan atau biaya buku rusak berdasarkan transaksi peminjaman. Jika perlu membayar, gunakan QRIS merchant yang disediakan dan laporkan nomor referensinya."}
        </p></div>
      <div className="ls-fines-page-actions">
        {staff&&<button type="button" onClick={onCirculation}>{user.role==="owner"?"Pantau Peminjaman":"Layanan Peminjaman"}</button>}
        {user.role==="owner"&&<button className="ls-fines-page-main-action" type="button"
          onClick={onQrisSettings}>Pengaturan QRIS Statis</button>}
        <Button variant="outline" type="button" disabled={loading} onClick={()=>void load()}>
          {loading?"Memuat...":"Perbarui Data"}
        </Button>
      </div>
    </header>
    {error&&<p className="ls-flow-error" role="alert">{error}</p>}
    <div className="ls-fines-page-summary" aria-label="Ringkasan peminjaman terkait pembayaran">
      <article><small>Pinjaman berjalan</small><strong>{loading?"—":active.length}</strong></article>
      <article><small>Lewat jatuh tempo</small><strong>{loading?"—":overdue.length}</strong></article>
      <article><small>Sudah dikembalikan</small><strong>{loading?"—":returned.length}</strong></article>
    </div>
    {loading?<p className="ls-fines-page-loading">Memuat data tagihan...</p>:
      <LibraryFines user={user} loans={loans}/>}
  </section>;
}
