import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import ForgotPassword from "../LoginAuth/ForgotPassword";
import {ArrowLeft,ArrowUpRight,Eye,EyeOff,KeyRound,Mail,ShieldCheck,UserRound} from "lucide-react";
import {Button} from "../../components/ui/button";
import {Input} from "../../components/ui/input";
import PageHeader from "../../components/layout/PageHeader";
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
  const [section,setSection]=useState<"account"|"security">("account");
  const [editingPassword,setEditingPassword]=useState(false);
  const [showPassword,setShowPassword]=useState(false);
  const [loadFailed,setLoadFailed]=useState(false);
  const [loadAttempt,setLoadAttempt]=useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoadFailed(false);setHasPassword(null);
    void api("/api/account/profile")
      .then(result => {
        if (!active) return;
        setHasPassword(Boolean(result.has_password));
        setGoogleLinked(Boolean(result.google_linked));
      })
      .catch(cause => {
        if (active) {setLoadFailed(true);setError(cause instanceof Error ? cause.message : "Gagal memuat detail akun.");}
      });
    return () => { active = false; };
  }, [user.id,loadAttempt]);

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

  const roleName=user.role==="owner"?"Owner":user.role==="admin"?"Admin":"Anggota";
  const initials=user.display_name.trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join("");
  const clearPassword=()=>{setOldPassword("");setNextPassword("");setConfirmPassword("");setShowPassword(false);};
  const changeSection=(value:"account"|"security")=>{if(profileBusy||passwordBusy)return;setSection(value);setResetMode(false);setEditingPassword(false);clearPassword();setError("");setNotice("");};
  const recovery=()=>{clearPassword();setEditingPassword(false);setError("");setResetMode(true);};
  return <section className="ls-profile-page ls-settings" aria-labelledby="ls-profile-title">
    <PageHeader id="ls-profile-title" title="Pengaturan akun" description="Kelola identitas dan metode masuk akun." actions={<Button variant="outline" onClick={onBack}><ArrowLeft/>Kembali</Button>}/>
    <div className="ls-settings-layout">
      <aside className="ls-settings-nav" aria-label="Pengaturan akun">
        <button type="button" aria-pressed={section==="account"} onClick={()=>changeSection("account")} disabled={profileBusy||passwordBusy}><UserRound size={18}/>Profil</button>
        <button type="button" aria-pressed={section==="security"} onClick={()=>changeSection("security")} disabled={profileBusy||passwordBusy}><ShieldCheck size={18}/>Keamanan</button>
      </aside>
      <div className="ls-settings-main">
       {notice&&<p className="ls-settings-alert" role="status">{notice}</p>}
       {error&&<p className="ls-settings-alert is-error" role="alert">{error}</p>}
       {section==="account"?<>
        <section className="ls-settings-section" aria-labelledby="ls-profile-data">
          <h2 id="ls-profile-data">Profil</h2>
          <div className="ls-settings-identity"><div className="ls-settings-avatar" aria-hidden="true">{initials||"LS"}</div><div><strong>{user.display_name}</strong><span>{user.email}</span></div><span className="ls-settings-role">{roleName}</span></div>
          <form className="ls-settings-form" onSubmit={event=>void saveProfile(event)}>
            <div className="ls-settings-row"><div><label htmlFor="ls-profile-name">Nama tampilan</label><p>Digunakan di profil dan transaksi perpustakaan.</p></div><Input id="ls-profile-name" name="display-name" type="text" autoComplete="name" minLength={2} maxLength={50} required value={displayName} onChange={event=>setDisplayName(event.target.value)}/></div>
            <div className="ls-settings-row"><div><strong>Email terdaftar</strong><p>Email digunakan untuk login dan pemulihan.</p></div><div className="ls-settings-value"><Mail size={16}/><span>{user.email}</span></div></div>
            <div className="ls-settings-row"><div><strong>ID akun</strong><p>Nomor identitas internal.</p></div><code>LS-{String(user.id).padStart(5,"0")}</code></div>
            <div className="ls-settings-form-actions"><Button type="button" variant="outline" disabled={profileBusy||displayName===user.display_name} onClick={()=>setDisplayName(user.display_name)}>Batal</Button><Button type="submit" disabled={profileBusy||displayName.trim()===user.display_name}>{profileBusy?"Menyimpan…":"Simpan perubahan"}</Button></div>
          </form>
        </section>
       </>:<section className="ls-settings-section" aria-labelledby="ls-profile-security">
          <h2 id="ls-profile-security">Keamanan</h2>
          {loadFailed?<div className="ls-settings-row"><p>Metode masuk tidak dapat dimuat.</p><Button variant="outline" onClick={()=>{setError("");setLoadAttempt(value=>value+1);}}>Coba lagi</Button></div>:hasPassword===null?<p className="ls-settings-muted" role="status">Memeriksa metode masuk…</p>:<>
           <div className="ls-settings-method"><div className="ls-settings-method-icon"><KeyRound size={20}/></div><div><strong>Password LembaraSmart</strong><p>{hasPassword?"Password sudah diatur.":"Belum ada password pada akun ini."}</p></div>{!resetMode&&!editingPassword&&<Button variant="outline" onClick={()=>{if(hasPassword){clearPassword();setEditingPassword(true);setError("");}else recovery();}}>{hasPassword?"Ganti password":"Buat password"}</Button>}</div>
           {googleLinked&&<div className="ls-settings-method"><div className="ls-settings-method-icon"><span aria-hidden="true">G</span></div><div><strong>Google</strong><p>Terhubung. Password Google dikelola terpisah.</p></div><a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer" className="ls-settings-external">Kelola <ArrowUpRight size={14}/></a></div>}
           {resetMode?<div className="ls-settings-recovery"><ForgotPassword initialEmail={user.email} onBack={()=>setResetMode(false)} onComplete={onPasswordChanged}/></div>:editingPassword&&hasPassword?<form className="ls-settings-password" onSubmit={event=>void changePassword(event)}>
             <h3>Ganti password</h3>
             <label htmlFor="ls-current-password">Password LembaraSmart saat ini</label><Input id="ls-current-password" type={showPassword?"text":"password"} autoComplete="current-password" value={oldPassword} onChange={event=>setOldPassword(event.target.value)} required/>
             <label htmlFor="ls-next-password">Password baru</label><Input id="ls-next-password" type={showPassword?"text":"password"} autoComplete="new-password" minLength={10} maxLength={128} value={nextPassword} onChange={event=>setNextPassword(event.target.value)} required/>
             <label htmlFor="ls-confirm-password">Ulangi password baru</label><Input id="ls-confirm-password" type={showPassword?"text":"password"} autoComplete="new-password" minLength={10} maxLength={128} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} required/>
             <button type="button" className="ls-settings-text-button" aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>} {showPassword?"Sembunyikan":"Tampilkan"} password</button>
             <p className="ls-settings-muted">Minimal 10 karakter. Setelah diganti, seluruh sesi LembaraSmart akan keluar dan kamu perlu masuk kembali.</p>
             <div className="ls-settings-form-actions"><Button type="button" variant="outline" disabled={passwordBusy} onClick={()=>{clearPassword();setEditingPassword(false);setError("");}}>Batal</Button><Button type="submit" disabled={passwordBusy}>{passwordBusy?"Memperbarui…":"Ganti password"}</Button></div>
           </form>:null}
           {!resetMode&&<div className="ls-settings-method"><div className="ls-settings-method-icon"><Mail size={20}/></div><div><strong>Pemulihan akun</strong><p>Verifikasi melalui kode OTP ke email terdaftar.</p></div><Button variant="outline" disabled={passwordBusy} onClick={recovery}>Reset password</Button></div>}
          </>}
        </section>}
      </div>
    </div>
  </section>;
}
