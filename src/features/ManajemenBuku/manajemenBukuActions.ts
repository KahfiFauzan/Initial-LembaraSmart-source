/** Books CRUD, archiving, and cover uploads (staff-only). */
import type { ChangeEvent, FormEvent } from "react";
import type { Book } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import { validateFile } from "../../shared/file";
import { EMPTY_BOOK_FORM } from "../../app/useAppState";
import type { useAppState } from "../../app/useAppState";

type AppState = ReturnType<typeof useAppState>;

export function createManajemenBukuActions(state: AppState) {
  const {
    resetMessages,
    setEditId,
    setBookForm,
    setNewCover,
    setFormOpen,
    busy,
    user,
    setBusy,
    bookForm,
    editId,
    newCover,
    loadCatalog,
    loadAdmin,
    loadFavorites,
    setMessage,
    setError,
    uploadingId,
    setUploadingId
  } = state;

  function startAdd() {
    resetMessages();

    setEditId(null);
    setBookForm({
      ...EMPTY_BOOK_FORM,
    });

    setNewCover(null);
    setFormOpen(true);
  }

  function startEdit(book: Book) {
    resetMessages();

    setEditId(book.id);

    setBookForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      category: book.category,
      stock: book.stock,
      synopsis: book.synopsis ?? "",
      page_count: book.page_count ?? null,
      replacement_price_idr: book.replacement_price_idr ?? null,
    });

    setNewCover(null);
    setFormOpen(true);
  }

  // Mengunggah sampul ke Workers KV.
  async function uploadCover(
    id: number,
    file: File
  ) {
    const form = new FormData();

    form.append("cover", file);

    await api(
      `/api/books/${id}/cover`,
      {
        method: "POST",
        body: form,
      }
    );
  }

  // ------------------------------------
  // CREATE / UPDATE BUKU
  // ------------------------------------
  async function saveBook(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      busy ||
      user?.role !== "owner"
    ) {
      return;
    }

    setBusy(true);
    resetMessages();

    let savedId: number | null =
      null;

    try {
      const payload = {
        ...bookForm,
        isbn: bookForm.isbn
          .replace(/[\s-]/g, "")
          .toUpperCase(),
      };

      if (editId !== null) {
        await api(
          `/api/books/${editId}`,
          jsonRequest(
            "PATCH",
            payload
          )
        );

        savedId = editId;
      } else {
        const result = await api(
          "/api/books",
          jsonRequest(
            "POST",
            payload
          )
        );

        if (!result.id) {
          throw new Error(
            "ID buku tidak ditemukan."
          );
        }

        savedId = result.id;
      }

      // Jika ada foto, upload setelah
      // data buku berhasil disimpan.
      if (newCover) {
        await uploadCover(
          savedId,
          newCover
        );
      }

      await Promise.all([
        loadCatalog(),
        loadAdmin(),
        loadFavorites(),
      ]);

      setFormOpen(false);
      setNewCover(null);
      setEditId(null);

      setMessage(
        "Data buku berhasil disimpan."
      );
    } catch (cause) {
      const info =
        cause instanceof Error
          ? cause.message
          : "Gagal menyimpan buku.";

      setError(
        savedId !== null
          ? `Data buku #${savedId} mungkin sudah tersimpan, tetapi langkah selanjutnya gagal: ${info}`
          : info
      );

      if (savedId !== null) {
        // The metadata already exists: retry the same book, never another INSERT.
        setEditId(savedId);
        await Promise.allSettled([
          loadCatalog(),
          loadAdmin(),
          loadFavorites(),
        ]);
      }
    } finally {
      setBusy(false);
    }
  }

  // ------------------------------------
  // ARSIP / PULIHKAN BUKU
  // ------------------------------------
  async function changeArchive(
    book: Book
  ) {
    if (
      busy ||
      user?.role !== "owner"
    ) {
      return;
    }

    const action =
      book.archived_at
        ? "pulihkan"
        : "arsipkan";

    if (
      !window.confirm(
        `Yakin ingin ${action} buku "${book.title}"?`
      )
    ) {
      return;
    }

    setBusy(true);
    resetMessages();

    try {
      await api(
        `/api/books/${book.id}/${
          book.archived_at
            ? "restore"
            : "archive"
        }`,
        {
          method: "PATCH",
        }
      );

      await Promise.all([
        loadAdmin(),
        loadCatalog(),
        loadFavorites(),
      ]);

      setMessage(
        `Buku berhasil ${
          book.archived_at
            ? "dipulihkan"
            : "diarsipkan"
        }.`
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal memperbarui status."
      );
    } finally {
      setBusy(false);
    }
  }

  // ------------------------------------
  // GANTI FOTO BUKU LAMA
  // ------------------------------------
  async function changeExistingCover(
    bookId: number,
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file =
      event.target.files?.[0];

    event.target.value = "";

    if (
      !file ||
      busy ||
      uploadingId !== null ||
      user?.role !== "owner"
    ) {
      return;
    }

    const problem =
      validateFile(file);

    if (problem) {
      setError(problem);
      return;
    }

    setUploadingId(bookId);
    resetMessages();

    try {
      await uploadCover(
        bookId,
        file
      );

      await Promise.all([
        loadAdmin(),
        loadCatalog(),
        loadFavorites(),
      ]);

      setMessage(
        "Sampul buku berhasil diperbarui."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Upload gagal."
      );
    } finally {
      setUploadingId(null);
    }
  }

  return { startAdd, startEdit, saveBook, changeArchive, changeExistingCover };
}
