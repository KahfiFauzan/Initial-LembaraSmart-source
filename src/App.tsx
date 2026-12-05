import {
  useCallback,
  useEffect,
  useState,
} from "react";

import type {
  ChangeEvent,
  FormEvent,
} from "react";

import "./styles/global.css";
import "./styles/buttons.css";
import "./styles/sections.css";
import "./styles/responsive.css";
import type {Book,BookForm,User,View} from "./shared/types";
import { GoogleAuthProvider, signInWithPopup, signOut } from "@firebase/auth";
import { auth as firebaseAuth } from "./firebase";
import {isStaff} from "./shared/types";
import {api,jsonRequest} from "./shared/api";
import {validateFile} from "./shared/file";
import SiteHeader from "./components/layout/SiteHeader";
import LibraryHero from "./components/layout/LibraryHero";
import AuthPanel from "./features/auth/AuthPanel";
import CatalogPage from "./features/catalog/CatalogPage";
import BookDetail from "./features/catalog/BookDetail";
import HomePage from "./features/home/HomePage";
import WelcomePanel from "./features/home/WelcomePanel";
import ProfilePage from "./features/account/ProfilePage";
import BookManager from "./features/admin/BookManager";
import ForgotPassword from "./features/auth/ForgotPassword";
import OwnerUsers from "./features/owner/OwnerUsers";
import VerifyRegistration from "./features/auth/VerifyRegistration";
import VerifyEmailLogin from "./features/auth/VerifyEmailLogin";
import MemberCirculation from "./features/circulation/MemberCirculation";
import QrLabelsPage from "./features/circulation/QrLabelsPage";
import BorrowDialog from "./features/circulation/BorrowDialog";
import RackPage from "./features/racks/RackPage";
import AccountSetup from "./features/auth/AccountSetup";
import AdminInvitationAccept from "./features/owner/AdminInvitationAccept";

const BLANK_BOOK: BookForm = {
  title: "",
  author: "",
  isbn: "",
  category: "Teknologi",
  stock: 1,
  synopsis: "",
  page_count: null,
  replacement_price_idr: null,
};

export default function App() {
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

  // Invitation link uses URL fragment; remove it from the browser address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("admin_invite") || "";
    if (token) {
      setAdminInviteToken(token);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const [view, setView] =
    useState<View>("home");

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
      ...BLANK_BOOK,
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

  // ------------------------------------
  // MENGAMBIL DATA DARI API
  // ------------------------------------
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

  // ------------------------------------
  // LOGIN / REGISTER
  // ------------------------------------
  async function handleAuth(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!authMode || busy) return;

    setBusy(true);
    resetMessages();

    try {
      const url =
        authMode === "register"
          ? "/api/auth/register"
          : "/api/auth/login";

      const result = await api(
        url,
        jsonRequest(
          "POST",
          authForm
        )
      );

      if (authMode === "register") {
        if (!result.pending) throw new Error("Pendaftaran belum dikirim sebagai OTP.");
        setRegisterEmail(authForm.email.trim().toLowerCase());
        setRegistrationDelivery(result.delivery === "local" ? "local" : "email");
        setAuthMode(null);
        setMessage(result.message || "Permintaan kode OTP berhasil diproses.");
        return;
      }

      if (result.pending_otp && authMode === "login") {
        setPendingLoginEmail(authForm.email.trim().toLowerCase());
        setPendingLoginDelivery(result.delivery === "local" ? "local" : "email");
        setAuthForm(previous => ({...previous, password:""}));
        setAuthMode(null);
        setMessage(result.message || "Masukkan kode OTP yang diterima melalui email untuk menyelesaikan login.");
        return;
      }

      if (!result.user) {
        throw new Error("Respons akun tidak valid.");
      }

      setUser(result.user);
      setSetupRequired(Boolean(result.setup_required));
      setGoogleLinked(Boolean(result.google_linked));
      setAuthMode(null);

      setAuthForm({
        display_name: "",
        email: "",
        password: "",
      });

      if (!result.setup_required) await loadFavorites();

      if (!result.setup_required && isStaff(result.user.role)) {
        await loadAdmin();
      }

      setMessage(
        `Selamat datang, ${result.user.display_name}!`
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Login gagal."
      );
    } finally {
      setBusy(false);
    }
  }

  // Google dipakai untuk autentikasi, sementara sesi aplikasi tetap cookie D1.
  // Akun Owner/Admin lama hanya bisa di-link setelah login D1.
  async function handleGoogle(link = false) {
    if (busy) return;
    if (!firebaseAuth) {
      setError("Firebase belum dikonfigurasi. Periksa VITE_FIREBASE_* di .env.local.");
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const signedIn = await signInWithPopup(firebaseAuth, provider);
      const idToken = await signedIn.user.getIdToken();
      const result = await api(
        link ? "/api/auth/firebase/link" : "/api/auth/firebase/google",
        jsonRequest("POST", { idToken })
      );

      if (link) {
        setGoogleLinked(true);
        setMessage("Akun Google berhasil dihubungkan. Login Google sudah aktif.");
      } else {
        if (!result.user) throw new Error("Akun dari backend belum diterima.");
        setUser(result.user);
        setWelcomeMember(result.new_account ? result.user : null);
        const me = await api("/api/auth/me");
        setSetupRequired(Boolean(me.setup_required));
        setGoogleLinked(true);
        setAuthMode(null);
        setRegisterEmail("");
        setForgotOpen(false);
        setAuthForm({ display_name: "", email: "", password: "" });
        if (!me.setup_required) await loadFavorites();
        if (!me.setup_required && isStaff(result.user.role)) await loadAdmin();
        setMessage(`Selamat datang, ${result.user.display_name}!`);
      }
    } catch (cause) {
      const info = cause instanceof Error ? cause.message : "Login Google gagal.";
      setError(info.includes("popup-closed-by-user")
        ? "Login Google dibatalkan."
        : info);
    } finally {
      // Akun Firebase tidak dipakai sebagai sesi kedua yang terpisah.
      await signOut(firebaseAuth).catch(() => undefined);
      setBusy(false);
    }
  }

  async function logout() {
    if (busy) return;

    setBusy(true);
    resetMessages();

    try {
      await api("/api/auth/logout", {
        method: "POST",
      });

      setUser(null);
      setWelcomeMember(null);
      setGoogleLinked(false);
      setSetupRequired(false);
      setFavorites([]);
      setAdminBooks([]);

      setView("home");
      setFormOpen(false);

      setMessage(
        "Kamu sudah logout."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal logout."
      );
    } finally {
      setBusy(false);
    }
  }

  // ------------------------------------
  // FORM ADMIN
  // ------------------------------------
  function startAdd() {
    resetMessages();

    setEditId(null);
    setBookForm({
      ...BLANK_BOOK,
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
      !isStaff(user?.role)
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
      !isStaff(user?.role)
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
      !isStaff(user?.role)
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

  // ------------------------------------
  // FAVORIT USER
  // ------------------------------------
  async function toggleFavorite(
    book: Book
  ) {
    if (!user) {
      setAuthMode("login");

      setMessage(
        "Masuk terlebih dahulu untuk menyimpan favorit."
      );

      return;
    }

    if (busy) return;

    const isFavorite =
      favorites.some(
        (item) => item.id === book.id
      );

    setBusy(true);
    resetMessages();

    try {
      await api(
        `/api/favorites/${book.id}`,
        {
          method: isFavorite
            ? "DELETE"
            : "POST",
        }
      );

      await loadFavorites();

      setMessage(
        isFavorite
          ? "Dihapus dari favorit."
          : "Ditambahkan ke favorit."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal mengubah favorit."
      );
    } finally {
      setBusy(false);
    }
  }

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

  const favoritesSet =
    new Set(
      favorites.map(
        (book) => book.id
      )
    );
  const currentDetail = detailBook
    ? catalog.find(book => book.id === detailBook.id) || detailBook
    : null;

  return (
    <div className="site">
      <SiteHeader user={user} setupRequired={setupRequired} view={view} busy={busy} setView={setView} setFormOpen={setFormOpen} onLogin={() => {resetMessages();setAuthMode("login");setForgotOpen(false);}} onLogout={() => void logout()} onProfile={() => {resetMessages();setAuthMode(null);setForgotOpen(false);setView("profile");window.scrollTo({top:0,behavior:"smooth"});}} onViewLoan={(id) => { setSelectedLoanId(id); setView("loans"); }} />

      <main className="main">
        {setupRequired && user ? (
          <AccountSetup user={user} onComplete={() => {
            setUser(null);
            setWelcomeMember(null);
            setGoogleLinked(false);
            setSetupRequired(false);
            setFavorites([]);
            setAdminBooks([]);
            setView("home");
            setAuthMode("login");
            setMessage("Akun pribadi berhasil dibuat. Silakan login dengan email dan password baru; akun dummy tetap tersedia di localhost.");
          }} />
        ) : (<>
        {(view === "admin" || view === "owner" || view === "loans" || view === "racks") && <LibraryHero view={view} count={catalog.length} />}

        {message && (
          <div
            className="alert alert-success"
            role="status"
          >
            {message}
          </div>
        )}

        {error && (
          <div
            className="alert alert-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {adminInviteToken && (
          <AdminInvitationAccept
            token={adminInviteToken}
            user={user}
            onLogin={() => { setView("home"); setAuthMode("login"); setForgotOpen(false); }}
            onRegister={() => { setView("home"); setAuthMode("register"); setForgotOpen(false); }}
            onComplete={() => { window.location.assign("/"); }}
          />
        )}

        {forgotOpen && !user && (
          <ForgotPassword
            onBack={() => {
              setForgotOpen(false);
              setAuthMode("login");
              resetMessages();
            }}
          />
        )}

        {pendingLoginEmail && !user && (
          <VerifyEmailLogin email={pendingLoginEmail} delivery={pendingLoginDelivery}
            onBack={() => {
              setPendingLoginEmail(null); setPendingLoginDelivery(null);
              setAuthMode("login"); resetMessages();
            }}
            onVerified={async (account, setup, linked) => {
              setUser(account);
              setSetupRequired(setup);
              setGoogleLinked(linked);
              setPendingLoginEmail(null);
              setPendingLoginDelivery(null);
              setAuthForm({display_name:"",email:"",password:""});
              if (!setup) await loadFavorites();
              if (!setup && isStaff(account.role)) await loadAdmin();
              setMessage(`Selamat datang, ${account.display_name}!`);
            }} />
        )}

        {registerEmail && !user && (
          <VerifyRegistration email={registerEmail} delivery={registrationDelivery} onBack={() => {setRegisterEmail("");setRegistrationDelivery(null);setAuthMode("login");resetMessages();}} onVerified={async (account) => {
            setUser(account);setGoogleLinked(false);setRegisterEmail("");setRegistrationDelivery(null);setAuthForm({display_name:"",email:"",password:""});
            await loadFavorites();setWelcomeMember(account);setView("home");setMessage(`Akun berhasil diverifikasi. Selamat datang, ${account.display_name}!`);
          }} />
        )}

        {/* FORM LOGIN / REGISTER */}
        {authMode && !user && !registerEmail && !pendingLoginEmail && (
          <AuthPanel authMode={authMode} authForm={authForm} setAuthForm={setAuthForm} busy={busy} handleAuth={handleAuth} setAuthMode={setAuthMode} setForgotOpen={setForgotOpen} resetMessages={resetMessages} handleGoogle={() => handleGoogle(false)} />
        )}

        {view === "home" && user && !setupRequired && welcomeMember?.id === user.id && (
          <WelcomePanel member={user}
            onExplore={() => {setWelcomeMember(null);setQuery("");setCategory("Semua");setView("catalog");}}
            onFavorites={() => {setWelcomeMember(null);setQuery("");setCategory("Semua");setView("favorites");}}
            onClose={() => setWelcomeMember(null)}
          />
        )}

        {view === "profile" && user && (
          <ProfilePage user={user} onUserUpdated={updated => setUser(updated)}
            onPasswordChanged={() => {
              setUser(null);setWelcomeMember(null);setGoogleLinked(false);
              setSetupRequired(false);setFavorites([]);setAdminBooks([]);
              setView("home");setForgotOpen(false);setAuthMode("login");
              setAuthForm({display_name:"",email:"",password:""});
              resetMessages();
              setMessage("Password LembaraSmart berhasil diperbarui. Semua sesi lama sudah ditutup. Silakan login kembali.");
            }}
            onBack={() => setView("home")}
          />
        )}

        {view === "home" && (
          <HomePage
            books={catalog}
            favoritesSet={favoritesSet}
            busy={busy}
            loading={loading}
            onExplore={(selectedCategory = "Semua") => {
              setCategory(selectedCategory);
              setQuery("");
              setView("catalog");
            }}
            onLoans={() => {
              if (user) setView("loans");
              else { resetMessages(); setAuthMode("login"); setMessage("Masuk terlebih dahulu untuk melihat pinjaman."); }
            }}
            onBorrow={requestLoan}
            onDetails={openBookDetail}
            onFavorite={toggleFavorite}
          />
        )}

        {/* KATALOG DAN FAVORIT */}
        {(view === "catalog" || view === "favorites") && (
          <CatalogPage mode={view} books={view === "favorites" ? favorites : catalog} category={category} setCategory={setCategory} query={query} setQuery={setQuery} busy={busy} loading={loading} favoritesSet={favoritesSet} toggleFavorite={toggleFavorite} onDetails={openBookDetail} onBorrow={requestLoan} />
        )}

        {view === "detail" && currentDetail && (
          <BookDetail book={currentDetail} saved={favoritesSet.has(currentDetail.id)}
            busy={busy} loggedIn={Boolean(user)}
            onBack={() => { setView(detailsBackView); setDetailBook(null); }}
            onBorrow={requestLoan} onSave={toggleFavorite} />
        )}

        {view === "loans" && user && (
          <MemberCirculation user={user} focusLoanId={selectedLoanId} refresh={async () => {
            await loadCatalog();
            if (isStaff(user.role)) await loadAdmin();
          }} />
        )}

        {view === "racks" && isStaff(user?.role) && (
          <RackPage books={catalog} />
        )}
        {view === "labels" && isStaff(user?.role) && (
          <QrLabelsPage />
        )}

        {/* HALAMAN KHUSUS ADMIN */}
        {view === "admin" &&
          isStaff(user?.role) && (
            <BookManager adminBooks={adminBooks} busy={busy} uploadingId={uploadingId} formOpen={formOpen} setFormOpen={setFormOpen} editId={editId} bookForm={bookForm} setBookForm={setBookForm} newCover={newCover} setNewCover={setNewCover} preview={preview} setError={setError} startAdd={startAdd} startEdit={startEdit} saveBook={saveBook} changeArchive={changeArchive} changeExistingCover={changeExistingCover} />
          )}
        {view === "owner" && user?.role === "owner" && (
          <OwnerUsers />
        )}
        </>)}
      </main>

      {!setupRequired && borrowBook && user && (
        <BorrowDialog
          book={borrowBook}
          busy={busy}
          onClose={() => setBorrowBook(null)}
          onConfirm={submitLoan}
        />
      )}
      <footer className="footer">
        <span>
          LembaraSmart
        </span>

        <span>
          Designed & Developed by
          Kahfi Fauzan Habibi
        </span>
      </footer>
    </div>
  );
}
