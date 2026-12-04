import type {View} from "../../shared/types";
import "./LibraryHero.css";
export default function LibraryHero({view,count}:{view:View;count:number}){
 return (
<div className="hero">
          <div>
            <span className="eyebrow">
              LEMBARASMART LIBRARY
            </span>

            <h1>
              {view === "racks" ? "Rak dan lokasi buku." : view === "loans" ? "Peminjaman dan pengembalian." : view === "owner"
                ? "Kelola pengguna."
                : view === "admin"
                  ? "Kelola perpustakaan."
                : view === "favorites"
                  ? "Rak buku favoritmu."
                  : "Setiap buku, sebuah perjalanan."}
            </h1>

            <p>
              {view === "racks" ? "Kelola lokasi setiap eksemplar, ruang penyimpanan, dan jumlah buku yang tersedia." : view === "loans" ? "Ajukan dan kelola pinjaman buku fisik melalui QR setiap eksemplar." : view === "owner"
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
