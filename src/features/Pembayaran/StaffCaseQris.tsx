import {useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import {api} from "../../shared/api";
import type {FineSummary,QrisAmountPreview,QrisSettings} from "../PeminjamanBuku/memberTypes";
import {idr} from "../PeminjamanBuku/memberTypes";
import DefaultMerchantQris from "./DefaultMerchantQris";

type Props={loanId:number;category:"denda"|"rusak"|"hilang"};

/**
 * A real staff invoice is ALWAYS derived from the selected loan's D1 balance,
 * never the preset amount (which would mischarge partial payments or old cases).
 * Opening/rechecking the panel does not create any fine or payment claim.
 */
export default function StaffCaseQris({loanId,category}:Props){
  const [expanded,setExpanded]=useState(false);
  const [loading,setLoading]=useState(false);
  const [bill,setBill]=useState<FineSummary|null>(null);
  const [preview,setPreview]=useState<QrisAmountPreview|null>(null);
  const [settings,setSettings]=useState<QrisSettings|null>(null);
  const [error,setError]=useState("");

  async function load(){
    setLoading(true);setError("");setPreview(null);setBill(null);
    try{
      const [summaryResult,merchantResult]=await Promise.all([
        api<FineSummary>("/api/loans/"+loanId+"/fine-summary"),
        api<QrisSettings>("/api/library-qris")
      ]);
      const summary=summaryResult.data??null;
      const merchant=merchantResult as unknown as QrisSettings;
      setBill(summary);setSettings(merchant);
      if(!summary||summary.balance_idr<=0||summary.pending_idr>0||
        summary.damage_review_pending||!merchant.experimental_amount_ready)return;
      try{
        const response=await api<QrisAmountPreview>(
          "/api/loans/"+loanId+"/qris-preview");
        setPreview(response.data??null);
      }catch(cause){
        setError(cause instanceof Error?cause.message:"QR nominal uji belum tersedia.");
      }
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Tagihan anggota belum dapat dimuat.");
    }finally{setLoading(false);}
  }
  const open=()=>{
    if(expanded){setExpanded(false);return;}
    setExpanded(true);
    void load();
  };
  const blocked=Boolean(bill?.damage_review_pending||bill?.pending_idr);
  return <div className="ls-staff-case-qris" data-loan-id={loanId}>
    <button type="button" aria-expanded={expanded} onClick={open}>
      {expanded?"Tutup QRIS tagihan anggota":"Lihat QRIS tagihan anggota"}
    </button>
    {expanded&&<div className="ls-staff-case-panel">
      <header>
        <strong>Tagihan asli #{loanId} · {category==="denda"?"Terlambat":
          category==="rusak"?"Buku rusak":"Buku hilang"}</strong>
        <button type="button" disabled={loading} onClick={()=>void load()}>
          {loading?"Memeriksa...":"Perbarui saldo"}
        </button>
      </header>
      {loading?<p>Memeriksa sisa denda dan pembayaran dari database...</p>:
        <>
          {bill&&<div className="ls-staff-case-amounts">
            <span>Telat: <b>{idr(bill.late_idr)}</b></span>
            <span>Rusak: <b>{idr(bill.damage_idr)}</b></span>
            <span>Hilang: <b>{idr(bill.loss_idr)}</b></span>
            <span>Dibayar terverifikasi: <b>{idr(bill.verified_idr)}</b></span>
            <strong>Sisa tagihan: {idr(bill.balance_idr)}</strong>
          </div>}
          {bill?.damage_review_pending?
            <p className="ls-staff-qris-warn">Laporan rusak masih menunggu persetujuan Owner.
              QRIS tagihan belum boleh digunakan.</p>:
          bill&&bill.pending_idr>0?
            <p className="ls-staff-qris-warn">Ada laporan pembayaran menunggu verifikasi
              sebesar {idr(bill.pending_idr)}. Jangan menagih ulang sebelum diperiksa.</p>:
          bill&&bill.balance_idr<=0?
            <p className="ls-staff-qris-ok">Tidak ada sisa tagihan yang perlu dibayar.
              QRIS tagihan tidak ditampilkan.</p>:
          bill&&bill.balance_idr>0?
            <div className="ls-staff-case-pay">
              {preview?<details className="ls-ops-help"><summary>Pratinjau nominal (mode uji, bukan pembayaran nyata)</summary><div className="ls-staff-case-qr">
                <span>QRIS NOMINAL SESUAI TAGIHAN · MODE UJI</span>
                <strong>{idr(preview.amount_idr)}</strong>
                <div className="ls-staff-qris-svg">
                  <QRCodeSVG value={preview.qris_payload} size={220} level="M"
                    marginSize={4} fgColor="#000000" bgColor="#FFFFFF"/>
                </div>
                <small>Merchant: {preview.merchant_name}</small>
                <p>Nominal berasal dari sisa tagihan database, bukan
                  dari tarif contoh Owner. QR ini belum dinamis resmi GoPay. Jangan gunakan untuk membayar sungguhan.</p>
              </div></details>:
              <p className="ls-staff-qris-warn">{error||
                "Nominal QRIS uji belum tersedia. Gunakan QRIS statis asli di bawah."}</p>}
              {settings?.configured&&<details className="ls-staff-qris-static" open>
                <summary>QRIS statis asli — nominal diisi manual</summary>
                {settings.using_default?<DefaultMerchantQris/>:
                  settings.image_data_url?<img src={settings.image_data_url}
                    alt="QRIS statis pilihan Owner"/>:
                    <p>Gambar QRIS belum tersedia.</p>}
                <p>Masukkan sisa tagihan {idr(bill.balance_idr)} secara manual
                  di aplikasi pembayaran; periksa nama merchant dan bukti mutasi.</p>
              </details>}
            </div>:null}
          {error&&(!bill||!bill.balance_idr)&&
            <p className="ls-incidents-error" role="alert">{error}</p>}
        </>}
      <p className="ls-staff-qris-foot">Membuka QRIS tidak membuat transaksi,
        tidak menandai pembayaran lunas, dan tidak menerima dana otomatis.
        Verifikasi pembayaran melalui Denda &amp; Pembayaran.</p>
    </div>}
  </div>;
}
