import {useEffect,useRef,type ReactNode} from "react";
import "./Interaction.css";

/** Native modal: browser manages focus containment and blocks the page behind it. */
export default function DialogSurface({titleId,children,onDismiss,className=""}:{titleId:string;children:ReactNode;onDismiss:()=>void;className?:string}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current;
  if(!dialog)return;
  dialog.showModal();
  dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
  return ()=>{if(dialog.open)dialog.close();};
 },[]);
 return <dialog ref={ref} className={"ls-dialog-surface "+className} aria-labelledby={titleId}
   onCancel={event=>{event.preventDefault();onDismiss();}}
   onClick={event=>{if(event.target===event.currentTarget)onDismiss();}}>
    <div className="ls-dialog-content">{children}</div>
 </dialog>;
}
