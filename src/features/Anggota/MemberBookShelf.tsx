import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import "./MemberDashboardPage.css";

/** Native horizontal scroll, no duplicated items, autoplay or external animation library. */
export default function MemberBookShelf({children,count}:{children:ReactNode;count:number}){
 const ref=useRef<HTMLDivElement>(null);
 const shelfId=useId();
 const [bounds,setBounds]=useState({previous:false,next:false});
 useEffect(()=>{
  const element=ref.current;if(!element)return;
  const update=()=>{
   const previous=element.scrollLeft>2;
   const next=element.scrollLeft+element.clientWidth<element.scrollWidth-2;
   setBounds(old=>old.previous===previous&&old.next===next?old:{previous,next});
  };
  const observer=new ResizeObserver(update);
  observer.observe(element);
  element.addEventListener("scroll",update,{passive:true});
  update();
  return ()=>{observer.disconnect();element.removeEventListener("scroll",update);};
 },[count]);
 const move=(direction:number)=>{
  const element=ref.current;if(!element)return;
  const card=element.querySelector<HTMLElement>(".ls-book-card");
  if(!card)return;
  const gap=parseFloat(getComputedStyle(element).columnGap)||0;
  const step=card.offsetWidth+gap;
  const behavior=window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth";
  element.scrollBy({left:direction*step,behavior});
 };
 return <div className="ls-member-shelf-region">
   <div className="ls-member-shelf-tools"><span>{count} judul ditampilkan</span><div className="ls-member-shelf-controls">
    <button type="button" aria-label="Geser rak ke kiri" aria-controls={shelfId} disabled={!bounds.previous} onClick={()=>move(-1)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>
    <button type="button" aria-label="Geser rak ke kanan" aria-controls={shelfId} disabled={!bounds.next} onClick={()=>move(1)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button>
   </div></div>
   <div id={shelfId} ref={ref} className="ls-home-feature-grid ls-member-book-shelf" role="region" aria-label="Rak buku yang dapat digeser" tabIndex={0} onKeyDown={event=>{if(event.target===event.currentTarget&&(event.key==="ArrowRight"||event.key==="ArrowLeft")){event.preventDefault();move(event.key==="ArrowRight"?1:-1);}}}>{children}</div>
 </div>;
}
