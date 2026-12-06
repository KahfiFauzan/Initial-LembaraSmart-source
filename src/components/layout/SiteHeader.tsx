import { useEffect, useRef, useState } from "react";
import CommandPalette,{type CommandItem} from "./CommandPalette";
import type { Book, User, View } from "../../shared/types";
import { isStaff, staffDashboardView } from "../../shared/types";
import ThemeSwitch from "../../theme/ThemeSwitch";
import NotificationBell from "../../features/Notifikasi/NotificationBell";
import "./SiteHeader.css";

type Props = {
  user: User | null;
  books: Book[];
  onBook:(book:Book)=>void;
  onNavigate:(view:View)=>void;
  setupRequired: boolean;
  view: View;
  busy: boolean;
  setFormOpen: (value: boolean) => void;
  onLogin: () => void;
  onLogout: () => void;
  onProfile: () => void;
  onViewLoan: (loanId: number) => void;
};

type NavItem = { label: string; view: View; login?: boolean; accessibility?: string; mobileHideForStaff?: boolean };

export default function SiteHeader({
  user, books, onBook, onNavigate, setupRequired, view, busy, setFormOpen, onLogin, onLogout, onProfile, onViewLoan
}: Props) {
  const [commandOpen,setCommandOpen]=useState(false);
  const moreMenu = useRef<HTMLDetailsElement>(null);
  const staff = isStaff(user?.role);
  const homeView:View=user?staffDashboardView(user.role):"home";
  const primary:NavItem[]=user?.role==="owner"?[
    {label:"Dashboard",accessibility:"Dashboard Owner",view:"owner-dashboard"},
    {label:"Koleksi",accessibility:"Tambah & Kelola Buku",view:"admin"},
    {label:"Persetujuan",accessibility:"Persetujuan buku",view:"owner-approvals"}
  ]:user?.role==="admin"?[
    {label:"Dashboard",accessibility:"Dashboard Admin",view:"admin-dashboard"},
    {label:"Layanan",accessibility:"Layanan peminjaman dan pengembalian buku",view:"loans"},
    {label:"Pengajuan",accessibility:"Pengajuan buku",view:"admin-proposals"}
  ]:user?.role==="user"?[
    {label:"Beranda",accessibility:"Dashboard Anggota",view:"member-dashboard"},
    {label:"Buku",accessibility:"Jelajahi Buku",view:"catalog"},
    {label:"Pinjaman Saya",view:"loans",login:true},
    {label:"Rak Digital",accessibility:"Rak Digital Saya",view:"favorites",login:true}
  ]:[
    { label: "Beranda", view:"home"},
    { label: "Buku", accessibility:"Jelajahi Buku",view:"catalog"}
  ];
  const more: NavItem[] = user?.role === "owner"?[
    {label:"Grafik Peminjaman",view:"owner-reports"},
    {label:"Pantau Pinjaman",view:"loans"},
    {label:"Denda & Pembayaran",view:"fines"},
    {label:"Kasus buku",view:"incidents"},
    {label:"Rak Fisik (lokasi buku)",view:"racks"},
    {label:"QR & Label",view:"labels"},
    {label:"Tim & Akses",view:"owner"},
    {label:"Pengaturan QRIS Statis",view:"qris-settings"},
    {label:"Katalog buku",view:"catalog"}
  ]:user?.role === "admin"?[
    {label:"Denda & Pembayaran",view:"fines"},
    {label:"Kasus buku",view:"incidents"},
    {label:"Rak Fisik (lokasi buku)",view:"racks"},
    {label:"QR & Label",view:"labels"},
    {label:"Katalog buku",view:"catalog"}
  ]:user?.role==="user"?[
    {label:"Tagihan & Denda Saya",view:"fines",login:true}
  ]:[
    {label:"Pinjaman Saya",view:"loans",login:true},
    {label:"Rak Digital Saya",view:"favorites",login:true},
    {label:"Tagihan & Denda Saya",view:"fines",login:true}
  ];

  useEffect(() => {
    const closeOnOutside = (event: PointerEvent) => {
      if (moreMenu.current && !moreMenu.current.contains(event.target as Node)) {
        moreMenu.current.open = false;
      }
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, []);

  const goTo = (page: View, requiresLogin = false) => {
    if (moreMenu.current) moreMenu.current.open = false;
    if (requiresLogin && !user) { onLogin(); return; }
    if (page === "admin") setFormOpen(false);
    onNavigate(page);
  };

  useEffect(()=>{
    const shortcut=(event:globalThis.KeyboardEvent)=>{
      if(!setupRequired&&!busy&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.altKey){
        if(document.querySelector("dialog[open], [role=dialog][aria-modal=true]")&&!commandOpen)return;
        event.preventDefault();setCommandOpen(value=>!value);
      }
    };
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[setupRequired,busy,commandOpen]);
  const commands:CommandItem[]=[...primary,...more].map(item=>({id:item.view,label:item.accessibility??item.label,hint:item.view===view?"Halaman saat ini":"Buka "+item.label,group:"Halaman",action:()=>goTo(item.view,item.login)}));
  if(user)commands.push({id:"profile",label:"Profil & keamanan",hint:"Pengaturan akun",group:"Halaman",action:onProfile});
  for(const book of books)if(!book.archived_at)commands.push({id:"book-"+book.id,label:book.title,hint:book.author,search:book.isbn+" "+book.category,group:"Buku",action:()=>onBook(book)});
  const moreIsActive = more.some(item => item.view === view);
  return (
    <header className="header" data-role={user?.role??"guest"}>
      <div className="header-inner">
        <button className="brand" onClick={() => goTo(homeView)} type="button"
          aria-label="LembaraSmart — kembali ke dashboard">
          <img className="brand-logo brand-logo--light" src="/lembarasmart-horizontal.svg" alt="LembaraSmart" />
          <img className="brand-logo brand-logo--dark" src="/lembarasmart-horizontal-dark.svg" alt="" aria-hidden="true" />
        </button>

        {!setupRequired && <nav className="nav" aria-label="Navigasi utama">
          {primary.map(item => (
            <button key={item.view} type="button"
              className={[
                view === item.view ? "nav-active" : "",

              ].filter(Boolean).join(" ")}
              aria-label={item.accessibility ?? item.label}
              aria-current={view === item.view ? "page" : undefined}
              onClick={() => goTo(item.view, item.login)}>
              {item.label}
            </button>
          ))}

          <details ref={moreMenu} className={`nav-more ${moreIsActive ? "nav-more-active" : ""}`}
            onKeyDown={(event) => { if (event.key === "Escape") moreMenu.current!.open = false; }}>
            <summary aria-label="Buka menu navigasi lainnya" aria-current={moreIsActive ? "page" : undefined}>
              {staff?"Lainnya":"Menu"}
              <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="m5 7 5 5 5-5" />
              </svg>
            </summary>
            <div className="nav-more-panel">
              <p className="nav-more-heading">{user?.role==="owner"?"Pengawasan & pengaturan":user?.role==="admin"?"Operasional":"Akun perpustakaan"}</p>
              {more.map(item => (
                <button type="button" key={item.view}
                  className={view === item.view ? "is-current" : ""}
                  aria-current={view === item.view ? "page" : undefined}
                  onClick={() => goTo(item.view, item.login)}>
                  {item.label}
                </button>
              ))}
            </div>
          </details>
        </nav>}

        <div className="account">
          {!setupRequired&&<button type="button" className="ls-command-trigger" aria-label="Pencarian cepat" aria-keyshortcuts="Control+k Meta+k" title="Cari halaman atau buku (Ctrl+K)" disabled={busy} onClick={()=>setCommandOpen(true)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><kbd>Ctrl K</kbd></button>}
          <ThemeSwitch />
          {user && !setupRequired && <NotificationBell userId={user.id} onViewLoan={onViewLoan} />}
          {user ? (
            <details className="ls-account-menu">
              <summary className="ls-account-trigger" aria-label="Buka pengaturan akun">
                <span className="ls-account-avatar" aria-hidden="true">
                  {user.display_name.slice(0, 1).toUpperCase()}
                </span>
                <span className="ls-account-identity">
                  <strong title={user.display_name}>{user.display_name}</strong>
                  <small>{user.role === "owner" ? "Owner" : user.role === "admin" ? "Admin" : "Anggota"}</small>
                </span>
                <svg className="ls-account-chevron" aria-hidden="true" viewBox="0 0 24 24"
                  width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"
                  strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
              </summary>

              <div className="ls-account-dropdown">
                <p className="ls-account-kicker">PENGATURAN AKUN</p>
                <strong className="ls-account-email" title={user.email}>{user.email}</strong>
                {setupRequired && <p className="ls-account-connected">Selesaikan aktivasi akun dahulu.</p>}
                <p className="ls-account-description">Email dipakai untuk notifikasi perpustakaan dan keamanan akun.</p>
                {!setupRequired && <button className="ls-account-profile" type="button" onClick={(event) => {
                  const menu = event.currentTarget.closest("details");
                  if (menu) menu.open = false;
                  onProfile();
                }}>Edit profil & keamanan</button>}
                <button className="ls-account-logout" type="button" onClick={onLogout} disabled={busy}>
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
      {commandOpen&&!setupRequired&&<CommandPalette items={commands} onDismiss={()=>setCommandOpen(false)}/>}
    </header>
  );
}
