import { useEffect, useState } from "react";
import { ArrowLeftRight, BookOpen, Bookmark, ChartNoAxesColumnIncreasing, ChevronDown, ChevronRight, CircleAlert, ClipboardCheck, CreditCard, Home, LayoutDashboard, LibraryBig, LogOut, Menu, Search, QrCode, Settings2, UserRound, Users, type LucideIcon } from "lucide-react";
import type { User, View } from "../../shared/types";
import { staffDashboardView } from "../../shared/types";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "../ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "../ui/dropdown-menu";
import ThemeSwitch from "../../theme/ThemeSwitch";
import NotificationBell from "../../features/Notifikasi/NotificationBell";
import "./SiteHeader.css";

type Props = {
  user: User | null; setupRequired: boolean; view: View; busy: boolean;
  setView: (view: View) => void; setFormOpen: (value: boolean) => void;
  onLogin: () => void; onLogout: () => void; onProfile: () => void; onViewLoan: (loanId: number) => void;
};
type NavItem = { label: string; view: View; icon: LucideIcon; accessibility?: string };
type NavGroup = { title: string; items: NavItem[] };
export function navigationFor(role: User["role"]): NavGroup[] {
  if (role === "owner") return [
    { title: "Ringkasan", items: [{ label: "Dashboard", view: "owner-dashboard", icon: LayoutDashboard, accessibility: "Dashboard Owner" }, { label: "Laporan peminjaman", view: "owner-reports", icon: ChartNoAxesColumnIncreasing }] },
    { title: "Koleksi", items: [{ label: "Manajemen buku", view: "admin", icon: BookOpen }, { label: "Persetujuan buku", view: "owner-approvals", icon: ClipboardCheck }, { label: "Rak fisik", view: "racks", icon: LibraryBig }, { label: "QR & Label", view: "labels", icon: QrCode }] },
    { title: "Operasional", items: [{ label: "Pantau Pinjaman", view: "loans", icon: ArrowLeftRight }, { label: "Denda & Pembayaran", view: "fines", icon: CreditCard }, { label: "Kasus buku", view: "incidents", icon: CircleAlert }] },
    { title: "Pengaturan", items: [{ label: "Tim & Akses", view: "owner", icon: Users }, { label: "Pengaturan QRIS Statis", view: "qris-settings", icon: Settings2 }] },
  ];
  if (role === "admin") return [
    { title: "Layanan", items: [{ label: "Dashboard", view: "admin-dashboard", icon: LayoutDashboard, accessibility: "Dashboard Admin" }, { label: "Layanan Peminjaman", view: "loans", icon: ArrowLeftRight }, { label: "Denda & Pembayaran", view: "fines", icon: CreditCard }, { label: "Kasus buku", view: "incidents", icon: CircleAlert }] },
    { title: "Koleksi", items: [{ label: "Pengajuan buku", view: "admin-proposals", icon: ClipboardCheck }, { label: "Buku", view: "catalog", icon: BookOpen }, { label: "Rak fisik", view: "racks", icon: LibraryBig }, { label: "QR & Label", view: "labels", icon: QrCode }] },
  ];
  return [{ title: "Baca", items: [{ label: "Beranda", view: "home", icon: Home }, { label: "Jelajahi Buku", view: "catalog", icon: BookOpen }] }, { title: "Perpustakaan Saya", items: [{ label: "Rak Digital Saya", view: "favorites", icon: Bookmark }, { label: "Pinjaman Saya", view: "loans", icon: ArrowLeftRight }, { label: "Tagihan & Denda", view: "fines", icon: CreditCard }] }];
}
const roleLabel = (role: User["role"]) => role === "owner" ? "Owner" : role === "admin" ? "Admin" : "Anggota";
export default function SiteHeader({ user, setupRequired, view, busy, setView, setFormOpen, onLogin, onLogout, onProfile, onViewLoan }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen,setSearchOpen]=useState(false);
  const [pageQuery,setPageQuery]=useState("");
  const [collapsedGroups,setCollapsedGroups]=useState<string[]>([]);
  const workspace = Boolean(user && !setupRequired);
  const groups = user ? navigationFor(user.role) : [];
  const staff=workspace&&user?.role!=="user";
  useEffect(()=>{
    if(!staff)return;
    const keydown=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){event.preventDefault();setPageQuery("");setSearchOpen(true);}};
    window.addEventListener("keydown",keydown);return()=>window.removeEventListener("keydown",keydown);
  },[staff]);
  const pageResults=groups.flatMap(group=>group.items).filter(item=>item.label.toLowerCase().includes(pageQuery.trim().toLowerCase()));
  const currentGroup=groups.find(group=>group.items.some(item=>item.view===view));
  const current = groups.flatMap(group => group.items).find(item => item.view === view);
  const pageTitle = current?.label ?? (view === "profile" ? "Profil & keamanan" : view === "detail" ? "Detail buku" : view === "catalog" ? "Buku" : view === "home" ? "Beranda" : view === "favorites" ? "Rak Digital Saya" : "LembaraSmart");
  const goTo = (page: View) => {
    setMobileOpen(false);setSearchOpen(false);
    if (page === "admin") setFormOpen(false);
    setView(page);
    window.scrollTo({top:0,behavior:"auto"});
  };
  const logo = <button type="button" className="ls-shell-brand" aria-label="LembaraSmart" onClick={() => goTo(user ? staffDashboardView(user.role) : "home")}>
    {workspace?<><img className="ls-brand-mark" src="/lembarasmart-app-icon.png" alt=""/><span className="ls-brand-name">LembaraSmart</span></>:<><img className="brand-logo--light" src="/lembarasmart-horizontal.svg" alt="LembaraSmart"/><img className="brand-logo--dark" src="/lembarasmart-horizontal-dark.svg" alt="" aria-hidden="true"/></>}
  </button>;
  const nav = <nav className="ls-shell-nav" aria-label="Navigasi utama">
    {groups.map(group => <section key={group.title}>
      <button type="button" className="ls-nav-group-toggle" aria-expanded={!collapsedGroups.includes(group.title)||group===currentGroup} onClick={()=>setCollapsedGroups(previous=>previous.includes(group.title)?previous.filter(title=>title!==group.title):[...previous,group.title])}>{group.title}<ChevronDown size={13}/></button>
      {(!collapsedGroups.includes(group.title)||group===currentGroup)&&group.items.map(item => <Button key={item.view} type="button" variant={view === item.view ? "secondary" : "ghost"} className="ls-shell-link" aria-label={item.accessibility ?? item.label} aria-current={view === item.view || (view === "detail" && item.view === "catalog") ? "page" : undefined} onClick={() => goTo(item.view)}>
        <item.icon aria-hidden="true"/><span>{item.label}</span>
      </Button>)}
    </section>)}
  </nav>;
  return <>
    {workspace && user && <aside className="ls-shell-sidebar">
      {logo}<div className="ls-shell-role">{user.role==="user"?"Perpustakaan saya":roleLabel(user.role)}</div>
      {nav}
      <div className="ls-shell-sidebar-foot"><Button type="button" variant="ghost" className="ls-shell-link" aria-current={view==="profile"?"page":undefined} onClick={onProfile}><UserRound/>Profil & keamanan</Button></div>
    </aside>}
    <header className={workspace ? "ls-shell-topbar" : "ls-shell-topbar ls-shell-public"}>
      <div className="ls-shell-left">
        {workspace ? <>
          {user?.role!=="user"&&<div className="ls-shell-mobile"><Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogTrigger asChild><Button size="icon" variant="outline" aria-label="Buka navigasi"><Menu/></Button></DialogTrigger>
            <DialogContent className="ls-shell-mobile-content"><DialogTitle className="sr-only">Navigasi LembaraSmart</DialogTitle><DialogDescription className="sr-only">Pilih halaman sesuai hak akses.</DialogDescription>{logo}{nav}</DialogContent>
          </Dialog></div>}
          {user?.role==="user"&&<span className="ls-reader-mobile-brand">LembaraSmart</span>}
          <div className="ls-shell-crumb">{currentGroup&&<><span className="ls-shell-group-name">{currentGroup.title}</span><ChevronRight size={13} aria-hidden="true"/></>}<span className="ls-shell-page-title">{pageTitle}</span></div>
        </> : <>{logo}{!setupRequired && <nav className="ls-shell-public-nav" aria-label="Navigasi publik"><Button variant="ghost" onClick={()=>goTo("home")}>Beranda</Button><Button variant="ghost" onClick={()=>goTo("catalog")}>Buku</Button></nav>}</>}
      </div>
      {staff&&<Button type="button" variant="outline" className="ls-shell-search" aria-label="Cari halaman" onClick={()=>{setPageQuery("");setSearchOpen(true);}}><Search/><span>Cari halaman</span><kbd>Ctrl K</kbd></Button>}
      <div className="ls-shell-account">
        <ThemeSwitch/>
        {workspace && user && <NotificationBell userId={user.id} onViewLoan={onViewLoan}/>}
        {user ? <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="outline" className="ls-shell-account-button" aria-label="Buka pengaturan akun"><span className="ls-shell-avatar">{user.display_name.slice(0,1).toUpperCase()}</span><span className="ls-shell-account-name">{user.display_name}</span><ChevronDown/></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="px-2 py-2"><strong className="block text-sm">{user.display_name}</strong><small className="block break-all text-muted-foreground">{user.email}</small></DropdownMenuLabel>
            <DropdownMenuSeparator/>
            {!setupRequired && <><DropdownMenuItem onSelect={onProfile}><UserRound size={16}/>Edit profil & keamanan</DropdownMenuItem>{user.role !== "user" && <><DropdownMenuItem onSelect={()=>goTo("catalog")}><BookOpen size={16}/>Lihat katalog</DropdownMenuItem><DropdownMenuItem onSelect={()=>goTo("favorites")}><Bookmark size={16}/>Rak Digital Saya</DropdownMenuItem></>}</>}
            <DropdownMenuItem disabled={busy} onSelect={onLogout}><LogOut size={16}/>Keluar dari akun</DropdownMenuItem>
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Antarmuka v3</DropdownMenuLabel>
          </DropdownMenuContent>
        </DropdownMenu> : <Button type="button" onClick={onLogin}>Masuk / Daftar</Button>}
      </div>
    </header>
    {workspace&&user?.role==="user"&&<nav className="ls-reader-bottom-nav" aria-label="Navigasi anggota pada ponsel">{groups.flatMap(group=>group.items).map(item=><button type="button" key={item.view} aria-current={view===item.view||(view==="detail"&&item.view==="catalog")?"page":undefined} onClick={()=>goTo(item.view)}><item.icon size={21} aria-hidden="true"/><span>{item.view==="home"?"Beranda":item.view==="catalog"?"Jelajahi":item.view==="favorites"?"Koleksi":item.view==="loans"?"Pinjaman":"Tagihan"}</span></button>)}</nav>}
    {staff&&<Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent className="ls-ops-dialog ls-page-search"><DialogTitle>Cari halaman</DialogTitle><DialogDescription>Pilih halaman sesuai hak akses akunmu.</DialogDescription><input aria-label="Cari halaman" placeholder="Ketik nama halaman..." autoFocus value={pageQuery} onChange={event=>setPageQuery(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&pageResults.length===1)goTo(pageResults[0].view);}}/><div className="ls-page-search-results">{pageResults.map(item=><Button type="button" variant="ghost" key={item.view} onClick={()=>goTo(item.view)}><item.icon size={16}/>{item.label}</Button>)}{!pageResults.length&&<p>Tidak ada halaman yang cocok.</p>}</div></DialogContent></Dialog>}
  </>;
}
