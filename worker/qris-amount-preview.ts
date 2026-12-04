/**
 * Experimental EMV/QRIS amount-prefilled preview for a merchant-owned static QR.
 *
 * This does NOT issue a PJP-approved dynamic QRIS or confirm any payment.
 * Do not use as proof of transfer: GoPay/issuer acceptance must be verified.
 */
type Tlv = { tag: string; value: string };

export class QrisPayloadError extends Error {
  constructor(message: string) { super(message); this.name="QrisPayloadError"; }
}

function parseTlv(input: string): Tlv[] {
  if (!/^[\x20-\x7e]+$/.test(input) || input.length<20 || input.length>1800)
    throw new QrisPayloadError("Payload QRIS tidak valid atau terlalu panjang.");
  const nodes:Tlv[]=[];
  let pos=0;
  while (pos<input.length) {
    const tag=input.slice(pos,pos+2);
    const lenStr=input.slice(pos+2,pos+4);
    if (!/^\d{2}$/.test(tag)||!/^\d{2}$/.test(lenStr))
      throw new QrisPayloadError("Struktur QRIS tidak sesuai format EMV.");
    const count=Number(lenStr);
    const until=pos+4+count;
    if(until>input.length)throw new QrisPayloadError("Panjang data QRIS rusak.");
    nodes.push({tag,value:input.slice(pos+4,until)});
    pos=until;
  }
  if (nodes.some((node,index)=>nodes.findIndex(other=>other.tag===node.tag)!==index))
    throw new QrisPayloadError("Tag QRIS ganda tidak didukung.");
  return nodes;
}
function encodeTlv(node:Tlv):string{
  if(node.value.length>99)throw new QrisPayloadError("Field QRIS terlalu panjang.");
  return node.tag+String(node.value.length).padStart(2,"0")+node.value;
}
export function crc16Qris(input:string):string {
  let crc=0xFFFF;
  for(let i=0;i<input.length;i++){
    crc^=input.charCodeAt(i)<<8;
    for(let j=0;j<8;j++) crc=((crc&0x8000)?(crc<<1)^0x1021:crc<<1)&0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4,"0");
}
export function parseMerchantStaticQris(payload:string):{merchantName:string;source:string}{
  const source=payload.trim();
  const nodes=parseTlv(source);
  if(nodes[0]?.tag!=="00" || nodes[0]?.value!=="01")
    throw new QrisPayloadError("Versi QRIS tidak dikenali.");
  const crc=nodes[nodes.length-1];
  if(crc?.tag!=="63"||!/^[0-9a-fA-F]{4}$/.test(crc.value))
    throw new QrisPayloadError("Checksum QRIS tidak tersedia.");
  if(crc16Qris(source.slice(0,-4))!==crc.value.toUpperCase())
    throw new QrisPayloadError("Checksum QRIS tidak cocok. Jangan gunakan QRIS yang telah diedit.");
  const lookup=(tag:string)=>nodes.find(node=>node.tag===tag)?.value;
  if(lookup("01")!=="11"||lookup("54"))
    throw new QrisPayloadError("Mohon unggah QRIS statis asli (tanpa nominal) dari GoPay Merchant.");
  if(lookup("53")!=="360"||lookup("58")!=="ID")
    throw new QrisPayloadError("Hanya QRIS Indonesia berdenominasi IDR yang didukung.");
  if(!nodes.some(node=>Number(node.tag)>=26&&Number(node.tag)<=51))
    throw new QrisPayloadError("Identitas akun merchant QRIS tidak ditemukan.");
  const name=lookup("59")?.trim()||"";
  if(!name)throw new QrisPayloadError("Nama merchant QRIS tidak ditemukan.");
  return {merchantName:name,source};
}

export function previewQrisWithAmount(staticPayload:string,amountIdr:number):{
  payload:string; amountIdr:number; merchantName:string
}{
  if(!Number.isSafeInteger(amountIdr)||amountIdr<=0||amountIdr>100_000_000)
    throw new QrisPayloadError("Nominal QRIS harus dalam rupiah dan tidak lebih dari Rp100.000.000.");
  const {source,merchantName}=parseMerchantStaticQris(staticPayload);
  const tags=parseTlv(source).filter(node=>node.tag!=="63");
  const result:Tlv[]=[];
  for(const node of tags){
    result.push(node.tag==="01"?{tag:"01",value:"12"}:node);
    if(node.tag==="53")result.push({tag:"54",value:String(amountIdr)});
  }
  const prefix=result.map(encodeTlv).join("")+"6304";
  const payload=prefix+crc16Qris(prefix);
  return {payload,amountIdr,merchantName};
}
