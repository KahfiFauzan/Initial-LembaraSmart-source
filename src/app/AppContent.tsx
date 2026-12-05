/** Route/view composition. Each screen owns its own UI in src/features/. */
import { isStaff } from "../shared/types";
import LibraryHero from "../components/layout/LibraryHero";
import AuthPanel from "../features/auth/AuthPanel";
import CatalogPage from "../features/catalog/CatalogPage";
import BookDetail from "../features/catalog/BookDetail";
import HomePage from "../features/home/HomePage";
import WelcomePanel from "../features/home/WelcomePanel";
import ProfilePage from "../features/account/ProfilePage";
import BookManager from "../features/admin/BookManager";
import ForgotPassword from "../features/auth/ForgotPassword";
import OwnerUsers from "../features/owner/OwnerUsers";
import VerifyRegistration from "../features/auth/VerifyRegistration";
import VerifyEmailLogin from "../features/auth/VerifyEmailLogin";
import MemberCirculation from "../features/circulation/MemberCirculation";
import QrLabelsPage from "../features/circulation/QrLabelsPage";
import BorrowDialog from "../features/circulation/BorrowDialog";
import RackPage from "../features/racks/RackPage";
import AccountSetup from "../features/auth/AccountSetup";
import AdminInvitationAccept from "../features/owner/AdminInvitationAccept";
import type { useLibraryState } from "./useLibraryState";
import type { createAuthActions } from "../features/auth/authActions";
import type { createBookActions } from "../features/admin/bookActions";
import type { createFavoriteActions } from "../features/favorites/favoriteActions";
import type { createLoanActions } from "../features/circulation/loanActions";

type Props = {
  state: ReturnType<typeof useLibraryState>;
  authActions: ReturnType<typeof createAuthActions>;
  bookActions: ReturnType<typeof createBookActions>;
  favoriteActions: ReturnType<typeof createFavoriteActions>;
  loanActions: ReturnType<typeof createLoanActions>;
};

export default function AppContent({ state, authActions, bookActions, favoriteActions, loanActions }: Props) {
  const {
    user,
    setupRequired,
    setUser,
    setWelcomeMember,
    setGoogleLinked,
    setSetupRequired,
    setFavorites,
    setAdminBooks,
    setView,
    setAuthMode,
    setMessage,
    catalog,
    message,
    error,
    adminInviteToken,
    setForgotOpen,
    forgotOpen,
    pendingLoginEmail,
    pendingLoginDelivery,
    setPendingLoginEmail,
    setPendingLoginDelivery,
    setAuthForm,
    registerEmail,
    registrationDelivery,
    setRegisterEmail,
    setRegistrationDelivery,
    busy,
    authMode,
    authForm,
    setAuthForm,
    favorites,
    loadFavorites,
    loadAdmin,
    resetMessages,
    view,
    welcomeMember,
    setQuery,
    setCategory,
    setDetailBook,
    detailsBackView,
    detailBook,
    loading,
    category,
    setCategory,
    query,
    setQuery,
    uploadingId,
    adminBooks,
    formOpen,
    setFormOpen,
    editId,
    bookForm,
    setBookForm,
    newCover,
    setNewCover,
    preview,
    setError,
    selectedLoanId,
    loadCatalog,
    borrowBook,
    setBorrowBook
  } = state;

  const { handleAuth, handleGoogle } = authActions;
  const { startAdd, startEdit, saveBook, changeArchive, changeExistingCover } = bookActions;
  const { toggleFavorite } = favoriteActions;
  const { openBookDetail, requestLoan, submitLoan } = loanActions;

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
    <>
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
    </>
  );
}
