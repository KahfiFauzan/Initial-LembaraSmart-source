import {useId} from "react";
import type {Book} from "../../shared/types";
import BookCover from "./BookCover";
import DialogSurface from "../ui/DialogSurface";
import "./BookQuickPreview.css";
type Props={book:Book;saved:boolean;busy:boolean;onSave:(book:Book)=>Promise<void>;onDetails:(book:Book)=>void;onBorrow?:(book:Book)=>void;onDismiss:()=>void};
export default function BookQuickPreview({book,saved,busy,onSave,onDetails,onBorrow,onDismiss}:Props){
 const titleId=useId();
 const run=(fn:(book:Book)=>void)=>{onDismiss();fn(book);};
 return <DialogSurface titleId={titleId} onDismiss={onDismiss} className="ls-preview-dialog">
   <header className="ls-preview-header"><span>Pratinjau buku</span><button className="ls-dialog-close" type="button" onClick={onDismiss} aria-label="Tutup pratinjau">×</button></header>
   <div className="ls-preview-layout">
     <div className="ls-preview-cover"><BookCover book={book} eager/></div>
     <div className="ls-preview-copy"><span className="ls-preview-category">{book.category}</span><h2 id={titleId}>{book.title}</h2><p className="ls-preview-author">{book.author}</p>
       <p className={"ls-preview-stock"+(book.stock>0?"":" unavailable")}><i aria-hidden="true"/>{book.stock>0?book.stock+" eksemplar tersedia":"Belum tersedia"}</p>
       <dl><div><dt>ISBN</dt><dd>{book.isbn}</dd></div>{book.page_count!=null&&<div><dt>Halaman</dt><dd>{book.page_count.toLocaleString("id-ID")}</dd></div>}</dl>
       <p className="ls-preview-synopsis">{book.synopsis||"Sinopsis belum tersedia."}</p>
     </div>
   </div>
   <footer className="ls-preview-actions"><button type="button" className="button button-ghost" disabled={busy} aria-pressed={saved} onClick={()=>void onSave(book)}>{saved?"Hapus dari rak":"Simpan ke rak"}</button><button type="button" className="button button-ghost" onClick={()=>run(onDetails)}>Detail lengkap</button>{onBorrow&&<button type="button" className="button button-primary" disabled={busy||book.stock<1} onClick={()=>run(onBorrow)}>Pinjam buku</button>}</footer>
 </DialogSurface>;
}
