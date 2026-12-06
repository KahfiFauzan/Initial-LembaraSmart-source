import {useState} from "react";
import type {View} from "../../shared/types";
import "./LibraryWorkflowGuide.css";
type Props={role:"owner"|"admin";onGo:(view:View)=>void;onAddBook:()=>void};
type Step={actor:string;title:string;detail:string};
function Flow({steps}:{steps:Step[]}){
  return <ol className="ls-flowchart">
    {steps.map((step,index)=><li key={step.title}><span className="ls-flow-number">{index+1}</span><div><small>{step.actor}</small><strong>{step.title}</strong><p>{step.detail}</p></div>{index<steps.length-1&&<span className="ls-flow-connector" aria-hidden="true">↓</span>}</li>)}
  </ol>;
}
/** Role-specific workflow diagrams; actions navigate to actual features. */
export default function LibraryWorkflowGuide({role,onGo,onAddBook}:Props){
  const owner=role==="owner";
  const [flow,setFlow]=useState("collection");
  const options=[{id:"collection",label:"Koleksi & rak"},{id:"loan",label:"Peminjaman"},{id:"return",label:"Pengembalian & denda"},...(owner?[{id:"team",label:"Akses staff"}]:[])];
  return <section className="ls-book-workflow" aria-label="Alur kerja perpustakaan">
    <header className="ls-book-workflow-head"><h2>Alur kerja perpustakaan</h2><p>Pilih proses untuk melihat urutan kerja, pihak yang bertanggung jawab, dan langkah berikutnya.</p></header>
    <nav className="ls-flow-tabs" aria-label="Pilih alur kerja">{options.map(item=><button key={item.id} type="button" aria-pressed={flow===item.id} onClick={()=>setFlow(item.id)}>{item.label}</button>)}</nav>
    {flow==="collection"&&<><h3>Tambah buku dulu. Baru letakkan di rak.</h3><p className="ls-flow-note">Rak Fisik adalah lokasi buku asli. Membuat rak tidak menambah judul atau stok.</p><Flow steps={[
      {actor:owner?"Owner":"Admin",title:owner?"Tambah judul dan stok":"Ajukan buku baru atau perubahan",detail:owner?"Isi data buku, ISBN dan jumlah eksemplar.":"Isi data buku lalu kirim ke Owner."},
      {actor:"Owner",title:owner?"Simpan koleksi":"Setujui atau tolak pengajuan",detail:owner?"Data judul masuk katalog.":"Jika ditolak, perbaiki pengajuan. Jika disetujui, data masuk katalog."},
      {actor:"Owner / Admin",title:"Tempatkan eksemplar pada rak",detail:"Pilih lokasi fisik serta kode inventaris LSB yang benar."},
      {actor:"Anggota",title:"Buku dapat ditemukan di katalog",detail:"Peminjaman mengikuti stok dan pemeriksaan petugas."}
    ]}/><div className="ls-book-workflow-actions"><button type="button" className="ls-book-workflow-main" onClick={onAddBook}>{owner?"Tambah Buku":"Usulkan Judul Baru"}</button><button type="button" onClick={()=>onGo("racks")}>Atur Rak Fisik</button>{owner&&<button type="button" onClick={()=>onGo("owner-reports")}>Lihat Grafik Peminjaman</button>}</div></>}
    {flow==="loan"&&<><h3>Permintaan sampai serah-terima fisik</h3><Flow steps={[
      {actor:"Anggota",title:"Ajukan buku",detail:"Maksimal tiga pengajuan/pinjaman aktif, durasi normal 1–7 hari."},
      {actor:"Petugas",title:"Scan QR kartu anggota (LSU)",detail:"Periksa identitas anggota dan judul yang diajukan; QR bukan persetujuan otomatis."},
      {actor:"Petugas",title:"Periksa dan pilih eksemplar",detail:"Cocokkan kode LSB dan rak. Jika stok tidak tersedia atau data tidak sesuai, jangan serahkan buku."},
      {actor:"Petugas",title:"Konfirmasi pinjam dan serahkan buku",detail:"Status aktif, stok berubah, tenggat dihitung dari serah-terima."},
      {actor:"Sistem",title:"Kirim notifikasi",detail:"Catat peminjaman dan jadwal pengingat sesuai konfigurasi."}
    ]}/><div className="ls-book-workflow-actions"><button type="button" className="ls-book-workflow-main" onClick={()=>onGo("loans")}>Buka layanan peminjaman</button></div></>}
    {flow==="return"&&<><h3>Pemeriksaan pengembalian</h3><Flow steps={[{actor:"Petugas",title:"Buka pinjaman anggota",detail:"Cocokkan kartu anggota, judul dan kode LSB."},{actor:"Petugas",title:"Periksa kondisi buku fisik",detail:"Pilih normal, rusak, atau hilang berdasarkan kondisi sebenarnya."}]}/>
      <div className="ls-flow-decision"><span aria-hidden="true">◇</span><strong>Kondisi buku?</strong></div>
      <div className="ls-flow-branches">
        <section><h4>Normal</h4><p>Konfirmasi fisik diterima. Stok kembali tersedia. Denda telat tetap dicatat jika ada.</p></section>
        <section><h4>Rusak</h4><p>Admin mencatat kondisi, Owner menyetujui. Kompensasi tetap Rp150.000 + denda telat. Eksemplar rusak tidak kembali tersedia.</p></section>
        <section><h4>Hilang</h4><p>Kompensasi Rp150.000 atau buku pengganti asli dengan ISBN/edisi sama dan bukti pembelian, bukan keduanya.</p></section>
      </div><Flow steps={[{actor:"Sistem",title:"Hitung tagihan sesuai kasus",detail:"Denda telat Rp50.000 tiap blok dua hari, maksimum Rp250.000. Kasus hilang memiliki kompensasi tetap tersendiri."},{actor:"Anggota / Petugas",title:"Bayar, laporkan, lalu verifikasi mutasi",detail:"QRIS bukan konfirmasi otomatis. Petugas memeriksa mutasi merchant sebelum menandai lunas atau menutup kasus."}]}/>
      <div className="ls-book-workflow-actions"><button type="button" className="ls-book-workflow-main" onClick={()=>onGo("loans")}>Periksa pengembalian</button><button type="button" onClick={()=>onGo("fines")}>Lihat tagihan</button></div></>}
    {flow==="team"&&owner&&<><h3>Undang dan kelola akun staff</h3><Flow steps={[{actor:"Owner",title:"Buka Tim & Akses",detail:"Pilih undangan Owner atau Admin sesuai tanggung jawab."},{actor:"Owner",title:"Konfirmasi keamanan",detail:"Ikuti verifikasi password untuk undangan Owner; kirim undangan ke email yang dituju."},{actor:"Penerima",title:"Login dan terima undangan",detail:"Gunakan akun yang emailnya sesuai dengan undangan."},{actor:"Sistem",title:"Perbarui hak akses",detail:"Server memeriksa peran pada setiap endpoint; Owner dapat mengelola akses Admin."}]}/><div className="ls-book-workflow-actions"><button type="button" className="ls-book-workflow-main" onClick={()=>onGo("owner")}>Buka Tim & Akses</button></div></>}
    <p className="ls-flow-note ls-flow-footer">Panduan ini menjelaskan proses, bukan menjalankan transaksi. Tombol membuka fitur yang sesuai dengan hak akses akun.</p>
  </section>;
}
