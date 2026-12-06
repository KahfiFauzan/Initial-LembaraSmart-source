import OwnerAnalyticsPanel from "./OwnerAnalyticsPanel";
import "./OwnerReportsPage.css";

/** Owner-only reporting route. The Worker still enforces Owner credentials. */
export default function OwnerReportsPage({onBack}:{onBack:()=>void}) {
  return <section className="owner-reports-page" aria-label="Laporan peminjaman Owner">
    <header className="owner-reports-nav">
      <div><span>LAPORAN PERPUSTAKAAN / OWNER</span>
        <p>Grafik dan tabel peminjaman berdasarkan buku yang benar-benar diserahkan petugas.</p>
      </div>
      <button type="button" onClick={onBack}>Kembali ke Dashboard Owner</button>
    </header>
    <OwnerAnalyticsPanel />
  </section>;
}
