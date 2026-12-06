import {useState} from "react";
import type {Book} from "../../shared/types";
import "./BookCover.css";

type CoverBook=Pick<Book,"title"|"author"|"isbn"|"cover_url">;
// Local reference images are indexed by ISBN. No remote image request is needed.
import {editionCovers} from "./editionCovers";
export function localCoverSources(book:CoverBook):string[]{
 const uploaded=book.cover_url?.trim();
 const isbn=book.isbn.replace(/[\s-]/g,"").toUpperCase();
 const local=editionCovers[isbn];
 return [...new Set([uploaded,local].filter((value):value is string=>Boolean(value)&&!value!.includes("/book-covers/")))];
}
export default function BookCover({book,compact=false,eager=false}:{book:CoverBook;compact?:boolean;eager?:boolean}){
 const sources=localCoverSources(book);
 return <CoverImage key={JSON.stringify(sources)} book={book} sources={sources} compact={compact} eager={eager}/>;
}
function CoverImage({book,sources,compact,eager}:{book:CoverBook;sources:string[];compact:boolean;eager:boolean}){
 const [failed,setFailed]=useState<string[]>([]);
 const src=sources.find(source=>!failed.includes(source));
 const fail=(source:string)=>setFailed(previous=>previous.includes(source)?previous:[...previous,source]);
 return <div className={"book-cover"+(compact?" book-cover--compact":"")}>
  {src?<img key={src} src={src} alt={"Sampul buku "+book.title} loading={eager?"eager":"lazy"} decoding="async" onError={()=>fail(src)} onLoad={event=>{if(event.currentTarget.naturalWidth<=1||event.currentTarget.naturalHeight<=1)fail(src);}}/>:
    <div className="cover-photo-missing" aria-label="Sampul asli belum tersedia"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="9" cy="8" r="1.5"/><path d="m4 17 5-5 3 3 4-5 4 4"/></svg>{!compact&&<small>Belum ada foto sampul</small>}</div>}
 </div>;
}
