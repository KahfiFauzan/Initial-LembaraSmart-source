import {useState} from "react";
import {coverSources,type CoverBook} from "./coverSources";
import "./BookCover.css";

/** Prefer uploaded covers; reuse the original bundled illustrations as fallback. */
export default function BookCover({book,compact=false}:{book:CoverBook;compact?:boolean}){
 const [failed,setFailed]=useState<string[]>([]);
 const source=coverSources(book).find(item=>!failed.includes(item.src));
 const palette=["#24465E","#4D6264","#77634E","#32536C","#685F7D","#795D65"];
 const index=[...book.title].reduce((sum,ch)=>sum+ch.charCodeAt(0),0)%palette.length;
 return <div className={"book-cover"+(compact?" book-cover--compact":"")} data-cover-kind={source?source.illustration?"illustration":"uploaded":"placeholder"}>
  {source?<img key={source.src} src={source.src} alt={"Sampul buku "+book.title+(source.illustration?" (ilustrasi)":"")} title={source.illustration?"Ilustrasi katalog, bukan foto edisi asli":undefined} loading="lazy" decoding="async" onError={()=>setFailed(previous=>previous.includes(source.src)?previous:[...previous,source.src])}/>:<div className="cover-fallback cover-fallback--editorial" style={{background:palette[index]}} aria-label="Tanpa sampul asli">
   <small>Ilustrasi</small><strong>{book.title||"Buku"}</strong><span>{book.author}</span>
  </div>}
 </div>;
}
