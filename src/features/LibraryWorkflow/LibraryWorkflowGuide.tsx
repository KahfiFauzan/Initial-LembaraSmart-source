import type {View} from "../../shared/types";
import "./LibraryWorkflowGuide.css";

type Props={
  role:"owner"|"admin";
  onGo:(view:View)=>void;
  onAddBook:()=>void;
};
/** Short workflow guide, based on the actual permissions of each role. */
export default function LibraryWorkflowGuide({role,onGo,onAddBook}:Props){
  const owner=role==="owner";
  return <section className="ls-book-workflow" aria-label="Panduan menambah buku sampai ditempatkan di rak">
    <header className="ls-book-workflow-head">
      <div>
        <span>ALUR KOLEKSI · {owner?"OWNER":"ADMIN"}</span>
        <h2>Tambah buku dulu. Baru letakkan di rak.</h2>
        <p>Rak Fisik adalah lokasi buku asli yang dipakai bersama Owner dan Admin.
          Membuat rak tidak otomatis membuat judul buku atau menambah stok.</p>
      </div>
    </header>
    <div className="ls-book-workflow-steps">
      <div><b>01</b><strong>{owner?"Tambah buku":"Usulkan judul buku"}</strong>
        <small>{owner?"Isi judul, ISBN, stok, dan simpan.":"Kirim formulir buku baru kepada Owner."}</small></div>
      <div><b>02</b><strong>{owner?"Buku tersimpan":"Owner menyetujui"}</strong>
        <small>{owner?"Judul masuk ke katalog.":"Judul baru masuk katalog setelah disetujui."}</small></div>
      <div><b>03</b><strong>Tempatkan di rak</strong>
        <small>Pilih judul dan lokasi untuk setiap kode eksemplar.</small></div>
      <div><b>04</b><strong>Serahkan buku</strong>
        <small>Admin mencatat kode eksemplar dan menyerahkan buku kepada anggota.</small></div>
    </div>
    <div className="ls-book-workflow-actions">
      <button type="button" className="ls-book-workflow-main" onClick={onAddBook}>
        {owner?"Tambah Buku":"Usulkan Judul Baru"}
      </button>
      <button type="button" onClick={()=>onGo("racks")}>Atur Rak Fisik</button>
      {owner&&<button type="button" onClick={()=>onGo("owner-reports")}>
        Lihat Laporan peminjaman
      </button>}
    </div>
  </section>;
}
