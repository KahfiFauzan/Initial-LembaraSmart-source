import { useCallback, useEffect, useState } from "react";
import type { Book, User, View } from "../../shared/types";
import { api } from "../../shared/api";
import type { Loan } from "../PeminjamanBuku/memberTypes";
import "./StaffDashboardPage.css";

type Member = {id:number;display_name:string;email:string;role:"owner"|"admin"|"user"};
type Snapshot = {books:Book[];loans:Loan[];members:Member[]};
const initial:Snapshot = {books:[],loans:[],members:[]};

export default function StaffDashboardPage({user,onGo}:{user:User;onGo:(view:View)=>void}) {
  const owner=user.role==="owner";
  const [data,setData]=useState<Snapshot>(initial);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try {
      const [books,loans,members]=await Promise.all([
        api<Book[]>("/api/admin/books"),api<Loan[]>("/api/loans?scope=all"),
        owner?api<Member[]>("/api/owner/users"):Promise.resolve({data:[] as Member[]}),
      ]);
      setData({books:books.data??[],loans:loans.data??[],members:members.data??[]});
    }catch(cause){setError(cause instanceof Error?cause.message:"Gagal memuat ringkasan.");}
    finally{setLoading(false);}
  },[owner]);
  useEffect(()=>{void load();},[load]);
  const pending=data.loans.filter(x=>x.status==="pending");
  const active=data.loans.filter(x=>x.status==="active");
  const overdue=active.filter(x=>x.due_at!==null&&x.due_at<Date.now());
  const admins=data.members.filter(x=>x.role==="admin");
  const owners=data.members.filter(x=>x.role==="owner");
  const recent=[...pending,...active].slice(0,5);
  const available=data.books.filter(x=>!x.archived_at&&x.stock>0).length;
  return <section className="staff-dash" aria-label={owner?"Dashboard Owner":"Dashboard Admin"}>
    <header className="staff-dash-heading">
      <div><span className="staff-dash-kicker">LEMBARASMART / {owner?"OWNER":"ADMIN"}</span>
        <h1>{owner?"Ringkasan pengelolaan.":"Aktivitas perpustakaan."}</h1>
        <p>{owner?"Pantau Admin dan anggota, lalu atur hak akses serta kegiatan perpustakaan.":"Periksa pengajuan masuk, peminjaman berjalan, dan ketersediaan buku."}</p></div>
      <button type="button" onClick={()=>void load()} disabled={loading}>{loading?"Memuat...":"Perbarui data"}</button>
    </header>
    {error&&<p role="alert" className="staff-dash-error">{error}</p>}
    <div className="staff-dash-metrics">
      {[
        ["Pengajuan menunggu",pending.length,"Butuh tindakan petugas"],
        ["Sedang dipinjam",active.length,"Transaksi aktif"],
        ["Terlambat",overdue.length,"Lewat jatuh tempo"],
        owner?["Admin aktif",admins.length,"Petugas yang terdaftar"]:["Judul tersedia",available,"Buku yang dapat dipinjam"],
      ].map(([label,value,sub])=><article key={String(label)}>
        <small>{label}</small><strong>{loading?"—":value}</strong><span>{sub}</span></article>)}
    </div>
    <div className="staff-dash-grid">
      <section className="staff-dash-card">
        <div className="staff-dash-card-head"><div><small>AKTIVITAS</small><h2>Peminjaman terbaru</h2></div>
          <button type="button" onClick={()=>onGo("loans")}>Lihat semua</button></div>
        {!recent.length?<p className="staff-dash-empty">{loading?"Memuat data...":"Belum ada pengajuan atau pinjaman aktif."}</p>:
          recent.map(x=><div className="staff-dash-loan" key={x.id}><span>#{x.id}</span>
            <div><strong>{x.title}</strong><small>{x.borrower??"Anggota"} · {x.status==="pending"?"Menunggu petugas":"Sedang dipinjam"}</small></div>
            <em>{x.status==="pending"?"Menunggu":"Aktif"}</em></div>)}
      </section>
      <section className="staff-dash-card staff-dash-shortcuts">
        <div className="staff-dash-card-head"><div><small>AKSES CEPAT</small><h2>Kelola perpustakaan</h2></div></div>
        <button type="button" onClick={()=>onGo("loans")}><strong>Proses peminjaman</strong><small>Scan anggota dan konfirmasi buku</small></button>
        <button type="button" onClick={()=>onGo("admin")}><strong>Kelola koleksi</strong><small>Stok, sampul, dan arsip buku</small></button>
        <button type="button" onClick={()=>onGo("racks")}><strong>Rak fisik</strong><small>Lokasi setiap eksemplar</small></button>
        {owner&&<button type="button" onClick={()=>onGo("owner")}><strong>Tim & hak akses</strong><small>Periksa Admin dan tambah Owner</small></button>}
      </section>
    </div>
    {owner&&<section className="staff-dash-card staff-dash-team">
      <div className="staff-dash-card-head"><div><small>KHUSUS OWNER</small><h2>Tim perpustakaan</h2></div>
        <button type="button" onClick={()=>onGo("owner")}>Kelola akun</button></div>
      <div className="staff-dash-team-counts"><span><b>{owners.length}</b> Owner</span>
        <span><b>{admins.length}</b> Admin</span>
        <span><b>{data.members.filter(x=>x.role==="user").length}</b> Anggota</span></div>
      <div className="staff-dash-team-list">{admins.length?admins.slice(0,4).map(x=>
        <div key={x.id}><span className="staff-dash-avatar">{x.display_name.charAt(0).toUpperCase()}</span>
          <div><strong>{x.display_name}</strong><small>{x.email}</small></div><em>Admin</em></div>):
        <p className="staff-dash-empty">Belum ada Admin. Buka pengelolaan akun untuk mengundang petugas.</p>}</div>
      <div className="staff-dash-team-actions">
        <button type="button" onClick={()=>onGo("owner")}>Periksa Admin</button>
        <button type="button" onClick={()=>onGo("owner")}>Tambah Owner</button>
      </div>
    </section>}
  </section>;
}
