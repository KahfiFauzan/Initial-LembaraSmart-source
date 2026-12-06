/** Page composition. Each screen owns its own UI in src/features/. */
import { useEffect, useState } from "react";
import { isStaff, staffDashboardView } from "../shared/types";
import LoginAuth from "../features/LoginAuth/LoginAuth";
import KatalogBukuPage from "../features/KatalogBuku/KatalogBukuPage";
import DetailBuku from "../features/KatalogBuku/DetailBuku";
import BerandaPage from "../features/Beranda/BerandaPage";
import SambutanAnggota from "../features/Beranda/SambutanAnggota";
import ProfilAkunPage from "../features/ProfilAkun/ProfilAkunPage";
import ManajemenBukuPage from "../features/ManajemenBuku/ManajemenBukuPage";
import ForgotPassword from "../features/LoginAuth/ForgotPassword";
import ManajemenPenggunaPage from "../features/ManajemenPengguna/ManajemenPenggunaPage";
import OwnerDashboardPage from "../features/Owner/OwnerDashboardPage";
import OwnerReportsPage from "../features/Owner/OwnerReportsPage";
import AdminDashboardPage from "../features/Admin/AdminDashboardPage";
import VerifyRegistration from "../features/LoginAuth/VerifyRegistration";
import VerifyEmailLogin from "../features/LoginAuth/VerifyEmailLogin";
import PeminjamanBukuPage from "../features/PeminjamanBuku/PeminjamanBukuPage";
import OwnerLoansPage from "../features/Owner/OwnerLoansPage";
import FinesPage from "../features/Pembayaran/FinesPage";
import QrisSettingsPage from "../features/Pembayaran/QrisSettingsPage";
import {appViewFromPath,isRoleAllowedOnView} from "./paymentRoutes";
import QrLabelsPage from "../features/PeminjamanBuku/QrLabelsPage";
import BorrowDialog from "../features/PeminjamanBuku/BorrowDialog";
import RakBukuPage from "../features/RakBuku/RakBukuPage";
import AccountSetup from "../features/LoginAuth/AccountSetup";
import AdminInvitationAccept from "../features/ManajemenPengguna/AdminInvitationAccept";
import OwnerInvitationAccept from "../features/ManajemenPengguna/OwnerInvitationAccept";
import type { useAppState } from "./useAppState";
import type { createLoginAuthActions } from "../features/LoginAuth/loginAuthActions";
import type { createManajemenBukuActions } from "../features/ManajemenBuku/manajemenBukuActions";
import type { createFavoritBukuActions } from "../features/FavoritBuku/favoritBukuActions";
import type { createPeminjamanBukuActions } from "../features/PeminjamanBuku/peminjamanBukuActions";

type Props = {
  state: ReturnType<typeof useAppState>;
  loginAuthActions: ReturnType<typeof createLoginAuthActions>;
  manajemenBukuActions: ReturnType<typeof createManajemenBukuActions>;
  favoritBukuActions: ReturnType<typeof createFavoritBukuActions>;
  peminjamanBukuActions: ReturnType<typeof createPeminjamanBukuActions>;
};

export default function AppPages({ state, loginAuthActions, manajemenBukuActions, favoritBukuActions, peminjamanBukuActions }: Props) {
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
    ownerInviteToken,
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
    query,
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
    setSelectedLoanId,
    loadCatalog,
    borrowBook,
    setBorrowBook
  } = state;

  const [billingFocusId,setBillingFocusId]=useState<number|null>(null);
  useEffect(()=>{if(view!=="fines")setBillingFocusId(null);},[view]);

  const { handleAuth, handleGoogle } = loginAuthActions;
  const { startAdd, startEdit, saveBook, changeArchive, changeExistingCover } = manajemenBukuActions;
  const { toggleFavorite } = favoritBukuActions;
  const { openBookDetail, requestLoan, submitLoan } = peminjamanBukuActions;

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

        {ownerInviteToken && (
          <OwnerInvitationAccept
            token={ownerInviteToken}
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
              setView((appViewFromPath(window.location.pathname) &&
                isRoleAllowedOnView(appViewFromPath(window.location.pathname)!,account.role))
                ? appViewFromPath(window.location.pathname)! : staffDashboardView(account.role),
                account.role);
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
          <LoginAuth authMode={authMode} authForm={authForm} setAuthForm={setAuthForm} busy={busy} handleAuth={handleAuth} setAuthMode={setAuthMode} setForgotOpen={setForgotOpen} resetMessages={resetMessages} handleGoogle={() => handleGoogle(false)} />
        )}

        {!authMode&&!forgotOpen&&!pendingLoginEmail&&!registerEmail&&(<>
        {view === "home" && user && !setupRequired && welcomeMember?.id === user.id && (
          <SambutanAnggota member={user}
            onExplore={() => {setWelcomeMember(null);setQuery("");setCategory("Semua");setView("catalog");}}
            onFavorites={() => {setWelcomeMember(null);setQuery("");setCategory("Semua");setView("favorites");}}
            onClose={() => setWelcomeMember(null)}
          />
        )}

        {view === "profile" && user && (
          <ProfilAkunPage user={user} onUserUpdated={updated => setUser(updated)}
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
          <BerandaPage
            user={user}
            onOpenLoan={id=>{setSelectedLoanId(id);setView("loans");}}
            onFavorites={()=>{setQuery("");setCategory("Semua");setView("favorites");}}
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
            onBorrow={user && isStaff(user.role) ? undefined : requestLoan}
            loanButtonLabel={user?.role === "owner" ? "Pantau pinjaman" : user?.role === "admin" ? "Layanan peminjaman" : "Pinjaman saya"}
            onDetails={openBookDetail}
            onFavorite={toggleFavorite}
          />
        )}

        {/* Separate pages, with independent layouts, loading and role guards. */}
        {view === "owner-dashboard" && user?.role === "owner" && !setupRequired && (
          <OwnerDashboardPage user={user} onGo={setView} onAddBook={() => {startAdd();setView("admin");}} />
        )}
        {view === "owner-reports" && user?.role === "owner" && !setupRequired && (
          <OwnerReportsPage onBack={() => setView("owner-dashboard")} />
        )}
        {view === "admin-dashboard" && user?.role === "admin" && !setupRequired && (
          <AdminDashboardPage user={user} onGo={setView} onOpenLoan={id=>{setSelectedLoanId(id);setView("loans");}} />
        )}

        {view === "admin-proposals" && user?.role === "admin" && !setupRequired && <AdminDashboardPage user={user} onGo={setView} section="proposals" />}
        {view === "owner-approvals" && user?.role === "owner" && !setupRequired && <OwnerDashboardPage user={user} onGo={setView} onAddBook={() => {startAdd();setView("admin");}} section="approvals" />}
        {view === "incidents" && user?.role === "admin" && !setupRequired && <AdminDashboardPage user={user} onGo={setView} section="incidents" />}
        {view === "incidents" && user?.role === "owner" && !setupRequired && <OwnerDashboardPage user={user} onGo={setView} onAddBook={() => {startAdd();setView("admin");}} section="incidents" />}

        {/* KATALOG DAN FAVORIT */}
        {(view === "catalog" || view === "favorites") && (
          <KatalogBukuPage staffMode={isStaff(user?.role)} mode={view} books={view === "favorites" ? favorites : catalog} category={category} setCategory={setCategory} query={query} setQuery={setQuery} busy={busy} loading={loading} favoritesSet={favoritesSet} toggleFavorite={toggleFavorite} onDetails={openBookDetail} onBorrow={user && isStaff(user.role) ? undefined : requestLoan}
          onBrowseCatalog={() => {setQuery("");setCategory("Semua");setView("catalog");}} />
        )}

        {view === "detail" && currentDetail && (
          <DetailBuku book={currentDetail} saved={favoritesSet.has(currentDetail.id)}
            busy={busy} loggedIn={Boolean(user)}
            onBack={() => { setView(detailsBackView); setDetailBook(null); }}
            onBorrow={user && isStaff(user.role) ? undefined : requestLoan} onSave={toggleFavorite} />
        )}

        {view === "loans" && user?.role === "owner" && !setupRequired && (
          <OwnerLoansPage onBack={() => setView("owner-dashboard")} onOpenFines={() => setView("fines")} />
        )}
        {view === "loans" && user && user.role !== "owner" && !setupRequired && (
          <PeminjamanBukuPage user={user} focusLoanId={selectedLoanId} onBrowse={()=>setView("catalog")} onClearFocus={()=>setSelectedLoanId(null)} onOpenFines={(loanId)=>{setSelectedLoanId(null);setBillingFocusId(loanId??null);setView("fines");}} refresh={async () => {
            await loadCatalog();
            if (isStaff(user.role)) await loadAdmin();
          }} />
        )}

        {/* Billing and merchant setup have separate views AND browser URLs. */}
        {view === "fines" && user && !setupRequired && (
          <FinesPage user={user} focusLoanId={billingFocusId} onCirculation={() => setView("loans")}
            onQrisSettings={() => setView("qris-settings")}/>
        )}
        {view === "qris-settings" && user?.role === "owner" && !setupRequired && (
          <QrisSettingsPage onFines={() => setView("fines")}/>
        )}
        {(view === "fines" || view === "qris-settings") && !user && !authMode && !pendingLoginEmail && !registerEmail && (
          <section className="ls-feature-login-notice">
            <h2>{view === "fines" ? "Masuk untuk melihat tagihan" : "Pengaturan QRIS khusus Owner"}</h2>
            <p>Silakan login menggunakan akun LembaraSmart. Tagihan hanya bisa dibuka peminjamnya
              dan petugas, sedangkan pengaturan QRIS merchant hanya bisa diubah Owner.</p>
            <button className="button button-primary" type="button" onClick={() => setAuthMode("login")}>Masuk</button>
          </section>
        )}
        {view === "qris-settings" && user && user.role !== "owner" && !setupRequired && (
          <section className="ls-feature-login-notice" role="alert">
            <h2>Akses Owner diperlukan</h2><p>Hanya Owner yang boleh mengatur QRIS merchant.
              Kamu tetap bisa melihat tagihanmu di halaman Denda.</p>
            <button className="button button-primary" type="button" onClick={() => setView("fines")}>Buka Denda</button>
          </section>
        )}

        {view === "racks" && isStaff(user?.role) && (
          <RakBukuPage books={catalog} onOpenCatalog={() => setView("catalog")} onOpenDigital={() => setView("favorites")} onAddBook={() => {if(user?.role === "owner"){startAdd();setView("admin");}else{setView("admin-proposals");}}} canSeedDemo={user?.role === "owner"} uploadingId={uploadingId} onUploadCover={user?.role==="owner"?changeExistingCover:undefined} />
        )}
        {view === "labels" && isStaff(user?.role) && (
          <QrLabelsPage />
        )}

        {/* HALAMAN KHUSUS ADMIN */}
        {view === "admin" &&
          user?.role === "owner" && (
            <ManajemenBukuPage adminBooks={adminBooks} busy={busy} uploadingId={uploadingId} formOpen={formOpen} setFormOpen={setFormOpen} editId={editId} bookForm={bookForm} setBookForm={setBookForm} newCover={newCover} setNewCover={setNewCover} preview={preview} setError={setError} startAdd={startAdd} startEdit={startEdit} saveBook={saveBook} changeArchive={changeArchive} changeExistingCover={changeExistingCover} onOpenRacks={() => setView("racks")} />
          )}
        {view === "owner" && user?.role === "owner" && (
          <ManajemenPenggunaPage currentOwnerEmail={user.email} />
        )}
        </>)}
        </>)}
      </main>

      {!setupRequired && borrowBook && user?.role === "user" && (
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
