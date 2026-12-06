/** Shared UI state and initial data loading for the LembaraSmart app. 
 * Keep feature-specific actions under src/features/<feature>/*.ts.
 */
import { useCallback, useEffect, useState } from "react";
import type { Book, BookForm, User, View, Role } from "../shared/types";
import { isStaff, staffDashboardView } from "../shared/types";
import { api } from "../shared/api";
import {appViewFromPath,authModeFromPath,bookIdFromPath,
  browserPathForView,forgotPasswordFromPath,isRoleAllowedOnView} from "./paymentRoutes";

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
  const [forgotOpen,setForgotOpenState]=useState(
    ()=>forgotPasswordFromPath(window.location.pathname));
  const setForgotOpen=useCallback((next:boolean)=>{
    setForgotOpenState(next);
    if(next&&window.location.pathname!=="/lupa-password")
      window.history.pushState({lsAuth:"forgot"},"","/lupa-password");
  },[]);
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

  const [authMode,setAuthModeState]=useState<"login"|"register"|null>(
    ()=>authModeFromPath(window.location.pathname));
  const setAuthMode=useCallback((next:"login"|"register"|null)=>{
    setAuthModeState(next);
    if(next){
      setForgotOpenState(false);
      const target=next==="login"?"/login":"/daftar";
      if(window.location.pathname!==target)
        window.history.pushState({lsAuth:next},"",target);
    }
  },[]);
  const [view,setViewState]=useState<View>(()=>appViewFromPath(window.location.pathname)??"home");
  const setView=useCallback((next:View,roleOverride?:Role,bookId?:number)=>{
    const target=browserPathForView(next,roleOverride??user?.role,bookId);
    if(window.location.pathname!==target)
      window.history.pushState({lsView:next},"",target);
    setViewState(next);
  },[user?.role]);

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
  // Browser Back/Forward restores the URL's actual screen instead of a default dashboard.
  useEffect(()=>{
    const restore=()=>{
      const path=window.location.pathname;
      setAuthModeState(authModeFromPath(path));
      setForgotOpenState(forgotPasswordFromPath(path));
      if(authModeFromPath(path)||forgotPasswordFromPath(path)){
        if(user&&!setupRequired){
          setAuthModeState(null);setForgotOpenState(false);
          const fallback=staffDashboardView(user.role);
          window.history.replaceState({lsView:fallback},"",browserPathForView(fallback,user.role));
          setViewState(fallback);
        }else setViewState("home");
        return;
      }
      const route=appViewFromPath(path);
      if(user&&!setupRequired&&(!route||route==="home")){
        const fallback=staffDashboardView(user.role);
        window.history.replaceState({lsView:fallback},"",browserPathForView(fallback,user.role));setViewState(fallback);
      }else if(route==="detail"){
        const book=catalog.find(item=>item.id===bookIdFromPath(path));
        if(book){setDetailBook(book);setViewState("detail");}
        else setViewState("catalog");
      }else if(route&&user&&!setupRequired&&!isRoleAllowedOnView(route,user.role)){
        const fallback=staffDashboardView(user.role);
        window.history.replaceState({lsView:fallback},"",browserPathForView(fallback,user.role));
        setViewState(fallback);
      }else if(route&&!user&&!isRoleAllowedOnView(route,undefined)){
        setAuthModeState("login");setViewState(route);
      }else setViewState(route??"home");
    };
    window.addEventListener("popstate",restore);
    return ()=>window.removeEventListener("popstate",restore);
  },[user,setupRequired,catalog]);

  // Close login/register back to the public homepage when there is no OTP step.
  useEffect(()=>{
    if(loading||user||authMode||forgotOpen||pendingLoginEmail||registerEmail)return;
    const path=window.location.pathname;
    const route=appViewFromPath(path);
    if(authModeFromPath(path)||forgotPasswordFromPath(path)||
      (route&&!isRoleAllowedOnView(route,undefined))){
      window.history.replaceState({lsView:"home"},"","/");
      setViewState("home");
    }
  },[loading,user,authMode,forgotOpen,pendingLoginEmail,registerEmail]);

  const [detailsBackView, setDetailsBackView] = useState<"home" | "catalog" | "favorites" | "member-dashboard" | "admin-dashboard" | "owner-dashboard">("home");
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
        const path=window.location.pathname;
        const requested=appViewFromPath(path);
        if(current&&!me.setup_required){
          if(authModeFromPath(path)||forgotPasswordFromPath(path)){
            setAuthModeState(null);setForgotOpenState(false);
            setView(staffDashboardView(current.role),current.role);
          }else if(requested&&requested!=="home"&&isRoleAllowedOnView(requested,current.role)){
            if(requested==="detail"){
              const id=bookIdFromPath(path);
              const book=books.data?.find(item=>item.id===id);
              if(book){setDetailBook(book);setView("detail",current.role,book.id);}
              else setView("catalog",current.role);
            }else setView(requested,current.role);
          }else setView(staffDashboardView(current.role),current.role);
        }else if(!current&&requested==="detail"){
          const id=bookIdFromPath(path);
          const book=books.data?.find(item=>item.id===id);
          if(book)setDetailBook(book);
          else setView("catalog");
        }else if(!current&&requested&&!isRoleAllowedOnView(requested,undefined)){
          // Keep the attempted private path for redirect after login.
          setAuthModeState("login");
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
