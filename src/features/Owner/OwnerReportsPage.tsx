import OwnerAnalyticsPanel from "./OwnerAnalyticsPanel";
import {Button} from "../../components/ui/button";
import "./OwnerReportsPage.css";
export default function OwnerReportsPage({onBack}:{onBack:()=>void}){
 return <section className="owner-reports-page" aria-label="Laporan peminjaman Owner">
   <Button variant="ghost" size="sm" type="button" onClick={onBack} className="owner-reports-back">Kembali ke dashboard</Button>
   <OwnerAnalyticsPanel/>
 </section>;
}
