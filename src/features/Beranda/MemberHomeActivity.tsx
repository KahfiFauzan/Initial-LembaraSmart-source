import {useEffect,useState} from "react";
import type {Book} from "../../shared/types";
import {api} from "../../shared/api";
import {localDate,statusLabel,type Loan} from "../PeminjamanBuku/memberTypes";
import BookCover from "../../components/books/BookCover";
import "./MemberHomeActivity.css";
export default function MemberHomeActivity({userId,books,favoriteCount,onLoans,onFavorites}:{userId:number;books:Book[];favoriteCount:number;onLoans:()=>void;onFavorites:()=>void}){
 const [loans,setLoans]=useState<Loan[]|null>(null);
 const [error,setError]=useState("");
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let active=true;
  void api<Loan[]>("/api/loans").then(result=>{
    if(!Array.isArray(result.data))throw Error("Data pinjaman tidak lengkap.");
    if(active){setLoans(result.data.filter(loan=>loan.user_id===userId));setError("");}
  }).catch(()=>{if(active)setError("Aktivitas belum dapat dimuat.");});
  return ()=>{active=false;};
 },[userId,attempt]);
 const open=loans?.filter(loan=>loan.status==="active"||loan.status==="pending")??[];
 const priority=[...open].sort((a,b)=>Number(b.status==="active")-Number(a.status==="active")||(a.due_at??Infinity)-(b.due_at??Infinity))[0];
 const cover=priority&&(books.find(book=>book.id===priority.book_id)??{title:priority.title,author:priority.author,isbn:priority.isbn,cover_url:null});
 const overdue=priority?.status==="active"&&priority.due_at!==null&&priority.due_at<Date.now();
 return <section className="ls-member-activity" aria-label="Aktivitas perpustakaan">
   <div className="ls-member-activity-summary">
     <div><span>Pinjaman aktif & pengajuan</span><strong>{error||loans===null?"—":open.length}<small> / 3</small></strong><button type="button" onClick={onLoans}>Lihat pinjaman <span aria-hidden="true">↗</span></button></div>
     <div><span>Rak digital</span><strong>{favoriteCount}<small> judul</small></strong><button type="button" onClick={onFavorites}>Buka rak <span aria-hidden="true">↗</span></button></div>
   </div>
   <div className="ls-member-priority">
    {error?<div><strong>{error}</strong><button type="button" onClick={()=>{setError("");setLoans(null);setAttempt(value=>value+1);}}>Coba lagi</button></div>:loans===null?<p role="status">Memuat aktivitas…</p>:priority&&cover?<><div className="ls-member-priority-cover"><BookCover book={cover} compact/></div><div><span className={overdue?"is-late":""}>{overdue?"Lewat jatuh tempo":statusLabel(priority)}</span><strong>{priority.title}</strong><p>{priority.status==="pending"?"Menunggu serah terima di perpustakaan.":localDate(priority.due_at)}</p></div><button type="button" onClick={onLoans} aria-label={"Buka pinjaman "+priority.title}>→</button></>:<div><strong>Belum ada pinjaman aktif</strong><p>Buku yang kamu ajukan akan muncul di sini.</p></div>}
   </div>
 </section>;
}
