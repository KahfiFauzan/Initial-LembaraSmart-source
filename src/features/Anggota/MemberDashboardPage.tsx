import {useState} from "react";
import type {Book,User} from "../../shared/types";
import BookCard from "../../components/books/BookCard";
import BookSkeleton from "../../components/books/BookSkeleton";
import {localCoverSources} from "../../components/books/BookCover";
import ArrowIcon from "../../components/ui/ArrowIcon";
import MemberBookShelf from "./MemberBookShelf";
import MemberHomeActivity from "../Beranda/MemberHomeActivity";
import "../Beranda/BerandaPage.css";
import "./MemberDashboardPage.css";
type Props={user:User;books:Book[];favorites:Book[];busy:boolean;loading:boolean;onSearch:(text:string)=>void;onExplore:()=>void;onFavorites:()=>void;onLoans:()=>void;onDetails:(book:Book)=>void;onBorrow:(book:Book)=>void;onFavorite:(book:Book)=>Promise<void>};
export default function MemberDashboardPage({user,books,favorites,busy,loading,onSearch,onExplore,onFavorites,onLoans,onDetails,onBorrow,onFavorite}:Props){
 const [search,setSearch]=useState("");
 const [shelf,setShelf]=useState<"available"|"saved">("available");
 const saved=new Set(favorites.map(book=>book.id));
 const available=books.filter(book=>book.stock>0&&!book.archived_at).sort((a,b)=>Number(localCoverSources(b).length>0)-Number(localCoverSources(a).length>0));
 const selected=shelf==="saved"?favorites:available;
 return <section className="ls-home ls-member-dashboard" aria-label="Dashboard Anggota">
   <header className="ls-member-welcome"><div><h1>Halo, {user.display_name.trim().split(/\s+/)[0]||"Anggota"}.</h1><p>Pinjaman dan koleksi bacaanmu.</p></div>
     <form className="ls-member-search" onSubmit={event=>{event.preventDefault();onSearch(search.trim());}}><input type="search" aria-label="Cari buku di perpustakaan" placeholder="Cari judul, penulis, atau ISBN" value={search} onChange={event=>setSearch(event.target.value)}/><button className="button button-primary" type="submit">Cari buku</button></form>
   </header>
   <MemberHomeActivity userId={user.id} books={books} favoriteCount={favorites.length} onLoans={onLoans} onFavorites={onFavorites}/>
   <section className="ls-member-library" aria-labelledby="member-library-title">
     <div className="ls-home-section-title"><h2 id="member-library-title">Koleksi bacaan</h2><button className="ls-home-textlink" type="button" onClick={shelf==="saved"?onFavorites:onExplore}>{shelf==="saved"?"Buka rak digital":"Lihat seluruh koleksi"}<ArrowIcon/></button></div>
     <nav className="ls-member-shelves" aria-label="Pilih koleksi"><button type="button" aria-pressed={shelf==="available"} onClick={()=>setShelf("available")}>Tersedia untuk dipinjam <span>{loading?"—":available.length}</span></button><button type="button" aria-pressed={shelf==="saved"} onClick={()=>setShelf("saved")}>Rak digitalku <span>{favorites.length}</span></button></nav>
     {loading?<BookSkeleton/>:selected.length?<MemberBookShelf key={shelf} count={Math.min(selected.length,12)}>{selected.slice(0,12).map(book=><BookCard key={book.id} book={book} saved={saved.has(book.id)} busy={busy} onSave={onFavorite} onBorrow={onBorrow} onDetails={onDetails} compact/>)}</MemberBookShelf>:<div className="ls-member-empty"><h3>{shelf==="saved"?"Rak digital masih kosong":"Tidak ada buku yang tersedia"}</h3><p>{shelf==="saved"?"Simpan buku dari katalog agar mudah ditemukan kembali.":"Periksa katalog untuk melihat koleksi yang lain."}</p><button type="button" className="button button-ghost" onClick={onExplore}>Buka katalog</button></div>}
   </section>
 </section>;
}
