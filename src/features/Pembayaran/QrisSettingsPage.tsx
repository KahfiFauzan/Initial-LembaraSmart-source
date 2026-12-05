import {useCallback, useEffect, useId, useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import DefaultMerchantQris from "./DefaultMerchantQris";
import {readImageCode} from "../PeminjamanBuku/imageCodeReader";
import {api, jsonRequest} from "../../shared/api";
import type {QrisAmountPreview, QrisSettings} from "../PeminjamanBuku/memberTypes";
import {idr, localDate} from "../PeminjamanBuku/memberTypes";
import "./QrisSettingsPage.css";

/**
 * Merchant setup is Owner-only. Real payment/settlement is NOT verified by
 * scanning or altering a static QRIS payload.
 */
export default function QrisSettingsPage({onFines}:{onFines:()=>void}) {
  const [settings,setSettings]=useState<QrisSettings|null>(null);
  const [sample,setSample]=useState<QrisAmountPreview|null>(null);
  const [previewAmount,setPreviewAmount]=useState("150000");
  const amountValue=Number(previewAmount);
  const validAmount=/^[1-9]\\d*$/.test(previewAmount)&&Number.isSafeInteger(amountValue)&&
    amountValue>=1000&&amountValue<=100_000_000;
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const readerId="ls-qris-settings-reader-"+useId().replace(/[^a-zA-Z0-9_-]/g,"");

  const load=useCallback(async()=>{
    const result=await api<QrisSettings>("/api/library-qris");
    setSettings(result as unknown as QrisSettings);
  },[]);

  useEffect(()=>{
    void load().catch(cause=>setError(cause instanceof Error?cause.message:"Pengaturan QRIS gagal dimuat."));
  },[load]);

  async function uploadQris(file:File) {
    setError("");setNotice("");
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>350_000){
      setError("Gambar QRIS wajib PNG/JPG/WebP dengan ukuran maksimal 350 KB.");return;
    }
    setBusy(true);
    try{
      const dataUrl=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error("Gambar QRIS gagal dibaca."));
        reader.onload=()=>resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const {Html5Qrcode,Html5QrcodeSupportedFormats}=await import("html5-qrcode");
      const reader=new Html5Qrcode(readerId,{
        verbose:false,formatsToSupport:[Html5QrcodeSupportedFormats.QR_CODE]
      });
      let payload="";
      try{payload=await readImageCode(file,reader);}
      finally{try{await reader.clear();}catch{/* scanner has already released resources */}}
      if(!payload)throw Error("Kode QRIS tidak terbaca. Gunakan gambar QRIS asli yang jelas.");
      const result=await api("/api/library-qris",jsonRequest("PUT",{
        image_data_url:dataUrl,static_qris_payload:payload,
      }));
      setNotice(result.message??"QRIS statis telah disimpan.");
      setSample(null);
      await load();
    }catch(cause){
      setError(cause instanceof Error?cause.message:"QRIS gagal dipasang.");
    }finally{setBusy(false);}
  }

  async function testAmount(){
    if(!validAmount){setError("Nominal uji harus Rp1.000 sampai Rp100.000.000.");return;}
    setBusy(true);setError("");setSample(null);
    try{
      const result=await api<QrisAmountPreview>(
        "/api/library-qris/experimental-preview?amount_idr="+encodeURIComponent(previewAmount));
      setSample(result.data??null);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Uji QRIS bernominal belum dapat ditampilkan.");
    }finally{setBusy(false);}
  }

  return <section className="ls-merchant-page" aria-labelledby="ls-merchant-title">
    <header className="ls-merchant-header">
      <div><span>PENGATURAN PEMBAYARAN / OWNER</span>
        <h1 id="ls-merchant-title">QRIS Statis GoPay Merchant</h1>
        <p>Halaman ini khusus untuk memasang dan menguji QRIS milik perpustakaan.
          Tagihan anggota dan verifikasi mutasi pembayaran berada di halaman Denda &amp; Pembayaran,
          bukan di pengaturan ini.</p></div>
      <button type="button" onClick={onFines}>Buka Denda &amp; Pembayaran</button>
    </header>

    {error&&<p className="ls-merchant-error" role="alert">{error}</p>}
    {notice&&<p className="ls-merchant-notice" role="status">{notice}</p>}
    <div className="ls-merchant-layout">
      <section className="ls-merchant-panel" aria-labelledby="ls-merchant-setup">
        <h2 id="ls-merchant-setup">Pengaturan QRIS</h2>
        <p>QRIS dari poster GoPay Merchant REXXAZ STORE sudah aktif sebagai default.
          Anggota dapat langsung melihatnya tanpa memasang seed atau mengunggah ulang.
          Jika Owner ingin mengganti merchant, unggah QRIS statis baru di bawah ini.
          QRIS yang diunggah akan langsung menggantikan default.</p>
        <div className="ls-merchant-status">
          <span>Status QRIS</span><strong>{settings?.using_default?"Default aktif":settings?.configured?"QRIS pilihan Owner":"Belum tersedia"}</strong>
          <span>Nama merchant</span><strong>{settings?.merchant_name??"Belum terbaca"}</strong>
          <span>Pratinjau nominal</span><strong>{settings?.experimental_amount_ready?"Mode uji tersedia":"Belum tersedia"}</strong>
          {settings?.updated_at&&<><span>Terakhir diperbarui</span><strong>{localDate(settings.updated_at)}</strong></>}
        </div>
        <label className="ls-merchant-upload">
          Ganti QRIS default (PNG/JPG/WebP, maksimal 350 KB)
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
            onChange={event=>{
              const file=event.currentTarget.files?.[0];
              if(file)void uploadQris(file);
              event.currentTarget.value="";
            }}/>
        </label>
        <div id={readerId} className="ls-merchant-scanner" aria-hidden="true"/>
        <p className="ls-merchant-help">Jangan unggah kode QR kartu anggota atau label buku di sini.
          Keduanya berbeda dari QRIS yang dipakai untuk pembayaran.</p>
        {settings?.experimental_amount_ready&&<div className="ls-merchant-amount-test">
          <h3>Uji QRIS dengan nominal pilihan</h3>
          <p>Nominal ini hanya untuk mencoba apakah QR dapat dipindai.
            Tidak mengubah denda atau tagihan anggota.</p>
          <div className="ls-merchant-amount-picks" role="group" aria-label="Contoh nominal">
            {[50000,100000,150000,200000,250000,300000].map(value=>
              <button key={value} type="button" disabled={busy}
                aria-pressed={previewAmount===String(value)}
                onClick={()=>{setPreviewAmount(String(value));setSample(null);setError("");}}>
                {idr(value)}
              </button>)}
          </div>
          <label className="ls-merchant-amount-label" htmlFor="ls-merchant-custom-amount">
            Atau masukkan nominal sendiri (rupiah)
            <input id="ls-merchant-custom-amount" type="number"
              inputMode="numeric" min={1000} max={100000000} step={1}
              value={previewAmount} disabled={busy}
              onChange={event=>{
                setPreviewAmount(event.currentTarget.value);setSample(null);setError("");
              }}/>
          </label>
          {!validAmount&&<p className="ls-merchant-amount-warning">
            Masukkan nominal bulat antara Rp1.000 dan Rp100.000.000.</p>}
          <button className="ls-merchant-test" type="button" disabled={busy||!validAmount}
            onClick={()=>void testAmount()}>{busy?"Membuat QR...":
              "Generate QRIS uji "+(validAmount?idr(amountValue):"")}</button>
          <small>Pratinjau nominal otomatis ini bukan QRIS dinamis resmi GoPay.
            QRIS statis asli di sebelah kanan tetap digunakan untuk pembayaran sungguhan.</small>
        </div>}
      </section>

      <aside className="ls-merchant-panel ls-merchant-preview" aria-label="Pratinjau QRIS merchant">
        <h2>{settings?.using_default?"QRIS default aktif":"QRIS pilihan Owner"}</h2>
        {settings?.using_default?<DefaultMerchantQris/>:
          settings?.image_data_url?<img src={settings.image_data_url} alt="QRIS statis pilihan Owner"/>:
          <p>Memuat QRIS merchant...</p>}
        {settings?.using_default&&<p>Ini QRIS asli REXXAZ STORE dari gambar yang diberikan Owner,
          bukan kode pembayaran dummy. QR digambar ulang sebagai vektor agar tetap tajam.</p>}
        {sample&&<div className="ls-merchant-trial">
          <strong>Pratinjau eksperimen: {idr(sample.amount_idr)}</strong>
          <div className="ls-merchant-qr">
            <QRCodeSVG value={sample.qris_payload} size={230} level="M" marginSize={3} fgColor="#112D46" bgColor="#FFFFFF"/>
          </div>
          <small>Nama merchant: {sample.merchant_name}</small>
          <p>Hanya untuk pemeriksaan kompatibilitas. Ini bukan QRIS dinamis resmi dan
            tidak menjamin transaksi pembayaran diterima. Jangan melakukan pembayaran sungguhan menggunakan pratinjau ini.</p>
        </div>}
      </aside>
    </div>
    <p className="ls-merchant-disclaimer"><strong>Penting:</strong> QRIS statis biasa tidak
      otomatis mengunci nominal dan tidak memberitahukan aplikasi bahwa pembayaran sudah masuk.
      Semua klaim pembayaran harus diperiksa pada mutasi merchant sebelum ditandai terverifikasi.</p>
  </section>;
}
