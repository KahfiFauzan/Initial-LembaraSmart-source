/** Shared UI state and initial data loading for the LembaraSmart app. 
 * Keep feature-specific actions under src/features/<feature>/*.ts.
 */
import { useCallback, useEffect, useState } from "react";
import type { Book, BookForm, User, View } from "../shared/types";
import { isStaff, staffDashboardView } from "../shared/types";
import { api } from "../shared/api";
import { browserPathForView, canOpenPaymentView, paymentViewFromPath } from "./paymentRoutes";

export const EMPTY_BOOK_FORM: BookForm = {
  title: "",
  author: "",
  isbn: "",
  category: "Teknologi",
  stock: 1,
  synopsis: "",
  page_count: null,
  replacement_price_idr: null,
};


export function useAppState() {
  const [forgotOpen, setForgotOpen] = useState(false);
  const [registerEmail, setRegisterEmail] = useState("");
  const [registrationDelivery, setRegistrationDelivery] = useState<"local"|"email"|null>(null);
  const [pendingLoginEmail, setPendingLoginEmail] = useState<string|null>(null);
  const [pendingLoginDelivery, setPendingLoginDelivery] = useState<"local"|"email"|null>(null);
  const [user, setUser] =
    useState<User | null>(null);
  const [welcomeMember, setWelcomeMember] = useState<User | null>(null);
  const [, setGoogleLinked] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [adminInviteToken, setAdminInviteToken] = useState("");
  const [ownerInviteToken, setOwnerInviteToken] = useState("");

  // Invitation link uses URL fragment; remove it from the browser address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const adminToken = params.get("admin_invite") || "";
    const ownerToken = params.get("owner_invite") || "";
    if (adminToken || ownerToken) {
      setAdminInviteToken(adminToken);
      setOwnerInviteToken(ownerToken);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const [view, setViewState] =
    useState<View>(() => paymentViewFromPath(window.location.pathname) ?? "home");

  // Only the payment features need their own clean browser URL. Other
  // screens keep the existing SPA navigation and role checks.
  const setView = useCallback((next: View) => {
    const target = browserPathForView(next);
    if (window.location.pathname !== target) {
      window.history.pushState({ lsView: next }, "", target);
    }
    setViewState(next);
  }, []);

  useEffect(() => {
    const backOrForward = () => {
      const page = paymentViewFromPath(window.location.pathname);
      setViewState(page ?? (user && !setupRequired ? staffDashboardView(user.role) : "home"));
    };
    window.addEventListener("popstate", backOrForward);
    return () => window.removeEventListener("popstate", backOrForward);
  }, [user, setupRequired]);

  const [authMode, setAuthMode] =
    useState<"login" | "register" | null>(
      null
    );

  const [authForm, setAuthForm] =
    useState({
      display_name: "",
      email: "",
      password: "",
    });

  const [catalog, setCatalog] =
    useState<Book[]>([]);

  const [favorites, setFavorites] =
    useState<Book[]>([]);

  const [adminBooks, setAdminBooks] =
    useState<Book[]>([]);

  const [query, setQuery] =
    useState("");

  const [category, setCategory] = useState("Semua");

  const [formOpen, setFormOpen] =
    useState(false);

  const [editId, setEditId] =
    useState<number | null>(null);

  const [bookForm, setBookForm] =
    useState<BookForm>({
      ...EMPTY_BOOK_FORM,
    });

  const [newCover, setNewCover] =
    useState<File | null>(null);

  const [preview, setPreview] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [uploadingId, setUploadingId] =
    useState<number | null>(null);
  const [borrowBook, setBorrowBook] = useState<Book | null>(null);
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [detailsBackView, setDetailsBackView] = useState<"home" | "catalog" | "favorites">("home");
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const loadCatalog =
    useCallback(async () => {
      const result =
        await api<Book[]>("/api/books");

      setCatalog(result.data || []);
    }, []);

  const loadFavorites =
    useCallback(async () => {
      const result =
        await api<Book[]>(
          "/api/favorites"
        );

      setFavorites(result.data || []);
    }, []);

  const loadAdmin =
    useCallback(async () => {
      const result =
        await api<Book[]>(
          "/api/admin/books"
        );

      setAdminBooks(result.data || []);
    }, []);

  // Saat halaman dibuka:
  // periksa sesi, buku, dan favorit.
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [me, books] =
          await Promise.all([
            api("/api/auth/me"),
            api<Book[]>("/api/books"),
          ]);

        if (!active) return;

        setCatalog(books.data || []);

        const current =
          me.user || null;

        setUser(current);
        if (current && !me.setup_required) {
          const requested = paymentViewFromPath(window.location.pathname);
          setView(requested && canOpenPaymentView(requested, current.role)
            ? requested : staffDashboardView(current.role));
        }
        setSetupRequired(Boolean(me.setup_required));
        setGoogleLinked(Boolean(me.google_linked));

        if (current && !me.setup_required) {
          const fav =
            await api<Book[]>(
              "/api/favorites"
            );

          if (active) {
            setFavorites(fav.data || []);
          }

          if (isStaff(current.role)) {
            const admin =
              await api<Book[]>(
                "/api/admin/books"
              );

            if (active) {
              setAdminBooks(
                admin.data || []
              );
            }
          }
        }
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Gagal memuat aplikasi."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Preview foto yang dipilih dari komputer.
  useEffect(() => {
    if (!newCover) {
      setPreview("");
      return;
    }

    const src =
      URL.createObjectURL(newCover);

    setPreview(src);

    return () => {
      URL.revokeObjectURL(src);
    };
  }, [newCover]);

  function resetMessages() {
    setError("");
    setMessage("");
  }

  return {
    forgotOpen,
    setForgotOpen,
    registerEmail,
    setRegisterEmail,
    registrationDelivery,
    setRegistrationDelivery,
    pendingLoginEmail,
    setPendingLoginEmail,
    pendingLoginDelivery,
    setPendingLoginDelivery,
    user,
    setUser,
    welcomeMember,
    setWelcomeMember,
    setGoogleLinked,
    setupRequired,
    setSetupRequired,
    adminInviteToken,
    setAdminInviteToken,
    ownerInviteToken,
    setOwnerInviteToken,
    view,
    setView,
    authMode,
    setAuthMode,
    authForm,
    setAuthForm,
    catalog,
    setCatalog,
    favorites,
    setFavorites,
    adminBooks,
    setAdminBooks,
    query,
    setQuery,
    category,
    setCategory,
    formOpen,
    setFormOpen,
    editId,
    setEditId,
    bookForm,
    setBookForm,
    newCover,
    setNewCover,
    preview,
    setPreview,
    loading,
    setLoading,
    busy,
    setBusy,
    uploadingId,
    setUploadingId,
    borrowBook,
    setBorrowBook,
    detailBook,
    setDetailBook,
    detailsBackView,
    setDetailsBackView,
    selectedLoanId,
    setSelectedLoanId,
    message,
    setMessage,
    error,
    setError,
    loadCatalog,
    loadFavorites,
    loadAdmin,
    resetMessages
  };
}
