import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Book } from "../../shared/types";
import "./BorrowDialog.css";
import {Button} from "../../components/ui/button";
import {BookOpen} from "lucide-react";

type Props = {
  book: Book;
  busy: boolean;
  onClose: () => void;
  onConfirm: (duration: number) => Promise<void>;
};

export default function BorrowDialog({ book, busy, onClose, onConfirm }: Props) {
  const [days, setDays] = useState(7);
  // One isolated test option; the real 1-7 day borrowing policy is unchanged.
  const allowLocalTrial=typeof window!=="undefined" &&
    ["localhost","127.0.0.1","[::1]"].includes(window.location.hostname.toLowerCase());
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!busy) void onConfirm(days);
  };

  return (
    <div className="borrow-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onClose();
    }}>
      <section className="borrow-dialog" role="dialog" aria-modal="true" aria-labelledby="borrow-dialog-heading">
        <header className="borrow-dialog-heading">
          <div>
            
            <h2 id="borrow-dialog-heading">Ajukan peminjaman</h2>
          </div>
          <button className="borrow-dialog-close" type="button" onClick={onClose} disabled={busy} aria-label="Tutup">×</button>
        </header>
        <form onSubmit={submit}>
          <div className="ls-loan-detail-book"><div className="ls-loan-cover">{book.cover_url?<img src={book.cover_url} alt=""/>:<BookOpen size={20}/>}</div><div><h3>{book.title}</h3><p>{book.author}</p><small>Stok tercatat: {book.stock} eksemplar</small></div></div>
          <label htmlFor="borrow-days">Lama peminjaman</label>
          <select id="borrow-days" value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {allowLocalTrial&&<option value={0}>2 menit (uji lokal · denda Rp20.000 setelah lewat)</option>}
            {Array.from({ length: 7 }, (_, index) => index + 1).map((n) => (
              <option key={n} value={n}>{n} hari</option>
            ))}
          </select>
          <div className="borrow-dialog-policy">
            <strong>Aturan pengingat</strong>
            <p>{days===0?
              "Mode uji localhost: tenggat 2 menit sejak buku diserahkan Admin. Lewat tenggat, denda dummy tetap Rp20.000 sekali, tidak bertambah tiap menit atau hari.":
              days >= 5 ? "Pengingat dikirim 3 hari sebelum tenggat (H-3)." :
              days === 4 ? "Pengingat dikirim 2 hari sebelum tenggat (H-2)." :
              days === 1 ? "Pengingat diberikan saat buku diserahkan (H-1)." :
                "Pengingat dikirim 1 hari sebelum tenggat (H-1)."}</p>
            <small>Durasi dihitung setelah petugas menyerahkan buku dan memindai QR, bukan saat pengajuan.</small>
            {days===0&&<small className="borrow-dialog-test-hint">
              HANYA LOCALHOST · gunakan transaksi uji. Tidak mengubah aturan 1–7 hari
              atau nominal denda di server produksi.</small>}
          </div>
          <div className="borrow-dialog-actions">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Batal</Button>
            <Button type="submit" disabled={busy}>{busy ? "Mengirim…" : "Ajukan buku"}</Button>
          </div>
        </form>
      </section>
    </div>
  );
}
