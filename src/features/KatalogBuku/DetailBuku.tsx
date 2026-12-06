import type { Book } from "../../shared/types";
import BookCover from "../../components/books/BookCover";
import {coverIsbn,googleEditionUrl} from "../../components/books/coverSources";
import ArrowIcon from "../../components/ui/ArrowIcon";
import "./DetailBuku.css";

type Props = {
  book: Book;
  saved: boolean;
  busy: boolean;
  loggedIn: boolean;
  onBack: () => void;
  onBorrow?: (book: Book) => void;
  onSave: (book: Book) => Promise<void>;
};

export default function DetailBuku({ book, saved, busy, loggedIn, onBack, onBorrow, onSave }: Props) {
  const available = book.stock > 0;
  const synopsis = book.synopsis?.trim();
  const isbn=coverIsbn(book.isbn);

  return (
    <section className="ls-detail" aria-labelledby="ls-detail-title">
      <div className="ls-detail-top">
        <button type="button" className="ls-detail-back" onClick={onBack}>
          <ArrowIcon direction="left" size={16} /> Kembali ke koleksi
        </button>
      </div>

      <div className="ls-detail-layout">
        <aside className="ls-detail-cover-col">
          <div className="ls-detail-cover">
            <BookCover book={book} />
          </div>
          {!book.cover_url&&isbn&&<a href={"https://openlibrary.org/isbn/"+isbn} target="_blank" rel="noreferrer" className="ls-detail-cover-source">Referensi edisi: Open Library</a>}
          {isbn&&googleEditionUrl(isbn)&&<a href={googleEditionUrl(isbn)!} target="_blank" rel="noreferrer" className="ls-detail-cover-source">Referensi edisi: Google Books</a>}
        </aside>

        <div className="ls-detail-content">
          <span className="ls-detail-category">{book.category}</span>
          <h1 id="ls-detail-title">{book.title}</h1>
          <p className="ls-detail-author">Oleh <strong>{book.author}</strong></p>
          <div className="ls-detail-availability" role="status">
            <span className={available ? "ls-detail-dot" : "ls-detail-dot is-empty"} aria-hidden="true" />
            {available ? `${book.stock} eksemplar tersedia untuk diajukan` : "Seluruh eksemplar sedang dipinjam"}
          </div>

          <div className="ls-detail-facts" aria-label="Informasi buku">
            <div><span>ISBN</span><strong>{book.isbn}</strong></div>
            <div><span>Jumlah halaman</span><strong>{book.page_count ?? "Belum dicatat"}</strong></div>
            <div><span>Kategori</span><strong>{book.category}</strong></div>
          </div>

          <div className="ls-detail-description">
            <h2>Tentang buku ini</h2>
            <p>{synopsis || "Sinopsis belum ditambahkan oleh petugas perpustakaan. Silakan cek kembali nanti."}</p>
          </div>

          <div className="ls-detail-cta">
            {!onBorrow&&<p>Peminjaman hanya dapat diajukan oleh anggota.</p>}
            {onBorrow && <button
              className="ls-detail-borrow"
              type="button"
              disabled={!available || busy}
              onClick={() => onBorrow(book)}
            >
              {available ? loggedIn ? "Ajukan peminjaman" : "Masuk untuk meminjam" : "Belum tersedia"}
            </button>}
            <button
              className="ls-detail-save"
              type="button"
              disabled={busy}
              aria-pressed={saved}
              onClick={() => void onSave(book)}
            >
              {saved ? "✓ Tersimpan di rak pribadi" : "＋ Simpan ke rak pribadi"}
            </button>
          </div>

          <p className="ls-detail-policy">
            Peminjaman buku fisik maksimal 7 hari. Pengajuan akan diperiksa petugas sebelum buku diserahkan.
            Jumlah halaman mengikuti edisi yang dicatat oleh perpustakaan dan bisa berbeda antar cetakan.
          </p>
        </div>
      </div>
    </section>
  );
}
