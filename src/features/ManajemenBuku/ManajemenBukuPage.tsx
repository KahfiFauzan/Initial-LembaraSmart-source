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
 return (
<section className="section">
              <div className="section-head">
                <div>
                  <span className="eyebrow light">
                    OWNER / KOLEKSI
                  </span>

                  <h2>
                    Manajemen Buku
                  </h2>

                  <p>
                    Tambahkan judul dan stok buku di sini. Admin hanya mengajukan perubahan.
                    Setelah tersimpan, buka Rak Fisik untuk menentukan lokasi setiap eksemplar.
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
                    <p className="ls-book-management-caption">Judul + ISBN masuk ke katalog. Rak fisik tidak dibuat di formulir buku.</p>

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

                  <label>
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

                  {preview && (
                    <div className="preview">
                      <img
                        src={preview}
                        alt="Preview sampul"
                      />

                      <span>
                        {newCover?.name}
                      </span>

                      <button
                        className="button button-ghost"
                        type="button"
                        onClick={() =>
                          setNewCover(null)
                        }
                      >
                        Hapus pilihan
                      </button>
                    </div>
                  )}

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

              <div className="ls-book-management-next">
                <strong>Setelah buku disimpan, apa berikutnya?</strong>
                <p>Buka <b>Rak Fisik</b> → <b>Penempatan eksemplar</b> → pilih judul
                  → tentukan rak pada setiap kode buku. Katalog berisi judul,
                  sedangkan rak menyimpan lokasi fisiknya.</p>
                <button type="button" onClick={onOpenRacks}>Lanjut ke Rak Fisik</button>
              </div>

              {/* DAFTAR BUKU ADMIN */}
              <div className="admin-list">
                {adminBooks.map((book) => (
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
                          : "Ganti Sampul"}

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
