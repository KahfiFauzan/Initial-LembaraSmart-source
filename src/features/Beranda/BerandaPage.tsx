import {useEffect,useState} from "react";
import type {Book,User} from "../../shared/types";
import {CATEGORIES} from "../../shared/types";
import {api} from "../../shared/api";
import BookCard from "../../components/books/BookCard";
import BookCover from "../../components/books/BookCover";
import {Button} from "../../components/ui/button";
import {localDate} from "../PeminjamanBuku/memberTypes";
import type {Loan} from "../PeminjamanBuku/memberTypes";
import "./BerandaPage.css";
type Props={books:Book[];favoritesSet:Set<number>;busy:boolean;loading:boolean;onExplore:(category?:string)=>void;onBorrow?:(book:Book)=>void;loanButtonLabel?:string;onDetails:(book:Book)=>void;onFavorite:(book:Book)=>Promise<void>;onLoans:()=>void;user?:User|null;onFavorites?:()=>void;onOpenLoan?:(id:number)=>void};
export default function BerandaPage({books,favoritesSet,busy,loading,onExplore,onBorrow,onDetails,onFavorite,onLoans,user,onFavorites,onOpenLoan,loanButtonLabel="Pinjaman saya"}:Props){
 const [loans,setLoans]=useState<Loan[]>([]);
 const [loanState,setLoanState]=useState<"loading"|"ready"|"error">("loading");
 const member=user?.role==="user";
 const memberId=user?.role==="user"?user.id:null;
 useEffect(()=>{
  let live=true;setLoans([]);
  if(memberId===null)return;
  setLoanState("loading");
  void api<Loan[]>("/api/loans").then(r=>{if(live){setLoans((r.data??[]).filter(loan=>loan.status==="active"||loan.status==="pending"));setLoanState("ready");}}).catch(()=>{if(live)setLoanState("error");});
  return()=>{live=false;};
 },[memberId]);
 const available=books.filter(book=>book.stock>0);
 const saved=books.filter(book=>favoritesSet.has(book.id));
 const categories=CATEGORIES.filter(category=>category!=="Semua"&&books.some(book=>book.category.toLowerCase()===category.toLowerCase()));
 const shelf=(items:Book[])=>items.map(book=><BookCard key={book.id} book={book} compact saved={favoritesSet.has(book.id)} busy={busy} onSave={onFavorite} onBorrow={onBorrow} onDetails={onDetails}/>);
 return <div className="ls-reader-home">
  <header className="ls-reader-heading ls-reader-home-title"><div><h1>{member?"Beranda":"Perpustakaan"}</h1><p>{member?"Halo, "+(user?.display_name.split(" ")[0]??"Anggota")+".":"Temukan buku fisik yang tersedia."}</p></div><Button variant="outline" onClick={()=>onExplore()}>Jelajahi buku</Button></header>
  {member&&<section className="ls-reader-section ls-reader-current"><div className="ls-reader-heading"><h2>Pinjaman berjalan</h2><button type="button" onClick={onLoans}>Lihat semua</button></div>
  {loanState==="loading"?<p className="ls-reader-note" role="status">Memuat pinjaman…</p>:loanState==="error"?<p className="ls-reader-note">Pinjaman belum dapat dimuat. <button type="button" onClick={onLoans}>Buka pinjaman</button></p>:loans.length===0?<div className="ls-reader-current-empty"><p>Belum ada pinjaman aktif.</p><button type="button" onClick={()=>onExplore()}>Cari buku untuk dipinjam</button></div>:<div className="ls-reader-loans">{loans.map(loan=>{const book=books.find(item=>item.id===loan.book_id);return <button className="ls-reader-loan" key={loan.id} type="button" onClick={()=>onOpenLoan?onOpenLoan(loan.id):onLoans()}>
   <div className="ls-reader-loan-cover">{book?<BookCover book={book}/>:loan.cover_url?<img src={loan.cover_url} alt={"Sampul "+loan.title}/>:<span>Sampul belum tersedia</span>}</div><div><strong>{loan.title}</strong><small>{loan.author}</small><span>{loan.status==="pending"?"Menunggu serah terima":loan.due_at!==null&&loan.due_at<Date.now()?"Terlambat":"Sedang dipinjam"}</span>{loan.status==="active"&&<small>Jatuh tempo {localDate(loan.due_at)}</small>}</div></button>;})}</div>}
  </section>}
  {member&&saved.length>0&&<section className="ls-reader-section"><div className="ls-reader-heading"><h2>Disimpan untuk nanti</h2><button type="button" onClick={onFavorites}>Lihat koleksi</button></div><div className="ls-reader-grid">{shelf(saved.slice(0,6))}</div></section>}
  <section className="ls-reader-section"><div className="ls-reader-heading"><h2>Buku tersedia</h2><button type="button" onClick={()=>onExplore()}>Lihat semua</button></div>{loading?<p role="status" className="ls-reader-note">Memuat koleksi…</p>:available.length?<div className="ls-reader-grid">{shelf(available.slice(0,12))}</div>:<div className="ls-reader-current-empty"><p>Belum ada buku tersedia.</p><button type="button" onClick={()=>onExplore()}>Buka katalog</button></div>}</section>
  {categories.length>0&&<section className="ls-reader-section"><div className="ls-reader-heading"><h2>Jelajahi kategori</h2></div><div className="ls-reader-genres">{categories.map(category=><button type="button" key={category} onClick={()=>onExplore(category)}><strong>{category}</strong><small>{books.filter(book=>book.category.toLowerCase()===category.toLowerCase()).length} judul</small></button>)}</div></section>}
  {!member&&<Button variant="outline" onClick={onLoans}>{loanButtonLabel}</Button>}
 </div>;
}
