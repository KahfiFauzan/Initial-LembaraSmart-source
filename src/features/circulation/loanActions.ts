/** Catalog detail navigation and loan request submission. 
 * Scan/approve/checkout/return UI remains in src/features/circulation/.
 */
import type { Book } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import type { useLibraryState } from "../../app/useLibraryState";

type LibraryState = ReturnType<typeof useLibraryState>;

export function createLoanActions(state: LibraryState) {
  const {
    view,
    setDetailsBackView,
    setDetailBook,
    setView,
    user,
    setAuthMode,
    setMessage,
    resetMessages,
    setBorrowBook,
    borrowBook,
    busy,
    setBusy,
    setSelectedLoanId,
    setError
  } = state;

  function openBookDetail(book: Book) {
    setDetailsBackView(view === "favorites" ? "favorites" : view === "catalog" ? "catalog" : "home");
    setDetailBook(book);
    setView("detail");
    window.scrollTo({top:0,behavior:"smooth"});
  }

  function requestLoan(book: Book) {
    if (!user) {
      setAuthMode("login");
      setMessage("Masuk terlebih dahulu untuk mengajukan peminjaman.");
      return;
    }
    resetMessages();
    setBorrowBook(book);
  }

  async function submitLoan(durationDays: number) {
    if (!borrowBook || busy || durationDays < 1 || durationDays > 7) return;
    setBusy(true);
    resetMessages();
    try {
      const result = await api("/api/loans", jsonRequest("POST", {
        book_id: borrowBook.id,
        duration_days: durationDays,
      }));
      setBorrowBook(null);
      setSelectedLoanId(Number(result.id) || null);
      setMessage(result.message || "Pengajuan buku berhasil dikirim.");
      setView("loans");
      window.dispatchEvent(new Event("ls-notifications-updated"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pengajuan gagal.");
      setBorrowBook(null);
    } finally {
      setBusy(false);
    }
  }

  return { openBookDetail, requestLoan, submitLoan };
}
