import {useState} from "react";
import type {User, View} from "../../shared/types";

type Item={label:string;view:View};
type Group={title:string;icon:"books"|"loans"|"settings";items:Item[]};
function Symbol({kind}:{kind:"home"|"books"|"loans"|"settings"|"chart"|"chevron"}){
  const paths={home:"M3 10 12 3l9 7v10H3z M9 20v-7h6v7",books:"M4 4h6v16H4z M14 4h6v16h-6z M4 8h6 M14 8h6",loans:"M4 7h16 M17 4l3 3-3 3 M20 17H4 M7 14l-3 3 3 3",settings:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",chart:"M4 3v17h17 M8 15v-4 M13 15V6 M18 15v-7",chevron:"m9 6 6 6-6 6"};
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]}/></svg>;
}
export default function StaffNavigation({user,view,onGo}:{user:User;view:View;onGo:(view:View)=>void}){
  const owner=user.role==="owner";
  const home:View=owner?"owner-dashboard":"admin-dashboard";
  const groups:Group[]=[
    {title:"Koleksi",icon:"books",items:[{label:"Katalog buku",view:"catalog"},{label:"Rak fisik",view:"racks"},{label:"QR & label",view:"labels"},{label:"Rak digital saya",view:"favorites"},...(owner?[{label:"Kelola buku",view:"admin" as View}]:[])]},
    {title:"Layanan",icon:"loans",items:[{label:owner?"Pantau pinjaman":"Peminjaman & pengembalian",view:"loans"},{label:"Denda & pembayaran",view:"fines"}]},
    {title:"Pengaturan",icon:"settings",items:[...(owner?[{label:"Tim & akses",view:"owner" as View},{label:"QRIS merchant",view:"qris-settings" as View}]:[]),{label:"Profil & keamanan",view:"profile"}]}
  ];
  const active=groups.find(group=>group.items.some(item=>item.view===view))?.title;
  const [manual,setManual]=useState<{view:View;group:string|null}|null>(null);
  const expanded=manual?.view===view?manual.group:active;
  return <aside className="ls-staff-sidebar" aria-label="Navigasi staff">
    <button className="ls-staff-brand" type="button" onClick={()=>onGo(home)}>
      <img className="brand-logo--light" src="/lembarasmart-horizontal.svg" alt="LembaraSmart"/>
      <img className="brand-logo--dark" src="/lembarasmart-horizontal-dark.svg" alt="" aria-hidden="true"/>
    </button>
    <div className="ls-staff-sidebar-label">Ruang kerja <span>{owner?"Owner":"Admin"}</span></div>
    <nav aria-label={owner?"Navigasi Owner":"Navigasi Admin"}>
      <button type="button" className="ls-staff-nav-item" aria-current={view===home?"page":undefined} onClick={()=>onGo(home)}><Symbol kind="home"/>Dashboard</button>
      {owner&&<button type="button" className="ls-staff-nav-item" aria-current={view==="owner-reports"?"page":undefined} onClick={()=>onGo("owner-reports")}><Symbol kind="chart"/>Grafik peminjaman</button>}
      {groups.map((group,index)=><div className="ls-staff-nav-group" key={group.title}>
        <button className={"ls-staff-nav-item "+(active===group.title?"is-current":"")} type="button" aria-expanded={expanded===group.title} aria-controls={"ls-staff-group-"+index} onClick={()=>setManual({view,group:expanded===group.title?null:group.title})}>
          <Symbol kind={group.icon}/><span>{group.title}</span><span className="ls-staff-chevron"><Symbol kind="chevron"/></span>
        </button>
        <div className="ls-staff-subnav" id={"ls-staff-group-"+index} hidden={expanded!==group.title}>
          {group.items.map(item=><button type="button" key={item.view} aria-current={view===item.view?"page":undefined} onClick={()=>onGo(item.view)}>{item.label}</button>)}
        </div>
      </div>)}
    </nav>
    <div className="ls-staff-sidebar-footer"><span aria-hidden="true">{user.display_name.slice(0,1).toUpperCase()}</span><div><strong>{user.display_name}</strong><small>{owner?"Pengelola perpustakaan":"Petugas perpustakaan"}</small></div></div>
  </aside>;
}
