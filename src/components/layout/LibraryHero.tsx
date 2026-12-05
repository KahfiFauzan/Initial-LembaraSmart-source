import type {View,Role} from "../../shared/types";
import "./LibraryHero.css";
export default function LibraryHero({view,count,role}:{view:View;count:number;role?:Role}){
 return (
<div className="hero">
          <div>
            <span className="eyebrow">
              LEMBARASMART LIBRARY
            </span>

            <h1>
              {view === "racks" ? "Rak dan lokasi buku." : view === "loans" ? role==="owner"?"Pantau peminjaman anggota.":role==="admin"?"Layanan peminjaman.":"Pinjaman saya." : view === "owner"
                ? "Kelola pengguna."
                : view === "admin"
                  ? "Kelola perpustakaan."
                : view === "favorites"
                  ? "Rak buku favoritmu."
                  : "Setiap buku, sebuah perjalanan."}
            </h1>

            <p>
              {view === "racks" ? "Kelola lokasi setiap eksemplar, ruang penyimpanan, dan jumlah buku yang tersedia." : view === "loans" ? role==="owner"?"Lihat seluruh pengajuan, buku dipinjam dan denda.":role==="admin"?"Terima pengajuan anggota, serahkan buku fisik dan catat pengembaliannya.":"Pantau pengajuan buku dan tunjukkan kartu anggota kepada petugas." : view === "owner"
                ? "Kelola anggota dan tentukan siapa yang mendapat akses Admin."
                : view === "admin"
                  ? "Tambah, edit, arsipkan, dan perbarui sampul buku."
                : view === "favorites"
                  ? "Kumpulan bacaan yang ingin kamu simpan."
                  : "Jelajahi koleksi perpustakaan dan temukan bacaan berikutnya."}
            </p>
          </div>

          <div className="hero-stat">
            <small>
              KOLEKSI AKTIF
            </small>

            <strong>
              {count}
            </strong>

            <span>
              Judul buku
            </span>
          </div>
        </div>
 );
}
