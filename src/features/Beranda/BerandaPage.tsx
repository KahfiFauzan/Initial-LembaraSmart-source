import {useState} from "react";
import type { Book,User } from "../../shared/types";
import MemberHomeActivity from "./MemberHomeActivity";
import BookSkeleton from "../../components/books/BookSkeleton";
import { CATEGORIES } from "../../shared/types";
import BookCard from "../../components/books/BookCard";
import BookCover, {localCoverSources} from "../../components/books/BookCover";
import ArrowIcon from "../../components/ui/ArrowIcon";
import "./BerandaPage.css";

type Props = {
  books: Book[];
  user?:User|null;
  onSearch:(query:string)=>void;
  onFavorites:()=>void;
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

export default function BerandaPage({ books, user, onSearch, onFavorites, favoritesSet, busy, loading, onExplore, onBorrow, onDetails, onFavorite, onLoans, loanButtonLabel = "Pinjaman saya" }: Props) {
  const [search,setSearch]=useState("");
  const member=user?.role==="user";
  const available = books.filter(book => book.stock > 0);
  const featured = [...available].sort((a,b)=>Number(localCoverSources(b).length>0)-Number(localCoverSources(a).length>0)).slice(0, 5);
  const spotlight = featured.filter(book=>localCoverSources(book).length>0).slice(0, 3);
  const categories = CATEGORIES.filter(category => category !== "Semua" && books.some(book => book.category.toLocaleLowerCase("id-ID") === category.toLocaleLowerCase("id-ID"))).slice(0, 5);
  const totalCopies = books.reduce((sum, book) => sum + Math.max(book.stock, 0), 0);

  return (
    <div className="ls-home">
      {member&&user?<><section className="ls-member-welcome" aria-labelledby="home-title"><div><h1 id="home-title">Halo, {user.display_name.trim().split(/\s+/)[0]||"Anggota"}.</h1><p>Temukan bacaan berikutnya dan kelola pinjamanmu.</p></div><form className="ls-member-search" onSubmit={event=>{event.preventDefault();onSearch(search.trim());}}><input type="search" aria-label="Cari buku di perpustakaan" placeholder="Cari judul, penulis, atau ISBN" value={search} onChange={event=>setSearch(event.target.value)}/><button className="button button-primary" type="submit">Cari buku</button></form></section><MemberHomeActivity key={user.id} userId={user.id} books={books} favoriteCount={favoritesSet.size} onLoans={onLoans} onFavorites={onFavorites}/></>:<section className="ls-home-hero" aria-labelledby="home-title">
        <div className="ls-home-copy">
          <div className="ls-home-kicker">Perpustakaan LembaraSmart</div>
          <h1 id="home-title">Setiap halaman <em>punya ceritanya.</em></h1>
          <p>Temukan bacaan berikutnya, cek ketersediaan buku, dan ajukan peminjaman.</p>
          <div className="ls-home-actions"><button className="ls-home-primary" type="button" onClick={() => onExplore()}>Jelajahi koleksi <ArrowIcon /></button><button className="ls-home-secondary" type="button" onClick={onLoans}>{loanButtonLabel} <ArrowIcon direction="right" /></button></div>
          <div className="ls-home-stats"><span><strong>{loading ? "—" : books.length}</strong> judul buku</span><span className="ls-stat-divider"/><span><strong>{loading ? "—" : totalCopies}</strong> eksemplar tersedia</span></div>
        </div>
        <div className="ls-home-stage" aria-label="Sampul buku pilihan perpustakaan">
          <div className="ls-stage-top"><span>Dari koleksi perpustakaan</span></div>
          {spotlight.length > 0 ? <div className="ls-stage-books">{spotlight.map((book,index)=><button type="button" className={`ls-stage-book ls-stage-book-${index+1}`} key={book.id} onClick={() => onDetails(book)} aria-label={`Lihat detail ${book.title}`}><BookCover book={book}/></button>)}</div> : <div className="ls-stage-placeholder"><p>{loading ? "Sedang menyiapkan koleksi..." : "Belum ada sampul untuk buku yang tersedia"}</p></div>}
          
        </div>
      </section>}

      <section className="ls-home-featured" aria-labelledby="featured-heading">
        <div className="ls-home-section-title"><div><h2 id="featured-heading">Tersedia untuk dipinjam</h2></div><button className="ls-home-textlink" type="button" onClick={() => onExplore()}>Lihat seluruh koleksi <ArrowIcon /></button></div>
        {loading ? <BookSkeleton/> : featured.length ? <div className="ls-home-feature-grid">{featured.map(book=><BookCard key={book.id} book={book} saved={favoritesSet.has(book.id)} busy={busy} onSave={onFavorite} onBorrow={onBorrow} onDetails={onDetails} compact />)}</div> : <p className="ls-home-empty">Belum ada buku tersedia. Lihat katalog untuk koleksi selengkapnya.</p>}
      </section>

      <section className="ls-home-discover" aria-labelledby="discover-heading"><div><h2 id="discover-heading">Jelajahi kategori</h2></div><div className="ls-home-category-list">{categories.length ? categories.map(category=><button type="button" onClick={()=>onExplore(category)} key={category}>{category}<ArrowIcon /></button>) : <button type="button" onClick={()=>onExplore()}>Semua buku <ArrowIcon /></button>}</div></section>
    </div>
  );
}
