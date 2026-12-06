import {useEffect,useState} from "react";
import CommandPalette,{type CommandItem} from "./CommandPalette";
import DialogSurface from "../ui/DialogSurface";
import type {Book,User,View} from "../../shared/types";
import {staffDashboardView} from "../../shared/types";
import ThemeSwitch from "../../theme/ThemeSwitch";
import NotificationBell from "../../features/Notifikasi/NotificationBell";
import "./SiteHeader.css";

type Props={user:User|null;books:Book[];onBook:(book:Book)=>void;onNavigate:(view:View)=>void;setupRequired:boolean;view:View;busy:boolean;setFormOpen:(value:boolean)=>void;onLogin:()=>void;onLogout:()=>void;onProfile:()=>void;onViewLoan:(loanId:number)=>void};
type Glyph="home"|"grid"|"book"|"loans"|"bookmark"|"wallet"|"chart"|"check"|"rack"|"qr"|"alert"|"users"|"settings"|"search"|"panel"|"menu"|"chevron"|"user"|"close";
type NavItem={label:string;view:View;icon:Glyph;accessibility?:string};
type Group={title:string;items:NavItem[]};
const glyphs:Record<Glyph,string>={
 home:"M3 10.5 12 3l9 7.5M5 9v11h14V9M9 20v-7h6v7",
 grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 book:"M12 6c-3-3-6-3-9-2v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 2v15",
 loans:"M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4",
 bookmark:"M6 3h12v18l-6-4-6 4z",
 wallet:"M4 5h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm17 5h-6v5h6",
 chart:"M3 3v18h18M7 16v-4m5 4V7m5 9v-6",
 check:"M8 4h8m-9-1H5a2 2 0 0 0-2 2v16h18V5a2 2 0 0 0-2-2h-2M8 13l3 3 5-6",
 rack:"M3 3v18m18-18v18M3 11h18M3 21h18M7 5v6m5-6v6m5-6v6M7 15v6m5-6v6m5-6v6",
 qr:"M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h3v3h3v3h-6z M21 15v3M12 12h1",
 alert:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5v5m0 3v.1",
 users:"M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm7 1a4 4 0 0 1 0 7m3 10v-2a4 4 0 0 0-3-4",
 settings:"M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4M10 16v4",
 search:"M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l5 5",
 panel:"M3 4h18v16H3zM9 4v16",
 menu:"M4 6h16M4 12h16M4 18h16",
 chevron:"m8 10 4 4 4-4",
 user:"M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
 close:"m6 6 12 12M18 6 6 18"
};
function Icon({name,size=18}:{name:Glyph;size?:number}){return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyphs[name]}/></svg>;}
const groupsFor=(role:User["role"]):Group[]=>role==="owner"?[
 {title:"Pengawasan",items:[{label:"Dashboard",accessibility:"Dashboard Owner",view:"owner-dashboard",icon:"grid"},{label:"Grafik Peminjaman",view:"owner-reports",icon:"chart"},{label:"Persetujuan buku",view:"owner-approvals",icon:"check"}]},
 {title:"Koleksi",items:[{label:"Tambah & Kelola Buku",view:"admin",icon:"book"},{label:"Rak Fisik",accessibility:"Rak Fisik (lokasi buku)",view:"racks",icon:"rack"},{label:"QR & Label",view:"labels",icon:"qr"},{label:"Katalog buku",view:"catalog",icon:"book"}]},
 {title:"Operasional",items:[{label:"Pantau Pinjaman",view:"loans",icon:"loans"},{label:"Denda & Pembayaran",view:"fines",icon:"wallet"},{label:"Kasus buku",view:"incidents",icon:"alert"}]},
 {title:"Pengaturan",items:[{label:"Tim & Akses",view:"owner",icon:"users"},{label:"Pengaturan QRIS Statis",view:"qris-settings",icon:"settings"}]}
]:role==="admin"?[
 {title:"Layanan",items:[{label:"Dashboard",accessibility:"Dashboard Admin",view:"admin-dashboard",icon:"grid"},{label:"Layanan Peminjaman",view:"loans",icon:"loans"},{label:"Denda & Pembayaran",view:"fines",icon:"wallet"},{label:"Kasus buku",view:"incidents",icon:"alert"}]},
 {title:"Inventaris",items:[{label:"Pengajuan buku",view:"admin-proposals",icon:"check"},{label:"Katalog buku",view:"catalog",icon:"book"},{label:"Rak Fisik",accessibility:"Rak Fisik (lokasi buku)",view:"racks",icon:"rack"},{label:"QR & Label",view:"labels",icon:"qr"}]}
]:[
 {title:"Perpustakaan",items:[{label:"Beranda",accessibility:"Dashboard Anggota",view:"member-dashboard",icon:"home"},{label:"Jelajahi Buku",view:"catalog",icon:"book"},{label:"Rak Digital Saya",view:"favorites",icon:"bookmark"}]},
 {title:"Aktivitas saya",items:[{label:"Pinjaman Saya",view:"loans",icon:"loans"},{label:"Tagihan & Denda Saya",view:"fines",icon:"wallet"}]}
];
const guestItems:NavItem[]=[{label:"Beranda",view:"home",icon:"home"},{label:"Buku",accessibility:"Jelajahi Buku",view:"catalog",icon:"book"}];
function Brand({onClick,compact=false}:{onClick:()=>void;compact?:boolean}){return <button type="button" className={"ls-shell-brand"+(compact?" is-compact":"")} aria-label="LembaraSmart — kembali ke dashboard" onClick={onClick}><img src="/lembarasmart-app-icon.png" alt="" aria-hidden="true"/><span>Lembara<strong>Smart</strong></span></button>;}
function SearchTrigger({onClick,busy=false,kind="sidebar"}:{onClick:()=>void;busy?:boolean;kind?:"sidebar"|"topbar"}){return <button type="button" className={"ls-command-trigger ls-shell-search-"+kind} aria-label="Pencarian cepat" aria-keyshortcuts="Control+k Meta+k" title="Cari halaman atau buku (Ctrl+K)" disabled={busy} onClick={onClick}><Icon name="search" size={18}/><span>Cari cepat</span><kbd>Ctrl K</kbd></button>;}

export default function SiteHeader({user,books,onBook,onNavigate,setupRequired,view,busy,setFormOpen,onLogin,onLogout,onProfile,onViewLoan}:Props){
 const workspace=Boolean(user&&!setupRequired);
 const homeView:View=user?staffDashboardView(user.role):"home";
 const groups=user?groupsFor(user.role):[];
 const items=workspace?groups.flatMap(group=>group.items):guestItems;
 const [commandOpen,setCommandOpen]=useState(false);
 const [mobileOpen,setMobileOpen]=useState(false);
 const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem("lembarasmart-sidebar")==="collapsed";}catch{return false;}});
 const roleName=user?.role==="owner"?"Owner":user?.role==="admin"?"Admin":"Anggota";
 const current=items.find(item=>item.view===view);
 const currentTitle=view==="profile"?"Profil & keamanan":view==="detail"?"Detail buku":current?.accessibility??current?.label??(user?roleName:"Perpustakaan");
 const goTo=(page:View)=>{setMobileOpen(false);if(page==="admin")setFormOpen(false);onNavigate(page);};
 const openProfile=()=>{setMobileOpen(false);onProfile();};
 const openSearch=()=>{setMobileOpen(false);setCommandOpen(true);};
 const toggleSidebar=()=>{const next=!collapsed;setCollapsed(next);try{localStorage.setItem("lembarasmart-sidebar",next?"collapsed":"expanded");}catch{/* Storage may be restricted. */}};
 useEffect(()=>{
  const media=window.matchMedia("(min-width: 1101px)");
  const resize=()=>{if(media.matches)setMobileOpen(false);};
  media.addEventListener("change",resize);
  return ()=>media.removeEventListener("change",resize);
 },[]);
 useEffect(()=>{
  const shortcut=(event:globalThis.KeyboardEvent)=>{
   if(!setupRequired&&!busy&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.altKey){
    if(document.querySelector("dialog[open], [role=dialog][aria-modal=true]")&&!commandOpen)return;
    event.preventDefault();setCommandOpen(value=>!value);
   }
  };
  window.addEventListener("keydown",shortcut);return ()=>window.removeEventListener("keydown",shortcut);
 },[setupRequired,busy,commandOpen]);
 const commands:CommandItem[]=items.map(item=>({id:item.view,label:item.accessibility??item.label,hint:item.view===view?"Halaman saat ini":"Buka "+item.label,group:"Halaman",action:()=>goTo(item.view)}));
 if(workspace)commands.push({id:"profile",label:"Profil & keamanan",hint:"Pengaturan akun",group:"Halaman",action:openProfile});
 for(const book of books)if(!book.archived_at)commands.push({id:"book-"+book.id,label:book.title,hint:book.author,search:book.isbn+" "+book.category,group:"Buku",action:()=>onBook(book)});
 const navigation=(mobile:boolean)=><><div className="ls-sidebar-top"><Brand onClick={()=>goTo(homeView)} compact={!mobile&&collapsed}/>{mobile?<button type="button" className="ls-shell-icon" data-initial-focus aria-label="Tutup navigasi" onClick={()=>setMobileOpen(false)}><Icon name="close"/></button>:<button type="button" className="ls-shell-icon ls-sidebar-collapse" aria-label={collapsed?"Perluas sidebar":"Ciutkan sidebar"} title={collapsed?"Perluas sidebar":"Ciutkan sidebar"} aria-expanded={!collapsed} onClick={toggleSidebar}><Icon name="panel"/></button>}</div><div className="ls-sidebar-workspace">{roleName} · Perpustakaan</div><div className="ls-sidebar-search"><SearchTrigger onClick={openSearch} busy={busy}/></div><nav className="ls-sidebar-nav" aria-label="Navigasi utama">{groups.map(group=><div className="ls-sidebar-group" key={group.title}><p>{group.title}</p>{group.items.map(item=><button type="button" key={item.view} className="ls-sidebar-link" aria-label={item.accessibility??item.label} title={item.accessibility??item.label} aria-current={view===item.view||view==="detail"&&item.view==="catalog"?"page":undefined} onClick={()=>goTo(item.view)}><Icon name={item.icon}/><span>{item.label}</span></button>)}</div>)}</nav><div className="ls-sidebar-bottom"><button type="button" className="ls-sidebar-link" aria-label="Profil & keamanan" title="Profil & keamanan" aria-current={view==="profile"?"page":undefined} onClick={openProfile}><Icon name="user"/><span>Profil & keamanan</span></button></div></>;
 return <>
  {workspace&&<aside className="ls-sidebar" data-collapsed={collapsed} aria-label={"Ruang kerja "+roleName}>{navigation(false)}</aside>}
  <header className={"header "+(workspace?"ls-workspace-header":"ls-public-header")} data-role={user?.role??"guest"}>
   <div className="header-inner">
    {workspace?<div className="ls-header-location"><button type="button" className="ls-shell-icon ls-mobile-menu-trigger" aria-label="Buka navigasi" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}><Icon name="menu" size={20}/></button><span className="ls-header-page" title={currentTitle}>{currentTitle}</span></div>:<Brand onClick={()=>goTo(homeView)}/>}
    {!workspace&&!setupRequired&&<nav className="nav ls-public-nav" aria-label="Navigasi utama">{guestItems.map(item=><button key={item.view} type="button" aria-label={item.accessibility??item.label} aria-current={view===item.view?"page":undefined} onClick={()=>goTo(item.view)}>{item.label}</button>)}</nav>}
    <div className="account">
      {!setupRequired&&<SearchTrigger kind="topbar" onClick={openSearch} busy={busy}/>}
      <ThemeSwitch/>
      {user&&!setupRequired&&<NotificationBell userId={user.id} onViewLoan={onViewLoan}/>}
      {user?<details className="ls-account-menu"><summary className="ls-account-trigger" aria-label="Buka pengaturan akun"><span className="ls-account-avatar" aria-hidden="true">{user.display_name.slice(0,1).toUpperCase()}</span><span className="ls-account-identity"><strong title={user.display_name}>{user.display_name}</strong><small>{roleName}</small></span><Icon name="chevron" size={15}/></summary><div className="ls-account-dropdown"><strong className="ls-account-email" title={user.email}>{user.email}</strong>{setupRequired&&<p className="ls-account-connected">Selesaikan aktivasi akun dahulu.</p>}{!setupRequired&&<button className="ls-account-profile" type="button" onClick={event=>{const menu=event.currentTarget.closest("details");if(menu)menu.open=false;openProfile();}}>Edit profil & keamanan</button>}<button className="ls-account-logout" type="button" disabled={busy} onClick={onLogout}>Keluar dari akun</button></div></details>:<button className="button button-primary" type="button" onClick={onLogin}>Masuk / Daftar</button>}
    </div>
   </div>
  </header>
  {workspace&&mobileOpen&&<DialogSurface titleId="ls-mobile-navigation-title" onDismiss={()=>setMobileOpen(false)} className="ls-sidebar-drawer"><h2 id="ls-mobile-navigation-title" className="sr-only">Navigasi {roleName}</h2><div className="ls-drawer-navigation">{navigation(true)}</div></DialogSurface>}
  {commandOpen&&!setupRequired&&<CommandPalette items={commands} onDismiss={()=>setCommandOpen(false)}/>}
 </>;
}
