import {useState,useMemo,useEffect} from "react";
import type {ChangeEvent,Dispatch,FormEvent,SetStateAction} from "react";
import BookCover from "../../components/books/BookCover";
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
 const [query,setQuery]=useState("");
 const [status,setStatus]=useState<"all"|"active"|"archived">("all");
 const [page,setPage]=useState(1);
 const [actionsId,setActionsId]=useState<number|null>(null);
 useEffect(()=>{if(actionsId===null)return;const close=(event:PointerEvent)=>{if(!(event.target instanceof Element)||!event.target.closest(".ls-management-action-menu"))setActionsId(null);};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){document.getElementById("ls-book-actions-"+actionsId)?.focus();setActionsId(null);}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);};},[actionsId]);
 const filtered=useMemo(()=>adminBooks.filter(book=>(status==="all"||(status==="active"?!book.archived_at:!!book.archived_at))&&`${book.title} ${book.author} ${book.isbn} ${book.category}`.toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))),[adminBooks,status,query]);
 const pages=Math.max(1,Math.ceil(filtered.length/12));
 const currentPage=Math.min(page,pages);
 const selectedBook=adminBooks.find(book=>book.id===editId);
 return (
<section className="section ls-management-modern">
              <div className="section-head">
                <div>

                  <h2>
                    Manajemen Buku
                  </h2>

                  <p>
                    Kelola judul, stok, harga penggantian, dan sampul buku.
                  </p>
                </div>

                <div className="ls-book-management-actions">
                  <button className="button button-primary" type="button" onClick={startAdd}>
                    + Tambah Buku
                  </button>
                  <button className="button button-ghost" type="button" onClick={onOpenRacks}>
                    Atur Rak Fisik
                  </button>
                </div>
              </div>

              {/* FORM TAMBAH / EDIT */}
              {formOpen && (
                <form
                  className="book-form"
                  onSubmit={(e) =>
                    void saveBook(e)
                  }
                >
                  <div className="form-title">
                    <h3>
                      {editId !== null
                        ? `Edit Buku #${editId}`
                        : "Tambah Buku Baru"}
                    </h3>
                    <p className="ls-book-management-caption">Setelah disimpan, atur lokasi eksemplar melalui Rak Fisik.</p>

                    <button
                      className="button button-ghost"
                      type="button"
                      onClick={() => {
                        setFormOpen(false);
                        setNewCover(null);
                      }}
                    >
                      Tutup
                    </button>
                  </div>

                  <div className="ls-management-cover-field">
                    <div className="ls-management-cover-preview">{preview?<img src={preview} alt="Preview sampul"/>:selectedBook?<BookCover book={selectedBook}/>:<span>Belum ada foto sampul</span>}</div>
                    <div className="ls-management-cover-control">                  <label>
                    Foto Sampul
                    (opsional, maks. 2 MB)

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file =
                          event.target.files?.[0] ||
                          null;

                        if (!file) {
                          setNewCover(null);
                          return;
                        }

                        const issue =
                          validateFile(file);

                        if (issue) {
                          setError(issue);
                          event.target.value = "";
                          return;
                        }

                        setError("");
                        setNewCover(file);
                      }}
                    />
                  </label>

 {newCover&&<p className="ls-book-management-caption">{newCover.name} <button type="button" className="ls-management-text-button" onClick={()=>setNewCover(null)}>Hapus pilihan</button></p>}</div>
                  </div>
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
                    Harga penggantian bila buku rusak (Rp, opsional)
                    <input type="number" min={1000} max={100000000} step={1}
                      placeholder="Contoh: 120000"
                      value={bookForm.replacement_price_idr ?? ""}
                      onChange={(event) => setBookForm({
                        ...bookForm,
                        replacement_price_idr: event.target.value === "" ? null : Number(event.target.value)
                      })} />
                    <small>Isi harga buku asli sesuai pembelian/penggantian. Jangan menggunakan harga perkiraan.</small>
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
                      onClick={() =>
                        setFormOpen(false)
                      }
                    >
                      Batal
                    </button>

                    <button
                      className="button button-primary"
                      disabled={busy}
                    >
                      {busy
                        ? "Menyimpan..."
                        : "Simpan Buku"}
                    </button>
                  </div>
                </form>
              )}


              {/* DAFTAR BUKU ADMIN */}
              <div className="ls-management-list-heading"><div><strong>Koleksi buku</strong><span>{filtered.length} dari {adminBooks.length} judul</span></div><div className="ls-management-filters"><input aria-label="Cari buku" type="search" placeholder="Cari judul, penulis, ISBN..." value={query} onChange={e=>{setActionsId(null);setQuery(e.target.value);setPage(1);}}/><select aria-label="Status buku" value={status} onChange={e=>{setActionsId(null);setStatus(e.target.value as typeof status);setPage(1);}}><option value="all">Semua status</option><option value="active">Aktif</option><option value="archived">Arsip</option></select></div></div>
              <div className="admin-list">
                {filtered.length===0&&<p className="ls-management-empty">Tidak ada buku yang cocok.</p>}
                {filtered.slice((currentPage-1)*12,currentPage*12).map((book) => (
                  <div
                    className="admin-row"
                    key={book.id}
                  >
                    <div className="mini-cover">
                      <BookCover book={book} />
                    </div>

                    <div className="admin-details">
                      <h3><button type="button" className="ls-management-title" disabled={busy} onClick={()=>{startEdit(book);window.scrollTo({top:0,behavior:"smooth"});}}>{book.title}</button></h3>

                      <p>
                        {book.author}
                        {" · ISBN "}
                        {book.isbn}
                      </p>

                      <small>
                        {book.category}
                        {" · "}
                        {book.page_count ? `${book.page_count} halaman` : "Halaman belum dicatat"}
                        {" · "}
                        {book.replacement_price_idr ? `Penggantian Rp${book.replacement_price_idr.toLocaleString("id-ID")}` : "Harga penggantian belum diisi"}
                      </small>
                    </div>

                    <div className="ls-management-stock"><strong>{book.stock}</strong><small>tersedia</small></div>
                    <span
                      className={
                        book.archived_at
                          ? "status archived"
                          : "status active"
                      }
                    >
                      {book.archived_at
                        ? "Diarsipkan"
                        : "Aktif"}
                    </span>

                    <div className="admin-actions">
                      <button type="button" className="ls-management-edit" onClick={()=>{setActionsId(null);startEdit(book);window.scrollTo({top:0,behavior:"smooth"});}} disabled={busy}>Edit</button>
                      <div className="ls-management-action-menu">
                        <button type="button" id={"ls-book-actions-"+book.id} className="ls-management-more" aria-label={"Tindakan lainnya "+book.title} aria-expanded={actionsId===book.id} aria-controls={"ls-book-menu-"+book.id} onClick={()=>setActionsId(previous=>previous===book.id?null:book.id)} disabled={busy||uploadingId!==null}>···</button>
                        {actionsId===book.id&&<div id={"ls-book-menu-"+book.id} className="ls-management-menu-panel">
                          <label className="file-action">{uploadingId===book.id?"Mengunggah...":"Ganti sampul"}<input type="file" aria-label={"Ganti sampul "+book.title} accept="image/jpeg,image/png,image/webp" disabled={uploadingId!==null||busy} onChange={event=>{setActionsId(null);void changeExistingCover(book.id,event);}}/></label>
                          <button type="button" className={book.archived_at?"":"is-archive"} disabled={busy} onClick={()=>{setActionsId(null);void changeArchive(book);}}>{book.archived_at?"Pulihkan buku":"Arsipkan buku"}</button>
                        </div>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {pages>1&&<div className="ls-management-pagination"><span>Halaman {currentPage} dari {pages}</span><button className="button button-ghost" type="button" disabled={currentPage<=1} onClick={()=>{setActionsId(null);setPage(currentPage-1);}}>Sebelumnya</button><button className="button button-ghost" type="button" disabled={currentPage>=pages} onClick={()=>{setActionsId(null);setPage(currentPage+1);}}>Berikutnya</button></div>}
            </section>
 );
}
