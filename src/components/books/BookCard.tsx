import {useState} from "react";
import BookCover from "./BookCover";
import BookQuickPreview from "./BookQuickPreview";
import ArrowIcon from "../ui/ArrowIcon";
import type { Book } from "../../shared/types";
import "./BookCard.css";

type Props = {
  book: Book;
  saved: boolean;
  busy: boolean;
  onSave: (book: Book) => Promise<void>;
  onDetails: (book: Book) => void;
  onBorrow?: (book: Book) => void;
  compact?: boolean;
};

export default function BookCard({ book, saved, busy, onSave, onDetails, onBorrow, compact = false }: Props) {
  const [previewOpen,setPreviewOpen]=useState(false);
  return (
    <article className={`ls-book-card${compact ? " ls-book-card--compact" : ""}`}>
      <div className="ls-book-art">
        <button className="ls-book-open" type="button" onClick={() => setPreviewOpen(true)}
          aria-label={`Pratinjau ${book.title}`}>
          <BookCover book={book} />
          <span className="ls-book-preview-hint" aria-hidden="true">Pratinjau</span>
        </button>
        <button
          className={`ls-book-save${saved ? " is-saved" : ""}`}
          type="button"
          disabled={busy}
          aria-pressed={saved}
          aria-label={saved ? `Hapus ${book.title} dari Rak Digital` : `Simpan ${book.title} ke rak tersimpan`}
          title={saved ? "Hapus dari Rak Digital" : "Simpan ke Rak Digital"}
          onClick={() => void onSave(book)}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6.5 3.75h11a1 1 0 0 1 1 1V21L12 16.75 5.5 21V4.75a1 1 0 0 1 1-1Z" />
          </svg>
        </button>
      </div>
      <div className="ls-book-info">
        <span className="ls-book-category">{book.category}</span>
        <h3 title={book.title}>
          <button className="ls-book-title-link" type="button" onClick={() => onDetails(book)}>
            {book.title}
          </button>
        </h3>
        <p>{book.author}</p>
        {book.page_count != null && <p className="ls-book-pages" title="Jumlah halaman sesuai edisi buku yang tercatat">{book.page_count.toLocaleString("id-ID")} halaman</p>}
        <div className="ls-book-bottom">
          <span className={book.stock > 0 ? "ls-book-stock" : "ls-book-stock unavailable"}>
            <span className="ls-stock-dot" aria-hidden="true" />
            {book.stock > 0 ? `${book.stock} tersedia` : "Sedang dipinjam"}
          </span>
        </div>
        {onBorrow && !compact && (
          <button className="ls-book-borrow" type="button" onClick={() => onBorrow(book)} disabled={book.stock < 1 || busy}>
            Pinjam buku <ArrowIcon direction="right" size={16} />
          </button>
        )}
      </div>
      {previewOpen&&<BookQuickPreview book={book} saved={saved} busy={busy} onSave={onSave} onDetails={onDetails} onBorrow={onBorrow} onDismiss={()=>setPreviewOpen(false)}/>}
    </article>
  );
}
