import {useEffect,useRef} from "react";
import JsBarcode from "jsbarcode";
export default function Barcode128({value}:{value:string}){
 const svg=useRef<SVGSVGElement|null>(null);
 useEffect(()=>{
  if(svg.current)JsBarcode(svg.current,value,{format:"CODE128",lineColor:"#112D46",background:"#FFFFFF",height:34,width:1.15,fontSize:9,margin:2,displayValue:false});
 },[value]);
 return <svg ref={svg} className="copy-barcode" role="img" aria-label={`Barcode ${value}`} />;
}
