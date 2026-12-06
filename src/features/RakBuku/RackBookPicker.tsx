import {useEffect,useId,useRef,useState} from "react";
import type {Book} from "../../shared/types";
import {searchRackBooks} from "./rackBookOptions";
import "./RackBookPicker.css";

export function RackCover({book,compact=false}:{book:Book;compact?:boolean}){
 const cover=book.cover_url?.trim()||"";
 const [failed,setFailed]=useState("");
 return <span className={"rack-picker-cover"+(compact?" is-compact":"")}>
   {cover&&failed!==cover?<img src={cover} alt={"Sampul buku "+book.title} decoding="async" loading="lazy" onError={()=>setFailed(cover)}/>:<span className="rack-picker-cover-empty" aria-label="Tanpa sampul">{cover?"Gagal dimuat":"Belum ada sampul"}</span>}
 </span>;
}
export default function RackBookPicker({books,value,onChange,disabled=false}:{books:Book[];value:string;onChange:(id:string)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState("");
 const id=useId();
 const container=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const search=useRef<HTMLInputElement>(null);
 const selected=books.find(book=>String(book.id)===value);
 const matches=searchRackBooks(books,query);
 useEffect(()=>{
  if(!open)return;
  search.current?.focus();
  function outside(event:PointerEvent){if(event.target instanceof Node&&!container.current?.contains(event.target))setOpen(false);}
  function escape(event:KeyboardEvent){if(event.key==="Escape"){setOpen(false);trigger.current?.focus();}}
  document.addEventListener("pointerdown",outside);
  document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
 },[open]);
 function choose(book:Book){if(disabled)return;onChange(String(book.id));setQuery("");setOpen(false);trigger.current?.focus();}
 return <div className="rack-book-picker" ref={container}>
  {selected?<div className="rack-picker-selected">
    <RackCover book={selected}/>
    <div className="rack-picker-trigger-text"><strong>{selected.title}</strong><span>{selected.author}</span><small>ISBN {selected.isbn} · {selected.category}</small><small>{selected.stock} eksemplar tersedia</small></div>
    <button id="rack-book" type="button" className="rack-picker-trigger is-selected" ref={trigger} disabled={disabled} aria-expanded={open} aria-controls={open?id+"-results":undefined} onClick={()=>{setQuery("");setOpen(x=>!x);}}>{open?"Tutup pencarian":"Ganti buku"}</button>
   </div>:<button id="rack-book" type="button" className="rack-picker-trigger" ref={trigger} disabled={disabled} aria-expanded={open} aria-controls={open?id+"-results":undefined} onClick={()=>{setQuery("");setOpen(x=>!x);}}>Pilih buku berdasarkan sampul atau judul <span aria-hidden="true">⌄</span></button>}
  {open&&<div className="rack-picker-panel" id={id+"-results"}>
   <label htmlFor={id+"-search"}>Cari judul, penulis atau ISBN</label><input ref={search} id={id+"-search"} type="search" placeholder="Cari buku…" value={query} onChange={event=>setQuery(event.target.value)}/>
   <p className="rack-picker-count" aria-live="polite">{matches.length} dari {books.length} judul</p>
   <div className="rack-picker-options" role="group" aria-label="Hasil pencarian buku">
    {matches.length?matches.map(book=><button type="button" key={book.id} className="rack-picker-option" aria-pressed={value===String(book.id)} disabled={disabled} onClick={()=>choose(book)}>
     <RackCover book={book} compact/><span className="rack-picker-option-info"><strong>{book.title}</strong><span>{book.author}</span><small>ISBN {book.isbn}</small></span><span className="rack-picker-stock">{book.stock}<small>tersedia</small></span><span className="rack-picker-option-indicator">{value===String(book.id)?"Dipilih":"Pilih"}</span>
    </button>):<p className="rack-picker-no-results" role="status">Tidak ada buku sesuai pencarian.</p>}
   </div>
  </div>}
  {selected&&<p className="rack-picker-current"><strong>Judul terpilih:</strong> Cocokkan edisi ISBN dan kode LSB dengan buku fisik.</p>}
 </div>;
}
