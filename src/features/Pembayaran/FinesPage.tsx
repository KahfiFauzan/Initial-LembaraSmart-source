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
  return <section className="ls-ops ls-fines-page ls-circulation-v2" aria-labelledby="ls-fines-page-title">
    {!staff&&<MemberLoanTabs active="fines" onLoans={onCirculation} onFines={()=>void load()}/>}
    <header className="ls-ops-heading"><div><h1 id="ls-fines-page-title">{staff?"Denda & Pembayaran":"Tagihan & Denda Saya"}</h1><p>{staff?"Cocokkan laporan pembayaran dengan mutasi merchant sebelum verifikasi.":"Pilih pinjaman untuk melihat tagihan dan cara membayar."}</p></div><div className="ls-ops-actions">
      {user.role==="owner"&&<Button variant="outline" onClick={onQrisSettings}>Pengaturan QRIS</Button>}
      <Button variant="outline" disabled={loading} onClick={()=>void load()}>{loading?"Memuat...":"Perbarui"}</Button></div>
    </header>
    {error&&<p className="ls-ops-error" role="alert">{error}</p>}
    {loading?<p className="ls-ops-hint">Memuat data tagihan...</p>:<LibraryFines user={user} loans={loans}/>}
  </section>;
}
