/** Catalog detail navigation and loan request submission. 
 * Scan/approve/checkout/return UI remains in src/features/PeminjamanBuku/.
 */
import type { Book } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import type { useAppState } from "../../app/useAppState";

type AppState = ReturnType<typeof useAppState>;

export function createPeminjamanBukuActions(state: AppState) {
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
    setDetailsBackView(view === "favorites" ? "favorites" : view === "catalog" ? "catalog" : user?.role==="owner"?"owner-dashboard":user?.role==="admin"?"admin-dashboard":user?"member-dashboard":"home");
    setDetailBook(book);
    setView("detail",undefined,book.id);
    window.scrollTo({top:0,behavior:"smooth"});
  }

  function requestLoan(book: Book) {
    if (!user) {
      setAuthMode("login");
      setMessage("Masuk terlebih dahulu untuk mengajukan peminjaman.");
      return;
    }
    if (user.role !== "user") {
      setBorrowBook(null);
      setMessage("Pengajuan peminjaman hanya untuk Anggota. Owner dapat memantau dan Admin memproses pengajuan anggota.");
      return;
    }
    resetMessages();
    setBorrowBook(book);
  }

  async function submitLoan(durationDays: number) {
    const local=typeof window!=="undefined"&&
      ["localhost","127.0.0.1","[::1]"].includes(window.location.hostname.toLowerCase());
    const trial=durationDays===0&&local;
    if (user?.role !== "user") {
      setBorrowBook(null);
      setError("Owner/Admin tidak dapat membuat pengajuan pinjaman. Silakan gunakan akun Anggota.");
      return;
    }
    if (!borrowBook || busy || (!trial&&(durationDays<1||durationDays>7))) return;
    setBusy(true);
    resetMessages();
    try {
      const result = await api("/api/loans", jsonRequest("POST", {
        book_id: borrowBook.id,
        // The test flag never changes the persisted CHECK(1..7) schema.
        duration_days: trial ? 1 : durationDays,
        ...(trial ? {test_duration_minutes:2} : {}),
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
