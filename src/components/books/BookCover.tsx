import {useState} from "react";
import {coverSources,type CoverBook} from "./coverSources";
import "./BookCover.css";

export default function BookCover({book,compact=false}:{book:CoverBook;compact?:boolean}){
 const sources=coverSources(book);
 // Changing a cover or ISBN remounts the loader, so a failed request never masks a new upload.
 const key=JSON.stringify(sources.map(source=>source.src));
 return <CoverImage key={key} book={book} compact={compact}/>;
}
function CoverImage({book,compact}:{book:CoverBook;compact:boolean}){
 const [failed,setFailed]=useState<string[]>([]);
 const source=coverSources(book).find(item=>!failed.includes(item.src));
 function fail(src:string){setFailed(previous=>previous.includes(src)?previous:[...previous,src]);}
 return <div className={"book-cover"+(compact?" book-cover--compact":"")} data-cover-kind={source?.kind??"unavailable"}>
  {source?<img key={source.src} src={source.src} alt={"Sampul buku "+book.title} title={source.kind==="isbn"?"Sampul referensi ISBN · "+(source.src.includes("books.google.com")?"Google Books":"Open Library"):undefined} referrerPolicy="no-referrer" loading="lazy" decoding="async" onError={()=>fail(source.src)} onLoad={event=>{if(event.currentTarget.naturalWidth<=1||event.currentTarget.naturalHeight<=1)fail(source.src);}}/>:
   <div className="ls-cover-unavailable" role="img" aria-label="Tanpa sampul asli" title="Sampul asli belum tersedia"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0 0 4h14"/><path d="M8 8h8M8 12h5"/></svg>{!compact&&<span>Sampul belum tersedia</span>}</div>}
 </div>;
}
