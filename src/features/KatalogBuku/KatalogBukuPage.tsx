import { useMemo, useState } from "react";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import BookCard from "../../components/books/BookCard";
import ArrowIcon from "../../components/ui/ArrowIcon";
import { CATEGORIES } from "../../shared/types";
import type { Book } from "../../shared/types";
import "./KatalogBukuPage.css";

type Props = {
  mode: "catalog" | "favorites";
  books: Book[];
  favoritesSet: Set<number>;
  category: string;
  setCategory: (category: string) => void;
  query: string;
  setQuery: (query: string) => void;
  busy: boolean;
  loading: boolean;
  toggleFavorite: (book: Book) => Promise<void>;
  onDetails: (book: Book) => void;
  onBorrow?: (book: Book) => void;
  onBrowseCatalog?: () => void;
};

type SortOption = "default" | "title" | "stock";

export default function KatalogBukuPage({ mode, books, favoritesSet, category, setCategory, query, setQuery, busy, loading, toggleFavorite, onDetails, onBorrow, onBrowseCatalog }: Props) {
  const [availability, setAvailability] = useState<"all" | "available">("all");
  const [sort, setSort] = useState<SortOption>("default");
  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  const filtered = useMemo(() => {
    const items = books.filter(book => {
      const matchesCategory = category === "Semua" || book.category.toLocaleLowerCase("id-ID") === category.toLocaleLowerCase("id-ID");
      const searchable = `${book.title} ${book.author} ${book.isbn} ${book.category}`.toLocaleLowerCase("id-ID");
      return matchesCategory && (availability === "all" || book.stock > 0) && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
    if (sort === "title") items.sort((a,b) => a.title.localeCompare(b.title,"id-ID"));
    if (sort === "stock") items.sort((a,b) => b.stock - a.stock);
    return items;
  }, [books, category, availability, sort, normalizedQuery]);
  const catalogMode = mode === "catalog";
  const clearFilters = () => { setCategory("Semua"); setQuery(""); setAvailability("all"); setSort("default"); };

  return (
    <section className="catalog-section" aria-labelledby="catalog-heading">
      <div className="catalog-topline">
        <div>
          <span className="catalog-eyebrow">{catalogMode ? "KOLEKSI / BUKU FISIK" : "RAK DIGITAL / FAVORIT PRIBADI"}</span>
          <h1 id="catalog-heading">{catalogMode ? "Katalog buku" : "Rak Digital Saya"}</h1>
          <p>{catalogMode ? "Jelajahi koleksi, cari bacaanmu, dan cek ketersediaan buku sebelum meminjam." : "Daftar buku yang kamu simpan untuk dipinjam nanti. Ini bukan e-book; setiap judul masih berupa buku fisik di perpustakaan."}</p>
        </div>
        <label className="catalog-search-wrap">
          <span className="sr-only">Cari judul, penulis, atau ISBN</span>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="10.9" cy="10.9" r="7"/><path d="m16 16 4.5 4.5"/></svg>
          <Input value={query} onChange={event => setQuery(event.target.value)} type="search" placeholder="Cari buku, penulis, atau ISBN..." autoComplete="off" />
        </label>
      </div>
      {!catalogMode && <div className="catalog-digital-how">
        <strong>Cara memakai Rak Digital</strong>
        <span>01 Buka katalog buku</span>
        <span>02 Tekan ikon simpan pada buku</span>
        <span>03 Buku muncul di rak pribadi</span>
        <button type="button" onClick={onBrowseCatalog}>Jelajahi katalog</button>
      </div>}
      <div className="catalog-toolbar">
        <div className="catalog-tabs" role="group" aria-label="Pilih kategori buku">
          {CATEGORIES.map(c => (
            <Button key={c} variant={category===c?"secondary":"ghost"} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</Button>
          ))}
        </div>
      </div>
      <div className="catalog-controls">
        <p className="catalog-count" role="status">{loading ? "Memuat koleksi..." : `${filtered.length} dari ${books.length} judul`}</p>
        <div className="catalog-control-group">
          <label className="catalog-available"><input type="checkbox" checked={availability === "available"} onChange={event => setAvailability(event.target.checked ? "available" : "all")} /> Hanya yang tersedia</label>
          <label className="catalog-sort">Urutkan <select aria-label="Urutkan buku" value={sort} onChange={event => setSort(event.target.value as SortOption)}><option value="default">Relevan</option><option value="title">Judul A–Z</option><option value="stock">Stok terbanyak</option></select></label>
        </div>
      </div>
      {loading ? (
        <div className="catalog-empty" role="status"><h2>Sedang menyiapkan koleksi...</h2><p>Data buku sedang diambil dari perpustakaan.</p></div>
      ) : filtered.length === 0 ? (
        <div className="catalog-empty"><h2>{!catalogMode && books.length === 0 ? "Rak Digital masih kosong." : catalogMode && books.length === 0 ? "Katalog belum tersedia." : "Buku belum ditemukan."}</h2>
        <p>{!catalogMode && books.length === 0 ? "Simpan buku dari katalog dengan ikon bookmark. Setelah disimpan, bukunya tampil di sini." : catalogMode && books.length === 0 ? "Petugas belum menambahkan buku ke katalog." : "Coba kata kunci lain atau lihat semua kategori."}</p>
        <button type="button" className="catalog-clear" onClick={!catalogMode && books.length === 0 ? onBrowseCatalog : clearFilters}>
          {!catalogMode && books.length === 0 ? "Jelajahi katalog buku" : "Tampilkan semua buku"} <ArrowIcon direction="right" size={16} />
        </button></div>
      ) : (
        <div className="catalog-grid">
          {filtered.map(book => <BookCard key={book.id} book={book} saved={favoritesSet.has(book.id)} busy={busy} onSave={toggleFavorite} onDetails={onDetails} onBorrow={catalogMode ? onBorrow : undefined} />)}
        </div>
      )}
      <div className="catalog-outro"><span>LEMBARASMART / PERPUSTAKAAN</span><span>Baca, pinjam, dan kembalikan dengan mudah.</span></div>
    </section>
  );
}
