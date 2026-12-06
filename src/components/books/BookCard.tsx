import BookCover from "./BookCover";
import {Bookmark} from "lucide-react";
import type {Book} from "../../shared/types";
import "./BookCard.css";
type Props={book:Book;saved:boolean;busy:boolean;onSave:(book:Book)=>Promise<void>;onDetails:(book:Book)=>void;onBorrow?:(book:Book)=>void;compact?:boolean};
export default function BookCard({book,saved,busy,onSave,onDetails,onBorrow,compact=false}:Props){
 return <article className={"ls-book-card"+(compact?" ls-book-card--compact":"")} aria-label={book.title+" · "+book.category}>
  <button className="ls-book-open" type="button" onClick={()=>onDetails(book)} aria-label={"Lihat detail buku "+book.title}><BookCover book={book}/></button>
  <div className="ls-book-info"><h3><button className="ls-book-title-link" type="button" onClick={()=>onDetails(book)} title={book.title}>{book.title}</button></h3><p>{book.author}</p>
   <div className="ls-book-meta"><span className={"ls-book-stock"+(book.stock<1?" unavailable":"")}>{book.stock>0?book.stock+" tersedia":"Tidak tersedia"}</span><button className="ls-book-save" type="button" disabled={busy} aria-pressed={saved} aria-label={saved?"Hapus "+book.title+" dari Rak Digital":"Simpan "+book.title+" ke rak tersimpan"} onClick={()=>void onSave(book)}><Bookmark size={16} fill={saved?"currentColor":"none"}/></button></div>
   {onBorrow&&!compact&&<button className="ls-reader-borrow" type="button" disabled={busy||book.stock<1} onClick={()=>onBorrow(book)}>Pinjam</button>}
  </div>
 </article>;
}
