import {useId,useState} from "react";
import type {ChangeEvent,Dispatch,FormEvent,SetStateAction} from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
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
 const coverInputId=useId();
 const editingBook=adminBooks.find(book=>book.id===editId);
 const [failedCover,setFailedCover]=useState("");
 const coverSrc=preview||editingBook?.cover_url||"";
 const [query,setQuery]=useState("");
 const [statusFilter,setStatusFilter]=useState<"all"|"active"|"archived">("all");
 const visibleBooks=adminBooks.filter(book=>(statusFilter==="all"||(statusFilter==="active"?!book.archived_at:!!book.archived_at))&&[book.title,book.author,book.isbn,book.category].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 return (
<section className="section ls-book-management">
              <div className="section-head">
                <div>
                  <span className="eyebrow light">
                    
                  </span>

                  <h2>
                    Manajemen Buku
                  </h2>

                  <p>
                    Kelola judul, sampul, dan jumlah eksemplar. Atur lokasi fisik melalui menu Rak Fisik.
                  </p>
                </div>

                <div className="ls-book-management-actions">
                  <Button type="button" onClick={startAdd} disabled={busy}>
                    + Tambah Buku
                  </Button>
                  <Button variant="outline" type="button" onClick={onOpenRacks}>
                    Atur Rak Fisik
                  </Button>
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
                    <p className="ls-book-management-caption">Isi metadata edisi fisik buku.</p>

                    <button
                      className="button button-ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFormOpen(false);
                        setNewCover(null);
                      }}
                    >
                      Tutup
                    </button>
                  </div>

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

              <div className="ls-ops-surface ls-book-management-search">
                <div className="ls-ops-toolbar">
                  <Input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cari judul, penulis, ISBN atau kategori" aria-label="Cari buku"/>
                  <select aria-label="Status buku" value={statusFilter} onChange={event=>setStatusFilter(event.target.value as typeof statusFilter)}><option value="all">Semua status</option><option value="active">Aktif</option><option value="archived">Diarsipkan</option></select>
                  <span className="ls-ops-hint">{visibleBooks.length} dari {adminBooks.length} judul</span>
                </div>
              </div>

              {/* DAFTAR BUKU ADMIN */}
              <div className="admin-list">
                {visibleBooks.length===0&&<p className="ls-ops-hint">Tidak ada buku sesuai filter.</p>}
                {visibleBooks.map((book) => (
                  <div
                    className="admin-row"
                    key={book.id}
                  >
                    <div className="mini-cover">
                      <BookCover book={book} />
                    </div>

                    <div className="admin-details">
                      <h3>
                        {book.title}
                      </h3>

                      <p>
                        {book.author}
                        {" · ISBN "}
                        {book.isbn}
                      </p>

                      <small>
                        #{book.id}
                        {" · "}
                        Stok {book.stock}
                        {" · "}
                        {book.category}
                        {" · "}
                        {book.page_count ? `${book.page_count} halaman` : "Halaman belum dicatat"}
                        {" · "}
                        {book.replacement_price_idr ? `Penggantian Rp${book.replacement_price_idr.toLocaleString("id-ID")}` : "Harga penggantian belum diisi"}
                      </small>
                    </div>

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
                      <button
                        className="button button-ghost"
                        onClick={() =>
                          startEdit(book)
                        }
                        disabled={busy}
                      >
                        Edit
                      </button>

                      <button
                        className="button button-ghost"
                        onClick={() =>
                          void changeArchive(book)
                        }
                        disabled={busy}
                      >
                        {book.archived_at
                          ? "Pulihkan"
                          : "Arsip"}
                      </button>

                      <label className="button button-ghost file-action">
                        {uploadingId === book.id
                          ? "Mengunggah..."
                          : book.cover_url ? "Ganti Sampul" : "Unggah Sampul"}

                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={
                            uploadingId !== null ||
                            busy
                          }
                          onChange={(e) =>
                            void changeExistingCover(
                              book.id,
                              e
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </section>
 );
}
