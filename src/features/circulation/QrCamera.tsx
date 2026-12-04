import {useEffect,useId,useState,useRef} from "react";
import "./QrCamera.css";
type Props={onScan:(code:string)=>void};
export default function QrCamera({onScan}:Props){
 const id="ls-qr-"+useId().replace(/[^a-zA-Z0-9_-]/g,"");
 const callback = useRef(onScan);
 callback.current = onScan;
 const [enabled,setEnabled]=useState(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!enabled)return;
  let mounted=true,started=false;
  let scanner:import("html5-qrcode").Html5Qrcode|undefined;
  void (async()=>{
   try{
    const {Html5Qrcode}=await import("html5-qrcode");
    if(!mounted)return;
    scanner=new Html5Qrcode(id,{verbose:false});
    await scanner.start({facingMode:"environment"},{fps:8,qrbox:{width:220,height:220}},(text)=>{
     if(mounted && /^LSB-\d{6}-\d{4,5}$/.test(text.trim().toUpperCase())){
       callback.current(text.trim().toUpperCase());setEnabled(false);
     }
    },()=>{});
    started=true;
    if(!mounted){await scanner.stop();await scanner.clear();}
   }catch(cause){if(mounted){setError(cause instanceof Error?cause.message:"Gagal membuka kamera.");setEnabled(false);}}
  })();
  return ()=>{mounted=false;if(started && scanner){void scanner.stop().then(()=>scanner?.clear()).catch(()=>{});}};
 },[enabled,id]);
 return <div className="qr-scanner">
  <div id={id} className={enabled?"qr-video active":"qr-video"} />
  <button type="button" className="button button-ghost" onClick={()=>{setError("");setEnabled(!enabled);}}>{enabled?"Tutup kamera":"Scan QR melalui kamera"}</button>
  {error&&<p className="qr-error" role="alert">{error}</p>}
  <p className="qr-instruction">Gunakan Chrome/Safari di HTTPS. Jika kamera tidak tersedia, ketik kode yang tercetak pada label.</p>
 </div>;
}
