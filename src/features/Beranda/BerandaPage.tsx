import type { Book } from "../../shared/types";
import { CATEGORIES } from "../../shared/types";
import BookCard from "../../components/books/BookCard";
import { Button } from "../../components/ui/button";
import { Search, ArrowRight, BookOpen } from "lucide-react";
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
  const available = books.filter(book=>book.stock>0);
  const categories=CATEGORIES.filter(category=>category!=="Semua"&&books.some(book=>book.category.toLowerCase()===category.toLowerCase()));
  return <div className="ls-reader-home">
    <section className="ls-reader-intro">
      <div><h1>Perpustakaan LembaraSmart</h1><p>Cari buku, simpan bacaan, dan ajukan peminjaman.</p>
      <form className="ls-reader-search" onSubmit={event=>{event.preventDefault();onExplore();}}>
        <Button type="submit"><Search size={16}/> Jelajahi katalog</Button>
        <Button type="button" variant="outline" onClick={onLoans}>{loanButtonLabel}</Button>
      </form></div>
      <div className="ls-reader-totals"><span><strong>{loading?"—":books.length}</strong>Judul buku</span><span><strong>{loading?"—":available.length}</strong>Judul tersedia</span></div>
    </section>
    <section className="ls-reader-section"><div className="ls-reader-heading"><h2>Kategori buku</h2></div>
      <div className="flex gap-2 flex-wrap">{["Semua",...categories].map(category=><Button key={category} variant="outline" onClick={()=>onExplore(category)}>{category}</Button>)}</div>
    </section>
    <section className="ls-reader-section"><div className="ls-reader-heading"><h2>Buku tersedia</h2><Button variant="ghost" onClick={()=>onExplore()}>Lihat semua <ArrowRight size={16}/></Button></div>
      {loading?<p role="status">Memuat koleksi...</p>:available.length?<div className="ls-reader-grid">{available.slice(0,8).map(book=><BookCard key={book.id} book={book} saved={favoritesSet.has(book.id)} busy={busy} onSave={onFavorite} onBorrow={onBorrow} onDetails={onDetails}/>)}</div>:<div className="ls-reader-empty"><BookOpen size={28}/><h3>Belum ada buku tersedia</h3><p>Periksa kembali katalog perpustakaan.</p><Button variant="outline" onClick={()=>onExplore()}>Buka katalog</Button></div>}
    </section>
  </div>;
}
