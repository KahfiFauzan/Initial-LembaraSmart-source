import {useId,useRef,useState,type KeyboardEvent} from "react";
import DialogSurface from "../ui/DialogSurface";
import "./CommandPalette.css";
export type CommandItem={id:string;label:string;hint:string;search?:string;group:"Halaman"|"Buku";action:()=>void};
export default function CommandPalette({items,onDismiss}:{items:CommandItem[];onDismiss:()=>void}){
 const [query,setQuery]=useState("");
 const [index,setIndex]=useState(0);
 const titleId=useId(),listId=useId();
 const input=useRef<HTMLInputElement>(null);
 const term=query.trim().toLocaleLowerCase("id-ID");
 const matches=items.filter(item=>!term?item.group==="Halaman":(item.label+" "+item.hint+" "+(item.search??"")).toLocaleLowerCase("id-ID").includes(term)).slice(0,term?15:12);
 const active=Math.min(index,Math.max(0,matches.length-1));
 const choose=(item:CommandItem)=>{onDismiss();item.action();};
 const keys=(event:KeyboardEvent<HTMLInputElement>)=>{
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){
   event.preventDefault();
   if(!matches.length)return;
   const next=(active+(event.key==="ArrowDown"?1:-1)+matches.length)%matches.length;setIndex(next);
   requestAnimationFrame(()=>document.getElementById(listId+"-"+next)?.scrollIntoView({block:"nearest"}));
  }else if(event.key==="Enter"&&matches[active]){event.preventDefault();choose(matches[active]);}
 };
 return <DialogSurface titleId={titleId} onDismiss={onDismiss} className="ls-command-dialog">
   <header className="ls-command-header"><h2 id={titleId}>Pencarian cepat</h2><button className="ls-dialog-close" type="button" aria-label="Tutup pencarian" onClick={onDismiss}>×</button></header>
   <label className="ls-command-search"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input ref={input} autoFocus aria-label="Cari halaman atau buku" placeholder="Cari halaman, judul buku, ISBN..." value={query} onChange={event=>{setQuery(event.target.value);setIndex(0);}} onKeyDown={keys} autoComplete="off" role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={matches.length?listId+"-"+active:undefined}/><kbd>Esc</kbd></label>
   <div id={listId} className="ls-command-results" role="listbox" aria-label="Hasil pencarian">
    {!matches.length?<p>Tidak ada hasil. Coba kata kunci lainnya.</p>:matches.map((item,i)=><div key={item.id} id={listId+"-"+i} role="option" aria-selected={active===i} className={"ls-command-item"+(active===i?" is-active":"")} onMouseEnter={()=>setIndex(i)}><button type="button" tabIndex={-1} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}><span className="ls-command-item-icon" aria-hidden="true">{item.group==="Buku"?"▤":"↗"}</span><span><strong>{item.label}</strong><small>{item.hint}</small></span><small className="ls-command-group">{item.group}</small></button></div>)}
   </div>
   <footer className="ls-command-footer"><span><kbd>↑</kbd> <kbd>↓</kbd> Pilih</span><span><kbd>Enter</kbd> Buka</span><span><kbd>Esc</kbd> Tutup</span></footer>
 </DialogSurface>;
}
