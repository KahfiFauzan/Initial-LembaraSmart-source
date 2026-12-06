import {useState} from "react";
import type {Book} from "../../shared/types";
import "./BookCover.css";

/** Only show the catalog's actual edition image. Missing images are explicitly marked. */
export default function BookCover({book}:{book:Book}){
 const src=book.cover_url?.trim()||"";
 const [failed,setFailed]=useState("");
 return <div className="book-cover">
  {src&&failed!==src?<img src={src} alt={"Sampul "+book.title} loading="lazy" decoding="async" onError={()=>setFailed(src)}/>:<div className="ls-cover-missing"><span>{src?"Sampul gagal dimuat":"Sampul belum tersedia"}</span><strong>{book.title}</strong></div>}
 </div>;
}
