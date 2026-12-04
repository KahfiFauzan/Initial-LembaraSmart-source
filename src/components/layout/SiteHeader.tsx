import type { User, View } from "../../shared/types";
import { isStaff } from "../../shared/types";
import GoogleAuthButton from "../../features/auth/GoogleAuthButton";
import ThemeSwitch from "../../theme/ThemeSwitch";
import NotificationBell from "../../features/notifications/NotificationBell";
import "./SiteHeader.css";

type Props = {
  user: User | null;
  googleLinked: boolean;
  setupRequired: boolean;
  view: View;
  busy: boolean;
  setView: (view: View) => void;
  setFormOpen: (value: boolean) => void;
  onLogin: () => void;
  onLogout: () => void;
  onLinkGoogle: () => Promise<void>;
  onViewLoan: (loanId: number) => void;
};

export default function SiteHeader({ user, googleLinked, setupRequired, view, busy, setView, setFormOpen, onLogin, onLogout, onLinkGoogle, onViewLoan }: Props) {
  const navigation = [
    { label: "Beranda", view: "home" as View },
    { label: "Jelajahi Buku", view: "catalog" as View },
    { label: isStaff(user?.role) ? "Sirkulasi" : "Pinjaman Saya", view: "loans" as View, login: true },
    { label: "Rak Tersimpan", view: "favorites" as View, login: true },
  ];
  const goTo = (page: View, requiresLogin = false) => {
    if (requiresLogin && !user) { onLogin(); return; }
    setView(page);
  };
  return (
    <header className="header">
      <div className="header-inner">
        <button className="brand" onClick={() => setView("home")} type="button" aria-label="LembaraSmart — kembali ke beranda">
          <img className="brand-logo brand-logo--light" src="/lembarasmart-horizontal.svg" alt="LembaraSmart" />
          <img className="brand-logo brand-logo--dark" src="/lembarasmart-horizontal-dark.svg" alt="" aria-hidden="true" />
        </button>
        {!setupRequired && <nav className="nav" aria-label="Navigasi utama">
          {navigation.map(item => <button key={item.view} type="button" className={view === item.view ? "nav-active" : ""} aria-current={view === item.view ? "page" : undefined} onClick={() => goTo(item.view, item.login)}>{item.label}</button>)}
          {isStaff(user?.role) && <button type="button" className={view === "racks" ? "nav-active" : ""} aria-current={view === "racks" ? "page" : undefined} onClick={() => setView("racks")}>Rak Fisik</button>}
          {isStaff(user?.role) && <button type="button" className={view === "labels" ? "nav-active" : ""} aria-current={view === "labels" ? "page" : undefined} onClick={() => setView("labels")}>QR & Label</button>}
          {isStaff(user?.role) && <button type="button" className={view === "incidents" ? "nav-active" : ""} aria-current={view === "incidents" ? "page" : undefined} onClick={() => setView("incidents")}>Hilang / Rusak</button>}
          {isStaff(user?.role) && <button type="button" className={view === "admin" ? "nav-active" : ""} aria-current={view === "admin" ? "page" : undefined} onClick={() => {setView("admin");setFormOpen(false);}}>Kelola Buku</button>}
          {user?.role === "owner" && <button type="button" className={view === "owner" ? "nav-active" : ""} aria-current={view === "owner" ? "page" : undefined} onClick={() => setView("owner")}>Pengguna</button>}
        </nav>}
        <div className="account">
          <ThemeSwitch />
          {user && !setupRequired && <NotificationBell userId={user.id} onViewLoan={onViewLoan} />}
          {user ? (
            <details className="ls-account-menu">
              <summary className="ls-account-trigger" aria-label="Buka pengaturan akun">
                <span className="ls-account-avatar" aria-hidden="true">{user.display_name.slice(0, 1).toUpperCase()}</span>
                <span className="ls-account-identity">
                  <strong>{user.display_name}</strong>
                  <small>{user.role === "owner" ? "Owner" : user.role === "admin" ? "Admin" : "Anggota"}</small>
                </span>
                <span className="ls-account-chevron" aria-hidden="true">⌄</span>
              </summary>

              <div className="ls-account-dropdown">
                <p className="ls-account-kicker">PENGATURAN AKUN</p>
                <strong className="ls-account-email" title={user.email}>{user.email}</strong>

                {setupRequired ? (
                  <p className="ls-account-connected">Aktivasi akun diperlukan</p>
                ) : googleLinked ? (
                  <p className="ls-account-connected">✓ Google terhubung</p>
                ) : (
                  <div className="ls-account-link">
                    <p>Hubungkan Google jika ingin bisa masuk tanpa mengetik password. Opsional.</p>
                    <GoogleAuthButton compact label="Hubungkan Google" busy={busy} onClick={onLinkGoogle} />
                  </div>
                )}

                <button
                  className="ls-account-logout"
                  type="button"
                  onClick={onLogout}
                  disabled={busy}
                >
                  Keluar dari akun
                </button>
              </div>
            </details>
          ) : (
            <button className="button button-primary" type="button" onClick={onLogin}>
              Masuk / Daftar
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
