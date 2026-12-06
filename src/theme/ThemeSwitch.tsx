import {useTheme} from "./ThemeProvider";
import "./ThemeSwitch.css";

export default function ThemeSwitch(){
 const {choice,effective,setChoice}=useTheme();
 const next=effective==="dark"?"light":"dark";
 const label=next==="light"?"Aktifkan mode terang":"Aktifkan mode gelap";
 return <div className="ls-theme-switch" role="group" aria-label="Tema tampilan">
  <button type="button" className="ls-theme-toggle" title={label} aria-label={label} onClick={()=>setChoice(next)}>
   {effective==="dark"?<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.2 15.4A8.7 8.7 0 0 1 8.6 3.8 8.7 8.7 0 1 0 20.2 15.4Z"/></svg>:<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>}
  </button>
  <button type="button" className="ls-theme-system" aria-label="Ikuti tema sistem" aria-pressed={choice==="system"} title="Ikuti tema sistem" onClick={()=>setChoice("system")}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/></svg></button>
 </div>;
}
