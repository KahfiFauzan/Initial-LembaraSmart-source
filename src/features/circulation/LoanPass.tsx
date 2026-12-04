import { useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import Code128Barcode from "./Code128Barcode";
import { loanQrValue } from "./loanQr";
import "./LoanPass.css";

export type LoanPassData = {
  id: number;
  title: string;
  author: string;
  borrower: string;
  duration_days: number;
  status: string;
  approved_at: number | null;
};

function statusText(loan: LoanPassData): string {
  if (loan.status === "pending") return loan.approved_at ? "Disetujui, menunggu buku" : "Menunggu persetujuan";
  if (loan.status === "active") return "Buku sedang dipinjam";
  if (loan.status === "returned") return "Buku telah dikembalikan";
  if (loan.status === "rejected") return "Pengajuan ditolak";
  if (loan.status === "cancelled") return "Pengajuan dibatalkan";
  return loan.status;
}

/**
 * Member-facing QR pass. QR data contains only the reference number. Staff
 * must authenticate and confirm the borrower/book before approval or handoff.
 */
export default function LoanPass({ loan, onClose }: { loan: LoanPassData; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const code = loanQrValue(loan.id);

  useEffect(() => {
    closeRef.current?.focus();
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [onClose]);

  return (
    <div className="ls-pass-overlay">
      <section className="ls-pass-card" role="dialog" aria-modal="true" aria-labelledby="ls-pass-title">
        <div className="ls-pass-heading">
          <div>
            <span className="ls-pass-kicker">KARTU PENGAJUAN DIGITAL</span>
            <h2 id="ls-pass-title">QR Peminjaman</h2>
          </div>
          <button ref={closeRef} type="button" className="ls-pass-close" onClick={onClose}
            aria-label="Tutup QR peminjaman">×</button>
        </div>

        <div className="ls-pass-qr" role="img" aria-label={`QR pengajuan ${code}`}>
          <QRCodeSVG value={code} size={228} level="Q" marginSize={3}
            fgColor="#112D46" bgColor="#FFFFFF" />
        </div>

        <p className="ls-pass-code">{code}</p>
        <div className="ls-pass-barcode" aria-label="Barcode garis untuk scanner laser">
          <Code128Barcode value={code} />
          <small>QR untuk scanner 2D · Barcode garis untuk scanner 1D</small>
        </div>
        <div className="ls-pass-status">{statusText(loan)}</div>

        <dl className="ls-pass-details">
          <div><dt>Judul buku</dt><dd>{loan.title}</dd></div>
          <div><dt>Peminjam</dt><dd>{loan.borrower}</dd></div>
          <div><dt>Durasi</dt><dd>{loan.duration_days} hari</dd></div>
        </dl>

        <p className="ls-pass-help">
          Tunjukkan QR ini kepada petugas. QR membantu menemukan pengajuanmu, tetapi
          tidak otomatis menyetujui pinjaman. Petugas tetap memverifikasi nama dan buku,
          lalu memindai QR pada buku fisik saat penyerahan.
        </p>
        <button type="button" className="ls-pass-done" onClick={onClose}>Selesai</button>
      </section>
    </div>
  );
}
