import {useEffect,useId,useRef,useState} from "react";
import type {Book} from "../../shared/types";
import {searchRackBooks} from "./rackBookOptions";
import "./RackBookPicker.css";

function BookCover({book,compact=false}:{book:Book;compact?:boolean}){
  const [broken,setBroken]=useState(false);
  const cover=book.cover_url?.trim()||"";
  return <span className={"rack-picker-cover"+(compact?" is-compact":"")}>
    {cover&&!broken?
      <img key={cover} src={cover} alt={"Sampul buku "+book.title}
        loading="lazy" decoding="async" onError={()=>setBroken(true)}/>:
      <span className="rack-picker-cover-empty" aria-label="Sampul belum tersedia">
        <span className="rack-picker-cover-symbol" aria-hidden="true"/>
        <small>Tanpa sampul</small>
      </span>}
  </span>;
}

type Props={
  books:Book[];
  value:string;
  onChange:(bookId:string)=>void;
};

/** A compact, accessible visual book selector; a native <select> cannot show covers. */
export default function RackBookPicker({books,value,onChange}:Props){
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
    function onOutside(event:PointerEvent){
      if(event.target instanceof Node&&!container.current?.contains(event.target))
        setOpen(false);
    }
    function onEscape(event:KeyboardEvent){
      if(event.key==="Escape"){
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown",onOutside);
    document.addEventListener("keydown",onEscape);
    return ()=>{
      document.removeEventListener("pointerdown",onOutside);
      document.removeEventListener("keydown",onEscape);
    };
  },[open]);

  function choose(book:Book){
    onChange(String(book.id));
    setQuery("");
    setOpen(false);
    trigger.current?.focus();
  }

  return <div className="rack-book-picker" ref={container}>
    <button id="rack-book" type="button" className={"rack-picker-trigger"+(open?" is-open":"")}
      ref={trigger} aria-expanded={open} aria-controls={open?id+"-results":undefined}
      onClick={()=>{setQuery("");setOpen(current=>!current);}}>
      {selected?<BookCover key={selected.id} book={selected} compact/>:
        <span className="rack-picker-cover rack-picker-cover-placeholder" aria-hidden="true">
          <span className="rack-picker-cover-symbol"/>
        </span>}
      <span className="rack-picker-trigger-text">
        <strong>{selected?selected.title:"Pilih buku berdasarkan sampul atau judul"}</strong>
        <small>{selected?
          selected.author+" · ISBN "+selected.isbn:
          "Cari judul, penulis, atau ISBN untuk menghindari salah buku"}</small>
      </span>
      <span className="rack-picker-chevron" aria-hidden="true">{open?"▴":"▾"}</span>
    </button>
    {open&&<div className="rack-picker-panel" id={id+"-results"}>
      <label htmlFor={id+"-search"}>Cari buku dalam katalog</label>
      <input ref={search} id={id+"-search"} type="search"
        placeholder="Contoh: Atomic Habits, penulis, atau ISBN"
        value={query} onChange={event=>setQuery(event.target.value)}/>
      <p className="rack-picker-count" aria-live="polite">
        {matches.length} judul ditemukan dari {books.length} buku asli
      </p>
      <div className="rack-picker-options" role="group" aria-label="Pilih buku berdasarkan sampul dan judul">
        {matches.length?matches.map(book=>
          <button type="button" key={book.id} className="rack-picker-option"
            aria-pressed={value===String(book.id)} onClick={()=>choose(book)}>
            <BookCover book={book}/>
            <span className="rack-picker-option-info">
              <strong>{book.title}</strong>
              <span>{book.author}</span>
              <small>ISBN {book.isbn} · {book.category}</small>
              <small>Stok katalog: {book.stock} eksemplar</small>
            </span>
            <span className="rack-picker-option-indicator" aria-hidden="true">
              {value===String(book.id)?"✓":"Pilih"}
            </span>
          </button>):
          <p className="rack-picker-no-results" role="status">
            Tidak ada judul yang cocok. Periksa ejaan atau nomor ISBN.
          </p>}
      </div>
    </div>}
    {selected&&<p className="rack-picker-current">
      <strong>Judul terpilih:</strong> {selected.title} · ISBN {selected.isbn}.
      Cocokkan sampul dan kode eksemplar sebelum menentukan rak.
    </p>}
  </div>;
}
