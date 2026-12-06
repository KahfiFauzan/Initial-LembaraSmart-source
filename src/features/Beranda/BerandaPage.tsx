import type { Book } from "../../shared/types";
import { CATEGORIES } from "../../shared/types";
import BookCard from "../../components/books/BookCard";
import BookCover from "../../components/books/BookCover";
import ArrowIcon from "../../components/ui/ArrowIcon";
import "./BerandaPage.css";

type Props = {
  books: Book[];
  favoritesSet: Set<number>;
  busy: boolean;
  loading: boolean;
  onExplore: (category?: string) => void;
  onBorrow?: (book: Book) => void;
  loanButtonLabel?: string;
  onDetails: (book: Book) => void;
  onFavorite: (book: Book) => Promise<void>;
  onLoans: () => void;
};

export default function BerandaPage({ books, favoritesSet, busy, loading, onExplore, onBorrow, onDetails, onFavorite, onLoans, loanButtonLabel = "Pinjaman saya" }: Props) {
  const available = books.filter(book => book.stock > 0);
  const featured = available.slice(0, 5);
  const spotlight = available.slice(0, 3);
  const categories = CATEGORIES.filter(category => category !== "Semua" && books.some(book => book.category.toLocaleLowerCase("id-ID") === category.toLocaleLowerCase("id-ID"))).slice(0, 5);
  const totalCopies = books.reduce((sum, book) => sum + Math.max(book.stock, 0), 0);

  return (
    <div className="ls-home">
      <section className="ls-home-hero" aria-labelledby="home-title">
        <div className="ls-home-copy">
          <div className="ls-home-kicker"><span className="ls-kicker-line" /> PERPUSTAKAAN / LEMBARASMART</div>
          <h1 id="home-title">Setiap halaman <em>punya ceritanya.</em></h1>
          <p>Temukan buku di perpustakaan, cek ketersediaannya, dan ajukan peminjaman dengan lebih mudah. Karena cerita terbaik layak dibawa pulang.</p>
          <div className="ls-home-actions"><button className="ls-home-primary" type="button" onClick={() => onExplore()}>Jelajahi koleksi <ArrowIcon /></button><button className="ls-home-secondary" type="button" onClick={onLoans}>{loanButtonLabel} <ArrowIcon direction="right" /></button></div>
          <div className="ls-home-stats"><span><strong>{loading ? "—" : books.length}</strong> judul buku</span><span className="ls-stat-divider"/><span><strong>{loading ? "—" : totalCopies}</strong> eksemplar tersedia</span></div>
        </div>
        <div className="ls-home-stage" aria-label="Sampul buku pilihan perpustakaan">
          <div className="ls-stage-top"><span>DI RAK KAMI / PILIHAN BACAAN</span><span>01 — 03</span></div>
          {spotlight.length > 0 ? <div className="ls-stage-books">{spotlight.map((book,index)=><button type="button" className={`ls-stage-book ls-stage-book-${index+1}`} key={book.id} onClick={() => onDetails(book)} aria-label={`Lihat detail ${book.title}`}><BookCover book={book}/></button>)}</div> : <div className="ls-stage-placeholder"><span className="ls-stage-symbol" aria-hidden="true">LS</span><p>{loading ? "Sedang menyiapkan koleksi..." : "Koleksi buku akan segera hadir"}</p></div>}
          <div className="ls-stage-bottom">BACA / PINJAM / KEMBALIKAN <span>LEMBARASMART</span></div>
        </div>
      </section>

      <section className="ls-home-featured" aria-labelledby="featured-heading">
        <div className="ls-home-section-title"><div><span className="ls-home-kicker">KURASI KOLEKSI / 01</span><h2 id="featured-heading">Buku yang patut kamu temui.</h2><p>Bacaan pilihan yang sedang tersedia di perpustakaan.</p></div><button className="ls-home-textlink" type="button" onClick={() => onExplore()}>Lihat seluruh koleksi <ArrowIcon /></button></div>
        {loading ? <p className="ls-home-empty">Memuat buku pilihan...</p> : featured.length ? <div className="ls-home-feature-grid">{featured.map(book=><BookCard key={book.id} book={book} saved={favoritesSet.has(book.id)} busy={busy} onSave={onFavorite} onBorrow={onBorrow} onDetails={onDetails} compact />)}</div> : <p className="ls-home-empty">Belum ada buku tersedia. Lihat katalog untuk koleksi selengkapnya.</p>}
      </section>

      <section className="ls-home-discover" aria-labelledby="discover-heading"><div><span className="ls-home-kicker">JELAJAHI / 02</span><h2 id="discover-heading">Mulai dari yang kamu suka.</h2><p>Pilih kategori favorit, lalu temukan semua judul yang tersedia di dalamnya.</p></div><div className="ls-home-category-list">{categories.length ? categories.map(category=><button type="button" onClick={()=>onExplore(category)} key={category}>{category}<ArrowIcon /></button>) : <button type="button" onClick={()=>onExplore()}>Semua buku <ArrowIcon /></button>}</div></section>
    </div>
  );
}
