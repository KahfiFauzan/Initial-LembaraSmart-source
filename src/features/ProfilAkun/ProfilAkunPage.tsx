import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import ForgotPassword from "../LoginAuth/ForgotPassword";
import ArrowIcon from "../../components/ui/ArrowIcon";
import "./ProfilAkunPage.css";

type Props = {
  user: User;
  onUserUpdated: (user: User) => void;
  onPasswordChanged: () => void;
  onBack: () => void;
};

export default function ProfilAkunPage({ user, onUserUpdated, onPasswordChanged, onBack }: Props) {
  const [displayName, setDisplayName] = useState(user.display_name);
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [googleLinked, setGoogleLinked] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void api("/api/account/profile")
      .then(result => {
        if (!active) return;
        setHasPassword(Boolean(result.has_password));
        setGoogleLinked(Boolean(result.google_linked));
      })
      .catch(cause => {
        if (active) setError(cause instanceof Error ? cause.message : "Gagal memuat detail akun.");
      });
    return () => { active = false; };
  }, [user.id]);

  useEffect(() => { setDisplayName(user.display_name); }, [user.display_name]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileBusy) return;
    setProfileBusy(true); setError(""); setNotice("");
    try {
      const result = await api("/api/account/profile",
        jsonRequest("PATCH", { display_name: displayName.trim() }));
      if (!result.user) throw new Error("Profil belum dikembalikan oleh server.");
      onUserUpdated(result.user);
      setNotice("Nama profil berhasil diperbarui. Nama baru langsung tampil di menu akun.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil gagal diperbarui.");
    } finally { setProfileBusy(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;
    if (nextPassword !== confirmPassword) {
      setError("Konfirmasi password baru tidak cocok.");
      return;
    }
    if (nextPassword.length < 10) {
      setError("Password baru minimal 10 karakter.");
      return;
    }
    setPasswordBusy(true);setError("");setNotice("");
    try {
      await api("/api/account/password",
        jsonRequest("POST", { current_password: oldPassword, new_password: nextPassword }));
      setOldPassword("");setNextPassword("");setConfirmPassword("");
      onPasswordChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Password gagal diperbarui.");
    } finally { setPasswordBusy(false); }
  }

  return (
    <section className="ls-profile-page" aria-labelledby="ls-profile-title">
      <div className="ls-profile-heading">
        <div>
          <span className="ls-profile-eyebrow">AKUN / PENGATURAN PROFIL</span>
          <h1 id="ls-profile-title">Profil saya.</h1>
          <p>Perbarui nama yang tampil di perpustakaan dan kelola keamanan akunmu.</p>
        </div>
        <button type="button" className="ls-profile-back" onClick={onBack}>Kembali <ArrowIcon direction="right" size={16}/></button>
      </div>

      {notice && <p className="ls-profile-alert ls-profile-alert--success" role="status">{notice}</p>}
      {error && <p className="ls-profile-alert ls-profile-alert--error" role="alert">{error}</p>}

      <div className="ls-profile-grid">
        <div className="ls-profile-main">
          <section className="ls-profile-card" aria-labelledby="ls-profile-data">
            <div className="ls-profile-card-head">
              <span className="ls-profile-card-no">01 / INFORMASI AKUN</span>
              <h2 id="ls-profile-data">Identitas anggota</h2>
              <p>Nama ini digunakan dalam profil, notifikasi, dan data peminjaman.</p>
            </div>
            <form className="ls-profile-form" onSubmit={event => void saveProfile(event)}>
              <label htmlFor="ls-profile-name">Nama tampilan</label>
              <input id="ls-profile-name" name="display-name" type="text" autoComplete="name"
                minLength={2} maxLength={50} required value={displayName}
                onChange={event=>setDisplayName(event.target.value)}
                placeholder="Nama yang ingin ditampilkan" />
              <label htmlFor="ls-profile-email">Email terdaftar</label>
              <input id="ls-profile-email" type="email" value={user.email} disabled readOnly />
              <p className="ls-profile-hint">Email dikunci agar akun, OTP, dan riwayat peminjaman tetap terhubung dengan aman.</p>
              <button type="submit" disabled={profileBusy || displayName.trim()===user.display_name} className="ls-profile-submit">
                {profileBusy ? "Menyimpan..." : "Simpan perubahan"}
                <ArrowIcon direction="right" size={16}/>
              </button>
            </form>
          </section>

          <section className="ls-profile-card" aria-labelledby="ls-profile-security">
            <div className="ls-profile-card-head">
              <span className="ls-profile-card-no">02 / KEAMANAN</span>
              <h2 id="ls-profile-security">Password & pemulihan</h2>
              {googleLinked && <p className="ls-profile-google-note">Google terhubung dengan akun ini. Password Google dikelola oleh Google, sedangkan password LembaraSmart adalah password terpisah.</p>}
            </div>

            {hasPassword === null ? <p className="ls-profile-hint">Memeriksa metode login akun...</p> : resetMode ? (
              <div className="ls-profile-reset">
                <ForgotPassword initialEmail={user.email} onBack={()=>setResetMode(false)} onComplete={onPasswordChanged} />
              </div>
            ) : hasPassword ? (
              <>
                <form className="ls-profile-form" onSubmit={event => void changePassword(event)}>
                  <label htmlFor="ls-current-password">Password LembaraSmart saat ini</label>
                  <input id="ls-current-password" type="password" autoComplete="current-password"
                    value={oldPassword} onChange={event=>setOldPassword(event.target.value)} required />
                  <label htmlFor="ls-next-password">Password baru</label>
                  <input id="ls-next-password" type="password" autoComplete="new-password"
                    minLength={10} maxLength={128} value={nextPassword}
                    onChange={event=>setNextPassword(event.target.value)} required />
                  <label htmlFor="ls-confirm-password">Ulangi password baru</label>
                  <input id="ls-confirm-password" type="password" autoComplete="new-password"
                    minLength={10} maxLength={128} value={confirmPassword}
                    onChange={event=>setConfirmPassword(event.target.value)} required />
                  <p className="ls-profile-hint">Minimal 10 karakter. Setelah diganti, semua sesi LembaraSmart akan keluar dan kamu perlu login kembali.</p>
                  <button className="ls-profile-submit" type="submit" disabled={passwordBusy}>
                    {passwordBusy ? "Memperbarui..." : "Ganti password"}
                    <ArrowIcon direction="right" size={16}/>
                  </button>
                </form>
                <button type="button" className="ls-profile-reset-link" onClick={()=>{setError("");setResetMode(true);}}>
                  Lupa password saat ini? Reset lewat kode OTP email
                </button>
              </>
            ) : (
              <div className="ls-profile-google-account">
                <p>Akun ini dibuat melalui Google, jadi belum memiliki password LembaraSmart. Kamu tetap bisa login dengan Google tanpa membuat password baru.</p>
                <p>Jika ingin menambahkan login email & password LembaraSmart, verifikasi emailmu melalui OTP terlebih dahulu.</p>
                <button type="button" className="ls-profile-submit" onClick={()=>{setError("");setResetMode(true);}}>
                  Buat password melalui OTP email <ArrowIcon direction="right" size={16}/>
                </button>
              </div>
            )}
            {googleLinked && (
              <p className="ls-profile-google-footer">Untuk mengganti password akun Google itu sendiri, buka <a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">Pengaturan Keamanan Google</a>.</p>
            )}
          </section>
        </div>

        <aside className="ls-profile-side" aria-label="Kartu keanggotaan">
          <div className="ls-profile-member">
            <span className="ls-profile-member-top">LEMBARASMART <span>MEMBER / CARD</span></span>
            <div className="ls-profile-member-avatar">{user.display_name.trim().charAt(0).toUpperCase()}</div>
            <strong>{user.display_name}</strong>
            <span className="ls-profile-member-email">{user.email}</span>
            <div className="ls-profile-member-bottom"><span>ID ANGGOTA <b>LS-{String(user.id).padStart(5,"0")}</b></span><span>{user.role === "owner" ? "OWNER" : user.role === "admin" ? "ADMIN" : "ANGGOTA"}</span></div>
          </div>
          {user.role==="user"&&<div className="ls-profile-aside-note"><span>BUKU MENUNGGU UNTUK DIBACA</span><p>Buka koleksi, temukan cerita baru, dan pinjam buku sesuai minatmu.</p></div>}
        </aside>
      </div>
    </section>
  );
}
