import {useEffect,useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import {api} from "../../shared/api";
import type {FineSummary,QrisSettings,QrisAmountPreview} from "./memberTypes";
import {idr} from "./memberTypes";
import DefaultMerchantQris from "../Pembayaran/DefaultMerchantQris";
import type {ReturnResult} from "./ReturnConditionDesk";
import "./ReturnConditionDesk.css";
import {Button} from "../../components/ui/button";

type Props={receipt:ReturnResult;onOpenFines:()=>void;onDismiss:()=>void};

export default function ReturnPaymentPreview({receipt,onOpenFines,onDismiss}:Props){
  const [fine,setFine]=useState<FineSummary|null>(null);
  const [merchant,setMerchant]=useState<QrisSettings|null>(null);
  const [preview,setPreview]=useState<QrisAmountPreview|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    setFine(null);setMerchant(null);setPreview(null);setError("");setLoading(true);
    // For Admin damage report, no invoice until Owner approves the report.
    if(receipt.pendingOwner){setLoading(false);return()=>{active=false;};}
    void (async()=>{
      try{
        const bill=await api<FineSummary>("/api/loans/"+receipt.loanId+"/fine-summary");
        if(!active)return;
        const summary=bill.data??null;
        setFine(summary);
        if(!summary||summary.balance_idr<=0||summary.damage_review_pending||summary.pending_idr>0)return;
        const setting=await api<QrisSettings>("/api/library-qris");
        if(!active)return;
        const configured=setting as unknown as QrisSettings;
        setMerchant(configured);
        if(!configured.experimental_amount_ready||summary.pending_idr>0||!["localhost","127.0.0.1","[::1]"].includes(window.location.hostname.toLowerCase()))return;
        try{
          const response=await api<QrisAmountPreview>(
            "/api/loans/"+receipt.loanId+"/qris-preview");
          if(active)setPreview(response.data??null);
        }catch(cause){
          if(active)setError(cause instanceof Error?cause.message:
            "Pratinjau QRIS bernominal belum tersedia.");
        }
      }catch(cause){
        if(active)setError(cause instanceof Error?cause.message:
          "Tidak dapat mengambil tagihan pengembalian.");
      }finally{if(active)setLoading(false);}
    })();
    return()=>{active=false;};
  },[receipt.loanId,receipt.pendingOwner,receipt.condition]);

  return <section className="ls-return-receipt ls-return-compact" aria-label="Hasil pengembalian dan QRIS">
    <div className="ls-return-receipt-top">
      <div>
        <h3>{receipt.title}</h3>
        <p>Transaksi #{receipt.loanId}</p></div>
      <button type="button" className="ls-flow-secondary" onClick={onDismiss}>Tutup</button>
    </div>
    {receipt.pendingOwner?
      <p className="ls-flow-warning">Laporan rusak berhasil dikirim ke Owner.
        Tagihan Rp150.000 + denda terlambat belum aktif sebelum disetujui Owner.
        Setelah disetujui, QRIS bernominal dapat dibuka pada Denda &amp; Pembayaran.</p>:
      loading?<p>Memuat tagihan dari database dan mempersiapkan QRIS...</p>:
        fine?<>
          <div className="ls-return-receipt-facts">
            <div><span>Denda keterlambatan</span><b>{idr(fine.late_idr)}</b></div>
            <div><span>Biaya rusak</span><b>{idr(fine.damage_idr)}</b></div>
            <div><span>Kompensasi hilang</span><b>{idr(fine.loss_idr??0)}</b></div>
            <div><span>Pembayaran yang sudah terverifikasi</span><b>{idr(fine.verified_idr)}</b></div>
            <div className="ls-return-receipt-total"><span>Tagihan tersisa</span>
              <strong>{idr(fine.balance_idr)}</strong></div>
          </div>
          {fine.damage_review_pending?<p className="ls-flow-warning">Menunggu persetujuan Owner. Tagihan belum berlaku.</p>:fine.balance_idr===0?<p className="ls-flow-success">
            Tidak ada tagihan yang perlu dibayar; QRIS tidak dibuat.</p>:
            fine.pending_idr>0?<p className="ls-flow-warning">
              Ada laporan pembayaran menunggu pemeriksaan merchant.
              QR baru ditahan untuk mencegah pembayaran ganda.</p>:
            <div className="ls-return-qr-showcase">
              {preview?<details className="ls-ops-help"><summary>Pratinjau nominal (mode uji, bukan pembayaran nyata)</summary><div className="ls-return-generated">
                <span>QR DENGAN NOMINAL OTOMATIS — MODE UJI</span>
                <strong>{idr(preview.amount_idr)}</strong>
                <div className="ls-return-svg"><QRCodeSVG
                  value={preview.qris_payload} size={260} level="M" marginSize={4}
                  fgColor="#111111" bgColor="#FFFFFF"/></div>
                <small>Merchant: {preview.merchant_name}</small>
                <p>Nominal disisipkan otomatis dari tagihan D1.
                  <b> Ini bukan QRIS dinamis resmi GoPay</b> dan penerimaan pembayaran
                  tidak dijamin. Jangan kirim transfer nyata menggunakan QR mode uji.</p>
              </div></details>:fine.test_duration_minutes===2?
                <p className="ls-flow-warning">{error||"Pratinjau uji belum tersedia. Jangan lakukan pembayaran nyata."}</p>:null}
              {fine.test_duration_minutes===2&&<p className="ls-loan-note">Simulasi lokal. Tidak diperlukan pembayaran nyata.</p>}
              {fine.test_duration_minutes!==2&&<details className="ls-return-static" open>
                <summary>QRIS statis asli (untuk pembayaran dengan nominal manual)</summary>
                {merchant?.using_default?<DefaultMerchantQris/>:
                  merchant?.image_data_url?<img src={merchant.image_data_url}
                    alt="QRIS statis asli yang dipasang Owner"/>:
                    <p>Owner belum memasang QRIS merchant yang valid.</p>}
                <p>Masukkan secara manual nominal <b>{idr(fine.balance_idr)}</b>
                  di aplikasi pembayaran sebelum mengonfirmasi transfer.</p>
              </details>}
            </div>}
        </>:error?<p className="ls-flow-error">{error}</p>:
          <p className="ls-flow-warning">Tagihan belum tersedia. Periksa Denda &amp; Pembayaran.</p>
    }
    <div className="ls-return-receipt-actions">
      <Button type="button" onClick={onOpenFines}>
        Buka Denda &amp; Pembayaran
      </Button>
      <small>QR bukan bukti lunas. Petugas tetap wajib memeriksa mutasi
        GoPay Merchant sebelum memverifikasi pembayaran.</small>
    </div>
  </section>;
}
