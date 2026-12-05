import {useCallback,useEffect,useMemo,useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import {api} from "../../shared/api";
import type {QrisSettings} from "../PeminjamanBuku/memberTypes";
import {idr} from "../PeminjamanBuku/memberTypes";
import DefaultMerchantQris from "./DefaultMerchantQris";
import type {QrisFinePreset} from "./qrisFineCategories";

type DeskTab="denda"|"rusak"|"hilang";
type StaffQrPreset=QrisFinePreset&{
  amount_idr:number;
  qris_payload:string;
  merchant_name:string;
  experimental:true;
  auto_settled:false;
};
type Result={data:StaffQrPreset[];using_default:boolean};

/** One automatic fetch supplies all 12 ready-to-display templates.
 * Switching operational tabs does not regenerate the codes or write D1.
 */
export default function StaffPresetQris({tab}:{tab:DeskTab}){
  const [presets,setPresets]=useState<StaffQrPreset[]>([]);
  const [settings,setSettings]=useState<QrisSettings|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const [catalog,merchant]=await Promise.all([
        api<StaffQrPreset[]>("/api/library-qris/staff-presets"),
        api<QrisSettings>("/api/library-qris")
      ]);
      setPresets(catalog.data??[]);
      setSettings(merchant as unknown as QrisSettings);
      setSelectedId(null);
    }catch(cause){
      setPresets([]);
      setError(cause instanceof Error?cause.message:"QRIS kategori belum tersedia.");
    }finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);

  const options=useMemo(()=>presets.filter(item=>
    tab==="denda" ? item.category==="overdue" :
      tab==="hilang" ? item.id==="lost" :
        item.id==="damaged"||item.category==="damage-overdue"
  ),[tab,presets]);
  const selected=options.find(item=>item.id===selectedId)??options[0];

  return <section className="ls-staff-qris-ready" aria-label="Katalog QRIS tarif siap pakai">
    <div className="ls-staff-qris-heading">
      <div><span>QRIS BERDASARKAN KATEGORI</span>
        <h3>QRIS siap pakai — {tab==="denda"?"Denda telat":
          tab==="rusak"?"Buku rusak":"Buku hilang"}</h3>
        <p>Pilih kondisi, QR akan langsung tampil dengan nominal tetap.
          Tidak perlu membuka Pengaturan QRIS atau menekan Generate berulang kali.</p></div>
      <button type="button" onClick={()=>void load()} disabled={loading}>
        {loading?"Memuat...":"Muat ulang QRIS"}
      </button>
    </div>
    <p className="ls-staff-qris-caution"><strong>MODE UJI.</strong>
      Ini contoh nominal per kategori, <strong>bukan invoice anggota</strong>
      dan belum QRIS dinamis resmi GoPay. Jangan transfer uang lewat QR uji.
      Untuk kasus nyata gunakan tombol <strong>QRIS tagihan anggota</strong>
      dengan saldo dari database.</p>
    {error&&<p role="alert" className="ls-incidents-error">{error}</p>}
    {loading?<p className="ls-staff-qris-empty">Menyiapkan kategori QRIS dari merchant aktif...</p>:
      selected?<div className="ls-staff-qris-grid">
        <div className="ls-staff-qris-picks" role="group" aria-label="Pilih tarif QRIS uji">
          {options.map(item=><button type="button" key={item.id}
            aria-pressed={selected.id===item.id}
            onClick={()=>setSelectedId(item.id)}>
            <span><strong>{item.title}</strong><small>{item.description}</small></span>
            <b>{idr(item.amount_idr)}</b>
          </button>)}
        </div>
        <div className="ls-staff-qris-card">
          <span>{selected.title.toUpperCase()} / MODE UJI</span>
          <strong>{idr(selected.amount_idr)}</strong>
          <div className="ls-staff-qris-svg">
            <QRCodeSVG value={selected.qris_payload} size={230} level="M"
              marginSize={4} fgColor="#000000" bgColor="#FFFFFF"/>
          </div>
          <small>Merchant: {selected.merchant_name}</small>
          <p>Nominal terisi dari kategori; kode sudah tersedia tanpa perlu Generate lagi.
            Pembayaran tidak otomatis lunas.</p>
        </div>
      </div>:
        <p className="ls-staff-qris-empty">Belum ada QRIS kategori yang dapat ditampilkan.</p>}
    {settings?.configured&&<details className="ls-staff-qris-static">
      <summary>QRIS statis asli — untuk pembayaran nyata dengan nominal manual</summary>
      {settings.using_default?<DefaultMerchantQris/>:
        settings.image_data_url?<img src={settings.image_data_url}
          alt="QRIS statis asli pilihan Owner"/>:
          <p>QRIS merchant belum dapat ditampilkan.</p>}
      <p>Pastikan nama merchant dan masukkan nominal tagihan anggota yang benar
        di aplikasi pembayaran. Cocokkan mutasi merchant sebelum verifikasi.</p>
    </details>}
  </section>;
}
