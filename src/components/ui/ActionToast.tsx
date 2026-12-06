import {useEffect} from "react";
import "./Interaction.css";
export default function ActionToast({message,onClear}:{message:string;onClear:(value:string)=>void}){
 useEffect(()=>{const timer=window.setTimeout(()=>onClear(""),5500);return ()=>window.clearTimeout(timer);},[message,onClear]);
 return <div className="ls-action-toast" role="status"><span aria-hidden="true">✓</span><span>{message}</span><button type="button" aria-label="Tutup notifikasi" onClick={()=>onClear("")}>×</button></div>;
}
