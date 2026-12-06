import {useId,useRef,useState} from "react";
import type {ChangeEvent,Dispatch,FormEvent,SetStateAction} from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import BookCover from "../../components/books/BookCover";
import {ArrowLeft,ImageOff,MoreHorizontal,Plus,Search,Archive,ImagePlus,Pencil} from "lucide-react";
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger,DropdownMenuSeparator} from "../../components/ui/dropdown-menu";
import type {Book,BookForm} from "../../shared/types";
import {CATEGORIES} from "../../shared/types";
import {validateFile} from "../../shared/file";
import "./ManajemenBukuPage.css";

type Props={adminBooks:Book[];busy:boolean;uploadingId:number|null;
 formOpen:boolean;setFormOpen:Dispatch<SetStateAction<boolean>>; editId:number|null;
 bookForm:BookForm;setBookForm:Dispatch<SetStateAction<BookForm>>;
 newCover:File|null;setNewCover:Dispatch<SetStateAction<File|null>>;
 preview:string;setError:(value:string)=>void;
 startAdd:()=>void; startEdit:(book:Book)=>void;
 saveBook:(event:FormEvent<HTMLFormElement>)=>Promise<void>;
 changeArchive:(book:Book)=>Promise<void>;
 changeExistingCover:(id:number,event:ChangeEvent<HTMLInputElement>)=>Promise<void>;
 onOpenRacks:()=>void;
};
export default function ManajemenBukuPage({adminBooks,busy,uploadingId,formOpen,setFormOpen,editId,bookForm,setBookForm,newCover,setNewCover,preview,setError,startAdd,startEdit,saveBook,changeArchive,changeExistingCover,onOpenRacks}:Props){
 const coverInputId=useId();
 const editingBook=adminBooks.find(book=>book.id===editId);
 const [failedCover,setFailedCover]=useState("");
 const coverSrc=preview||editingBook?.cover_url||"";
 const [query,setQuery]=useState("");
 const [statusFilter,setStatusFilter]=useState<"all"|"active"|"archived"|"missing">("all");
 const uploadInputs=useRef(new Map<number,HTMLInputElement>());
 const [order,setOrder]=useState<"newest"|"title"|"stock">("newest");
 const missingCover=(book:Book)=>!book.cover_url?.trim();
 const counts={all:adminBooks.length,active:adminBooks.filter(book=>!book.archived_at).length,archived:adminBooks.filter(book=>!!book.archived_at).length,missing:adminBooks.filter(missingCover).length};
 const visibleBooks=adminBooks.filter(book=>(statusFilter==="all"||(statusFilter==="active"?!book.archived_at:statusFilter==="archived"?!!book.archived_at:missingCover(book)))&&[book.title,book.author,book.isbn,book.category].join(" ").toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>order==="title"?a.title.localeCompare(b.title,"id-ID"):order==="stock"?b.stock-a.stock:b.id-a.id);
 const closeForm=()=>{if(!busy){setFormOpen(false);setNewCover(null);}};
 return <section className="ls-book-management ls-inventory" aria-labelledby="ls-inventory-title">
   <header className="ls-inventory-heading">
    <div>{formOpen&&<button type="button" className="ls-inventory-back" onClick={closeForm} disabled={busy}><ArrowLeft size={15}/>Daftar buku</button>}<h1 id="ls-inventory-title">{formOpen?(editId!==null?"Edit buku":"Tambah buku"):"Manajemen Buku"}</h1>{!formOpen&&<p>{counts.active} judul aktif · {adminBooks.filter(book=>!book.archived_at).reduce((sum,book)=>sum+book.stock,0).toLocaleString("id-ID")} eksemplar tersedia</p>}</div>
    {!formOpen&&<div className="ls-book-management-actions"><Button variant="outline" type="button" onClick={onOpenRacks}>Rak fisik</Button><Button type="button" onClick={startAdd} disabled={busy||uploadingId!==null}><Plus size={16}/>Tambah buku</Button></div>}
   </header>
              {/* FORM TAMBAH / EDIT */}
              {formOpen && (
                <form
                  className="book-form ls-inventory-editor"
                  onSubmit={(e) =>
                    void saveBook(e)
                  }
                >
                  <section className="ls-cover-editor" aria-label="Sampul buku">
                    <div className="ls-cover-editor-art">{coverSrc&&failedCover!==coverSrc?<img src={coverSrc} alt="Pratinjau sampul buku" onError={()=>setFailedCover(coverSrc)}/>:<span>{coverSrc?"Sampul gagal dimuat":"Belum ada sampul"}</span>}</div>
                    <div className="ls-cover-editor-info"><h4>Sampul buku</h4><p>Gunakan foto sampul edisi fisik yang sesuai dengan ISBN. JPG, PNG atau WebP, maksimal 2 MB.</p>
                    <label htmlFor={coverInputId} className="button button-ghost file-action ls-cover-upload">{newCover?"Ganti foto":editingBook?.cover_url?"Ganti sampul":"Pilih foto sampul"}<input id={coverInputId} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;const issue=validateFile(file);if(issue){setError(issue);return;}setError("");setFailedCover("");setNewCover(file);}}/></label>
                    {newCover&&<><small>{newCover.name}</small><Button size="sm" variant="ghost" type="button" disabled={busy} onClick={()=>{setNewCover(null);setFailedCover("");}}>Batalkan pilihan</Button></>}
                    {!newCover&&editingBook?.cover_url&&<small>Foto yang sudah tersimpan akan dipertahankan.</small>}</div>
                  </section>

                  <label>
                    Judul Buku

                    <input
                      required
                      maxLength={200}
                      value={bookForm.title}
                      onChange={(e) =>
                        setBookForm({
                          ...bookForm,
                          title: e.target.value,
                        })
                      }
                    />
                  </label>

                  <label>
                    Penulis

                    <input
                      required
                      maxLength={150}
                      value={bookForm.author}
                      onChange={(e) =>
                        setBookForm({
                          ...bookForm,
                          author: e.target.value,
                        })
                      }
                    />
                  </label>

                  <label>
                    ISBN

                    <input
                      required
                      placeholder="ISBN-10 atau ISBN-13"
                      value={bookForm.isbn}
                      onChange={(e) =>
                        setBookForm({
                          ...bookForm,
                          isbn: e.target.value,
                        })
                      }
                    />
                  </label>

                  <label>
                    Kategori

                    <select
                      value={bookForm.category}
                      onChange={(e) =>
                        setBookForm({
                          ...bookForm,
                          category: e.target.value,
                        })
                      }
                    >
                      {CATEGORIES.filter(c=>c!=="Semua").map(
                        (category) => (
                          <option key={category}>
                            {category}
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <label>
                    Jumlah eksemplar fisik (stok tersedia)

                    <input
                      required
                      type="number"
                      min="0"
                      max="10000"
                      step="1"
                      value={bookForm.stock}
                      onChange={(e) =>
                        setBookForm({
                          ...bookForm,
                          stock: Number(
                            e.target.value
                          ),
                        })
                      }
                    />
                  </label>

                  <label>
                    Harga buku tercatat (Rp, opsional)
                    <input type="number" min={1000} max={100000000} step={1}
                      placeholder="Contoh: 120000"
                      value={bookForm.replacement_price_idr ?? ""}
                      onChange={(event) => setBookForm({
                        ...bookForm,
                        replacement_price_idr: event.target.value === "" ? null : Number(event.target.value)
                      })} />
                    <small>Catat harga pembelian buku asli. Kompensasi mengikuti kebijakan kasus yang berlaku.</small>
                  </label>

                  <label>
                    Jumlah Halaman (sesuai edisi fisik, opsional)
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      step={1}
                      placeholder="Contoh: 320"
                      value={bookForm.page_count ?? ""}
                      onChange={(event) => setBookForm({
                        ...bookForm,
                        page_count: event.target.value === "" ? null : Number(event.target.value),
                      })}
                    />
                  </label>

                  <label className="ls-book-synopsis-field">
                    Sinopsis Buku (opsional)
                    <textarea
                      rows={5}
                      maxLength={3000}
                      placeholder="Tulis gambaran isi buku tanpa menyalin bab atau isi lengkapnya..."
                      value={bookForm.synopsis}
                      onChange={(event) => setBookForm({ ...bookForm, synopsis: event.target.value })}
                    />
                    <small>{bookForm.synopsis.length}/3000 karakter</small>
                  </label>

                  <div className="form-actions">
                    <button
                      className="button button-ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => {setFormOpen(false);setNewCover(null);}}
                    >
                      Batal
                    </button>

                    <button
                      className="button button-primary"
                      type="submit"
                      disabled={busy}
                    >
                      {busy
                        ? "Menyimpan..."
                        : "Simpan Buku"}
                    </button>
                  </div>
                </form>
              )}

   {!formOpen&&<div className="ls-inventory-surface">
    <nav className="ls-inventory-tabs" aria-label="Filter koleksi">{([["all","Semua"],["active","Aktif"],["archived","Arsip"],["missing","Tanpa sampul"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={statusFilter===key} onClick={()=>setStatusFilter(key)}>{label}<span>{counts[key]}</span></button>)}</nav>
    <div className="ls-inventory-toolbar"><label className="ls-inventory-search"><Search size={17} aria-hidden="true"/><Input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cari judul, penulis, ISBN..." aria-label="Cari buku"/></label><label className="ls-inventory-sort"><span>Urutkan</span><select aria-label="Urutkan buku" value={order} onChange={event=>setOrder(event.target.value as typeof order)}><option value="newest">Terbaru</option><option value="title">Judul A–Z</option><option value="stock">Stok terbanyak</option></select></label></div>
    <div className="ls-inventory-scroll"><table className="ls-inventory-table"><thead><tr><th scope="col">Buku</th><th scope="col">ISBN</th><th scope="col">Kategori</th><th scope="col" className="ls-inventory-num">Stok</th><th scope="col" className="ls-inventory-num">Harga tercatat</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead><tbody>
     {visibleBooks.length===0?<tr><td colSpan={7} className="ls-inventory-empty">Tidak ada buku sesuai filter.</td></tr>:visibleBooks.map(book=><tr key={book.id}>
       <td><div className="ls-inventory-book"><div className="ls-inventory-thumb">{missingCover(book)?<ImageOff size={17} aria-label="Sampul belum tersedia"/>:<BookCover book={book}/>}</div><div className="ls-inventory-book-text"><button type="button" className="ls-inventory-title-link" disabled={busy||uploadingId!==null} onClick={()=>startEdit(book)}>{book.title}</button><small>{book.author}{missingCover(book)?" · Tanpa sampul":""}</small></div></div></td>
       <td><span className="ls-inventory-isbn">{book.isbn}</span></td><td>{book.category}</td><td className="ls-inventory-num">{book.stock.toLocaleString("id-ID")}</td><td className="ls-inventory-num">{book.replacement_price_idr==null?"—":"Rp"+book.replacement_price_idr.toLocaleString("id-ID")}</td>
       <td><span className="ls-inventory-status" data-archived={!!book.archived_at}><i aria-hidden="true"/>{book.archived_at?"Arsip":"Aktif"}</span></td>
       <td><div className="ls-inventory-actions">
        <Button type="button" variant="ghost" size="sm" onClick={()=>startEdit(book)} disabled={busy||uploadingId!==null}>Edit</Button>
        <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" disabled={busy||uploadingId!==null} aria-label={"Aksi "+book.title}><MoreHorizontal size={18}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={()=>startEdit(book)}><Pencil size={15}/>Edit buku</DropdownMenuItem><DropdownMenuItem onSelect={()=>uploadInputs.current.get(book.id)?.click()}><ImagePlus size={15}/>{missingCover(book)?"Unggah sampul":"Ganti sampul"}</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>void changeArchive(book)}><Archive size={15}/>{book.archived_at?"Pulihkan buku":"Arsipkan buku"}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        <input ref={node=>{if(node)uploadInputs.current.set(book.id,node);else uploadInputs.current.delete(book.id);}} className="sr-only" tabIndex={-1} aria-label={"Unggah sampul "+book.title} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||uploadingId!==null} onChange={event=>void changeExistingCover(book.id,event)}/>
        {uploadingId===book.id&&<span className="ls-inventory-uploading" role="status">Mengunggah…</span>}
       </div></td>
     </tr>)}
    </tbody></table></div>
    <footer className="ls-inventory-footer"><span>{visibleBooks.length.toLocaleString("id-ID")} dari {adminBooks.length.toLocaleString("id-ID")} judul</span>{counts.missing>0&&<button type="button" onClick={()=>{setQuery("");setStatusFilter("missing");}}>{counts.missing} buku belum memiliki sampul</button>}</footer>
   </div>}
 </section>;
}
